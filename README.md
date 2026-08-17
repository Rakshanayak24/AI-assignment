# Pulse Quiz

A real-time quiz room for a host and multiple players. It is intentionally small enough to understand in one pass, but exercises the product behaviors that matter in a live setting: room creation, joining, synchronized questions, single-answer enforcement, speed-weighted scoring, answer reveals, and final results.

## Run locally

```powershell
npm.cmd install
npm.cmd start
```

Open `http://localhost:3000`. Create a room in one browser window, then join the six-character room code from another window or device on the same network.

## Architecture

- `server.js`: Express HTTP server plus a `ws` WebSocket server. Room state is deliberately in-memory, which keeps the demo zero-configuration.
- `public/app.js`: Vanilla browser client with three views: landing, host, player. One WebSocket update renders the current room state for every connected client.
- `public/styles.css`: Responsive visual system designed around highly scannable host controls and large player response targets.

For production, persist rooms and scores in Postgres/Redis, authenticate hosts, add reconnect tokens, and run WebSocket fan-out through a managed realtime provider.

## Product Strategy Notes

The strongest next improvement is a quiz composer: CSV import, question editing, and a preview of how questions play on participant devices. The host experience also needs an always-visible audience response histogram. It prevents the common live-quiz failure where a host only sees a leaderboard but cannot tell whether a question was too hard, confusing, or simply missed by the room.
