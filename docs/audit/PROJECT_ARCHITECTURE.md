# StudentHub — Project Architecture (Phase 0 Discovery)

**Audit Baseline Date:** 2026-12-26  
**Repository Branch / Commit:** `ui-ux/phase-1-design-proposal` synced with `main` at `d8aa1f0`  
**Scope:** Structural discovery of actual files on disk (no code modifications, schemas unchanged).

---

## 1. Root Repository & Workspace Layout

```text
platform-blueprint/
├── .github/workflows/ci.yml       # GitHub Actions CI (frontend Vitest continue-on-error, backend Jest, vite build)
├── backend/                       # Node.js / Express 5 CommonJS API, Mongoose ODM, Socket.IO, cron jobs & workers
│   ├── auth/                      # Passport strategies (Google, GitHub, LinkedIn)
│   ├── config/                    # CORS validator, news RSS sources, fail-fast secret loader
│   ├── controllers/               # 53 request handler / business logic modules
│   ├── jobs/                      # 11 cron / scheduled maintenance jobs
│   ├── middleware/                # 9 middleware modules (JWT/cookie auth, RBAC, ban/suspension, CAPTCHA, rate limit, multer, sanitize)
│   ├── models/                    # 268 Mongoose schemas
│   ├── private_uploads/           # Restricted upload directory (served via authorized /api/uploads/private/:id)
│   ├── routes/                    # 167 Express router files (148 mounted, 21 unmounted — some via aliases)
│   ├── scripts/                   # Seeding & CLI admin provisioning (quizSeed.js, provisionAdmin.js)
│   ├── services/                  # 35 backend service modules (Gemini, Stripe/webhooks, email, video, calendar, notifications, etc.)
│   ├── sockets/                   # 5 Socket.IO room/security modules
│   ├── tests/                     # 8 Jest + Supertest + mongodb-memory-server test suites
│   ├── uploads/                   # Publicly served static uploads (express.static)
│   ├── utils/                     # Shared helpers (logger, uploadSecurity, etc.)
│   ├── workers/                   # 2 expiration polling workers (slots, repair quotes)
│   ├── db.js                      # MongoDB Atlas connection with non-prod mongodb-memory-server fallback
│   └── server.js                  # Express + HTTP + Socket.IO server entrypoint (1,308 lines)
├── cypress/                       # 3 Cypress E2E support/spec files (innovation-dashboard.cy.ts)
├── docs/                          # 65 markdown docs (01–13 architecture series, docs/audit/*, docs/design/*)
├── public/                        # Static PWA/web assets
├── src/                           # React 18 + TypeScript + Vite SPA frontend
│   ├── components/                # 348 TSX/TS UI & feature components (including shadcn/ui primitives)
│   ├── config/                    # Navigation & shell config (navigation.ts)
│   ├── hooks/                     # 65 custom hooks + AuthContext (useAuth.tsx)
│   ├── lib/                       # Axios API client (api.ts), authenticated socket helper (socket.ts), utilities
│   ├── pages/                     # 164 page files mapped across 167 React Router routes
│   ├── services/                  # 1 frontend service (userStatsService.ts)
│   ├── tests/                     # 8 Vitest + React Testing Library suites (plus 1 co-located test in components/notifications/)
│   ├── App.tsx                    # Root providers, Suspense/lazy route tree (412 lines)
│   ├── main.tsx                   # React root, global fetch credentials='include' patch, PWA registerSW
│   └── sw.ts                      # VitePWA injectManifest service worker (Workbox caches + auth cache cleanup + push)
├── DEPLOYMENT_GUIDE.md            # Decoupled Vercel (frontend) + Render/persistent Node (backend) guide
├── package.json                   # Frontend manifest & root concurrently runner (`npm run dev`)
├── vercel.json                    # Vercel SPA rewrite & cache headers
├── vite.config.ts                 # Vite + SWC/React + PWA + `/api` & `/socket.io` dev proxy -> :5000
└── vitest.config.ts               # Vitest jsdom test config
```

---

## 2. Actual Technology Stack

| Layer | Technology & Version (`package.json`) | Notes |
|---|---|---|
| **Frontend Core** | React `^18.3.1`, TypeScript `^5.8.3`, Vite `5.4.19` (`@vitejs/plugin-react` + SWC in Vitest), `react-router-dom` `^6.30.1` | SPA with `React.lazy()` code splitting (except eager `Auth`) and `vite-plugin-pwa` `^1.3.0` (`injectManifest`) |
| **UI & Styling** | Tailwind CSS `^3.4.17`, Radix UI primitives, `lucide-react` `^0.462.0`, `framer-motion` `^12.23.24`, `recharts` `^2.15.4`, `leaflet` `^1.9.4`, `next-themes` `^0.3.0`, `sonner` `^1.7.4` | Mixed Toast systems (`sonner` + Radix `Toaster` + `sweetalert2`) |
| **Frontend State & Data** | `@tanstack/react-query` `^5.83.0`, `axios` `^1.18.1`, `window.fetch` (patched in `src/main.tsx`), React Context (`AuthProvider`, `AppShell`), `react-hook-form` `^7.61.1` + `zod` `^3.25.76`, `i18next` `^26.3.4` | Inconsistent API clients: shared `src/lib/api.ts` exists, yet 284 files reference `localhost:5000`, 10 omit `VITE_API_URL`, and 4 use relative `fetch('/api/...')` |
| **Backend Runtime & API** | Node.js (CI `20`), Express `^5.2.1` (CommonJS), `socket.io` `^4.8.3`, `cors` `^2.8.6`, `express-rate-limit` `^8.6.1`, `express-session` `^1.19.0`, `cookie-parser` `^1.4.7`, `morgan`, `winston` `^3.19.0` | Monolithic Express server (`backend/server.js`) mounting 170+ `app.use()` entries alongside inline Mongoose seeding and cron `setInterval` loops |
| **Database & Storage** | MongoDB + Mongoose `^9.7.3`; local disk `multer` `^2.2.0` + `sharp` `^0.35.3`; `mongodb-memory-server` `^11.2.0` | `backend/db.js` falls back to `.local-mongodb` persistent memory server in non-production when primary `MONGO_URI` fails |
| **Auth & Security** | `jsonwebtoken` `^9.0.3`, `bcryptjs` `^3.0.3`, `passport` (`google-oauth20`, `github2`, `linkedin-oauth2`), `@marsidev/react-turnstile` `^1.5.3`, `dompurify` `^3.4.12`, `sanitize-html` `^2.17.6`, `xss-clean` `^0.1.4` | Dual JWT transport (`Authorization: Bearer` header + HTTP cookie `accessToken`) + `sessionSecret` for OAuth state |
| **External Integrations** | `@google/generative-ai` `^0.24.1`, `stripe` `^22.3.1`, `nodemailer` `^9.0.3`, `googleapis` `^173.0.0`, `web-push` `^3.6.7`, `@jitsi/react-sdk` `^1.4.4`, `rss-parser` `^3.13.0` | Plus direct Google Drive hero MP4 proxy + local disk cache in `backend/routes/video.js` |
| **Testing** | Vitest `4.1.9` + `@testing-library/react` `^16.3.2` + `jsdom` `^29.1.1`; Jest `^30.4.2` + Supertest `^7.2.2`; Cypress (`cypress/e2e/innovation-dashboard.cy.ts`) | Root `tsc -p tsconfig.app.json --noEmit` fails (244 TS errors) and `npm run lint` fails (14 errors, 115 warnings); `vite build` succeeds using esbuild |

---

## 3. Frontend Architecture

- **Boot & Network Patch (`src/main.tsx`)**: Wraps `window.fetch` globally to inject `credentials: 'include'` on all browser requests, registers `src/sw.ts` via `virtual:pwa-register`, loads `src/i18n`, and mounts `<App />`.
- **Root Provider & Shell (`src/App.tsx`, `src/components/layout/AppShell.tsx`)**:
  - `QueryClientProvider` (`retry: false` on 4xx or network `status === undefined`, `refetchOnWindowFocus: false`) -> `AuthProvider` -> `TooltipProvider` -> `BrowserRouter` -> `AnnouncementBanner` -> `MaintenanceModeWrapper` -> `ErrorBoundary` -> `ShellRouterWrapper` (`AppShell`).
- **Routing (`src/App.tsx`)**:
  - `167` `<Route>` entries spanning `164` page files (`131` wrapped in `<ProtectedRoute>`, `36` public, `21` `/admin*` routes).
  - Note: `<ProtectedRoute>` (`src/components/auth/ProtectedRoute.tsx`) checks **only** authentication (`Boolean(user)`), **not** `user.role === 'admin'`; admin gating on frontend routes relies on individual page components (`AdminPanel`, etc.) or UI hiding, making independent backend `admin` middleware enforcement critical.
- **State & Contexts**:
  - 7 `createContext` definitions in `src/`: `AuthContext` (`src/hooks/useAuth.tsx`), `AppShell` navigation context (`src/components/layout/AppShell.tsx`), plus 5 UI primitive contexts (`carousel`, `chart`, `form`, `sidebar`, `toggle-group`).
  - `242` frontend files directly read `localStorage.getItem('token')` rather than strictly consuming `useAuth().token` or HTTP-only cookies.
- **PWA / Offline Layer (`src/sw.ts`)**:
  - Injects precache manifest and Workbox runtime caches (`upcoming-bookings-cache`, `team-hunt-cache`, `skill-swap-cache`, `workbox-background-sync` IDB queue). `AuthProvider.signOut()` sends `CLEAR_AUTH_CACHES` and deletes `workbox-background-sync` on sign-out.

---

## 4. Backend Architecture

- **HTTP + Express Pipeline (`backend/server.js`)**:
  1. `dotenv.config()` loads `.env` / `.env.staging` / `.env.production` + runs `validateDeploymentSecrets()` (fail-fast in `production`/`staging`).
  2. Starts background crons & workers (`classroomCron`, `studyGroupCron`, `fraudDetectionJob`, `slotExpirationWorker`, `quoteExpirationWorker`, `learningResourceCron`, plus inline `setInterval` reminder/cleanup loops inside `connectDB().then(...)`).
  3. Mounts `/api/webhooks` with `express.raw()` **before** `express.json()` for raw Stripe webhook signature verification (note: `/api/webhooks` is also mounted a second time later at line 657).
  4. CORS (`corsOriginValidator` from `backend/config/cors.js`), cookie/session/Passport init, Morgan HTTP logger piped to Winston (`backend/utils/logger.js`).
  5. Rate limiting (`authLimiter`, global limiters) + **172 `app.use()` mount statements** connecting 148 route files (including 20 duplicate or multi-router mount paths).
- **Database Layer (`backend/db.js`, `backend/models/`)**:
  - Mongoose `^9.7.3` connects to `process.env.MONGO_URI` (`maxPoolSize: 100`, `serverSelectionTimeoutMS: 5000`).
  - If `MONGO_URI` fails (e.g., offline / Atlas DNS `ENOTFOUND`), in non-production (`ALLOW_LOCAL_DEV_DB !== 'false'`), `db.js` automatically starts a persistent `MongoMemoryServer` writing WiredTiger data to `backend/.local-mongodb`.
  - Contains `268` Mongoose schema files (`156` with `.index()`, `140` with field-level `index`/`unique`, `7` currently unreferenced outside tests).
- **Real-Time Socket.IO Architecture (`backend/server.js` + `backend/sockets/`)**:
  - Authenticated via `io.use(authenticateSocket)` (`backend/sockets/socketSecurity.js`), which verifies JWT from `socket.handshake.auth.token` or `accessToken` cookie, rejects `banned` or `deletedAt` accounts, attaches `socket.authUser`, validates `ObjectId`s, and enforces per-socket rate limiting.
  - Domain handlers cover classroom chat/participants, study-group rooms/typing, forum/Q&A/community rooms, private `user_{id}` & `recruiter_{id}` rooms, roommate/group chats, brainstorm sessions, live quiz (`liveSessions.js`), GD live (`gdLiveSessions.js`), team chat (`teamChat.js`), and skill-circle chat (`skillCircleChat.js`).

---

## 5. Authentication & Authorization Architecture

- **Primary Auth (`backend/routes/auth.js`, `backend/middleware/auth.js`)**:
  - Password hashing via `bcryptjs`, access JWT signed with `getJwtSecret()`, refresh flow via `getJwtRefreshSecret()`, HTTP cookies (`accessToken`) alongside Bearer tokens stored in `localStorage`.
  - `authMiddleware` (`protect`) extracts Bearer or cookie token, queries `User`, enforces `!user.deletedAt` and `!user.banned` (`403`), and populates `req.user`.
  - RBAC middlewares across `backend/middleware/`: `admin.js`, `auth.js` (`admin` export), `roleAuth.js`, `checkSuspended.js`, `isNotBanned.js`, `captcha.js`.
- **OAuth (`backend/auth/passport.js`)**:
  - Google (`passport-google-oauth20`), GitHub (`passport-github2`), and LinkedIn (`passport-linkedin-oauth2`), registered conditionally only when non-mock credentials exist; redirects frontend with `#token=...` (handled by `AuthProvider.fetchUser`).
- **Bot Protection (`backend/middleware/captcha.js`, `src/pages/Auth.tsx`)**:
  - Server verifies Cloudflare Turnstile / Google reCAPTCHA when configured and exposes auth config via `GET /api/auth/config`.

---

## 6. Build, Deployment & Structural Risks

1. **Dual Deployment Topology Constraints**: `DEPLOYMENT_GUIDE.md` decouples Vercel (`vercel.json` static SPA) + persistent Node server (Render/Railway).
   - **Frontend URL Mismatch Risk**: `10` frontend files hardcode `http://localhost:5000` without reading `VITE_API_URL`, and `4` files call relative `fetch('/api/...')` — all 14 will fail when hosted cross-origin on Vercel unless normalized onto `src/lib/api.ts`.
   - **Ephemeral Disk Risk**: Uploaded files (`backend/uploads/`, `backend/private_uploads/`), local Mongo dev cache (`backend/.local-mongodb`), Winston logs (`logs/*.log`), and cached hero demo MP4 (`backend/.video-cache/`) are stored on local container filesystem, which resets on redeploy/ephemeral hosts unless moved to object storage (S3/R2/GCS).
2. **Database Network Recommendation Risk (`SH-012`)**: `DEPLOYMENT_GUIDE.md:39` still instructs opening MongoDB Atlas IP whitelist to `0.0.0.0/0`.
3. **Critical Unpatched Containment Gaps Found in This Working Copy**:
   - `SH-001` (`backend/routes/webhooks.js:16-30`): still parses unverified JSON when `STRIPE_WEBHOOK_SECRET` is unset.
   - `SH-002` (`backend/routes/subscriptions.js:6-29`): `POST /create-checkout-session` directly sets `user.subscriptionTier` without any payment verification.
   - `SH-013` (`backend/routes/payments.js`): unmounted legacy payment router still retains `/mock-success` and mock quiz purchase logic.
4. **Disconnected Routes & Mounting Hygiene (`SH-008`)**:
   - `20` duplicate/shared `app.use()` mounts in `backend/server.js`.
   - `21` unmounted backend route files vs `25` unmatched `/api/*` endpoints called from `src/`.
5. **Type Safety & Lint Debt**: `tsconfig.json` delegates to `tsconfig.app.json` which currently fails with **244 TS errors**, masked in `npm run build` (`vite build`) because Vite strips types via esbuild without running `tsc`; `npm run lint` fails with **14 errors and 115 warnings**; CI (`ci.yml`) runs Vitest with `continue-on-error: true` and runs neither `tsc` nor `eslint`.
