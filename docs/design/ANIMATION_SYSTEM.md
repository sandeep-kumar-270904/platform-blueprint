# StudentHub — Animation & Micro-Interaction System

**Audit Baseline:**
* `32` files import `framer-motion`, but only **`9`** check `useReducedMotion()`.
* **`56`** instances of `animate-bounce` / `animate-pulse` across `20+` files (including decorative status dots in `Admin*`, `DashboardOverview.tsx`, `PresenceIndicator.tsx`, and `MentorChat.tsx`).
* `ParallaxSection.tsx`, `ScrollReveal.tsx`, and `HeroOrbit.tsx` execute continuous or scroll-linked transforms unconditionally.
* `src/components/ui/CustomCursor.tsx` runs globally on every `mousemove` via `window.getComputedStyle(target)`.
* `src/pages/Index.tsx` mixes slow `1.2s` transitions, `flex: isHovered ? 3 : 1` layout reflows, and a 4-second infinite `boxShadow` pulse.
* `src/index.css` applies `* { transition: background-color 0.3s ease-in-out, border-color 0.3s ease-in-out; }` to every element on the page.

---

## 1. Core Motion Philosophy

1. **Purposeful, Never Performative:** Motion exists solely to orient state transitions, acknowledge clicks, or reveal spatial hierarchy (drawer slide, tab indicator, dialog enter).
2. **GPU-Composited Properties Only:** Animate `transform` and `opacity` exclusively. Ban animating `flex`, `width`, `height` (except intentional CSS grid-row `0fr -> 1fr` accordions), `top/left`, or `boxShadow`.
3. **Zero Motion Tax on Reduced-Motion Users:** Wrap `<App />` root in `<MotionConfig reducedMotion="user">` from `framer-motion`, and enforce global `@media (prefers-reduced-motion: reduce)` CSS fallback.
4. **Never Block Input:** Page/route transitions must never gate clicks or delay interactive readiness (`<= 220ms`).

---

## 2. Motion Tokens (`src/lib/motion.ts`)

| Token | Duration | Easing / Spring | Use Case |
|---|---|---|---|
| `DURATION.instant` | `100ms` | `cubic-bezier(0.2, 0, 0, 1)` | Button press scale (`0.98`), icon toggle, hover tint |
| `DURATION.fast` | `150ms` | `cubic-bezier(0.2, 0, 0, 1)` | Dropdowns, tooltips, popovers, tab switches |
| `DURATION.normal` | `200ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Dialogs, command palette, toast entrance, expandable sections |
| `DURATION.drawer` | `240ms` | `cubic-bezier(0.32, 0.72, 0, 1)` | Sidebar collapse/expand, mobile `Sheet` slide |
| `SPRING.snappy` | — | `stiffness: 420, damping: 32, mass: 0.8` | Reorderable lists / drag-and-drop (e.g., Resume sections) |

---

## 3. Standardized Interaction Patterns

| Pattern | Approved Implementation | What to Retire / Replace |
|---|---|---|
| **Page / Route Transitions** | Subtle `opacity: 0 -> 1` + `y: 4px -> 0` (`150ms`) on main content only. Content renders immediately visible if animation errors or reduced motion is active (`initial={false}` on SSR/first mount). | Retire slow `1.2s` `premiumTransition` in `Index.tsx`. |
| **Sidebar Transition** | Smooth `width` transition on desktop (`248px <-> 64px`, `200ms`) with instant opacity fade on labels (`pointer-events` preserved); `transform: translateX` slide (`240ms`) on mobile `Sheet`. | No nested bounce springs. |
| **Dialogs & Command Palette** | `opacity: 0 -> 1` + `scale(0.97 -> 1)` (`180ms`). Backdrop fades `0 -> 1` (`150ms`). | No blur-heavy `backdrop-blur` entrance flicker. |
| **Dropdown Menus & Tabs** | `opacity` + `4px` directional offset (`150ms`). Active tab uses `layoutId="tab-indicator"` guarded by `reducedMotion` (instant snap if reduced). | Remove `/creators` clipped overflow container animation. |
| **Notifications & Toasts** | Slide in along edge (`translateY(8px)` / `opacity`, `200ms`) via unified `Sonner`. | Remove dual `Toaster` mount in `App.tsx`. |
| **Hover & Press Feedback** | `active:scale-[0.98]` on primary/secondary buttons (`100ms`). Cards transition `border-color` only (`150ms`). | Remove `.card:hover { transform: translateY(-4px) }` in `src/index.css`; remove `flex: 3` reflow in `HowItWorksCard` (`Index.tsx`); **delete `CustomCursor.tsx` completely**. |
| **Form Validation Feedback** | Inline alert mount (`opacity: 0 -> 1`, `150ms`) + focus outline transition (`100ms`). Avoid aggressive horizontal shake animations for vestibular safety. | Replace color-only red flashes with immediate icon + text error feedback. |
| **Loading & Progress Indicators** | Skeleton shimmer disabled under `prefers-reduced-motion` (solid subtle pulse or static muted surface). Progress bars animate `transform: scaleX(...)` cleanly over `300ms`. | **Remove `animate-ping`/`animate-bounce`/`animate-pulse` from static `"Live"` / `"Online"` status dots** across `DashboardOverview.tsx`, `PresenceIndicator.tsx`, `Admin*`, etc. (replace with solid dot + `"Live"` text badge). |
| **Drag & Drop** | Clean scale `1.01` + `box-shadow` elevation class toggled once on drag start (`dnd` in Resume/Portfolio builders) plus keyboard move up/down buttons. | Never leave idle floating animations on draggable cards. |
| **Expandable Accordions** | CSS grid `grid-template-rows: 0fr -> 1fr` + chevron `rotate(180deg)` (`180ms`). | Zero layout jump or unmounted height glitch. |
| **Decorative Ambient Motion** | **Retire** `ParallaxSection.tsx`, `HeroOrbit.tsx`, and the 4s `boxShadow` loop in `Index.tsx`. `ScrollReveal.tsx` becomes a lightweight single-pass `IntersectionObserver` fade (`once: true`, `y: 8px -> 0`, instant opacity `1` when reduced motion is enabled). | Prevents scroll-jank and battery drain on mobile devices. |

---

## 4. Accessibility & Failure Resilience Guarantees
1. **CSS Baseline Guardrail:** Add to `src/index.css` (and remove global `* { transition: ... }`):
   ```css
   @media (prefers-reduced-motion: reduce) {
     *, *::before, *::after {
       animation-duration: 0.01ms !important;
       animation-iteration-count: 1 !important;
       transition-duration: 0.01ms !important;
       scroll-behavior: auto !important;
     }
   }
   ```
2. **Never Trap Content at `opacity: 0`:** Any `ScrollReveal` component whose `IntersectionObserver` fails or fires slowly must default cleanly to visible or cap reveal delay at `0ms` so content is readable even if JS animation hooks fail.
