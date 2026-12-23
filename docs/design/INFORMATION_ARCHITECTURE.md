# StudentHub — Information Architecture (IA)

**Objective:** Reorganize StudentHub's `162` frontend `<Route>` definitions and `30+` header links into clear, student-centered journeys without altering backend APIs or restoring intentionally removed/insecure modules.

---

## 1. Core Architectural Principle: Separate Public Discovery from Authenticated Workspace

Currently, unauthenticated marketing navigation (`Header.tsx`) and `30` application links are crammed into a single flat bar (`5` dropdowns, `13` items under `Academic & Career`), while `/dashboard` presents a separate `23`-item sidebar.

The proposed IA separates StudentHub into **two crisp contexts**:
1. **Public Front Door (Marketing & Open Discovery):** Minimal top bar (`3` primary browse areas + `Sign In` / `Get Started`):
   * Explore (`/events`, `/notes`, `/learning-resources`, `/colleges`)
   * Community (`/creators`, `/community`, `/news`)
   * About / Legal (`/privacy`, `/terms`)
2. **Authenticated Student Workspace (`AppShell`):** Left collapsible sidebar organized into **5 user-goal workspaces** (not 30 flat items), paired with a top **Command Palette (`Cmd/Ctrl+K`)** for instant jumping to any sub-module.

---

## 2. User-Centered Workspace Taxonomy (Sidebar Structure)

### Pillar 1: Today & Focus (`Home`)
* **Command Center** (`/dashboard`) — Personalized today view (`Continue where you left off`, `Deadlines & Events`, `Learning & Prep Goals`, `Bookings & Applications`)
* **Global Search** (`/search` or `Cmd/Ctrl+K`) — Unified cross-module finder

### Pillar 2: Academics & Learning (`Learn`)
* **Virtual Classrooms** (`/classrooms`, `/classroom/:id`) — Live sessions, recaps, classroom chat *(mounted: `/api/classrooms`)*
* **Study Groups** (`/study-groups`, `/study-groups/:id`) — Peer study cohorts & chat *(mounted: `/api/study-groups`)*
* **Notes Hub** (`/notes`) — Peer notes repository, previews, batch uploads *(mounted: `/api/notes`)*
* **Learning Resources & Roadmaps** (`/learning-resources`, `/roadmaps`, `/ai-learning-paths`) *(mounted: `/api/learning-resources`, `/api/roadmaps`, `/api/learning-paths`)*
* **Quiz Hub & Live Arena** (`/quizzes`, `/live-quiz`, `/tournaments`, `/question-bank`, `/challenges`) *(mounted: `/api/quizzes`, `/api/tournaments`, `/api/question-bank`, `/api/challenges`)*

### Pillar 3: Career & Placements (`Career`)
* **Placement Hub** (`/placement`, `/placement/search`, `/company-prep/:id`) — Prep tracks, aptitude, interview prep (`DSA Practice`, `Mock Interviews`, `GD Prep`) *(mounted: `/api/placement-*`, `/api/dsa`, `/api/interview-prep`, `/api/gd*`)*
* **OA Simulator** (`/oa-simulator`, `/assessments`) — Aptitude quizzes auto-scored; Coding OA explicitly badged **Draft-Only (Execution Disabled)** matching Phase 1 security hardening *(mounted: `/api/oa`)*
* **Resume & Portfolio Suite** (`/resume-builder`, `/portfolio-builder`, `/cover-letters`, `/application-tracker`) *(mounted: `/api/resumes`, `/api/portfolios`, `/api/cover-letters`)*
* **Career AI & Simulator** (`/ai-mentor`, `/career-simulator`, `/career-insights`, `/salary-insights`) *(mounted: `/api/career`, `/api/career-simulator`, `/api/salary`, `/api/insights`)*

### Pillar 4: Opportunities, Teams & Mentors (`Grow`)
* **Events & Hackathons** (`/events`, `/events/:id`) — Campus events, hackathons, calendar & RSVP *(mounted: `/api/events`)*
* **Team Hunt** (`/team-hunt`, `/teams/:id`) — Hackathon & project team matchmaking *(mounted: `/api/teams`)*
* **Mentorship & Alumni** (`/mentors`, `/alumni/connections`, `/ama-sessions`, `/ask-alumni`) *(mounted: `/api/mentors`, `/api/alumni*`, `/api/amas`)*
* **Innovation Hub & Skill Swap** (`/innovation-hub`, `/skill-swap`) — Brainstorm rooms, idea circles, peer skill exchange *(mounted: `/api/ideas`, `/api/brainstorm`, `/api/idea-circles`, `/api/innovation`, `/api/skill-swap`)*
* **Creators Zone & Community** (`/creators`, `/community`, `/forum`, `/qa-board`, `/news`) *(mounted: `/api/creators`, `/api/forum`, `/api/qa`, `/api/news`)*

### Pillar 5: Campus Life & Utilities (`Campus`)
* **Colleges & Scholarships** (`/college-insights`, `/compare-colleges`, `/scholarships`) *(mounted: `/api/colleges`, `/api/comparisons`, `/api/college-applications`, `/api/scholarships*`)*
* **Housing & Roommates** (`/hostels`, `/room-rentals`, `/roommate-finder`, `/saved-hostels`) *(mounted: `/api/hostels`, `/api/room-rentals`, `/api/roommates/*`)*
* **Campus Repair Services** (`/repair`) *(mounted: `/api/repair`)*
* **Wellness & Daily Hacks** (`/wellness`, `/daily-hacks`)

### Utility & Role-Scoped Footer (Sidebar Bottom + Account Menu)
* **Profile, Settings & Notifications** (`/profile`, `/settings`, `/notifications`, `/messages`)
* **Role-Gated Portals (only rendered when `user.role` permits):**
  * **Host / Organizer Dashboard** (`/host-dashboard`)
  * **Teacher / Faculty Console** (`/teacher-dashboard`)
  * **Creator Studio** (`/creator-dashboard`, `/creator-analytics`)
  * **Admin Control Plane** (`/admin`, `/admin/colleges`)

---

## 3. Contextual Cross-Module Shortcuts (Replacing Equal Dashboard Cards)

Instead of listing 20+ modules as identical grid cards, StudentHub uses **contextual deep-links at the moment of intent**:
* **Inside an Event (`/events/:id`):** `"Need teammates for this hackathon?"` -> Deep-link to `/team-hunt?eventId=...`
* **Inside Team Hunt (`/team-hunt`):** `"Improve missing skills for this team"` -> Deep-link to `/learning-resources` or `/skill-swap`
* **Inside Resume Builder (`/resume-builder`):** `"Practice interviews using this resume"` -> Deep-link to `/interview-prep` or `/placement`
* **Inside College Insights (`/college-insights`):** `"Compare accommodation near this campus"` -> Deep-link to `/hostels` or `/room-rentals`
* **Inside Study Groups (`/study-groups`):** `"Start a practice quiz with group"` -> Deep-link to `/quizzes` or `/live-quiz`

---

## 4. Route Hygiene & Backend Alignment Rules (No Phantom UI)

| Route / Module | Current State | Phase 2 IA Rule |
|---|---|---|
| `/jobs` (`JobsPortal.tsx`) | `backend/routes/jobs.js` is absent; API 404s | **Remove from primary nav** until backend `jobs` router is restored or officially retired by owner. Keep direct URL showing explicit `"Jobs directory temporarily offline"` notice rather than infinite spinner. |
| `/public/recommendation/:token`, `/public/testimonial/:token`, `/resume/workshops*`, `/resume/developer` | Currently placed *after* `path="*"` in `src/App.tsx` (lines `367–372`), so unreachable | Move above `path="*"` in `App.tsx` *(only after backend owner decides whether `recommendations`, `workshops`, `developerApi` routers get mounted; otherwise show explicit status)*. |
| `/repair` duplicate route | Registered twice in `App.tsx` (L315 & L357) | Remove duplicate registration. |
| `16` Unreachable Pages (`BillingSettings`, `QuizAssignmentDashboard`, `InstitutionAdminDashboard`, `ComplianceTracker`, etc.) | Not routed in `App.tsx`, paired mostly with unmounted routers (`payments.js`, `classes.js`, `quizAssignments.js`) | **Do NOT wire into navigation or create routes** during UI/UX redesign; leave archived pending owner decision. |
| Coding OA Execution (`OASimulator.tsx`) | `vm` execution disabled in Phase 1 security hardening | Surface explicit `"Draft Mode Only — Remote Code Execution Disabled"` badge; never fake pass/fail scoring. |
