# StudentHub — Frontend Performance & Bundle Report (Phase 5)

**Build Date:** 2026-12-26 (`npm run build` / `vite build`, exited `0` in `16.00s`)

## 1. Production Bundle Metrics (`vite build`)
- **Modules Transformed:** `4,763` (`src/` + dependencies)
- **Service Worker (`dist/sw.js` via VitePWA `injectManifest`):** `35.12 kB` (`dist/sw.mjs`, gzip `10.38 kB`), precaching **`260` entries (`8,089.13 KiB`)**.
- **Code Splitting:** Nearly all route pages use `React.lazy(...)` + `<Suspense>` in `src/App.tsx`, splitting individual route chunks down to `0.68 kB – 83.79 kB` (`CreatorsZone` `55.72 kB`, `Dashboard` `54.06 kB`, `AdminPanel` `81.92 kB`, `NotesHub` `83.79 kB`).

## 2. Largest Output Chunks (Optimization Targets Remaining)
| Asset | Uncompressed Size | Gzip Size | Notes |
|---|---|---|---|
| `dist/assets/react-pdf.browser-*.js` | `1,457.01 kB` | `488.99 kB` | Lazy-loaded PDF viewer bundle; exceeds Vite 500 kB advisory threshold. |
| `dist/assets/index-*.js` | `737.52 kB` | `221.74 kB` | Main shell / shared entry bundle; above 500 kB threshold (`PH1-CFG-02` dependency audit notes unused `zod` / `@stripe/stripe-js` / `sharp` in root `package.json`). |
| `dist/assets/vendor-charts-*.js` | `409.86 kB` | `110.21 kB` | Charting chunk (`recharts`). |
| `dist/assets/html5-qrcode-scanner-*.js` | `374.27 kB` | `110.26 kB` | Event/check-in QR scanner chunk. |
| `dist/assets/vendor-ui-*.js` | `341.80 kB` | `99.92 kB` | Radix UI shared vendor chunk. |

## 3. Runtime Performance & Scroll-Reveal Note
- **Observed Landing & Auth Performance:** Desktop (`1280x800`) and Mobile (`390x844`) loaded cleanly with `0` failed requests and `0` console errors.
- **PWA Precache Ceiling (`PH1-CFG-02`):** `vite.config.ts` permits large service-worker precache entries (`8,089.13 KiB`); excluding oversized PDF/QR chunks from upfront SW precache and pruning unused dependencies will tighten initial SW install bandwidth.
- **Instant Jump vs Incremental Scroll (`/` mobile):** Jumping instantaneously (`End` key) across the tall `~6643px` mobile document skipped intermediate intersection steps until scrolled incrementally; setting `rootMargin` or eager above/below-fold thresholds in `ScrollReveal` would smooth edge-case keyboard `End` jumps.
