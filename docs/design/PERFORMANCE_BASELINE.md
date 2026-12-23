# StudentHub — Frontend Performance Baseline & Protection Plan

**Measurement Environment:** Vite v5.4.19 production build (`npm run build`), Service Worker via `vite-plugin-pwa` v1.3.0, and static codebase audit across `580` `.ts`/`.tsx` files.

---

## 1. Observed Production Build Baseline (`npm run build`)

* **Total Modules Transformed:** `4,735` modules (`16.70s` build time)
* **PWA Service Worker (`src/sw.ts`):** `96` modules -> `dist/sw.mjs` (`35.03 kB`), `dist/sw.js` precaching **`231` entries (`7,840.35 KiB`)**

### 1.1 Largest Output Bundles (>100 kB Uncompressed)

| Asset / Chunk | Uncompressed Size | Gzip Size | Root Cause & Optimization Opportunity |
|---|---|---|---|
| `react-pdf.browser` | **`1,457.01 kB`** | `488.99 kB` | Heavy PDF engine + worker precached eagerly into PWA bundle (`7.8 MB` precache total). Ensure lazy route-level + interaction-level loading (`NotePreviewer`, `ResumeEditorPage`) and exclude oversized PDF worker from eager SW precache. |
| `index` (main entry) | **`663.30 kB`** | `196.81 kB` | Over-bundled root dependencies: dual toast system (`Toaster` + `Sonner`), `CustomCursor`, eager global styles/utilities, and non-split layout/chart/animation helpers. **Target: `<= 350 kB` raw / `<= 115 kB` gzip.** |
| `vendor-charts` | **`409.85 kB`** | `110.21 kB` | Recharts library. Keep strictly lazy-loaded only on Analytics, PlacementDashboard, and Admin routes. |
| `html5-qrcode-scanner` | **`374.27 kB`** | `110.26 kB` | QR scanner loaded for check-in/live features; ensure dynamic `import()` inside scanner modal open handler rather than route entry. |
| `vendor-ui` | `335.45 kB` | `99.01 kB` | Radix UI primitives + icon sets (`lucide-react`). Audit barrel imports to preserve tree-shaking. |
| `PlacementDashboard` | **`268.75 kB`** | `65.96 kB` | Heavy placement tabs + charts bundled into single page chunk; lazy-split tab panels (`OA`, `Analytics`, `Schedule`). |
| `RoommateFind` | **`225.14 kB`** (+ `15.04 kB` CSS) | `63.08 kB` (+ `6.38 kB` CSS) | `20` roommate components + dedicated stylesheet (`RoommateFind.css`); lazy-split quiz & map/chat sub-views. |
| `index.css` | **`208.23 kB`** | `32.16 kB` | Bloated CSS rules (`src/index.css` 418 lines, competing `tokens.css`, custom keyframes, 88 files with scattered dark overrides). Consolidating tokens shrinks utility duplication. |
| `Dashboard` | **`192.31 kB`** | `43.65 kB` | `src/pages/Dashboard.tsx` eagerly imports **`26` widget components** even when user role/view doesn't display them. |

---

## 2. Runtime Rendering, Layout & Interaction Bottlenecks

| Bottleneck | Exact Source Location(s) | Measured / Observed Impact | Phase 2 Mitigation |
|---|---|---|---|
| **Global `mousemove` Style Recalculation** | `src/components/ui/CustomCursor.tsx` (mounted in `src/App.tsx`) | Calls `window.getComputedStyle(target)` on every pointer movement across the whole app, triggering forced style checks/compositing layers. | **Delete `CustomCursor.tsx`** and rely on native OS cursor + `:hover` / `:focus-visible`. |
| **Universal `*` CSS Transition** | `src/index.css` (`* { transition: background-color 0.3s ease-in-out, border-color 0.3s ease-in-out; }`) | Forces browser style engine to track color/border transitions across thousands of DOM nodes during scroll, filter updates, and dark-mode switches. | Remove `*` transition rule; apply transitions explicitly on interactive controls (`button`, `a`, `input`, interactive cards). |
| **Layout-Shifting Flex Hover** | `src/pages/Index.tsx` (`HowItWorksCard`: `flex: isHovered ? 3 : 1`) + `.card:hover { translateY(-4px) }` in `src/index.css` | Hovering triggers multi-sibling width reflow (`Layout` + `Paint`) and pushes neighbor cards. | Replace with fixed-grid cards + compositor-only `border-color` / subtle `opacity` state. |
| **Excessive GPU Layer / Backdrop Blurs** | **`64`** `backdrop-blur-*` usages (`Index.tsx`: 9, `CreatorCard.tsx`: 5, `MeetingRoom.tsx`: 5, `HostelCard.tsx`: 4, `RoomRentals.tsx`: 4) + `4s` infinite `boxShadow` pulse | Stacks dozens of expensive offscreen render passes (`backdrop-filter`) on low-end mobile GPUs and during long directory scrolls. | Replace card blurs with crisp opaque surface tokens (`--bg-surface`) + `1px` border. |
| **Dashboard Eager Graph** | `src/pages/Dashboard.tsx` (`26` static widget imports) | Parses & hydrates unnecessary role/module JS on every `/dashboard` visit. | Split role widgets (`HostAnalytics`, `CreatorDashboardWidget`, `MentorSessionManagement`) and heavy charts behind `React.lazy` + `Suspense`. |
| **Excessive SW Precache** | `vite-plugin-pwa` (`231` entries, `7,840.35 KiB`) | Slows first-visit background install bandwidth on mobile networks, competing with API calls and hero images. | Narrow `workbox.globPatterns` so heavy optional chunks (`react-pdf.browser`, `html5-qrcode-scanner`) cache on demand (`RuntimeCaching`) instead of install-time precache. |

---

## 3. Image & Asset Loading Strategy

* **Explicit Dimensions (`CLS = 0`):** Every card thumbnail (`EventCard`, `HostelCard`, `CreatorCard`, landing preview images like `hero_bg_v2.jpg` / `cta_bg_v2.jpg`) must specify explicit `aspect-ratio` (`aspect-[16/9]`, `aspect-[4/3]`, or `aspect-square`) + `width`/`height` attributes so layout never shifts while images decode.
* **Priority Loading:** Landing above-the-fold hero imagery uses `loading="eager"` + `fetchPriority="high"`; below-the-fold directory cards (`Events`, `Hostels`, `Creators`, `Notes`) use `loading="lazy"` + `decoding="async"`.
* **Normalized Media URLs:** Eliminate hardcoded `localhost` image prefixes across `HostelCard`, `HostelFormModal`, `RoomRentalFormModal`, etc. (use centralized environment-aware asset helper).

---

## 4. Performance Budgets (Post-Redesign Targets)

| Metric | Current Baseline | Phase 2 Target Budget |
|---|---|---|
| Main `index` JS chunk (gzip) | `196.81 kB` (`663.30 kB` raw) | **`<= 125 kB` gzip** (`<= 380 kB` raw) |
| Initial SW precache payload | `7,840.35 KiB` (`231` files) | **`<= 2,500 KiB`** (runtime-cache `react-pdf` & `qrcode`) |
| `Dashboard` route chunk (gzip) | `43.65 kB` (`192.31 kB` raw) | **`<= 25 kB` gzip** |
| Core Web Vitals (Local Lighthouse Desktop/Mobile) | Baseline audit pending post-cleanup | **LCP <= 2.5s**, **CLS <= 0.05**, **INP <= 200ms** |
| Horizontal Overflow (`scrollWidth - innerWidth`) | Failing (`1280px` desktop Header + `/creators`) | **`0px`** across `320px`, `390px`, `768px`, `1280px`, `1440px` |

---

## 5. Visual Regression & E2E Protection Protocol

1. **Automated Playwright Layout & A11y Checks (CI):**
   * Assert zero console errors & zero uncaught page errors across primary routes (`/`, `/auth`, `/dashboard`, `/events`, `/classrooms`, `/placement`, `/resumes`, `/hostels`).
   * Assert `scrollWidth <= innerWidth` at `390×844` and `1280×800`.
   * Run `@axe-core/playwright` on light + dark modes and fail on any `serious` or `critical` violation.
   * Assert interactive touch targets `>= 44×44px` on mobile viewport tests.
2. **Visual Snapshot Regression (Deterministic Masks):**
   * Capture baseline screenshots of static shell chrome (`PublicShell`, `AppShell` expanded & collapsed, `Auth`, `Events` list + drawer, `Command Center` skeleton & populated view) under `prefers-reduced-motion: reduce` so animations never introduce snapshot flakiness.
3. **E2E Functional Non-Regression (`cypress/` + `vitest`):**
   * Run existing Vitest suite (`NotificationBell`, `authStateCleanup`) + expand tests for `AppShell` keyboard navigation (`Cmd+K`), Error/Retry state recovery, and `Auth` form validation before merging each Phase 2 milestone.
