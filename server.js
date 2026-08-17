const crypto = require('crypto');
const http = require('http');
const path = require('path');
const express = require('express');
const { WebSocketServer } = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();
const demoQuestions = [
  {
    id: 'q1',
    prompt: 'Which planet has the shortest day in our solar system?',
    options: ['Mercury', 'Jupiter', 'Mars', 'Venus'],
    answer: 1,
    duration: 20
  },
  {
    id: 'q2',
    prompt: 'What does HTTP status code 418 mean?',
    options: ['Request timed out', 'I am a teapot', 'Access denied', 'Service unavailable'],
    answer: 1,
    duration: 18
  },
  {
    id: 'q3',
    prompt: 'Which data structure follows a last-in, first-out rule?',
    options: ['Queue', 'Tree', 'Stack', 'Graph'],
    answer: 2,
    duration: 16
  }
];

function roomCode() {
  let code;
  do code = crypto.randomBytes(3).toString('hex').toUpperCase(); while (rooms.has(code));
  return code;
}

function createRoom(title = 'Untitled quiz') {
  const code = roomCode();
  const room = {
    code,
    title: String(title).slice(0, 80),
    questions: demoQuestions.map((question) => ({ ...question })),
    players: new Map(),
    sockets: new Set(),
    status: 'lobby',
    questionIndex: -1,
    openedAt: null,
    timer: null
  };
  rooms.set(code, room);
  return room;
}

function serializeRoom(room, includeAnswers = false) {
  const question = room.questions[room.questionIndex];
  return {
    code: room.code,
    title: room.title,
    status: room.status,
    questionIndex: room.questionIndex,
    questionCount: room.questions.length,
    question: question && {
      id: question.id,
      prompt: question.prompt,
      options: question.options,
      duration: question.duration,
      ...(includeAnswers ? { answer: question.answer } : {})
    },
    players: [...room.players.values()].map(({ id, name, score, connected, answer }) => ({ id, name, score, connected, answer })),
    openedAt: room.openedAt
  };
}

function send(socket, type, payload) {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ type, payload }));
}

function broadcast(room, type, includeAnswers = false) {
  for (const socket of room.sockets) {
    const canSeeAnswers = includeAnswers && (socket.role === 'host' || ['reveal', 'complete'].includes(room.status));
    send(socket, type, serializeRoom(room, canSeeAnswers));
  }
}

function clearTimer(room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
}

function reveal(room) {
  clearTimer(room);
  if (room.status !== 'question') return;
  room.status = 'reveal';
  broadcast(room, 'room:update', true);
}

function startQuestion(room) {
  clearTimer(room);
  room.questionIndex += 1;
  if (room.questionIndex >= room.questions.length) {
    room.status = 'complete';
    broadcast(room, 'room:update', true);
    return;
  }
  room.status = 'question';
  room.openedAt = Date.now();
  for (const player of room.players.values()) player.answer = null;
  const duration = room.questions[room.questionIndex].duration;
  room.timer = setTimeout(() => reveal(room), duration * 1000);
  broadcast(room, 'room:update');
}

app.post('/api/rooms', (req, res) => {
  const room = createRoom(req.body?.title || 'Friday brain sprint');
  res.status(201).json({ code: room.code });
});

app.get('/api/rooms/:code', (req, res) => {
  const room = rooms.get(req.params.code.toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json(serializeRoom(room));
});

wss.on('connection', (socket) => {
  socket.id = crypto.randomUUID();
  socket.role = null;
  socket.room = null;
  socket.on('message', (raw) => {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    const { type, payload = {} } = message;
    if (type === 'host:join') {
      const room = rooms.get(String(payload.code || '').toUpperCase());
      if (!room) return send(socket, 'error', { message: 'This room does not exist.' });
      socket.role = 'host'; socket.room = room; room.sockets.add(socket);
      return send(socket, 'room:update', serializeRoom(room, true));
    }
    if (type === 'player:join') {
      const room = rooms.get(String(payload.code || '').toUpperCase());
      const name = String(payload.name || '').trim().slice(0, 24);
      if (!room) return send(socket, 'error', { message: 'This room does not exist.' });
      if (!name) return send(socket, 'error', { message: 'Enter a name to join.' });
      socket.role = 'player'; socket.room = room;
      room.players.set(socket.id, { id: socket.id, name, score: 0, connected: true, answer: null });
      room.sockets.add(socket);
      send(socket, 'session', { playerId: socket.id });
      broadcast(room, 'room:update');
      return;
    }
    const room = socket.room;
    if (!room) return;
    if (type === 'host:next' && socket.role === 'host' && ['lobby', 'reveal'].includes(room.status)) return startQuestion(room);
    if (type === 'host:reveal' && socket.role === 'host') return reveal(room);
    if (type === 'player:answer' && socket.role === 'player' && room.status === 'question') {
      const player = room.players.get(socket.id);
      const question = room.questions[room.questionIndex];
      const choice = Number(payload.choice);
      if (!player || player.answer !== null || !Number.isInteger(choice) || choice < 0 || choice >= question.options.length) return;
      player.answer = choice;
      if (choice === question.answer) {
        const elapsed = (Date.now() - room.openedAt) / 1000;
        player.score += Math.max(500, Math.round(1000 * (1 - elapsed / question.duration)));
      }
      broadcast(room, 'room:update');
    }
  });
  socket.on('close', () => {
    const room = socket.room;
    if (!room) return;
    room.sockets.delete(socket);
    const player = room.players.get(socket.id);
    if (player) { player.connected = false; broadcast(room, 'room:update'); }
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Pulse Quiz running at http://localhost:${port}`));
