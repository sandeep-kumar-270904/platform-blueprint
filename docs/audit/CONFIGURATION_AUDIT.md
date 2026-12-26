# StudentHub — Configuration & CI/CD Audit (Phase 1)

**Audit Date:** 2026-12-26  
**Scope:** Root & backend `package.json`, TypeScript configs (`tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`), ESLint (`eslint.config.js`), Vite/PWA (`vite.config.ts`), Vitest/Cypress configs, GitHub Actions (`.github/workflows/ci.yml`), `vercel.json`, and `DEPLOYMENT_GUIDE.md`.

---

## 1. Confirmed Configuration Defects

| Finding ID | Severity | File(s) & Lines | Problem & Impact | Recommended Fix |
|---|---|---|---|---|
| **PH0-001** | **HIGH** | `tsconfig.json:1–24`, `tsconfig.app.json:1–32`, `vite.config.ts` | Root `tsconfig.json` specifies `"files": []` with project references and sets `"strictNullChecks": false`, `"noImplicitAny": false`. Meanwhile `tsconfig.app.json` fails `npx tsc -p tsconfig.app.json --noEmit` with **244 TypeScript errors**, silently bypassed by `npm run build` (`vite build` uses esbuild transpilation without type checking). | Fix type errors incrementally and add `"typecheck": "tsc -p tsconfig.app.json --noEmit"` to `package.json` and CI. |
| **PH0-002** | **MEDIUM** | `eslint.config.js:1–28`, `tailwind.config.ts:197` | `npm run lint` exits `1` with **14 errors & 115 warnings**, even with `@typescript-eslint/no-unused-vars`, `@typescript-eslint/no-explicit-any`, and `no-empty` turned `"off"`. Crucially, 3 of those 14 ESLint errors are real **React Rules of Hooks violations** (`RoommateConnectionsView.tsx:54,56`, `useScholarshipCircles.ts:60`). | Resolve all 14 ESLint errors (starting with hooks violations), then gradually re-enable `no-empty` / hook warnings. |
| **PH0-007** | **MEDIUM** | `.github/workflows/ci.yml:27–37` | CI workflow runs Vitest with `continue-on-error: true` (masking broken frontend tests), omits `tsc` typecheck and `eslint`, omits `cd backend && npm ci` fail-gates on audit, and does not run Cypress. | Remove `continue-on-error: true`; add mandatory `npm run lint` and `typecheck` gates after Phase 1–5 cleanup. |
| **SH-012** | **HIGH** | `DEPLOYMENT_GUIDE.md:39` | Production deployment checklist explicitly recommends opening MongoDB Atlas IP Whitelist to `0.0.0.0/0`. | Replace with private peering / specific egress IPs / Atlas Access Control guidance. |
| **PH1-CFG-01** | **MEDIUM** | `vite.config.ts:46–55`, `frontend/package.json` vs `backend/.env` | In production build (`vite.config.ts:57`), `esbuild.drop` strips `['console', 'debugger']` on frontend, whereas `DEPLOYMENT_GUIDE.md` & `docs/09-setup-and-installation.md` disagree with actual code on env variable names (`VITE_API_BASE_URL` / `CLIENT_URL` in docs vs actual `VITE_API_URL` / `FRONTEND_URL` in code!). | Reconcile documentation (`09-setup-and-installation.md`, `DEPLOYMENT_GUIDE.md`) with actual code env vars (`ENVIRONMENT_REQUIREMENTS.md`). |
| **PH1-CFG-02** | **MEDIUM** | `vite.config.ts:24–28` (`VitePWA` `injectManifest`) | `maximumFileSizeToCacheInBytes` raised to `10 * 1024 * 1024` (10 MB) while precaching `259` entries (`8,038.49 KiB`) due to `1.45 MB` `react-pdf` + large chunks (`PlacementDashboard`, `RoommateFind`, `index`). Increases initial SW install bandwidth on mobile. | Review chunk splitting (`manualChunks`) and exclude non-critical massive worker PDF assets from eager SW precache. |
| **PH1-CFG-03** | **LOW** | `cypress.config.ts:10–14` | Cypress config references literal placeholder env strings (`[email protected]`) requiring pre-seeded users that do not match backend test seeding scripts. | Wire Cypress env cleanly to local test fixtures/CLI seeding docs in Phase 7. |

---

## 2. Documentation vs. Implementation Drift Summary (Task 8)

| Document | Documented Claim | Actual Code Reality |
|---|---|---|
| `docs/09-setup-and-installation.md:45–51` | Lists `CLIENT_URL`, `VITE_API_BASE_URL`, `VITE_SOCKET_URL`, `SMTP_HOST`, `SMTP_PORT`, `JWT_EXPIRES_IN` | Actual code reads `FRONTEND_URL`, `VITE_API_URL` (`VITE_SOCKET_URL` is unused!), and Gmail OAuth2/App Password (`EMAIL_USER`, `EMAIL_CLIENT_*`, `EMAIL_PASS`) |
| `docs/05-api-documentation.md:9–25` | Claims a standardized `{ success, data, message }` envelope across all REST responses | Actual endpoints return heterogeneous shapes (raw arrays, `{ message }`, `{ error }`, `{ user }`, `{ events }`, `{ classrooms }`) |
| `docs/06-auth-and-security.md:7, 36` | Describes stateless JWT authentication without DB lookup in `authMiddleware` | Updated `backend/middleware/auth.js` queries `User.findById` on every request to enforce `banned` & `deletedAt` flags (accurate security improvement, docs outdated) |
| `docs/10-testing-and-performance.md:21` | States *"200+ test assertions"* running `<1.5s`, Lighthouse `96/98/100/100`, `320KB` initial bundle | Actual Vitest suite has `137` assertions across `8` files (`8.4s` runtime), Vite main bundle is `733 kB` + `react-pdf` `1,457 kB`, and `1` Jest test suite (`auth.test.js`, `events.test.js`, etc.) is dominated by 2-line placeholders |
| `DEPLOYMENT_GUIDE.md:39` | Advises `0.0.0.0/0` Atlas whitelist | Confirmed `SH-012` insecure network posture |
| `docs/audit/BASELINE_AUDIT.md` & `ROUTE_INVENTORY.md` (Dec 20) | Listed `172` frontend pages, missing `npm run test` script, and 2 backend syntax failures (`recommendationController.js`, `ScholarshipDataSource.js`) | Outdated relative to current tree (`164` pages, `npm run test` present, `0` JS syntax errors across `585` files, `167` routes in `App.tsx`) |
