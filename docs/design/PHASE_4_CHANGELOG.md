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
- `src/components/layout/AppShell.tsx` — Authenticated dual-context workspace shell (`AppShellContext`, collapsible desktop sidebar, `56px` sticky TopBar with breadcrumbs, mobile bottom utility bar, and email verification banner).
- `src/tests/shellNavigation.test.tsx` — `6` Vitest tests covering role filtering, disconnected route exclusion, breadcrumb/active matching, `PublicHeader` vs `AppShell`, `CommandPalette`, and `DashboardOverview` zero/error states.
- `docs/design/screenshots/phase4_*.png` — `8` verified screenshots (desktop public, light, dark, collapsed sidebar, command palette, tablet, mobile, mobile drawer).

## Modified Files
- `src/App.tsx` — Wrapped `<Routes>` in `<ShellRouterWrapper>`; removed duplicate `/repair` and `/recruiter/verify` routes.
- `src/components/layout/Header.tsx` — Refactored into `AppShell`-aware `PublicHeader` (`PUBLIC_NAV_GROUPS`, `Sheet` mobile drawer, `openCommandPalette()`, zero clickable search `<div>` items).
- `src/hooks/useAuth.tsx` — Calls `clearAllRecentModulesStorage()` inside `signOut()` so module history never leaks across accounts.
- `src/components/ui/sidebar.tsx` — Added `<SheetTitle className="sr-only">` and `aria-describedby={undefined}` to mobile `SheetContent`.
- `src/pages/Dashboard.tsx` — Replaced 23-item competing inner sidebar with URL-synced top section bar + `React.lazy` Suspense for secondary widgets (`192.31 kB` -> `34.96 kB` chunk), removed `/jobs` from quick links.
- `src/components/dashboard/DashboardOverview.tsx` — Implemented Command Center layout with profile completion, 4 live KPI cards, Continue/Quick Start, unified upcoming timeline, 3 real module snapshot cards, derived next-steps checklist, notifications, and conditional role portals; fixed `/team-hunt/create` link (`-> /team-hunt`).
- `src/components/dashboard/RoommatesDashboardWidget.tsx` & `src/pages/Search.tsx` — Updated broken `/roommates` links to `/roommate-finder`.
