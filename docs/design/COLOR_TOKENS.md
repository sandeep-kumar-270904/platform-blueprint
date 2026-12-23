# StudentHub — Color Tokens Specification

**Source of Truth:** `src/tokens.css` (mapped into `tailwind.config.ts`)  
**Palette Identity:** **Focus Slate & Cobalt** — Cool Slate neutrals + decisive Cobalt Blue primary + clear Emerald, Amber, Crimson, and Info semantics.

---

## 1. Brand & Interactive Colors

| Token | Light Mode (`:root`) | Dark Mode (`.dark`) | Tailwind Class(es) | Intended Use |
|---|---|---|---|---|
| `--brand-primary` | `#2563EB` (`221.2 83.2% 53.3%`) | `#3B82F6` (`217.2 91.2% 59.8%`) | `bg-primary`, `text-primary` | Primary CTAs, active nav highlights, links, progress fill |
| `--brand-primary-hover` | `#1D4ED8` | `#60A5FA` | `hover:bg-primary-hover` | Hover state for primary buttons & solid brand actions |
| `--brand-primary-active` | `#1E40AF` | `#2563EB` | `active:bg-primary-active` | Pressed / active state for primary buttons |
| `--brand-primary-foreground` | `#FFFFFF` | `#FFFFFF` | `text-primary-foreground` | Text & icons placed atop `--brand-primary` (`>= 4.5:1`) |
| `--brand-primary-subtle` | `#EFF6FF` | `rgba(59, 130, 246, 0.14)` | — | Highlighted icon containers, eyebrows, active pills |
| `--brand-secondary` | `#F1F5F9` (`210 40% 96.1%`) | `#1E293B` (`217.2 32.6% 17.5%`) | `bg-secondary` | Secondary button fills, neutral pill tracks |
| `--brand-secondary-hover` | `#E2E8F0` | `#334155` | — | Hover fill on `.btn-secondary` |
| `--brand-secondary-foreground` | `#0F172A` (`222.2 47.4% 11.2%`) | `#F8FAFC` (`210 40% 98%`) | `text-secondary-foreground` | Text atop `--brand-secondary` |

---

## 2. Neutral Surfaces, Borders & Text Hierarchy

| Token | Light Mode (`:root`) | Dark Mode (`.dark`) | Contrast Note | Intended Use |
|---|---|---|---|---|
| `--bg-canvas` (`--background`) | `#F8FAFC` (`210 40% 98%`) | `#0B0F17` (`220 35% 7%`) | Page foundation | Root viewport canvas & shell background |
| `--bg-surface` (`--card`) | `#FFFFFF` (`0 0% 100%`) | `#111827` (`221 39% 11%`) | Primary surface | Cards, panels, inputs, sidebar (`bg-surface`, `bg-card`) |
| `--bg-elevated` (`--popover`) | `#FFFFFF` | `#182235` (`219 37% 15%`) | Lifted surface | Dropdowns, popovers, dialogs, tooltips (`bg-surface-elevated`) |
| `--bg-muted` (`--muted`, `--accent`) | `#F1F5F9` | `#1E293B` | Subtle band | Table stripes, skeleton tracks, hover tints (`bg-muted`, `bg-accent`) |
| `--border-default` (`--border`) | `#E2E8F0` (`214.3 31.8% 88%`) | `#1E293B` (`217.2 32.6% 20%`) | Hairline separation | Card frames, section dividers, table borders |
| `--border-subtle` | `#F1F5F9` | `#162032` | Soft divider | Internal list rows, lightweight nested boxes (`border-subtle`) |
| `--border-strong` (`--input`) | `#94A3B8` (`215 20.2% 65.1%`) | `#334155` / `#475569` | `>= 3:1` UI boundary | Form inputs, checkboxes, radio borders, focusable card hover |
| `--text-primary` (`--foreground`) | `#0F172A` | `#F8FAFC` | `> 15:1` on surface | Headings, body content, active controls |
| `--text-secondary` | `#475569` | `#94A3B8` | `>= 6.6:1` | Subtitles, descriptions, form labels |
| `--text-muted` (`--muted-foreground`) | `#64748B` | `#8A9AB0` (`215 20.2% 65.1%`) | `>= 4.5:1` on surface | Placeholders, timestamps, captions, disabled metadata |

---

## 3. Semantic Status Palette (Foreground / Subtle Background / Border)

Every status color ships with paired foreground, subtle background tint, and crisp border variants for accessible AA contrast in both Light and Dark themes.

| Status | Mode | Foreground (`--status-*-fg`) | Background (`--status-*-bg`) | Border (`--status-*-border`) | Intended Use |
|---|---|---|---|---|---|
| **Success** | Light | `#047857` | `#ECFDF5` | `#A7F3D0` | Verified profiles, completed tasks, strong password |
| **Success** | Dark | `#34D399` | `rgba(6, 78, 59, 0.34)` | `#065F46` | Same in Dark Mode |
| **Warning** | Light | `#B45309` | `#FFFBEB` | `#FDE68A` | Pending verification banners, expiring slots, fair strength |
| **Warning** | Dark | `#FBBF24` | `rgba(120, 53, 15, 0.34)` | `#92400E` | Same in Dark Mode |
| **Error / Destructive** | Light | `#B91C1C` | `#FEF2F2` | `#FECACA` | Validation errors, rejected/destructive states, failed requests |
| **Error / Destructive** | Dark | `#F87171` | `rgba(127, 29, 29, 0.34)` | `#991B1B` | Same in Dark Mode |
| **Information** | Light | `#1D4ED8` | `#EFF6FF` | `#BFDBFE` | Draft-only notices, onboarding hints, Hackathon/info tags |
| **Information** | Dark | `#60A5FA` | `rgba(30, 58, 138, 0.34)` | `#1E40AF` | Same in Dark Mode |

---

## 4. Data Visualization Palette (`--chart-1..5`)

| Token | Light Mode | Dark Mode | Role |
|---|---|---|---|
| `--chart-1` | `#2563EB` (Cobalt) | `#60A5FA` | Primary metric series |
| `--chart-2` | `#0D9488` (Teal) | `#2DD4BF` | Secondary / comparison series |
| `--chart-3` | `#D97706` (Amber) | `#FBBF24` | Warning / benchmark threshold |
| `--chart-4` | `#7C3AED` (Violet) | `#A78BFA` | Cohort / category split |
| `--chart-5` | `#E11D48` (Rose) | `#FB7185` | Outliers / negative delta |

---

## 5. Sidebar & Backwards-Compatible Alias Tokens
- **Sidebar Tokens:** `--sidebar-background`, `--sidebar-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-ring` map directly to Slate surface & Cobalt active indicator tokens (`--sidebar-background: #FFFFFF` / `#111827`).
- **Legacy Aliases Preserved in `src/tokens.css`:** `--color-bg`, `--color-surface`, `--color-border`, `--color-text-primary`, `--color-text-secondary`, `--color-accent`, `--canvas`, `--surface`, `--surface-sunk`, `--ink`, `--ink-soft`, `--ink-faint`, `--ink-deep`, `--paper`, `--paper-edge`, `--gold`, `--gold-light`, `--gold-deep`, `--ribbon` now resolve cleanly to Focus Slate & Cobalt tokens so unmigrated modules (`ProfileSettings.tsx`, `UserProfile.tsx`, `Header.tsx` email banner, `EmptyState.tsx`) render consistently without color clashes or invisible banners.
