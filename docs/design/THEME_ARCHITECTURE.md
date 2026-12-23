# StudentHub — CSS & Theme Architecture

**Objective:** Organize StudentHub styling into clear, non-conflicting layers anchored by one centralized CSS variable system (`src/tokens.css`), integrated with Tailwind CSS (`tailwind.config.ts`), with FOUC-free theme persistence across Light and Dark modes.

---

## 1. Six-Layer CSS Architecture

```
1. Design Tokens        -> src/tokens.css (:root raw/semantic scales + Shadcn HSL + aliases)
2. Theme Definitions    -> src/tokens.css (.dark explicit surface, text, border & chart maps)
3. Typography           -> src/index.css (@layer base: font stacks & decoupled .type-* classes)
4. Global Foundations   -> src/index.css (@layer base: canvas, selection, scrollbars, focus-visible, reduced motion)
5. Layout Primitives    -> tailwind.config.ts container + src/index.css (@layer components: .navbar, .feature-grid, .stats-grid)
6. Component Mappings   -> src/components/ui/*.tsx + src/index.css (@layer components: .card, .btn-*, .section-dark)
```

### Layer Consolidation Decisions
- **Eliminated Competing Stylesheet Values:** Replaced the warm parchment (`#EBE5DB`), espresso (`#2B1D14`), and `"NotesHub"` token blocks in `src/tokens.css` with **Focus Slate & Cobalt**.
- **Removed Harmful Global Overrides:**
  - Deleted `* { transition: background-color 0.3s ease-in-out, border-color 0.3s ease-in-out; }` from `src/index.css` so theme switching and renders do not force color interpolation across thousands of DOM nodes.
  - Deleted `.container { max-width: 100% !important; }` so centered `1280px` containers prevent ultrawide line-length sprawl.
  - Deleted global `h1 { 80px }`, `h2 { 44px }`, and `p { 17px }` tag selectors.
- **Preserved Legacy Token Contract Safely:** Kept backwards-compatible variable names (`--color-*`, `--ink*`, `--surface*`, `--canvas`, `--paper*`, `--gold*`, `--ribbon`) inside `src/tokens.css` mapped directly to Slate & Cobalt semantic tokens, ensuring unmigrated modules continue rendering cleanly without broken backgrounds or transparent warning banners (`Header.tsx:228`).

---

## 2. Genuine Light & Dark Theme Implementation

### Anti-Inversion Rules
- Dark mode (`#0B0F17` canvas -> `#111827` surface -> `#182235` elevated popover -> `#1E293B` muted) establishes **depth through luminance steps + `1px` borders** (`#1E293B` / `#334155`), rather than inverting black/white or washing dark cards with bright shadows.
- Cobalt primary shifts from `#2563EB` (Light) to `#3B82F6` (Dark) with `#FFFFFF` foreground and `#60A5FA` focus rings for immediate legibility.
- `--accent` hover fills (`#EFF6FF`/`#F1F5F9` light, `#1E293B`/`#283548` dark) pair strictly with `--accent-foreground` across `button.tsx`, `dropdown-menu.tsx`, and `select.tsx`.

### Theme Persistence & Zero-Flash Boot
1. **Inline `<head>` Boot (`index.html` lines 40–50):** Reads `localStorage.getItem('theme')` or falls back to `window.matchMedia('(prefers-color-scheme: dark)').matches` synchronously *before* React hydrates, setting both `document.documentElement.classList` (`dark`) and `document.documentElement.style.colorScheme` (`dark` / `light`).
2. **Runtime Switcher (`src/components/layout/Header.tsx` lines 98–145):** Preserves existing user `localStorage('theme')` preference, listens for OS `prefers-color-scheme` changes only when no explicit preference is saved, and updates both `.dark` class and `style.colorScheme` cleanly so native browser form popups and scrollbars switch in lockstep.
