# StudentHub — Existing Component Inventory

**Scope:** `src/components/ui/` (`53` primitives), feature component directories (`35` subdirectories), `src/pages/` (`162` routed `<Route>` paths + `16` unrouted pages), hooks, and stylesheets  
**Goal:** Identify reusable assets, redundant duplicates, anti-patterns, and consolidation targets before Phase 2 implementation.

---

## 1. UI Primitive Inventory (`src/components/ui/` — 53 Files)

StudentHub already has a comprehensive Shadcn/Radix primitive layer. **Do not introduce another component library** (no MUI, Chakra, or AntD).

| Category | Existing Primitives | Audit Status & Required Evolution |
|---|---|---|
| **Actions & Inputs** | `button.tsx`, `icon-button.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `checkbox.tsx`, `radio-group.tsx`, `switch.tsx`, `slider.tsx`, `toggle.tsx`, `toggle-group.tsx`, `input-otp.tsx`, `label.tsx`, `form.tsx` | Consolidate `icon-button.tsx` + `button.tsx` (`size="icon"`), add mandatory `aria-label` prop typing on icon buttons, standardize `min-h-11` mobile touch mode & `disabled`/`loading` spinner prop. |
| **Layout & Containers** | `card.tsx`, `separator.tsx`, `scroll-area.tsx`, `resizable.tsx`, `aspect-ratio.tsx`, `sidebar.tsx` | Remove global `.card` hover lift from `src/index.css`; add clean `interactive` variant to `card.tsx`; use `sidebar.tsx` as base for authenticated `AppShell`. |
| **Overlays & Menus** | `dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`, `drawer.tsx`, `popover.tsx`, `hover-card.tsx`, `dropdown-menu.tsx`, `context-menu.tsx`, `menubar.tsx`, `navigation-menu.tsx`, `tooltip.tsx`, `command.tsx` | Leverage `command.tsx` (`cmdk`) for global `Cmd/Ctrl+K` palette; migrate custom modal backdrops/lightbox (`ImageGallery.tsx`) onto `dialog.tsx`. |
| **Data & Feedback** | `table.tsx`, `tabs.tsx`, `badge.tsx`, `avatar.tsx`, `progress.tsx`, `chart.tsx`, `calendar.tsx`, `carousel.tsx`, `pagination.tsx`, `breadcrumb.tsx`, `accordion.tsx`, `collapsible.tsx`, `alert.tsx`, `skeleton.tsx`, `EmptyState.tsx` | Standardize `<EmptyState>` with explicit `error` + `onRetry` variant; wrap `chart.tsx` with semantic palette + `<figure>`/`<table>` accessibility wrapper; remove `5` hardcoded hex values in `chart.tsx`. |
| **Notifications** | `toast.tsx`, `toaster.tsx`, `use-toast.ts`, `sonner.tsx` | **Duplicate system:** Both `<Toaster />` and `<Sonner />` mount in `App.tsx`. Standardize on `sonner.tsx` and deprecate `toast.tsx`/`toaster.tsx`. |
| **Custom / Legacy Special Components** | `AuthGenesisLab.tsx` (`16` hex literals, `3` gradients), `CustomCursor.tsx` | **Retire `CustomCursor.tsx`** (performance + a11y harm). Refactor or remove `AuthGenesisLab.tsx` decorative chrome in favor of clean Auth layout. |

---

## 2. Feature Component Folders (`35` Folders Across Domain Modules)

Counts below come directly from `ui_audit.json`:

| Folder | Component Count | Key Reusable Assets | Identified Anti-Patterns / Consolidation Needs |
|---|---|---|---|
| `dashboard` | `35` | `DashboardOverview.tsx`, `SyncStatusIndicator.tsx`, widget grid cards | `26` widgets eagerly imported in `Dashboard.tsx`; repeated status pulse dots (`animate-ping`/`animate-pulse`). |
| `resume` | `26` | `PDFRenderer.tsx`, `ATSScoreChecker.tsx`, `ResumeManager.tsx`, `CoverLetterList.tsx` | `PDFRenderer.tsx` has `24` hardcoded hexes (acceptable for PDF export themes, isolate from app UI tokens); `CoverLetterList.tsx` has clickable `<div>`; `ATSScoreChecker`/`CompanyResumeTips`/`ResumeManager` use relative `/api` fetch calls. |
| `placement` | `24` | `OASimulationTab.tsx`, `UnifiedSearchBar.tsx`, `PlacementNotificationBell.tsx`, `CommunicationLessons.tsx` | `4` gradients in `PlacementDashboard.tsx`; `4` clickable `<div>` instances; hardcoded localhost in `OASimulationTab.tsx`; duplicates main `NotificationBell`. |
| `roommates` | `20` | `RoommateProfileForm.tsx`, `RoommateProfileQuiz.tsx` | `RoommateFind` bundle is `225.14 kB` (`+15.04 kB` CSS); clickable `<div>`s in form & quiz options. |
| `colleges` | `17` | `CollegeCard.tsx`, `CollegeQA.tsx`, `CollegeRecommenderDialog.tsx`, `RealityCheck.tsx`, `CollegeAlumniDirectory.tsx` | Mixed blur/gradients; clickable `<div>` in `CollegeQA.tsx`. |
| `admin` | `13` | `AdminAnalyticsHub.tsx`, `AdminModerationQueue.tsx`, `AdminAlumniVerification.tsx`, `AdminDatabaseExplorer.tsx` | `6` hardcoded hexes in `AdminAnalyticsHub.tsx`; `7` files with `animate-bounce`/`animate-pulse` dots. |
| `notes` | `12` | `NoteUploadDialog`, `TopContributors`, `NotesFilterBar`, `NoteRating`, `NoteComments` | Duplicate/sibling `NoteUploadDialog.tsx` & `BatchUploadDialog.tsx` in root `components/` too (clean up structure). |
| `repair` | `12` | `ProviderDetailsSheet.tsx` | `mockRepairData.ts` fallback in `Repair.tsx`; missing `alt` + clickable `<div>` in `ProviderDetailsSheet.tsx`. |
| `innovation` | `11` | `BrainstormRooms.tsx`, `IdeaLiveChat.tsx`, `PresenceIndicator.tsx`, `TeamChat.tsx` | `4` files with continuous `animate-pulse`/`bounce` presence effects. |
| `room-rentals` | `10` | `RoomRentalFormModal.tsx` | Missing `img` `alt`, clickable `<div>`, hardcoded localhost URLs, `4` backdrop-blurs in `RoomRentals.tsx`. |
| `hostels` | `9` | `HostelCard.tsx`, `HostelFormModal.tsx`, `HostelDetailModal.tsx`, `HostelsMapView.tsx`, `EmbeddedMap.tsx` | Hardcoded localhost in `5` files; missing `alt` & clickable `<div>` in `HostelFormModal.tsx`; `rounded-3xl` + `blur` overuse. |
| `creators` | `9` | `CreatorCard.tsx`, `CreatorDetailModal.tsx`, `CreatorAnalytics.tsx` | `5` backdrop blurs in `CreatorCard.tsx`; `7`+`8` hex literals across two `CreatorAnalytics.tsx` files (`pages/` vs `components/`). |
| `community` & `community-feed` | `6` + `5` | `PostItem.tsx`, `ImageGallery.tsx`, `RichComposer.tsx` | Clickable `<div>`s across all three core interaction components. |
| `learning-resources` | `6` | `OpportunityMappingCard.tsx` | `OpportunityMappingCard` links toward disconnected Jobs module; missing retry error UI. |
| `events`, `team`, `study-groups` | `5`, `5`, `4` | `EventCard.tsx`, `CalendarView.tsx`, `SkillGapAdvisorPanel.tsx` | `CalendarView.tsx` combines `rounded-3xl`, `backdrop-blur`, and clickable `<div>`; `SkillGapAdvisorPanel.tsx` has `5` gradients. |
| `layout` | `5` | `Header.tsx`, `MaintenanceMode.tsx` | Desktop `1280px` horizontal overflow; mobile `<44px` icons without `aria-label`; lacks dedicated `AppShell` sidebar layout. |
| `notifications` | `2` | `NotificationBell.tsx` | Duplicates `components/NotificationCenter.tsx` and `components/placement/PlacementNotificationBell.tsx`. Consolidate into **one** `NotificationBell` component! |
| `animations` | `4` | `ParallaxSection.tsx`, `ScrollReveal.tsx`, `HeroOrbit.tsx`, `PageTransition` | First 3 ignore `useReducedMotion()`; replace with centralized motion presets (`src/lib/motion.ts`). |
| Root `.` + remaining (`auth`, `alumni`, `classroom`, `mentor`, `mentors`, `news`, `portfolio`, `quiz`, `quizzes`, `skill-swap`, `virtual-classroom*`) | `36` | `IntroSequence.tsx`, `MeetingSidebar.tsx`, `CirclesView.tsx` | Standardize modal/upload/chat components on shared `EmptyState`, `StatusBadge`, `MediaUploader`, and `ChatThread` primitives. |

---

## 3. High-ROI Component Consolidations for Phase 2

1. **Unify Notification Components (3 -> 1):** Merge `NotificationCenter.tsx`, `notifications/NotificationBell.tsx`, and `placement/PlacementNotificationBell.tsx` into one parameterized `NotificationPopover` wired to `/api/notifications`.
2. **Unify Search Bars (3 -> 1 + Palette):** Merge `Header.tsx` search trigger, `Search.tsx`, and `placement/UnifiedSearchBar.tsx` into `GlobalCommandPalette` (`Cmd/Ctrl+K`) + reusable `ModuleSearchInput`.
3. **Unify Loading/Empty/Error States (`1` Shared Pattern):** Extend `src/components/ui/EmptyState.tsx` to handle `variant="empty" | "error" | "offline" | "no-results"` with optional `onRetry`, eliminating silent infinite spinners across `/events`, `/classrooms`, `/creators`, `/learning-resources`, and `/jobs`.
4. **Unify Toast System (2 -> 1):** Remove `toaster.tsx`/`toast.tsx` mounting from `App.tsx`, route all notifications through `sonner`.
5. **Eliminate Duplicate File Variants:** Reconcile `CreatorAnalytics.tsx` (`src/pages/` vs `src/components/creators/`) and `NoteUploadDialog` / `BatchUploadDialog` placement and styles.
6. **Build Shared `StatusBadge` & `PageHeader`:** Replace `56` ad-hoc pulse dots and inconsistent per-page heading styles with `<PageHeader title subtitle breadcrumbs actions />` and `<StatusBadge status icon label />`.
