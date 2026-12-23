# StudentHub — Spacing, Layout, Surfaces & Elevation Tokens

**Sources of Truth:** `src/tokens.css`, `src/index.css`, `tailwind.config.ts`

---

## 1. Spacing Scale (`4px` Base)

| Token | Value | Primary Intended Use |
|---|---|---|
| `--space-1` | `4px` | Icon-to-label tight gaps, inline badge padding (`py-1`), small chip margins |
| `--space-2` | `8px` | Button icon gap (`gap-2`), compact control spacing, skip-link offsets |
| `--space-3` | `12px` | Form helper spacing, compact card vertical gaps, eyebrow padding |
| `--space-4` | `16px` | Standard internal component spacing, mobile container padding (`1rem`), grid default gap |
| `--space-5` | `20px` | Standard `.card` & `.dashboard-card` internal padding, desktop grid gap |
| `--space-6` | `24px` | Card header/content spacing (`p-6`), `.feature-grid` gap, section gutters |
| `--space-8` | `32px` | Major section inner padding, desktop container horizontal padding (`2rem`) |
| `--space-10` | `40px` | Inter-band vertical breathing room (`--icon-size: 40px`) |
| `--space-12` | `48px` | Page section vertical spacing (`py-12`) |
| `--space-16` | `64px` | Marketing band padding & `--header-height: 64px` |

---

## 2. Layout & Breakpoint Tokens

| Dimension / Token | Value | Where Applied |
|---|---|---|
| `--header-height` | `64px` (`h-16`) | Top navigation bar height & `scroll-padding-top` calculation (`64px + 8px = 72px`) |
| `--workspace-bar-height` | `56px` | Planned compact workspace bar (`Phase 3` `AppShell`) |
| `--sidebar-width` | `248px` | Expanded desktop sidebar (`Tailwind: w-sidebar`) |
| `--sidebar-collapsed-width` | `64px` | Collapsed icon rail (`Tailwind: w-sidebar-collapsed`) |
| `--container-max` | `1280px` (`2xl: "1280px"`) | Max centered container width (`.container` `!important` override removed) |
| `--container-reading` | `768px` | Focused reading/form columns |
| Breakpoints (Tailwind) | `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, `2xl: 1280px` (container) | Fluid responsive grid columns (`.feature-grid`: `3 -> 2 -> 1`, `.stats-grid`: `4 -> 2`) |

---

## 3. Border Radii, Thickness & Dividers

| Token | Value | Intended Use |
|---|---|---|
| `--border-width` | `1px` | All resting surface outlines, hairlines, and divider rules |
| `--radius-xs` | `4px` | Focus outlines, scrollbar thumbs, micro indicators |
| `--radius-sm` | `6px` (`rounded-sm`) | Badges, compact pills, small icon controls |
| `--radius-md` | `8px` (`rounded-md`, `calc(var(--radius) - 2px)`) | Buttons, form inputs, dropdown menu items |
| `--radius` | `0.625rem` (`10px`, `rounded-lg`) | Standard Shadcn base radius |
| `--radius-lg` | `12px` (`rounded-xl`) | Cards, panels, dialogs, drawers (replaces `20px` puffy radii) |
| `--radius-xl` | `16px` | Large hero previews / featured media shells |
| `--radius-full` | `9999px` | Avatars and pill badges only |

---

## 4. Surface Hierarchy, Elevation & Focus Rings

| Elevation Level | Border Token | Shadow Token (Light) | Shadow Token (Dark) | Components |
|---|---|---|---|---|
| **Level 0 (Canvas)** | — | `--shadow-none` | `--shadow-none` | Page background (`--bg-canvas`) |
| **Level 1 (Surface)** | `1px solid --border-default` | `--shadow-none` / `--shadow-xs` | `--shadow-xs` | Resting cards (`Card`), sidebars, forms |
| **Level 2 (Interactive Hover)** | `1px solid --border-strong` | `--shadow-sm` | `--shadow-sm` | Interactive hovered cards (no forced vertical jump) |
| **Level 3 (Floating / Popover)** | `1px solid --border-default` | `--shadow-md` | `--shadow-md` | Dropdown menus, tooltips, popovers, `.dashboard-card` (`--bg-elevated`) |
| **Level 4 (Modal / Command)** | `1px solid --border-default` | `--shadow-lg` | `--shadow-lg` | Dialogs, Sheets, Drawers atop `--overlay-scrim` (`rgba(15,23,42,0.45)` / `rgba(2,6,23,0.72)`) |

- **Focus Ring Tokens:** `--focus-ring-width: 2px`, `--focus-ring-offset: 2px`, `outline: 2px solid hsl(var(--ring))` (`#2563EB` light / `#60A5FA` dark).
- **Z-Index Tokens:** `--z-base: 0`, `--z-sticky: 30`, `--z-drawer: 40`, `--z-popover: 50`, `--z-modal: 60`, `--z-toast: 70`, `--z-skip: 80`.
