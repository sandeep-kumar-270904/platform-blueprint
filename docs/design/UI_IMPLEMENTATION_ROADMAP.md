# StudentHub — Phased UI/UX Implementation Roadmap

**Execution Principle:** Roll out changes in **5 incremental, non-breaking milestones** starting in Phase 2. Every milestone keeps existing backend APIs, database schemas, authentication/socket security hardening, and working URL routes intact, and passes build + automated tests before proceeding.

---

## Milestone 2A: Design Tokens, CSS Hygiene, Motion Guardrails & P0 Accessibility Fixes
*Lowest risk, highest immediate usability & security/a11y payoff.*

1. **Consolidate Tokens & Stylesheets (`src/tokens.css`, `src/index.css`, `tailwind.config.ts`):**
   * Implement **Direction A ("Focus Slate & Cobalt")** semantic tokens for light & dark themes.
   * Remove legacy parchment/NotesHub variables, global `h1 { 80px }` / `h2 { 44px }` / `p { 17px }` tag selectors, universal `* { transition: ... }`, `.card:hover { translateY(-4px) }`, `.feature-grid .card` ink overrides, and `.container { max-width: 100% !important; }`.
   * Migrate top hardcoded hex offenders (`AuthGenesisLab.tsx`, `CreatorAnalytics.tsx` pair, `AdminAnalyticsHub.tsx`, `Auth.tsx`, `CampusInsights.tsx`, `chart.tsx`, `SecuritySettings.tsx`, `ResetPassword.tsx`) onto CSS variables (keeping `.pdf-print-sheet` isolated in `PDFRenderer.tsx`).
2. **Motion & Cursor Cleanup (`src/App.tsx`, `src/lib/motion.ts`, `src/components/animations/`):**
   * Delete `CustomCursor.tsx` from `App.tsx` and codebase.
   * Wrap app root in `<MotionConfig reducedMotion="user">` and add `@media (prefers-reduced-motion: reduce)` CSS guardrail.
   * Fix `ParallaxSection.tsx`, `ScrollReveal.tsx`, and retire `HeroOrbit.tsx`. Remove decorative `animate-ping`/`animate-bounce` from static status dots.
3. **Unify Toasts & Core Primitives (`src/components/ui/`):**
   * Retire duplicate `Toaster` mount in `App.tsx` (standardize on `Sonner`).
   * Extend `EmptyState.tsx` with `error` / `offline` / `no-results` + `onRetry`.
   * Build `<PageHeader>` and `<StatusBadge>` (color + icon + text).
4. **P0 Accessibility Repairs:**
   * Fix `"NotesHub"` -> `"StudentHub"`, programmatic `<label htmlFor>`, and unlabeled OAuth/password-toggle controls in `src/pages/Auth.tsx`.
   * Add missing `alt` attributes in `HostelFormModal.tsx`, `ProviderDetailsSheet.tsx`, `RoomRentalFormModal.tsx`.
   * Convert the `37` clickable `<div>` elements (starting with `Header`, `NotificationBell`, `PostItem`, `ImageGallery`, `BatchUploadDialog`, `NoteUploadDialog`, `CoverLetterList`, `RoommateProfileQuiz`) to `<button>` / Radix primitives.
   * Enforce `>= 44×44px` touch targets on coarse mobile controls.

---

## Milestone 2B: Navigation Shells, Route Hygiene & Error-State Recovery
*Eliminates `1280px` overflow, mobile drawer cutoff, notification duplication, and infinite offline spinners.*

1. **Public & Authenticated Shells (`src/components/layout/`):**
   * Trim `PublicShell` (`Header.tsx`) to `4` top categories + Search + `Sign In`/`Get Started`, fixing `1280×800` horizontal overflow and full-height mobile `Sheet` drawer cutoff (`max-h-[80vh]`). Fix UTF-8 footer mojibake and back-to-top link overlap.
   * Implement `AppShell` atop `src/components/ui/sidebar.tsx` (`248px` collapsible to `64px`, `5` goal pillars, `Recently Visited`, contextual breadcrumbs, mobile `4`-tab bottom bar + `More` sheet).
   * Wire unified `GlobalCommandPalette` (`Cmd/Ctrl+K`) using `command.tsx`.
   * Consolidate `NotificationCenter`, `notifications/NotificationBell`, and `placement/PlacementNotificationBell` into one `NotificationPopover`.
2. **Route Hygiene (`src/App.tsx`):**
   * Remove duplicate `/repair` route (`L357`).
   * Re-order `path="*"` below valid active routes (while keeping unmounted modules gated/disabled per Phase 1 audit).
   * Remove `/jobs` from primary navigation menus while `/api/jobs` remains absent (show honest unavailable notice on direct visit).
3. **Standardize API Error / Retry States Across Primary Modules:**
   * Wire `EmptyState` + `Retry` across `/events`, `/classrooms`, `/creators`, `/learning-resources`, `/jobs`, and `/repair` (removing silent infinite spinners and unflagged mock fallbacks).

---

## Milestone 2C: Landing Hero, Auth Polish & Student Command Center Dashboard
*Transforms first impression and daily student home without touching backend schemas.*

1. **Landing Page Redesign (`src/pages/Index.tsx`):**
   * Remove `backdrop-blur` (`9`), gradients (`7`), `1.2s` slow transitions, `flex: 3` card hover reflow, and 4s glow loop.
   * Mobile-first `order-1` headline + CTA above the fold.
2. **Command Center Dashboard (`src/pages/Dashboard.tsx` & `src/components/dashboard/`):**
   * Replace `26` eager widget imports & `23`-item secondary sidebar with the `8+4` **Command Center** (`Continue Activity`, `Deadlines & Schedule`, `Active Teams/Groups`, `Daily Readiness Checklist`, `Upcoming Opportunities & Mentors`).
   * Lazy-load role-specific banners (`Host`, `Creator`, `Teacher/Mentor`).
   * Ensure zero fabricated telemetry when counts are zero.

---

## Milestone 2D: Career, Learning & Arena Modules + Bundle Splitting
*Brings dense study/career workflows onto the unified design system and cuts bundle weight.*

1. **Placement Hub, OA Simulator & DSA/Interview Prep:**
   * Strip gradients & duplicate notification bells; display prominent `"Draft Mode Only — Remote Code Execution Disabled"` banner on Coding OA.
   * Fix relative `/api` fetch base URLs in `ATSScoreChecker`, `CompanyResumeTips`, `ResumeManager`, and hardcoded localhost URLs in `OASimulationTab`/`Assessments`.
   * Replace client mock impersonation in `MockInterviews` with clear rehearsal labeling.
2. **Resume & Portfolio Suite:**
   * Isolate `.pdf-print-sheet` in `PDFRenderer.tsx` from dark mode; add mobile `[Edit | Preview]` toggle; gate unmounted `Recommendations` / `Certifications` / `Workshops` / `Developer API` surfaces cleanly until backend routers mount.
3. **Classrooms, Notes, Roadmaps & Quiz Arena:**
   * Keyboard-accessible file uploaders, semantic `48px` mobile quiz answer buttons, explicit `StatusBadge` labels (no color-only scores).
4. **Bundle Optimization (`vite.config.ts` & `src/sw.ts`):**
   * Code-split `react-pdf.browser`, `html5-qrcode-scanner`, and Recharts (`vendor-charts`); move oversized workers to PWA runtime caching rather than `7.8 MB` upfront precache.

---

## Milestone 2E: Community, Campus Utilities, Admin & Automated Regression Gates
*Completes module parity and locks in quality with CI checks.*

1. **Creators, Community, Innovation & Mentorship:**
   * Fix `/creators` `"For You"` tab clipping (`1280px`), consolidate duplicate `CreatorAnalytics.tsx`, convert `ImageGallery` to Radix `Dialog`, eliminate `backdrop-blur` (`5`) in `CreatorCard` and continuous pulses in `BrainstormRooms`/`PresenceIndicator`.
2. **Colleges, Hostels, Room Rentals, Roommates & Repair:**
   * Fix hardcoded localhost URLs (`8` files), `44px` quiz cards in `RoommateProfileQuiz`, `rounded-3xl` + `backdrop-blur` cleanup, accessible comparison tables, and chart data-table fallbacks in `CampusInsights` / `AdminAnalyticsHub`.
3. **CI Verification Suite:**
   * Add Playwright E2E checks for `0px` horizontal overflow (`390×844` & `1280×800`), `axe-core` AA gate, `44×44px` mobile targets, `prefers-reduced-motion` emulation, and visual regression snapshots.

---

## Branch & Rollback Strategy
* Execute each milestone (`2A`..`2E`) in focused PRs from `ui-ux/phase-1-design-proposal` (or chained milestone branches `ui-ux/phase-2a-tokens-a11y`, etc.) after owner approval of this Phase 1 proposal.
* Do **not** mix backend API changes or module restorations into UI milestone PRs—any missing backend capability (`recent-activity`, `/api/jobs`, `recommendations`, etc.) stays a separate backend decision.
