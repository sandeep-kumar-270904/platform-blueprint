# StudentHub — Phase 4 Changelog

**Branch:** `ui-ux/phase-1-design-proposal`  
**Rollback Tag:** `phase-4-rollback-checkpoint`

---

## Created Files
- `src/config/navigation.ts` — Centralized route registry (`APP_NAV_GROUPS`, `QUICK_JUMP_SUBROUTES`, `PUBLIC_NAV_GROUPS`), role/permission predicates (`isAdminUser`, `isHostUser`, `isRecruiterUser`, `getAuthorizedNavGroups`), active route matching, breadcrumb resolver, and `isStandaloneRoute`.
- `src/hooks/useThemeToggle.ts` — Shared light/dark theme hook synced with `.dark` class, `colorScheme`, and `localStorage.getItem("theme")`.
- `src/hooks/useRecentModules.ts` — User-scoped recently visited module tracker (`MAX_RECENT = 3`) + `clearAllRecentModulesStorage()` sign-out cleanup helper.
- `src/hooks/useCommandCenterData.ts` — Live multi-endpoint aggregator (`/api/learning-progress`, `/api/dashboard/placement-summary`, `/api/dashboard/upcoming-sessions`, `/api/users/me/events/registered`, `/api/mentors/bookings/me`, `/api/resumes`, `/api/notifications`) using `Promise.allSettled`.
- `src/components/layout/CommandPalette.tsx` — Global `Cmd/Ctrl + K` search & jump palette atop `command.tsx` with debounced `/api/search` results and recent modules.
- `src/components/layout/AppShell.tsx` — Top-Nav-first `ShellRouterWrapper` exposing `openCommandPalette()`, global `CommandPalette`, `#main-content`, and `useRecentModules` tracking without hiding `<Header />`.
- `src/tests/shellNavigation.test.tsx` — `6` Vitest tests covering role filtering, disconnected route exclusion, route context matching, unified Top Nav preservation, `CommandPalette`, and `DashboardOverview` zero/error states.
- `docs/design/screenshots/phase4_topnav_*.png` — Verified desktop (light/dark), tablet, and mobile drawer screenshots of the restored Top Nav shell.

## Modified Files
- `src/App.tsx` — Wrapped `<Routes>` in `<ShellRouterWrapper>`; removed duplicate `/repair` and `/recruiter/verify` routes.
- `src/components/layout/Header.tsx` — Unified sticky Top Navigation Bar (`Dashboard`, `Learning`, `Career`, `Community`, `Services`, `Search... Ctrl K`, Theme toggle, `NotificationBell`, role-gated User Account `DropdownMenu`, and accessible mobile `Sheet` drawer).
- `src/hooks/useAuth.tsx` — Calls `clearAllRecentModulesStorage()` inside `signOut()` so module history never leaks across accounts.
- `src/components/ui/sidebar.tsx` — Added `<SheetTitle className="sr-only">` and `aria-describedby={undefined}` to mobile `SheetContent`.
- `src/pages/Dashboard.tsx` — Replaced 23-item competing inner sidebar with URL-synced top section bar + `React.lazy` Suspense for secondary widgets (`192.31 kB` -> `35.04 kB` chunk), removed `/jobs` from quick links.
- `src/components/dashboard/DashboardOverview.tsx` — Implemented Command Center layout with profile completion, 4 live KPI cards, Continue/Quick Start, unified upcoming timeline, 3 real module snapshot cards, derived next-steps checklist, notifications, and conditional role portals; fixed `/team-hunt/create` link (`-> /team-hunt`).
- `src/components/dashboard/RoommatesDashboardWidget.tsx` & `src/pages/Search.tsx` — Updated broken `/roommates` links to `/roommate-finder`.
