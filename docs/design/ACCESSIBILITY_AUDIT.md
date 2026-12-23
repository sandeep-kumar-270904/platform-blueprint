# StudentHub — Accessibility & Usability Audit (WCAG 2.2 AA)

**Target Standard:** WCAG 2.2 Level AA  
**Scope:** Existing `src/` UI primitives, navigation shell, landing/auth flows, interactive dashboards, forms, modals, charts, and motion components  
**Audit Basis:** Static codebase scan (`580` `.ts`/`.tsx` files + `3` CSS files) and live browser inspection (`1280×800` desktop and `390×844` mobile on `http://localhost:8080`)

---

## 1. Executive Summary

StudentHub inherits strong foundational accessibility primitives from Radix UI / Shadcn (`53` UI primitives under `src/components/ui/`), including keyboard-roving tabs, focus-trapped `Dialog`/`Sheet` wrappers, and `Command` (`cmdk`). However, custom wrappers, navigation chrome, form implementations, media modals, and motion utilities frequently bypass or undermine those primitives.

Across the audited surface, **8 high-severity** and **5 medium-severity** WCAG 2.2 AA barriers were verified. The most severe issues affect **touch target sizes (2.5.8)**, **accessible names & labels (4.1.2 / 3.3.2 / 1.3.1)**, **keyboard operability of clickable `<div>` elements (2.1.1)**, **missing image `alt` text (1.1.1)**, **focus-visible suppression & custom pointer interference (2.4.7)**, and **incomplete `prefers-reduced-motion` support (2.3.3)**.

---

## 2. Category-by-Category WCAG 2.2 AA Review

### 2.1 Keyboard Navigation (2.1.1, 2.1.2, 2.4.3, 2.4.7)
* **Verified Failure — Clickable `<div>` Elements Without Keyboard Semantics (`37` occurrences):**  
  Static analysis flagged `37` non-semantic `<div>` containers with `onClick` handlers lacking `role="button"` / `tabIndex={0}` / `onKeyDown` (`Enter`/`Space`). Affected components include:
  * Shell & Search: `src/components/layout/Header.tsx`, `src/components/layout/NotificationBell.tsx`, `src/components/dashboard/NotificationCenter.tsx`, `src/components/search/UnifiedSearchBar.tsx`
  * Upload & Content Dialogs: `src/components/notes/BatchUploadDialog.tsx`, `src/components/notes/NoteUploadDialog.tsx`, `src/components/cover-letters/CoverLetterList.tsx`
  * Community & Creators: `src/components/colleges/CollegeQA.tsx`, `src/components/forum/PostItem.tsx`, `src/components/common/ImageGallery.tsx`, `src/components/common/RichComposer.tsx`, `src/components/creators/CreatorCard.tsx`, `src/components/calendar/CalendarView.tsx`
  * Accommodation & Roommates: `src/components/hostels/HostelFormModal.tsx`, `src/components/room-rentals/RoomRentalFormModal.tsx`, `src/components/roommates/RoommateProfileForm.tsx`, `src/components/roommates/RoommateProfileQuiz.tsx`
* **Verified Failure — Horizontal Clipping / Offscreen Focus Targets (`1280×800`):**  
  In `src/components/layout/Header.tsx`, adding the `238px` `"Search StudentHub..."` button on inner desktop pages causes horizontal overflow (`1280px` viewport), pushing the `"Sign In"` control to `x = 1349.5px`. On `/creators`, the `"For You"` tab text clips on the left (`"For Yo"`). Keyboard users tabbing to offscreen or horizontally clipped controls experience disorienting scroll jumps or obscured focus (WCAG 2.4.11 Focus Not Obscured).
* **Verified Gap — Skip Link Consistency:**  
  Ensure a consistent `<a href="#main-content" className="sr-only focus:not-sr-only ...">Skip to main content</a>` is rendered at the top of both public routes (`Header.tsx`) and authenticated `AppShell` routes before sidebar/topbar navigation.
* **Required Remediation:** Replace all `37` clickable `<div>` handlers with native `<button type="button">`, `<Link>`, or `<a href>` elements. Enforce `overflow-x: hidden` only after fixing root flex wrapping (`min-w-0`) so no focusable control moves off-viewport.

### 2.2 Screen-Reader Compatibility & Semantic HTML (1.3.1, 4.1.2, 4.1.3)
* **Verified Failure — Missing Alternative Text on `<img>` Elements (`1.1.1`):**  
  Static scan detected `<img>` elements without `alt` attributes in:
  * `src/components/hostels/HostelFormModal.tsx`
  * `src/components/repair/ProviderDetailsSheet.tsx`
  * `src/components/room-rentals/RoomRentalFormModal.tsx`
* **Verified Failure — Unlabeled Interactive Icon Controls (`4.1.2`):**  
  Live DOM audit on `390×844` mobile and `/auth` confirmed:
  * Mobile header icon buttons in `Header.tsx` lack `aria-label` (announced to screen readers only as empty `"button"`).
  * Password visibility toggle and OAuth provider buttons on `/auth` (`src/pages/Auth.tsx`) lack clear accessible labels, and email/password inputs reported empty programmatic `label: ""` during DOM inspection (relying on placeholder text instead of visible/associated `<label htmlFor>` elements).
* **Verified Failure — Brand & Landmark Drift:**  
  Live inspection on `/auth` observed legacy `"NotesHub"` copy instead of `"StudentHub"`, confusing screen-reader page titles and orientation (WCAG 2.4.2). Multiple pages also omit semantic `<main>`, `<nav aria-label="...">`, `<header>`, or single `<h1>` landmarks because `src/index.css` couples `<h1>` styling to an `80px` global Fraunces display rule, incentivizing developers to avoid `<h1>` on inner pages or use `<div className="text-2xl font-bold">`.
* **Verified Failure — Offline/API Failure Spinners Without Status Announcements (`4.1.3`):**  
  On `/classrooms`, `/creators`, `/events`, `/learning-resources`, and `/jobs`, API failures currently leave perpetual loading spinners or empty placeholders without `role="alert"` or `aria-live="polite"` error messages.
* **Required Remediation:**
  * Decouple typography classes from HTML heading tags (remove global `h1 { font-size: 80px }` from `src/index.css`) so every route uses a true single `<h1>` and strict `h1 -> h2 -> h3` hierarchy.
  * Require explicit `<label htmlFor>` (or `aria-labelledby`) on all inputs and explicit `aria-label` on all icon-only buttons.
  * Add meaningful `alt` text to user-uploaded hostel/rental/provider preview images (`alt={`Preview ${index + 1} for ${title}`}`) or `alt=""` when purely decorative.

### 2.3 Focus Management & Dialog Focus Trapping (2.4.3, 2.4.7, 2.4.11, 2.1.2)
* **Dialog / Sheet Focus Trapping:**  
  Shadcn/Radix `Dialog` and `Sheet` primitives provide built-in focus trapping, `Escape` dismissal, and trigger focus restoration—**when used properly**. Custom lightbox/gallery viewers (e.g., `ImageGallery.tsx`) or conditional backdrop `<div>` overlays must be migrated onto Radix `Dialog` so keyboard focus cannot escape behind the modal.
* **Focus Indicators (2.4.7 / 2.4.11):**
  * Use standardized focus ring token `--ring` (`2px solid` Cobalt `#2563EB` light / `#3B82F6` dark with `2px` offset: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`).
  * Ensure sticky headers and floating buttons (such as the landing page back-to-top button that overlapped `"Terms of Service"` in the live mobile footer audit) never obscure focused links (`scroll-padding-top: 72px` on `html` + safe bottom clearance).
* **Route & Command Palette Focus:**  
  When `Cmd/Ctrl+K` (`Command` dialog) opens or closes, Radix restores focus to the trigger. When navigating to a new route via sidebar or command palette, move focus cleanly to `#main-content` or page `<h1>` (via `tabIndex={-1}` on `<main>`) and announce navigation changes politely if needed.

### 2.4 Color Contrast & Visual Independence (1.4.1, 1.4.3, 1.4.11)
* **Verified Risks from Competing Theme Systems:**
  * `src/tokens.css` defines warm parchment/cover/ribbon tokens (`#EBE5DB`, `#2B1D14`, `#C89B3C`, `#7A2E22`) alongside `.dark` overrides (`#1c1917`, `#292524`), while `120` hardcoded hex values remain spread across components (`PDFRenderer.tsx`: 24, `AuthGenesisLab.tsx`: 16, `CreatorAnalytics.tsx`: 8, `components/creators/CreatorAnalytics.tsx`: 7, `AdminAnalyticsHub.tsx`: 6, `Auth.tsx`: 6, `CampusInsights.tsx`: 6).
  * `src/index.css` `.feature-grid .card` overrides ink colors directly, creating dark-mode inversion risks when combined with `backdrop-blur` (`64` occurrences) or translucent backgrounds.
* **Contrast Targets (Direction A: Focus Slate & Cobalt):**
  * Body text: `#0F172A` on `#FFFFFF`/`#F8FAFC` (>14:1, exceeds 4.5:1); dark mode `#F8FAFC` on `#0B0F17`/`#111827` (>15:1).
  * Muted secondary text: `#475569` on `#FFFFFF` (~7.5:1) and `#94A3B8` on `#111827` (~6.8:1) — avoid slate-400 (`#94A3B8`) on light backgrounds for small body copy where contrast drops below 4.5:1.
  * Borders & UI components (`1.4.11` >= 3:1): `#CBD5E1` for input borders on light `#FFFFFF` (~1.6:1 alone — pair with `#94A3B8` or `#64748B` input borders at rest, reserving `#E2E8F0` for non-interactive card dividers) and `#334155` in dark mode.
* **Color-Independent Status Indicators (1.4.1):**
  * Never indicate status (e.g., `Verified`, `Urgent`, `Deadline Passed`, `Coding OA Draft-Only`, `Online`, `Error`) via colored dot or text color alone.
  * Require **color + icon + explicit text label** (e.g., `[CheckCircle2] Verified`, `[AlertTriangle] Draft Only — Sandbox Disabled`, `[XCircle] Rejected`).

### 2.5 Touch Target Sizes & Mobile Usability (2.5.8 Target Size Minimum)
* **Verified Live Failures (`390×844` Mobile):**
  * `Header.tsx` mobile icon buttons measure `34×34px` and `38.25×38.25px`.
  * `/events` mobile filter triggers and grid/list view toggles measure `35.6px` to `38.25px`.
  * Mobile menu drawer applies `max-h-[80vh]` without clean inner scroll padding, clipping `"Roadmaps"` at `y = 755px`.
  * Back-to-top floating button overlaps footer `"Terms of Service"` link on mobile `/` (causing accidental activation).
* **Standards Target:**  
  While WCAG 2.2 AA 2.5.8 mandates `24×24px` minimum with spacing exceptions, StudentHub standardizes **all interactive touch targets on coarse pointers (`pointer: coarse` / `< 768px`) to at least `44×44px`** (`min-h-11 min-w-11` for icon buttons, `h-11` for inputs and filter pills), with minimum `8px` spacing between adjacent action buttons.

### 2.6 Reduced Motion & Pointer Ergonomics (2.3.3, 2.2.2)
* **Verified Gap — Incomplete `prefers-reduced-motion` Support (`9 / 32` Framer Motion files):**  
  Out of `32` files importing `framer-motion`, only `9` inspect `useReducedMotion()`. Specifically:
  * `src/components/animations/ParallaxSection.tsx` — ignores `useReducedMotion()`
  * `src/components/animations/ScrollReveal.tsx` — ignores `useReducedMotion()`
  * `src/components/animations/HeroOrbit.tsx` — continuous orbital motion, ignores `useReducedMotion()`
  * `src/components/ui/CustomCursor.tsx` — ignores `useReducedMotion()`, overlays pointer feedback, and inspects `getComputedStyle` on every `mousemove`
  * `src/pages/Index.tsx` — `1.2s` slow transitions, layout-shifting `flex: 3` hover expansion, and infinite 4s `boxShadow` pulse
  * `56` instances of `animate-bounce` / `animate-pulse` across the codebase (infinite motion in `DashboardOverview.tsx` `animate-ping`, etc.)
* **Required Remediation:**  
  Wrap the app root in `<MotionConfig reducedMotion="user">`, retire `CustomCursor.tsx` and infinite decorative pulses (`animate-bounce`, `HeroOrbit`, continuous shadow glow), and reserve `animate-pulse` strictly for loading skeletons (`aria-busy="true"`), stopping immediately when loaded or when reduced motion is enabled.

### 2.7 Form Validation, Error Announcements & Accessible Charts (3.3.1, 3.3.2, 3.3.3, 4.1.3, 1.1.1)
* **Forms (`Auth.tsx`, `HostelFormModal.tsx`, `RoomRentalFormModal.tsx`, `RoommateProfileForm.tsx`, Profile/Resume editors):**
  * Associate every field error via `aria-invalid={!!error}` and `aria-describedby={`${id}-error`}`.
  * Render field-level errors in text with an error icon (`AlertCircle`), not just a red border.
  * For submission summaries (e.g., failed login, registration mismatch, upload rejection), render an alert region (`role="alert"`) and move focus or announce clearly to screen readers.
  * Preserve user input on error; show explicit inline helper hints for password rules or file size/type limits before submission.
* **Accessible Charts (`chart.tsx`, `AdminAnalyticsHub.tsx`, `CreatorAnalytics.tsx`, `PlacementDashboard.tsx`):**
  * Wrap Recharts SVGs in `<figure>` with `aria-label` or `aria-labelledby` summary + concise `<figcaption>` trend takeaway.
  * Provide a keyboard-accessible `"View data table"` toggle (or visually hidden `sr-only` semantic `<table>` capped at summary series) so screen-reader users do not have to navigate opaque SVG paths.
  * Pair chart series colors with distinct stroke patterns (solid vs dashed) or data labels so colorblind users can distinguish lines/bars.

---

## 3. Prioritized Issue Matrix

| Priority | WCAG Criterion | Issue | Primary Affected Files | Target Fix Phase |
|---|---|---|---|---|
| **P0** | 4.1.2 / 3.3.2 | Unlabeled inputs & icon buttons on Auth & mobile Header; `"NotesHub"` title drift | `src/pages/Auth.tsx`, `src/components/layout/Header.tsx` | Phase 2A |
| **P0** | 2.1.1 / 4.1.2 | `37` clickable `<div>` handlers unreachable via keyboard | `Header.tsx`, `NotificationBell.tsx`, `PostItem.tsx`, `ImageGallery.tsx`, modals (`17` files) | Phase 2A |
| **P0** | 2.5.8 / 2.4.11 | `<44px` mobile touch targets (`34px`–`38.25px`), mobile menu cutoff (`y=755px`), back-to-top link overlap, `1280px` desktop horizontal overflow | `src/components/layout/Header.tsx`, `src/pages/Events.tsx`, `src/pages/Index.tsx`, `src/pages/Creators.tsx` | Phase 2A / 2B |
| **P1** | 1.1.1 | Missing `alt` attributes on `<img>` elements | `HostelFormModal.tsx`, `ProviderDetailsSheet.tsx`, `RoomRentalFormModal.tsx` | Phase 2A |
| **P1** | 1.3.1 / 2.4.6 | Global `h1 { 80px }` forces broken heading hierarchy; missing `<main>` / skip links | `src/index.css`, page components across `src/pages/` | Phase 2A / 2B |
| **P1** | 4.1.3 | Infinite loading spinners on API errors without `role="alert"` + Retry | `Classrooms.tsx`, `Creators.tsx`, `Events.tsx`, `LearningResources.tsx`, `JobsPortal.tsx` | Phase 2B |
| **P1** | 2.3.3 | `23/32` Framer Motion files & `56` pulse/bounce animations ignore `prefers-reduced-motion`; `CustomCursor` interferes globally | `ParallaxSection.tsx`, `ScrollReveal.tsx`, `HeroOrbit.tsx`, `CustomCursor.tsx`, `Index.tsx` | Phase 2A / 2C |
| **P2** | 1.4.3 / 1.4.11 | `120` hardcoded hex values + `.feature-grid .card` cause dark-mode contrast regressions | `PDFRenderer.tsx`, `AuthGenesisLab.tsx`, `CreatorAnalytics.tsx`, `AdminAnalyticsHub.tsx`, `index.css` | Phase 2A / 2D |
| **P2** | 1.1.1 / 1.4.1 | Recharts visualizations lack accessible data summaries/tables & pattern differentiation | `src/components/ui/chart.tsx`, `PlacementDashboard.tsx`, `AdminAnalyticsHub.tsx`, `CreatorAnalytics.tsx` | Phase 2D |

---

## 4. Automated & Manual Accessibility Verification Gate

Before any Phase 2 PR merges:
1. **`axe-core` / Playwright Accessibility Check:** Zero `critical` or `serious` violations on `/`, `/auth`, `/dashboard`, `/events`, `/classrooms`, `/placement-hub`, `/resumes`, `/hostels`, and `/settings` in both light and dark modes.
2. **Keyboard Walkthrough:** Complete login, command palette (`Ctrl/Cmd+K`) module navigation, event filtering, modal open/close, and form error correction using only `Tab`, `Shift+Tab`, `Enter`, `Space`, `Arrow` keys, and `Escape`.
3. **Mobile Target Audit (`390×844`):** Automated bounding-box assertion verifying interactive controls `>= 44×44px` (except inline prose links) and `document.documentElement.scrollWidth <= window.innerWidth`.
4. **Reduced-Motion Emulation:** Verify `emulateMedia({ reducedMotion: 'reduce' })` disables parallax, orbits, bounce, and multi-second transitions while preserving immediate visibility (`opacity: 1`).
