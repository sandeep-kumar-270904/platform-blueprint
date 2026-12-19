# StudentHub Restoration — Phase 1 Baseline Audit

**Audit Date:** 2026-12-20  
**Rollback Checkpoint:** Git tag `phase-1-rollback-checkpoint` at commit `fcb3d28` (clean working tree on branch `fix/manual-social-login`).

---

## 1. Environment & Manifest Inspection

### 1.1 Package Manifests & Lockfiles
- **Root / Frontend (`package.json`, `package-lock.json`)**:
  - React `18.3.1`, TypeScript `5.8.3`, Vite `5.4.19`, `vite-plugin-pwa` `1.3.0`, Vitest `4.1.5`, `@testing-library/react` `16.3.2`, Socket.IO Client `4.8.3`, `@marsidev/react-turnstile` `1.5.3`.
  - Scripts: `dev`, `build`, `build:dev`, `lint`, `preview`, `start:all`. (Note: no `test` script in root `package.json`; CI workflow calls `npm run test`, requiring `npx vitest run` locally until reconciled).
- **Backend (`backend/package.json`, `backend/package-lock.json`)**:
  - Express `5.2.1`, Mongoose `9.7.3`, Socket.IO `4.8.3`, `jsonwebtoken` `9.0.3`, `bcryptjs` `3.0.3`, `passport` (`google-oauth20`, `github2`, `linkedin-oauth2`), `express-rate-limit` `8.6.1`, `dompurify` `3.4.12`, `jsdom` `29.1.1`, `multer` `2.2.0`, `sharp` `0.35.3`, `@google/generative-ai` `0.24.1`, `stripe` `22.3.1`, Jest `30.4.2`, Supertest `7.2.2`, `mongodb-memory-server` `11.2.0`.

### 1.2 Environment Configuration Keys (Names Only — No Secret Values Exposed)
- **Root `.env`**: `YOUTUBE_API_KEY`
- **Backend `.env`**: `MONGO_URI`, `JWT_SECRET`, `PORT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `EMAIL_USER`, `EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN`, `BACKEND_URL`, `YOUTUBE_API_KEY`.
- **Missing Deployed-Environment Keys in `backend/.env`**: `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `FRONTEND_URL`, `GEMINI_API_KEY`, `TURNSTILE_SECRET_KEY` / `RECAPTCHA_SECRET_KEY`.

### 1.3 Database Connectivity Baseline
- **Production / Atlas URI (`MONGO_URI`)**: Live DNS SRV lookup failed in this environment (`querySrv ENOTFOUND _mongodb._tcp.cluster0.gznlyfi.mongodb.net`), causing `backend/server.js` startup to exit with code `1` during `npm run start:all`.
- **Isolated Test Database**: `mongodb-memory-server` (`11.2.0`) operates locally in-memory without touching any production database.

---

## 2. Baseline Verification Results (Pre-Implementation)

| Check | Command | Baseline Status | Details |
|---|---|---|---|
| Root TS project check | `npx tsc --noEmit` | **PASS (0)** | Root `tsconfig.json` uses project references (`files: []`) and delegates app checking to `tsconfig.app.json`. |
| App TS typecheck | `npx tsc -p tsconfig.app.json --noEmit` | **FAIL (Exit 2)** | Pre-existing type errors across pages/components/service worker (`914` output lines, including missing `zustand` in `src/services/userStatsService.ts`, missing `./components/theme-provider` in `src/App.tsx`, missing `User` properties in `useAuth.tsx`, `ServiceWorkerGlobalScope` DOM lib types in `src/sw.ts`). |
| Frontend production build | `npm run build` | **PASS (Exit 0)** | Built `4734` modules + `dist/sw.js` (`231` precache entries) in `36.99s`. |
| Backend syntax check | `node --check` on all `.js`/`.cjs` | **FAIL (2 files)** | 1) `backend/controllers/recommendationController.js:10` (`SyntaxError: Invalid destructuring assignment target`)<br>2) `backend/models/ScholarshipDataSource.js:56` (`SyntaxError: Unexpected token 'default'`) |
| Frontend unit tests | `npx vitest run` | **FAIL (Exit 1)** | `2 passed` (`src/tests/auth.test.tsx`, `src/tests/events.test.tsx`), `2 failed` in `src/components/notifications/NotificationBell.test.tsx` (`TypeError: Cannot read properties of undefined (reading 'getItem')` at `NotificationBell.tsx:39` and `:59`). |
| Backend Jest tests | `cd backend && npm test` | **PASS (Exit 0)** | `6 passed` test suites (`7 passed` placeholder/smoke tests in `auth.test.js`, `events.test.js`, `health.test.js`, `reservations.test.js`, `resume.test.js`, `teams.test.js`). |

---

## 3. Separation of Baseline Failures vs. Phase 1 Regressions
- **Baseline Pre-Existing Failures**:
  - `npx tsc -p tsconfig.app.json --noEmit` pre-existing TypeScript mismatches across ~50 unrelated UI files and `src/sw.ts` typing.
  - `backend/controllers/recommendationController.js` & `backend/models/ScholarshipDataSource.js` syntax errors (fixed in Task 2).
  - `NotificationBell.test.tsx` `localStorage` undefined failure in Vitest (fixed in Phase 1).
  - External Atlas DNS failure (`ENOTFOUND`) when running against configured Atlas `MONGO_URI`.
- **Phase 1 Regressions Introduced**: **None** (verified in `PHASE_1_TEST_RESULTS.md`).
