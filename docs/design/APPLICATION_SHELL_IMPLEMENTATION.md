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

## 1. Unified Top-Navigation Shell Architecture

Per user direction, StudentHub preserves its **unified sticky Top Navigation Bar (`<Header />`)** across all routes instead of replacing the top bar with a permanent left sidebar:

- **`ShellRouterWrapper` (`src/components/layout/AppShell.tsx`):** Wraps `<Routes>` inside `App.tsx`, exposes `openCommandPalette()` via React context, renders the global `Cmd/Ctrl + K` `<CommandPalette />`, tracks per-user recently visited modules (`useRecentModules`), and provides `#main-content` (`tabIndex={-1}`) for skip-to-content navigation without removing or hiding `<Header />`.
- **Unified Top Navigation Bar (`src/components/layout/Header.tsx`):**
  - **Left:** StudentHub brand mark -> `/dashboard` (signed in) or `/` (signed out).
  - **Center (`>= 1024px`):** `Dashboard` direct link (signed in) + **4 balanced dropdown groups** (**Learning**, **Career**, **Community**, **Services**) covering all active platform modules cleanly in 2-column panels without horizontal overflow or crowding.
  - **Right:** `Search... Ctrl K` trigger (`CommandPalette`), Theme toggle (`IconButton`), `NotificationBell`, User Avatar `DropdownMenu` (role-gated **Host Console**, **Creator Studio**, **Recruiter Portal**, **Admin Panel** entries) or `Sign In` / `Get Started`, plus a mobile/tablet `Sheet` drawer trigger on `< 1024px`.

---

## 2. Mobile & Tablet Drawer Navigation (`< 1024px`)
- Uses a responsive full-height Radix `Sheet` (`300px–340px` wide) containing quick Search trigger, `Command Center` link (when signed in), `Learning`, `Career`, `Community`, and `Services` link sections (`min-h-11` / `44px` touch targets), conditional `Administration` section (`Admin Panel`), Theme toggle, and guest auth controls.

---

## 3. Main Content Area
- Clean full-width page hierarchy (`max-w-7xl` inside `/dashboard` Command Center) with horizontal section tabs on Dashboard and zero fixed sidebars or mobile bottom bars pushing content.
- Preserves the dismissible unverified-email notice banner above `<header>`.
