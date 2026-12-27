# STUDENTHUB 2.0 — Collaborative Learning Ecosystem Master Architecture, Audit & UX Blueprint

> **Document Role:** Authoritative Pre-Implementation Audit, Product Architecture, UI/UX Specification, Technical Decision Record, and QA Plan  
> **Repository:** `platform-blueprint` (`StudentHub`) · Commit Baseline: `ac4865d`  
> **Implementation Gate:** Documentation and design sign-off precede source implementation (`Phase 9`). Zero features are assumed functional from filenames alone; every claim below is grounded in inspected source code and test runs.

---

## DELIVERABLE 1 — Existing Feature Audit (Verified Source Inventory)

### 1.1 Recalculated Repository Footprint
- **Frontend:** `164` page modules (`168` `<Route>` entries in `src/App.tsx`), `348` UI components, `65` hooks, `11` Vitest test files (`47` passing tests).
- **Backend:** `169` route files, `51` controllers, `35` services, `270` Mongoose models, `5` Socket modules + inline `backend/server.js` socket block (`lines 820–1220`), `11` scheduled job files, `15` Jest test files (`14` active suites / `55` passing tests).

### 1.2 Comprehensive Feature Status Matrix

| Feature / Capability | Inspected Code Evidence | Audit Status | Action |
|---|---|---|---|
| **Authentication, Session & RBAC** | `backend/middleware/auth.js`, `backend/config/secrets.js`, `src/hooks/useAuth.tsx`, `User` model (`role`, `is_verified_host`) | **Fully implemented and verified** | **Reuse** across all new REST, Socket.IO, and WebRTC token flows. |
| **Classroom Scheduling, Capacity, Waitlist & Auto-Promotion** | `backend/routes/classrooms.js`, `backend/tests/classrooms.test.js`, `VirtualClassroom.tsx`, `HostDashboard.tsx` | **Fully implemented and verified** | **Improve** by associating optional `spaceId` / `studyGroupId` / `eventId` cleanly. |
| **Classroom Public Greenroom / Preview (`GET /public/:id`)** | `src/pages/ClassPreview.tsx`, `backend/routes/classrooms.js:1404–1420`, `virtualClassrooms.test.tsx` | **Partially implemented** | **Improve** into a true pre-join hardware/mic/cam test & device selector screen. |
| **Classroom Live Video Conferencing (`MeetingRoom.tsx`)** | `src/pages/MeetingRoom.tsx` (`@jitsi/react-sdk` -> default `meet.jit.si`) | **Broken or unreliable** | **Replace** default `meet.jit.si` iframe with self-hostable **LiveKit SFU** behind a `MediaProvider` interface (`Jitsi` kept strictly as optional self-hosted adapter). |
| **Mentor / AMA 1:1 Video Rooms (`VideoRoomPage.tsx`)** | `backend/services/videoService.js`, `backend/routes/video.js`, `src/pages/VideoRoomPage.tsx` | **Broken or unreliable** *(Paid SaaS `DAILY_API_KEY` required -> HTTP 503 if unset)* | **Replace** Daily.co calls with unified **LiveKit** `MediaProvider` (same SFU, zero paid API keys). |
| **Team Video Calls (`TeamCallSession`)** | `backend/models/TeamCallSession.js`, `backend/controllers/teamController.js:startCall`, `src/components/team/TeamChat.tsx` | **Partially implemented** *(Requires manual `external_video_url` paste; no native WebRTC/ringing)* | **Replace** external URL field with auto-provisioned `MediaRoom` + incoming ring alert. |
| **Browser Camera Access Security Header** | `backend/server.js:65` (`Permissions-Policy: camera=(), microphone=(self), geolocation=(self)`) + `vercel.json` (header absent) | **Broken or unreliable** | **Improve immediately:** update to `camera=(self), microphone=(self), geolocation=(self)` across backend and Vercel headers. |
| **Classroom Live Chat (`ChatTab` vs. `ClassroomChat` vs. AI Summary)** | `server.js` `roomChatHistory` Map vs. `ClassroomMessage` model vs. `ClassroomChat.tsx` REST vs. `classrooms.js:1479` AI Summary | **Duplicated / Broken or unreliable** | **Replace** volatile `roomChatHistory` RAM Map with persisted `Conversation`/`Message` + Socket.IO; unify `ChatTab` & `ClassroomChat`. |
| **Classroom Live Polls & Q&A** | `PollsTab.tsx` / `QATab.tsx` (`5000ms` `setInterval` polling) + `classrooms.js:847–1080` REST + `ClassroomPoll` / `qa_questions` | **Partially implemented** *(Backend works; UI polls every 5s instead of pushing over Socket.IO)* | **Improve** by emitting `classroom:poll_updated` / `classroom:qa_updated` events and keeping REST as fallback. |
| **Synchronized Whiteboard** | `README.md` §6–7 vs. repo grep (`'whiteboard'` appears ONLY inside Jitsi toolbar string in `MeetingRoom.tsx`) | **Missing** *(Misrepresented in README)* | **Develop new** using MIT `@excalidraw/excalidraw` synced via Socket.IO + snapshot persistence. |
| **Classroom AI Summary & Assistant (`AITab.tsx`, `/recap`)** | `classrooms.js:1464–1635` (calls `gemini-2.0-flash` ONLY when `GEMINI_API_KEY` set; falls back to static text; **no automated speech-to-text transcription**; `translate-transcript` requires manually stored `transcript_text`) | **Partially implemented** | **Improve** honestly: clearly label manual vs. Gemini-generated recap; feed persisted chat/Q&A/polls (not empty REST table). Never fabricate transcripts or recordings. |
| **Live Captions & Server-Side Video Recording** | `VirtualClassroom.recording_url` accepts manual URL (`PATCH /:id/recording`); Jitsi external buttons only | **Missing** *(No transcription/recording pipeline)* | **Keep manual host recording link** initially; add opt-in LiveKit Egress + Whisper/Web Speech captions only when dedicated worker/privacy consent is provisioned. |
| **Study Groups (`StudyGroups.tsx`, `StudyGroupDetail.tsx`)** | `backend/routes/studyGroups.js`, `GroupMessage`, `GroupSession`, `GDLiveSession`, `GroupChat.tsx` | **Fully implemented and verified** *(core CRUD/chat/sessions)* / **Partially implemented** *(lacks live drop-in video table & shared whiteboard)* | **Reuse & extend** to link each group seamlessly to a Space channel, Study Room, and Classroom scheduler. |
| **Community Feed, Skill Circles, Idea Circles & Q&A Board** | `Community.tsx`, `FeedLayout.tsx`, `RichComposer.tsx`, `/api/community` + `/api/community-feed`, `SkillSwap`, `InnovationHub`, `QABoard` | **Duplicated / Partially implemented** | **Unify navigation & Space directory** (`CommunitySpace` wrapper); clean up duplicate `/api/community` vs. `/api/community-feed` split; finish image upload wiring in `PostComposer.tsx`. |
| **Direct Messaging (`MessagingPage.tsx`)** | `DirectMessage.js` (unindexed unbounded `messages: []` array), `directMessageController.js`, `/alumni/connections/messages` route only | **Partially implemented** *(Hidden inside Alumni route; 16 MB doc risk)* | **Replace model** with normalized `Conversation` + `Message` collections (`userId` + cursor indexes); expose global `/messages` + Top Bar drawer. |
| **Always-On Drop-In Study Rooms** | `StudyRoom` concept | **Missing** | **Develop new** (lightweight peer rooms with shared server-clock Pomodoro, goals checklist, cam-optional LiveKit tiles). |
| **Notification Delivery (`NotificationCenter`, `NotificationBell`, Crons)** | `NotificationService.js`, `NotificationCenter.tsx` (creates separate 15s polling + socket), `classroomCron.js` & `studyGroupCron.js` (`insertMany` bypassing `notificationService`) | **Duplicated / Partially implemented** | **Improve:** Single `useSocket()` singleton; route crons through `notificationService` so Socket pushes & quiet hours work. |
| **Global Search (`CommandPalette.tsx`, `/api/search`)** | `backend/routes/search.js`, `src/pages/Search.tsx` | **Partially implemented** *(Does not search `VirtualClassroom`, `StudyGroup`, `SkillCircle`, `Team`, or `Messages`)* | **Extend** `/api/search` and `CommandPalette` across all learning spaces, rooms, classrooms, and people. |
| **Client Socket Consolidation** | Multiple raw `io()` connections in `MeetingRoom.tsx`, `GroupChat.tsx`, `useTeamChat.ts`, `NotificationCenter.tsx`, `useSocket.ts` + Supabase-era polling comment in `useRealtimeSync.ts` | **Duplicated / Broken or unreliable** | **Replace** multi-socket sprawl with a single ref-counted `SocketProvider` managing room subscriptions cleanly. |

---

## DELIVERABLE 2 — Product Architecture & Clear Domain Taxonomy

Students must never confuse a Community, Space, Study Group, Team, Study Room, or Virtual Classroom. Every entity has one sharp purpose, ownership model, and lifecycle:

| Concept | Definition & Purpose | Lifecycle & Membership | Can Contain / Launch |
|---|---|---|---|
| **1. Community** | Macro topic or campus hub *(e.g., "VIT Vellore Campus", "AI & Systems Builders", "GATE CS 2027")*. Discovery unit. | Persistent. `Public`, `Campus-Verified`, or `Invite-Only`. Owned by Creator + Moderators. | Spaces, Member Directory, Community Events, Sub-Groups. |
| **2. Space / Channel** *(Circle.so-style)* | Focused sub-area inside a Community *(e.g., `#announcements`, `#dsa-doubts`, `#resume-reviews`, `#study-lounge`)*. | Persistent tab inside its parent Community (`Feed`, `Chat`, `Resources`, `Live Table`). Inherits parent permissions (plus Read-Only toggle for announcements). | Posts, Threads, Polls, Shared Notes, Drop-In Study Table, Linked Classrooms. |
| **3. Study Group** | Small peer cohort (`3–30` students) committed to an explicit shared syllabus, exam date, or weekly accountability cadence *(existing `StudyGroup`)*. | Long-lived cohort (`public` or `private` approval required). Owner + Active Members. | Cohort Chat, Recurring `GroupSessions`, GD Live Quizzes, Shared Resource Pack, Group Study Room. |
| **4. Team** | Goal-bound project/hackathon execution unit (`2–6` builders, existing `Team` / Team Hunt). | Project lifecycle (`recruiting -> active -> completed/archived`). Creator + Accepted Members. | Role/Task Tracker, Team Chat & Files, Instant Team Video Huddle (`TeamCallSession`), Shared Whiteboard. |
| **5. Live Study Room** | **Drop-in ambient workspace** for real-time focused co-studying (`2–16` peers, cam-optional, shared Pomodoro timer, task list, scratchpad). | **Ephemeral or Always-On room**; auto-parks/cleans up when empty for >15 min unless pinned to a Space/Study Group. Zero mandatory schedule required. | LiveKit AV tiles, Synced Pomodoro Bar, Shared Task Goals, Excalidraw Scratchpad, Room Chat. |
| **6. Virtual Classroom** | **Scheduled, host-led instruction or workshop** *(lectures, bootcamps, AMAs, peer teach-ins)* with registration, capacity/waitlist, attendance, structured Q&A, polls, moderation, and recap (`VirtualClassroom`). | Scheduled state machine: `draft -> scheduled -> live -> completed \| cancelled`. Waitlist auto-promotion & invite-only codes. | Pre-Join Greenroom, LiveKit Stage + Screen Share + Host Excalidraw, Breakouts, Persisted Chat/Q&A/Polls, Session Recap. |

### Seamless Context Continuity (How Students Move Without Disconnection)
- Clicking **"Start Live Session"** inside a **Community Space**, **Study Group**, **Team**, or **Event** opens a modal pre-filled with that parent context (`sourceType`, `sourceId`) and deep-links invited members via Notification + Message card.
- Inside any **Live Classroom** or **Study Room**, breadcrumbs (`VIT CS Community > #systems-prep > Lecture #4`) and a persistent side-link allow opening the parent **Notes Hub**, **Space Thread**, or **1:1 DM** (while keeping active voice/video alive in a Picture-in-Picture mini bar).
- When a **Classroom** ends (`completed`), attendees transition directly to `/classroom/:id/recap`, where follow-up questions post automatically into the linked **Community Space** or **Study Group** thread.

---

## DELIVERABLE 3 — Complete Navigation Architecture

1. **Main Application Navigation (`64px` top bar in `Header.tsx` — Desktop `>=1024px`):**
   - Left: Brand mark (`/` or `/dashboard`).
   - Center (`<=5` top-level items): **Home** (`/dashboard`, signed in), **Community** (`/community`, `/study-groups`, `/qa-board`, `/events`, `/mentors`), **Live Rooms** (`/classrooms` with live counter dot, `/study-rooms`, `/quizzes`, `/host-dashboard`), **Career & Teams** (`/team-hunt`, `/placement`, `/placement/dsa`, `/resume-builder`), **Campus** (`/college-insights`, `/notes`, `/hostels`, `/repair`).
   - Right Utility Bar: **Global Search Pill (`Cmd/Ctrl + K`)**, **Messages Drawer / Inbox (`/messages` with unread count)**, **Notifications Bell (`NotificationBell`)**, **Presence/Availability + Avatar Menu (`Online | Studying | In a Call | DND`, Profile, Settings, Sign Out)**.
2. **Community & Space Navigation (`Left Rail 248px` on `/community*` & `/spaces*`):**
   - Quick switcher across Joined Communities -> collapsible list of Spaces (`#feed`, `#chat`, `Audio/Video Lounge` with live occupant pill) + `+ Discover / Create Community`.
3. **Classroom Hub Navigation (`/classrooms`):**
   - Horizontal filter tabs: `Live Now` · `Upcoming Schedule` · `My Registered & Waitlist` · `Learning Paths` · `Past Recaps` · `Host Studio` (role-gated to verified hosts/admins).
4. **Study Room Navigation (`/study-rooms`):**
   - Filter chips: `All Open Rooms` · `Silent Focus` · `Discussion Allowed` · `My Group Rooms` + `+ Start Study Room`.
5. **In-Session Navigation (`/classroom/:id` & `/study-rooms/:id`):**
   - Top Slim Bar (`48px`): `< Exit to [Parent Context]`, Room Title, Live Timer / Pomodoro Badge, Connection Quality Pill (`Good / Fair / Poor`), Participant Counter.
   - Center Stage: `Video Grid / Active Speaker` <-> `Whiteboard` <-> `Shared Screen` view switcher.
   - Right Dock (`320px`, collapsible): `Chat` · `Q&A` · `Polls` · `People` · `Resources` · `Host Controls`.
   - Bottom Floating Control Dock: `Mic`, `Cam`, `Device Switcher (^)` , `Screen Share`, `Reactions / Raise Hand`, `Full-Screen`, `Leave / End Session` (`destructive` split button for Host).
6. **Mobile Navigation (`<1024px`):**
   - Top Slim Bar (`56px`): Brand, Search icon, Notification Bell, Hamburger Menu (Career, Campus, Host Studio, Settings).
   - **Persistent Bottom 5-Tab Bar** (authenticated): `Home` · `Spaces` · `Messages` (badge) · `Live` (Study Rooms + Classrooms) · `Career`.
   - **In-Session Mobile UX:** Swipeable view (`Stage` / `Whiteboard`), single-tap toggleable **Bottom Sheet Drawer (`65vh`)** for Chat / People / Polls, compact 5-icon bottom dock (`Mic`, `Cam`, `More ...`, `Panel`, `Leave`), screen-sharing button gracefully hidden/badged unsupported on iOS Safari where `getDisplayMedia` is unavailable.
7. **Global Search (`Cmd/Ctrl + K` & `/search`):** Instant grouped search across `People`, `Communities & Spaces`, `Classrooms`, `Study Rooms`, `Teams`, `Events`, and `Notes/Resources`.
8. **Notifications & Live Indicators:** Single `SocketProvider` stream updating top-bar unread pills, live room dot (`emerald-500`), and incoming call ring modal cleanly across all routes.

---

## DELIVERABLE 4 — Complete User-Flow Specifications (`Flows A–F`)

### Flow A: Discover & Join a Community
1. Student lands on `/community` (`Discover Communities` tab) or searches via `Cmd+K`.
2. Filters by category (*Engineering*, *Placements*, *GATE/GRE*, *Campus Chapters*, *Design*), campus scope, or activity (`Active today`).
3. Opens `/spaces/:slug/preview` showing public description, Space directory preview, moderator verification, member count, active rooms, and upcoming schedule.
4. Clicks **Join Community**:
   - *Public:* Immediately adds membership (`CommunityMember`), subscribes to Space notification defaults, redirects into `#general` / main Space Feed, and surfaces a welcome banner ("Introduce yourself or jump into an active study table").
   - *Request-to-Join / Private:* Creates `pending` request, notifies Community Moderators (`community_join_request`), transitions UI to *"Request Pending"* (prevents duplicate submissions).
5. **Notifications & Discovery:** Member receives deep-linked alerts for replies, `@mentions`, and live classrooms spawned inside the Community (`NotificationPreference` respected).

### Flow B: Create & Manage a Community
1. Authenticated student clicks `+ Create Community` -> opens clean 3-step Wizard (no clutter):
   - *Step 1 (Identity):* Name, unique slug check, cover banner upload (safe image validation), description, category, visibility (`public` | `approval_required` | `invite_only`).
   - *Step 2 (Initial Spaces & Rules):* Pick template spaces (`#announcements` [read-only for members], `#discussions`, `#resources`, `#study-lounge` [live table enabled]) + membership guidelines.
   - *Step 3 (Publish & Invite):* Generates shareable expiring/reusable invite link (`InviteToken`), sets creator as `owner` + optional co-moderators, and opens Community Admin Drawer (*Member Approvals*, *Muted/Banned Users*, *Reported Content*, *Role Promotion*).

### Flow C: Start or Join a Study Room
1. Student visits `/study-rooms` (or clicks a Community Space's *Study Lounge*). Sees real participant count (`4/8`), topic tag, mode (`Silent Focus` vs. `Discussion`), and live Pomodoro countdown (`Focus · 18:12`).
2. **Join Existing:** Opens compact Greenroom Bar (Mic/Cam preview toggles, default muted on join) -> enters LiveKit room.
3. **Create Room:** Sets topic, optional Space/Study Group link, capacity (`2–16`), access (`Public` | `Community Members` | `Invite Only`), and mode (`Pomodoro 25/5` | `Open`).
4. **In-Room Collaboration:** Chat via persisted `Conversation`, attach notes from `/notes` or safe links, co-sketch on Excalidraw scratchpad, toggle mic/cam anytime.
5. **Leave & Empty/Host-Departure Rules:** Unlike a host-led Classroom, leaving a Study Room NEVER ends it for others; if the creator disconnects, the room persists and auto-promotes longest-active participant (for lock/kick rights) until `activeCount === 0` for 15 minutes, when a cleanup worker marks it `parked` / `ended`.

### Flow D: Schedule & Attend a Virtual Classroom
1. Verified Host/Admin opens `Host Studio` (`/host-dashboard`) or clicks `Schedule Classroom` inside a Community Space / Study Group / Event.
2. Enters Title, Subject, Description, Date/Time (local timezone selector), Duration, Max Capacity (`default 50`), Visibility (`public` | `unlisted` | `invite-only`), Parent Link (`CommunitySpace` / `StudyGroup` / `Event`), and Room Permissions (`Allow Student Mic`, `Allow Screen Share`, `Chat Mode`, `Waiting Room Lobby`).
3. **Publish & Notify:** Saves `VirtualClassroom`, optionally generates invite link / auto-notifies linked Study Group or Community members cleanly via `notificationService`.
4. **Attendee Pre-Join (`/class-preview/:id`):**
   - Verifies registration/waitlist/invite code via backend (`POST /api/classrooms/:id/join`).
   - Runs **WebRTC Device Test**: live local camera mirror (`getUserMedia` ONLY on user preview trigger), live mic volume meter, speaker test tone, device dropdowns, and graceful fallback banner if OS/browser denies permissions (*"Join Listen-Only without Camera/Mic"*).
5. **Enter & Participate -> Exit -> Recap:** Enters `/classroom/:id`; host can either **Leave Briefly** (session stays open up to grace timeout) or **End Session for Everyone** (`status: 'completed'`, triggers Socket `session_ended` redirect to `/classroom/:id/recap`).

### Flow E: Live Classroom Experience (Capabilities & Technical Honesty)
- **Supported Core (LiveKit + Socket.IO + Excalidraw):**
  - Adaptive **Participant Video Grid** & **Active Speaker Spotlight** (Simulcast + Dynacast auto-downgrades background tiles on weak networks).
  - **Screen Sharing**, **Mic/Cam Toggle & Runtime Device Switching**, **Participant List with Speaking Indicators**, **Raise Hand Queue**, **Persisted Chat** (`everyone | hosts_only | disabled` + host whispers), **Emoji Reactions**, **Host Controls** (Force-Mute track via LiveKit RoomService API, Kick/Remove + block re-entry, Lock Room, Waiting-Room Admit/Deny), **Live Connection Quality Bars** (`excellent | good | poor`), **Full-Screen Mode**, **Reconnection Banner** (ICE restart + Socket auto-rejoin), **Polls**, **Upvotable Q&A**, **File/Resource Attachments**, **Collaborative Excalidraw Whiteboard**, **Breakout Sub-Rooms** (separate LiveKit token-scoped sub-rooms `classroom:{id}:bo:{index}`), and **Real Attendance Tracking** (server timestamps on LiveKit webhook `participant_joined` / `participant_left`).
- **Explicit Technical / Cost / Privacy Assessments for Advanced Features:**
  - *Cloud Video Recording:* Disabled by default because transcoding composite streams (LiveKit Egress / GStreamer) consumes high VPS CPU (2–4 dedicated vCPUs per concurrent HD recording) and S3/R2 storage costs, plus triggers strict student recording-consent laws. Enabled **only** as an opt-in feature for hosts supplying external recording links (`PATCH /:id/recording`) or self-hosted S3/MinIO + explicit pre-join *"This session is recorded"* consent gate.
  - *Live Captions:* Optional browser Web Speech API (`webkitSpeechRecognition` preview only where supported, non-persisted) or self-hosted Whisper sidecar later; never advertised as universal unless backend STT worker is configured.

### Flow F: Continue Learning After a Session (`/classroom/:id/recap`)
- Displays **actual** session duration, **verified** attendance duration (`participant.attendance_minutes` computed from real join/leave events — removing the `duration_minutes` fallback illusion), shared resources/notes, persisted chat archive (`Message` query), Q&A answers, Excalidraw snapshot gallery, and direct links back to the parent **Study Group** or **Community Space** discussion thread for follow-up questions.
- **Honesty Rule on AI Summaries & Recordings:** Only display `"AI Summary"` when a real summary was saved or generated via configured `GEMINI_API_KEY` from actual persisted chat/Q&A/notes; otherwise display a clean empty state (*"No summary or recording attached by the host yet"* + one-click *"Ask a follow-up question in Community Space"*).

---

## DELIVERABLE 5 & 6 — UI/UX Design & Complete Design System Specification

### Design Principles
Built directly atop StudentHub's existing **"Focus Slate & Cobalt"** token system (`src/tokens.css` & `src/index.css`), strictly eliminating generic AI gradients, decorative fake widgets, glassmorphism overuse, and oversized cards. Clarity, whitespace discipline, `1px` crisp borders, keyboard focus rings, and zero fake data govern every surface.

| # | Design System Dimension | Exact StudentHub 2.0 Specification (Reusing `src/tokens.css`) |
|---|---|---|
| **1** | **Color Tokens** | **Light:** Canvas `#F8FAFC` (`--bg-canvas`), Surface `#FFFFFF` (`--bg-surface`), Muted `#F1F5F9`, Text Primary `#0F172A`, Secondary `#475569`, Muted `#64748B`, Primary Cobalt `#2563EB` (`hover: #1D4ED8`). **Dark (incl. Live Video Stage):** Canvas `#0B0F17`, Surface `#111827`, Popover `#182235`, Text `#F8FAFC`, Border `hsl(217.2 32.6% 20%)`, Primary `#3B82F6`. Semantic: Success `#047857`, Warning `#B45309`, Danger `#B91C1C`, Live Pulse `#10B981`. |
| **2** | **Typography Scale** | Font: `Inter` (`--font-sans`), Mono: `JetBrains Mono` (`--font-mono` for timers, join codes, attendance metrics, code snippets). Scale: Page Title `24px/1.25 semibold`, Section Heading `18px/1.35 semibold`, Card Title `15px/1.4 semibold`, Body `14px/1.5 regular`, Meta/Timestamp `12px/1.4 medium`, Badge/Micro `11px`. |
| **3** | **Spacing System** | Strict `4px` base grid (`--space-1: 4px` through `--space-16: 64px`). Standard card padding `16px` (`p-4`) or `20px` (`p-5`), list row gap `8px`, grid gap `16px–20px`, max container `1520px`. |
| **4** | **Border Radii** | Inputs/Buttons `8px` (`rounded-lg`), Standard Cards `12px` (`rounded-xl`), Video Tiles `12px` (`overflow-hidden`), Modals/Drawers `16px`, Pills/Avatars `9999px`. Zero `rounded-3xl` nested card bloat. |
| **5** | **Shadows & Elevation** | Light mode uses subtle hairline `--border-default` + `--shadow-xs`/`--shadow-sm` (`0 1px 3px rgba(0,0,0,.08)`). Popovers/Call overlays use `--shadow-lg`. Dark video rooms rely on `1px solid` luminance borders + active speaker `#3B82F6` `2px` ring rather than heavy drop shadows. |
| **6** | **Buttons & Interaction States** | Primary Cobalt (`bg-primary text-primary-foreground`), Secondary Subtle (`bg-secondary`), Ghost (`hover:bg-accent`), Destructive (`bg-destructive`), Media Control Round/Pill (`40px`/`44px` touch targets: neutral dark `#1E293B` active, `bg-destructive` when muted/off). Visible `:focus-visible` 2px ring on all interactive controls, loading `Loader2` spinners, `disabled:opacity-50` while in-flight. |
| **7** | **Form Controls** | `40px` standard height (`h-10`), `1px` `--input` (`>=3:1` WCAG contrast), inline field validation errors (`text-destructive text-xs`), accessible `<Label>` + `aria-describedby` hints. |
| **8** | **Navigation Components** | Top `Header` (`64px`), `NavigationMenu` clean compact/rich dropdowns, Workspace Left Rail (`248px`, active item highlighted with `bg-primary/10 text-primary border-l-2`), Mobile Bottom Tab Bar (`56px` + safe-area inset). |
| **9** | **Cards & Panels** | Clean `1px` bordered surface (`bg-card`), 3-line max metadata hierarchy (Badge/Status top -> Title + 2-line description -> Single footer action row). |
| **10** | **Dialogs & Drawers** | Radix `Dialog` (`max-w-lg`) for creation/invite/settings modals; `Sheet` slide-over drawers (`400px` desktop, `85vh` bottom sheet mobile) for Room People/Chat/Resources without leaving session context. |
| **11** | **Toasts & Notifications** | Top-right `Sonner` toasts for transient actions; persistent top-right **Incoming Call Card** with explicit Accept/Decline controls; `NotificationBell` popover grouped by category (`Unread`, `Today`, `Earlier`). |
| **12** | **Avatars & Presence** | Circular `Avatar` with initials fallback; status dot anchored bottom-right (`10px` ring-2 border-card): Emerald (`Online`), Amber (`In Study Room / Focusing`), Cobalt/Red (`In Call / Class`), Slate (`Offline`). |
| **13** | **Loading Skeletons** | Exact structural `Skeleton` placeholders matching target card/list dimensions (never generic full-page blank white screens). |
| **14** | **Empty & Error States** | Reusable `<EmptyState />` & `<ErrorState />` (`src/components/ui/EmptyState.tsx`) with clear single-sentence explanation and primary recovery action (`Retry`, `Join a Space`, `Clear Filters`). |
| **15** | **Responsive Breakpoints** | `sm: 640px` (Mobile Large), `md: 768px` (Tablet Portrait), `lg: 1024px` (Laptop / Top Nav + Workspace Rail), `xl: 1280px` (Desktop + Right Inspector Rail), `2xl: 1536px` (`max-w-[1520px]`). |

---

## DELIVERABLE 7 — Screen-by-Screen Implementation Plan

| # | Screen & Route | Layout Architecture | Core Components & Actions | Responsive Mobile Adaptation |
|---|---|---|---|---|
| **1** | **Home / Command Center** (`/dashboard`) | 3-row focused dashboard (Live Action Banner -> Streaks/Schedule -> Active Spaces & Unread Threads) | `DashboardOverview`, `VirtualClassroomWidget`, `CommunityDashboardWidget`, Live Rooms Pulse | Single-column stack; horizontal snap strip for Live Rooms now. |
| **2** | **Community Directory** (`/community`) | Filter Left Rail + 2-col Community Cards + Trending Threads | Category/Campus filters, search bar, `+ Create Community`, Join/Request state | Top filter sheet + single-col community cards. |
| **3** | **Community Workspace & Spaces** (`/spaces/:slug`) | 3-col: Spaces Rail (`248px`) · Center Space (`Feed/Chat/Study Table/Resources`) · Context Rail (`300px`) | `SpaceSidebar`, `FeedLayout` + `RichComposer`, `UnifiedConversationThread`, Space Study Table launcher | Collapsible Space Switcher drawer at top + segmented Space view tabs. |
| **4** | **Space Post Thread** (`/community/post/:id`) | Centered readable `720px` thread column + back breadcrumb | `ThreadView`, reactions, polls, nested replies, live socket reply append | Full-width padding `16px`, sticky reply bar at bottom. |
| **5** | **Community Create & Manage** (`/spaces/:slug/settings` & modal) | Stepped Creation Dialog + Tabbed Moderator Console | Membership requests, role promotion, Space creation, Invite link manager | Full-screen dialog / bottom tab tabs. |
| **6** | **Study Rooms Hub** (`/study-rooms`) | Filter Chips + Open Study Room Cards showing real occupant avatars & live Pomodoro clock | `+ Create Study Room`, quick join (`Focus` / `Discussion`), Group rooms | 1-column compact cards with 1-tap join button. |
| **7** | **Active Live Study Room** (`/study-rooms/:id`) | Top Synced Pomodoro Strip · Split Main (`LiveKit Small Tiles` + `Excalidraw Canvas`) · Right (`Goals Checklist` + `Chat`) | `StudyTimerBar`, `LiveKitMediaGrid`, `CollaborativeWhiteboard`, `TaskChecklist`, `UnifiedChat` | Video tiles strip (`120px` height) above active Board/Tasks tabs + bottom mic/cam bar. |
| **8** | **Classrooms Hub** (`/classrooms`) | Tabbed discovery (`Live`, `Upcoming`, `My Schedule`, `Paths`, `Recaps`) + Subject filters | `ClassroomCard`, Invite-Code Join modal, `.ics` calendar download, Reminder toggle | Horizontal scrollable tabs + compact session rows. |
| **9** | **Host Studio** (`/host-dashboard`) | Upcoming/Past Sessions table, CSV Roster Export, Waitlist Approvals, Recording URL manager | `CreateClassroomDialog` (supports Community/StudyGroup/Event parent link), `HostAnalytics` | Stacked session cards with overflow action menu. |
| **10** | **Pre-Join Greenroom** (`/class-preview/:id`) | Split `max-w-4xl` centered card: Left = Camera/Mic Live Preview + Device Picker; Right = Class Meta, Consent & Join CTA | WebRTC local device preview, Mic level bar, Invite Code input, `"Join Without Cam/Mic"` fallback | Stacked vertically: preview square top, join card bottom. |
| **11** | **Active Live Classroom Stage** (`/classroom/:id`) | Dark Stage: Header (`48px`) · Main Stage (`Video Grid / Active Speaker / Screen Share / Excalidraw Whiteboard`) · Right Sidebar (`320px` Tabs) · Bottom Dock (`64px`) | `LiveKitStage`, `CollaborativeWhiteboard`, `MeetingSidebar` (`ChatTab`, `QATab`, `PollsTab`, `ParticipantsTab`, `ResourcesTab`, `HostControlsTab`), `BreakoutBanner` | Stage fills screen; bottom dock has 5 controls; sidebar opens as swipeable `Sheet`. |
| **12** | **Session Recap & Continuation** (`/classroom/:id/recap`) | Summary Header + Verified Attendance Badge + Shared Resources/Whiteboard + Persisted Chat Log + `"Continue Discussion in [Space]"` CTA | `ClassroomRecap`, genuine AI summary (when generated/saved), Excalidraw snapshot viewer, Star Feedback | Single-column accordion sections for Chat, Q&A, Resources. |
| **13** | **Study Group Detail** (`/study-groups/:id`) | Group Header (Cohort progress, `"Start Group Study Room"`, `"Schedule Classroom"`) + Tabs (`Feed/Chat`, `Sessions`, `Resources`, `Members`) | `StudyGroupDetail`, `UnifiedConversationThread`, `GroupSessions`, `GroupSettings` | Clean scrollable sub-tabs matching Space UX. |
| **14** | **Team Workspace** (`/team-hunt/:id`) | Project Team Header + Tabs (`Overview`, `Chat & Files`, `Live Huddle`, `Whiteboard`, `Applications`) | `TeamHuntDetail`, `UnifiedConversationThread`, 1-click LiveKit Team Huddle (`TeamCallSession`) | Stacked header + tabbed workspace. |
| **15** | **Unified Messages & Calls** (`/messages`) | Split Pane: Inbox (`320px` filterable `All|DMs|Teams|Spaces|Housing`) · Active Thread · Optional Thread Info Drawer | `MessagingPage` evolved, Typing/Read/Attachments/Reactions, 1-click Voice/Video Call + Global Incoming Call Overlay + PiP dock | Inbox list -> navigates cleanly to full-screen thread view with back arrow. |
| **16** | **Events & Workshops** (`/events/:id`) | Event Banner + RSVP + `"Open Linked Classroom"` + Linked Event Discussion Space | `Events`, `EventDetail`, Live Stage launcher | Sticky bottom RSVP / Enter Room CTA. |
| **17** | **Global Search & Notifications** (`Cmd+K` / `/search` / `/notifications`) | Grouped Command Palette + Full Tabbed Search + Categorized Notification Center | `CommandPalette`, `Search`, `NotificationBell` (single socket) | Full-width search modal + bottom-sheet notification view. |
| **18** | **Student Profile** (`/profile/:id`) | Header (University, Verified Badges, Online Status, `Message` & `Follow` buttons) · Tabs (`Overview & Skills`, `Communities & Spaces`, `Hosted Classes & Events`) | `UserProfile` (respects privacy flags), direct link to open DM thread | Compact centered profile header + horizontal tabs. |

---

## DELIVERABLE 8 — Real-Time & Video Technology Comparison and Final Decision

Evaluated strictly against StudentHub's requirements (zero mandatory paid SaaS APIs, self-hostable, React 18 + Express 5/Node.js stack, security/RBAC, mobile browser support, TURN traversal, and realistic VPS bandwidth):

| Criterion | **LiveKit (Go SFU)** *(SELECTED)* | **Jitsi Meet (`Prosody+Jicofo+JVB`)** *(Current/Transitional)* | **mediasoup v3** | **Janus Gateway** | **Raw P2P WebRTC** | **Socket.IO (Signaling/Chat Only)** |
|---|---|---|---|---|---|---|
| **License** | **Apache-2.0** (Permissive) | Apache-2.0 / MIT (Prosody) | **ISC** (Permissive) | **GPLv3** *(Copyleft compliance scrutiny if modified/distributed)* | Browser Built-in | **MIT** |
| **Integration Complexity** | **Low–Medium:** `@livekit/components-react` + `livekit-server-sdk` Minting JWT in Express (`~100 LOC`) | High to self-host (4+ services + `DOCKER_HOST_ADDRESS` NAT pitfalls); iframe (`@jitsi/react-sdk`) limits deep UI unity | **Very High:** Must build signaling, ICE/DTLS setup, room management, simulcast, reconnect state, & custom React hooks | **High:** C binary compilation, `janus.js` legacy callbacks, manual publish/subscribe JSEP wiring | Low for 1:1, collapses past 3–4 users | Essential for **signaling, chat, whiteboard deltas, polls, presence** — **NOT media transport** |
| **Self-Hosted Dev & Prod** | `livekit-server --dev` single binary locally; single container + Valkey in prod | Heavy multi-container Docker Compose stack | Embedded inside Node.js process (`C++` Workers) | Standalone C daemon | Signaling only | Already running in Express 5 |
| **Concurrency & Quality** | `100s` per VPS node, built-in Simulcast & Dynacast, 1080p screen share, VP8/H264/Opus | `50–100+` per JVB; heavy client RAM in large iframe grids | Excellent raw C++ efficiency, requires manual simulcast tuning | Good C performance (`videoroom` multistream), dated DX | Breaks >4 users (`N*(N-1)` upload) | N/A (not for media) |
| **Mobile Web Support** | Strong (`livekit-client` handles Safari iOS/Chrome Android track policies cleanly) | `meet.jit.si` prompts users to download native Jitsi mobile app | Manual Safari/iOS WebRTC quirks | Manual JSEP Safari fixes | Manual quirks | Universal WebSocket |
| **Auth & Security** | **Strict JWT Room Tokens** signed by Express (`roomJoin`, `canPublish`, `roomAdmin`) | XMPP + `mod_auth_jwt` across Prosody | Custom Node validation | Admin API secret + plugin pin | Custom signaling checks | Verified `socketSecurity.js` JWT |
| **TURN Requirements** | **Embedded TURN/TLS (`5349`)** built into LiveKit binary (plus external `coturn` option) | External `coturn` required | External `coturn` required | External `coturn` required | **Critical** (most P2P behind campus NAT needs TURN) | N/A |

### Final Architectural Decision & Provider Abstraction
1. **Media SFU:** **Self-Hosted LiveKit (Apache-2.0)** for Classrooms, Study Rooms, Mentor 1:1/AMAs (replacing Daily.co), and Team Video Huddles (replacing external URLs).
2. **Abstraction Boundary (`backend/services/mediaProvider.js`):** All controllers call a unified `MediaProvider` interface (`createRoom()`, `mintParticipantToken()`, `muteParticipant()`, `removeParticipant()`, `closeRoom()`), initially implemented by `LiveKitMediaProvider` with an optional `JitsiMediaProvider` fallback flag (`MEDIA_PROVIDER=livekit|jitsi`). **Zero frontend video credentials or API secrets ever reach the browser.**
3. **Signaling, Chat, Whiteboard & Polls:** **Existing Socket.IO 4 (`MIT`)** consolidated under one client singleton and backed by `@socket.io/redis-adapter` (over **Valkey `BSD-3-Clause`**) or `@socket.io/mongo-adapter` (over existing MongoDB replica set) so horizontal scaling never loses room state.
4. **Collaborative Whiteboard:** **Excalidraw (`@excalidraw/excalidraw`, `MIT`)** synced via Socket.IO deltas and persisted snapshots.

---

## DELIVERABLE 9 — Backend & Database Architecture

### 9.1 Core Data Models (Keep, Extend, Replace)

1. **`Community` & `Space` (`[NEW]` wrapping/linking existing `StudyGroup`, `SkillCircle`, `IdeaCircle`):**
   - `Community`: `{ slug (unique), name, description, avatarUrl, bannerUrl, category, visibility ('public'|'approval_required'|'invite_only'), collegeId?, ownerId, settings: { requireApproval, defaultMemberCanCreateSpace }, memberCount, activeRoomCount }`.
   - `CommunityMember`: `{ communityId, userId, role ('owner'|'moderator'|'member'), status ('active'|'pending'|'banned'), mutedUntil?, joinedAt }` with **unique compound index `{ communityId: 1, userId: 1 }`** (prevents duplicate memberships!).
   - `Space`: `{ communityId, slug, name, type ('feed'|'chat'|'study_lounge'|'resources'|'events'), linkedEntity?: { model: 'StudyGroup'|'SkillCircle'|'IdeaCircle', id }, readOnlyPosting, activeStudyRoomId?, conversationId }`. Index `{ communityId: 1, slug: 1 }` unique.
   - `InviteToken`: `{ targetType ('community'|'classroom'|'study_room'), targetId, code (unique hashed/indexed), createdBy, maxUses, usesCount, expiresAt, revokedAt }`. TTL / validation enforced server-side.
2. **Normalized Communication (`Conversation` & `Message` — `[PROPOSED REPLACEMENT]` for embedded `DirectMessage.messages[]` and in-memory `roomChatHistory`):**
   - `Conversation`: `{ type ('dm'|'group'|'space'|'study_room'|'team'|'classroom'|'housing'|'mentor'), contextRef?: { model, id }, dmKey? (sorted `userA:userB` unique sparse index for 1:1 DMs — prevents duplicate DM threads!), participants: [{ userId, role, lastReadAt, mutedUntil }], lastMessageAt, lastMessagePreview }`. Index `{ 'participants.userId': 1, lastMessageAt: -1 }`.
   - `Message`: `{ conversationId, senderId, content, type ('text'|'file'|'system'|'call_log'), parentMessageId?, attachments: [{ url, filename, mimeType, size }], reactions: [{ emoji, userId }], editedAt?, deletedAt? }`. Index `{ conversationId: 1, _id: -1 }` for fast keyset pagination.
3. **Live Rooms (`VirtualClassroom` `[EXTEND]`, `StudyRoom` `[NEW]`, `MediaRoom` `[NEW]`):**
   - Extend `VirtualClassroom`: add `communityId?`, `spaceId?`, `studyGroupId?`, `eventId?`, `mediaRoomId?`, `whiteboardId?`, `host_left_at?`, `actual_started_at?`, `actual_ended_at?`; mark `is_paid`/`price` deprecated (enforced `false`/`0`).
   - `ClassroomParticipant`: enforce unique compound index `{ classroom_id: 1, user_id: 1 }` so concurrent join clicks can **never** create duplicate participant rows; use atomic `findOneAndUpdate` / session count checks to prevent waitlist race conditions. Track `attendance_seconds`, `last_heartbeat_at`, `active_session_started_at`.
   - `StudyRoom` (`[NEW]`): `{ title, subject, creatorId, communityId?, spaceId?, studyGroupId?, mode ('silent_focus'|'discussion'), visibility ('public'|'community'|'invite_only'), maxParticipants (2..16), activeCount, mediaRoomName, conversationId, whiteboardId?, pomodoroState: { phase ('focus'|'break'|'idle'), phaseStartedAt, focusMinutes, breakMinutes }, status ('active'|'parked'|'ended'), lastActiveAt }`.
   - `MediaRoom` (`[NEW]`): `{ roomName (unique), sourceType ('classroom'|'study_room'|'dm_call'|'team_huddle'|'mentor_call'), sourceId, provider ('livekit'|'jitsi'), status ('ringing'|'active'|'ended'), activeParticipants: [{ userId, socketIds, joinedAt }], hostId, startedAt, endedAt }`.
4. **Whiteboards (`WhiteboardBoard` `[NEW]`):**
   - `{ ownerType, ownerId, elementsJson (size-capped), snapshotUrl, sceneVersion, lockEditsToHost, updatedBy, updatedAt }`.
5. **Audit & Cleanup Jobs:**
   - Extend audit log for host kicks, room locks, role promotions, permission changes, and bans.
   - Replace raw `setInterval` in `classroomCron.js` with `node-cron` + atomic notification dispatch via `notificationService.js`; add `roomReaperJob.js` (closes stale `StudyRoom`/`MediaRoom` rows orphaned >15 min after last participant disconnect, clears `waiting_room` timeouts, expires old `InviteToken`s).

### 9.2 Key Backend Contracts & Safeguards
- **`POST /api/media/token`:** Authenticates `req.user`, verifies membership/waitlist/ban status + lock state against `VirtualClassroom`/`StudyRoom`/`Conversation`, validates invite code if `invite-only`, registers idempotent `MediaRoom` presence, and signs a 2-hour scoped **LiveKit JWT** (`canPublish`, `canPublishData`, `roomAdmin` mapped strictly from server role). **Never** accept role or room permissions from `req.body`.
- **`POST /api/media/webhooks`:** Verifies LiveKit webhook HMAC signature (`WebhookReceiver`), updates real `attendance_seconds`, auto-closes empty rooms on `room_finished` / `participant_left`, and syncs active count cleanly without client tampering.
- **Rate Limits:** Strict per-user Socket rate limits (`10` messages / `5s`, `3` call invites / `30s`) in `socketSecurity.js` + Express `actionRateLimiter` on room creation, invites, and polls.

---

## DELIVERABLE 10 — Integration Plan Across StudentHub Modules

| StudentHub Module | Concrete Integration Point | Shared Backend / Real-Time Logic |
|---|---|---|
| **Communities & Spaces** | Spaces list live `VirtualClassrooms` & open `StudyRooms` for that community; host can launch Classroom/Study Room directly from `#study-lounge`; Classroom recap links follow-up posts back to the Space. | `VirtualClassroom.communityId/spaceId` + `StudyRoom.communityId` + `CommunityPost.spaceId`. |
| **Study Groups** | Each `StudyGroup` gets a linked `Space` (`type: 'chat'`) & 1-click **"Open Group Study Room"**; existing `GroupSession` supports `mode: 'classroom'` (schedules a `VirtualClassroom` auto-enrolling active group members). | Shared `Conversation` adapter + `classroomCron` / `studyGroupCron` routed through `notificationService.js`. |
| **Teams (Team Hunt)** | Existing `TeamChat` renders `UnifiedConversationThread`; **"Start Team Huddle"** provisions a LiveKit `MediaRoom` + `TeamCallSession` (`mediaRoomId`) and rings active teammates via `call:invite`. | `TeamMember`/`TeamApplication` verified access check shared between REST, Socket.IO, and `/api/media/token`. |
| **Events & Workshops** | Approved virtual/hybrid `Event` can link or auto-create a `VirtualClassroom` (`eventId`), allowing registered/checked-in event attendees direct entry into `/class-preview/:classroomId` without re-registering. | `EventRegistration` check accepted by `MediaRoom` authorization guard. |
| **Resources & Notes Hub** | Inside any Classroom, Study Room, or Space, users click **"Attach Note from NotesHub"** (`Note` reference ID) OR upload a validated file/resource (`max 10 MB`, MIME/magic-byte checked via existing `uploads` security), avoiding duplicate copies of existing NotesHub files. | Shared `ResourceLink` reference `{ kind: 'note'|'upload'|'external_url', refId, url }` sanitized via `urlSafety.js`. |
| **Messaging** | Any Classroom, Study Room, or Event share button can post a permission-aware invite card directly into a 1:1 DM, Team Chat, or Study Group thread. | Shared `Message` attachment payload (`type: 'invite_card'`, validated link metadata). |
| **Notifications** | Unified trigger types (`classroom_starting`, `session_invited`, `community_join_request`, `host_promoted`, `incoming_call_missed`, `space_reply`) dispatched via single `notificationService.js` honoring `NotificationPreference`. | Real-time Socket `notification:new` on `user:{id}` + Web Push + Email fallback. |
| **Profiles** | `UserProfile.tsx` displays joined Public Communities, Hosted Public Classrooms & Recaps, Study Streaks, and Verified Skills respecting `skillsProfilePublic` & privacy settings (`muted_users`/`blocked_users`). | Profile aggregation query respects `visibility: 'public'` & blocks hidden/invite-only classroom leakage. |

---

## DELIVERABLE 11 — Security, Privacy & Abuse Prevention Assessment

1. **Eliminate Camera Blocking Policy (`backend/server.js:65` & `vercel.json`):** Update `Permissions-Policy` to `camera=(self), microphone=(self), geolocation=(self)` and keep `CSP` `connect-src`/`media-src` locked to `'self'`, API origin, and configured `VITE_LIVEKIT_URL` `wss://` origin.
2. **Backend-Only Authorization & Invite Security:**
   - Never expose `join_code` or private room `MediaRoom` tokens in `/public/:id` responses (`sanitizeClassroomForClient` already strips `join_code` for `invite-only` — enforce identically for `StudyRoom` and `Community` invites).
   - Hash/sign one-time or expiring `InviteToken`s; validate expiration, `maxUses`, and revocation server-side (`410 Gone` / `403 Forbidden`).
   - Enforce `User.blocked_users` / `banned` / `community_suspended` across DM creation, Socket room joins, and LiveKit token minting.
3. **Preventing State & Concurrency Bugs:**
   - Unique compound indexes on `{ classroom_id: 1, user_id: 1 }`, `{ communityId: 1, userId: 1 }`, and sparse unique `dmKey` prevent duplicate participants and duplicate 1:1 DM conversations under rapid double-clicks.
   - Atomic capacity increment (`VirtualClassroom.findOneAndUpdate({ _id, $expr: { $lt: ['$participant_count', '$max_participants'] } }, { $inc: { participant_count: 1 } })`) eliminates capacity overbooking race conditions.
4. **No Leaked Private Messages or Whispers:**
   - Validate `recipientId` / `parent_id` / `isPrivate` server-side before saving/emitting classroom host whispers (`classroom_{id}` room broadcasts MUST strip private messages; deliver exclusively to `user:{senderId}`, `user:{hostId}`, and `user:{coHostId}`).
5. **Strict DOM / Self-XSS Hygiene:** All chat, Space bios, Q&A questions, and resource links pass through `DOMPurify` (`sanitize.js` / `sanitizeHtml.ts`) and `safeHref()` / `urlSafety.js`.

---

## DELIVERABLE 12 — Phased Implementation Roadmap

1. **Phase A (Foundation & Socket Consolidation):** Fix `Permissions-Policy` header; create `SocketProvider` singleton removing multi-socket loops & 5s polling; add `@socket.io/mongo-adapter` / Valkey Redis Adapter support; normalize `Conversation` & `Message` models + backfill migration from `DirectMessage.messages[]`.
2. **Phase B (`LiveKit` Video Abstraction & Dev Stack):** Add `MediaProvider` (`livekit` default, `jitsi` fallback flag), `/api/media/token`, `/api/media/webhooks`, `MediaRoom`, and `docker-compose.yml` (`livekit-server` + `coturn` + `valkey`); migrate Mentor/AMA `VideoRoomPage` (away from Daily.co) and Team Huddles (away from external URLs).
3. **Phase C (Unified Messages & Incoming Calls):** Launch full `/messages` split-pane UI + Top-Nav drawer + global incoming-call overlay + PiP mini-call dock.
4. **Phase D (Virtual Classroom 2.0 + Greenroom + Persistence):** Upgrade `/class-preview/:id` real mic/cam pre-join check; replace Jitsi default in `MeetingRoom.tsx` with native `@livekit/components-react` stage + persisted `Message` chat + Socket-pushed Polls/Q&A/Settings + server-measured attendance + truthful `ClassroomRecap`.
5. **Phase E (Collaborative Excalidraw Whiteboard & Breakouts):** Integrate `@excalidraw/excalidraw` into Classrooms & Teams with host lock & recap snapshots + LiveKit Breakout Sub-rooms.
6. **Phase F (Communities, Spaces & Drop-In Study Rooms):** Ship `Community` / `Space` / `CommunityMember` models linking `StudyGroup` / `SkillCircle` / `IdeaCircle` under `/community` & `/spaces/:slug`; ship always-on `/study-rooms` with synced Pomodoro bar & goals.
7. **Phase G (Cross-Module Navigation, Events/Notes Integration, Search & Mobile Bar):** Update `Header.tsx` 5-pillar nav, Mobile 5-tab bottom bar, extend `/api/search` & `CommandPalette`, unify Notifications & Crons via `notificationService`.
8. **Phase H (Full QA Matrix, Load Testing & Staging Verification):** Execute automated Jest/Vitest/Playwright multi-user & mobile verification suites.

---

## DELIVERABLE 13 — Testing & Quality Assurance Strategy

Before any phase is declared complete, automated Jest + Supertest, Socket.IO integration, Vitest, and real Playwright multi-context Chromium browser tests must verify all **16 mandatory QA scenarios**:

| # | Scenario | Automated Verification Method |
|---|---|---|
| **1–2** | **Two & multiple users joining/leaving same room** | Two isolated Playwright browser contexts + LiveKit `--dev` / Socket server verify bidirectional tracks, participant counters, and clean teardown on tab close. |
| **3** | **Host departure** | Study Room auto-promotes moderator and stays alive; Classroom starts grace timer or triggers host *End Session* redirecting students cleanly to `/recap`. |
| **4–5** | **Camera/Mic permissions denied & Runtime device switching** | Playwright permission override (`permissions: []`) verifies *"Listen-Only Fallback"* without crashes; mock media devices test live mic/cam switching. |
| **6** | **Screen sharing** | Verify host screen-share track publishes to active stage and student screen-share respects host permission toggle. |
| **7** | **Network interruption & reconnection** | Simulate Socket offline/online + LiveKit ICE reconnect; verify reconnecting banner, idempotent rejoin (no duplicate participant rows), and missed-message catch-up. |
| **8–10** | **Unauthorized access, expired invites, private communities** | Supertest + Socket security tests: unauthenticated, non-member, banned, locked-room, tampered invite token, and expired `InviteToken` all return `403`/`410` and `ws` rejection. |
| **11–13** | **Duplicate join attempts, cancellation & concurrent capacity updates** | Parallel `Promise.all` join requests at `max_participants - 1` verify atomic `registered` vs. `waitlisted`, zero duplicate `ClassroomParticipant` rows, and `cancelled` broadcast kicks users cleanly. |
| **14** | **Mobile layouts (`375x812` & `768x1024`)** | Playwright mobile viewport audit checking 5-tab nav, bottom sheet Chat/People drawers, readable 44px controls, and zero horizontal overflow (`scrollWidth <= innerWidth`). |
| **15–16** | **Notification delivery & Resource ACL verification** | Verify live Socket `notification:new` delivery on group/class invites & verified private Notes/Upload attachment endpoints reject non-members (`403`). |

---

## DELIVERABLE 14 — Known Limitations & Production Deployment Requirements

1. **SFU & TURN Infrastructure Required in Production:** Vercel hosts static Vite bundles cleanly, and Render/Railway hosts Express + Socket.IO, **but** WebRTC SFU routing (`LiveKit` + `Coturn` UDP/TCP `3478`, `5349/TLS`, ephemeral UDP media range `50000–60000`) **cannot run inside Vercel Serverless Functions or free HTTP-only PaaS dynos**. Production requires a dedicated Docker host / VPS (e.g., 4–8 vCPU Linux VM with bundled 20 TB transfer such as Hetzner/DO/OVH, ~\$15–45/mo for MVP) running `livekit-server`, `caddy` (auto TLS), and `valkey`.
2. **Environment Variables Required:**
   - Backend: `MONGO_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `FRONTEND_URL`, `REDIS_URL` *(Valkey URL when multi-node)*, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WEBHOOK_SECRET`, `GEMINI_API_KEY` *(optional AI features)*, `TURN_HOST`/`TURN_SECRET` *(optional external coturn)*.
   - Frontend: `VITE_API_URL`, `VITE_LIVEKIT_URL` *(public `wss://livekit.yourdomain.com`)*, `VITE_VIDEO_PROVIDER=livekit`.
3. **Current Known Limitations (Documented Honestly):**
   - Server-side HD video recording and real-time multi-language ASR transcription require dedicated LiveKit Egress / Whisper worker capacity and S3/R2 storage, plus explicit recording-consent UX — out of scope for zero-budget default MVP beyond manual host recording links and optional Gemini text-based summaries.
   - iOS Safari restricts `getDisplayMedia` tab/screen sharing in mobile browsers; mobile UI must gracefully disable/hide screen-share rather than throwing unhandled exceptions.
   - Multi-instance horizontal Socket.IO scaling requires either **Valkey/Redis** (`@socket.io/redis-adapter`) or MongoDB Replica Set Change Streams (`@socket.io/mongo-adapter`); single-process Render free/starter instances do not scale horizontally.
