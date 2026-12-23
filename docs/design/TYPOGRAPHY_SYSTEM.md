# StudentHub — Typography System

**Sources of Truth:** `index.html`, `src/tokens.css`, `src/index.css`, `tailwind.config.ts`  
**Core Change in Phase 2:** Removed global HTML tag overrides (`h1 { 80px }`, `h2 { 44px }`, `p { 17px }`) from `src/index.css` so heading tags (`<h1>`–`<h4>`) preserve document semantics cleanly across every page, while opt-in typography tokens/classes govern visual scale.

---

## 1. Font Families (`--font-*`)

| Token | Font Stack | Tailwind Utility | Intended Use |
|---|---|---|---|
| `--font-sans` | `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` | `font-sans`, `font-inter` | Default application UI, navigation, forms, dense tables, cards, and modals |
| `--font-display` | `'Fraunces', Georgia, serif` | `font-display`, `font-fraunces` | Optional editorial hero display accents on public marketing pages only |
| `--font-mono` | `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | `font-mono` | Code snippets, DSA templates, OA draft editors, API/debug values |

*No new npm font packages were introduced; fonts load cleanly via `index.html` Google Fonts `<link>` with `preconnect` hints.*

---

## 2. Type Scale, Weights, Line Heights & Tracking

| Role | Class / Token | Font | Size (Responsive) | Weight | Line Height | Letter Spacing | Color Token |
|---|---|---|---|---|---|---|---|
| **Display Hero** | `.type-display`, `.hero-headline` | `var(--font-display)` | `clamp(2.25rem, 4.5vw, 3.5rem)` (`36px`–`56px`) | `700` | `1.08` | `-0.025em` | `--text-primary` |
| **Page Title (`<h1>`)** | `.type-h1` | `var(--font-sans)` | `1.5rem` (`24px`) | `600` | `1.25` | `-0.02em` | `--text-primary` |
| **Section Heading (`<h2>`)** | `.type-h2`, `.section-headline` | `var(--font-sans)` | `clamp(1.5rem, 2.5vw, 2.25rem)` (`24px`–`36px`) | `600` | `1.20` | `-0.02em` | `--text-primary` |
| **Card / Group Heading (`<h3>`)** | `.type-h3`, `.text-title` | `var(--font-sans)` | `1rem` (`16px`) | `600` | `1.40` | `-0.01em` | `--text-primary` |
| **Body Text** | `.type-body`, `.body-text` | `var(--font-sans)` | `0.9375rem` (`15px`; root `16px`) | `400` | `1.60` | `0` | `--text-secondary` |
| **Supporting Text** | `.type-supporting` | `var(--font-sans)` | `0.875rem` (`14px`) | `400` | `1.50` | `0` | `--text-secondary` |
| **Form / UI Label** | `.type-label`, `.text-label` | `var(--font-sans)` | `0.8125rem` (`13px`) | `500` | `1.35` | `0` | `--text-secondary` |
| **Eyebrow / Category Label** | `.label` | `var(--font-sans)` | `0.75rem` (`12px`, uppercase) | `600` | `1.30` | `+0.08em` | `--brand-primary` |
| **Caption / Metadata** | `.type-caption`, `.type-meta`, `.text-caption` | `var(--font-sans)` | `0.75rem` (`12px`) | `500` | `1.40` | `+0.01em` | `--text-muted` |
| **Metrics / Timers / Counts** | `.type-numeric`, `.text-value`, `.stat-number` | `var(--font-sans)` | Inherit (`1.25rem` for `.text-value`) | `600` | — | `-0.015em` | `--text-primary` (`tabular-nums`) |
| **Code & Technical Tokens** | `.type-code` | `var(--font-mono)` | `0.8125rem` (`13px`) | `400–500` | `1.50` | `0` | `--text-primary` |

---

## 3. Global Font Rendering Rules
- Applied `-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility;` to `html, body`.
- Enabled `font-variant-numeric: tabular-nums` on numeric utilities so countdown timers, dashboard counts, quiz leaderboards, and ATS/placement scores align vertically without horizontal jitter.
- Kept mobile form `<input>` base font size at `16px` (`text-base md:text-sm` in `input.tsx`) to prevent Safari iOS auto-zoom on focus.
