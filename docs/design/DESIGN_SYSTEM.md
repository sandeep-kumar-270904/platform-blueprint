# StudentHub — Unified Design System Specification

**Adopted Direction:** Direction A — *Focus Slate & Cobalt*  
**Architecture:** CSS Custom Properties (`src/tokens.css` + `src/index.css` consolidated) mapped cleanly into `tailwind.config.ts`. Zero hardcoded component hex values.

---

## 1. Color Tokens (Semantic First)

### 1.1 Light Mode (`:root`)
| Token | Hex | HSL (Tailwind Var) | Role |
|---|---|---|---|
| `--bg-canvas` | `#F8FAFC` | `210 40% 98%` | App shell / page background |
| `--bg-surface` | `#FFFFFF` | `0 0% 100%` | Cards, panels, dialogs, inputs |
| `--bg-subtle` | `#F1F5F9` | `210 40% 96.1%` | Secondary buttons, table stripes, hover rows |
| `--text-primary` | `#0F172A` | `222.2 84% 4.9%` | Headings, body copy, active items |
| `--text-secondary` | `#475569` | `215.4 16.3% 36.9%` | Subtitles, metadata, labels (>7:1 on white) |
| `--text-muted` | `#64748B` | `215.4 16.3% 46.9%` | Placeholders, disabled captions (>=4.5:1 for large/bold or paired hints) |
| `--border-default` | `#E2E8F0` | `214.3 31.8% 91.4%` | Card dividers, table hairlines |
| `--border-strong` | `#94A3B8` | `215 20.2% 65.1%` | Interactive input/checkbox resting borders (>=3:1 vs canvas) |
| `--primary` | `#2563EB` | `221.2 83.2% 53.3%` | Primary CTAs, active nav indicator, links |
| `--primary-hover` | `#1D4ED8` | `224.3 76.3% 48%` | Hover state for primary CTA |
| `--primary-foreground` | `#FFFFFF` | `210 40% 98%` | Text on primary fill |
| `--ring` | `#2563EB` | `221.2 83.2% 53.3%` | `focus-visible` `2px` ring + `2px` offset |

### 1.2 Dark Mode (`.dark`)
| Token | Hex | HSL (Tailwind Var) | Role |
|---|---|---|---|
| `--bg-canvas` | `#0B0F17` | `220 35% 7%` | Deep obsidian-slate canvas |
| `--bg-surface` | `#111827` | `221 39% 11%` | Elevated cards, sidebar, inputs |
| `--bg-subtle` | `#1E293B` | `217.2 32.6% 17.5%` | Hover surfaces, secondary pills |
| `--text-primary` | `#F8FAFC` | `210 40% 98%` | Primary copy |
| `--text-secondary` | `#94A3B8` | `215 20.2% 65.1%` | Subtitles, metadata (~6.8:1 on surface) |
| `--border-default` | `#1E293B` | `217.2 32.6% 17.5%` | Dividers, subtle card outlines |
| `--border-strong` | `#475569` | `215.4 16.3% 36.9%` | Input outlines |
| `--primary` | `#3B82F6` | `217.2 91.2% 59.8%` | High-legibility dark-mode Cobalt |
| `--ring` | `#60A5FA` | `213.1 93.9% 67.8%` | High-contrast focus ring |

### 1.3 Semantic Status & Chart Palette
| Status | Light Text / Border / Tint | Dark Text / Border / Tint | Mandatory Companion Icon |
|---|---|---|---|
| **Success** | `#047857` / `#A7F3D0` / `#ECFDF5` | `#34D399` / `#065F46` / `rgba(6,78,59,0.28)` | `CheckCircle2` |
| **Warning** | `#B45309` / `#FDE68A` / `#FFFBEB` | `#FBBF24` / `#92400E` / `rgba(120,53,15,0.28)` | `AlertTriangle` |
| **Destructive** | `#B91C1C` / `#FECACA` / `#FEF2F2` | `#F87171` / `#991B1B` / `rgba(127,29,29,0.28)` | `XCircle` |
| **Info** | `#1D4ED8` / `#BFDBFE` / `#EFF6FF` | `#60A5FA` / `#1E40AF` / `rgba(30,58,138,0.28)` | `Info` |

*Chart Tokens (`--chart-1..5`):* `#2563EB` (Cobalt), `#0D9488` (Teal), `#D97706` (Amber), `#7C3AED` (Violet), `#E11D48` (Rose). Replaces hardcoded hexes in `src/components/ui/chart.tsx`, `AdminAnalyticsHub.tsx`, `CreatorAnalytics.tsx`, and `CampusInsights.tsx`.

*Document Export Isolation (`PDFRenderer.tsx`):* Print/PDF resume templates keep isolated print colors (`#000000`, `#374151`, `#FFFFFF`) scoped strictly inside `.pdf-print-sheet` so app dark mode never inverts exported resumes.

---

## 2. Typography Scale

**Rule:** Remove global `h1 { 80px }`, `h2 { 44px }`, and `p { 17px }` tag selectors from `src/index.css`. Use semantic HTML tags (`<h1>`–`<h4>`) styled via explicit utility/type classes.

| Role | Font Family | Size / Line-Height | Weight | Tracking | Usage |
|---|---|---|---|---|---|
| **Display Hero** (`.type-display`) | `Fraunces` (landing hero only) or `Inter` | `clamp(2.25rem, 4vw, 3.5rem)` / `1.1` | `700` | `-0.025em` | Landing `/` hero only |
| **Page Title (`<h1>`)** | `Inter` | `1.5rem` (`24px`) / `1.25` | `600` | `-0.02em` | Top of every app route |
| **Section Heading (`<h2>`)** | `Inter` | `1.125rem` (`18px`) / `1.35` | `600` | `-0.015em` | Card/panel sections |
| **Subsection (`<h3>`)** | `Inter` | `0.9375rem` (`15px`) / `1.4` | `600` | `0` | Form groups, sidebar groups |
| **Body Default** | `Inter` | `0.875rem` (`14px`) / `1.5` | `400` | `0` | Dense workspace UI (16px `1rem` on marketing copy & reading views) |
| **Caption / Meta** | `Inter` | `0.75rem` (`12px`) / `1.4` | `500` | `+0.01em` | Timestamps, badges, breadcrumbs |
| **Numeric / Timer / Code** | `Inter` (`tabular-nums`) / `JetBrains Mono` | `inherit` | `500` | `0` | Quiz timers, salaries, ATS scores, DSA code |

---

## 3. Spacing, Radii, Elevation & Z-Index

### 3.1 Spacing Scale (`4px` Base)
`4px` (`1`), `8px` (`2`), `12px` (`3`), `16px` (`4`), `20px` (`5`), `24px` (`6`), `32px` (`8`), `48px` (`12`).
* Standard card padding: `16px` (compact widgets) or `20px`–`24px` (detail cards/forms).
* Standard grid gap: `16px` (`gap-4`) on mobile, `20px`–`24px` on desktop.

### 3.2 Border Radii (Retiring `rounded-3xl` Bloat)
| Token | Value | Use Case |
|---|---|---|
| `--radius-sm` | `6px` | Badges, tags, small icon buttons, tooltips |
| `--radius-md` | `8px` | Inputs, standard buttons, dropdown items |
| `--radius-lg` | `12px` | Cards, panels, dialogs, sheets |
| `--radius-full` | `9999px` | Avatars and status pills only |

### 3.3 Shadows & Surface Borders
* Default card: `border: 1px solid var(--border-default)`, `box-shadow: none`.
* Hover on clickable card only: `border-color: var(--border-strong)`, subtle `0 1px 3px rgba(15,23,42,0.06)` (remove global `translateY(-4px)` in `src/index.css`).
* Popovers / Menus: `0 4px 16px -2px rgba(15,23,42,0.10)`.
* Dialogs / Command Palette: `0 20px 40px -12px rgba(15,23,42,0.22)`.
* **Retire `backdrop-blur-*` (`64` existing usages)** everywhere except intentional sticky overlays (`AppHeader`, media captions where text overlays photography).

### 3.4 Breakpoints & Z-Index Hierarchy
* **Breakpoints (Tailwind Standard):** `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, `2xl: 1536px`. Remove `.container { max-width: 100% !important }` override in `src/index.css` (`line 415`); use intentional max-width containers (`max-w-7xl` = `1280px` workspace, `max-w-3xl` = `768px` forms/reading).
* **Z-Index Scale:** `base: 0`, `sticky-header: 30`, `sidebar-drawer: 40`, `popover/dropdown: 50`, `dialog/modal/command: 60`, `toast: 70`, `skip-link: 80`.

---

## 4. Standardized Component Matrix

| Component | Variants & States Required | Key Rules |
|---|---|---|
| **Button** (`button.tsx`) | `primary`, `secondary`, `outline`, `ghost`, `destructive`, `link`; sizes `sm` (`32px` desktop / `44px` coarse), `md` (`36px` / `44px`), `lg` (`44px`), `icon` (`36px` / `44px`). States: `default`, `hover`, `focus-visible`, `active`, `disabled`, `loading` (inline spinner + `aria-busy`). | Never put clickable behavior on `<div>`. Icon-only variants require `aria-label`. |
| **Input / Select / Textarea** | `default`, `hover`, `focus-visible`, `disabled`, `readOnly`, `error` (`aria-invalid` + `#B91C1C` border + icon + helper message). | Always paired with `<Label htmlFor>` and error `aria-describedby`. Min height `40px` desktop / `44px` mobile. |
| **Card** | `flat` (default border), `subtle` (`--bg-subtle`), `interactive` (hover border + pointer). Header/Body/Footer slots. | Never apply interactive hover transform to static informational cards. |
| **Dialog / Sheet / Dropdown** | Standard Radix primitives with `200ms` fade/scale enter, `Escape` close, focus trap, scroll lock. | Mobile filter sheets render as bottom `Drawer`/`Sheet` with sticky footer (`Reset` + `Apply`). |
| **Table / Data Grid** | Sticky header option, `tabular-nums`, sort indicator button, horizontal scroll container on mobile or stacked card fallback. | Zero raw horizontal page overflow. |
| **Tabs / Navigation Menu** | Underline or segmented pill variant (`bg-subtle` track). Scroll-snap safe (`overflow-x-auto` without clipping left item like `/creators`). | Full arrow-key navigation via Radix `Tabs`. |
| **Badge / Status Indicator** | `neutral`, `info`, `success`, `warning`, `destructive`. | Always pair semantic badge with icon/text (no dot-only status). |
| **Tooltip / Avatar / Progress** | Instant keyboard focus support (`Tooltip`), deterministic initials fallback (`Avatar`), labeled `aria-valuenow` (`Progress`). | Progress bars must announce percentage text visually or via `sr-only`. |
| **Toast (`Sonner` Only)** | `success`, `error`, `info`, `warning`, optional `Undo`/`Retry` action. | Retire duplicate Radix `Toaster`; enforce single top/bottom-right stack. |
| **Command Palette (`Cmd/Ctrl+K`)** | Built on `command.tsx` (`cmdk`). Groups: `Recent`, `Navigation`, `Quick Actions`, `Search Results`. | Triggerable via topbar pill or keyboard shortcut anywhere in app. |
| **Notifications** | Single `NotificationBell` popover listing unread count badge (`<=99+`), mark-all-read, empty/error states. | Replaces 3 fragmented notification bells. |
| **Skeleton / Empty / Error** | `<Skeleton>` matching exact line height of final layout; `<EmptyState variant="empty | no-results | error | offline" onRetry />`. | Never leave infinite spinner after API rejection. |
| **Pagination / File Upload / Date Picker / Search** | Keyboard numbered pages + prev/next; native `<button>`/`<input type="file">` dropzone with MIME/size validation rules displayed; accessible `Calendar` popover; debounced `SearchInput` with Clear (`X`) button (`44px` mobile). | Replaces clickable-`<div>` dropzones (`BatchUploadDialog`, `NoteUploadDialog`, `HostelFormModal`). |
