# StudentHub — Navigation Architecture & Routing (Phase 4)

**Primary Sources:** [navigation.ts](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/config/navigation.ts), [CommandPalette.tsx](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/layout/CommandPalette.tsx), [useRecentModules.ts](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/hooks/useRecentModules.ts)

---

## 1. Top Navigation Groups (`TOP_NAV_GROUPS` in `Header.tsx`) & Workspace Registry

All destinations map strictly to actively mounted, verified routes in `src/App.tsx`:

| Group | Items & Verified Paths |
|---|---|
| **Dashboard** *(signed-in)* | Command Center (`/dashboard`) |
| **Learning** | Virtual Classrooms (`/classrooms`), Study Groups (`/study-groups`), Notes Hub (`/notes`), Learning Resources (`/learning-resources`), Career Roadmaps (`/roadmaps`), Quiz Hub & Arena (`/quizzes`), Study Analytics (`/analytics`, auth) |
| **Career** | Placement Hub (`/placement`), DSA Practice (`/placement/dsa`), Mock Interviews (`/placement/mock-interviews`), Resume & Portfolios (`/resume-builder`), Application Tracker (`/tracker`, auth), AI Career Mentor (`/ai-mentor`), Career Paths (`/career-path`) |
| **Community** | Events & Hackathons (`/events`), Team Hunt (`/team-hunt`), Mentors & AMAs (`/mentors`), Alumni Network (`/alumni/connections`, auth), Innovation Hub (`/innovation-hub`), Skill Swap (`/skill-swap`), Community & Forum (`/community`), Q&A Board (`/qa-board`), Creators Zone (`/creators`), Tech News (`/news`) |
| **Services** | College Insights (`/college-insights`), Compare Colleges (`/compare`), Hostels & Housing (`/hostels`), Room Rentals (`/room-rentals`), Roommate Finder (`/roommate-finder`), Campus Repair (`/repair`), Wellness Tracker (`/wellness`), Daily Hacks (`/daily-hacks`) |
| **Authorized Portals (Avatar Menu / Mobile Drawer)** | Creator Studio (`/creator-dashboard`, auth), Host Console (`/host-dashboard`), Recruiter Portal (`/recruiter/verify`), Admin Panel (`/admin`) |

### Deliberately Excluded Disconnected Routes
- `/jobs` (`backend/routes/jobs.js` absent) removed from navigation groups and `Dashboard` Quick Shortcuts.
- `/quiz/classes` (paired with unmounted `backend/routes/classes.js`) omitted.
- Unmounted Phase 1 modules (`payments.js`, `recommendations.js`, `certifications.js`, `workshops.js`) omitted.

---

## 2. Role & Permission Enforcement (`getAuthorizedNavGroups`)

| Portal Destination | Visibility Predicate |
|---|---|
| **Host Console (`/host-dashboard`)** | `user.is_verified_host === true` OR Admin (`isAdminUser(user)`) |
| **Recruiter Portal (`/recruiter/verify`)** | `user.role === 'recruiter'` OR Admin |
| **Creator Studio (`/creator-dashboard`)** | Authenticated workspace users (`Boolean(user)`) |
| **Admin Control Plane (`/admin`)** | `user.role === 'admin'`, `user.adminRole === 'super'`, or `user.adminRole === 'moderator'` |

---

## 3. Global Search & Command Palette (`CommandPalette.tsx`)

- **Shortcut:** `Ctrl + K` (Windows/Linux) / `Cmd + K` (macOS) plus visible button trigger in both `AppShell` and `PublicShell`.
- **Capabilities:**
  - Instant fuzzy jump across all role-authorized navigation items + `11` registered sub-routes (`QUICK_JUMP_SUBROUTES`: `/compare`, `/roadmaps`, `/career-path`, `/placement/interview-prep`, `/placement/group-discussion`, `/assessments`, `/room-rentals`, `/hostels/saved`, `/forum`, `/settings/notifications`, `/settings/account`).
  - Live debounced (`250ms`) search against `/api/search?q=...` displaying matching Events, Colleges, and Courses/Learning Paths.
  - Shows up to `3` Recently Visited Modules (`useRecentModules`) when opened empty.
  - Supports quick actions (`Toggle Light/Dark Mode`, `Log out` / `Sign In`) and `"Search all results for '<query>'"` -> `/search?q=...`.

---

## 4. Route Hygiene & Broken-Link Fixes
- Removed duplicate `<Route path="/repair">` and `<Route path="/recruiter/verify">` declarations in `src/App.tsx`.
- Fixed dead `/roommates` and `/roommates/connections` links in `RoommatesDashboardWidget.tsx` and `Search.tsx` -> `/roommate-finder`.
- Fixed `/team-hunt/create` link -> `/team-hunt`.
- Verified `useRecentModules` stores history under `studenthub_recent_modules_<userId>` and `signOut()` calls `clearAllRecentModulesStorage()`.
