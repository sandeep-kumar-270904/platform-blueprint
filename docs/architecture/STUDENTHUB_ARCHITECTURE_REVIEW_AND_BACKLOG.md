# STUDENTHUB 2.0 — Complete Architecture & Design Review + Prioritized Implementation Backlog

> **Document Role:** Pre-Implementation Architecture & Design Review (`Items 1–8`) and Granular Engineering Backlog (`Milestones M1–M8`) derived from [STUDENTHUB_MASTER_BLUEPRINT.md](./STUDENTHUB_MASTER_BLUEPRINT.md).  
> **Baseline Commit:** `7d017b2` · **Status:** Pre-Code Approval Gate (Zero coding begun until Review Decisions §8 are approved).

---

## PART I — COMPLETE ARCHITECTURE & DESIGN REVIEW (`Items 1–8`)

### 1. Screen (`A–Z`) & User Journey (`Flows 1–6` + Edge Cases) Coverage Check
- **Screens A–Z Verified Complete (`26/26`):** All screens from `A. Learning Home` through `Z. Collaboration Settings` (including `C. Community Overview`, `E. Space/Channel`, `L. Live Study Room`, `P. Pre-Join Lobby`, `R–U. Classroom Panels & Whiteboard`, `V. Session Recap`, `X. Calendar`, `Y. Notifications`, `Z. Settings`) have defined layout geometries, loading/empty/error/mobile states, and accessibility contracts.
- **Additional Sub-Flows Confirmed Explicitly Covered:**
  - *Unified Messages & Global Incoming Call Ring Modal + PiP Mini Dock* (`/messages`, mapped alongside Screen E/Q context preservation).
  - *Classroom Waiting-Room Denial / Lockout Path* (`423 Locked` / `classroom:denied` returns attendee cleanly to Classroom Details with clear reason instead of hanging on spinner).
  - *Empty Study Room & Creator Disconnect Rules* (room persists for active peers; `roomReaperJob` closes abandoned rooms after 15 min empty).
  - *Duplicate Tab Detection* (`already_connected` modal allows taking over session gracefully rather than deadlocking WebRTC).

### 2. Missing Flows, Conflicting Requirements & Architectural Gaps Discovered
Inspecting the blueprint directly against the live codebase uncovered **7 concrete technical gaps & conflicts** that MUST be resolved cleanly inside the backlog before implementation:

| # | Gap / Conflict Found in Codebase | Impact if Ignored | Resolution Baked Into Backlog |
|---|---|---|---|
| **G1** | **Route Namespace Collision (`/live/*`):** `src/App.tsx` already reserves `/live/join` and `/live/:sessionId/play` for QuizHub Live Arena. | Mounting Study Rooms or Classrooms under `/live/*` would break Live Quiz routes or shadow params. | Keep classrooms strictly on `/classrooms`, `/class-preview/:id`, `/classroom/:id` and study rooms on `/study-rooms`, `/study-rooms/:id` (`M4`, `M6`). |
| **G2** | **Hardcoded Schema Enum Locks (`Notification.js` & `UploadedDocument.js`):** `Notification.js` validates a strict `enum` of notification types; `UploadedDocument.js` enforces `category` enum + strict `ownerId`-only access in `GET /api/uploads/private/:id`. | Emitting `community_join_request`, `classroom_admitted`, `incoming_call_missed`, or sharing uploaded PDFs in Spaces/Classrooms would fail Mongoose validation or throw `403`. | Extend `Notification.js` enum + add `UploadedDocument.sharedScope` + extend ACL in `routes/uploads.js` (`M1`, `M2`, `M7`). |
| **G3** | **Socket Adapter Crash Trap in Local Standalone MongoDB:** `@socket.io/mongo-adapter` requires a MongoDB **Replica Set** (`watch()` change streams), whereas local dev (`backend/db.js`) spawns a standalone `MongoMemoryServer`. | Enabling Mongo adapter unconditionally would crash local `npm run dev` immediately on startup. | Auto-select adapter strictly by environment: `if (REDIS_URL)` -> Valkey `@socket.io/redis-adapter`; `else if (SOCKET_ADAPTER === 'mongo')` -> `@socket.io/mongo-adapter`; default local dev -> standard single-node Socket.IO (`M1`). |
| **G4** | **Yjs Separate WebSocket Server Trap:** Running `y-websocket` as a second standalone WS port complicates Render/reverse-proxy routing, CORS, and duplicate JWT auth. | Unauthenticated whiteboard port or broken TLS WebSocket tunneling on PaaS hosts. | Bundle `yjs` purely as the CRDT state library and transport compact `Uint8Array` sync frames over StudentHub's **existing authenticated Socket.IO rooms** (`whiteboard:sync`, `whiteboard:delta`) (`M5`). |
| **G5** | **`FeedLayout.tsx` Shared With `CollegeDetail.tsx`:** Repo scan shows `FeedLayout.tsx` is imported by both `Community.tsx` and `CollegeDetail.tsx` (`collegeId` prop). | Refactoring `FeedLayout` strictly for Spaces without keeping `collegeId` compatibility would break College pages. | Keep `collegeId` optional prop intact cleanly when wrapping `FeedLayout` inside Spaces (`M6`). |
| **G6** | **Calendar OAuth vs. Local Schedule Aggregation Gap (`/calendar` Missing Route):** `backend/routes/calendar.js` only handles Google OAuth tokens; no `/api/calendar/feed` endpoint aggregates user classrooms + study group sessions + events, and `/calendar` route does not exist yet in `App.tsx`. | Screen X (`Calendar`) would have no unified data source. | Add `GET /api/calendar/events` aggregator + `/calendar` lazy route with desktop Month/Week and mobile Agenda view (`M7`). |
| **G7** | **`Permissions-Policy: camera=()` + `SettingsLayout.tsx` Legacy Tokens:** `backend/server.js:65` actively blocks cameras; `SettingsLayout.tsx` uses warning-amber `--gold` aliases and lacks Media/Privacy/Host/Accessibility tabs. | Camera fails immediately on LiveKit/WebRTC launch; Settings tabs clash visually with Cobalt UI. | Fix `Permissions-Policy` in `server.js:65` & `vercel.json` in **`M1` Task `T1.1`**, and upgrade `SettingsLayout.tsx` in `M7`. |

### 3. Verification Against Actual Codebase Integrations
- **Confirmed Valid Existing Hooks & Endpoints Ready to Reuse:**
  - `User` (`role`, `is_verified_host`, `muted_users`, `blocked_users`, `interestTags`), `auth.js`, `socketSecurity.js`, `urlSafety.js`, `regexSafety.js`, `sanitize.js`.
  - `VirtualClassroom.js`, `ClassroomPoll.js`, `ClassroomParticipant.js`, `StudyGroup.js`, `GroupSession.js`, `Team.js`, `TeamMember.js`, `Event.js`, `EventRegistration.js`, `Note.js`, `NotificationService.js`, `NotificationPreference.js`, `OnboardingFlow.tsx`.
- **Integration Adjustments Verified:**
  - **Team Huddles (`TeamCallSession.js`):** Currently marks `external_video_url` as `required: true`. Must make `external_video_url` optional and add `mediaRoomId` + `roomName` so old records remain readable (`M3`).
  - **Classroom Cron & StudyGroup Cron:** Both use `insertMany` bypassing `notificationService.js`. Route reminders through `notificationService.dispatchBatch()` so Socket `notification:new`, unread counts, and Quiet Hours work consistently (`M7`).

### 4. Unnecessary Dependencies & Duplicated Functionality Audit

| Duplicated / Unnecessary Item Verified | Repo Evidence | Planned Action |
|---|---|---|
| **3 Disconnected Video Providers** | Public `meet.jit.si` (`MeetingRoom.tsx`) + Paid Daily.co (`videoService.js`) + Manual URL (`TeamCallSession`) | Consolidate behind `MediaProvider` (`LiveKit` default); uninstall `@jitsi/react-sdk` once `M4` passes and mark `DAILY_API_KEY` deprecated. |
| **3 Embedded-Array Chat Schemas + 4 Separate Room Chat Collections** | `DirectMessage.js`, `RoommateChat.js`, `RoomRentalChat.js` (unbounded arrays risk 16 MB limit) + `TeamMessage`, `GroupMessage`, `SkillCircleMessage`, `ClassroomMessage` (plus `roomChatHistory` RAM Map) | Unify into normalized `Conversation` + `Message`; migrate `Classroom` live chat off RAM Map immediately (`M1`), wrap Team/Group/Housing chats behind `Conversation` adapters without breaking legacy reads (`M1`–`M2`). |
| **Orphaned / Duplicated UI Components** | `src/components/NotificationCenter.tsx` (unused orphan), `src/components/innovation/TeamChat.tsx` (unused duplicate of `team/TeamChat.tsx`), `ClassroomChat.tsx` (split from `MeetingSidebar -> ChatTab.tsx`), `PlacementNotificationBell.tsx` | Remove unused `NotificationCenter.tsx` and `innovation/TeamChat.tsx` after confirming zero imports; merge `ClassroomChat.tsx` & `ChatTab.tsx` onto `UnifiedConversationThread` (`M1`–`M4`). |
| **Competing `useRealtimeSync.ts` Polling Loop** | `useRealtimeSync.ts` runs `5000ms` polling everywhere with stale Supabase JSDoc comments; `PollsTab`, `QATab`, `ResourcesTab` also poll every 5s. | Replace in-session 5s polling tabs with push events over single `SocketProvider`; keep long-interval fallback ONLY on background widgets (`M1`, `M4`). |
| **Separate `y-websocket` Daemon (Unneeded)** | Blueprint §7 Note | Do NOT deploy a separate `y-websocket` server; tunnel Yjs updates through existing authenticated Socket.IO (`M5`). |

### 5. Video Infrastructure Feasibility, Hosting Costs & Deployment Checklist
- **Local Development (`$0/mo`):** Single binary `livekit-server --dev` + `docker-compose.yml` optional + existing Express/Vite dev servers. Works 100% offline on `localhost`.
- **Production Split Topology Required:**
  - **Vercel (Frontend SPA):** Hosts static Vite app + strict CSP + updated `Permissions-Policy`. *(Cannot host WebSockets or WebRTC SFUs).*
  - **Render / Node Host (API + Socket.IO):** Runs Express + Socket.IO (`MONGO_URI`, secrets, optional `REDIS_URL`).
  - **Dedicated Docker VPS (Media Plane — Mandatory for Production WebRTC):** 1 small Linux VPS (`4 vCPU / 8 GB RAM`, e.g., Hetzner/DO/OVH with **20 TB bundled transfer**, **`~$15–45/mo`**) running `livekit-server` (`Apache-2.0`, embedded TURN on TLS port `5349` + UDP `50000–60000`) + `caddy` TLS + optional `valkey`. Avoid AWS/GCP meter-per-GB egress (`$0.05–$0.09/GB`) so video traffic doesn't spike bills.
- **Explicit Scaling Limits:** Single 4 vCPU LiveKit node comfortably serves ~`100–200` concurrent video participants (`Simulcast` + `Dynacast`). Multi-node scaling turns on `REDIS_URL` (Valkey `BSD-3-Clause`) without app code rewrites.

### 6. Database Relationships, Authorization & Real-Time Contracts Check
- **Anti-Duplicate / Anti-Race Invariants Checked:**
  - `CommunityMember` `{ communityId, userId }` unique; `ClassroomParticipant` `{ classroom_id, user_id }` unique; `Conversation.dmKey` sparse unique (`min(uid1,uid2):max(uid1,uid2)`).
  - Capacity join checks (`max_participants`) use atomic Mongo update operators (`$expr: { $lt: ['$participant_count', '$max_participants'] }`) to eliminate overbooking under parallel requests.
- **Backend-Only Auth & Socket Guards Checked:**
  - `/api/media/token` strictly derives `canPublish`, `canShareScreen`, `roomAdmin`, and waiting-room `waiting` status on the server; `req.body` permissions are ignored.
  - Private host whispers (`isPrivateToHosts: true`) emit ONLY to `user:{senderId}` and `user:{host/coHost}` socket rooms—never to `classroom_{id}` broadcasts.
  - `LiveKit` webhooks verify HMAC signatures via `WebhookReceiver` using `LIVEKIT_WEBHOOK_SECRET`.

### 7. Desktop, Tablet & Mobile UX Consistency Check
- **Cohesion:** Migrating `SettingsLayout.tsx` legacy `--gold` classes and unifying cards onto `12px` radius + `1px` border + Cobalt `--primary` fixes visual fragmentation across `Dashboard`, `StudyGroups`, `VirtualClassroom`, and `Settings`.
- **Responsive Contracts Verified:**
  - Desktop (`>=1024px`): 4-group top nav + contextual `248px` Workspace Left Rail + `320px` in-session right drawer.
  - Tablet (`768–1023px`): Compact nav + slide-over Workspace sheet + Agenda/Grid toggle.
  - Mobile (`<768px`): 5-tab Bottom Bar (`Home`, `Communities`, `Live`, `Messages`, `Career`), `/calendar` defaults to `Agenda`, Classroom sidebar moves to `65vh` bottom sheet with `44px` controls, iOS Safari unsupported screen-share cleanly hidden with explanatory tooltip/note.

### 8. Unresolved Decisions Requiring Your Approval

1. **SFU Hosting Strategy (`LiveKit VPS` vs. `Jitsi`):** Approve **Self-Hosted LiveKit (`Apache-2.0`)** behind `MediaProvider` (requires a ~$15–45/mo VPS in production for WebRTC UDP/TURN, `$0` locally via `livekit-server --dev`), retiring Daily.co & `meet.jit.si`?
2. **Production Socket Adapter (`MongoDB Adapter` vs. `Valkey`):** Approve single-node Socket.IO in local dev, `@socket.io/mongo-adapter` (zero extra infra on Atlas replica set) or **Valkey (`BSD-3-Clause`)** via `REDIS_URL` for multi-node?
3. **Top Navigation Layout (`4 Pillars`: `LEARN | COLLABORATE | CAREER | CAMPUS`):** Approve merging existing Career & Campus portals cleanly alongside Learning & Collaboration?
4. **Release 1 Recording & Captions Boundary:** Approve keeping automated server-side MP4 Video Recording (`LiveKit Egress`) and live Whisper ASR captions deferred to `v2.1`, while shipping manual Host Recording URLs, Excalidraw snapshots, and optional Gemini AI recap summaries (`GEMINI_API_KEY`) in Release 1?
5. **Cleanup of Verified Dead Code (`NotificationCenter.tsx` & `innovation/TeamChat.tsx`):** Approve deleting those two unused duplicate files in `M1` so future maintainers only see single canonical components?

---

## PART II — PRIORITIZED IMPLEMENTATION BACKLOG (`Milestones M1–M8`)

---

### MILESTONE M1 — Core Security, Socket Singleton & Normalized Messaging Data Layer

#### `T1.1` — Fix `Permissions-Policy` & CSP Headers Across Backend and Vercel
- **Objective:** Unblock browser camera/microphone hardware access and allow configured WebRTC SFU `wss://` connections.
- **Exact functionality:** Replace `camera=()` with `camera=(self), microphone=(self), geolocation=(self)` on Express responses and mirror in Vercel edge headers; add optional `LIVEKIT_HTTP_ORIGIN` / `WS` allowance in CSP `connect-src`.
- **Frontend changes:** Update `vercel.json` headers block.
- **Backend changes:** Update `backend/server.js:65` `Permissions-Policy` & CSP builder.
- **Dependencies:** None (immediate P0 prerequisite).
- **Acceptance criteria:** `navigator.mediaDevices.getUserMedia({ video: true, audio: true })` succeeds on desktop Chrome without Permissions-Policy violations; Phase 4 security header tests stay green.
- **Testing requirements:** Jest test inspecting Express response headers (`tests/health.test.js`) + Playwright permission header check.

#### `T1.2` — Consolidate Client Socket Singleton (`SocketProvider`) & Prune Unused Chat/Bell Duplicates
- **Objective:** Eliminate multiple parallel `io()` connections per browser tab and remove orphaned duplicates.
- **Exact functionality:** Provide one ref-counted authenticated Socket.IO context (`SocketProvider`) at App root (`AppShell` / `AuthProvider`), sharing room join/leave helpers cleanly across notifications, chat, classrooms, and study rooms; migrate `NotificationBell.tsx` onto `useSocket()`; remove confirmed unused `NotificationCenter.tsx` and `src/components/innovation/TeamChat.tsx` (pending Approval #5).
- **Frontend changes:** Refactor `src/hooks/useSocket.ts` into `SocketContext`/`SocketProvider`; update `NotificationBell.tsx`, `useTeamChat.ts`, `GroupChat.tsx`, `MeetingRoom.tsx`, `GlobalSocketListener.tsx`. Delete dead files if approved.
- **Backend changes:** Environment-gated Socket adapter setup in `backend/server.js` (single-node dev default; `@socket.io/redis-adapter` if `REDIS_URL`; `@socket.io/mongo-adapter` only when `SOCKET_ADAPTER=mongo`).
- **Dependencies:** `T1.1`.
- **Acceptance criteria:** Opening Dashboard -> Classroom -> Messages opens strictly **1** WebSocket connection per authenticated user session and cleans up cleanly on logout.
- **Testing requirements:** Vitest unit tests verifying single socket lifecycle + logout cleanup + Jest `phase1Security.test.js` socket auth suite.

#### `T1.3` — Normalized `Conversation` & `Message` Schemas + Notification/Upload Schema Extensions
- **Objective:** Eliminate the 16 MB embedded-array cap (`DirectMessage.js`), volatile classroom chat (`roomChatHistory` Map), and schema enum bottlenecks.
- **Exact functionality:** Create `Conversation` (`dmKey` sparse unique index, `participants`, `contextRef`) and `Message` (`{ conversationId, _id: -1 }` cursor index, `isPrivateToHosts`, `attachments`, `reactions`, `deletedAt`); create idempotent CLI migration `backend/scripts/migrateDirectMessages.js`; extend `Notification.js` `type` enum with ecosystem types (`community_join_request`, `classroom_admitted`, `study_room_invite`, `incoming_call_missed`, `space_reply`, `host_promoted`); extend `UploadedDocument.js` with `sharedScope` and `'learning_resource'|'chat_attachment'` categories.
- **Frontend changes:** None yet (legacy `/api/direct-messages` kept working via compatibility layer).
- **Backend changes:** Add `Conversation.js`, `Message.js`, update `Notification.js`, `UploadedDocument.js`, rewrite `directMessageController.js` as service-backed shim, replace `roomChatHistory` Map in `server.js` with `Message` persistence.
- **Dependencies:** `T1.2`.
- **Acceptance criteria:** Restarting the Node server preserves classroom & DM history; keyset pagination loads 50 messages in <50ms without scanning full history; existing `DirectMessage` docs migrate idempotently without losing senders or timestamps.
- **Testing requirements:** Jest suite verifying `dmKey` uniqueness under parallel DM creation, cursor pagination, private host whisper routing (`user:{host}` only), and migration script idempotency.

---

### MILESTONE M2 — Unified Messaging Inbox (`/messages`) & Global Incoming Calls

#### `T2.1` — Unified Conversations REST & Socket Event Engine
- **Objective:** Expose unified cursor-paginated inbox endpoints and real-time events covering 1:1 DMs, Team Chats, Study Groups, Spaces, and Housing adapters.
- **Exact functionality:** Implement `/api/conversations` (`GET /`, `POST /`, `GET /:id/messages`, `POST /:id/messages`, `POST /:id/read`, `POST /:id/reactions`) + Socket events `conv:join`, `conv:message`, `conv:typing`, `conv:read`, `conv:reaction` honoring `User.blocked_users` and privacy rules (`Everyone | Shared Communities Only`).
- **Frontend changes:** Create `src/hooks/useConversations.ts` + reusable `UnifiedChatPanel` component (`DOMPurify` + `safeHref` + Markdown + NotesHub/file attachments).
- **Backend changes:** Add `backend/routes/conversations.js`, `backend/controllers/conversationController.js`, register in `server.js`, and wire Socket handlers cleanly via `socketSecurity.js` rate limits.
- **Dependencies:** `T1.3`.
- **Acceptance criteria:** Blocked users receive `403`; messages broadcast instantaneously to conversation participants and increment unread counts across tabs; attachment uploads respect room membership ACLs.
- **Testing requirements:** Jest + Supertest API & Socket ACL tests; Vitest component tests for `UnifiedChatPanel`.

#### `T2.2` — Unified `/messages` Page, Quick Drawer & Global Incoming Call Ring Overlay
- **Objective:** Replace hidden `/alumni/connections/messages` UX with a first-class student messaging inbox + PiP call ring experience across any page.
- **Exact functionality:** Build split-pane `/messages` UI (Filterable `All | DMs | Teams | Groups | Spaces` list, Active Thread + Info Drawer); add Top-Bar Messages icon + unread badge; implement `call:invite` / `call:ringing` / `call:accept` / `call:decline` in `GlobalSocketListener.tsx` + draggable PiP active call bar (`240x136` desktop / bottom chip mobile). Keep `/alumni/connections/messages` redirecting cleanly to `/messages?filter=alumni`.
- **Frontend changes:** Evolve `MessagingPage.tsx`, add `CallRingModal.tsx` & `ActiveCallPiP.tsx` inside `AppShell.tsx`, update `Header.tsx` utility tray & `App.tsx` route.
- **Backend changes:** Add `/api/media/calls/initiate|accept|decline|end` orchestration creating `MediaRoom` + call log `Message`.
- **Dependencies:** `T2.1`, `T3.1` (`MediaProvider`).
- **Acceptance criteria:** User browsing `/notes` receives live incoming call overlay from a teammate on `/team-hunt/:id`, accepts into native call, minimizes to PiP while returning to `/notes`, and logs call end cleanly.
- **Testing requirements:** 2-context Playwright E2E verifying live DM sync, unread badge clearing, incoming ring accept/decline, and PiP persistence across routes.

---

### MILESTONE M3 — Self-Hosted LiveKit Abstraction (`MediaProvider`) & Legacy Video Retirement

#### `T3.1` — `MediaProvider` Interface, LiveKit Integration & Local Docker Stack
- **Objective:** Decouple all app video routes from vendor-specific SDKs and run 100% open-source LiveKit (`Apache-2.0`) locally and in production.
- **Exact functionality:** Implement `backend/services/mediaProvider.js` (`LiveKitMediaProvider` using `livekit-server-sdk` + `JitsiMediaProvider` fallback toggled by `MEDIA_PROVIDER`); add `POST /api/media/token` (server-side RBAC + JWT minting) & `POST /api/media/webhooks` (`WebhookReceiver` HMAC check); add root `docker-compose.yml` bundling `livekit-server`, `valkey`, and `coturn` config templates.
- **Frontend changes:** Install `livekit-client` + `@livekit/components-react` lazily via dynamic route imports.
- **Backend changes:** Create `services/mediaProvider.js`, `models/MediaRoom.js`, `routes/media.js`, `.env.example` keys, `docker-compose.yml`.
- **Dependencies:** `T1.1`, `T1.3`.
- **Acceptance criteria:** Running `livekit-server --dev` enables two local browsers to exchange video/audio via backend-minted JWTs; non-members/banned users receive `403`; fake webhook signatures are rejected (`401`).
- **Testing requirements:** Jest unit/integration tests mocking LiveKit SDK token claims & HMAC webhook verification + server startup validation when `LIVEKIT_API_SECRET` unset in non-video routes (app must still boot cleanly!).

#### `T3.2` — Migrate Mentor 1:1 / AMA (`VideoRoomPage`) & Team Huddles (`TeamCallSession`) Away From Daily.co & Pasted Links
- **Objective:** Eliminate Daily.co paid `503` dependency and upgrade Team Calls to real 1-click WebRTC huddles.
- **Exact functionality:** Route `/api/video/join/booking/:id` and `/ama/:id` through `MediaProvider` (`LiveKit` room + JWT); update `VideoRoomPage.tsx` to render native `@livekit/components-react` instead of Daily iframe; update `TeamCallSession` schema (optional `external_video_url`, new `mediaRoomId`) and `TeamChat.tsx` *"Start Team Huddle"* button to start real LiveKit rooms immediately.
- **Frontend changes:** Update `src/pages/VideoRoomPage.tsx`, `src/components/team/TeamChat.tsx`, `src/pages/TeamHuntDetail.tsx`.
- **Backend changes:** Refactor `backend/services/videoService.js`, `backend/routes/video.js`, `backend/models/TeamCallSession.js`, `backend/controllers/teamController.js`.
- **Dependencies:** `T3.1`.
- **Acceptance criteria:** Mentor booking and Team huddle work cleanly end-to-end with zero `DAILY_API_KEY` or external link required; legacy `TeamCallSession` history rows remain viewable.
- **Testing requirements:** Jest regression on `tests/teams.test.js` & `phase6Integrations.test.js` + Vitest tests on `VideoRoomPage` and `TeamChat`.

---

### MILESTONE M4 — Live Classroom 2.0 (Pre-Join Lobby, 8 Adaptive Layouts, Real Attendance & Recap)

#### `T4.1` — Pre-Join Greenroom (`/class-preview/:id`) & Atomic Waitlist/Lobby Queue
- **Objective:** Deliver Google Meet-grade hardware/network verification and waiting-room admission before entering WebRTC rooms.
- **Exact functionality:** Upgrade `ClassPreview.tsx` with live `getUserMedia` camera mirror, mic input meter, speaker test, Mic/Speaker/Camera selectors, permission-denied *"Listen-Only Fallback"*, and waiting-room lobby screen (`classroom:admitted` Socket wait). Enforce unique `{ classroom_id, user_id }` + atomic `$lt` `max_participants` increment in `POST /api/classrooms/:id/join`.
- **Frontend changes:** Refactor `src/pages/ClassPreview.tsx` + extract reusable `PreJoinGreenroom.tsx` & `DeviceSelector.tsx`.
- **Backend changes:** Tighten `backend/models/ClassroomParticipant.js` unique index & atomic join capacity query in `backend/routes/classrooms.js`; add `POST /api/classrooms/:id/participants/:userId/moderate` (`admit | deny | mute | promote | kick`).
- **Dependencies:** `T3.1`.
- **Acceptance criteria:** Denied camera/mic lets user join smoothly as Listen-Only; 20 parallel join requests at `max - 1` create zero duplicate rows and accurately waitlist extras; locked/waiting-room users wait cleanly until Host clicks `Admit`.
- **Testing requirements:** Jest concurrency race test + Playwright permission-denied & waiting-room E2E test.

#### `T4.2` — Live Classroom Stage (`8 Adaptive Layouts`, `9 States`, Host Controls) & Socket-Driven Activities
- **Objective:** Replace public `meet.jit.si` iframe & 5s polling tabs with a cohesive dark-calibrated LiveKit stage supporting all 8 responsive layouts and real-time Polls/Q&A/Chat.
- **Exact functionality:** Rebuild `MeetingRoom.tsx` around `@livekit/components-react` + `VideoTile`, `MeetingToolbar`, `ParticipantDrawer` (Lobby Queue + Raised Hands + Mute All/Remove/Co-Host), adaptive grid switcher (`1:1`, `Small Group`, `Large`, `Screen Share`, `Whiteboard`, `Active Speaker`, `Audio-Only`, `Mobile`), Host temporary leave (`15m` grace) vs *End for All*, ICE reconnect scrim, and Socket push updates (`PollsTab`, `QATab`, `ResourcesTab`, `SettingsTab` removing 5s `setInterval` polling). Update `ChatTab.tsx` / `ClassroomChat.tsx` onto `UnifiedChatPanel` persisted in `Message`.
- **Frontend changes:** Refactor `MeetingRoom.tsx`, `MeetingSidebar.tsx`, `tabs/*.tsx`; add `src/components/live/*` reusable primitives. Deprecate `@jitsi/react-sdk` once verified.
- **Backend changes:** LiveKit RoomService RPC integration in `mediaProvider.js` for real server-side mute/kick; Socket events `classroom:poll_updated`, `classroom:qa_updated`, `classroom:hand_queue`, `classroom:settings_updated`.
- **Dependencies:** `T2.1`, `T4.1`.
- **Acceptance criteria:** Host mutes student audio remotely; raising hand sorts participant to top `#1`; Polls & Q&A update <150ms across tabs without polling; mobile (`375px`) uses swipeable `65vh` drawer and hides unsupported screen share gracefully.
- **Testing requirements:** Playwright multi-user live session + host departure + mobile viewport test suite + Vitest component specs.

#### `T4.3` — Honest Server-Measured Attendance & Post-Session Recap (`/classroom/:id/recap`)
- **Objective:** Eliminate mocked attendance fallbacks and surface true post-session chat, resources, feedback, and Community follow-ups.
- **Exact functionality:** Track join/leave timestamps cleanly via LiveKit webhooks + disconnect fallbacks (`attendance_seconds`); update `/api/classrooms/:id/recap` to feed persisted `Message` chat + real attendance; clearly render empty states when host hasn't added a recording URL or Gemini summary (`GEMINI_API_KEY`); add `"Continue Discussion in Community Space"` 1-click thread creator.
- **Frontend changes:** Update `src/pages/ClassroomRecap.tsx` & `src/tests/virtualClassrooms.test.tsx`.
- **Backend changes:** Update `/api/classrooms/:id/recap` & webhook attendance handler in `routes/classrooms.js` / `routes/media.js`.
- **Dependencies:** `T4.2`.
- **Acceptance criteria:** Ending a session with 0 chat messages and no API key shows truthful empty summary UI; real attended minutes and persisted chat messages render accurately; private recaps reject non-participants (`403`).
- **Testing requirements:** Jest `tests/classrooms.test.js` attendance & recap ACL tests + Vitest UI verification.

---

### MILESTONE M5 — Shared Collaborative Whiteboard (`Excalidraw + Yjs`) & Breakout Rooms

#### `T5.1` — Embedded Collaborative Excalidraw Whiteboard Over Authenticated Socket.IO
- **Objective:** Deliver true real-time diagramming inside Classrooms, Study Rooms, and Team Workspaces with Recap snapshot archival.
- **Exact functionality:** Lazy-load `@excalidraw/excalidraw` paired with `yjs` binary updates (`Uint8Array`) transported over authenticated Socket.IO (`whiteboard:join`, `whiteboard:delta`, `whiteboard:lock`, `whiteboard:save_snapshot`); persist latest vector state + PNG snapshot to `WhiteboardBoard` for Recap viewing.
- **Frontend changes:** Create `src/components/live/CollaborativeWhiteboard.tsx` integrated into `MeetingRoom.tsx`, `LiveStudyRoom.tsx`, `TeamHuntDetail.tsx`, and `ClassroomRecap.tsx`.
- **Backend changes:** Create `models/WhiteboardBoard.js`, `sockets/whiteboard.js`, `routes/whiteboards.js`.
- **Dependencies:** `T4.2`.
- **Acceptance criteria:** Two concurrent browsers draw simultaneously with zero overwrite conflicts; Host Draw-Lock restricts student edits server-side and displays *View-Only* badge; saved snapshots appear inside Session Recap.
- **Testing requirements:** Jest Socket permission test (`locked` whiteboard rejects non-host `whiteboard:delta`) + Playwright dual-tab draw + snapshot test.

#### `T5.2` — LiveKit Breakout Sub-Rooms
- **Objective:** Allow classroom hosts to split attendees into small discussion groups and recall everyone cleanly.
- **Exact functionality:** Host creates `2–12` breakout rooms (auto-assign or manual drag/select), sets optional timer, broadcasts text announcements across all sub-rooms, and hops between rooms; backend mints scoped sub-room LiveKit tokens (`classroom:{id}:bo:{n}`) then emits `classroom:breakouts_closed` to return all students to the main room seamlessly.
- **Frontend changes:** Add `BreakoutsPanel.tsx` inside `Activities` tab + countdown banner on attendee stage.
- **Backend changes:** Breakout room endpoints `/api/classrooms/:id/breakouts` in `routes/classrooms.js` + `mediaProvider.js` sub-room tokens.
- **Dependencies:** `T4.2`.
- **Acceptance criteria:** Assigned student automatically moves to sub-room LiveKit stream isolated from other breakouts and returns cleanly to main classroom when host ends breakouts.
- **Testing requirements:** Jest breakout ACL/token scoping tests + 3-user Playwright breakout split & return test.

---

### MILESTONE M6 — Communities, Spaces Workspace & Instant Drop-In Study Rooms

#### `T6.1` — Community, Member, Space & InviteToken Backend + Discovery UI (`/community`, `/spaces/:slug`)
- **Objective:** Unify Community discovery, creation, moderation, and Circle-style multi-Space workspaces while preserving `CollegeDetail.tsx`, `StudyGroup`, `SkillCircle`, and `IdeaCircle`.
- **Exact functionality:** Implement `Community`, `CommunityMember` (`{ communityId, userId }` unique), `Space`, and `InviteToken` models + CRUD/join/approval/moderation APIs; migrate `/community` to Community Discovery Hub (`Create Community` 3-step wizard, Preview page, 3-col Community Workspace with `#announcements`, `#discussions`, `#resources`, `#study-lounge` Spaces, Member Directory, Community Settings console); ensure existing `/study-groups/:id`, `/skill-swap`, and `/innovation-hub` routes stay functional and optionally link as Space backends.
- **Frontend changes:** Build `src/pages/Community.tsx` (Discovery), `CommunityPreview.tsx`, `CommunityWorkspace.tsx`, `CommunitySettings.tsx`, `SpaceSidebar.tsx`, `CommunitySwitcher.tsx`; preserve `FeedLayout.tsx` `collegeId` compatibility for `CollegeDetail.tsx`.
- **Backend changes:** Create models + `routes/communities.js` + `controllers/communitySpaceController.js` + `InviteToken` verification/TTL checks.
- **Dependencies:** `T1.3`, `T2.1`.
- **Acceptance criteria:** Owner creates private community -> generates expiring invite -> applicant requests join -> Owner approves -> Space tabs (`Feed`, `Chat`, `Resources`, `Members`) load without errors; `banned` or unapproved users blocked (`403`).
- **Testing requirements:** Jest RBAC tests (`owner|admin|mod|member` 8-role enforcement, expired `InviteToken` `410`) + Vitest + Playwright Flow 1 & Flow 2 tests.

#### `T6.2` — Instant Drop-In Pomodoro Study Rooms (`/study-rooms`, `/study-rooms/:id`)
- **Objective:** Provide lightweight, unscheduled peer co-study rooms with shared focus timers, goals, and cam-optional presence.
- **Exact functionality:** Implement `StudyRoom` model, `/api/study-rooms` CRUD/join/leave/timer/goals endpoints, `roomReaperJob.js` (auto-parks/closes rooms empty >15m), `/study-rooms` Directory, `+ Create Study Room` modal, and `/study-rooms/:id` Live Study Room UI (`PomodoroTimerBar` derived from UTC `phaseStartedAt`, shared checklist, cam-optional LiveKit grid, Excalidraw scratchpad, Chat). Auto-promote longest member if creator departs; link smoothly from Community `#study-lounge` & StudyGroupDetail.
- **Frontend changes:** Add `src/pages/StudyRooms.tsx`, `src/pages/LiveStudyRoom.tsx`, `src/components/study-rooms/*`, register routes in `src/App.tsx`.
- **Backend changes:** Add `models/StudyRoom.js`, `routes/studyRooms.js`, `jobs/roomReaperJob.js` (started in `server.js`).
- **Dependencies:** `T3.1`, `T5.1`, `T6.1`.
- **Acceptance criteria:** Two students sync within `<1s` Pomodoro drift across reload; creator leaving keeps room open; last student leaving triggers cleanup cleanly; Study Groups can spawn cohort-private Study Rooms in 1 click.
- **Testing requirements:** Jest unit/integration tests for StudyRoom scoping & `roomReaperJob` cleanup + Playwright Pomodoro & creator-departure tests.

---

### MILESTONE M7 — Cross-Module Integration, Navigation IA, Calendar, Resources & Unified Settings

#### `T7.1` — 4-Pillar Global Navigation, Mobile 5-Tab Bottom Bar & Breadcrumbs
- **Objective:** Roll out the simplified **LEARN | COLLABORATE | CAREER | CAMPUS** header IA, Mobile Bottom Bar, and cross-module breadcrumbs without crowding or breaking `/live/*` quiz paths.
- **Exact functionality:** Update `Header.tsx`, `src/config/navigation.ts`, `AppShell.tsx`, add `MobileBottomNav.tsx` and `<Breadcrumbs />` across Communities, Study Groups, Teams, Classrooms, Study Rooms, and Recaps; wire Live Counter badge (`Live Rooms`).
- **Frontend changes:** Update `Header.tsx`, `AppShell.tsx`, `src/config/navigation.ts`, add `MobileBottomNav.tsx` & shared breadcrumbs.
- **Backend changes:** Add lightweight `GET /api/discovery/pulse` returning live public counts (`liveClassrooms`, `activeStudyRooms`).
- **Dependencies:** `T2.2`, `T6.1`, `T6.2`.
- **Acceptance criteria:** Desktop top bar displays 4 clean dropdowns + utility tray; mobile `375px` shows sticky 5-tab bar with zero horizontal overflow (`scrollWidth <= innerWidth`) and live unread counts.
- **Testing requirements:** Update `src/tests/shellNavigation.test.tsx` + Playwright `1440px`, `768px`, and `375px` responsive audits.

#### `T7.2` — Events <-> Classrooms Link, NotesHub Scoped Resource Sharing & Unified Calendar (`/calendar`)
- **Objective:** Connect Events, NotesHub, Personal Schedules, and Reminders cleanly without file duplication.
- **Exact functionality:** Add `classroomId` link & `"Join Live Stage"` button on `EventDetail.tsx` accepting registered event attendees seamlessly into `/class-preview/:id`; wire `NotesHub` picker + `UploadedDocument.sharedScope` inside Spaces, Classrooms, and Study Rooms; add `GET /api/calendar/events` & `/calendar` page (Month/Week desktop, Agenda mobile, Google OAuth status + `.ics` export); refactor `classroomCron.js` (`node-cron`) & `studyGroupCron.js` to dispatch via `notificationService.js`.
- **Frontend changes:** Add `src/pages/CalendarPage.tsx`, `src/components/resources/ResourcePanel.tsx`, update `EventDetail.tsx`, `Notifications.tsx`.
- **Backend changes:** Update `routes/uploads.js` (`sharedScope` ACL), add `routes/calendar.js` `/events` endpoint, update `Event.js` & `jobs/{classroomCron,studyGroupCron}.js`.
- **Dependencies:** `T1.3`, `T4.1`, `T6.1`.
- **Acceptance criteria:** Event attendee opens linked classroom without re-registering; non-member requesting scoped private upload gets `403`; reminders trigger single Socket push respecting Quiet Hours cleanly.
- **Testing requirements:** Jest tests for `UploadedDocument` scoped ACL, Event attendee classroom entry, and `classroomCron` no-duplicate dispatch.

#### `T7.3` — Expanded Global Search (`Cmd+K` + `/search`) & Unified 6-Tab Collaboration Settings (`tokens.css` Cleanliness)
- **Objective:** Make every Community, Space, Classroom, Study Room, and User discoverable from `Cmd+K` and modernize Settings onto Cobalt design tokens.
- **Exact functionality:** Extend `backend/routes/search.js` and `CommandPalette.tsx` to index/group `Communities`, `Spaces`, `Classrooms`, `StudyRooms`, `Teams`, `Events`, `Notes`, and `Users` (strictly filtering `invite-only`/hidden items); expand `SettingsLayout.tsx` cleanly to 6 Cobalt-styled tabs (`Profile`, `Audio & Video`, `Notifications`, `Privacy & Safety`, `Room & Host Defaults`, `Accessibility`) removing legacy `--gold` styles cleanly; extend `UserProfile.tsx` to display public Communities/Hosted Classrooms + working `Message` button.
- **Frontend changes:** Update `CommandPalette.tsx`, `Search.tsx`, `SettingsLayout.tsx` + new settings sub-views, `UserProfile.tsx`, `tokens.css` live tokens.
- **Backend changes:** Extend `routes/search.js`, `routes/settings.js`, `models/User.js` (`roomPreferences`, `privacySettings`, `accessibilitySettings`).
- **Dependencies:** `T1.3`, `T6.1`, `T6.2`.
- **Acceptance criteria:** `Cmd+K` surfaces live study rooms and communities cleanly while hiding private communities; Settings preferences persist across refreshes and apply live pre-join defaults.
- **Testing requirements:** Jest search ACL tests + Settings validation tests + Vitest component tests.

---

### MILESTONE M8 — Full QA Verification, Load/NAT Soak & Production Readiness

#### `T8.1` — 16-Scenario End-to-End & Security Regression Verification
- **Objective:** Verify every Phase 10 scenario (2-user/multi-user join & leave, host departure, permission denied fallback, device swap, screen share, reconnect, unauthorized/expired invite blocks, duplicate join prevention, session cancellation, concurrent capacity race, mobile `375px`, notification deep-links, resource ACLs).
- **Frontend & Backend changes:** Bug fixes surfaced during E2E runs + CI workflow `.github/workflows/ci.yml` updates (add Playwright smoke if headless `livekit-server` binary configured).
- **Dependencies:** `M1–M7`.
- **Acceptance criteria:** `100%` pass on backend Jest, frontend Vitest, `tsc --noEmit`, `eslint .`, `vite build`, and all **16** Playwright scenarios with zero unhandled console errors or backend `500`s.
- **Testing requirements:** Full CI run + documented verification report with real command logs.

#### `T8.2` — Production Deployment Configuration, Bundle Audit & Staging Dry-Run
- **Objective:** Verify bundle sizes, CDN caching, VPS Docker Compose (`LiveKit + Coturn TLS + Valkey`), and deployment documentation before production release.
- **Frontend & Backend changes:** Verify `dist/` chunk split (`@livekit/components-react` and `@excalidraw/excalidraw` strictly async, landing bundle size unchanged); finalize `DEPLOYMENT_GUIDE.md` & `ENVIRONMENT_REQUIREMENTS.md`.
- **Dependencies:** `T8.1`.
- **Acceptance criteria:** Cold load `/` stays under baseline transfer size; WebRTC connects reliably over TLS `5349` TURN fallback behind simulated symmetric NAT firewall; staging health/ready endpoints pass cleanly.
- **Testing requirements:** `npm run build` bundle analyzer check + TURN relay smoke test + documented final release sign-off.
