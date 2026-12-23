# StudentHub — UI/UX Phase 2 Changelog

**Branch:** `ui-ux/phase-1-design-proposal`  
**Rollback Checkpoint Tag:** `phase-2-rollback-checkpoint` (`e44cdbe`)  
**Phase Scope:** Visual Identity (*Focus Slate & Cobalt*), Semantic Color Tokens, Light/Dark Themes, Typography System, Spacing & Layout Tokens, Surface/Elevation Foundations, and Minimal Brand/Primitive Alignment.

---

## 1. Files Modified

| File | Summary of Changes |
|---|---|
| `src/tokens.css` | Replaced legacy warm parchment/NotesHub tokens with complete **Focus Slate & Cobalt** semantic palettes (`--brand-*`, `--bg-*`, `--border-*`, `--text-*`, `--status-*`, `--chart-1..5`), `4px`-base `--space-*` scale, layout/container/sidebar/z-index/shadow/radius tokens, Shadcn HSL variable mappings for `:root` and `.dark`, plus mapped legacy aliases (`--color-*`, `--ink*`, `--surface*`, `--gold*`, etc.) so unmigrated modules do not break. |
| `src/index.css` | Structured into Typography & Global Foundations (`@layer base`) and Layout/Component token mappings (`@layer components`). Removed global `h1 { 80px }`, `h2 { 44px }`, `p { 17px }`, universal `* { transition: ... }`, `.card` `translateY(-4px)` jump, and `.container { max-width: 100% !important }`. Added decoupled `.type-*` classes, selection/scrollbar/focus-visible defaults, `prefers-reduced-motion` CSS guardrail, and Slate/Cobalt `.feature-grid`, `.section-dark`, `.navbar`, and `.btn-*` styles. |
| `tailwind.config.ts` | Mapped Tailwind `colors` (`primary.hover`/`active`, `surface`, `border.subtle`/`strong`, `success`/`warning`/`error`/`info`, `chart`, `sidebar`), `fontFamily` (`sans`/`display`/`mono`), `spacing` (`header`, `workspace-bar`, `sidebar`), `boxShadow` (`xs`..`lg`), `borderRadius`, `zIndex`, and `container` (`1280px`) directly to CSS variables. Removed unused `float` / `pulse-glow` keyframes. |
| `index.html` | Loaded `Inter` (`400..700`), `Fraunces` (`600..700`), and `JetBrains Mono` (`400..500`); updated inline pre-hydration theme script to sync both `.dark` class and `document.documentElement.style.colorScheme`. |
| `src/components/ui/button.tsx` | Aligned `outline` and `ghost` hover classes to `hover:bg-accent hover:text-accent-foreground`, updated primary states to `hover:bg-primary-hover active:bg-primary-active`, and adjusted default sizing (`h-9` / `lg: h-11`). |
| `src/components/ui/badge.tsx` | Added `info` semantic variant and mapped `success`, `warning`, `destructive`, `hackathon`, `competition`, `workshop`, and `seminar` badges onto semantic `--status-*` tokens. |
| `src/components/ui/input.tsx` | Updated height (`h-9`), border (`border-input`), surface (`bg-surface`), and foreground contrast defaults. |
| `src/components/ui/card.tsx` | Updated `Card` radius/border/elevation (`rounded-xl border-border bg-card shadow-xs`) and `CardTitle` (`text-xl font-semibold`). |
| `src/components/ui/AuthGenesisLab.tsx` | Replaced `"NotesHub"` copy and warm gold/espresso accents with `"StudentHub"` (`GraduationCap` mark, `"Welcome to StudentHub"`) and Slate/Cobalt tokens. |
| `src/pages/Auth.tsx` | Updated container background to `#0B0F17`, password strength colors to `--status-*` CSS tokens, added `aria-label` to the password visibility toggle, and fixed `"Password"` floating `<label htmlFor="auth-password">` alignment inside its input wrapper. |
| `src/components/layout/Header.tsx` | Synced `document.documentElement.style.colorScheme` in both `toggleTheme()` and system preference listener. |
| `src/pages/Index.tsx` | Updated hero stats grid gap from `var(--space-2)` (`8px` in new `4px` scale) to `var(--space-4)` (`16px`). |

---

## 2. Files Created

| File | Purpose |
|---|---|
| `docs/design/COLOR_TOKENS.md` | Complete Light & Dark color palette, contrast targets, semantic status, chart, and alias documentation. |
| `docs/design/TYPOGRAPHY_SYSTEM.md` | Font families, decoupled type scale, numeric/code rules, and font rendering configuration. |
| `docs/design/THEME_ARCHITECTURE.md` | Six-layer CSS architecture, FOUC-free theme boot, and Light/Dark implementation details. |
| `docs/design/SPACING_AND_LAYOUT.md` | Spacing scale, layout dimensions, breakpoints, border radii, elevation hierarchy, and z-index reference. |
| `docs/design/PHASE_2_CHANGELOG.md` | File-level record of Phase 2 design system modifications and additions. |
| `docs/design/PHASE_2_TEST_RESULTS.md` | Build, TypeScript, unit test, and Light/Dark before-and-after visual verification results. |
| `docs/design/screenshots/phase2_before_*.png` (`8` files) | Baseline visual captures prior to Phase 2 token changes. |
| `docs/design/screenshots/phase2_after_*.png` (`11` files) | Post-Phase 2 visual captures across Light and Dark modes. |

*Also updated:* [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) to reflect the implemented Phase 2 tokens and primitive alignments.
