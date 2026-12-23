# StudentHub — Student Command Center Dashboard Proposal

**Target Route:** `/dashboard` (`src/pages/Dashboard.tsx`)  
**Current Problem:** `Dashboard.tsx` eagerly imports `26` widget components (`192.31 kB` route chunk), packs `23` items into a competing inner sidebar, uses continuous `animate-ping`/`animate-pulse` dots, and presents unrelated module cards with equal visual weight instead of prioritizing what a student needs *today*.

---

## 1. Design Philosophy: Actionable Command Center (Not a Feature Directory)

A student opening StudentHub wants three immediate answers:
1. **Where did I leave off?** (Resume editing, roadmap progress, draft assessment, active classroom)
2. **What needs attention today or soon?** (Upcoming events/RSVP, classroom sessions, mentor bookings, study group updates)
3. **What is my next high-leverage step?** (Daily goal, placement readiness gap, team invite)

Modules that the user has never opened or does not currently need belong in the **Sidebar** or **Cmd/Ctrl+K Palette**, not occupying permanent promotional dashboard tiles.

---

## 2. Proposed Command Center Layout (`12`-Column Grid)

### Band 1: Personalized Greeting & Daily Focus Header
* Greeting (`Good evening, <FirstName>`) + Academic/Goal pill (`e.g., B.Tech CSE • Placement Track`).
* **Primary Contextual Action (1 Button):** Driven by real user state (`Continue <Last Activity>` or `Complete Profile Setup` if onboarding incomplete).
* **Compact KPI Strip (`3` Metric Tiles — Real Data Only):**
  1. **Learning Progress:** Active classroom/roadmap completion % (from `/api/dashboard` / `/api/roadmaps`).
  2. **Career Readiness:** Completed mock/aptitude attempts & saved resumes (from `/api/resumes`, `/api/oa`, `/api/dsa`).
  3. **Upcoming Commitments:** Count of active event RSVPs + mentor bookings within 7 days.
  * *Constraint:* Never fabricate streaks, percentiles, or dummy scores when a user has zero records—display clean `"0 completed — Start first session"` prompt instead.

### Band 2: Primary Action Zone (`8 Columns` Main + `4 Columns` Rail on `>=1024px`)

#### Main Column (Left `8 Cols`)
1. **Continue Previous Activity Card (`2-up` or `3-up` Compact Row):**
   * Sources real recent activity from user sessions/API (`Last edited Resume`, `In-progress Roadmap`, `Active Study Group`, or `Upcoming Virtual Classroom`).
   * Empty state (new user): Shows clean 3-step Quick Start (`1. Build your Resume`, `2. Join a Classroom or Study Group`, `3. Explore Upcoming Events`).
2. **Deadlines & Upcoming Schedule Timeline:**
   * Chronological feed merging:
     * Registered Events & Hackathons (`/api/events`)
     * Scheduled Virtual Classrooms (`/api/classrooms`)
     * Mentor Sessions (`/api/mentors` / bookings)
     * Application Tracker deadlines (`/api/application-tracker` or placement schedule)
   * Every row shows exact date/time badge, module pill, and direct `Open` / `Join` action.
3. **Active Projects & Collaboration Feed:**
   * Active Team Hunt teams (`/api/teams`), Study Groups (`/api/study-groups`), and pending invites (`Accept` / `Open Chat`).

#### Right Rail (`4 Cols`)
1. **Daily Prep & Career Readiness Checklist:**
   * Real actionable items derived from user state: e.g., `"Finish Resume summary"`, `"Run 1 Aptitude OA set"`, `"Review 2 saved Notes"`.
   * Explicitly marks **Coding OA** as `Draft Mode` (never claims automated execution scores).
2. **Relevant Opportunities & Mentor Matches:**
   * Upcoming campus hackathons/events matching user interest tags + recommended Mentors/Alumni (`/api/mentors`, `/api/events`).
   * *Missing Integration Note:* **Jobs listings (`/api/jobs`) are intentionally omitted** because `backend/routes/jobs.js` is not present. Do not mock job recommendations.
3. **Recent Activity / Notifications Summary (Compact 4-item list):**
   * Replies on QA/Forum, Team requests, Classroom reminders (`View all` opens unified Notification drawer).

---

## 3. Role-Specific Extensions (Only When Authorized)

Instead of loading host/admin widgets inside every student bundle (`Dashboard.tsx` importing 26 widgets eagerly), lazy-load a compact contextual banner + tab/switch only if `user.role` matches:
* **Host / Organizer (`HostAnalytics`):** Quick link & summary card to `/host-dashboard` (lazy-loaded).
* **Creator (`CreatorDashboardWidget`):** Link & summary to `/creator-dashboard` (lazy-loaded).
* **Faculty / Mentor (`MentorSessionManagement`):** Pending booking requests with direct `Approve`/`Join` links (lazy-loaded).

---

## 4. Data Source Audit & Missing Capabilities

| Dashboard Section | Required Real Endpoint(s) | Status | Fallback / Empty Behavior |
|---|---|---|---|
| Overview & Profile Goal | `/api/auth/me`, `/api/dashboard` | **Mounted** | Onboarding prompt banner |
| Events & Deadlines | `/api/events`, `/api/classrooms` | **Mounted** | `"No upcoming sessions or events"` + `Browse Events` link |
| Mentor Bookings | `/api/mentors`, `/api/mentor` | **Mounted** | `"Book your first 1:1 mentor session"` CTA |
| Career / Resume / OA | `/api/resumes`, `/api/oa`, `/api/dsa`, `/api/interview-prep` | **Mounted** | `"Upload or create a resume"` / `"Try Aptitude Simulator"` |
| Study Groups & Teams | `/api/study-groups`, `/api/teams` | **Mounted** | `"Find teammates"` / `"Join a study group"` |
| **Continue Last Activity (Cross-Module)** | Unified server `GET /api/users/recent-activity` | **Partial / Missing Unified Endpoint** | **Documented Gap:** Until backend adds unified recent-activity log, persist last 5 visited `entity + route + title + timestamp` locally per authenticated `user._id` (and wipe strictly on logout!). |
| **Job Recommendations** | `/api/jobs` | **Missing (`jobs.js` absent)** | **Omitted completely** (no fake job listings). |
| **Web Push Reminder Opt-in** | `/api/push` | **Unmounted (`push.js`)** | **Omitted from dashboard prompt** until owner mounts `/api/push`. |

---

## 5. Performance Impact on `Dashboard`
By replacing the `26`-widget static import grid in `src/pages/Dashboard.tsx` with `6` lightweight core Command Center cards + `React.lazy` role/tab modules, the `Dashboard` chunk (`192.31 kB` raw / `43.65 kB` gzip) is projected to shrink significantly and render First Contentful Paint cleanly inside skeletons within `<100ms` of hydration.
