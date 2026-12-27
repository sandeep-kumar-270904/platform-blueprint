# STUDENTHUB 2.0 — Product Definition Document, Complete User Journeys, Adaptive Session UX & Permission Specification

> **Document Role:** Mandatory Phase 2–8 Product Specification Companion to [STUDENTHUB_2_0_ECOSYSTEM_BLUEPRINT.md](./STUDENTHUB_2_0_ECOSYSTEM_BLUEPRINT.md)  
> **Execution Rule (`Section 10`):** Follows the strict 12-phase sequence (`Phases 1–8` audit, product definition, IA, journeys, UX specs, design system, tech selection, backend/permission design complete **before** `Phase 9` implementation begins).

---

## PHASE 2 — Product Definition Document (PDD)

### 2.1 Product Identity & Problem Statement
- **What StudentHub Virtual Classroom 2.0 Is:** An integrated, real-time collaborative learning environment embedded directly inside StudentHub where students transition seamlessly between asynchronous learning communities, focused cohort study groups, instant drop-in peer study rooms, and structured host-led classrooms—powered by unified chat, LiveKit WebRTC media, shared notes/resources, and post-session continuity.
- **Who the Users Are:**
  1. **Students / Learners (`user` / `student`):** Discover communities, collaborate in study rooms, attend classes, take notes, and build hackathon/project teams.
  2. **Peer Mentors / Verified Hosts (`is_verified_host` / senior students / educators):** Schedule workshops, bootcamps, doubt sessions, and AMAs; moderate attendees, polls, Q&A, and breakout exercises.
  3. **Community Owners & Moderators:** Curate subject/campus hubs, approve private requests, organize spaces, pin resources, and oversee conduct.
  4. **Project Team Leads (`Team` creators):** Coordinate sprints, run instant team huddles, and review deliverables.
  5. **Platform Administrators (`admin`):** Verify hosts, handle escalations/reports, inspect safety telemetry, and govern global taxonomy.
- **Problems Solved:** Retires external `meet.jit.si` lobby errors, removes paid Daily.co `503` failures, fixes the backend `Permissions-Policy: camera=()` block, consolidates 7 fragmented chat schemas and volatile in-memory classroom chat, connects hidden/siloed modules into contextual learning hubs, and replaces ad-hoc external meeting links with permission-enforced rooms.

### 2.2 Sharp Domain Boundaries (No Ambiguity)

| Entity | Core Purpose | Lifespan & Creation Trigger | Exclusively Owned Features |
|---|---|---|---|
| **Community** | Broad campus or discipline home *(e.g. "GATE CS 2027", "Full-Stack Builders")*. | Long-lived. Created by authenticated users (visibility: `public`, `approval_required`, `invite_only`). | Member roster, roles, overall branding, community-wide directory & moderation rules. |
| **Space** | Thematic sub-channel *inside* a Community *(e.g. `#announcements`, `#dsa-help`, `#study-lounge`)*. | Created/organized by Community Owner/Admin. | Scoped feed posts (`Feed`), channel messaging (`Chat`), pinned notes (`Resources`), or linked live study table. |
| **Study Group** | High-accountability small peer cohort (`3–30` learners) following a shared schedule/goal. | Created by students (`/study-groups`); persists across weeks. | Accountability check-ins, recurring `GroupSession` calendar, GD collaborative quizzes, cohort chat. |
| **Live Study Room** | **Unscheduled, ambient peer co-studying table** (`2–16` peers, cam-optional). | Instant launch; auto-parks `15 min` after empty. | Synchronized server-clock Pomodoro timer, shared session task list, collaborative scratchpad, casual room chat. |
| **Virtual Classroom** | **Scheduled, host-moderated teaching/workshop session** (`interactive` or `webinar`). | State machine: `draft -> scheduled -> live -> completed \| cancelled`. | Capacity/waitlist auto-promotion, pre-join greenroom, host mute/remove/lock, Q&A upvote queue, structured polls, breakouts, attendance tracking, recap. |

### 2.3 Release Scope & Reuse Strategy

- **Included in Release 1 (`v2.0 MVP` — Zero Mandatory Paid SaaS):**
  - Camera permission header fix (`Permissions-Policy`), singleton `SocketProvider`, and Valkey/Mongo Socket.IO adapter readiness.
  - Normalized `Conversation` + `Message` engine (unifying DMs, Group/Team/Space/Classroom chat with keyset pagination).
  - Self-hostable **LiveKit** video/audio (`MediaProvider` abstraction) powering Classrooms, Study Rooms, Mentor/AMA rooms, and Team Huddles (with local `livekit-server --dev` & `coturn` Docker setup).
  - Unified Communities & Spaces wrapper around `Community`, `StudyGroup`, `SkillCircle`, `IdeaCircle`.
  - Pre-join device-test Greenroom, **8 Adaptive Live Classroom Layouts**, Persisted Chat/Polls/Q&A, Host Moderation (Mute/Kick/Lock/Waitlist/Admit/Co-Host), Excalidraw Collaborative Whiteboard + Snapshot, Drop-in Pomodoro Study Rooms, Post-Session Recap, Unified `/messages` + Global Incoming Call Ring Overlay, Settings extensions, and Mobile 5-Tab Navigation.
- **Explicitly Postponed to `v2.1+`:**
  - Server-side automated MP4 video recording/transcoding (`LiveKit Egress` CPU/storage heavy — hosts can attach verified external recording URLs in `v2.0`).
  - Always-on automated multi-language speech-to-text captions (self-hosted Whisper worker required — Gemini text translation remains available when a host supplies `transcript_text`).
  - Automated live assignment grading inside video calls.
- **Reused Existing Implementations:** `auth.js` + JWT (`secrets.js`), `User` roles & `is_verified_host`, `VirtualClassroom` CRUD & waitlist logic, `ClassroomPoll`, `qa_questions`, `StudyGroup`, `GroupSession`, `Team`/`TeamApplication`, `Event`/`EventRegistration`, `NotesHub` (`Note`), `NotificationService` + `NotificationPreference`, `OnboardingFlow`, `SettingsLayout`, `tokens.css` (*Focus Slate & Cobalt*), and Radix/shadcn UI primitives.

### 2.4 Feature-to-Module Relationship Matrix

| Feature | Home Module | Supporting / Linked Modules | Shared Identifiers |
|---|---|---|---|
| **Posts, Polls & Threads** | Community Space (`Feed`) | Learning Home, Profile Activity, Notifications | `communityId`, `spaceId`, `postId` |
| **Real-Time Text Chat & Files** | Messaging (`/messages`) & Space Chat | Classrooms, Study Rooms, Study Groups, Teams | `conversationId`, `contextRef: { model, id }` |
| **Instant Drop-In Study Table** | Study Rooms (`/study-rooms`) | Community Space (`#study-lounge`), Study Groups | `studyRoomId`, `spaceId`, `studyGroupId`, `mediaRoomId` |
| **Scheduled Teaching Session** | Classrooms (`/classrooms`) | Host Studio, Community, Study Group, Events, Recap | `classroomId`, `communityId`, `studyGroupId`, `eventId` |
| **Live AV & Screen Share** | `MediaProvider` (`LiveKit`) | Classrooms, Study Rooms, Teams, Mentors, 1:1 Calls | `mediaRoomId`, `roomName` |
| **Collaborative Whiteboard** | `CollaborativeWhiteboard` (`Excalidraw`) | Classrooms, Study Rooms, Teams, Session Recap | `whiteboardId`, `ownerType`, `ownerId` |
| **Notes & Study Material** | Notes Hub (`/notes`) | Classrooms, Study Rooms, Spaces, Recaps | `noteId` (`ResourceLink` ref — zero duplicate copies) |
| **Attendance & Follow-Up** | Session Recap (`/classroom/:id/recap`) | Classrooms, Community Spaces, Profile Activity | `classroomId`, `participantId`, `spaceId` |

---

## PHASE 4 — Complete User Journeys (`15 End-to-End Flows`)

Every flow below defines all **10 mandatory UX & system states**:

### Journey 1 — First-Time Student Onboarding (`/onboarding` -> `OnboardingFlow.tsx`)
- **Starting point:** Newly registered/verified user redirected after `/auth`.
- **User action:** Selects university, degree, interest tags (`AI`, `DSA`, `GATE`, `Web Dev`), preferred study mode, and joins 1–3 starter Communities.
- **Interface response:** 3-step stepper with progress bar and instant starter Space preview chips.
- **Backend operation:** `PATCH /api/users/onboarding` saves `university`, `interestTags`, sets `hasCompletedOnboarding: true`, and bulk-joins selected public communities (`CommunityMember`).
- **Permission checks:** `authMiddleware` required; banned/suspended accounts blocked.
- **Success / Failure / Empty / Loading / Destination:**
  - *Success:* Confetti-free toast *"Workspace personalized"* -> routes directly to `/dashboard` (Learning Home) populated with joined Communities' upcoming classrooms.
  - *Failure:* Validation inline error or *"Retry saving preferences"* banner (can also *"Skip for now"* safely).
  - *Empty:* Zero communities matching rare tag -> displays top platform-wide public Communities instead of blank list.
  - *Loading:* Skeleton community recommendation pills; button disabled with spinner.
  - *Destination:* `/dashboard`.

### Journey 2 — Discovering Communities (`/community`)
- **Starting point:** Learning Home CTA or Top Nav `Community`.
- **User action:** Types search keyword, clicks category/campus filter pill, sorts by `Most Active` or `Recommended`.
- **Interface response:** Live debounced (`250ms`) grid refresh showing community banner, verified badge, member count, active rooms count (`emerald` dot), and quick Space preview chips.
- **Backend operation:** `GET /api/communities?q=&category=&campus=&sort=&cursor=` querying `Community` with active live room counts.
- **Permission checks:** Public listing visible to visitors; `campus_only` communities highlight domain verification requirement; `invite_only` communities hidden from public search unless user has invite token.
- **Success:** Renders matching community cards with clear `Join` / `Entered` / `Request Sent` state.
- **Failure:** Non-blocking inline `<ErrorState />` with `Retry`.
- **Empty:** *"No communities match 'Rust Compiler'. Create the first one or clear filters."*
- **Loading:** 6 structural `<SkeletonCard />` placeholders.
- **Destination:** `/spaces/:slug/preview` or `/spaces/:slug`.

### Journey 3 — Joining a Community (`/spaces/:slug/preview`)
- **Starting point:** Community card from Discovery or shared link `/spaces/:slug`.
- **User action:** Clicks `Join Community` (or `Request to Join` / `Enter Invite Code`).
- **Interface response:** Public joins transition immediately into the workspace; restricted communities switch button to `Pending Approval` (or open invite code field).
- **Backend operation:** `POST /api/communities/:id/join` performs atomic upsert on `CommunityMember` (`{ communityId, userId }` unique index), initializes default Space notification settings, increments `memberCount`. Private triggers `notificationService` alert to Owners/Admins.
- **Permission checks:** Rejects `banned` users (`403`), enforces `maxUses`/`expiresAt` on `InviteToken` (`410`).
- **Success:** Lands in community `#general` Space with welcome banner.
- **Failure:** Invalid invite code shows inline error cleanly without page reload.
- **Empty:** Newly joined empty Space shows starter prompt (*"Start the first thread"*).
- **Loading:** Button disabled with `Joining...` spinner (prevents double submission).
- **Destination:** `/spaces/:slug`.

### Journey 4 — Creating a Community (`/community?create=1`)
- **Starting point:** `+ Create Community` button on Discovery Hub.
- **User action:** Completes 3-step Dialog: Name + Category + Visibility -> Default Spaces (`#announcements`, `#discussions`, `#study-lounge`) -> Membership rules & Publish.
- **Interface response:** Live slug availability indicator; previews Space list before creation.
- **Backend operation:** Transactional `POST /api/communities` creates `Community`, creator `CommunityMember` (`role: 'owner'`), default `Space` documents, and linked `Conversation` channels.
- **Permission checks:** Verified email + rate-limited (`max 3 communities / day` per non-admin user) via `actionRateLimiter`.
- **Success:** Redirects into newly created Community with Copy Invite Link toast.
- **Failure:** Duplicate slug or unsafe upload rejected (`409` / `400`) with field focus.
- **Empty:** Initial Space tabs render helpful host setup checklist (*"Schedule first classroom"*, *"Post welcome guidelines"*).
- **Loading:** Submit button locks cleanly during creation.
- **Destination:** `/spaces/:slug`.

### Journey 5 — Discovering Live Sessions (`/classrooms` & `/study-rooms`)
- **Starting point:** Learning Home `Live Now` strip or Top Nav `Live Rooms`.
- **User action:** Toggles `Classrooms` vs `Study Rooms`, filters by `Live Now`, `Upcoming Today`, or `Subject`.
- **Interface response:** Real-time cards distinguish **Host-Led Classrooms** (`Instructor`, `Start Time`, `Registered/Capacity`) from **Drop-In Study Rooms** (`Active Pomodoro`, `Seats 3/8`).
- **Backend operation:** `GET /api/classrooms?status=live,scheduled` + `GET /api/study-rooms?status=active` hydrated via Socket event updates (`discovery:pulse`).
- **Permission checks:** `invite-only` sessions excluded unless user holds participant record.
- **Success / Failure / Empty / Loading / Destination:** Renders actionable `Preview & Join` / `Grab a Seat` CTAs; empty shows *"No live classrooms right now — start an instant Study Room"*; routes to `/class-preview/:id` or `/study-rooms/:id`.

### Journey 6 — Starting an Instant Study Room (`/study-rooms`)
- **Starting point:** `+ Start Study Room` in `/study-rooms` or inside any Community Space `#study-lounge`.
- **User action:** Enters Topic, picks Mode (`Silent Focus` | `Open Discussion`), sets Capacity (`2–16`), optional Space/Study Group link, and Pomodoro cadence (`25/5` | `50/10` | `None`).
- **Interface response:** Opens pre-join compact AV toggle -> transitions directly into live Study Room.
- **Backend operation:** `POST /api/study-rooms` creates `StudyRoom`, `MediaRoom`, `Conversation`, and `WhiteboardBoard`; emits `space:room_started` if linked to a Space.
- **Permission checks:** Active member if community-scoped; authenticated user for public rooms; capped at 1 active hosted room per student to prevent spam.
- **Success / Failure / Empty / Loading / Destination:** On success navigates to `/study-rooms/:id`; when alone initially, renders subtle *"Waiting for peers — copy room invite"* card (non-blocking empty state); failures toast cleanly.

### Journey 7 — Scheduling a Virtual Classroom (`/host-dashboard` or Community/Group)
- **Starting point:** Host Studio (`Schedule Classroom`) or Community/Study Group/Event contextual button.
- **User action:** Fills Title, Subject, Start Date/Time + Timezone, Duration, Max Participants, Visibility, Community/StudyGroup/Event link, Waitlist & Chat/Mic/Lobby defaults -> Clicks Publish.
- **Interface response:** Checks host schedule conflicts automatically before submit; confirms publication with Share Link + Invite button.
- **Backend operation:** `POST /api/classrooms` validates `scheduled_at`, generates `join_code`, links optional `communityId`/`studyGroupId`/`eventId`, schedules `classroomCron` notification reminders via `notificationService`.
- **Permission checks:** Requires `is_verified_host` OR `role === 'admin'` OR `Community Owner/Admin` inside their own Community.
- **Success / Failure / Empty / Loading / Destination:** Navigates to Host Studio or Classroom Preview card; validation errors highlight inline; conflict warning offers one-click time adjust.

### Journey 8 — Joining a Classroom (`/class-preview/:id` -> `/classroom/:id`)
- **Starting point:** Classroom Card, Notification deep-link, Event page, or Invite link.
- **User action:** Opens Pre-Join Greenroom (`/class-preview/:id`), tests camera/mic & selects devices (or picks *Listen-Only*), enters invite code if `invite-only`, clicks **Join Classroom**.
- **Interface response:** Shows live local video mirror + live audio meter + clear hardware permission status banner if mic/cam denied.
- **Backend operation:** `POST /api/classrooms/:id/join` (registration/waitlist check) -> `POST /api/media/token` verifies non-banned/unlocked/admitted status and returns LiveKit `roomName` + signed JWT.
- **Permission checks:** Rejects locked rooms, uninvited private users (`403`), or waitlisted users cleanly (placing waitlisted users in *Waitlist Queue View* rather than silent error!). Waiting-room enabled classrooms transition UI to **"Waiting for Host to Admit You"** listening on `classroom:admitted`.
- **Success / Failure / Empty / Loading / Destination:** Transitions smoothly to `/classroom/:id`; connection failure shows *"Network blocked — retry via TURN/TLS or Audio-Only mode"*.

### Journey 9 — Hosting a Classroom (`/classroom/:id` Host Mode)
- **Starting point:** Host enters `/classroom/:id` via Greenroom.
- **User action:** Starts class (`Go Live` if `scheduled`), shares screen/whiteboard, launches Poll, opens Q&A, moderates waiting room/participants, triggers Breakouts, finally clicks **End Session for All**.
- **Interface response:** Dedicated `Host Shield` badge + Host Controls panel (`Lock Room`, `Mute All`, `Allow Student Screen Share`, `Chat Mode`, `Admit Waiting Queue`).
- **Backend operation:** Updates `VirtualClassroom.status: 'live'`, persists polls/settings/announcements to MongoDB, dispatches `MediaProvider` LiveKit server mute/remove RPCs, emits `session_ended` on completion.
- **Permission checks:** `isHost || isCoHost || admin` enforced on every REST endpoint (`403`) & Socket handler.
- **Success / Failure / Empty / Loading / Destination:** Ending session sets `completed`, stamps `actual_ended_at`, triggers recap link, navigates to `/classroom/:id/recap`.

### Journey 10 — Managing Participants (Live Session `People` Panel)
- **Starting point:** Host / Co-Host opens `People` right drawer inside `/classroom/:id`.
- **User action:** Clicks `Admit All` in lobby tab, `Mute Mic`, `Promote to Presenter / Co-Host`, `Lower Hand`, or `Remove` on a participant.
- **Interface response:** Instant confirmation dialog for `Remove` (prevents accidental kicks); immediate state update across host & attendee participant lists.
- **Backend operation:** `POST /api/classrooms/:id/participants/:userId/moderate` (`mute` | `promote_cohost` | `promote_presenter` | `kick` | `admit`) calls LiveKit `RoomServiceClient.mutePublishedTrack` / `removeParticipant` and updates `ClassroomParticipant` + audit log.
- **Permission checks:** Host/Co-Host only; Co-Hosts cannot remove the Primary Host.
- **Success / Failure / Empty / Loading / Destination:** Removed user receives `kicked` socket event, WebRTC disconnects immediately, and user redirects cleanly with clear notice. Stays inside `/classroom/:id`.

### Journey 11 — Collaborating During Sessions (`Chat`, `Polls`, `Q&A`, `Whiteboard`, `Breakouts`)
- **Starting point:** Active `/classroom/:id` or `/study-rooms/:id`.
- **User action:** Sends message/reply/emoji reaction, votes on live Poll, submits/upvotes Q&A question, raises hand, sketches on Excalidraw tab, or joins assigned Breakout room.
- **Interface response:** Real-time Socket.IO updates (<100ms) with zero 5s polling stutter; host draw-lock indicator cleanly shows *View-Only* vs *Can Edit* on Whiteboard.
- **Backend operation:** Saves `Message`, `ClassroomPoll` atomic vote, `qa_questions`, and `WhiteboardBoard` snapshots (`whiteboard:delta` throttled).
- **Permission checks:** Honors `chat_mode` (`everyone | hosts_only | disabled`), community mute status, and whiteboard lock permissions server-side.
- **Success / Failure / Empty / Loading / Destination:** Empty tabs show helpful prompts (*"No questions yet — ask the first one"*); disconnects queue unsent drafts cleanly.

### Journey 12 — Sharing Learning Resources
- **Starting point:** `Resources` panel inside Classroom, Study Room, or Community Space.
- **User action:** Picks **"Attach Existing Note"** (NotesHub picker), **"Upload PDF/Image"**, or **"Paste Verified Link"**.
- **Interface response:** Shows resource preview card with uploader badge, file type icon, and safe external indicator.
- **Backend operation:** `POST /api/classrooms/:id/resources` (or `/api/spaces/:id/resources`) stores lightweight `noteId` reference (no file duplication!) OR validated upload metadata (`urlSafety.js` + magic-byte check). Broadcasts `resource:added`.
- **Permission checks:** In Classrooms -> Host/Co-Host/Presenter default (or student if host enables `allow_student_resources`); in Study Rooms -> any active member.
- **Success / Failure / Empty / Loading / Destination:** Unsafe URLs (`javascript:`, private IP SSRF) blocked cleanly (`400`); remains accessible inside Recap and parent Community Space.

### Journey 13 — Leaving Sessions (All 4 Exit Scenarios)
- **Starting point:** User clicks `Leave` / `End Session` or closes tab.
- **User action & System Logic:**
  1. *Attendee Leave:* Disconnects LiveKit room cleanly, leaves `classroom_{id}` Socket room, computes `attendance_seconds` up to exit, keeps class live for everyone else -> routes to `/classrooms` (or `/classroom/:id/recap` if completed).
  2. *Host Temporary Leave:* Prompts `"Leave temporarily (class continues for 15m) OR End Session for all?"`. Temporary leave keeps active room open; if Host doesn't return within grace period, room cleanly closes (`roomReaperJob`).
  3. *Host End Session:* Terminates LiveKit room (`closeRoom()`), marks `completed`, broadcasts `session_ended` -> routes everyone to `/classroom/:id/recap`.
  4. *Study Room Empty:* Last student leaving starts 15m park timer before automatic archive.
- **Backend operation:** LiveKit webhook (`participant_left`, `room_finished`) + `POST /api/classrooms/:id/leave` updates real `attendance_seconds` and active counts idempotently.

### Journey 14 — Returning to Session Materials (`/classroom/:id/recap`)
- **Starting point:** Post-session redirect, Classroom History (`/classrooms` *Past Recaps*), or Community notification.
- **User action:** Reviews session overview, attendance badge/certificate, attached Notes/Whiteboard snapshots, persisted chat/Q&A, or clicks **"Ask Follow-up in Community Space"**.
- **Interface response:** Displays ONLY verified stored data (no fake summaries or dead replay players); if host pasted a verified `recording_url`, renders safe player/link; if `GEMINI_API_KEY` summary exists, shows formatted takeaways.
- **Backend operation:** `GET /api/classrooms/:id/recap` queries persisted `Message`, `ClassroomPoll`, `WhiteboardBoard`, `ResourceLink`, and real `ClassroomParticipant` attendance.
- **Permission checks:** Private/invite-only recaps strictly require `ClassroomParticipant` or Host/Admin membership (`403` otherwise).

### Journey 15 — Managing Notifications & Preferences (`/settings/notifications` + Audio/Video/Privacy/Accessibility)
- **Starting point:** Top-bar User Avatar -> `Settings` (`/settings`) or Notification Bell gear icon.
- **User action:** Configures Notification channels (`In-App`, `Email`, `Push`, `Quiet Hours`), Default Pre-Join Mic/Cam state, Preferred Devices, Profile/Presence Privacy (`Show Studying status`, `Who can DM/Call me`), Community/Room Hosting defaults, and Reduced Motion / High-Contrast captions/UI prefs.
- **Backend operation:** `PUT /api/settings/preferences` persists `NotificationPreference` + `User.roomPreferences` (`localStorage` synced ONLY for non-sensitive device IDs per browser).
- **Success / Failure / Empty / Loading / Destination:** Immediate optimistic toggle + saved confirmation toast; failure reverts toggle cleanly.

---

## PHASE 5 — Screen-by-Screen UI/UX Specifications (`Screens A–J`) & Adaptive Live Layouts

### 5.1 Screen Specifications `A–J`
- **A. Learning Home (`/dashboard`):**
  - *Hero Action Bar:* Live Classrooms / Open Study Rooms happening now in user's joined Communities (1-click Join).
  - *Core Grid:* Top-left **Upcoming Schedule** (next 3 classrooms/study sessions with countdown + `.ics`); Top-right **Active Study Rooms** (quick seat grab); Middle **My Joined Communities & Unread Spaces**; Bottom-left **Recommended Learning Spaces** (based on `interestTags`); Bottom-right **Recent Activity & Quick Actions** (`Start Study Room`, `New Post`, `Messages`, `Host Class`).
- **B. Community Discovery (`/community`):**
  - Search input + Category/Campus/Activity filter chips + `+ Create Community` CTA; 2–3 column clean bordered cards showing Community avatar, category badge, `Active Rooms` pulse badge, member count, 1-sentence purpose, `Preview` + `Join / Requested` action.
- **C. Community Workspace (`/spaces/:slug`):**
  - Top Community Header (Banner strip, verified badge, member count, `Joined` menu, `Settings` gear for Owners/Admins).
  - Left Space Rail (`#general-feed`, `#q-and-a`, `#resources`, `#study-lounge` live occupant count).
  - Main Area switches cleanly by Space type (`Discussions`, `Resources`, `Upcoming Sessions` calendar cards, `Members Directory` with presence + `Message` button, and `Community Settings` moderation console).
- **D. Study Room Directory (`/study-rooms`):**
  - Live header counter (`14 Students Studying Now`), filter pills (`Silent Focus`, `Open Chat`, `With Space Link`, `Seats Available`), clean cards displaying Topic, Host/Peers avatars, Occupied/Capacity (`5/8`), current Pomodoro badge (`Break 03:45`), and `Join Room` / `Full` state + `+ Create Study Room` dialog.
- **E. Study Room Interface (`/study-rooms/:id`):**
  - Top Bar: Topic, Synced Pomodoro Clock (`Play/Pause` for creator or shared vote, ambient sound toggle), Invite Link copy, Room Settings gear, Leave Room.
  - Workspace: Resizable split between **LiveKit Camera/Mic Grid** (optional cam-off sleek avatar tiles) and **Shared Whiteboard / Task Goals Checklist**, plus dockable right **Chat + Attached Notes Resources** sidebar.
- **F. Classroom Scheduling (`/host-dashboard` modal or page):**
  - Clean 2-column form: Left = Title, Subject, Description, Tags, **Parent Association** selector (`None / Community Space / Study Group / Event`); Right = Date/Time/Duration + Conflict Check badge, Max Capacity + Waitlist toggle, Visibility (`Public`, `Unlisted`, `Invite-Only`), and Initial Permission toggles (`Waiting Room Lobby`, `Student Screen Share`, `Chat Mode`).
- **G. Pre-Join Greenroom (`/class-preview/:id`):**
  - Clean 16:9 Local Video Card (Avatar placeholder when Cam Off, subtle Blur/Mirror toggle, Live Mic input level meter) + 3 Hardware Selectors (`Microphone`, `Speaker`, `Camera`) + Connection Status check + Display Name readout + Consent checkbox (if recording URL policy shown) + Primary **`Join Classroom`** CTA & Secondary **`Join Listen-Only`** CTA.
- **H. Live Classroom (`/classroom/:id`):**
  - Dark calibrated stage (`#0B0F17`), top slim bar (`48px`), adaptive video/presentation stage (see Section 5.2), collapsible `320px` right panel (`People` [including Lobby Admit queue], `Chat` [All / Hosts-Only whisper], `Activities` [Polls, Q&A, Breakout Rooms, Whiteboard toggle], `Resources`, `Host Controls`), and centered floating bottom control bar (`44px` tactile controls with tooltips & keyboard shortcuts `M`, `V`, `H`, `C`).
- **I. Post-Session Experience (`/classroom/:id/recap`):**
  - Session metadata card (Host, Date, Real Duration, Linked Community/Study Group), **Your Attendance** card (real attended minutes + verifiable free Certificate download when threshold met), **Shared Resources & Whiteboard Snapshots**, **Persisted Chat & Answered Q&A**, **Genuine Recording / AI Summary** (only rendered if present in DB; otherwise clear empty state), and **`Continue Discussion in [Community Space]`** button.
- **J. Settings (`/settings/*` inside `SettingsLayout.tsx`):**
  - Expand existing `SidebarNav` from 3 tabs to 6 crisp Cobalt-styled tabs: `Profile`, `Audio & Video` (default devices, mute-on-join, low-bandwidth mode), `Notifications` (`NotificationPreference` per module + Quiet Hours), `Privacy & Safety` (presence visibility, DM/Call allowlist, blocked users), `Community & Host Permissions` (default room lobby/chat presets, host verification status), and `Accessibility` (reduced motion, high-contrast focus outlines, keyboard shortcut hints).

### 5.2 Intelligent Adaptive Live Classroom Layouts & States (`Item 4`)

| Layout Mode | Auto-Trigger / Manual Select | Geometry & Behavior |
|---|---|---|
| **1. One-to-One Session** | `participantCount === 2` | Full remote peer video (`16:9`) + crisp bottom-right draggable self-view PiP (`192x108`). Feels personal and distraction-free. |
| **2. Small Group Study** | `3 <= count <= 8`, no presentation | Balanced responsive equal-sized CSS Grid (`2x2`, `3x2`, `4x2`), equal visual weight, Cobalt speaking outline. |
| **3. Larger Classroom** | `count > 8` or `type === 'webinar'` | Host/Co-Hosts + Active Speaker (`top 4–6` dynamically promoted by LiveKit Dynacast) pinned in main grid + compact scrollable participant strip (`+24 others listening` badge to save CPU/bandwidth). |
| **4. Screen Sharing** | Any track `Source.SCREEN_SHARE` active | **75% Left Stage** locked crisp to Screen Share (`zoom/fit` toggle) + **25% Right/Top Strip** showing active presenter & 3 recent speakers. |
| **5. Presentation + Whiteboard** | `Excalidraw` tab active | **Interactive Excalidraw Canvas fills main stage** + **floating 180px Host/Speaker video strip** cleanly docked top-right so teaching never obscures drawings. |
| **6. Active Speaker Focus** | User selects `Speaker` view | Single large high-bitrate frame locked to current dominant speaker (2-second debounce hysteresis prevents jarring rapid flickers) + 4-tile bottom filmstrip. |
| **7. Audio-Only Participation** | Low-bandwidth toggle or cam-off cohort | Automatically disables incoming HD video subscriptions (`subscribeVideo: false` in LiveKit!), showing sleek Cobalt avatar cards with crisp animated audio waveform rings—cuts bandwidth >85%. |
| **8. Mobile Participation** | Viewport `< 768px` | Shared Screen / Speaker top (`60%`) + Secondary Speaker / Self (`25%`) + Compact 5-button toolbar (`Mic`, `Cam`, `Raise Hand`, `Drawer`, `Leave`); `Drawer` opens `65vh` Radix `Sheet` for Chat/People/Polls without covering active speaker. |

#### Explicit Visual & Accessible Interaction States
1. **Muted:** Red mic-off icon badge on tile corner + button background `#B91C1C` + `aria-pressed="true"` + screen-reader announce.
2. **Camera Off:** Centered crisp `Avatar` initials on `#111827` surface + subtle subtle `Cam Off` badge; zero black dead rectangle.
3. **Speaking:** Smooth `2px` Cobalt (`#3B82F6`) glow ring + animated 3-bar audio equalizer icon driven by LiveKit `isSpeaking`.
4. **Hand Raised:** Persistent Amber (`#F59E0B`) `Hand` pill badge on participant tile AND sorts user automatically to top of `People -> Raised Hands` queue with numbered order (`#1`, `#2`).
5. **Screen Sharing:** Persistent Cobalt top banner (`"You are sharing your screen · [Stop Sharing]"`) preventing accidental privacy leaks.
6. **Connection Unstable:** Subtle Amber warning icon (`1 bar`) on tile + top non-blocking pill (*"Weak network — lowering video quality automatically"*).
7. **Reconnecting:** Translucent `#0B0F17/80` scrim over stage with animated spinner (*"Reconnecting audio & video..."*) retaining unsent chat input while ICE/Socket restores.
8. **Waiting for Host:** Clean centered lobby card showing Classroom Title, Scheduled Time, animated waiting indicator, and `Test Mic/Cam` shortcut (no dead stage).
9. **Session Ended:** Dedicated transition card (*"Class ended by Host · Redirecting to Recap in 3s..."*) with instant button `View Recap Now` or `Back to Community`.

---

## PHASE 6 — Unified Design System Component Catalog (`Item 7` — All 18 Components)

All 18 components extend `src/components/ui/*` and `src/tokens.css` (migrating legacy `--gold` classes in `SettingsLayout.tsx` cleanly to `--primary` Cobalt):
1. `AppShell` — Root router wrapper (`Header`, `CommandPalette`, `SocketProvider`, global `IncomingCallPortal`, optional bottom `MobileTabBar`).
2. `WorkspaceSidebar` (`248px` collapsible rail) — Shared left rail inside Community/Space/Inbox views.
3. `Header` (Top Navigation `64px`) — 5 grouped dropdowns, Search pill, Messages drawer, Notification bell, Status/Avatar menu.
4. `Breadcrumbs` — Contextual path bar (`Community > Space > Session > Recap`) using `src/components/ui/breadcrumb.tsx`.
5. `CommunitySwitcher` — Compact combobox/popover in WorkspaceSidebar switching Communities + active room dot.
6. `CommandSearch` (`CommandPalette` + `SearchBar`) — Instant `Cmd+K` jump across People, Communities, Rooms, Classrooms, Notes, Teams.
7. `SessionCard` — Single standardized card component parameterized by `variant="classroom" | "study-room" | "recap"` (badges, host/occupants, time/Pomodoro, single clear CTA).
8. `ParticipantAvatar` — Unified avatar wrapping size (`xs|sm|md|lg`), verified shield/host crown badge, and fallback initials.
9. `PresenceIndicator` — Shared status dot (`online | studying | in_call | dnd | offline`) tied to Valkey/Socket presence.
10. `VideoTile` — Standardized LiveKit video/avatar tile implementing all 9 interaction states + tile menu (`Pin`, `Mute`, `Remove` for hosts).
11. `MeetingToolbar` — Predictable accessible dock (`Mic + device menu`, `Cam + device menu`, `Share Screen`, `Hand`, `Whiteboard`, `Sidebar`, `Leave/End`).
12. `ParticipantDrawer` — Right/Bottom Sheet drawer splitting `In Room` (speaking/hand-raised sort), `Waiting Lobby` (admit/deny), and `Host Quick Safety Toggles`.
13. `UnifiedChatPanel` — Shared chat component (`UnifiedConversationThread`) used in `/messages`, Spaces Chat, Team Chat, Study Rooms, and Classrooms (Markdown, attachments, replies, reactions, read receipts).
14. `ResourcePanel` — Unified NotesHub attach picker, safe URL link form, and upload cards.
15. `SettingsPanel` — Cobalt-themed `SettingsLayout` card system for Media, Notifications, Privacy, Community, Host, Accessibility.
16. `ConfirmActionDialog` — Standardized `AlertDialog` for irreversible/disruptive actions (`Kick Participant`, `End Class for All`, `Delete Community`, `Ban Member`).
17. `ToastAndCallAlert` — `Sonner` toast styling + persistent elevated Incoming Call / Waiting-Room Admit notification card.
18. `MobileBottomNav` — Fixed 5-tab mobile bar (`Home`, `Spaces`, `Messages`, `Live`, `Career`) respecting `env(safe-area-inset-bottom)`.

---

## PHASE 7 — Product Pattern Research Synthesis (`Item 8`)

Inspected official documentation for **Google Meet** (`support.google.com/meet/`) and **Circle** (`help.circle.so/p/live-and-events`, `circle.so/events`) and distilled non-proprietary product principles:
- **From Google Meet Patterns:**
  1. **Pre-Join Greenroom Separation:** Dedicated media check and device setup *before* consuming SFU bandwidth or interrupting an active session—plus *Companion / Listen-Only* graceful entry.
  2. **Host Safety Locks as Single Drawer:** Quick Access (Lobby toggle), *Let everyone share screen* toggle, *Send chat messages* toggle, and *Mute All* clustered predictably inside one Host Controls sheet.
  3. **Hysteresis & Activity Tabs:** Keeping Polls, Q&A, Breakouts, and Whiteboard neatly inside one collapsible **Activities** panel rather than scattering floating popups across video tiles.
- **From Circle Patterns:**
  1. **Live Streams vs. Interactive Rooms Distinction:** StudentHub maps Circle's dual format natively—`VirtualClassroom` (`type: 'webinar'` = presenters on stage, students raise hand to speak; `type: 'interactive'` = open room) vs. `StudyRoom` (Circle *Live Room* = symmetric peer participation).
  2. **Events & Spaces Closed Loop:** Every Classroom/Workshop links directly to a **Space** + `.ics` calendar sync + automated reminders + **Post-Session Recap** posted back into the Community Space so conversation continues asynchronously instead of dying when the call closes.

---

## PHASE 8 — Unified Role & Permission System Matrix (`Item 5`)

Enforced strictly server-side in Express middleware, Socket.IO handlers (`socketSecurity.js`), and LiveKit JWT grants (`/api/media/token` — **never** trusted from client payloads):

| Capability | Community Owner | Community Admin | Moderator | Classroom Host | Co-Host | Presenter *(Promoted)* | Participant *(Member)* | Guest *(Unauth / Public Preview)* |
|---|---|---|---|---|---|---|---|---|
| **Create Scheduled Classroom** | Yes *(in Community)* | Yes *(in Community)* | Configurable *(Owner toggle)* | Yes *(Verified Host)* | No *(session-only)* | No | If `is_verified_host` (global) | **No** |
| **Start Instant Study Room** | Yes | Yes | Yes | Yes | Yes | Yes | Yes *(logged-in)* | **No** |
| **Invite Participants / Mint Invite** | Yes | Yes | Yes *(if allowed)* | Yes | Yes | No | Copy public/member link only | **No** |
| **Admit Waiting Lobby** | In hosted rooms | In hosted rooms | Yes *(when Co-Host)* | **Yes** | **Yes** | No | No | **No** |
| **Mute Others' Audio/Video** | Yes *(Community rooms)* | Yes *(Community rooms)* | Yes *(assigned)* | **Yes** | **Yes** | No | Self only | **No** |
| **Remove / Kick / Ban User** | **Yes** *(incl. Admins)* | **Yes** *(except Owner)* | Temp Kick / Mute | **Yes** *(session)* | **Yes** *(except Host)* | No | No | **No** |
| **Share Screen** | Yes | Yes | Yes | **Yes** | **Yes** | **Yes** | Configurable by Host (`allow_screen_share`) | **No** |
| **Manage Chat (`All / Hosts-Only / Delete`)** | Yes *(Spaces)* | Yes *(Spaces)* | Yes *(delete/mute)* | **Yes** | **Yes** | Own msgs only | Own msgs only *(if `chat_mode !== 'disabled'`)* | **No** |
| **Create & Close Live Polls** | Yes *(Spaces)* | Yes | Yes *(Co-Host)* | **Yes** | **Yes** | No | Vote only | **No** |
| **Manage Resources (Add/Remove)** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | Add own | Configurable *(Add in Study Rooms)* | Read public preview metadata only |
| **End Session for Everyone** | In owned rooms | In owned rooms | No | **Yes** | No *(only Host ends)* | No | **No** *(Leaves without closing)* | **No** |

> **Guest Policy:** Unauthenticated users (`Guest`) can view public landing/discovery listings and public Classroom greenroom metadata (`GET /api/classrooms/public/:id` with `join_code` stripped), but **must sign in** (`/auth`) before joining any live Socket.IO room, sending chat messages, entering Study Rooms, or receiving a WebRTC LiveKit token.

---

## DELIVERABLE SUMMARY — Execution Order & Quality Gates (`Items 9 & 10`)

### 12-Phase Execution Status & Roadmap
- **Phases 1–8 (COMPLETE AT GATE):** Repository Audit (`Phase 1`), Product Definition (`Phase 2`), Information Architecture (`Phase 3`), 15 User Journeys (`Phase 4`), Screen-by-Screen & Adaptive Live UX (`Phase 5`), 18-Component Design System (`Phase 6`), Technical Stack & Pattern Research (`Phase 7`), Backend & 8x11 Permission Matrix (`Phase 8`).
- **Phases 9–12 (AWAITING YOUR APPROVAL TO START CODE IMPLEMENTATION):**
  - **Phase 9 (Implementation — Ordered Work Packages):**
    - `WP-9A`: Fix `Permissions-Policy`, singleton `SocketProvider`, `@socket.io/mongo-adapter` / Valkey config, `Conversation` + `Message` models + backfill migration.
    - `WP-9B`: `MediaProvider` (`LiveKitMediaProvider` + `JitsiMediaProvider` fallback), `/api/media/token`, `/api/media/webhooks`, `docker-compose.yml` (`livekit-server` + `coturn` + `valkey`), replace Daily.co & external Team call URLs.
    - `WP-9C`: `/messages` split-pane UI + Global Incoming Call Ring Overlay + PiP dock.
    - `WP-9D`: Pre-join Greenroom device check + LiveKit Adaptive Stage (`8 layouts`, `9 states`) + Socket-driven Polls/Q&A/Settings + Excalidraw Whiteboard + truthful Recap.
    - `WP-9E`: `Community` / `Space` / `CommunityMember` + Drop-in Pomodoro `StudyRoom` (`/community`, `/spaces/:slug`, `/study-rooms`).
  - **Phase 10 (Cross-Module Wiring):** Connect `StudyGroup`, `Team`, `Event`, `NotesHub`, `Notifications` (`classroomCron` / `studyGroupCron` -> `notificationService`), `UserProfile`, `Header` 5-pillar nav, `MobileBottomNav`, and expanded `CommandPalette` / `/api/search`.
  - **Phase 11 (Testing & Responsive Verification):** Execute all **16 mandatory QA scenarios** across Jest, Vitest, and multi-user Playwright (`Desktop` + `Mobile 375px`).
  - **Phase 12 (Production-Readiness Review):** VPS LiveKit + TURN verification, bundle chunk-splitting audit, staging deploy runbook, and final release report.

### Mandatory Quality Gate Checklists (Evaluated Per Work Package)
- End-to-end user journey passes cleanly (happy path + empty/loading/error/permission-denied states).
- UI reuses `src/tokens.css` & 18-component Design System with zero dead decorative buttons or generic bloat.
- Every permission enforced on REST, Socket.IO, AND LiveKit JWT claims.
- All existing backend Jest (`14/14`) and frontend Vitest (`11/11`) suites continue passing alongside net-new integration & E2E tests.
