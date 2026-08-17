# Pulse Quiz Submission

## What I built and why

I built Pulse Quiz, a live quiz room with separate host and participant flows. A host creates a room, gets a short join code, launches questions, reveals answers, and watches a live score list. Participants enter the code, submit one answer per question, and get points for both correctness and speed.

I picked this because it has a meaningful real-time core without needing a large amount of surface area. The important part is not a static quiz UI. It is making sure multiple clients see the same state at the same time and that the rules around answers, timers, scoring, and reveals are enforced on the server.

## Architecture and design

The server is Node with Express for the small HTTP API and `ws` for WebSockets. Room state lives in memory. This keeps setup simple for the assignment and makes the realtime behavior easy to inspect. The browser app is plain JavaScript and CSS with no frontend framework. It has a low dependency count and the rendering flow is explicit: every room update produces the current host or player view.

The server owns the source of truth. Clients can request an action but cannot set a score, submit more than one answer, or reveal a correct answer. When a question starts, the server records the opening timestamp. A correct response gets up to 1,000 points, decreasing over the duration with a minimum of 500 points. The host can reveal early, otherwise the server reveals automatically after the timer ends.

I treated the host and player interfaces as different products. The host needs the room code, live participant count, a clear command button, and a compact score list. A player needs a distraction-free prompt and large answer targets that work on a phone.

## Key decisions

I used a six-character hexadecimal join code because it is easy to say, type, and display at a distance. The default quiz has three questions so a reviewer can complete the workflow quickly. I chose in-memory rooms because adding a database would be operational overhead without improving the main thing being evaluated here. In a production version, rooms, responses, and reconnect tokens would move to Postgres and Redis, with WebSocket fan-out handled by a managed realtime service.

## What I would build next

The first major addition would be a quiz composer: creating questions, importing a CSV, setting durations, and previewing questions as a participant. The most useful live insight would be an answer distribution chart for the host. A leaderboard only tells a host who is ahead; it does not reveal whether a question was poorly written, too difficult, or surprisingly easy.

## UI issues I would avoid

Many live collaboration products hide the primary action inside crowded toolbars or make hosts interpret several competing status indicators. That raises the cognitive load when a room is waiting on the host. Pulse gives the host one clear action at a time. On the participant side, small tap targets, dense copy, and slow transitions create avoidable anxiety. The player view keeps the question and four response choices visually dominant.

## Running and deployment

Run locally with `npm.cmd install` followed by `npm.cmd start`, then open `http://localhost:3000`.

The repository is deployment-ready as a Node service. A production deployment needs a Node-capable host with WebSocket support; Vercel's standard serverless model is not a natural fit for a stateful WebSocket server. I would use Railway, Render, Fly.io, or a separate realtime provider before claiming a deployed Vercel link. This is a deliberate architecture constraint rather than a missing UI route.
