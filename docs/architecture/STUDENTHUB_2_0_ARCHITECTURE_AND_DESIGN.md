# STUDENTHUB 2.0 — Repository-Grounded Product Redesign & Open-Source Architecture Proposal

> **Document Status:** Phase 1 Architecture & Product Design Deliverable (Pre-Implementation Review)  
> **Repository:** `platform-blueprint` (`StudentHub`)  
> **Cost Mandate:** Zero mandatory paid SaaS APIs for video, messaging, whiteboards, UI, or community spaces; 100% open-source, self-hostable core stack with honest infrastructure cost accounting.  
> **Evidence Basis:** All file paths, line numbers, models, routes, sockets, and metrics below were verified directly against the current repository working tree.

---

## Executive Legend (Classification Used Throughout)

Every capability in this specification is tagged explicitly as one of:
- **[EXISTING & WORKING]** — Verified in source code and wired end-to-end.
- **[EXISTING BUT INCOMPLETE]** — Partial backend/frontend exists; broken, siloed, or lacks real-time/persistence parity.
- **[NEW FUNCTIONALITY]** — Net-new product capability not yet present in the repo.
- **[PROPOSED REPLACEMENT]** — Replaces a paid SaaS dependency, external-link workaround, or volatile in-memory structure.
- **[EXTERNAL INFRASTRUCTURE REQUIRED]** — Requires running/deploying open-source server components, object storage, Redis/Valkey, or STUN/TURN relays in production.

---

## 1. Verified Repository Inventory

Recalculated directly across the working tree (excluding `node_modules`, `dist`, `.git`, `.local-mongodb`, and `coverage`):

| Artifact Area | Verified Repo Count | README Claimed | Status / Notes |
|---|---:|---:|---|
| Frontend Pages (`src/pages/**/*.ts(x)`) | **164** | 172 | `src/App.tsx` declares **168** `<Route path="...">` entries (including `*` fallback). |
| Frontend Components (`src/components/**/*.ts(x)`) | **348** | — | Radix UI (`@radix-ui/*`) + Tailwind CSS + Framer Motion + `lucide-react` shadcn wrappers. |
| Frontend Hooks (`src/hooks/**/*.ts(x)`) | **65** | — | Includes `useAuth.tsx`, `useTeams.ts`, `useTeamChat.ts`, `useStudyGroups.ts`, `useVirtualClassroom.ts`, `useCommunityFeed.ts`, `useRealtimeSync.ts`, `useCommandCenterData.ts`. |
| Backend Route Files (`backend/routes/*.js`) | **169** | 167 | Actual route filenames differ from speculative names in places (`skillSwapRoutes.js`, `teams.js`, not `skillSwap.js`/`teamHunt.js`). |
| Backend Controllers (`backend/controllers/*.js`) | **51** | 53 | Domain controllers including `teamController.js`, `directMessageController.js`, `ideaCircleController.js`, etc. |
| Backend Services (`backend/services/*.js`) | **35** | 34 | Includes `notificationService.js`, `videoService.js` (Daily.co), `geminiService.js`, `dashboardCache.js`, `teamMatchService.js`. |
| Backend Mongoose Models (`backend/models/*.js`) | **270** | 267 | Mongoose `9.7.3` schemas with sparse compound indexing across legacy chat collections. |
| Backend Socket Modules (`backend/sockets/*.js`) | **5** | — | `liveSessions.js`, `gdLiveSessions.js`, `teamChat.js`, `skillCircleChat.js`, `socketSecurity.js` + inline handlers in `backend/server.js`. |
| Backend Background Jobs (`backend/jobs/*.js`) | **11** | — | Includes `classroomCron.js`, `studyGroupCron.js`, `roommateDigestCron.js`, `healthMonitorJob.js`, `backupJob.js`. |
| Automated Tests | **15** Jest suites / **11** Vitest files | — | Backend uses `jest` + `mongodb-memory-server` + `supertest`; Frontend uses `vitest` + `@testing-library/react`. |

### Verified README vs. Reality Discrepancies
1. **"Synchronized whiteboards" (`README.md` §6–7):** **[PROPOSED REPLACEMENT / UNIMPLEMENTED]** — Repo-wide scan (`wbMatches`) confirms zero standalone whiteboard implementation (`Excalidraw` / `tldraw` / canvas sync). The word `whiteboard` appears **only** in `src/pages/MeetingRoom.tsx` as one toolbar string inside Jitsi's external iframe `TOOLBAR_BUTTONS`.
2. **Video Conferencing Providers:** **[EXISTING BUT INCOMPLETE / PROPOSED REPLACEMENT]** — Three disconnected implementations exist:
   - Virtual Classrooms use `@jitsi/react-sdk` (`src/pages/MeetingRoom.tsx`) defaulting to public `meet.jit.si` (triggers `membersOnly` moderator blocks).
   - Mentor 1:1 / AMA rooms use **Daily.co** (`backend/services/videoService.js`, `src/pages/VideoRoomPage.tsx`), which requires paid `DAILY_API_KEY`.
   - Hackathon Team Calls (`backend/models/TeamCallSession.js`) store only a raw user-pasted `external_video_url`.
3. **Paid Classrooms & Stripe References:** `VirtualClassroom.js` still carries `is_paid` and `price`, and `package.json` includes `@stripe/stripe-js` / `stripe`, though `VirtualClassroom.tsx` currently presents classrooms as free.

---

## 2. Existing Feature & Dependency Map

| Domain | Frontend Entry & Components | Backend Routes & Controllers | Models & Real-Time | Verification Classification |
|---|---|---|---|---|
| **Global Auth & Shell** | `src/hooks/useAuth.tsx`, `src/components/layout/{Header,AppShell,CommandPalette}.tsx`, `src/tokens.css` | `/api/auth`, `/api/users`, `/api/settings` | `User` (`role`: `user\|student\|recruiter\|admin`, `is_verified_host`), JWT cookies + Bearer | **[EXISTING & WORKING]** — Unified Cobalt/Slate theme & top navbar (`Learning`, `Career`, `Community`, `Services`). |
| **Community Feed & Discussions** | `Community.tsx`, `FeedLayout.tsx`, `PostComposer.tsx`, `PostItem.tsx`, `ThreadView.tsx`, `RichComposer.tsx`, `QABoard.tsx` | `/api/community`, `/api/community-feed`, `/api/forum`, `/api/qa` | `CommunityPost`, `CommunityComment`, `CommunityFollow`, `CommunityLike`, `CommunityPollVote`, `SavedCommunityPost`, `ForumThread`, `ForumReply`, `QAQuestion`, `QAComment` | **[EXISTING BUT INCOMPLETE]** — Two overlapping post routes (`/api/community` and `/api/community-feed`); `RichComposer` notes file uploads are incomplete (`image_urls` placeholder in `PostComposer.tsx`); not organized into Circle.so-style joinable Spaces. |
| **Direct Messaging** | `src/pages/MessagingPage.tsx` | `/api/direct-messages`, `directMessageController.js` | `DirectMessage` + Socket.IO `new_direct_message` | **[EXISTING BUT INCOMPLETE]** — Only mounted at `/alumni/connections/messages` in `src/App.tsx`; no general student DM inbox in top nav; schema embeds `messages: []` array (16MB limit risk). |
| **Study Groups** | `StudyGroups.tsx`, `StudyGroupDetail.tsx`, `GroupChat.tsx`, `GroupSessions.tsx`, `GroupSettings.tsx` | `/api/study-groups`, `/api/gd`, `/api/gd-live` | `StudyGroup`, `GroupMessage`, `GroupSession`, `GDLiveSession`, Socket `join_group_room`, `gdLiveSessions.js` | **[EXISTING & WORKING]** — Has chat, sessions, RSVPs, GD collaborative mode, and notification deep-links; misses persistent virtual study table + live Pomodoro/whiteboard co-study room. |
| **Skill Circles & Idea Circles** | `SkillSwap.tsx`, `CirclesView.tsx`, `InnovationHub.tsx`, `FeedbackCircles.tsx`, `IdeaLiveChat.tsx` | `/api/skill-swap`, `/api/idea-circles`, `/api/ideas`, `/api/brainstorm` | `SkillCircle`, `SkillCircleSession`, `SkillCircleMessage`, `IdeaCircle`, `CirclePost`, `BrainstormSession`, `BrainstormThought`, `skillCircleChat.js` | **[EXISTING BUT INCOMPLETE]** — Strong domain schemas, but fragmented UX across 4 separate pages instead of unified Topic/Interest Spaces with shared composer & presence. |
| **Team Hunt & Collaboration** | `TeamHunt.tsx`, `TeamHuntDetail.tsx`, `TeamDashboard.tsx`, `src/components/team/TeamChat.tsx` | `/api/teams`, `teamController.js`, `teamInviteController.js` | `Team`, `TeamMember`, `TeamApplication`, `TeamInvite`, `TeamMessage`, `TeamCallSession`, `sockets/teamChat.js` | **[EXISTING & WORKING]** (chat/files) / **[PROPOSED REPLACEMENT]** (`TeamCallSession` only stores `external_video_url`). |
| **Virtual Classrooms** | `VirtualClassroom.tsx`, `ClassPreview.tsx`, `MeetingRoom.tsx`, `HostDashboard.tsx`, `ClassroomRecap.tsx`, `MeetingSidebar.tsx`, `ClassroomChat.tsx`, `tabs/{AITab,ChatTab,PollsTab,QATab,ResourcesTab,SettingsTab}.tsx` | `/api/classrooms`, `classroomCron.js` | `VirtualClassroom`, `ClassroomParticipant`, `ClassroomPoll`, `ClassroomMessage`, `ClassroomCollection`, `ClassroomLearningPath` | **[EXISTING BUT INCOMPLETE]** — Rich metadata, polls, Q&A, AI recap; however, **two conflicting chat paths** exist (`ClassroomMessage` REST vs. in-memory `roomChatHistory` Map in `server.js`) and Jitsi points at public `meet.jit.si`. |
| **Mentor / AMA Video** | `Mentors.tsx`, `MentorProfilePage.tsx`, `VideoRoomPage.tsx`, `MentorChat.tsx` | `/api/mentors`, `/api/amas`, `/api/video`, `videoService.js` | `MentorBooking`, `MentorProfile`, `AMA`, `MentorChatHistory` | **[PROPOSED REPLACEMENT]** — Hard dependency on paid **Daily.co** REST API (`DAILY_API_KEY`). |
| **Events & Workshops** | `Events.tsx`, `EventCreate.tsx`, `EventDetail.tsx`, `EventManage.tsx` | `/api/events`, `/api/workshops` | `Event`, `EventRegistration`, `EventAttendance`, `EventBookmark`, `EventDiscussion`, `EventFeedback` | **[EXISTING & WORKING]** — Events can link directly to Community Spaces and live Classroom/Stage rooms in 2.0. |
| **Notifications & Presence** | `NotificationCenter.tsx`, `NotificationBell.tsx`, `GlobalSocketListener.tsx`, `NotificationSettings.tsx` | `/api/notifications`, `notificationService.js`, `web-push` | `Notification`, `NotificationPreference`, `notification:new` | **[EXISTING & WORKING]** — `NotificationCenter` creates a redundant 15s polling interval + its own socket while `GlobalSocketListener` uses `useSocket()`. Unread badges omit DM/call ring counts. |
| **Global Search** | `Header.tsx`, `CommandPalette.tsx`, `src/pages/Search.tsx`, `PlacementSearch.tsx` | `/api/search`, `/api/placement-search` | Queries `College`, `Event`, `Course`, `LearningPath`, `Idea`, `BrainstormSession`, `IdeaCircle`, `User`, `CommunityPost`, `RepairProvider`, `RoomRental`, `Roommate*` | **[EXISTING BUT INCOMPLETE]** — Does **not** index or search `VirtualClassroom`, `StudyGroup`, `SkillCircle`, `Team`, or `Message` records; `CommandPalette` only displays `colleges`, `events`, `courses`. |

---

## 3. Existing Communication Architecture Audit

StudentHub currently maintains **7 separate real-time/chat implementations** plus **9 feed/comment models**, with **5 structural defects** verified in source:

1. **Fragmented Schema Patterns:**
   - `DirectMessage` (`backend/models/DirectMessage.js`): embeds `messages: [...]` directly inside the thread document. As message history grows, documents approach MongoDB's 16 MB BSON limit, pagination is impossible without slicing whole arrays, and per-message reactions/threads/edits are awkward.
   - `GroupMessage`, `ClassroomMessage`, and `DirectMessage` have **zero compound sort/cursor indexes** (`{ conversationId: 1, _id: -1 }`), unlike `TeamMessage` (`{ team: 1, _id: -1 }`) and `SkillCircleMessage` (`{ circle: 1, createdAt: 1 }`).
2. **Volatile In-Memory Socket State (`backend/server.js`):**
   - `roomChatHistory` and `activeClassroomConnections` in `backend/server.js` (lines 872–1170) are plain Node.js `Map` instances. Any backend restart wipes classroom chat history, and horizontal scaling (>1 Node instance on Render/Docker) breaks chat sync, typing indicators, and duplicate-tab detection because there is **no Socket.IO pub/sub adapter** (`@socket.io/redis-adapter` / Valkey or `@socket.io/mongo-adapter`).
3. **Classroom Dual-Chat Split:**
   - `src/components/classroom/ClassroomChat.tsx` reads/writes persisted `ClassroomMessage` via REST, while `src/components/virtual-classroom/tabs/ChatTab.tsx` emits `send_chat_message` to the ephemeral `roomChatHistory` Map in `server.js`.
4. **Disconnected General Messaging UX:**
   - `src/pages/MessagingPage.tsx` uses `/api/direct-messages`, but is only reachable at `/alumni/connections/messages`. A student clicking a peer in `TeamHunt`, `StudyGroups`, `Community`, or `RoommateFinder` has no unified Messages Drawer or `/messages` route.
5. **Multiple Independent Socket Connections on Client:**
   - `NotificationCenter.tsx`, `useTeamChat.ts`, `GroupChat.tsx`, `MeetingRoom.tsx`, and `GlobalSocketListener.tsx` instantiate/manage separate Socket.IO connections instead of multiplexing domain rooms (`user:{id}`, `thread:{id}`, `classroom:{id}`, `call:{id}`) over one shared authenticated singleton socket.

---

## 4. Existing Classroom & Video Architecture Audit

1. **Public `meet.jit.si` Blocker (`src/pages/MeetingRoom.tsx`):**
   - `JITSI_DOMAIN` defaults to `meet.jit.si`, which enforces Jitsi's public `membersOnly` moderator-login requirement on newly created rooms, causing students/hosts to hit `conference.connectionError.membersOnly` and third-party Amplitude/Gravatar noise.
2. **Paid Daily.co Coupling (`backend/services/videoService.js` + `src/pages/VideoRoomPage.tsx`):**
   - Mentor 1:1 sessions & AMAs call `https://api.daily.co/v1/rooms` and `/meeting-tokens`. Without a paid `DAILY_API_KEY`, `/api/video/*` returns HTTP `503 DAILY_NOT_CONFIGURED`.
3. **External-Link-Only Team Calls (`backend/models/TeamCallSession.js`):**
   - `TeamCallSession` requires `external_video_url` pasted manually into a dialog (`TeamChat.tsx`), offering zero embedded audio/video, no incoming ring notification, and no participant WebRTC presence.
4. **Camera Blocked by Security Header (`backend/server.js:65` & `vercel.json`):**
   - `backend/server.js` line 65 sends:
     `Permissions-Policy: camera=(), microphone=(self), geolocation=(self)`
   - Setting `camera=()` **explicitly denies camera capture across the entire origin** (both local `getUserMedia` and cross-origin WebRTC/iframe embeds). `vercel.json` omits `Permissions-Policy` altogether. Under StudentHub 2.0, both origin policies must allow `camera=(self), microphone=(self)` (or include the self-hosted SFU origin if separated).
5. **No Native Collaborative Whiteboard or Ephemeral Breakout Engine:**
   - While `VirtualClassroom` has `ClassroomParticipant.group_name` and `ClassRecap` has AI summaries/transcripts, live canvas collaboration and host-controlled breakout rooms are absent.

---

## 5. Open-Source Technology Comparison

Evaluated strictly from official project documentation and OSI-approved license terms against StudentHub's cost, scale, self-hosting, and React/Node.js stack requirements:

### 5A. Real-Time Audio / Video Conferencing (SFU)

| Criterion | **LiveKit** *(Recommended Primary)* | **Jitsi Meet** (`Prosody` + `Jicofo` + `JVB`) | **mediasoup v3** |
|---|---|---|---|
| **Official Docs** | `docs.livekit.io` | `jitsi.github.io/handbook/` | `mediasoup.org/documentation/` |
| **License** | **Apache-2.0** (Permissive) | **Apache-2.0** (JVB/Jicofo/Meet), **MIT/X11** (Prosody) | **ISC** (Permissive) |
| **Architecture** | Single Go binary (Pion WebRTC SFU) + built-in TURN/TLS + optional Valkey/Redis for multi-node clustering | 4+ coupled services (`web`, `prosody` XMPP, `jicofo`, `jvb` Java SFU) | Low-level Node.js/Rust library spawning C++ `libuv` Workers (`Worker → Router → Transport → Producer/Consumer`); requires building your own signaling, room state, simulcast control, and TURN orchestration |
| **UI Integration with React 18** | Native React UI primitives (`@livekit/components-react`, `livekit-client`) rendered directly inside StudentHub's Tailwind + Radix layout — **zero iframe walls** | Embeds heavy external Jitsi web app via `@jitsi/react-sdk` `<iframe>` or deep lib-jitsi-meet rewrite | Completely unopinionated (`mediasoup-client`); must hand-build every hook, tile layout, active-speaker detector, reconnect state machine, and track subscriber |
| **Auth & Permissions** | Backend signs short-lived **JWT room tokens** with granular grants (`roomJoin`, `canPublish`, `canPublishData`, `roomAdmin`) verified natively by LiveKit server | JWT validated by Prosody (`mod_auth_jwt` HMAC or RS256); room moderation tied to XMPP affilations | 100% custom in Node.js signaling |
| **Cost & Ops Footprint** | **Lowest ops overhead for full SFU:** 1 Go binary + built-in TURN (TLS port `5349`) on a single 2–4 vCPU VPS for 100s of streams; single-command Docker (`livekit-server --dev` locally!) | Heavier RAM/JVM (`jvb` + `jicofo` + `prosody` + `nginx`), tricky container hostname/NAT config (`DOCKER_HOST_ADDRESS`) | Minimal RAM/CPU per stream in C++, **high engineering maintenance cost** (months to match LiveKit simulcast, ICE restart, and reconnect quality) |
| **Verdict for StudentHub** | **PRIMARY PICK.** Runs seamlessly locally (`livekit-server --dev`), embeds natively inside React without iframes, unifies Classrooms, 1:1 Calls, Study Tables & Team Huddles, and scales cleanly via Valkey (`BSD-3-Clause`). | **TRANSITIONAL FALLBACK.** Keep `@jitsi/react-sdk` only via self-hosted Docker or `VITE_JITSI_DOMAIN` override during Phase 2–3 migration, then deprecate. | **NOT RECOMMENDED NOW.** Overkill low-level complexity for a product team unless needing custom SFU packet-level media pipelines later. |

### 5B. Real-Time Messaging & Pub/Sub

| Criterion | **Custom Socket.IO 4 + Mongoose + Valkey/Redis Adapter** *(Recommended)* | **Matrix (`Synapse` / `Dendrite`)** |
|---|---|---|
| **License** | Socket.IO (**MIT**); Valkey (**BSD-3-Clause**); MongoDB (**SSPL** — already StudentHub's DB) | Synapse (**AGPL-3.0-or-later**) |
| **Architecture Fit** | Directly consolidates StudentHub's existing **5 Socket modules + Mongoose auth (`req.user`)** with zero duplicate user accounts or E2EE key-recovery friction | Separate Python/Rust homeserver + **PostgreSQL** requirement + separate Matrix MXID identity sync + heavy worker topology for scaling |
| **Horizontal Scaling** | `@socket.io/redis-adapter` backed by **Valkey** (drop-in open-source BSD fork of Redis) or `@socket.io/mongo-adapter` (zero extra infra at small scale via existing MongoDB Replica Set Change Streams) | Requires Synapse Workers + PostgreSQL + Redis |
| **Verdict** | **PRIMARY PICK.** Unifies all 7 chat silos into one normalized `Conversation` + `Message` engine over existing JWT + Socket.IO, scaled initially via `@socket.io/mongo-adapter` or Valkey (`@socket.io/redis-adapter`). | **REJECTED.** AGPL-3.0 copyleft obligations, mandatory PostgreSQL dependency, and split user/auth store add massive unnecessary complexity. |

### 5C. Collaborative Whiteboard

| Criterion | **Excalidraw (`@excalidraw/excalidraw`)** *(Recommended)* | **WBO (WebWhiteboard)** |
|---|---|---|
| **License** | **MIT** (Permissive) | **AGPL-3.0** (Copyleft) |
| **Architecture Fit** | React 18 component embedded directly inside Virtual Classrooms, Study Rooms, and Team/Idea Workspaces; sync deltas (`scene_update` / `pointer_update`) broadcast over **StudentHub's existing Socket.IO room** (or LiveKit DataChannel) and snapshots saved to MongoDB / S3-compatible MinIO | Standalone Node app (`lovasoa/wbo`) requiring separate iframe/container and AGPL source disclosure if modified for hosted service |
| **Verdict** | **PRIMARY PICK.** Native React + MIT license + offline JSON snapshot export directly into `ClassroomRecap` and Study Group resources. | **REJECTED.** AGPL-3.0 license and coarse vector feature set. |

---

## 6. Recommended Zero-Subscription Architecture

A unified, modular monolith + single Go SFU topology — zero paid SaaS APIs, self-hostable on one VPS via Docker Compose or split cleanly across free/low-cost PaaS + VPS nodes:

```mermaid
flowchart TB
    subgraph Client ["Client SPA (React 18 + TypeScript + Vite + Radix UI)"]
        Shell["Unified Workspace Shell + Top Bar + Quick Switcher"]
        LiveUI["LiveKit React SDK + Excalidraw Canvas"]
        ChatUI["Unified Inbox & Space Chat Client (Singleton Socket.IO)"]
    end

    subgraph Edge ["Edge / Reverse Proxy (Caddy / Nginx / Vercel)"]
        TLS["HTTPS + WSS + Strict CSP & Permissions-Policy: camera=(self), microphone=(self)"]
    end

    subgraph AppTier ["StudentHub Core API & Real-Time Engine (Express 5 + Node.js)"]
        REST["Unified REST Controllers + Rate Limit + DOMPurify"]
        SocketGW["Unified Socket.IO Gateway (Auth, Spaces, Conversations, Calls, Whiteboard Sync)"]
        Adapter["@socket.io/redis-adapter (Valkey) or @socket.io/mongo-adapter"]
        Cron["Node-Cron Workers (Reminders, Digest, Recording Cleanup)"]
    end

    subgraph MediaTier ["Self-Hosted Media & Storage Tier (Docker Compose / VPS)"]
        LiveKit["LiveKit Server (Apache-2.0 SFU + Built-in TURN/TLS 5349)"]
        Coturn["Optional Dedicated Coturn (BSD-3-Clause STUN/TURN)"]
        MinIO["S3-Compatible Object Storage (MinIO / Garage / Local Disk in Dev)"]
    end

    subgraph DataTier ["Persistence & Cache"]
        Mongo[("MongoDB 8 (Normalized Conversations, Messages, Spaces, Classrooms)")]
        Valkey[("Valkey (BSD-3-Clause): Presence, Rate Limits, Socket Pub/Sub, LiveKit Cluster")]
    end

    Client -->|HTTPS REST| Edge --> REST
    Client <-->|WSS Socket.IO| Edge <--> SocketGW
    Client <-->|WebRTC SRTP / ICE / TURN| LiveKit
    LiveKit -.->|Token Auth (JWT API Key/Secret)| REST
    LiveKit -.->|Webhooks (room_started/ended, egress)| REST
    LiveKit <-->|Multi-node state| Valkey
    SocketGW <--> Adapter <--> Valkey
    REST --> Mongo
    SocketGW --> Mongo
    REST -->|Presigned PUT/GET| MinIO
```

### Licensing Compliance Matrix
- **React, Vite, Tailwind, Radix UI, Framer Motion, Socket.IO, `@excalidraw/excalidraw`:** **MIT**
- **Express, livekit-server, `@livekit/components-react`, `livekit-server-sdk`:** **MIT / Apache-2.0**
- **Coturn / Valkey:** **BSD-3-Clause**
- **MongoDB Community / Atlas:** **SSPL** (existing DB; avoid running MongoDB as a third-party DBaaS product, standard app usage is compliant)

---

## 7. Honest Infrastructure Cost Considerations

Open-source software eliminates **per-seat, per-minute, and API SaaS subscriptions** (saving hundreds to thousands/month vs. Daily.co, Circle.so, Agora, or Twilio), **never** hardware, bandwidth, or domain costs:

| Tier / Scale | Recommended Hosting Setup | Estimated Monthly Cost* | Notes |
|---|---|---|---|
| **Local Development** | `npm run dev` + local MongoDB + `livekit-server --dev` + local `./uploads` disk | **\$0 / mo** | Full live video, screenshare, whiteboard, DMs, and sockets run offline on localhost. |
| **Early Production / MVP (<500 MAU, <25 concurrent video)** | Vercel Hobby/Pro (`\$0–20`) or single **4 vCPU / 8 GB VPS** (Hetzner/OVH/DO with **20 TB included egress** ~\$12–25/mo) running Express + LiveKit + Valkey + Coturn + Caddy + Atlas Free/Shared (`\$0–9`) | **~\$15 – \$45 / mo** | **Avoid AWS/GCP/Azure egress (`\$0.05–\$0.09/GB`)** for video TURN/SFU traffic; bundled-bandwidth VPS providers keep video bills flat. |
| **Growth Campus Scale (5,000 MAU, 150 concurrent video)** | Managed/Dedicated MongoDB + 2x App Nodes + Dedicated 8 vCPU LiveKit+TURN Node + Cloudflare R2/S3/MinIO object storage (`~1–3 TB` egress/recordings) | **~\$80 – \$180 / mo** | Recordings (optional LiveKit Egress / GStreamer) are the highest CPU/storage driver — keep recordings **opt-in** for hosts/workshops and auto-expire raw uploads or compress via Opus/WebM. |

*\*Estimates reflect realistic third-party VPS/storage/domain pricing, not zero-cost illusions. TURN relays handle ~15–30% of WebRTC calls behind strict campus/corporate NATs and roughly double relay interface traffic per active relayed participant.*

---

## 8. Product Information Architecture (StudentHub 2.0)

Unifying StudentHub around **5 clear pillars** instead of scattered disconnected modules:

1. **Workspace Home (`/dashboard` + Public `/` Showcase):** Actionable Command Center showing active live rooms right now, unread messages/spaces, upcoming classrooms/events, placement/study streaks, and pending team/study invites.
2. **Community & Spaces (`/community` + `/spaces/:slug` + `/qa-board` + `/events`):** Circle.so-style **Spaces Hub** unifying:
   - *Global & Campus Feeds* (`CommunityPost`)
   - *Topic Spaces* (unifying `StudyGroup`, `SkillCircle`, and `IdeaCircle` into joinable Spaces with **Posts**, **Live Chat Channel**, **Study Table Video**, **Shared Notes**, and **Scheduled Sessions**)
   - *Events & Workshops* (`/events`)
3. **Messages & Calls (`/messages` + `/calls/:callId`):** Discord/Slack-lite student communication inbox:
   - Unified **1:1 DMs**, **Group Chats**, **Team Huddles**, and **Mentor/Housing Threads**
   - Native **1:1 & Group Audio/Video Calling** with global incoming-call ring modal & PiP active call dock
4. **Live Classrooms & Study Rooms (`/classrooms` + `/study-rooms` + `/room/:id`):**
   - *Structured Classrooms* (`/classrooms`): Scheduled lectures, webinars, interactive Q&A, live polls, host moderation, **LiveKit video + Excalidraw whiteboard**, and **AI Recaps** (`/classroom/:id/recap`)
   - *Always-On / Drop-In Study Rooms* (`/study-rooms`): Silent/ambient Pomodoro co-study tables, cam-optional study cubes, shared group tasks, and whiteboard scratchpads
5. **Career, Teams & Campus Services (`/placement`, `/team-hunt`, `/mentors`, `/college-insights`, `/hostels`, `/repair`):** Existing rich domain modules plugged seamlessly into **Messages**, **Spaces**, **LiveKit Video**, and **Universal Search** (`Cmd+K`).

---

## 9. Complete Navigation Proposal (Desktop & Mobile)

### Desktop Top Bar (`64px` fixed, `Header.tsx` Evolution)
Preserve StudentHub's clean `"Focus Slate & Cobalt"` aesthetic and top-bar grammar (`Explore` / grouped mega-dropdowns), refining top-level links to max **5 uncluttered groups + utility tray**:

| Slot | Item | Target / Action | Notes |
|---|---|---|---|
| **Brand** | `StudentHub` Cobalt mark | `/` or `/dashboard` | `[EXISTING]` |
| **Nav 1** | **Home** *(when signed in)* | `/dashboard` | Command Center overview `[EXISTING]` |
| **Nav 2** | **Community** *(Dropdown)* | `/community` (Feed & Spaces), `/study-groups` (Study Spaces), `/qa-board`, `/events`, `/mentors`, `/innovation-hub` | Elevated Circle-style Space Switcher in sub-rail `[CONSOLIDATED]` |
| **Nav 3** | **Live Rooms** *(Dropdown)* | `/classrooms` (Live Classrooms), `/study-rooms` (Drop-in Co-Study), `/host-dashboard`, `/quizzes` (Live Arena) | Direct Live Counter badge (`3 Live`) `[NEW + CONSOLIDATED]` |
| **Nav 4** | **Career & Teams** *(Rich Dropdown)* | `/team-hunt` (Teams), `/placement` (Placement Hub), `/placement/dsa`, `/resume-builder`, `/roadmaps`, `/ai-mentor` | `[EXISTING]` |
| **Nav 5** | **Campus** *(Dropdown)* | `/college-insights`, `/notes`, `/hostels`, `/roommate-finder`, `/room-rentals`, `/repair` | `[EXISTING]` |
| **Utility 1** | **Global Search Pill** | Opens `CommandPalette` (`Cmd/Ctrl + K`) -> `/search` | Upgraded to search Spaces, Classrooms, People & Messages `[PROPOSED REPLACEMENT]` |
| **Utility 2** | **Messages Quick Drawer / Inbox** | `/messages` + quick popover showing unread DMs & Team chats + unread badge | `[NEW FUNCTIONALITY]` |
| **Utility 3** | **Notifications Bell** | Unified popover + `/notifications` full inbox | Consolidated via `useSocket()` (removes duplicate 15s polling) `[ENHANCED]` |
| **Utility 4** | **Theme + User Menu** | Profile (`/profile/:id`), Availability Status (`Online / Studying / In Call / DND`), Settings (`/settings`), Sign Out | `[ENHANCED]` |

### Persistent Contextual Left Rail *(Inside Workspace Routes Only)*
- Shown ONLY on `/community*`, `/spaces*`, `/messages*`, `/study-rooms*`, `/team-hunt/:id` — keeping Landing (`/`) and single-focus readers (`/notes`, `/resume-builder`) distraction-free (`max-width: 1520px`).
- **Mobile Navigation (`< 1024px`):**
  - Top Compact Header (`Search`, `NotificationBell`, `ThemeToggle`, Hamburger Drawer for Career/Campus/Host/Admin tools).
  - **Persistent 5-Tab Bottom App Bar** *(authenticated mobile viewports)*: `Home` (`/dashboard`) · `Spaces` (`/community`) · `Messages` (`/messages`, unread badge) · `Live` (`/study-rooms` & `/classrooms`) · `Career` (`/placement`).

---

## 10. Community & Communication UX (Circle.so + Unified Comms)

### Unified Community Spaces Model
Instead of forcing students to learn 4 separate UIs (`Community`, `StudyGroups`, `SkillSwap`, `IdeaCircles`), every group becomes a **Space** rendered inside a consistent 3-column Circle-inspired layout:
- **Left Rail (`248px`):** Joined Spaces grouped by category (*Campus Official*, *Study Circles*, *Skill & Idea Labs*, *Teams*), live indicator dot when a room audio/video huddle is active, `+ Create / Discover Spaces`.
- **Center Canvas:** Tabs along the Space header: `Feed (Posts & Polls)` · `Real-Time Chat` · `Study Table (Audio/Video)` · `Resources & Notes` · `Events`.
- **Right Rail (`300px` on `>=1280px`):** Space Info, Active Members Online, Pinned Resources/Whiteboards, Upcoming Sessions.

### Unified Messaging & Calling (`Messages` Inbox)
- Single `/messages` split-pane view (Inbox list `320px` + Active Thread + Thread Info/Media Drawer) filtering by `All`, `Direct (1:1)`, `Teams`, `Study Spaces`, and `Housing/Mentors`.
- **Rich Message Capabilities:** Markdown, code blocks, image/PDF attachments (MinIO/local safe upload), emoji reactions, `@mentions`, thread replies, typing indicators, online presence dot, and read receipts (`readBy`).
- **One-Click Call Escalation:** Every 1:1 DM header, Team header, and Study Space includes **Audio Call (`Phone`)** and **Video Call (`Video`)** buttons:
  - Triggers `call:invite` via Socket.IO -> renders a **Global Incoming Call Toast/Modal** (`Accept Audio`, `Accept Video`, `Decline`) inside `GlobalSocketListener.tsx` regardless of which StudentHub page the recipient is browsing.
  - Joining spins up a **LiveKit room token** scoped strictly to verified conversation participants (`team`, `dm`, `study_space`, `mentor_booking`).
  - Minimizing navigates back to browse notes/community while keeping a floating **Picture-in-Picture mini-call bar**.

---

## 11. Classroom & Study-Room UX

### Virtual Classrooms (`/classrooms` -> `/classroom/:id`)
1. **Pre-Join Greenroom (`/class-preview/:id`):** Camera/Mic hardware test via `livekit-client`, device selector, display-name & privacy check, host notice, and waitlist/invite-code entry (verified free of payment gates).
2. **Active Live Classroom Stage (`/classroom/:id`):**
   - **70% Primary Stage:** Adaptive LiveKit Grid/Speaker layout + Screen Share + **Toggleable Embedded Excalidraw Whiteboard Tab** (host controls *View-Only* vs. *Co-Edit* permissions for students).
   - **30% Dockable Right Sidebar (`MeetingSidebar`):**
     - **Chat** (Persisted via `ClassroomMessage` + Socket.IO — replacing volatile `roomChatHistory` Map! Supports `everyone` / `hosts_only` / `disabled` + private host whispers)
     - **Q&A** (Upvotable student questions + Host *Mark Answered*)
     - **Polls** (Instant Socket.IO results bar chart)
     - **People & Moderation** (Raise Hand queue, Host *Mute Student*, *Co-Host*, *Lock Room*, **Breakout Rooms** using LiveKit sub-rooms `classroom:{id}:breakout:{n}`)
     - **Resources & AI Assistant** (Shared materials + Gemini Q&A context)
3. **Post-Session Recap (`/classroom/:id/recap`):** Recording playback (if host opted in), Excalidraw whiteboard SVG/PNG snapshot archive, full persisted chat log, Gemini AI summary & action items, and 5-star feedback.

### Always-On Drop-In Study Rooms (`/study-rooms`)
- Distinct from formal Classrooms: lightweight, self-service peer rooms (`2–16` students) filtered by subject/exam (`DSA Grind`, `GATE/CAT`, `Midterm Focus`, `Open Lo-Fi Desk`).
- **Workspace Split:** Shared **Pomodoro Focus Timer** (25/5 synced via server timestamp) + **LiveKit Camera-Optional Tiles** + **Shared Task Checklists** + **Collaborative Excalidraw Scratchpad** + Ambient Focus Sounds (client-side Web Audio / local static audio).

---

## 12. Actual Screen Designs (18 Core Screens)

All screen blueprints below use StudentHub's existing design system tokens (`--bg-canvas`, `--bg-surface`, `--brand-primary: #2563EB`, `Inter`, `JetBrains Mono`, `rounded-xl`, crisp `1px` `--border-default`) and existing Radix/shadcn primitives (`Card`, `Tabs`, `CommandDialog`, `ResizablePanel`, `Sheet`, `ScrollArea`, `Badge`, `Avatar`).

### Visual Component Blueprints (ASCII Layout Wireframes + Component Specs)

#### Screen 1: Redesigned Home / Student Landing (`/` — `Index.tsx`)
```text
+-----------------------------------------------------------------------------+
| [Logo StudentHub]   Community v   Live Rooms v   Career v   Campus v  [CmdK]|
+-----------------------------------------------------------------------------+
| HERO (Clean Centered Typography + Motion Reveal)                            |
|   "Where students learn, build teams & launch careers — together."          |
|   [ Join Free Workspace -> ]   [ Explore Live Rooms ]                       |
|   +---------------------------------------------------------------------+   |
|   | Autoplay 1080p Hero Walkthrough Frame (Only Mute & Close controls)  |   |
|   +---------------------------------------------------------------------+   |
+-----------------------------------------------------------------------------+
| LIVE PULSE STRIP:  (•) 4 Live Classrooms · 12 Open Study Tables · 38 Teams |
+-----------------------------------------------------------------------------+
| 4-PILLAR INTERACTIVE SHOWCASE CARDS:                                        |
| [Spaces & Feed] [Unified Chat & Video Calls] [Live Classrooms + Board] [AI] |
+-----------------------------------------------------------------------------+
```
- **Reuses:** `Hero`, `ScrollReveal`, `ParallaxLayer`, Radix `NavigationMenu`. **Adds:** Live open-room pulse pill strip from public `/api/discovery/pulse`.

#### Screen 2: Community Discovery Hub (`/community` — `Community.tsx`)
- **Layout:** Left Space Filter Sidebar (`240px`: *All Feeds*, *Campus Official*, *Tech & CS*, *Study Circles*, *Skill Labs*, *Hostels/Life*) + Main 2-col Space Cards Grid (`badge` live count, member avatars, *Join Space* / *Enter* CTA) + Top Trending Discussions strip.

#### Screen 3: Community Home Feed & Space View (`/spaces/:slug` & `/community`)
```text
+------------------+----------------------------------------+-----------------+
| SPACES RAIL 248px| # dsa-interview-prep       [Live Call] | SPACE INFO 300px|
| * My Spaces      | [Feed] [Chat] [Study Table] [Files]    | 412 Members     |
|   # dsa-prep (3) |----------------------------------------| (•) 18 Online   |
|   # hackathon-ai | [RichComposer: Post, Poll, Image, Code]|-----------------|
|   # vit-campus   |----------------------------------------| Pinned Board:   |
| * Suggested      | [PostCard] Author · 12m ago · [Question| Excalidraw Notes|
| + New Space      |  "Best DP patterns for OA?" [14 replies]| Upcoming Session|
+------------------+----------------------------------------+-----------------+
```

#### Screen 4: Space Post / Thread Detail (`/community/post/:id` — `PostDetail.tsx` & `ThreadView.tsx`)
- Breadcrumb (`Community > #dsa-prep > Thread`), full Markdown/code post card (`RichText`), upvote/bookmark/follow actions, live nested reply composer, and real-time `community_post_{id}` new-comment toast/append.

#### Screen 5: 1:1 Direct Messaging (`/messages?thread=:id` — Evolved `MessagingPage.tsx`)
```text
+--------------------------+--------------------------------------------------+
| MESSAGES  [New Chat +]   | (@) Ananya Sharma  (• Online)  [Phone] [Video]   |
| [Search DMs, Teams...]   |--------------------------------------------------|
| [All][DMs][Teams][Spaces]|   Ananya 14:02: Hey, pushed the backend PR!      |
| > Ananya Sharma     2m * |                  You 14:03: Joining call in 2m.  |
|   Team Alpha (4)   15m   |   [Attachment Card: architecture_v2.pdf  1.2 MB] |
|   DSA Study Grp    1h    |--------------------------------------------------|
|   Hostel Query     1d    |  Ananya is typing...                             |
|                          | [+ File] [Emoji] [Type message...]        [Send] |
+--------------------------+--------------------------------------------------+
```

#### Screen 6: Group / Team / Space Chat View (`/messages?thread=:groupId` & Embedded `TeamChat` / `GroupChat`)
- Same unified `ConversationThread` component mounted both full-page in `/messages` and inline inside `TeamHuntDetail`, `StudyGroupDetail`, and Space `Chat` tab — eliminating 4 divergent chat UIs.

#### Screen 7: Incoming Call Overlay (`GlobalSocketListener.tsx` Portal)
- Fixed top-right/centered elevated Radix Card (`z-50`, `--shadow-lg`) with caller avatar, space/DM context (`"Hackathon Team Alpha · Video Huddle"`), pulsing emerald ring indicator, **`Decline` (`destructive`)**, **`Audio Only` (`secondary`)**, and **`Join Video` (`primary`)** + optional subtle Web Audio ringtone toggle.

#### Screen 8: Active 1:1 & Group Audio/Video Call Modal / PiP (`/calls/:callId`)
- Native **LiveKit** `<LiveKitRoom>` surface rendered in Cobalt Dark (`#0B0F17` frame): responsive participant tile grid, speaking halo border, screen-share spotlight, inline toggleable **Chat Drawer**, and compact dockable control bar (`Mic`, `Camera`, `Screen Share`, `Whiteboard`, `Minimize PiP`, `Leave Call`). Minimize shrinks to a draggable bottom-right `240x136` PiP video widget so users can check notes/dashboard mid-call!

#### Screen 9: Classroom Discovery & Greenroom (`/classrooms` & `/class-preview/:id`)
- Tabbed Classroom Discovery (`Live Now`, `Upcoming`, `My Registered`, `Learning Paths`, `Past Recaps`) with Cobalt *"Free · Open Access"* badges (zero pricing clutter), instant subject/host filter pills, and clean Pre-Join Device Check card before entering live video.

#### Screen 10: Active Live Classroom + Whiteboard (`/classroom/:id` — `MeetingRoom.tsx` 2.0)
```text
+-----------------------------------------------------------------------------+
| [< Exit]  System Design Lecture #4  (• LIVE 42:18)  [Students: 38]  [Lock]  |
+---------------------------------------------------+-------------------------+
| [ Video Stage ] [ Whiteboard (Excalidraw) ]       | [Chat][Q&A][Polls][Ppl] |
|                                                   | +---------------------+ |
|   +------------------+  +------------------+      | | Persisted Classroom | |
|   |  Host Video/     |  | Co-Host /        |      | | Message Stream      | |
|   |  Screen Share    |  | Active Speaker   |      | | (Reply / React /    | |
|   +------------------+  +------------------+      | |  Host Only toggle)  | |
|   (or Full Embedded Excalidraw Collaborative      | +---------------------+ |
|    Canvas with Host Draw-Lock & PNG Export)       | [Ask / Send message...] |
+---------------------------------------------------+-------------------------+
| [Mic] [Cam] [Share] [Raise Hand] [Breakouts] [Reactions]      [End/Leave]   |
+-----------------------------------------------------------------------------+
```

#### Screen 11: Study Room Discovery (`/study-rooms`)
- Filter bar (`Focus Topic`, `Silent vs. Discussion`, `Seats Available`), live room cards showing **active Pomodoro timer phase** (`Focus 18:24`), occupant avatar stack (`4/8 seats`), and one-click *Grab a Seat*.

#### Screen 12: Active Co-Study Room (`/study-rooms/:id`)
- Top synchronized **Pomodoro Bar** (`25:00 Focus` / `5:00 Break` + ambient sound selector), center split (`Small Camera Tiles` + `Collaborative Excalidraw Scratchpad`), and compact right panel for shared **Session Goals Checklist** & **Room Chat**.

#### Screen 13: Team Workspace (`/team-hunt/:id` — `TeamHuntDetail.tsx` 2.0)
- Unified Hackathon/Project Team hub with 5 clean tabs: `Overview & Roles`, `Team Chat & Files`, `Native Video Huddle` *(starts/joins LiveKit room immediately via `TeamCallSession`)*, `Whiteboard`, and `Audit & Tasks`.

#### Screen 14: Events & Workshops Hub (`/events` & `/events/:id`)
- Calendar + Card toggle, instant RSVP with `.ics` export, linked *Discussion Space* thread directly below event details, and *Join Live Stage* button linking seamlessly to the event's LiveKit Classroom when live.

#### Screen 15: Universal Command Search (`/search` + `CommandPalette.tsx`)
- `Cmd+K` instant modal grouping hits across **8 entity types**: `People`, `Spaces`, `Live Classrooms`, `Study Rooms`, `Events`, `Notes/Resources`, `Teams`, and `Messages` (subject to authorization), plus full tabbed `/search?q=...` page.

#### Screen 16: Unified Notification Center (`NotificationBell` + `/notifications`)
- Grouped tabs (`All`, `Mentions & Replies`, `Messages & Calls`, `Invites & Approvals`, `System & Reminders`) backed by a single socket listener + deep-link navigation (`notificationService.js`).

#### Screen 17: Student Profile & Cross-Module Activity (`/profile/:id` — `UserProfile.tsx`)
- Header card with university/verification badge, *Message* (opens 1:1 DM) & *Follow* actions, Verified Skills & Badges (`Quiz`, `DSA`, `SkillSwap`), Joined Spaces, Public Events/Classrooms hosted, and Activity Streak heatmap.

#### Screen 18: Workspace Dashboard / Command Center (`/dashboard` — `DashboardOverview.tsx` 2.0)
- Clean 3-row executive layout:
  1. **Live Action Strip:** Active Classrooms/Calls you're invited to + Unread DM count + Pending Team/Group approvals.
  2. **KPI & Streak Cards:** Study Streak, Quiz Readiness, Notes Impact, Upcoming Sessions.
  3. **2-Col Grid:** Left = *My Active Spaces & Recent Conversations*; Right = *Interactive Weekly Calendar & Next Deadlines*.

---

## 13. Data Model Strategy (Keep, Extend, Unify, Replace)

**Zero-Breaking-Change Principle:** Keep all existing collections/endpoints operational during phased rollout; introduce unified normalized models and backfill via idempotent migration scripts.

| Model Category | Strategy | Concrete Schema / Index / API / Socket Changes |
|---|---|---|
| **Messaging (`DirectMessage`, `GroupMessage`, `TeamMessage`, `SkillCircleMessage`, `ClassroomMessage`, `RoommateChat`, `RoomRentalChat`)** | **[PROPOSED REPLACEMENT / UNIFY]** | Introduce two properly indexed core collections:<br/>1. **`Conversation`**: `{ type: 'dm'\|'group'\|'team'\|'space'\|'classroom'\|'housing'\|'mentor', contextRef: { model, id }, participants: [{ userId, role, joinedAt, lastReadAt, mutedUntil }], title, lastMessageAt, lastMessagePreview }` with indexes `{ 'participants.userId': 1, lastMessageAt: -1 }` and `{ 'contextRef.model': 1, 'contextRef.id': 1 }`.<br/>2. **`Message`**: `{ conversationId, senderId, content, type: 'text'\|'file'\|'system'\|'call_log', parentMessageId, attachments: [...], reactions: [{ emoji, userId }], readBy: [{ userId, readAt }], deletedAt }` with cursor index `{ conversationId: 1, _id: -1 }`.<br/>*Migration:* Backfill `DirectMessage.messages[]` into `Conversation` + `Message` so 16 MB BSON limit is permanently eliminated, and persist Classroom chat into `Message` instead of `server.js` RAM Map! Legacy `/api/direct-messages` becomes a thin compatibility shim over `Conversation`/`Message`. |
| **Community Spaces (`StudyGroup`, `SkillCircle`, `IdeaCircle`)** | **[EXTEND + WRAP]** | Keep existing `StudyGroup`, `SkillCircle`, and `IdeaCircle` collections intact so zero existing URLs/data break, and link them via a lightweight **`CommunitySpace`** directory model `{ slug, name, description, category, privacy, linkedEntity: { model: 'StudyGroup'\|'SkillCircle'\|'IdeaCircle'\|'College'\|'Custom', id }, conversationId, defaultRoomConfig, memberCount }` with `{ slug: 1 }` unique & `{ category: 1, memberCount: -1 }` indexes. Add `spaceId` optional ref on `CommunityPost`. |
| **Video Calls & Sessions (`TeamCallSession`, `VirtualClassroom`, `MentorBooking`, `GroupSession`)** | **[PROPOSED REPLACEMENT / EXTEND]** | Add unified **`MediaRoom`** model `{ roomName (unique), sourceType: 'classroom'\|'study_room'\|'dm_call'\|'team_huddle'\|'mentor_call', sourceId, provider: 'livekit'\|'jitsi_fallback', hostId, activeParticipants: [{ userId, joinedAt }], whiteboardDocId, status: 'ringing'\|'active'\|'ended', startedAt, endedAt }` with `{ sourceType: 1, sourceId: 1, status: 1 }`. Update `TeamCallSession` to make `external_video_url` optional and reference `mediaRoomId` + `roomName`. Add **`StudyRoom`** model for always-on Pomodoro drop-in rooms. |
| **Whiteboards** | **[NEW FUNCTIONALITY]** | **`WhiteboardBoard`**: `{ ownerType, ownerId, title, sceneVersion, snapshotUrl (MinIO/local), elementsJson (capped/versioned), updatedBy, lastSavedAt }` + Socket events `whiteboard:join`, `whiteboard:scene_delta`, `whiteboard:pointer`, `whiteboard:save_snapshot`. |
| **Search** | **[EXTEND]** | Extend `GET /api/search` (`backend/routes/search.js`) to add `classrooms`, `studyRooms`, `spaces`, and `teams` (with text/compound indexes on `title`/`name` + privacy filtering). |

### Consolidated REST & Socket.IO Contract Additions
- **REST:** `/api/conversations` (`GET`, `POST`, `/:id/messages`, `/:id/read`), `/api/spaces` (`GET`, `POST`, `/:slug`, `/:slug/join`), `/api/media/token` (`POST` — verifies membership/role and mints LiveKit JWT), `/api/media/calls/initiate|accept|decline|end`, `/api/study-rooms` (`GET`, `POST`, `/:id/join`, `/:id/timer`), `/api/whiteboards/:id`.
- **Unified Socket Events (Over Single `useSocket()` Client):**
  - `conv:join`, `conv:leave`, `conv:message`, `conv:typing`, `conv:reaction`, `conv:read`
  - `call:invite`, `call:ringing`, `call:accept`, `call:decline`, `call:ended`
  - `classroom:join`, `classroom:chat`, `classroom:poll_update`, `classroom:qa_update`, `classroom:mode`, `classroom:breakout`
  - `study:timer_sync`, `whiteboard:delta`, `whiteboard:cursor`

---

## 14. Integration Strategy Across Modules

1. **Auth & Identity Continuity:** Single JWT + `authMiddleware` / `socketSecurity.js` authenticates REST, Socket.IO, and LiveKit token minting (`/api/media/token`). Zero separate chat passwords or guest-token hacks.
2. **Deep-Linking From Existing Modules to Comms & Video:**
   - **Team Hunt -> Unified Comms:** Team members get an automatic `Conversation` (`type: 'team'`) and a native *"Start Team Huddle"* button creating a `MediaRoom` via LiveKit (keeping old `TeamCallSession` read-only history working).
   - **Mentors / AMAs -> LiveKit:** `videoService.js` swaps Daily.co REST calls behind a clean `MediaProvider` interface (`livekit` default; zero Daily.co key needed; `/video/:id` renders LiveKit room inside `VideoRoomPage.tsx`).
   - **Events -> Live Spaces & Classrooms:** Every approved Event can auto-link a `CommunitySpace` thread for attendee Q&A and launch a `VirtualClassroom`/Stage `MediaRoom` for virtual/hybrid events.
   - **Housing & Repair:** Existing `RoommateChat` / `RoomRentalChat` surface in `/messages` under the `Housing` filter pill via backward-compatible adapters without altering booking/hold concurrency locks (`RepairSlotHold`).
3. **Backward Compatibility & Security Guardrails:**
   - Fix `Permissions-Policy` in `backend/server.js:65` and `vercel.json` to `camera=(self), microphone=(self), geolocation=(self)`.
   - Replace in-memory `roomChatHistory` / `activeClassroomConnections` Maps in `server.js` with Mongo + Valkey (`@socket.io/redis-adapter`, falling back cleanly to `@socket.io/mongo-adapter` or single-node in local dev).
   - All user messages, Space bios, and whiteboard exports run through existing DOMPurify (`sanitize.js` / `sanitizeHtml.ts`) and URL safety (`urlSafety.js` / `safeUrl.ts`).

---

## 15. Prioritized Implementation Roadmap (Phases 1–10)

| Phase | Scope & Deliverables | Dependency / Exit Criteria |
|---|---|---|
| **Phase 1: Security & Real-Time Foundation** | Fix `Permissions-Policy: camera=(self), microphone=(self)` in `server.js` & `vercel.json`; consolidate frontend `useSocket()` singleton (remove duplicate polling/sockets in `NotificationCenter`, `GroupChat`, `TeamChat`); add `@socket.io/mongo-adapter` / Valkey Redis Adapter config hook. | All existing Jest & Vitest suites green; zero `Permissions-Policy` camera denials in headless Chromium. |
| **Phase 2: Unified Data & Messaging Engine** | Implement normalized `Conversation` & `Message` models + backfill migration from `DirectMessage.messages[]` & `ClassroomMessage`; persist live classroom chat out of `server.js` RAM Map; launch `/messages` Inbox & Top-Nav Quick Drawer. | 100% existing DM/Team/Group/Classroom tests pass + multi-tab live DM/reply/read-receipt integration tests. |
| **Phase 3: Self-Hosted LiveKit SFU & Local Dev Parity** | Add `livekit-server` + `coturn` service definitions to `docker-compose.yml` (`livekit-server --dev` local flow); implement `/api/media/token` JWT minter behind `MediaProvider` interface; migrate `VideoRoomPage.tsx` (Mentors/AMAs) away from Daily.co and `TeamCallSession` away from external URL links. | Two real browser tabs exchange audio/video/screen share locally without `DAILY_API_KEY` or `meet.jit.si`. |
| **Phase 4: Virtual Classroom 2.0 & Greenroom** | Upgrade `MeetingRoom.tsx` to native `@livekit/components-react` (fallback flag `VITE_VIDEO_PROVIDER=livekit\|jitsi`); build `/class-preview/:id` hardware check greenroom, host moderation (mute/lock/raise-hand), and LiveKit breakout sub-rooms; archive snapshots into `ClassroomRecap.tsx`. | Host + student E2E test passes (polls, Q&A, persisted chat, end session redirect). |
| **Phase 5: Excalidraw Collaborative Whiteboard** | Embed `@excalidraw/excalidraw` (MIT) inside Classrooms, Study Rooms & Team Workspaces; wire `whiteboard:delta` over Socket.IO with host lock control and PNG/JSON snapshot saving. | Multi-client delta sync + snapshot saved and rendered in Recap. |
| **Phase 6: Incoming Calls & PiP Calling Experience** | Add `call:invite` / `accept` / `decline` to `GlobalSocketListener.tsx`, incoming-call ring UI, and persistent PiP mini-player across route navigation. | User browsing `/notes` receives live ring from `/messages` and enters video call cleanly. |
| **Phase 7: Circle.so-Style Community Spaces Hub** | Create `CommunitySpace` wrapper linking `Community`, `StudyGroup`, `SkillCircle`, and `IdeaCircle` into unified 3-column `/community` + `/spaces/:slug` hub without breaking existing routes (`/study-groups/:id`, `/skill-swap`). | Unified Space feed + chat + sessions verified alongside legacy routes. |
| **Phase 8: Always-On Drop-In Study Rooms** | Build `StudyRoom` model, `/study-rooms` discovery grid, synchronized server-timestamp Pomodoro bar, shared task checklist, and cam-optional LiveKit tables. | Pomodoro drift `<1s` across clients; room join/leave cleanup verified. |
| **Phase 9: Navigation IA, Universal Search & Mobile App Bar** | Roll out 5-pillar `Header.tsx` dropdowns, Mobile 5-tab bottom bar, upgraded `/api/search` + `CommandPalette` (indexing Spaces, Classrooms, Study Rooms, Teams, People), and `DashboardOverview` Live Action Strip. | Mobile 375px + Desktop 1440px responsive & WCAG contrast checks pass. |
| **Phase 10: Load, Soak, Security & Deployment Verification** | Multi-node Socket.IO failover test, LiveKit + Coturn symmetric-NAT firewall test, bundle-size audit (lazy-load LiveKit + Excalidraw chunks so landing bundle stays tiny), staging VPS deploy checklist & runbook. | Full regression suite + Lighthouse + live E2E call/whiteboard verification report. |
