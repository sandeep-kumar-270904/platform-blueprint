# StudentHub — Unified Design System Specification (Implemented Phase 2)

**Adopted Visual Identity:** Direction A — *Focus Slate & Cobalt*  
**Architecture:** Centralized 6-layer CSS system (`src/tokens.css`, `src/index.css`, `tailwind.config.ts`) synchronized with `index.html` FOUC-free theme boot and `Header.tsx` `color-scheme` switcher.

---

## 1. Visual Identity & Branding Decisions
- **Personality:** Calm, trustworthy, analytical student career & engineering ecosystem inspired by the usability restraint of Linear, Notion, Vercel, and LeetCode without copying their branding.
- **Brand Mark Preserved:** `Header.tsx` retains the `GraduationCap` badge + `Student` + Cobalt `Hub` wordmark.
- **Brand Cleanup:** Replaced legacy `"NotesHub"` text (`AuthGenesisLab.tsx`), espresso (`#1B120F`), and gold (`#D4A24C`) accents with StudentHub branding and Focus Slate & Cobalt (`#0B0F17` / `#3B82F6`).
- **Restraint Guardrails:** Removed global `* { transition: ... }` color interpolation, forced `translateY(-4px)` hover jumps on static `.card` elements, `20px` default card radii, `80px` global `<h1>` overrides, and oversized `100% !important` container overrides.

---

## 2. Sub-Specification Index
- **Complete Color System (Light & Dark, Brand, Neutral, Semantic, Charts, Legacy Aliases):** See [COLOR_TOKENS.md](./COLOR_TOKENS.md)
- **Typography Scale, Fonts, Weights & Line Heights:** See [TYPOGRAPHY_SYSTEM.md](./TYPOGRAPHY_SYSTEM.md)
- **6-Layer CSS & Theme Switching Architecture:** See [THEME_ARCHITECTURE.md](./THEME_ARCHITECTURE.md)
- **Spacing, Containers, Borders, Shadows, Z-Index & Layout Dimensions:** See [SPACING_AND_LAYOUT.md](./SPACING_AND_LAYOUT.md)
- **Implemented File Changes:** See [PHASE_2_CHANGELOG.md](./PHASE_2_CHANGELOG.md)
- **Visual, Build, TypeScript & Test Verification:** See [PHASE_2_TEST_RESULTS.md](./PHASE_2_TEST_RESULTS.md)

---

## 3. Core Primitive Token Alignments (Phase 2)

| Component | Token Update Implemented | Intended Behavior |
|---|---|---|
| `Button` (`src/components/ui/button.tsx`) | `primary-hover`, `primary-active`, `bg-surface` on `outline`, `hover:bg-accent hover:text-accent-foreground` on `outline`/`ghost`, `shadow-xs`, `h-9` default (`h-11` `lg`) | Crisp Cobalt actions with accessible hover contrast in both Light and Dark themes. |
| `Badge` (`src/components/ui/badge.tsx`) | Semantic `success`, `warning`, `info`, `destructive` paired with `bg-*-subtle` and `border-*-border` | Scannable status pills replacing harsh solid neon fills on category/event tags. |
| `Input` (`src/components/ui/input.tsx`) | `h-9`, `border-input` (`#94A3B8` light / `#475569` dark), `bg-surface`, `text-foreground` | `>= 3:1` resting border contrast and legible placeholder/disabled states across forms. |
| `Card` (`src/components/ui/card.tsx`) | `rounded-xl` (`12px` via `--radius-lg`), `border-border`, `bg-card`, `shadow-xs`, `CardTitle` `text-xl` | Restraint-first surfaces relying on crisp `1px` hairlines instead of blurred glass or heavy drop shadows. |
| `Auth` (`src/pages/Auth.tsx`, `AuthGenesisLab.tsx`) | Replaced `"NotesHub"` copy & gold/ribbon password meter colors with semantic `--status-*` tokens, `aria-label` on password toggle, and fixed `auth-password` label alignment | Clean accessible authentication matching StudentHub brand identity. |
