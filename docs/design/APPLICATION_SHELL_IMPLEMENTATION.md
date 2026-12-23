# StudentHub — Application Shell Implementation (Phase 4)

**Implemented Files:**
- [src/components/layout/AppShell.tsx](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/layout/AppShell.tsx)
- [src/components/layout/Header.tsx](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/layout/Header.tsx)
- [src/components/layout/CommandPalette.tsx](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/layout/CommandPalette.tsx)
- [src/config/navigation.ts](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/config/navigation.ts)
- [src/hooks/useThemeToggle.ts](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/hooks/useThemeToggle.ts)
- [src/components/ui/sidebar.tsx](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/sidebar.tsx)
- [src/App.tsx](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/App.tsx)

---

## 1. Dual-Context Router Shell Architecture

`ShellRouterWrapper` in `AppShell.tsx` wraps React Router `<Routes>` inside `App.tsx` and switches automatically between two cohesive shell modes without requiring edits across all 125+ page files that import `<Header />`:

| Condition | Active Shell Mode | Rendered Chrome | Behavior of `<Header />` |
|---|---|---|---|
| `user !== null` AND `!isStandaloneRoute(pathname)` | **`AppShell` (Authenticated Workspace)** | Collapsible left `Sidebar` (`AppSidebarInner`), `56px` sticky `WorkspaceTopBar`, `NotificationBell`, `CommandPalette` (`Ctrl+K`), Account Menu, and Mobile Bottom Utility Bar (`<768px`) | Returns `null` via `useAppShell().insideAppShell` so workspace pages never render duplicate headers |
| `user === null` OR `isStandaloneRoute(pathname)` | **`PublicShell` / Standalone Focus** | Renders `<Header />` (`PUBLIC_NAV_GROUPS` — 4 pillars, Search `Ctrl+K`, Theme Toggle, `Sign In` / `Get Started`, full-height mobile `Sheet` drawer) | Renders public header bar on `/`, public browse routes, or standalone rooms |

### Standalone Routes Excluded from Sidebar Intrusion
Defined in `isStandaloneRoute()` inside `src/config/navigation.ts`:
- Marketing & legal: `/`, `/privacy`, `/terms`, `/invite/*`, `/claim-alumni`
- Auth & onboarding: `/auth`, `/forgot-password`, `/reset-password`, `/verify-email`, `/onboarding`
- Distraction-free interactive rooms / exams: `/classroom/*`, `/video/*`, `/live/*`, `/gd-live/*`, `/quizzes/:id/take`, `/placement/oa/simulate/*`
- External shared public documents: `/portfolio/*`, `/resume/shared/*`, `/public/*`

---

## 2. Workspace Layout Regions (`AppShell`)

1. **Desktop Collapsible Left Sidebar (`AppSidebarInner`)**
   - Built atop Radix-integrated `src/components/ui/sidebar.tsx`.
   - Expands to `16rem` (`256px` nominal / `255.2px` rendered) and collapses cleanly to an icon-only rail (`47.2px` rendered) via `SidebarTrigger`, `<SidebarRail />`, or keyboard `Ctrl/Cmd + B`.
   - Collapse state persists in `localStorage` (`studenthub_sidebar_collapsed`) and cookie (`sidebar:state`).
   - Displays collapsed tooltips automatically via `SidebarMenuButton tooltip={item.label}`.
   - Displays a `Recent` section (up to `3` recently visited modules scoped per authenticated `user.id` and cleared on sign-out).

2. **Top Workspace Bar (`WorkspaceTopBar`, `h-14` / `56px` sticky)**
   - **Left:** `SidebarTrigger` toggle + **Contextual Breadcrumbs** (`SimpleBreadcrumbs` showing `Home > Group > Module` on `>= lg`, concise current module label below `lg`).
   - **Right:** Global `Cmd/Ctrl + K` Search & Jump trigger button -> Light/Dark `IconButton` -> `NotificationBell` -> User Profile & Account `DropdownMenu`.

3. **Main Content Area (`#main-content`)**
   - Wraps child `<Routes>` inside `<div id="main-content" tabIndex={-1} className="flex-1 min-w-0 pb-16 md:pb-6 focus:outline-none">`.
   - Using a focusable landmark container rather than a second `<main>` avoids invalid nested `<main>` tags on the `52` existing StudentHub pages that already render their own `<main>`, while supporting `<a href="#main-content" className="skip-to-content">` cleanly.

4. **Mobile Bottom Utility Bar (`<768px`) + Sheet Drawer**
   - Fixed bottom bar (`h-14`, `pb-[env(safe-area-inset-bottom)]`) with `>= 44×44px` touch targets: `Home` (`/dashboard`), `Learn` (`/learning-resources`), `Career` (`/placement`), and `More` (opens full mobile `Sidebar` `Sheet` drawer).

---

## 3. Public Navigation Refinement (`Header.tsx`)

- Replaced the legacy `30`-item overflowing dropdown bar with `PUBLIC_NAV_GROUPS` (`4` concise pillars: **Explore**, **Career**, **Community**, **Services**).
- Replaced raw scrollable `div` mobile menu with an accessible Radix `Sheet` drawer containing `min-h-11` (`44px`) touch targets and automatic route-change dismissal.
- Preserved email verification notice banner cleanly without duplicating it between `AppShell` and `Header`.
