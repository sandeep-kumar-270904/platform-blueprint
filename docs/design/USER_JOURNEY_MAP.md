# StudentHub — User Journey Maps

**Scope:** Primary student workflows from initial discovery and onboarding through daily academic, career, collaboration, and campus utility usage.  
**Focus:** Eliminate dead ends, brand confusion, and fragmented module handoffs uncovered in the Phase 1 UI/UX audit.

---

## 1. Primary Personas

1. **Aarav (2nd/3rd-Year Engineering Student — Daily Active User):** Uses StudentHub for class notes, study groups, upcoming hackathons, and building a project team.
2. **Meera (Final-Year Placement Candidate — Goal-Driven User):** Focuses daily on Placement Hub, DSA practice, Aptitude/OA simulations, Resume Builder, and Mentor sessions.
3. **Rohan (Incoming / Relocating Student — Utility User):** Visits episodically for College Insights, Scholarship discovery, Hostels/Room Rentals, and Roommate matching.
4. **Faculty / Event Host / Moderator (Secondary Role):** Hosts Virtual Classrooms, Live Quizzes, Events, or reviews Admin queues.

---

## 2. Journey 1: First-Time Visitor -> Sign Up -> Onboarding -> Command Center

| Stage | Current Friction (Verified) | Proposed Experience (Phase 2) |
|---|---|---|
| **1. Discovery (`/`)** | Hero mockup pushes core headline/CTA on small mobile screens; heavy gradients, `CustomCursor`, slow `1.2s` reveal; 30-item header dropdown creates cognitive overload. | Clean above-the-fold value proposition in **1 glance**: crisp headline, clear primary CTA (`Get Started`) + secondary (`Explore Events & Notes`), lightweight preview card, 3-item public nav. |
| **2. Authentication (`/auth`)** | Legacy `"NotesHub"` copy breaks trust; inputs lack visible `<label>` associations; password toggle/OAuth buttons lack accessible labels. | Unified `"Sign in to StudentHub"` split card with labeled fields, inline helper rules, accessible password toggle, clean Google/GitHub OAuth buttons, and clear error banner. |
| **3. Onboarding (`/onboarding`)** | Generic experience that dumps users onto an unfocused 26-widget dashboard. | 3-step lightweight setup: (1) College/Year/Branch, (2) Primary Goal (`Placements`, `Hackathons & Projects`, `Coursework`, `Campus Relocation`), (3) Interest tags -> personalizes Dashboard focus card ordering (skippable cleanly). |
| **4. First Landing (`/dashboard`)** | Competing visual widgets with equal priority (`26` components imported upfront). | Actionable **Command Center** anchored by one top **Next Action** card + 2-column prioritized workspace (`Today's Goals`, `Deadlines`, `Continue Activity`). |

---

## 3. Journey 2: Daily Learning & Exam Prep Loop (Aarav)

`Command Center -> Virtual Classroom / Notes Hub -> Study Group -> Quiz Arena`

1. **Entry:** Opens `/dashboard` -> **"Continue Learning"** card jumps straight to last opened **Note**, **Roadmap**, or upcoming **Virtual Classroom**.
2. **Classroom / Notes (`/classrooms`, `/notes`):**
   * *Current gap:* Network failures spin forever; batch upload dialogs use clickable `<div>` dropzones.
   * *Improved:* Skeleton state transitions within `<=3s` to either content or actionable Error/Retry state; keyboard-accessible file dropzone with clear size/type rules before upload.
3. **Reinforce (`/quizzes`, `/live-quiz`):** Context chip inside Study Group or Notes suggests related topic quiz; real-time join enters with explicit socket connection badge (`Connected` / `Reconnecting`).

---

## 4. Journey 3: Placement Preparation Loop (Meera)

`Placement Hub -> Aptitude / Coding OA -> Resume & ATS -> Mock Interview -> Application Tracker`

1. **Entry:** Selects **Career** pillar or `Cmd/Ctrl+K` -> `Placement Hub`.
2. **Skill & OA Check (`/placement`, `/oa-simulator`):**
   * Aptitude & MCQ assessments run full auto-scored flow with clear timer, question palette, and verified result breakdown.
   * **Honest Degradation for Coding OA:** Displays clear info banner (`"Coding Sandbox Unavailable: You can draft & save code locally; automated execution is disabled for security"`) instead of failing silently or faking execution scores.
3. **Resume & Feedback (`/resume-builder`):** Edits resume with clean form controls (`44px` mobile targets, labeled fields), checks ATS suggestions, exports clean PDF (`PDFRenderer` keeps document styling isolated from app dark mode), then deep-links directly into `/interview-prep` or `/mentors`.
4. **Track Progress (`/application-tracker`):** Updates application stages cleanly; note that `JobsPortal` (`/jobs`) is removed from primary flow while `/api/jobs` is unmounted.

---

## 5. Journey 4: Hackathon & Project Collaboration Loop

`Events -> Event Detail -> Team Hunt -> Team Chat / Innovation Hub`

1. **Discover (`/events`):**
   * *Current gap:* Mobile filter/toggle buttons are `35.6–38.25px`; mobile drawer clips/scrolls awkwardly; offline state fails silently.
   * *Improved:* Horizontal filter bar on desktop + sticky bottom-sheet/full-height filter drawer on mobile with explicit `Apply (N)` button and `>=44px` touch controls.
2. **Form a Team (`/events/:id` -> `/team-hunt`):** From Event Detail, a contextual `"Find or Form a Team"` CTA pre-filters `/team-hunt` to that hackathon. Skill gaps link directly to relevant Learning Resources or Skill Swap.
3. **Collaborate (`/team-hunt/:id`, `/innovation-hub`):** Socket-authenticated team chat and brainstorm rooms display live connection status without distracting continuous bounce/pulse badges.

---

## 6. Journey 5: Campus Relocation & Utility Loop (Rohan)

`College Insights -> Hostels / Room Rentals -> Roommate Finder -> Repair Services`

1. **Compare & Inspect (`/college-insights`, `/hostels`, `/room-rentals`):**
   * *Current gap:* Heavy `backdrop-blur` & `rounded-3xl` cards, missing `alt` attributes on hostel/rental preview images, hardcoded localhost media assumptions.
   * *Improved:* Crisp `1px`-bordered media cards with explicit verified badges (`Color + Icon + Text`), keyboard-accessible gallery modal (`Dialog`), verified `alt` descriptions, and clean empty states when filters match zero listings.
2. **Match Roommates (`/roommate-finder`):** Step-by-step compatibility quiz uses semantic `<button>`/`<fieldset>` radio cards (`>=44px` height, keyboard arrow-navigable) instead of clickable `<div>` blocks.

---

## 7. Cross-Journey Failure & Recovery Standards

Across **every** journey above:
* **No Silent Spinners:** All data hooks use explicit `isLoading | isError | isEmpty | ready` state machines.
* **No Phantom Actions:** Features lacking mounted backend routes (`Jobs`, `Recommendations`, `Certifications`, `Workshops`, `Push Subscriptions`) are never linked as active primary CTAs.
* **Session Expiry / Account Switch:** Protected routes redirect smoothly to `/auth?next=...`, clearing offline caches and queued mutations cleanly on logout/account switch (matching Phase 1 security hardening).
