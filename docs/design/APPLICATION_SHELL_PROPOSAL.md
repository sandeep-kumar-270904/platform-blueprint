# StudentHub — Navigation & Application Shell Proposal

**Objective:** Replace the overflowing `30`-item dropdown header (`Header.tsx`) and disconnected `23`-item dashboard sidebar (`Dashboard.tsx`) with a unified, accessible, dual-context shell.

---

## 1. Shell Architecture Overview

StudentHub routes fall cleanly into two shell wrappers (`src/components/layout/`):
1. **`PublicShell`** — Used on `/`, `/auth`, `/privacy`, `/terms`, and unauthenticated browse views (`/events`, `/notes`, `/learning-resources`, `/colleges` when logged out).
2. **`AppShell`** — Used for all authenticated student, host, teacher, creator, and admin workspaces (`/dashboard`, `/placement`, `/classrooms`, `/resumes`, etc.). Built directly atop the existing `src/components/ui/sidebar.tsx` primitive.

*Note:* Deep links, browser Back/Forward history, and all active routes in `App.tsx` remain 100% functional.

---

## 2. PublicShell (Unauthenticated Top Bar)

* **Height:** `64px` sticky (`bg-surface/95` + `1px` bottom border `--border-default`).
* **Left:** Official **StudentHub** SVG/brand mark + wordmark (eliminates `"NotesHub"` remnants).
* **Center (Desktop >= 1024px — Max 4 Items):**
  * `Events` (`/events`)
  * `Learning & Notes` (`/learning-resources`, `/notes`)
  * `Colleges` (`/college-insights`)
  * `Creators & Community` (`/creators`, `/community`)
* **Right:** Compact Search trigger (`Cmd/Ctrl+K` or icon on `md`), Theme toggle (`aria-label`), `Sign In` (Ghost), `Get Started` (Primary Cobalt).
* **Viewport Budget Check (`1280px`):** Total center + right width capped comfortably around `~820px`, leaving >400px breathing room so `"Sign In"` never clips at `x = 1349.5px`.
* **Mobile (`< 768px`):** Brand left + `Search` (`44×44px`) + `Sign In` / `Menu` drawer button (`44×44px`, full-height `Sheet` from right with clean padding—no `max-h-[80vh]` cutoff).

---

## 3. AppShell (Authenticated Student Workspace)

```
+-----------------------------------------------------------------------+
| [Sidebar Toggle]  Breadcrumb: Career > Placement Hub                  |
|                   [ Search / Jump (Cmd+K) ... ]   [Bell] [Avatar v]   |
+-------------------+---------------------------------------------------+
| StudentHub        |                                                   |
| [Goal Pill]       |   # Page Header (<h1> + Description + Action)     |
|                   |   ----------------------------------------------- |
| HOME              |                                                   |
|  Command Center   |   Main Scrollable Content Area                    |
|                   |   (max-w-7xl mx-auto px-4 md:px-6 py-6)           |
| LEARN             |                                                   |
|  Classrooms       |                                                   |
|  Study Groups     |                                                   |
|  Notes Hub        |                                                   |
|  Resources & Paths|                                                   |
|  Quizzes & Arena  |                                                   |
|                   |                                                   |
| CAREER            |                                                   |
|  Placement Hub    |                                                   |
|  OA & DSA Prep    |                                                   |
|  Resume & Apps    |                                                   |
|  Career AI        |                                                   |
|                   |                                                   |
| GROW              |                                                   |
|  Events           |                                                   |
|  Team Hunt        |                                                   |
|  Mentors & Alumni |                                                   |
|  Innovation Hub   |                                                   |
|  Creators & Forum |                                                   |
|                   |                                                   |
| CAMPUS            |                                                   |
|  Colleges & Aid   |                                                   |
|  Hostels & Rooms  |                                                   |
|  Repair & Welln.  |                                                   |
|-------------------|                                                   |
| RECENTLY VISITED  |                                                   |
|  Resume Builder   |                                                   |
|  Mock Interviews  |                                                   |
|-------------------|                                                   |
| [Settings] [Role] |                                                   |
+-------------------+---------------------------------------------------+
```

### 3.1 Desktop Collapsible Sidebar (`>= 1024px`)
* **Expanded Width:** `248px` (`--bg-surface`, `1px` right border).
* **Collapsed Rail Width:** `64px` (icon-only with immediate Radix `Tooltip` labels on hover/focus). State persisted in `localStorage` (`studenthub_sidebar_collapsed`).
* **Top Section (`Recent`):** Displays up to `3` recently visited module links tracked automatically on route change (`useRecentModules` hook), removing repetitive digging through menus.
* **5 Goal Groups (18 Concise Links Instead of 30+23):** Sub-routes (e.g., `DSA Practice`, `Mock Interviews`, `GD Prep` under **Placement & OA**, or `Cover Letters`, `Portfolios`, `Tracker` under **Resume & Apps**) appear as in-page `Tabs` or sub-navigation inside the module rather than bloating the sidebar.
* **Role-Based Footer:** Conditionally appends `Host`, `Teacher`, `Creator Studio`, or `Admin` portal switchers strictly when `user.role` authorizes them.

### 3.2 Top Workspace Bar (`56px` Height)
* **Left:** Mobile `Menu` trigger (`<1024px`) / Desktop collapse button (`>=1024px`) + **Contextual Breadcrumbs** (e.g., `Career / Placement Hub / Company Prep`) rendered via `breadcrumb.tsx`.
* **Center:** Unified **Global Search & Command Trigger** (`Search modules, notes, events...  Ctrl+K`) styled cleanly (`max-w-sm`, flex-shrink safe).
* **Right:**
  * **Quick Shortcuts / Theme Toggle**
  * **Unified Notification Bell** (single `NotificationPopover` component)
  * **User Account Menu** (`Avatar` -> Profile, Settings, Notification Preferences, Role Switcher, Sign Out).

### 3.3 Global Keyboard Command Palette (`Cmd/Ctrl + K`)
Powered by existing `src/components/ui/command.tsx`:
* **Instant Jump:** Fuzzy match every active StudentHub route (even nested sub-pages like `/dsa-practice`, `/compare-colleges`, `/roommate-finder`, `/repair`).
* **Quick Actions:** `"Create Study Group"`, `"Upload Note"`, `"Build New Resume"`, `"Toggle Dark Mode"`.
* **Recent Modules:** Pre-populated at top when palette opens empty.
* **Deep Search Handoff:** Pressing `Enter` on `"Search all notes, events, colleges for '<query>'"` navigates to `/search?q=...`.

### 3.4 Mobile Navigation (`< 768px`)
* **Bottom Utility Bar (`56px` + `env(safe-area-inset-bottom)`):** `4` thumb-friendly tabs (`Home`, `Learn`, `Career`, `More` drawer trigger) with `>=44×44px` hit areas—eliminating clumsy hamburger reaches for core daily loops.
* **`More` Full-Height Sheet:** Organized collapsible accordion groups (`Grow`, `Campus`, `Role Studio`, `Account & Settings`) with `min-h-11` (`44px`) row targets.
* **Contextual In-Page Back + Breadcrumb:** Shown cleanly inside detail pages (`/events/:id`, `/classrooms/:id`).

---

## 4. Migration Safety Checklist
* Keep all existing URL paths working seamlessly (wrap routed inner pages inside `<AppShell>` progressively via React Router layout routes).
* Ensure `<a href="#main-content">` skip link precedes both `PublicShell` and `AppShell` headers.
* Never expose disconnected modules (`/jobs` or unmounted Phase 1 admin/billing routes) inside sidebar groups or `Cmd+K` palette entries.
