# StudentHub — UI/UX Transformation Acceptance Criteria

All Phase 2 implementation work must satisfy these objective, verifiable pass/fail criteria before final sign-off.

---

## 1. Visual Design & System Integrity
- [ ] **Single Semantic Token Layer:** `src/tokens.css`, `src/index.css`, and `tailwind.config.ts` reflect Direction A (*Focus Slate & Cobalt*) cleanly for light (`#F8FAFC`/`#FFFFFF`) and dark (`#0B0F17`/`#111827`) themes with zero `"NotesHub"` branding anywhere in UI/copy.
- [ ] **Zero Hardcoded UI Hex Debt:** `0` non-document hardcoded hex literals outside isolated `.pdf-print-sheet` (`PDFRenderer.tsx`) and intentional brand SVG marks (down from `120`).
- [ ] **No Decorative Bloat:** `backdrop-blur-*` reduced from `64` to intentional overlay contexts only (`<= 6`); decorative `bg-gradient-*` card backgrounds eliminated (`65 -> <= 5` intentional hero/media accents); `rounded-3xl` card bloat retired (`<= 12px` card max).
- [ ] **Decoupled Typography:** `h1 { 80px }`, `h2 { 44px }`, and `p { 17px }` global CSS resets removed from `src/index.css`; every route renders one semantic `<h1>` in proper heading sequence.

---

## 2. Navigation & Application Shell
- [ ] **Zero Horizontal Overflow (`1280×800` & `390×844`):** `document.documentElement.scrollWidth <= window.innerWidth` across `/`, `/auth`, `/dashboard`, `/events`, `/creators`, `/classrooms`, `/placement`, `/resumes`, `/hostels`, and `/settings`. `"Sign In"` and `/creators` `"For You"` tab render 100% unclipped.
- [ ] **Consolidated Shell Chrome:** `PublicShell` displays max `4` top links + auth controls; authenticated workspace uses collapsible `AppShell` (`248px` / `64px`) with `5` goal pillars, breadcrumbs, `Recently Visited`, and mobile `4`-tab bottom bar + non-clipped `Sheet` menu.
- [ ] **Command Palette & Single Notification Center:** `Cmd/Ctrl+K` opens global route/action search cleanly from any authenticated page; only **1** `NotificationBell` component and **1** toast system (`Sonner`) exist in runtime.

---

## 3. Dashboard & Module Honest Behavior
- [ ] **Prioritized Command Center (`/dashboard`):** Displays `Continue Activity`, `Deadlines & Schedule`, `Active Collaboration`, and `Readiness Checklist` backed exclusively by real API/session state—zero mocked statistics or dummy counts.
- [ ] **Honest Error & Missing-Feature States:** Every API-driven page (`/events`, `/classrooms`, `/creators`, `/learning-resources`, `/hostels`, `/repair`) replaces infinite spinners with an `EmptyState` error alert + working `Retry` button on failure.
- [ ] **Respect Backend Boundaries:** Coding OA displays `"Draft Mode Only — Remote Execution Disabled"`; unmounted modules (`Jobs`, `Recommendations`, `Certifications`, `Workshops`, `Payments`, `Push`, `Classes`, `QuizAssignments`) are neither linked in primary navigation nor backed by fake client responses.

---

## 4. Accessibility (WCAG 2.2 AA)
- [ ] **`axe-core` Clean Pass:** `0` critical or serious violations on primary routes in both light and dark modes.
- [ ] **Keyboard Operability:** `0` clickable `<div>` handlers (`37 -> 0`); `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, and `Arrow` keys operate all menus, modals (`ImageGallery` included), upload dropzones, quiz options, and roommate quiz steps.
- [ ] **Programmatic Labels & Alt Text:** Every form input has associated `<label htmlFor>` + `aria-describedby` error linking; every icon-only button has `aria-label`; `0` `<img>` elements without `alt` (`3 -> 0`).
- [ ] **Touch Targets & Overlay Safety (`390×844`):** Every interactive mobile control (header icons, `/events` filter/view toggles, quiz answers, modal close buttons) measures `>= 44×44px`; back-to-top or floating controls never overlap footer links.
- [ ] **Color Independence & Chart Accessibility:** Status badges always combine color + icon + text; Recharts views include `<figure>` summary labels and keyboard-accessible data-table alternatives.

---

## 5. Animation & Performance
- [ ] **Motion Safety:** `CustomCursor.tsx`, `HeroOrbit.tsx`, `ParallaxSection.tsx`, `Index.tsx` slow `1.2s`/reflow/glow animations, and decorative `animate-ping`/`animate-bounce` dots are retired; `<MotionConfig reducedMotion="user">` + CSS `prefers-reduced-motion` pass emulation checks with all content immediately legible (`opacity: 1`).
- [ ] **Bundle & SW Hygiene:** `Dashboard.tsx` lazy-loads heavy/role-gated widgets; `react-pdf.browser`, `html5-qrcode-scanner`, and `vendor-charts` load strictly on demand; main `index` JS chunk `<= 125 kB` gzip (`380 kB` raw) and initial SW precache `<= 2,500 KiB`.

---

## 6. Build & Non-Regression Gates
- [ ] `npm run build` and `npx tsc --noEmit` succeed with `0` errors.
- [ ] Existing Vitest unit tests (`authStateCleanup`, `NotificationBell`, etc.) and Cypress/Playwright E2E flows pass with **0** backend schema, auth, or security-hardening regressions.
