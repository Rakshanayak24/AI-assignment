const app = document.querySelector('#app');
let state = { view: 'home', room: null, socket: null, code: '', name: '', playerId: '', error: '' };

const letters = ['A', 'B', 'C', 'D'];
function escapeHtml(value) { const e = document.createElement('div'); e.textContent = value; return e.innerHTML; }
function render() {
  const { view, room, error } = state;
  if (view === 'home') {
    app.innerHTML = `<section class="shell home"><div class="brand"><span class="brand-dot"></span> PULSE</div><div class="hero"><p class="eyebrow">LIVE KNOWLEDGE, IN THE MOMENT</p><h1>A sharper way to run a room.</h1><p class="lede">Create a live quiz, invite the room, and see the signal as it happens.</p><div class="actions"><button class="primary" data-action="create">Create a quiz <span>→</span></button><button class="secondary" data-action="join">Join with code</button></div></div><div class="feature-grid"><div><b>Real-time</b><span>Every answer updates the room.</span></div><div><b>Fast to host</b><span>Start a session in seconds.</span></div><div><b>Clear results</b><span>Scores reward accuracy and speed.</span></div></div></section>`;
  } else if (view === 'create') {
    app.innerHTML = `<section class="shell form-page"><button class="back" data-action="home">← Back</button><div class="form-card"><p class="eyebrow">HOST SETUP</p><h1>Make the room yours.</h1><p>Start with a three-question demo designed for a live group.</p><label>Quiz name<input id="quiz-title" maxlength="80" placeholder="Friday brain sprint" autofocus></label><button class="primary wide" data-action="create-room">Create room <span>→</span></button>${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}</div></section>`;
  } else if (view === 'join') {
    app.innerHTML = `<section class="shell form-page"><button class="back" data-action="home">← Back</button><div class="form-card"><p class="eyebrow">PLAYER ACCESS</p><h1>Join the room.</h1><p>Enter the room code from your host and choose a display name.</p><label>Room code<input id="room-code" maxlength="6" placeholder="A1B2C3" autofocus></label><label>Your name<input id="player-name" maxlength="24" placeholder="e.g. Priya"></label><button class="primary wide" data-action="join-room">Join quiz <span>→</span></button>${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}</div></section>`;
  } else if (room) {
    app.innerHTML = view === 'host' ? hostView(room) : playerView(room);
  }
}

function scoreRows(room) {
  const players = [...room.players].sort((a, b) => b.score - a.score);
  if (!players.length) return '<p class="muted center">Waiting for the first player.</p>';
  return players.map((p, index) => `<div class="player"><span class="rank">${index + 1}</span><span>${escapeHtml(p.name)}${!p.connected ? ' <i>offline</i>' : ''}</span><b>${p.score.toLocaleString()}</b></div>`).join('');
}
function timer(room) {
  if (room.status !== 'question') return '';
  return `<div class="timer" data-opened="${room.openedAt}" data-duration="${room.question.duration}"><span></span></div>`;
}
function questionPanel(room, isHost) {
  const q = room.question;
  if (!q) return '';
  const answer = isHost && room.status === 'reveal' ? q.answer : null;
  return `<div class="question-head"><span>QUESTION ${room.questionIndex + 1} OF ${room.questionCount}</span><span>${q.duration} SEC</span></div>${timer(room)}<h2>${escapeHtml(q.prompt)}</h2><div class="answers">${q.options.map((option, i) => `<button class="answer ${answer === i ? 'correct' : ''}" ${isHost || room.status !== 'question' ? 'disabled' : ''} data-choice="${i}"><span>${letters[i]}</span>${escapeHtml(option)}${answer === i ? '<b>✓</b>' : ''}</button>`).join('')}</div>`;
}
function hostView(room) {
  const action = room.status === 'lobby' ? 'Launch question' : room.status === 'question' ? 'Reveal answer' : room.status === 'reveal' ? 'Next question' : '';
  const complete = room.status === 'complete';
  return `<section class="shell game"><header><div class="brand"><span class="brand-dot"></span> PULSE <em>HOST</em></div><div class="room-code">ROOM <b>${room.code}</b></div></header><div class="host-grid"><section class="stage">${complete ? `<div class="complete"><p class="eyebrow">SESSION COMPLETE</p><h1>That is the room.</h1><p>Final results are locked in.</p></div>` : room.status === 'lobby' ? `<div class="lobby"><p class="eyebrow">LOBBY OPEN</p><h1>${escapeHtml(room.title)}</h1><p>Players can join with code <b>${room.code}</b>.</p><div class="pulse">${room.players.length} player${room.players.length === 1 ? '' : 's'} connected</div></div>` : questionPanel(room, true)}${action ? `<button class="primary command" data-action="host-action">${action} <span>→</span></button>` : ''}</section><aside class="scoreboard"><div class="side-title"><span>LIVE SCORES</span><b>${room.players.length}</b></div>${scoreRows(room)}</aside></div></section>`;
}
function playerView(room) {
  const me = room.players.find((player) => player.id === state.playerId);
  const complete = room.status === 'complete';
  return `<section class="shell game"><header><div class="brand"><span class="brand-dot"></span> PULSE</div><div class="room-code">ROOM <b>${room.code}</b></div></header><section class="player-stage">${complete ? `<div class="complete"><p class="eyebrow">FINAL SCORE</p><h1>${me?.score?.toLocaleString() || 0}</h1><p>Thanks for playing ${escapeHtml(state.name)}.</p></div>` : room.status === 'lobby' ? `<div class="lobby"><p class="eyebrow">YOU ARE IN</p><h1>${escapeHtml(room.title)}</h1><p>Stay ready. The host will start shortly.</p><div class="pulse">${room.players.length} player${room.players.length === 1 ? '' : 's'} in the room</div></div>` : room.status === 'reveal' ? `<div class="reveal">${questionPanel(room, false)}<p class="waiting">Host is moving to the next question...</p></div>` : `<div>${questionPanel(room, false)}</div>`}</section></section>`;
}

function connect(code, mode, name) {
  state.socket?.close();
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  state.socket = socket;
  socket.onopen = () => socket.send(JSON.stringify({ type: `${mode}:join`, payload: { code, name } }));
  socket.onmessage = (event) => {
    const { type, payload } = JSON.parse(event.data);
    if (type === 'error') { state.error = payload.message; state.view = mode === 'host' ? 'create' : 'join'; render(); return; }
    if (type === 'session') { state.playerId = payload.playerId; return; }
    if (type === 'room:update') { state.room = payload; state.code = payload.code; render(); }
  };
  socket.onclose = () => { if (state.room) { state.error = 'Connection closed. Refresh to reconnect.'; } };
}

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action], [data-choice]'); if (!target) return;
  if (target.dataset.choice !== undefined) return state.socket.send(JSON.stringify({ type: 'player:answer', payload: { choice: Number(target.dataset.choice) } }));
  const action = target.dataset.action;
  if (action === 'home' || action === 'create' || action === 'join') { state.view = action === 'home' ? 'home' : action; state.error = ''; return render(); }
  if (action === 'create-room') {
    const title = document.querySelector('#quiz-title').value.trim() || 'Friday brain sprint';
    const response = await fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
    const data = await response.json(); state.view = 'host'; connect(data.code, 'host');
  }
  if (action === 'join-room') { const code = document.querySelector('#room-code').value.trim().toUpperCase(); const name = document.querySelector('#player-name').value.trim(); state.name = name; state.view = 'player'; connect(code, 'player', name); }
  if (action === 'host-action') { const type = state.room.status === 'question' ? 'host:reveal' : 'host:next'; state.socket.send(JSON.stringify({ type })); }
});

setInterval(() => {
  document.querySelectorAll('.timer').forEach((el) => {
    const remaining = Math.max(0, Number(el.dataset.duration) - (Date.now() - Number(el.dataset.opened)) / 1000);
    el.querySelector('span').style.transform = `scaleX(${remaining / Number(el.dataset.duration)})`;
  });
}, 100);
render();
