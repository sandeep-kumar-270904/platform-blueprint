# STUDENTHUB — Complete Virtual Classroom & Connected Learning Ecosystem Master Blueprint

> **Document Type:** Consolidated Product Definition, Information Architecture, Visual Design System, User Journeys, Live Classroom Spec, System & Data Blueprint, Integration Matrix, and Approval Gate  
> **Repository Grounding:** `platform-blueprint` (Commit `5a93fa1`) · Verified against `164` frontend pages (`168` routes), `348` components, `169` backend route files, `270` Mongoose models, and `5` Socket modules.  
> **Execution Rule:** No large-scale code implementation begins until **DECISIONS THAT REQUIRE APPROVAL** (§11) are reviewed and signed off.

---

## 1. PRODUCT DEFINITION

### 1.1 Module Purpose & Responsibilities (All 13 Core Surfaces)

| Module | Exact Purpose & Product Boundary |
|---|---|
| **Learning Home** (`/dashboard`) | Daily student command center showing active live rooms right now, upcoming registered classes/study sessions, unread community spaces/DMs, quick room/group launch CTAs, and real study activity. Reuses `DashboardOverview` + `VirtualClassroomWidget`. |
| **Communities** (`/community`, `/spaces/:slug`) | Macro campus or topic hubs *(e.g., "GATE CS 2027", "VIT Campus", "Open-Source Builders")* that organize members, moderation roles, and curated Spaces. |
| **Community Spaces** *(Channels inside a Community)* | Focused thematic sub-areas inside a Community (`Feed` for structured posts/polls, `Chat` for continuous real-time conversation, `Resources` for pinned notes/files, `Study Lounge` for drop-in rooms). Wraps existing `StudyGroup`, `SkillCircle`, and `IdeaCircle` smoothly without breaking legacy routes. |
| **Discussions** (`/community/post/:id`, `/qa-board`, `ForumThread`) | Persistent asynchronous threaded posts, upvotes, Q&A accepted answers, and long-form knowledge sharing organized by topics/Spaces so answers stay searchable months later. |
| **Live Classrooms** (`/classrooms`, `/class-preview/:id`, `/classroom/:id`) | Scheduled, host-led interactive lectures, bootcamps, or webinars with registration capacity, automatic waitlists, invite codes, pre-join greenroom, host moderation, polls, Q&A, attendance tracking, and post-session recaps (`VirtualClassroom`). |
| **Instant Study Rooms** (`/study-rooms`, `/study-rooms/:id`) | **Unscheduled, drop-in ambient co-studying rooms** (`2–16` students, cam-optional) featuring synchronized Pomodoro focus cycles, shared goal checklists, casual chat, and a collaborative whiteboard scratchpad (`StudyRoom`). |
| **Study Groups** (`/study-groups`, `/study-groups/:id`) | Persistent, small-to-medium peer accountability cohorts (`3–30` students) tracking recurring `GroupSession` schedules, cohort discussions, GD live quizzes, and group resources (`StudyGroup`). |
| **Teams** (`/team-hunt`, `/team-hunt/:id`) | Execution-focused hackathon, startup, or academic project squads (`2–6` members) managing applications, roles, shared deliverables, team chat, and instant team video huddles (`Team`, `TeamApplication`, `TeamCallSession`). |
| **Events and Workshops** (`/events`, `/events/:id`) | Time-bound campus fests, hackathons, guest talks, and workshops featuring RSVPs, check-ins, calendars, feedback, and 1-click links into hosted Live Classrooms (`Event`, `EventRegistration`). |
| **Direct Messaging** (`/messages`) | Unified student inbox for 1:1 DMs, small ad-hoc group threads, Team chats, Study Group chats, and Mentor/Housing threads—replacing fragmented module-locked chat UIs and hidden `/alumni/connections/messages` routing. |
| **Shared Resources** (`/notes`, Space/Classroom Resources) | Centralized notes library (`NotesHub` `Note` model) plus lightweight authorized file attachments (`UploadedDocument.sharedScope`) and verified safe external links referenced across Spaces, Study Groups, Teams, and Classrooms without duplicating binaries. |
| **Notifications** (`/notifications`, Top-Bar Bell) | Single preference-aware notification stream (`NotificationService`) aggregating mentions, replies, classroom reminders, group invites, waiting-room admissions, and incoming call alerts with clickable deep-links. |
| **Student Profiles** (`/profile/:id`) | Student identity card displaying bio, university verification, badges, skills, joined public Communities, hosted Classrooms, and public activity—featuring direct `Follow` and `Message` entry points while enforcing `blocked_users` and privacy settings. |

### 1.2 Explicit Conceptual Distinctions (Eliminating Module Ambiguity)

1. **Community vs. Study Group:** A **Community** is a broad, multi-channel ecosystem (`50–10,000+` students organized into `#announcements`, `#doubts`, `#resources`, `#events`); a **Study Group** is a tight-knit cohort (`3–30` students) aligned around a specific weekly syllabus or exam cadence with strict membership accountability.
2. **Study Room vs. Scheduled Classroom:** A **Study Room** starts instantly with zero calendar ceremony, lets peers study side-by-side (often muted with Pomodoro timers), and survives if its creator leaves until the room stays empty; a **Scheduled Classroom** has a planned start time, host/co-host authority, capacity/waitlists, structured Q&A/polls, real attendance logging, and a formal post-session Recap.
3. **Classroom vs. Event:** An **Event** is a discoverable campus/platform calendar occasion (in-person or online, with ticketing/check-in QR/external venue and multi-track schedule); a **Classroom** is a live interactive online learning room. An online workshop Event *links* to a Classroom as its live delivery venue.
4. **Team vs. Community:** A **Team** recruits specific skill roles (`Frontend`, `ML`, `Design`) to ship one concrete hackathon/project deliverable (`recruiting -> active -> completed`); a **Community** exists continuously for peer learning, discussion, and networking across cohorts.
5. **Discussion vs. Live Conversation:** A **Discussion** (`CommunityPost` / `QAQuestion`) is structured, titled or categorized, searchable, and meant for thoughtful asynchronous replies; a **Live Conversation** (`Message` inside Chat / Classroom / DM) is fast, ephemeral-style back-and-forth messaging with typing indicators and real-time read state.

### 1.3 Product Feature Matrix

| Feature | Purpose | User Roles | Entry Points | Connected Modules | Required Backend Support | Priority |
|---|---|---|---|---|---|---|
| **Community & Space Hub** | Structured topic homes with Feed, Chat, Resources & Live Lounge | Owner, Admin, Mod, Member, Guest (public view) | Top Nav `LEARN -> Communities`, Learning Home | Discussions, Study Rooms, Classrooms, Events | `Community`, `CommunityMember`, `Space`, `InviteToken` CRUD + RBAC | **P0** |
| **Normalized Messaging & Calls** | Unified 1:1 DM, Group & Team chat + instant voice/video huddles | Logged-in Student, Mentor, Team Member | Top Bar `Messages` icon, Profile `Message`, Team Chat | Teams, Study Groups, Communities, Profiles | `Conversation`, `Message` (keyset paginated), `MediaRoom`, Socket `conv:*` / `call:*` | **P0** |
| **Classroom Scheduling & Pre-Join Lobby** | Reliable greenroom device check, invite codes, waitlists & role gate | Host, Co-Host, Participant, Guest (preview) | `Classrooms`, `Host Studio`, Space/Event/Study Group | Communities, Study Groups, Events, Notifications | `VirtualClassroom`, `ClassroomParticipant` (unique index), `InviteToken` | **P0** |
| **Live Classroom Media + Moderation** | Self-hosted LiveKit SFU with 8 adaptive layouts, mute/kick/lobby/lock | Host, Co-Host, Presenter, Participant | `/class-preview/:id -> /classroom/:id` | Notifications, Attendance, Recap | `MediaProvider` (`livekit-server-sdk`), `/api/media/token`, `/api/media/webhooks` | **P0** |
| **Persisted Session Chat, Polls & Q&A** | Real-time Socket.IO session interaction preserved into Recap | Host, Co-Host, Participant | Inside `/classroom/:id` right sidebar | Recap, AI Summary (`GEMINI_API_KEY`) | Socket `classroom:*`, `Message`, `ClassroomPoll`, `qa_questions` | **P0** |
| **Instant Drop-In Study Rooms** | Always-on/ad-hoc co-study rooms with synced Pomodoro & task checklist | Any authenticated student | `LEARN -> Live Rooms`, Community `#study-lounge`, Study Group | Study Groups, Communities, Resources | `StudyRoom`, `MediaRoom`, `roomReaperJob.js` cleanup cron | **P1** |
| **Shared Collaborative Whiteboard** | Interactive diagramming in Classrooms, Study Rooms & Teams | Host, Co-Host, Presenter, Peer (lockable) | Classroom/Study Room `Whiteboard` tab, Team tab | Classroom Recap, Resources | `@excalidraw/excalidraw` + Yjs/Socket sync + `WhiteboardBoard` snapshots | **P1** |
| **NotesHub / Safe File Resource Sharing** | Attach existing Notes or upload PDFs/images respecting ACLs | Host, Co-Host, Presenter, Study Members | Classroom `Resources`, Space `Resources`, Chat | NotesHub, Uploads, Recap | `UploadedDocument.sharedScope`, `ResourceLink`, `urlSafety.js` | **P1** |
| **Breakout Sub-Rooms** | Split classrooms into small live discussion tables & bring back | Host, Co-Host, Participant | Classroom `Activities -> Breakouts` | Classrooms, LiveKit SFU | Dynamic LiveKit child rooms `classroom:{id}:bo:{n}` + Socket room moves | **P2** |
| **Post-Session Recap & Continuation** | Verifiable attendance, chat/Q&A/board archive & Space follow-up thread | Host, Registered Attendees | Auto-redirect on End Session, `Past Recaps` | Communities, Study Groups, Profiles, AI | `/api/classrooms/:id/recap`, `certificate`, optional Gemini summary | **P1** |

---

## 2. INFORMATION ARCHITECTURE

### 2.1 Refined Global Navigation Hierarchy (Adapted for StudentHub)

Evaluates the starter proposal (`LEARN / COLLABORATE / MY ACTIVITY`) against StudentHub's full 168-route footprint (including Career/Placement and Campus Services) so **nothing gets buried or orphaned** while keeping top-level navigation to **4 clean groups**:

```text
TOP BAR (64px fixed · Focus Slate & Cobalt)
├── Brand Mark ──► /dashboard (signed in) | / (visitor)
│
├── LEARN (Dropdown · Study & Live Instruction)
│   ├── Learning Home            (/dashboard)          — Personal daily command center
│   ├── Communities & Spaces     (/community)          — Discover & enter topic/campus communities
│   ├── Study Groups             (/study-groups)       — Cohort accountability & group sessions
│   ├── Live Study Rooms         (/study-rooms)        — Drop-in Pomodoro co-study tables  [Live badge]
│   ├── Virtual Classrooms       (/classrooms)         — Scheduled classes, paths & recaps [Live badge]
│   ├── Events & Workshops       (/events)             — Campus calendar, fests & live stages
│   ├── Notes Hub & Resources    (/notes, /learning-resources)
│   └── Quiz Arena & Roadmaps    (/quizzes, /roadmaps, /qa-board)
│
├── COLLABORATE (Rich Dropdown · Teams & Communication)
│   ├── Messages & Huddles       (/messages)           — Unified DM, Group, Team & Space inbox
│   ├── Teams (Team Hunt)        (/team-hunt)          — Hackathon & project squads
│   ├── Mentors & AMAs           (/mentors)            — 1:1 mentor sessions & AMAs
│   └── Innovation Hub           (/innovation-hub)     — Startup ideas & brainstorms
│
├── CAREER (Rich Dropdown · Existing StudentHub Placement Engine)
│   ├── Placement Hub            (/placement)
│   ├── DSA & Mock Interviews    (/placement/dsa, /placement/mock-interviews)
│   ├── Resume & Portfolios      (/resume-builder, /career-path, /ai-mentor)
│   └── Application Tracker      (/tracker)
│
├── CAMPUS (Compact Dropdown · Verified Campus Utilities)
│   ├── College Insights & Compare (/college-insights, /compare)
│   ├── Hostels, Rentals & Roommates (/hostels, /room-rentals, /roommate-finder)
│   └── Campus Repair & Wellness (/repair, /wellness, /creators, /news)
│
└── RIGHT UTILITY TRAY
    ├── [Search Pill ⌘K]         ──► CommandPalette (People, Communities, Rooms, Classrooms, Events, Notes) ──► /search
    ├── [Messages Icon + Badge]  ──► Quick Inbox Popover ──► /messages
    ├── [Notification Bell]      ──► Grouped Notifications Popover ──► /notifications
    └── [Avatar + Presence Dot]  ──► User Menu (Status selector, Profile, Host Studio, Admin Console, Settings, Sign Out)
```

### 2.2 Multi-Viewport & Contextual Navigation Behavior
- **Desktop (`>=1024px`):** Full 64px top bar; inside Community/Space/Inbox/Group workspaces, a collapsible **248px Workspace Left Rail** appears seamlessly below the navbar (`max-w-[1520px]`). Clicking outside collapses nothing abruptly; Landing (`/`) and focused tools (`/resume-builder`, `/classroom/:id`) hide the workspace sidebar.
- **Tablet (`768px–1023px`):** Top bar trims dropdown triggers cleanly into compact icons + drawer; Workspace Sidebar becomes an on-demand slide-over drawer toggled from a top-left sub-header button.
- **Mobile (`<768px`):**
  - Top Compact Bar (`56px`): Brand, Search button, Bell, Hamburger Sheet (for Career/Campus/Host/Settings).
  - **Persistent 5-Tab Bottom Bar (`56px` + safe area):** `Home` (`/dashboard`) · `Communities` (`/community`) · `Live` (`/study-rooms` / `/classrooms`) · `Messages` (`/messages`, unread badge) · `Career` (`/placement`).
- **Community Sidebar:** Top `CommunitySwitcher` combobox -> Joined Spaces grouped (`Feeds & Q&A`, `Live Study Lounges` showing active user count badges, `Resources`) -> `Upcoming Sessions` shortcut -> `Settings` (Owners/Admins).
- **Classroom Sidebar:** Right `320px` tabbed rail inside `/classroom/:id` (`People`, `Chat`, `Activities [Polls/Q&A/Whiteboard/Breakouts]`, `Resources`, `Host Controls`), collapsing into a `65vh` bottom sheet on mobile.
- **Breadcrumbs & Contextual Action Menus:** Every Workspace, Group, Room, and Recap renders `<Breadcrumbs />` (e.g., `GATE CS 2027 > #os-systems > Session Recap`). Contextual `"..."` overflow menus on cards expose `Copy Invite Link`, `Schedule Session Here`, `Attach Note`, `Mute Notifications`, or `Leave`.
- **User Profile Menu:** Inline Presence Selector (`Online`, `Focusing`, `Do Not Disturb`), `My Profile` (`/profile/:id`), `Host Studio` (`/host-dashboard` when `is_verified_host`), `Admin Console` (when `admin`), `Collaboration Settings` (`/settings`), `Sign Out`.
- **Preserving Context Across Modules:** Active audio/video calls stay connected when navigating back to `/notes` or `/spaces/:slug` via a **floating Picture-in-Picture mini-call bar (`240×136` desktop / bottom chip mobile)**, and closing/clicking returns immediately to the active room without dropping the WebRTC track.

---

## 3. COMPLETE UI/UX DESIGN (Screens A–M of A–Z)

> *Every screen inherits `"Focus Slate & Cobalt"` tokens (`#F8FAFC` / `#0B0F17` canvas, `#FFFFFF` / `#111827` `1px` bordered cards, `#2563EB` Cobalt CTAs, `Inter` + `JetBrains Mono`, zero decorative filler).*

### Screen A — Learning Home (`/dashboard`)
1. **Purpose:** Immediate orientation hub showing what is live, what is next, and where to resume learning.
2. **Layout Structure:** 12-col max `1520px` container: Top Urgent Live Action Strip -> 2-col Asymmetric Grid (`8 cols` Left Main / `4 cols` Right Schedule & Activity).
3. **Header Design:** Global Top Bar + concise greeting header (`"Welcome back, Ananya"`) + Quick Launch buttons (`+ Start Study Room`, `Join via Code`).
4. **Navigation Elements:** Top Bar, Breadcrumb hidden at root Home, click-through cards to Spaces, Rooms, Classrooms, Messages.
5. **Main Content:** Live Now Carousel *(active classrooms/study rooms in joined spaces)*, Upcoming Registered Sessions list (`date/time`, countdown, `Pre-Join Lobby` CTA), and My Joined Communities grid (`unread` count badge).
6. **Secondary Panels:** Recommended Learning Spaces *(matching user interests)*, Recent Activity Feed *(mentions, shared notes, recaps)*, Quick Actions card.
7. **Primary / Secondary Actions:** Primary = `Join Live Room` / `Start Study Room`; Secondary = `Explore Communities`, `Open Calendar`, `View All Recaps`.
8. **Interactive Behavior:** Live room badges update in real time via Socket `discovery:pulse`; dismissing tips persists cleanly.
9. **Responsive Behavior:** Tablet stacks right rail below main; Mobile collapses Live Now into horizontal swipe cards cleanly above Upcoming Sessions.
10. **Loading / Empty / Error States:** Exact card/row `<Skeleton />` matches; new user Empty State prompts *"Join 2 starter communities or drop into an open study room"* (`Explore Communities` CTA); Error State renders inline retry card without blanking sidebar.
11. **Accessibility:** Landmark `<main>`, `aria-live="polite"` on live counter changes, full keyboard tab order with `2px` Cobalt focus rings.

### Screen B — Discover Communities (`/community`)
1. **Purpose:** Help students find active subject, exam, project, or campus communities fast.
2. **Layout Structure:** Left Category/Filter Rail (`240px`) + Main Responsive Card Grid (`1 / 2 / 3 cols`).
3. **Header Design:** Page title (`"Discover Communities"`), inline Search Input (`250ms` debounce), Primary CTA `+ Create Community`.
4. **Navigation Elements:** Global Top Bar, `Joined Only` / `All` quick toggle.
5. **Main Content:** Searchable community cards (Avatar, Name, Verified Campus badge, 2-line description, Category chip, Member count, Active Study Lounge dot).
6. **Secondary Panels:** Left Filters (`Category`, `Visibility [Public / Campus Verified / Request]`, `Has Active Rooms Now`, `Sort [Active / Members / Newest]`).
7. **Primary / Secondary Actions:** `Join` / `Open` / `Request Access`; Secondary = `Preview` (opens Screen C).
8. **Interactive Behavior:** Filters sync cleanly to URL query params (`/community?category=ai&active=true`) for shareable links.
9. **Responsive Behavior:** `<1024px` moves Filter Rail into a top `Filters` Radix Sheet trigger.
10. **Loading / Empty / Error States:** 6-card skeleton grid; Empty displays *"No communities match these filters"* + `Reset Filters` & `Create Community`; Error shows retry banner.
11. **Accessibility:** Filter groups use `<fieldset>` / `role="radiogroup"`, cards have descriptive `aria-label` links.

### Screen C — Community Overview (`/spaces/:slug/preview`)
1. **Purpose:** Pre-membership preview letting students inspect a community's purpose, spaces, activity level, and rules before committing.
2. **Layout Structure:** Clean `max-w-5xl` centered 2-col overview (`Hero Banner + Tabs` left `7 cols`, `Membership Summary & CTA Card` right `5 cols`).
3. **Header Design:** Top Bar + Back Breadcrumb (`Communities > Preview`).
4. **Navigation Elements:** Breadcrumb back to Discovery.
5. **Main Content:** Community Identity Banner, About & Purpose, Read-Only List of Spaces *(showing post/member counts, locking private thread bodies until joined)*, Upcoming Public Sessions preview, Moderator avatars.
6. **Secondary Panels:** Sticky right Join Card (Visibility badge, Member count, Activity indicator *"14 posts this week · 1 live study room"*, Membership Rules summary).
7. **Primary / Secondary Actions:** Primary = `Join Community` (`Public`) / `Request to Join` (`Approval`) / `Verify Invite Code`; Secondary = `Copy Share Link`.
8. **Interactive Behavior:** Private/Invite-only expands clean invite-code form inline; approval request disables button to `Request Pending`.
9. **Responsive Behavior:** Join Card sticks neatly to bottom bar on mobile `<768px`.
10. **Loading / Empty / Error States:** Single-page skeleton; 404/Secret Community shows *"Private community or invalid link"*; network retry CTA.
11. **Accessibility:** Semantic headings `h1`–`h3`, high-contrast status badges (`>=4.5:1`).

### Screen D — Community Workspace (`/spaces/:slug`)
1. **Purpose:** Unified Circle-inspired community home where discussions, resources, live lounges, and scheduled classes live together.
2. **Layout Structure:** 3-Panel Shell: Left Community/Space Sidebar (`248px`) · Center Active Space View · Optional Right Context Rail (`280px` on `>=1280px`).
3. **Header Design:** Top Community Banner Strip (Name, Live status pill, Member count, Search inside Community button, `Schedule Classroom` / `Settings` buttons for Mods/Owners).
4. **Navigation Elements:** `CommunitySwitcher`, Space List (`#announcements`, `#discussions`, `#resources`, `#study-lounge`), `Upcoming Classrooms`, `Members Directory`.
5. **Main Content:** Loads selected Screen E (`Space or Channel`), Upcoming Classrooms calendar strip, or Member Directory table (`Role badges`, `Online dot`, `Message` button).
6. **Secondary Panels:** Right Contextual Rail showing Pinned Announcements, Active Live Study Table card (`3 studying · Join`), and Next Classroom countdown.
7. **Primary / Secondary Actions:** Primary = `+ New Post` / `Join Live Table`; Secondary = `Invite Members`, `Community Settings`, `Leave Community`.
8. **Interactive Behavior:** Switching Spaces updates URL (`/spaces/:slug/:channelSlug`) without reloading the top frame or killing active PiP calls.
9. **Responsive Behavior:** `<1024px` Space list moves into top dropdown switcher; `<1280px` Right Contextual cards fold into an `Info` drawer tab.
10. **Loading / Empty / Error States:** Main frame skeleton preserves sidebar; empty Space renders first-post onboarding prompt; unauthorized private space redirects cleanly to Screen C.
11. **Accessibility:** Arrow-key navigable sidebar items, `aria-current="page"` on active Space.

### Screen E — Space or Channel (`/spaces/:slug/:channelSlug`)
1. **Purpose:** Focused feed, chat, resource, or live-lounge experience scoped to one Space.
2. **Layout Structure:** Centered max-width (`760px` for Feed/Discussions, full-height split for Live Chat, 2-col grid for Resources) inside Screen D center canvas.
3. **Header Design:** `#channel-name`, 1-line topic description, view controls (`Latest / Top / Unanswered`), `Mute Channel` bell icon.
4. **Navigation Elements:** Inherits Community Sidebar + channel-level filter tabs.
5. **Main Content:** *If `feed`:* `RichComposer` + `PostCard` list + inline `ThreadView` slide-over. *If `chat`:* `UnifiedConversationThread` real-time stream. *If `resources`:* filterable NotesHub links & authorized files. *If `study_lounge`:* Active Study Room launcher & seat list.
6. **Secondary Panels:** Thread reply Drawer (`420px`) when opening a discussion post without losing scroll position.
7. **Primary / Secondary Actions:** Primary = `Create Post` / `Send Message` / `Start Study Table`; Secondary = `Pin`, `Bookmark`, `Report`, `Share`.
8. **Interactive Behavior:** New posts/messages append in real time via Socket.IO `space:{id}` room; optimistic likes/upvotes reconcile cleanly.
9. **Responsive Behavior:** Thread slide-over opens full-screen on `<768px` with clear `Back to #channel` button.
10. **Loading / Empty / Error States:** Feed card skeletons; Empty states tailored per Space type (*"No resources pinned yet — attach a Note"*); Retry banner on fetch error.
11. **Accessibility:** Keyboard shortcut `/` focuses composer or filter; `aria-expanded` on thread replies.

### Screen F — Create Community (Wizard Modal / `/community?create=1`)
1. **Purpose:** Guided, low-friction 3-step creation flow preventing half-configured empty communities.
2. **Layout Structure:** Centered Modal (`max-w-xl`) on desktop / Full-screen Sheet on mobile with step indicator (`1. Basics -> 2. Spaces -> 3. Privacy & Launch`).
3. **Header Design:** Title + Step progress pill + `Save Draft / Cancel`.
4. **Navigation Elements:** `Back` / `Continue` / `Publish Community` footer buttons.
5. **Main Content:** Step 1: Name, Auto-slug preview, Category select, 160-char Tagline, Description, Avatar/Banner upload; Step 2: Toggle starter Spaces (`#announcements` read-only, `#general`, `#doubt-solving`, `#study-lounge`); Step 3: Visibility (`Public` / `Request Approval` / `Invite-Only`), Posting rules, Initial Invite link option.
6. **Secondary Panels:** Live miniature Community Card preview (Step 1).
7. **Primary / Secondary Actions:** `Publish Community`; Secondary = `Back`, `Copy Invite Link`.
8. **Interactive Behavior:** Real-time slug conflict check (`400ms` debounce); prevents advancing past invalid fields.
9. **Responsive Behavior:** Full-viewport scrolling sheet on mobile `<640px`.
10. **Loading / Empty / Error States:** Disabled submit with spinner during creation; inline error banner on slug collision or upload mime rejection.
11. **Accessibility:** Focus moves cleanly to step heading (`h2`) on step transitions; ESC triggers confirm-discard if dirty.

### Screen G — Community Settings (`/spaces/:slug/settings`)
1. **Purpose:** Empower Community Owners/Admins to manage Spaces, member approvals, roles, moderation, and safety without touching global Admin tools.
2. **Layout Structure:** Reuses `SettingsLayout` tabbed left nav (`General`, `Spaces Manager`, `Members & Roles`, `Join Requests`, `Moderation & Bans`) inside Community Workspace.
3. **Header Design:** Breadcrumb (`Community > Settings`) + `View Community` return link.
4. **Navigation Elements:** Vertical Settings Tabs.
5. **Main Content:** Edit identity/visibility; create/reorder/archive Spaces + set read-only posting; approve/reject pending requests; search roster to Promote (`Moderator`/`Admin`), Mute, or Ban; review reported posts/messages; generate/revoke `InviteToken`s.
6. **Secondary Panels:** Destructive Zone card at bottom of General (`Transfer Ownership`, `Archive Community` guarded by confirmation dialog).
7. **Primary / Secondary Actions:** `Save Changes`, `Approve / Reject`, `Generate Invite`.
8. **Interactive Behavior:** Dirty-state guard warns before tab switch; optimistic approval counts decrement cleanly.
9. **Responsive Behavior:** Tabs collapse into horizontal select strip `<1024px`.
10. **Loading / Empty / Error States:** Table skeleton loaders; Empty Join Requests (*"All caught up — no pending requests"*); Role forbidden redirects `403` back to Workspace.
11. **Accessibility:** Accessible table headers (`scope="col"`), destructive confirmation requires explicit action label match.

### Screen H — Study Group Directory (`/study-groups`)
1. **Purpose:** Browse and join small cohort accountability groups or manage user's active Study Groups cleanly.
2. **Layout Structure:** Top Tabs (`My Groups`, `Discover Groups`, `Recommended`) + Filter Row + Responsive 2–3 col Group Cards.
3. **Header Design:** `"Study Groups"` + Search + `+ Create Study Group`.
4. **Navigation Elements:** Top Bar, Tab switcher, Group card click-through.
5. **Main Content:** Cards displaying Group Name, Subject Focus badge, Privacy (`Open / Approval`), Active Members (`12/20`), Next Scheduled `GroupSession`, Last Activity timestamp, and `Live Room Active` pulse dot when cohort is studying.
6. **Secondary Panels:** Quick `Filters` (Subject, Activity Window, Sort `Best Match / Most Active`).
7. **Primary / Secondary Actions:** `Open Workspace` / `Join Group` / `Request Join`.
8. **Interactive Behavior:** Joining updates tab badge immediately and enables notifications.
9. **Responsive Behavior:** Full-width 1-col stack `<768px`.
10. **Loading / Empty / Error States:** Card skeletons; Empty *My Groups* suggests Recommended cohorts + `+ Create Group`; Error retry CTA.
11. **Accessibility:** Status badges never rely solely on color (`"Live"`, `"Approval Required"` text labels).

### Screen I — Study Group Workspace (`/study-groups/:id`)
1. **Purpose:** Cohort home for recurring sessions, accountability chat, shared resources, and launching live cohort classrooms/study rooms.
2. **Layout Structure:** Group Header Card + Tabs (`Discussion Chat`, `Sessions & Live`, `Resources`, `Members & Requests`, `Settings` [Owner]).
3. **Header Design:** Group Title, Subject pill, Member avatars, Quick Action buttons (`Start Cohort Study Room`, `Schedule Group Classroom`).
4. **Navigation Elements:** Breadcrumb (`Study Groups > [Name]`), Sub-tabs synced to `?tab=` URL query (`notifications` deep-link compatibility).
5. **Main Content:** Preserves existing `GroupChat` (migrated to `UnifiedConversationThread`), `GroupSessions`, Resource links, and Membership management.
6. **Secondary Panels:** Cohort Progress / Upcoming Next Session spotlight card.
7. **Primary / Secondary Actions:** `Start Study Room`, `RSVP Session`, `Add Resource`.
8. **Interactive Behavior:** Starting a Group Study Room alerts active members over Socket & embeds a live join banner at the top of Group Chat.
9. **Responsive Behavior:** Scrollable horizontal tabs on mobile; chat input sticks cleanly above mobile tab bar.
10. **Loading / Empty / Error States:** Loading tab skeletons; non-member private group renders request-to-join gate cleanly.
11. **Accessibility:** Tab panels properly linked via `aria-labelledby`.

### Screen J — Study Room Directory (`/study-rooms`)
1. **Purpose:** Discover live, drop-in peer study rooms open *right now* for quiet focus or collaborative problem-solving.
2. **Layout Structure:** Header + Live Metrics Pill + Filter Strip + 2–3 col Room Cards Grid.
3. **Header Design:** `"Live Study Rooms"` (`"X peers focusing now"`) + `+ Create Study Room` CTA.
4. **Navigation Elements:** Top Bar, Quick Jump to `Scheduled Classrooms` tab link.
5. **Main Content:** Active Room Cards (`Title`, `Subject`, `Mode [Silent Focus | Discussion]`, `Current Occupants / Capacity e.g. 5/8`, Avatar stack, Live Pomodoro countdown `Focus · 14:20`, Linked Community/Group pill).
6. **Secondary Panels:** Filter chips (`All Open`, `Silent Focus`, `Discussion`, `Has Space`, `My Communities`).
7. **Primary / Secondary Actions:** `Grab a Seat` (opens Screen L via quick greenroom toggle) or `+ Start Study Room` (Screen K).
8. **Interactive Behavior:** Occupancy (`5/8`) and Pomodoro status update dynamically every few seconds / via Socket `study_rooms:pulse`; full rooms cleanly show `Full (8/8)`.
9. **Responsive Behavior:** Single-col dense cards on mobile with 1-tap `Join` CTA.
10. **Loading / Empty / Error States:** Empty Directory (*"No open study rooms right now — start one in 10 seconds!"* with `+ Start Study Room` primary CTA); Retry on fetch error.
11. **Accessibility:** Live countdowns are not `aria-live="assertive"` (avoid screen-reader spam; update politely only on phase change).

### Screen K — Create Study Room (Quick Modal)
1. **Purpose:** Launch an instant live study room in under 15 seconds with sane defaults.
2. **Layout Structure:** Compact Radix Dialog (`max-w-md`).
3. **Header Design:** `"Start an Instant Study Room"`.
4. **Navigation Elements:** Cancel / `Launch Room` actions.
5. **Main Content:** Topic Title (`required`), Subject Tag, Study Mode (`Silent Focus [mutes mics by default]` vs `Collaborative Discussion`), Visibility (`Public` / `Linked Community or Group Only` / `Invite Link`), Max Seats (`2–16`, default `8`), Pomodoro Preset (`25/5`, `50/10`, `No Timer`), Audio/Cam Join Toggle (`Join Muted` default).
6. **Secondary Panels:** Contextual pre-fill indicator when launched from a Community or Study Group.
7. **Primary / Secondary Actions:** `Start & Enter Room`.
8. **Interactive Behavior:** Prevents user from spawning >1 simultaneous active hosted room (offers *"Return to your active room"* shortcut instead!).
9. **Responsive Behavior:** Full-width bottom sheet `<640px`.
10. **Loading / Empty / Error States:** Disabled button spinner while provisioning `StudyRoom` + `MediaRoom`; inline error on validation/rate-limit.
11. **Accessibility:** Labels bound cleanly, Enter submits when valid.

### Screen L — Live Study Room (`/study-rooms/:id`)
1. **Purpose:** Distraction-free peer co-study workspace blending ambient presence/video, Pomodoro focus accountability, shared tasks, chat, and scratchpad.
2. **Layout Structure:** Top Pomodoro & Topic Bar (`52px`) · Main Split Workspace (`Media Grid` + `Goals Checklist / Scratchpad`) · Collapsible Right Chat & Resources Drawer (`320px`) · Compact Bottom Bar (`Mic`, `Cam`, `Whiteboard`, `Resources`, `Chat`, `Leave`).
3. **Header Design:** Room Topic, Mode pill (`Silent Focus`), Synced Pomodoro Clock (`Focus 19:42 · Cycle 2`), Occupants (`4/8`), `Copy Invite`, `Room Settings` (`Owner`), `Leave`.
4. **Navigation Elements:** Breadcrumb back to Study Room Directory / originating Group, Panel toggles.
5. **Main Content:** Equal small LiveKit peer tiles (cam-off avatars by default in Silent Focus; optional cam-on) + Interactive Tab switching between **Session Task Checklist** *(each student posts 1–3 study goals & checks them off)* and **Shared Excalidraw Scratchpad**.
6. **Secondary Panels:** Right `Chat & Attached Notes` Drawer.
7. **Primary / Secondary Actions:** Toggle Mic/Cam, Check off study goal, Attach Note, Start/Pause Pomodoro (host/vote).
8. **Interactive Behavior:** Pomodoro timer derives remaining seconds from server `phaseStartedAt` UTC timestamp so refreshes never drift; leaving keeps the room alive for remaining peers.
9. **Responsive Behavior:** Mobile shows top Pomodoro bar, swipeable `Goals / Peers / Chat` tabs, and compact bottom mic/cam bar.
10. **Loading / Empty / Error States:** Alone-in-room empty state shows *"You're the first one here — copy the invite link or begin your focus block"*; network reconnect banner preserves goals & chat.
11. **Accessibility:** Optional subtle end-of-Pomodoro chime with visual banner & disable toggle.

### Screen M — Classroom Directory (`/classrooms`)
1. **Purpose:** Discover, filter, register for, and rejoin scheduled host-led Virtual Classrooms, Learning Paths, and Past Recaps.
2. **Layout Structure:** Top Tabs (`Live Now`, `Upcoming`, `My Schedule & Waitlist`, `Learning Paths`, `Past Recaps`) + Search/Subject Filter Bar + 2–3 col Classroom Card Grid.
3. **Header Design:** `"Virtual Classrooms"` + `Join by Invite Code` button + `Host Studio` button (for verified hosts/admins).
4. **Navigation Elements:** Top Bar, Directory Tabs, `LearningPath` click-throughs.
5. **Main Content:** Standardized `<SessionCard variant="classroom" />` (Free Open-Access badge, Title, Subject, Verified Host avatar/name, Local Time & Duration, Seats / Waitlist count, Linked Community/Group chip).
6. **Secondary Panels:** Recommended Collections & Active Classroom Sync banner when user has an imminent session starting `<15 min`.
7. **Primary / Secondary Actions:** `Register / Join Waitlist`, `Enter Pre-Join Lobby`, `View Recap`.
8. **Interactive Behavior:** Join code dialog validates code cleanly (`POST /api/classrooms/join-by-code`) and routes directly to Screen P.
9. **Responsive Behavior:** Horizontal scrollable tab list + 1-col cards `<768px`.
10. **Loading / Empty / Error States:** Skeleton cards; Empty `My Schedule` encourages browsing `Upcoming` tab; Retry banner on API error.
11. **Accessibility:** Full keyboard navigation across tabs & join dialogs, timezone clearly displayed alongside time.

---

## 3 (Continued). COMPLETE UI/UX DESIGN (Screens N–Z)

### Screen N — Schedule Classroom (`/host-dashboard?create=1` or Modal from Community/Group/Event)
1. **Purpose:** Enable Verified Hosts, Admins, and Community Owners to publish structured sessions linked to Communities, Study Groups, or Events.
2. **Layout Structure:** Clean `max-w-3xl` 2-column form layout (`Session Identity & Context` left, `Timing, Capacity & Permissions` right).
3. **Header Design:** `"Schedule Virtual Classroom"` + Conflict Status indicator (`POST /api/classrooms/check-conflict`).
4. **Navigation Elements:** Cancel / Save as Draft / `Publish Classroom`.
5. **Main Content:** Title, Subject, Description, Tags, **Origin Association** *(None | Community Space | Study Group | Linked Event)*, Date + Time + Auto Local Timezone, Duration, Format (`Interactive Classroom` vs `Webinar`), Max Capacity (`2–500`), Visibility (`Public | Unlisted | Invite-Only`), Initial Room Safety Toggles (`Waiting Room Lobby`, `Student Screen Share`, `Chat Mode`, `Enable Hand-Raise`).
6. **Secondary Panels:** Recurring Series Preview *(optional multi-part series index matching existing `parent_series_id` schema)*.
7. **Primary / Secondary Actions:** `Publish Session` / `Save Draft`; Secondary = `Notify Community / Group Members` checkbox.
8. **Interactive Behavior:** Live time-overlap check warns host before publishing double-booked times; Invite-Only automatically displays generated `join_code` upon creation.
9. **Responsive Behavior:** Collapses into 1 scrollable column `<768px` with sticky bottom submit bar.
10. **Loading / Empty / Error States:** Non-verified hosts see clean `"Apply for Host Verification"` card (`/host-dashboard` verify flow) rather than broken form; field errors highlight in place.
11. **Accessibility:** Accessible date/time inputs with keyboard support and explicit timezone note.

### Screen O — Classroom Details (`/class-preview/:id` Details Header / `/classrooms/:id`)
1. **Purpose:** Information & registration landing page prior to entering WebRTC Lobby—safe to share publicly.
2. **Layout Structure:** Centered `max-w-4xl` Hero + 2-col Summary (`Agenda, Host, Prerequisite Classes & Materials` left; `Registration, Seat Counter, .ics Calendar & Share` right).
3. **Header Design:** Breadcrumb (`Classrooms > [Parent Community] > [Class Title]`).
4. **Navigation Elements:** Top Bar, Breadcrumb back to Community/Events.
5. **Main Content:** Session status pill (`Scheduled | Live Now | Completed`), verified host card + rating, description, syllabus/resources preview *(hidden if invite-only before join)*, linked Community/Study Group badge.
6. **Secondary Panels:** Attendance Reminder Opt-In toggle (`PATCH /api/classrooms/:id/reminders`) + `Add to Calendar (.ics)` download.
7. **Primary / Secondary Actions:** `Register Seat` / `Enter Pre-Join Lobby` / `Join Waitlist (Pos #3)` / `View Recap`.
8. **Interactive Behavior:** Strips `join_code` cleanly for unauthenticated or non-participant visitors; real-time seat/waitlist status refreshes on join/leave.
9. **Responsive Behavior:** Registration CTA sticks to bottom viewport bar `<768px`.
10. **Loading / Empty / Error States:** Private invite-only shows clean `"Invite Code Required"` prompt; full classroom offers explicit `"Join Waitlist"`.
11. **Accessibility:** Meaningful link labels, no color-only capacity indicators.

### Screen P — Pre-Join Lobby (`/class-preview/:id` Greenroom Stage)
1. **Purpose:** Google Meet-grade hardware verification, privacy selection, and waiting-room admission before allocating active media streams.
2. **Layout Structure:** Centered `max-w-4xl` split card: Left (`60%`) = 16:9 Local Media Preview Tile; Right (`40%`) = Session Ready Panel.
3. **Header Design:** Brand mark + Exit link (`Back to Classroom Details`) + Network Check pill.
4. **Navigation Elements:** Hardware settings selectors + Join button.
5. **Main Content:** Live `getUserMedia` camera preview (toggled ON only if user has camera + grants permission; sleek Avatar placeholder when Off), real-time Mic Volume Bar + `Play Test Sound`, 3 Device Dropdowns (`Microphone`, `Speaker`, `Camera`), Display Name confirmation.
6. **Secondary Panels:** Connection Diagnostics (`TURN/STUN reachable` check via `vite` ICE check).
7. **Primary / Secondary Actions:** `Join Classroom` (Cobalt Primary), `Join Listen-Only (Audio/Cam Off)`.
8. **Interactive Behavior:** If `room_settings.is_locked` or `waiting_room` active, clicking Join puts user in **Waiting Room Card** listening on Socket `classroom:admitted` / `classroom:denied`. If browser denies camera/mic OS permission, clear banner shows 1-click instructions + `Join Listen-Only` continues smoothly without errors.
9. **Responsive Behavior:** Vertical stack (`Video` top `240px` height, `Controls & Join` below) `<768px`.
10. **Loading / Empty / Error States:** Spinner while fetching `/api/media/token`; expired invite shows `410` notice; missing camera warns non-fatally.
11. **Accessibility:** Focus lands on Primary Join button or Permission Alert; live audio meter has numeric `aria-valuetext`.

### Screen Q — Live Classroom (`/classroom/:id`)
1. **Purpose:** Unified, ultra-reliable dark-calibrated live learning studio hosting video, screen sharing, whiteboard, chat, activities, and moderation.
2. **Layout Structure:** Calibrated Dark `#0B0F17` full-viewport workspace: Top Bar (`48px`) · Adaptive Main Stage (Section 6) · Collapsible Right Sidebar (`320px` hosting Screens R, S, U, W) · Centered Bottom Control Dock (`64px`).
3. **Header Design:** `< Exit`, Title, Live Pulse Duration timer, Connection Quality Bars, Participant counter pill, Recording Consent banner *(ONLY if host attached live external recording link/notice)*.
4. **Navigation Elements:** Stage Mode Switcher (`Grid` | `Speaker` | `Whiteboard [Screen T]`), Right Sidebar Tab Icons (`People [R]`, `Chat [S]`, `Activities [U]`, `Resources [W]`, `Host Controls`).
5. **Main Content:** Renders one of the **8 Adaptive Layouts** (1:1, Small Group, Large Classroom, Screen Share, Presentation/Whiteboard, Active Speaker, Audio-Only, Mobile).
6. **Secondary Panels:** `320px` dockable Right Drawer (`Meetingsidebar` evolved).
7. **Primary / Secondary Actions:** `Mic (M)`, `Cam (V)`, `Device ^`, `Screen Share (S)`, `Raise Hand (H)`, `Reactions`, `Whiteboard`, `Sidebar`, `Leave / End`.
8. **Interactive Behavior:** Keyboard shortcuts (`M`, `V`, `H`, `C` toggle Chat, `Esc` exit Fullscreen); double-tab protection (`already_connected` prompt lets user switch active tab gracefully); zero-drop reconnection overlay on brief network loss.
9. **Responsive Behavior:** Bottom 5-icon bar + Swipeable Stage + `65vh` Radix Bottom Sheet on `<768px` (see Section 6 Mobile Layout).
10. **Loading / Empty / Error States:** Reconnecting translucent scrim preserves unsent chat; WebRTC denial degrades cleanly to Audio-Only + Chat; Host departure warns *"Host disconnected — session remains open for 15m"*.
11. **Accessibility:** All toolbar icons have visible tooltips + `aria-label` + `aria-pressed`; Screen Reader `aria-live` announces hand-raise queue & host chat-mode locks.

### Screen R — Participant Management (`Live Classroom -> People Tab`)
1. **Purpose:** Manage attendee presence, waiting room lobby, speaker queue, audio/camera moderation, and co-host/presenter promotions.
2. **Layout Structure:** Vertical `320px` drawer (`Lobby Queue` collapsible top -> `Raised Hands` section -> `In Room [N]` searchable list -> Quick Safety Footer).
3. **Header Design:** Search Participants input + `Mute All` button (Host/Co-Host).
4. **Navigation Elements:** Drawer tab switch + Back.
5. **Main Content:** Each row displays `ParticipantAvatar`, Name, Role pill (`Host | Co-Host | Presenter`), Connection indicator, Speaking waveform, Mic/Cam state icons, and `"..."` Action Menu (`Admit / Deny`, `Mute Mic`, `Promote Co-Host / Presenter`, `Lower Hand`, `Remove from Class`).
6. **Secondary Panels:** Lobby Queue Card (`3 waiting · [Admit All]`).
7. **Primary / Secondary Actions:** `Admit`, `Mute`, `Promote`, `Remove` (`ConfirmActionDialog`).
8. **Interactive Behavior:** Live Socket events update raised-hand order and speaking priority without re-rendering scroll position; server RPC executes real LiveKit track mute/kick.
9. **Responsive Behavior:** Full-height bottom sheet `<768px` with large `44px` tap targets.
10. **Loading / Empty / Error States:** Initial roster spinner; Empty search *"No participant named 'Sam'"*; Non-host sees clean read-only roster without moderation menus.
11. **Accessibility:** Distinct accessible names (`"Mute Ananya Sharma"` rather than generic `"Mute"`).

### Screen S — Classroom Chat (`Live Classroom -> Chat Tab` & Unified `ChatPanel`)
1. **Purpose:** Real-time Q&A chatter, private host whispers, reactions, and file shares persisted cleanly into MongoDB (`Message`) for Session Recap.
2. **Layout Structure:** Top Chat Permission Banner -> Virtualized Scrollable Message Stream -> Emoji/Reply/Send Footer.
3. **Header Design:** Scope Selector (`Everyone` vs `Private to Host/Co-Hosts`) + Host Mode Lock (`All | Hosts Only | Disabled`).
4. **Navigation Elements:** Jump-to-latest unread pill button when scrolled up.
5. **Main Content:** Grouped messages (`sender`, timestamp, role badge, Markdown links sanitized via DOMPurify, quote-reply bar, emoji reactions, delete own/host moderate).
6. **Secondary Panels:** None (clean single column).
7. **Primary / Secondary Actions:** Send Message, Toggle Host-Only Whisper, React Emoji, Delete Message.
8. **Interactive Behavior:** `Enter` sends, `Shift+Enter` newline; typing indicator debounced; private whispers strictly delivered to sender + hosts only (never broadcast to room!).
9. **Responsive Behavior:** Bottom sheet auto-resizes smoothly above soft mobile keyboard (`dvh` units).
10. **Loading / Empty / Error States:** Initial chat history loads from persisted Mongo `Message` cursor; Empty shows *"No messages yet — say hello or ask in Hosts-Only mode"*; Offline draft stays in input with Retry icon on send fail.
11. **Accessibility:** Scroll region uses `role="log" aria-live="polite"`; clear contrast on Private badge.

### Screen T — Shared Whiteboard (`/classroom/:id` & `/study-rooms/:id` Whiteboard Stage Tab)
1. **Purpose:** Collaborative diagramming, math derivations, and architecture sketching synced live across participants.
2. **Layout Structure:** Full Stage Canvas (`@excalidraw/excalidraw`) + Top Collaborative Strip (`Permission Mode: View-Only [Host Draw] vs Everyone Can Edit`, `Clear Canvas [Host]`, `Save Snapshot to Recap`).
3. **Header Design:** Integrated slim 40px top toolbar above Excalidraw chrome + docked mini Host Video Strip (`top-right`).
4. **Navigation Elements:** Tab toggle back to `Video Grid`.
5. **Main Content:** Full interactive Excalidraw vector canvas (pen, shapes, text, arrows, sticky notes, undo/redo) paired with **Yjs CRDT** (`y-websocket` / Socket relay) or host-locked delta sync.
6. **Secondary Panels:** Host/Active Speaker mini video strip (`180px` width) floats cleanly without blocking canvas controls.
7. **Primary / Secondary Actions:** Draw/Annotate, `Toggle Student Edit Permission` (Host), `Export PNG / Save Snapshot`.
8. **Interactive Behavior:** Throttled binary/JSON delta broadcast (`50ms`), server stores latest snapshot in `WhiteboardBoard` every 15s and on explicit `Save Snapshot` for Recap visibility.
9. **Responsive Behavior:** Mobile opens clean view-only pinch/zoom canvas by default with quick `Draw Mode` toggle so scrolling doesn't misfire strokes.
10. **Loading / Empty / Error States:** Lazy-loaded dynamic chunk spinner (`Loading Whiteboard...` — keeps landing bundle light!); reconnect automatically reconciles Yjs state vector.
11. **Accessibility:** Host lock status clearly bannered; exported PNG/SVG alt-described when archived to Recap.

### Screen U — Polls and Activities (`Live Classroom -> Activities Tab`)
1. **Purpose:** Real-time student engagement via instant Polls, Upvotable Q&A Queue, and Breakout Sub-Rooms without interrupting video.
2. **Layout Structure:** Segmented Sub-Tabs (`Polls`, `Q&A`, `Breakouts`).
3. **Header Design:** Contextual `+ Create Poll` (Host) / `+ Ask Question` (All) / `Launch Breakouts` (Host).
4. **Navigation Elements:** Segmented control (`Tabs`).
5. **Main Content:** *Polls:* Single/multi-option real-time progress bars + Close Poll action. *Q&A:* Upvotable questions sorted by votes (`Answered` badge & Host `Mark Answered`). *Breakouts:* Assign N rooms (auto/manual), set countdown timer (`10m`), `Broadcast Message`, `Close All Rooms`.
6. **Secondary Panels:** Active Poll Banner toast prompting undecided attendees cleanly.
7. **Primary / Secondary Actions:** Vote, Submit Question, Upvote, Create/Close Poll, Join/Close Breakout.
8. **Interactive Behavior:** Instant Socket.IO `classroom:poll_updated`, `classroom:qa_updated`, `classroom:breakout_assigned` pushes (eliminating current 5s polling!). Breakout moves swap user's LiveKit JWT seamlessly to `classroom:{id}:bo:{n}` then cleanly restore main room token on end.
9. **Responsive Behavior:** Opens neatly in `Activities` mobile drawer tab.
10. **Loading / Empty / Error States:** Skeleton list; Empty Q&A (*"No questions yet — ask one for the host!"*); Host-only creation forms hidden from participants cleanly.
11. **Accessibility:** Radio/checkbox poll options keyboard-selectable; results expose `%` & vote count text.

### Screen V — Session Recap (`/classroom/:id/recap`)
1. **Purpose:** Durable post-session hub connecting attendance, resources, whiteboard snapshots, chat archive, and follow-up community discussion.
2. **Layout Structure:** Centered `max-w-5xl` Header Card + 2-col Archive (`Main Highlights, Resources, Snapshots & Chat Log` left `8 cols`; `Attendance, Feedback & Next Steps` right `4 cols`).
3. **Header Design:** Breadcrumb (`[Parent Community / Classrooms] > Recap`), Class Title, Host, Actual Start/End & Duration.
4. **Navigation Elements:** `"Continue Discussion in [Community Space]"` Primary CTA, `"Upcoming Next Class in Series"` card.
5. **Main Content:** Real Attended Time (`48 / 60 mins`), Free Verified Certificate download (when eligible), Shared Notes & Whiteboard Gallery (PNG snapshots), Searchable Persisted Chat & Answered Q&A Tabs, Host Recording Link *(shown ONLY when host attached a real valid URL)*, Optional Gemini Takeaways *(shown ONLY when generated/saved from real session data)*.
6. **Secondary Panels:** 5-Star Rating & Feedback form + `"Ask Follow-Up Question"` inline box posting directly to linked Community Space.
7. **Primary / Secondary Actions:** `Download Certificate`, `Open Follow-Up Discussion`, `Submit Feedback`.
8. **Interactive Behavior:** Transcript translation tab enabled ONLY when real `transcript_text` + `GEMINI_API_KEY` exist (otherwise cleanly hidden/disabled with accurate note).
9. **Responsive Behavior:** 1-col accordion stack `<768px`.
10. **Loading / Empty / Error States:** Page skeleton; if host ended a 1-minute test session with zero chat/resources, renders clean honest empty cards rather than fabricated AI filler.
11. **Accessibility:** Headings hierarchy `h1`–`h3`, star rating radio group accessible via arrow keys.

### Screen W — Shared Resources (Unified Panel in Spaces, Classrooms, Study Rooms & `/notes`)
1. **Purpose:** Discover, attach, preview, and access study notes, PDFs, slides, and verified external links without binary duplication or permission leaks.
2. **Layout Structure:** Filterable Card/Row List (`NotesHub Picks`, `Uploaded Files`, `Verified Links`) + `+ Add Resource` modal trigger.
3. **Header Design:** Filter chips (`All | Notes | Files | Links`) + Search + `+ Attach Resource`.
4. **Navigation Elements:** Context-aware links opening `/notes/:id` preview or authorized `/api/uploads/private/:id`.
5. **Main Content:** Resource card showing Title, File Type icon, Uploader name + time, Origin tag (*"Attached from NotesHub"*), Download/Open action, and Delete (`Owner | Host | Mod`).
6. **Secondary Panels:** `Attach from NotesHub` searchable modal listing user's bookmarked/public NotesHub items cleanly.
7. **Primary / Secondary Actions:** `Attach Existing Note`, `Upload File (<=10MB PDF/Image)`, `Add Safe URL`.
8. **Interactive Behavior:** Validates URLs against SSRF/XSS blocklists (`urlSafety.js`), validates magic bytes server-side, broadcasts `resource:added` via Socket.IO.
9. **Responsive Behavior:** Full-width compact list rows on mobile.
10. **Loading / Empty / Error States:** Row skeleton; Empty (*"No resources shared here yet — attach a Note or PDF"*); `403` access check enforces parent Community/Classroom membership cleanly.
11. **Accessibility:** Clear file size & external link `rel="noopener noreferrer"` indicators.

### Screen X — Calendar (`/calendar` or Tab inside Learning Home / Events & Classrooms)
1. **Purpose:** Unified personal & cohort timeline unifying Registered Classrooms, Study Group Sessions, Team Deadlines, and Registered Events in one time-zone-accurate view.
2. **Layout Structure:** Header (`Month | Week | Agenda` Toggle + Today button + Google Calendar Sync status `/api/calendar/status`) + Interactive Grid/Agenda + Day Inspector Drawer.
3. **Header Design:** Current Month/Year, Filter Toggles (`Classrooms`, `Study Groups`, `Events`), `Export .ics`, `Sync Google Calendar`.
4. **Navigation Elements:** Global Navigation `MY ACTIVITY -> Calendar` or Learning Home widget link.
5. **Main Content:** Color-coded subtle Cobalt/Teal/Amber event pills (Click opens compact preview popover with countdown + direct `Pre-Join Lobby` / `Open Group` / `Event Page` button).
6. **Secondary Panels:** Right `Selected Day Agenda` panel showing chronological timeline + clash highlights.
7. **Primary / Secondary Actions:** `Join / Enter Lobby`, `Download .ics`, `Toggle Reminder`.
8. **Interactive Behavior:** Uses user browser local timezone automatically (`formatToTimezone` utility already in repo); `.ics` generation runs client-side cleanly for instant offline calendar import.
9. **Responsive Behavior:** Mobile defaults strictly to vertical `Agenda` list + collapsible compact 7-day week strip (avoiding unusable tiny monthly cells!).
10. **Loading / Empty / Error States:** Grid skeleton; Empty week suggests `"Browse Upcoming Classrooms or Events"`; OAuth unavailable shows clean `503` banner for Google sync while keeping local `.ics` fully functional.
11. **Accessibility:** Arrow-key date cell traversal, `aria-label` full date announcements.

### Screen Y — Notifications (`/notifications` Full View + Top-Bar Bell Popover)
1. **Purpose:** Actionable inbox routing students directly to mentions, replies, classroom starts, group requests, and missed call alerts without spam or duplicates.
2. **Layout Structure:** Centered `max-w-3xl` Inbox Header + Category Tabs (`All`, `Live & Calls`, `Mentions & Replies`, `Groups & Requests`) + Notification List.
3. **Header Design:** `"Notifications"` + `Mark All Read` + Link to Notification Preferences (Screen Z).
4. **Navigation Elements:** Clicking any notification marks it read cleanly (`PUT /api/notifications/:id/read`) and routes directly to deep-link (`action_url`).
5. **Main Content:** Notification rows with Type Icon, Actor Avatar, concise message, relative time (`2m ago`), unread Cobalt dot, and inline quick actions where safe (`Join Lobby`, `View Request`).
6. **Secondary Panels:** Inline `Quick Filter: Unread Only` toggle.
7. **Primary / Secondary Actions:** Navigate to target, `Mark Read`, `Mark All Read`.
8. **Interactive Behavior:** Driven by single `SocketProvider` (`notification:new` event) deduplicating identical notifications (`relatedContentId + type`) and removing existing 15s polling duplication in `NotificationCenter.tsx`.
9. **Responsive Behavior:** Edge-to-edge mobile list with swipe-left mark-read gesture support.
10. **Loading / Empty / Error States:** 6 row skeletons; Empty (*"All caught up — no unread notifications"*); fallback REST refresh on Socket reconnect.
11. **Accessibility:** Unread badge count announced cleanly via `aria-label="Notifications (3 unread)"`.

### Screen Z — Collaboration Settings (`/settings`, `/settings/notifications`, Audio/Video, Privacy, Community & Host, Accessibility)
1. **Purpose:** Unified preference center extending `SettingsLayout.tsx` cleanly across media hardware, notifications, privacy, room/community permissions, and accessibility.
2. **Layout Structure:** Reuses `SettingsLayout.tsx` 2-col (`Sidebar Nav 220px` + `max-w-2xl` Settings Cards).
3. **Header Design:** `"Settings"` + Breadcrumb (`Settings > [Active Category]`).
4. **Navigation Elements:** 6 Sidebar Tabs (`Profile`, `Audio & Video`, `Notifications`, `Privacy & Safety`, `Room & Host Defaults`, `Accessibility` + `Account`).
5. **Main Content:**
   - *Audio & Video:* Preferred Mic/Cam/Speaker device presets, Join Muted default, Low-Bandwidth Audio-Only default, Live Camera Preview test.
   - *Notifications:* Per-module `In-App / Email / Push` switches (`NotificationPreference`) + Quiet Hours (`start/end`).
   - *Privacy & Safety:* Presence visibility (`Show when Online/Focusing`), Who can send 1:1 DM/Call invites (`Everyone | Shared Communities/Groups/Teams Only`), Blocked Users list.
   - *Room & Host Defaults:* Default Waiting Room lobby, default Chat Mode (`everyone | hosts_only`), Auto-allow student screen share default.
   - *Accessibility:* Reduce Motion override, Always show captions preview when supported, High-contrast focus rings.
6. **Secondary Panels:** Unsaved Changes Toast Bar if batch form edited.
7. **Primary / Secondary Actions:** Immediate Toggle Auto-Save (`Notifications/Media`) or `Save Profile/Privacy`.
8. **Interactive Behavior:** Migrates `SettingsLayout.tsx` active state styling away from legacy `--gold` classes onto Cobalt `--primary` semantic tokens cleanly.
9. **Responsive Behavior:** Sidebar collapses into horizontal scrollable pill bar `<1024px`.
10. **Loading / Empty / Error States:** Card skeletons; Empty Blocked Users list; Invalid device permission shows clear browser prompt note.
11. **Accessibility:** Semantic `<Switch>` with visible focus outlines, proper `aria-describedby` descriptions.

---

## 4. VISUAL DESIGN SYSTEM (Audit + Tokens + 18 Component Specs)

### 4.1 Audit of Existing StudentHub Design System (`src/tokens.css`, `tailwind.config.ts`, `SettingsLayout.tsx`)
- **Strengths to Reuse:** `src/tokens.css` already defines an excellent **"Focus Slate & Cobalt"** semantic system (`--bg-canvas: #F8FAFC` / `#0B0F17`, `--brand-primary: #2563EB` / `#3B82F6`, `--font-sans: 'Inter'`, `--font-mono: 'JetBrains Mono'`, 4px spacing `--space-1..16`, crisp `--shadow-xs..lg`, `--z-sticky: 30`..`--z-skip: 80`, `--ease: cubic-bezier(0.16, 1, 0.3, 1)`). `tailwind.config.ts` binds these cleanly via HSL/CSS variables.
- **Inconsistencies Found in Audit (Must Clean During Phase 9):**
  1. **Legacy Gold/Paper Aliases:** `SettingsLayout.tsx` still references `bg-[var(--paper)]` and `text-[var(--gold-deep)]` (`bg-[var(--gold)]/10`), which resolves `--gold` to `#FDE68A` warning-amber rather than Cobalt primary! Migrate these to `bg-background` and `bg-primary/10 text-primary`.
  2. **Competing Visual Card Styles:** `DashboardOverview.tsx` uses crisp 1px slate cards, whereas older pages (`VirtualClassroom.tsx`, `TeamHunt.tsx`) mix inconsistent shadow heights (`shadow-xl`, `rounded-3xl`, gradient headers). Standardize all learning surfaces strictly onto `--radius-lg (12px)` cards with `1px solid hsl(var(--border))`.
  3. **Missing Live Video & Status Tokens:** No dedicated tokens exist yet for calibrated live video surfaces (`--stage-bg`), active-speaker pulse (`--ring-speaking`), or presence dot colors (`online`, `focusing`, `in_call`, `dnd`).

### 4.2 Exact Production Design Tokens (Additions to `src/tokens.css`)
- **Brand & Interactive:** `--brand-primary: #2563EB` (Dark `#3B82F6`), `--brand-primary-hover: #1D4ED8` (`#60A5FA`), `--brand-primary-subtle: #EFF6FF` (`rgba(59,130,246,0.14)`).
- **Canvas & Surfaces:** Light Canvas `#F8FAFC`, Surface `#FFFFFF`, Muted `#F1F5F9`; Dark Canvas `#0B0F17`, Surface `#111827`, Elevated `#182235`, Active Stage `#060911`.
- **Presence & Live States (New Tokens):**
  - `--presence-online: #10B981` (Emerald)
  - `--presence-focusing: #F59E0B` (Amber Pomodoro)
  - `--presence-incall: #2563EB` (Cobalt)
  - `--presence-dnd: #EF4444` (Rose/Danger)
  - `--ring-speaking: 0 0 0 2px #3B82F6, 0 0 12px rgba(59,130,246,0.35)`
- **Typography Scale (`Inter` + `JetBrains Mono`):** Display (`30px/700`, `-0.025em`), H1 (`24px/600`, `-0.02em`), H2 (`18px/600`), H3 (`15px/600`), Body (`14px/400`, `1.5`), Caption/Meta (`12px/500`), Mono Timers/Codes (`13px/500`, `tabular-nums`).
- **Spacing, Radii, Elevation & Breakpoints:** Strict `4px` multiples (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64px`); `12-column` responsive grid (`gap-4` mobile, `gap-5` desktop); Radii `sm: 6px`, `md: 8px`, `lg: 12px`, `xl: 16px`, `full: 9999px`; Elevation `--shadow-xs..lg` (light mode hairline + soft tint; dark mode `1px solid #1E293B` border clarity); Motion `150ms–220ms cubic-bezier(0.16, 1, 0.3, 1)` honoring `prefers-reduced-motion: reduce`; Breakpoints `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, `2xl: 1520px`.

### 4.3 Reusable Component Specifications (`18 Primitives`)

| Component | Exact Visual & Behavioral Specification |
|---|---|
| **Buttons** | Primary (`h-9`/`h-10`, `rounded-md`, Cobalt `#2563EB`), Secondary (`bg-secondary`), Ghost, Destructive (`#B91C1C`), IconButton (`40x40px`, `44x44px` inside live docks). Hover darkens by 8%; Focus shows `2px` Cobalt offset ring; Async clicks render inline `Loader2` and prevent double triggers. |
| **Inputs & Dropdowns** | Height `40px` (`h-10`), `rounded-md` (`8px`), `1px solid hsl(var(--input))` (`>=3:1` contrast), clear placeholder `#64748B`, accessible `<Label>` + inline `text-xs text-destructive` error slots. Radix `Select` / `DropdownMenu` with keyboard typeahead and `bg-popover` elevation (`--shadow-md`). |
| **Tabs & Nav Items** | Underline or subtle segmented pill (`bg-muted p-1 rounded-lg`) synced with URL state when navigating sub-pages; Workspace nav items `h-9 px-3 rounded-md`, active shows Cobalt subtle tint + crisp left accent (`border-l-2 border-primary`). |
| **Cards** | Standardized `rounded-xl` (`12px`), `bg-card`, `1px solid hsl(var(--border))`, `--shadow-xs` resting -> `--shadow-sm` hover, consistent 16px/20px padding (`p-4`/`p-5`), max 3 clean visual hierarchy zones (Status -> Body -> Footer CTA). |
| **Avatars, Badges & Tooltips** | Circular `Avatar` (`28px`, `36px`, `48px`, `80px`) with 2-letter uppercase initials fallback + bottom-right 10px presence dot ringed by `2px border-card`; Badges compact `text-[11px] px-2 py-0.5 rounded-full font-medium`; Radix `Tooltip` (`150ms` delay, never used on touch-only critical text). |
| **Modals, Drawers & Toasts** | Confirmations & creation wizards use Radix `Dialog` (`rounded-2xl`, `max-w-lg`, `--overlay-scrim`); Secondary in-session panels use Radix `Sheet` (`320px`/`400px` right desktop, `65vh`–`85vh` bottom mobile); Transient feedback via `Sonner` top-right toasts (`<=4s`), urgent call rings via elevated sticky alert card (`z-[60]`). |
| **Skeleton Loaders & Empty States** | Structural `<Skeleton />` matching exact target card/row geometry; Standardized `<EmptyState icon title description action />` (`src/components/ui/EmptyState.tsx`) cleanly offering a next step on zero items. |
| **Video Tiles & Participant Controls** | `VideoTile`: `16:9` (or `4:3` dense mobile) dark `#111827` surface, `rounded-xl overflow-hidden`, 2px Cobalt glow when speaking, bottom-left translucent name+mic pill (`bg-black/60 text-white text-xs px-2 py-0.5 rounded`), top-right amber Hand Raised pill, crisp Avatar centered on Cam Off. `MeetingToolbar`: floating `#111827/95` pill (`border border-slate-800 rounded-2xl p-1.5 shadow-lg`), `44px` circular toggles with active-danger (`bg-destructive`) for Muted/Off. |
| **Chat Messages & Resource Attachments** | `ChatMessage`: compact avatar (`32px`), sender name + Host/Mod badge + timestamp, selectable Markdown-safe plain/rich text (`DOMPurify`), hover reaction/reply pill, inline quote-reply border. `ResourceAttachment`: compact bordered row (`48px` height), file-type icon tile, clean filename + MB size + `"NotesHub"` origin tag + single download/open button. |

---

## 5. COMPLETE USER JOURNEYS (`FLOW 1`–`FLOW 6` With Mermaid Flows)

### FLOW 1 — New Student Discovery & Onboarding
```mermaid
flowchart LR
  A["Sign In (/auth)"] --> B["Onboarding (/onboarding)"]
  B --> C["Learning Home (/dashboard)"]
  C --> D["Discover Communities (/community)"]
  D --> E["Preview (/spaces/:slug/preview)"]
  E -->|Public| F["POST /communities/:id/join"]
  E -->|Restricted| G["Request / Invite Code"]
  F --> H["Community Workspace (/spaces/:slug)"]
  H --> I["Explore Spaces (#feed / #chat / #lounges)"]
  I --> J["Follow Threads & Upcoming Classrooms"]
```
- **Details:** `POST /api/users/onboarding` -> `GET /api/communities` -> `POST /api/communities/:id/join` inserts unique `CommunityMember`, increments `memberCount`, subscribes Socket `community:{id}` room, sets default Space notifications. Failures (invalid invite `403`, expired `410`, offline retry) stay non-destructive cleanly.

### FLOW 2 — Community Owner Setup & Moderation
```mermaid
flowchart LR
  A["+ Create Community"] --> B["3-Step Wizard (Basics/Spaces/Privacy)"]
  B --> C["POST /api/communities"]
  C --> D["Create Community + Owner Member + Starter Spaces + Conversations"]
  D --> E["Community Settings (/spaces/:slug/settings)"]
  E --> F["Assign Moderators & Mint InviteToken"]
  E --> G["Approve Requests & Moderate Feed"]
```
- **Details:** Atomic creation validates unique slug (`409` on clash), verifies email + rate limit (`3/day`), creates owner record (`role: 'owner'`), notifies invited users via `notificationService` (`community_invite`), emits `community:member_updated` on approvals/role promotions.

### FLOW 3 — Student Instant Study Session
```mermaid
flowchart LR
  A["Study Group (/study-groups/:id)"] --> B["View Activity & Sessions"]
  B --> C["+ Start Instant Study Room"]
  C --> D["POST /api/study-rooms"]
  D --> E["Create StudyRoom + MediaRoom + Conversation + Whiteboard"]
  E --> F["Broadcast & Invite Group Members (Socket + Notify)"]
  F --> G["Join Room (/study-rooms/:id) -> /api/media/token"]
  G --> H["Pomodoro Focus + Chat + Resources + Scratchpad"]
  H --> I["Leave / Last Peer Leaves -> 15m Park -> Reaper Ends Room"]
```
- **Details:** Only active Study Group members (`StudyGroup.memberships`) can spawn or enter group-scoped rooms (`403` otherwise); creator leaving keeps room open; `roomReaperJob` marks room `ended` after 15m empty and disconnects leftover LiveKit state cleanly.

### FLOW 4 — Scheduled Classroom (End-to-End Student Journey)
```mermaid
flowchart LR
  A["Community / Study Group"] --> B["Schedule Classroom -> POST /api/classrooms"]
  B --> C["classroomCron + notificationService -> Notify Members"]
  C --> D["Pre-Join Lobby (/class-preview/:id)"]
  D --> E["Device Check + POST /api/classrooms/:id/join"]
  E -->|Waiting Room On| F["Wait Lobby (socket: classroom:admitted)"]
  E -->|Direct| G["POST /api/media/token -> LiveKit JWT"]
  F --> G
  G --> H["Live Classroom (/classroom/:id)"]
  H --> I["End Session -> Socket session_ended"]
  I --> J["Session Recap (/classroom/:id/recap) -> Space Follow-Up"]
```
- **Details:** Enforce atomic capacity check on `/join` (`registered` vs `waitlisted`), server-verified invite codes (`join_code`), hardware fallback to *Listen-Only*, persisted `Message` chat + LiveKit webhook attendance seconds into `/recap`, and 1-click follow-up posting back into parent Community Space.

### FLOW 5 — Classroom Host Live Control Journey
```mermaid
flowchart LR
  A["Host Creates Classroom (is_verified_host)"] --> B["Configure Permissions (Lobby/Chat/ScreenShare)"]
  B --> C["Host Pre-Join Lobby"]
  C --> D["Enter Studio & Go Live (status='live')"]
  D --> E["Admit Lobby Attendees (POST /moderate)"]
  E --> F["Share Screen / Whiteboard + Launch Polls & Q&A"]
  F --> G["Mute / Promote Co-Host / Remove Disruptor (LiveKit RPC)"]
  G --> H["End Session for All -> Persist Attendance & Open Recap"]
```
- **Details:** Every moderation RPC validates `host_id` or `co_hosts` in DB (`403` non-hosts), pushes real-time Socket updates + LiveKit server track mute/remove, logs action into Audit Log, and cleanly triggers `session_ended` redirect across all connected tabs.

### FLOW 6 — Team Project Collaboration Session
```mermaid
flowchart LR
  A["Team Workspace (/team-hunt/:id)"] --> B["Select Project / Task Context"]
  B --> C["Start Team Huddle -> POST /api/teams/:id/huddles"]
  C --> D["Create MediaRoom + TeamCallSession -> Emit call:invite"]
  D --> E["Teammates Receive Global Ring Modal -> Accept -> LiveKit"]
  E --> F["Share Notes/Files + Co-Sketch Whiteboard + Team Chat"]
  F --> G["Save Snapshot & Call Log Message -> Return to Team Workspace"]
```
- **Details:** Strict `TeamMember`/`TeamApplication` (`accepted`) check across REST, Socket (`team_{id}`), and LiveKit token generation; saved whiteboard snapshots & attached NotesHub files remain pinned right inside Team Workspace tabs cleanly.

---

## 6. LIVE CLASSROOM PRODUCT SPECIFICATION

### 6.1 Intelligent Adaptive Layouts (All 8 Modes)
1. **One-to-One (`2 participants`):** Full remote 16:9 speaker + draggable 192×108 self-view PiP corner.
2. **Small Group (`3–8 participants`):** Balanced auto-grid (`2×2`, `3×2`, `4×2`) with equal tile size & crisp speaker borders.
3. **Large Classroom (`>8` or `webinar`):** Host + Co-Hosts + top 4 recent speakers spotlighted cleanly (`Dynacast` pauses hidden off-screen video tracks automatically!) + scrollable compact "+N others" participant chip.
4. **Screen Sharing:** **75% Stage** locked to shared screen (with fit/zoom toggle) + **25% Side/Top Filmstrip** for Presenter + active speaker.
5. **Presentation / Whiteboard:** Embedded **Excalidraw Canvas** occupies main stage + **180px docked Host/Speaker strip** top-right.
6. **Active Speaker Focus:** Single high-definition main speaker switched with `2s` debounce hysteresis + 4-tile horizontal filmstrip below.
7. **Audio-Only Mode:** Disables incoming video subscriptions cleanly via LiveKit client (`subscribeVideo: false`), rendering Cobalt avatar cards with live waveform rings (reduces data >85%).
8. **Mobile Layout (`<768px`):** Main Speaker/Screen (`60%` viewport height) + Secondary tile (`25%`) + **5-button bottom dock** (`Mic`, `Cam`, `Hand`, `Drawer Sheet`, `Leave`), opening People/Chat/Activities inside a `65vh` swipeable Radix Sheet.

### 6.2 Essential Core Features vs. Advanced Optional Features

| Tier | Feature | Exact Runtime Behavior |
|---|---|---|
| **Essential (`P0`)** | **Camera & Mic Controls + Device Switcher** | Mutes/unmutes LiveKit local tracks cleanly; updates tile badge + `aria-pressed`; switches active browser `MediaDeviceInfo` on the fly without rejoining room. |
| **Essential (`P0`)** | **Screen Sharing** | Uses `getDisplayMedia` (respecting `host_controls.allow_student_screenshare`); auto-hides unsupported iOS Safari mobile share button cleanly; shows prominent `"Stop Sharing"` bar. |
| **Essential (`P0`)** | **Participant List & Lobby** | Live speaking order, hand-raise queue, host mute/remove/promote actions, plus Waiting Room Queue when `waiting_room` enabled. |
| **Essential (`P0`)** | **Persisted Chat, Reactions & Hand Raising** | Persisted Mongo `Message` chat (`everyone | hosts_only | disabled` + host whispers); ephemeral floating emoji bursts (`throttle 1/sec`); ordered hand-raise queue (`#1, #2...`). |
| **Essential (`P0`)** | **Host & Co-Host Controls** | Co-hosts can admit, mute, delete chat, run polls/Q&A, promote presenters; ONLY Primary Host can end session globally or remove Co-Hosts. |
| **Essential (`P0`)** | **Session Info, Connection Quality & Reconnection** | Copy invite link popover, live 3-bar WebRTC RTT/packet-loss indicator, ICE restart + auto-rejoin scrim retaining draft messages on brief drops. |
| **Essential (`P0`)** | **Leave vs. End Session** | Clear split confirmation: Attendees leave cleanly without interrupting; Host chooses *"Leave Temporarily (15m grace)"* vs *"End Session for Everyone"*. |
| **Essential (`P1`)** | **Polls & Upvotable Q&A** | Instant Socket-pushed live polls & Q&A queue (`ClassroomPoll` + `qa_questions`) synced to Recap. |
| **Essential (`P1`)** | **Server Attendance** | Derived from real LiveKit webhook join/leave timestamps (`attendance_seconds`), eliminating mocked fallbacks. |
| **Advanced (`P1`)** | **Shared Whiteboard** | Embedded `@excalidraw/excalidraw` synced via Socket/Yjs with Host Draw-Lock & Recap snapshot archival. |
| **Advanced (`P1`)** | **Collaborative Notes / Summaries** | Host/student shared NotesHub links + **Gemini text summary (`ai-summary`)** ONLY when `GEMINI_API_KEY` is configured and real chat/Q&A exists. |
| **Advanced (`P2`)** | **Breakout Sub-Rooms** | Host creates N LiveKit sub-rooms + countdown timer + broadcast announcements; students seamlessly swap tokens then return cleanly. |
| **Deferred (`v2.1`)** | **Server Captions & Auto Video Recording** | Deferred from default MVP due to high LiveKit Egress CPU/S3 cost & ASR worker requirements (manual host `recording_url` & browser-only experimental captions optional). |

---

## 7. SYSTEM AND TECHNICAL ARCHITECTURE

### 7.1 Inspected Baseline vs. Target Production Architecture

| Subsystem | Current Verified Repo Implementation | StudentHub 2.0 Target Architecture |
|---|---|---|
| **Frontend SPA** | React 18, TypeScript, Vite PWA, Radix UI, Tailwind CSS (`tokens.css`), Framer Motion, React Query, React Router (`168` routes). | Same SPA + unified `SocketProvider` singleton + lazy-loaded `@livekit/components-react` & `@excalidraw/excalidraw` code-split chunks (zero landing page bundle bloat). |
| **Backend & API** | Express 5 Monolith (`backend/server.js`, `169` route files), Morgan + Winston logger, DOMPurify `sanitizeMiddleware`, Helmet-style headers, rate limiters. | Preserve Express 5 modular architecture + extract `MediaProvider` (`mediaProvider.js`), `ConversationService`, `CommunitySpaceService`, and `Permissions` guard helpers. Fix `Permissions-Policy: camera=(self), microphone=(self)`. |
| **Database** | MongoDB + Mongoose `9.7.3` (`270` models). Legacy `DirectMessage` embeds unbounded array; `ClassroomMessage`/`GroupMessage` lack indexes. | Keep existing collections intact; add normalized `Conversation`, `Message`, `Community`, `CommunityMember`, `Space`, `StudyRoom`, `MediaRoom`, `InviteToken`, `WhiteboardBoard` with unique/cursor indexes + backfill script. |
| **Auth & Authorization** | JWT access/refresh (`HttpOnly` cookies + `Authorization: Bearer`), Passport OAuth (Google/GitHub/LinkedIn), `role` + `is_verified_host` guards, `socketSecurity.js` JWT verify. | 100% reused for REST, Socket.IO, and server-side minting of scoped **LiveKit JWT room tokens** (`/api/media/token`). |
| **Real-Time & Presence** | Socket.IO `4.x` with volatile RAM `Map`s (`roomChatHistory`, `activeClassroomConnections` in `server.js`) and zero adapter for >1 node. | Socket.IO backed by **@socket.io/redis-adapter (Valkey BSD-3-Clause)** or **@socket.io/mongo-adapter**, moving all chat history to Mongo `Message` and presence to Valkey TTL / `MediaRoom`. |
| **Video Infrastructure** | 3 incompatible silos: public `meet.jit.si` iframe, paid Daily.co `videoService.js`, and pasted URL `TeamCallSession`. | Unified **`LiveKit` SFU (`Apache-2.0`) + embedded TURN/TLS (`5349`)** behind `MediaProvider` (with `JitsiMediaProvider` toggle flag). |
| **File Storage** | Local disk `multer` (`PRIVATE_UPLOAD_DIR` + `UploadedDocument` magic-byte checks + `/api/uploads/private/:id`). | Reuse `UploadedDocument` + extend ACL via `sharedScope` for local/VPS dev; add optional S3-compatible (**MinIO / Cloudflare R2**) storage adapter for multi-node production. |
| **Notifications & Cron** | `notificationService.js` + `web-push`; `classroomCron.js` (`setInterval`) & `studyGroupCron.js` (`node-cron`) bypass service via `insertMany`. | Route all cron dispatches through `notificationService.js` (honoring `NotificationPreference` & Socket pushes) + add `roomReaperJob.js` for abandoned `StudyRoom`/`MediaRoom` cleanup. |
| **Monitoring & Deploy** | `/api/health`, `/api/ready`, Winston logs, Render backend + Vercel static frontend (`vercel.json`). | Add Render HTTP API + Vercel SPA + dedicated **Docker Compose VPS (`LiveKit + Valkey + Caddy + Coturn`)** for WebRTC UDP/TLS media routing (serverless PaaS cannot run UDP SFUs). |

### 7.2 Full Technology Evaluation Matrix

| Technology | What It Does & Role | Integration Complexity | Hosting & Cost | Key Limitations | Recommendation |
|---|---|---|---|---|---|
| **LiveKit (`Apache-2.0`)** | Go/Pion WebRTC SFU + built-in TURN/TLS + Simulcast/Dynacast + official React SDK & Node JWT server SDK. | **Low–Medium** (`@livekit/components-react` + 1 Express token route). | Single Go binary (`livekit-server --dev` `$0` locally); MVP 4vCPU VPS `~$15–45/mo` bundled transfer (add **Valkey** for multi-node). | Requires UDP ports (`50000–60000` / `7881`) on a Docker VPS (cannot run inside Vercel Serverless). | **RECOMMENDED PRIMARY SFU** *(behind `MediaProvider`)* |
| **Jitsi Meet (`Apache-2.0` / Prosody `MIT`)** | Full open-source XMPP + Java Videobridge meeting app (`meet.jit.si` or self-hosted). | **Low** if iframe (`@jitsi/react-sdk`), **High** to self-host 4 coupled containers + custom React UI. | Self-hosting requires higher RAM (`JVB+Jicofo+Prosody+Nginx`). `meet.jit.si` enforces `membersOnly` lobby blocks. | Iframe isolates UX, forces Jitsi UI chrome, emits cross-origin noise. | **KEEP ONLY AS FALLBACK ADAPTER** (`JitsiMediaProvider`) |
| **mediasoup v3 (`ISC`)** | Low-level C++ WebRTC SFU library embedded directly inside Node.js workers. | **Very High** — must hand-build signaling, simulcast switching, active-speaker detection, & React hooks. | Low CPU per stream on VPS + external `coturn`. | Months of boilerplate media plumbing to equal LiveKit reliability. | **NOT RECOMMENDED NOW** |
| **Janus (`GPLv3`)** | Modular C WebRTC SFU (`VideoRoom` plugin). | **High** — C compilation, `janus.js` legacy JSEP flow, custom React bindings. | Lightweight C VPS footprint + external `coturn`. | **GPLv3 copyleft** licensing considerations & dated JS SDK. | **REJECTED** |
| **Native WebRTC (`P2P`)** | Direct browser-to-browser `RTCPeerConnection`. | **Medium** for 1:1, collapses for groups (`N*(N-1)`). | Relies heavily on `coturn` TURN server (`~$15–30/mo` VPS) under strict campus NATs. | Unusable past 3–4 video participants (`CPU + uplink` exhaustion). | **REJECTED FOR GROUP ROOMS** |
| **Socket.IO 4 (`MIT`)** | Bidirectional WebSocket/polling room signaling, presence, chat, notifications, polls. | **Low (Already installed & secured)**. | Runs on existing Express server (`@socket.io/redis-adapter` / Valkey or Mongo adapter to scale). | NOT a media/video transport layer; avoid RAM-only room Maps. | **RECOMMENDED SIGNALING & CHAT BUS** |
| **Excalidraw (`MIT`)** | Feature-rich React collaborative vector whiteboard component. | **Low** (`@excalidraw/excalidraw` embeds natively inside React Stage). | Pure client JS + delta relay + small Mongo/S3 snapshots (`$0` licensing). | Needs Yjs or delta reconciliation to prevent concurrent shape overwrites. | **RECOMMENDED WHITEBOARD ENGINE** |
| **Yjs (`MIT`)** | CRDT binary state engine reconciling concurrent whiteboard & collaborative notes edits seamlessly even offline. | **Medium** (pair `Y.Map` of Excalidraw elements over Socket.IO / `y-websocket` room relay). | Minimal server RAM / binary updates (`Uint8Array`). | Overkill for simple linear chat/polls (reserve strictly for Excalidraw/collaborative notes!). | **RECOMMENDED FOR WHITEBOARD & SHARED NOTES** |

---

## 8. BACKEND AND DATA MODEL DESIGN

### 8.1 Core Schemas, Indexes & Integrity Rules

| Model | Key Required Fields | Critical Indexes & Guards | Retention / Lifecycle |
|---|---|---|---|
| **`Community`** | `slug`, `name`, `description`, `category`, `visibility` (`public\|approval_required\|invite_only`), `ownerId`, `memberCount` | `{ slug: 1 }` unique; `{ category: 1, visibility: 1, memberCount: -1 }` | Soft-archive `archivedAt` |
| **`CommunityMember`** | `communityId`, `userId`, `role` (`owner\|admin\|moderator\|member`), `status` (`active\|pending\|banned`), `mutedUntil` | **`{ communityId: 1, userId: 1 }` unique** (zero duplicates!) | Retained with community |
| **`Space`** | `communityId`, `slug`, `name`, `type` (`feed\|chat\|study_lounge\|resources\|events`), `linkedEntity` (`{ model, id }`), `conversationId`, `readOnlyPosting` | `{ communityId: 1, slug: 1 }` unique | Cascades on Community archive |
| **`Conversation`** | `type` (`dm\|group\|space\|study_room\|team\|classroom\|housing\|mentor`), `dmKey` (`sorted uid1:uid2`), `contextRef`, `participants` (`[{ userId, role, lastReadAt, mutedUntil }]`), `lastMessageAt` | `{ dmKey: 1 }` unique sparse; `{ 'participants.userId': 1, lastMessageAt: -1 }`; `{ 'contextRef.model': 1, 'contextRef.id': 1 }` | Active permanently (DM archival optional) |
| **`Message`** | `conversationId`, `senderId`, `content`, `type` (`text\|file\|system\|call_log\|invite_card`), `isPrivateToHosts` (`Boolean`), `recipientIds`, `attachments`, `reactions`, `deletedAt` | **`{ conversationId: 1, _id: -1 }`** (keyset pagination, replaces 16MB array!) | Soft-delete `deletedAt`; TTL opt |
| **`VirtualClassroom`** *(Extend)* | Existing fields + `communityId?`, `spaceId?`, `studyGroupId?`, `eventId?`, `mediaRoomId?`, `whiteboardId?`, `actual_started_at`, `actual_ended_at`, `host_left_at` | `{ status: 1, scheduled_at: 1 }`; `{ communityId: 1, status: 1 }` | Archived in Recap indefinitely |
| **`ClassroomParticipant`** *(Tighten)* | Existing fields + `attendance_seconds`, `last_heartbeat_at`, `admitted_from_lobby` | **`{ classroom_id: 1, user_id: 1 }` unique**; atomic `$lt` check on `max_participants` | Retained for certificates |
| **`StudyRoom`** | `title`, `subject`, `creatorId`, `communityId?`, `studyGroupId?`, `mode`, `visibility`, `maxParticipants`, `activeCount`, `mediaRoomName`, `conversationId`, `whiteboardId`, `pomodoroState`, `status`, `lastActiveAt` | `{ status: 1, visibility: 1, activeCount: -1 }`; `{ lastActiveAt: 1 }` | `roomReaperJob` marks `ended` `15m` after empty |
| **`MediaRoom`** | `roomName`, `sourceType`, `sourceId`, `provider`, `hostId`, `status` (`ringing\|active\|ended`), `activeParticipants`, `startedAt`, `endedAt` | `{ roomName: 1 }` unique; `{ sourceType: 1, sourceId: 1, status: 1 }` | Closed on LiveKit `room_finished` webhook |
| **`InviteToken`** | `targetType`, `targetId`, `codeHash` / `code`, `createdBy`, `maxUses`, `usesCount`, `expiresAt`, `revokedAt` | `{ code: 1 }` unique; `{ expiresAt: 1 }` TTL optional | Enforced `410` after expiry/maxUses |
| **`WhiteboardBoard`** | `ownerType`, `ownerId`, `elementsJson` (size-capped), `yjsState` (Buffer), `snapshotUrl`, `lockEditsToHost`, `updatedBy` | `{ ownerType: 1, ownerId: 1 }` unique | Snapshot persisted to Recap |
| **`UploadedDocument`** *(Extend)* | Existing `ownerId`, `storageKey`, `mimeType` + add `sharedScope: { model, id }` | `{ 'sharedScope.model': 1, 'sharedScope.id': 1 }` | Authorized per target room membership |

### 8.2 Concrete REST & Socket.IO API Contracts (Selected Core Examples)

#### REST Example 1: Mint Scoped LiveKit Media Token (`POST /api/media/token`)
```json
// Request
{
  "sourceType": "classroom",
  "sourceId": "67f10a...",
  "joinCode": "CS402-PRIV",
  "listenOnly": false
}
// Response 200 OK
{
  "provider": "livekit",
  "serverUrl": "wss://livekit.studenthub.example",
  "roomName": "classroom_67f10a...",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "role": "participant",
  "permissions": { "canPublish": true, "canShareScreen": false, "canEditWhiteboard": false }
}
// Error 403 Forbidden (Locked / Non-member / Banned) | 410 Gone (Expired Invite) | 423 Locked (Waiting Room Pending)
```

#### REST Example 2: Send Persisted Message (`POST /api/conversations/:id/messages`)
```json
// Request
{ "content": "Attached lecture 4 notes below.", "attachments": [{ "kind": "note", "refId": "67e99..." }], "parentMessageId": null }
// Response 201 Created
{ "message": { "_id": "67f1...", "conversationId": "67f0...", "senderId": { "_id": "...", "username": "ananya" }, "content": "...", "createdAt": "2026-12-27T16:30:00Z" } }
```

#### Socket.IO Real-Time Contract Namespaces (Over Unified Authenticated Socket)
- **Messaging & Whispers:** `conv:join { conversationId }` -> server verifies participant membership (`StudyGroup`/`Team`/`DM`/`Classroom`); `conv:message { conversationId, content, isPrivateToHosts }` -> routes private classroom messages ONLY to `user:{senderId}` + `user:{host/coHost}`; `conv:typing`, `conv:read`, `conv:reaction`.
- **Call Ringing & Lifecycle:** `call:invite { conversationId, mediaType: 'audio'|'video' }` -> emits `call:ringing { callId, caller, roomTitle, sourceType }` to active recipients' `user:{id}` rooms; `call:accept`, `call:decline`, `call:end`.
- **Live Classroom Events:** `classroom:admit { classroomId, userId }` -> notifies waiting client on `user:{id}` to auto-proceed to `/api/media/token`; `classroom:poll_updated`, `classroom:qa_updated`, `classroom:hand_queue`, `classroom:mode_updated`, `classroom:breakout_move`, `classroom:ended`.
- **Study Room & Whiteboard:** `study:pomodoro_sync { studyRoomId, phase, phaseStartedAt }`, `study:goal_toggle`, `whiteboard:delta`, `whiteboard:lock`.

---

## 9. CROSS-MODULE INTEGRATION MATRIX (`12 × 12` Core Relationships)

| Integration Link | Why It Exists | Data Shared | User Access Path | Backend Integration & Permissions |
|---|---|---|---|---|
| **Communities <-> Spaces** | Group thematic feeds, chats, and lounges cleanly inside one macro home. | `Community.id` -> `Space.communityId`, role inheritance. | Left Space Rail inside `/spaces/:slug`. | `CommunityMember` ACL governs all child `Space` reads/writes cleanly. |
| **Spaces <-> Study Groups** | Unify UX without erasing cohort accountability. | `Space.linkedEntity = { model: 'StudyGroup', id }`. | Cohort appears smoothly in `My Groups` & Space Switcher. | `StudyGroup` owner/member check respected by Space chat & sessions. |
| **Spaces / Study Groups <-> Classrooms** | Schedule workshops/doubt sessions directly for community/group cohorts. | `VirtualClassroom.communityId` / `spaceId` / `studyGroupId`. | `"Schedule Classroom"` button inside Space/Group header. | Community Owners/Verified Hosts schedule; auto-enrolls or notifies active members. |
| **Spaces / Study Groups <-> Study Rooms** | Turn async groups into instant live peer co-studying lounges. | `StudyRoom.spaceId` / `studyGroupId`. | `#study-lounge` Space or `"Start Study Room"` in Group. | Scoped rooms check `CommunityMember` / `StudyGroup.memberships`. |
| **Teams <-> Messaging & Media** | Enable hackathon/project squads to talk & hop on instant video calls natively. | `Conversation` (`type: 'team'`), `MediaRoom` (`team_huddle`), `TeamCallSession`. | `TeamHuntDetail` `Chat` & `Video Huddle` tabs + `/messages`. | Enforces `TeamMember` / `accepted` application check on every socket/call action. |
| **Events <-> Classrooms & Spaces** | Deliver online workshops/talks seamlessly and host attendee Q&A post-event. | `VirtualClassroom.eventId`, `Event` discussion `Space`. | Event Detail `"Join Live Stage"` button. | Event `registered` attendees authorized directly via `MediaRoom` token guard. |
| **Classrooms / Study Rooms <-> Resources (Notes)** | Let hosts & learners share existing NotesHub PDFs or attach new verified files without file duplication. | `ResourceLink { noteId | uploadId | url }`, `UploadedDocument.sharedScope`. | `"Attach Resource"` drawer inside Classrooms, Rooms, & Spaces. | `UploadedDocument` download checks target room/community membership (`403` otherwise). |
| **All Modules <-> Notifications** | Keep students informed across reminders, mentions, approvals & incoming rings without duplicates. | Standardized `Notification` payload (`type`, `action_url`, `relatedContentId`). | Top-Bar Bell, `/notifications`, Mobile badge. | All crons & controllers dispatch through `notificationService.js` (respects `NotificationPreference`). |
| **All Modules <-> Direct Messaging** | Share invite cards cleanly and message peers met in classes, teams, or spaces. | `Message` (`type: 'invite_card'`), `dmKey`. | Profile `Message`, Card `"Share to Chat"`, `/messages`. | Honors `User.blocked_users` and Privacy DM settings (`Everyone` vs `Shared Communities`). |
| **Communities / Classrooms <-> Profiles** | Showcase authentic peer participation, hosted workshops, and study streaks. | Aggregated public `CommunityMember`, public hosted `VirtualClassroom`s, streaks. | Click any peer's Avatar -> `/profile/:id`. | Strictly filters out `invite-only` / `private` communities & classrooms cleanly. |

---

## 10. IMPLEMENTATION ROADMAP (`Milestones M1–M8`)

| Milestone | Objective & Scope | Files / Modules Affected | Testing & Acceptance Criteria | Key Risks & Mitigations |
|---|---|---|---|---|
| **M1 — Foundation, Headers & Normalized Messaging** | Fix `Permissions-Policy: camera=(self)`; build `SocketProvider` singleton; add Valkey/Mongo Socket adapter config; create `Conversation` + `Message` + backfill `DirectMessage.messages[]`. | `backend/server.js`, `vercel.json`, `backend/models/{Conversation,Message}.js`, `src/hooks/useSocket.ts`, `NotificationCenter.tsx`. | Camera permission granted in Chrome Playwright; zero multi-socket duplicate connections; existing Jest `14/14` + Vitest `11/11` green + backfill migration test passes. | Backfill data mismatch -> keep legacy `/api/direct-messages` read/write compatibility shim during transition. |
| **M2 — Unified `/messages` Inbox & Global Calling Overlay** | Ship `/messages` split-pane inbox (`All|DMs|Teams|Spaces`), Quick Top-Bar Drawer, and `call:invite` incoming ring UI + PiP dock. | `src/pages/MessagingPage.tsx`, `src/components/GlobalSocketListener.tsx`, `Header.tsx`. | 2-user Playwright real-time DM, reply, file attachment, & incoming call ring/accept/decline flow passes. | Route break on `/alumni/connections/messages` -> keep alias redirect to `/messages?filter=alumni`. |
| **M3 — `MediaProvider` + Self-Hosted LiveKit + Team/Mentor Cutover** | Implement `MediaProvider` (`LiveKitMediaProvider` + `JitsiMediaProvider` toggle), `/api/media/token`, `/api/media/webhooks`, `docker-compose.yml` (`livekit-server` + `coturn` + `valkey`), retire Daily.co (`VideoRoomPage`) & external Team call URLs. | `backend/services/mediaProvider.js`, `backend/routes/media.js`, `src/pages/VideoRoomPage.tsx`, `src/components/team/TeamChat.tsx`. | Two real Chrome tabs exchange WebRTC audio/video via local `livekit-server --dev` with server-enforced JWT rejection for non-members (`403`). | Local devs missing LiveKit binary -> document 1-line `docker compose up livekit` + graceful Jitsi fallback flag. |
| **M4 — Classroom 2.0: Pre-Join Lobby, Adaptive Stage & Real Attendance** | Build greenroom hardware check (`/class-preview/:id`), upgrade `MeetingRoom.tsx` to 8 LiveKit adaptive layouts + 9 interaction states, convert Polls/Q&A/Resources/Settings to Socket pushes, move classroom chat out of `server.js` RAM Map to Mongo `Message`, connect webhook attendance & truthful Recap. | `src/pages/ClassPreview.tsx`, `MeetingRoom.tsx`, `ClassroomRecap.tsx`, `MeetingSidebar.tsx`, `backend/routes/classrooms.js`, `server.js`. | All Phase 10 classroom E2E scenarios (waitlist, lobby admit, mute/kick, screen share, reconnect, end session -> recap, 375px mobile) pass cleanly. | Large bundle growth -> lazy-load LiveKit chunks inside `/classroom/*` & `/study-rooms/*` only. |
| **M5 — Collaborative Excalidraw Whiteboard & Breakouts** | Integrate MIT `@excalidraw/excalidraw` + `Yjs` delta sync with Host Draw-Lock + Recap snapshots, plus LiveKit Breakout Sub-Rooms. | `src/components/whiteboard/*`, `backend/models/WhiteboardBoard.js`, `backend/sockets/whiteboard.js`. | Concurrent two-tab edits merge losslessly cleanly; snapshot renders in Recap; breakout move/return restores main stage. | Canvas memory leaks -> unmount & dispose Yjs/Excalidraw providers cleanly on room exit. |
| **M6 — Communities, Spaces & Drop-In Study Rooms** | Ship `Community`, `CommunityMember`, `Space`, `InviteToken`, `/community` Discovery, `/spaces/:slug` 3-col Workspace, & `/study-rooms` Pomodoro co-study rooms + `roomReaperJob`. | `backend/models/{Community,Space,StudyRoom,InviteToken}.js`, `src/pages/{Community,StudyRooms,LiveStudyRoom}.tsx`. | Create -> Invite -> Join -> Lounge Study Room -> Pomodoro sync -> 15m auto-cleanup verified. | Overlapping routes with `/study-groups` -> keep `/study-groups/:id` intact wrapped transparently as cohorts. |
| **M7 — Cross-Module Nav, Events/Notes/Search, Settings & Crons** | Deploy 4-pillar `Header`, Mobile 5-tab bottom bar, Calendar Agenda mobile view, expanded `/api/search` & `Cmd+K`, `UploadedDocument.sharedScope` Notes attach, `classroomCron`/`studyGroupCron` -> `notificationService`, expanded 6-tab Settings (migrating legacy `--gold`). | `Header.tsx`, `SettingsLayout.tsx`, `CommandPalette.tsx`, `backend/routes/{search,uploads,settings}.js`, `backend/jobs/*.js`. | Global search returns Spaces/Classrooms/Rooms/Users; private Notes attach rejects outsiders (`403`); WCAG focus & responsive audit passes. | Regressing existing Nav/Profile tests -> update `shellNavigation.test.tsx` cleanly alongside changes. |
| **M8 — Production Load, NAT/TURN & Security Sign-Off** | Run multi-node Valkey Socket failover test, symmetric-NAT Coturn test, OWASP/Self-XSS regression check, bundle audit, and VPS staging deploy guide. | `backend/tests/`, `src/tests/`, `e2e/`, `DEPLOYMENT_GUIDE.md`. | Full CI green (Jest + Vitest + TypeScript + ESLint + Playwright) + verified staging runbook. | TURN UDP firewall blocking -> document `tls_port: 5349` fallback cleanly. |

---

## 11. CONSOLIDATED REVIEW SUMMARY & DECISIONS THAT REQUIRE APPROVAL

All **17 consolidated blueprint items** requested in Section 11 are unified across Sections 1–10 above (1. Product Definition §1.1–1.2, 2. Feature Matrix §1.3, 3. Information Architecture §2, 4. Navigation Architecture §2.1–2.2, 5. Screen Specs A–Z §3, 6. Design Tokens §4, 7. User Journey Diagrams Flows 1–6 §5, 8. Live Classroom Spec §6, 9. Technical Architecture & Tech Eval §7, 10. Data Model Design §8.1, 11. API & Socket Contracts §8.2, 12. Integration Matrix §9, 13. Security & Privacy `Permissions-Policy`/ACL/XSS §6–8, 14. Responsive Desktop/Tablet/Mobile Spec §2.2 & §3 & §6, 15. Implementation Milestones `M1–M8` §10, 16. Acceptance Criteria `M1–M8` §10, 17. Risks & Decisions below).

---

### DECISIONS THAT REQUIRE APPROVAL

Everything else in the blueprint follows directly from your repository and product requirements; **only these 4 high-impact decisions require your explicit confirmation before `Milestone M1` coding begins**:

1. **Primary Open-Source Video SFU Choice (`LiveKit` vs. Self-Hosted `Jitsi`):**
   - **Recommendation:** Adopt **Self-Hosted LiveKit (`Apache-2.0`)** behind `MediaProvider` (`livekit-server` + built-in TURN) and retire Daily.co, public `meet.jit.si`, and manual Team URL links. *(Requires running a Docker VPS node in production ~$15–45/mo alongside Render/Vercel because serverless platforms cannot host WebRTC UDP SFUs.)*
   - *Alternative:* Keep self-hosted **Jitsi Docker** (higher VPS RAM footprint & iframe UI boundaries).
2. **Real-Time Multi-Node Scaling Adapter (`MongoDB Adapter` vs. `Valkey`):**
   - **Recommendation:** Start with `@socket.io/mongo-adapter` in development/MVP if hosting only MongoDB + Render (zero extra Redis/Valkey service cost initially), and switch cleanly via `REDIS_URL` to **Valkey (`BSD-3-Clause`)** when multi-node LiveKit clustering is enabled.
3. **Top Navigation Structure (`4 Pillars` vs. `3 Pillars`):**
   - **Recommendation:** Use **4 Top-Bar Dropdowns (`LEARN`, `COLLABORATE`, `CAREER`, `CAMPUS`)** + Global Search `⌘K` + Messages Icon + Notification Bell + Avatar Menu, preserving access to StudentHub's extensive Placement & Campus Services without burying them or overcrowding the top bar.
4. **Recording & Captions Scope in `Release 1 (M1–M8)`:**
   - **Recommendation:** Defer CPU/storage-heavy automated **Server MP4 Video Recording (LiveKit Egress)** and **Whisper Live ASR Captions** to `v2.1`—shipping `v1` with optional manual Host Recording URL attachment, optional Gemini AI summary on persisted chat/Q&A (`GEMINI_API_KEY`), and Excalidraw whiteboard snapshot archival.

**Approve or adjust Decisions 1–4 above, and I will immediately execute `Milestone M1` (Fixing `Permissions-Policy`, consolidating `SocketProvider`, and implementing the normalized `Conversation` / `Message` foundation).**
