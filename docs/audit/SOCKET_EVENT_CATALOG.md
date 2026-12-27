# StudentHub — Socket.IO Event Catalog (Phase 6)

| Module / File | Inbound / Outbound Events | Room / Scope | Auth & Guard |
|---|---|---|---|
| **Core (`server.js`)** | `notification:new` (Server -> Client) | `user:{userId}` | Joined only for `socket.authUser.id` |
| **Virtual Classrooms (`server.js`)** | `join_classroom`, `leave_classroom`, `send_chat_message`, `chat_message_received`, `typing`, `raise_hand`, `qa_added`, `poll_started`, `poll_updated` | `classroom:{id}` / host+cohost targeted | `socket.authUser`, host/cohost check |
| **Live Sessions (`sockets/liveSessions.js`)** | Quiz/Live session join, answer submit, leaderboard updates | `session:{id}` | `socket.authUser` + session membership |
| **GD Rooms (`sockets/gdLiveSessions.js`)** | Group discussion room join, turn/speak events | `gd:{id}` | `socket.authUser` |
| **Skill Circle Chat (`sockets/skillCircleChat.js`)** | Circle room join, message broadcast | `circle:{id}` | `socket.authUser` |
| **Team Chat (`sockets/teamChat.js`)** | Team room join, team messages | `team:{id}` | `socket.authUser` + team member verification |
| **Mentors (`routes/mentors.js`)** | `mentor_slots_updated`, `my_bookings_updated_{userId}`, `mentor_dashboard_updated_{mentorUserId}` | User / broadcast updates | Emitted server-side via `req.io` |
| **Tech News (`services/newsFetcherService.js`)** | New ingested article broadcasts | Connected clients | Server-side ingestion cron only |
