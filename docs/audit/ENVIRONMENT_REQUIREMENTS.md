# StudentHub — Environment & Infrastructure Requirements (Phase 0 Discovery)

**Updated:** 2026-12-26  
**Security Rule Compliance:** Variable names only — zero secret values, credentials, or tokens are printed.

---

## 1. Existing `.env` Files in Working Directory (Keys Only)

- **Root `.env`** (1 key): `YOUTUBE_API_KEY`
- **`backend/.env`** (15 keys): `MONGO_URI`, `JWT_SECRET`, `PORT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `EMAIL_USER`, `EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN`, `BACKEND_URL`, `YOUTUBE_API_KEY`
- **Keys Missing from `backend/.env` Needed for Full Production Feature Coverage:** `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `FRONTEND_URL`, `ENCRYPTION_KEY`, `GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY` (or `RECAPTCHA_SECRET_KEY`), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `DAILY_API_KEY`.

---

## 2. Frontend Environment Variables (`src/` — `import.meta.env.*`)

| Variable | Referenced In | Default / Fallback | Required In | Purpose |
|---|---|---|---|---|
| `MODE` | `vite.config.ts` / Vite built-in | `'development'` / `'production'` | Built-in | Controls production build stripping (`console`, `debugger`) |
| `VITE_API_URL` | `src/lib/api.ts`, `src/hooks/useAuth.tsx`, `src/lib/socket.ts`, ~274 API callers *(10 files omit it!)* | `'http://localhost:5000'` | Deployed frontend (Vercel) | Backend API & Socket.IO origin |
| `VITE_DEMO_VIDEO_URL` | `src/pages/Index.tsx` | `'/api/video/hero-demo'` | Optional | Overrides landing Hero demo MP4 URL |
| `VITE_JITSI_DOMAIN` | `src/pages/MeetingRoom.tsx` | Public Jitsi fallback or configured domain | Optional (Video meetings) | Jitsi domain for classroom/meeting rooms |
| `VITE_TURNSTILE_SITE_KEY` | `src/pages/Auth.tsx` | Unset (widget disabled cleanly) | Deployed Auth CAPTCHA | Cloudflare Turnstile public site key |
| `VITE_VAPID_PUBLIC_KEY` | `src/pages/NotificationSettings.tsx` | Unset | Optional (Web Push) | Public VAPID key for browser push subscriptions |

---

## 3. Backend Environment Variables (`backend/` — `process.env.*`, 43 Total)

### 3.1 Core Runtime, Database & Security Secrets
| Variable | Primary Consumer(s) | Requirement & Fallback Behavior | Risk / Notes |
|---|---|---|---|
| `NODE_ENV` | `server.js`, `db.js`, `secrets.js`, `cors.js`, `logger.js` | Defaults to dev behavior | `production` / `staging` enables strict secret validation, strict CORS, and disables `.local-mongodb` fallback |
| `PORT` | `backend/server.js` | `5000` default | API HTTP + Socket.IO listening port |
| `MONGO_URI` | `backend/db.js`, tests/scripts | Required in `production`/`staging`; dev falls back to `backend/.local-mongodb` | Note: `MONGODB_URI` is also referenced in auxiliary/migration scripts |
| `MONGODB_URI` | Helper/seed scripts | Secondary alias for `MONGO_URI` | Standardize onto `MONGO_URI` in Phase 3/8 |
| `ALLOW_LOCAL_DEV_DB` | `backend/db.js` | `'true'` unless explicitly `'false'` in non-prod | Enables automatic `MongoMemoryServer` local fallback when Atlas DNS/network fails |
| `JWT_SECRET` | `backend/config/secrets.js`, `auth.js` | **Fail-fast** in `production`/`staging` (<16 chars or weak literal rejected); ephemeral CSPRNG in dev | Set in `backend/.env` |
| `JWT_REFRESH_SECRET` | `backend/config/secrets.js`, `routes/auth.js` | **Fail-fast** in `production`/`staging`; ephemeral CSPRNG in dev | Missing from local `backend/.env` |
| `SESSION_SECRET` | `backend/config/secrets.js`, `server.js` | **Fail-fast** in `production`/`staging`; ephemeral CSPRNG in dev | Used by `express-session`; missing from `backend/.env` |
| `ENCRYPTION_KEY` | `backend/services/calendarService.js:6` | **WEAK DEFAULT:** `'12345678901234567890123456789012'` | **Security risk** if unset in production (`calendarService` OAuth token encryption) |
| `FRONTEND_URL` | `backend/config/cors.js`, `routes/auth.js`, `payments.js`, etc. | Localhost regex allowed in non-prod; `null` in prod | **Mandatory in production** for CORS allowlist and OAuth/payment redirects |
| `BACKEND_URL` | `backend/auth/passport.js`, `routes/auth.js` | `'http://localhost:5000'` | Used to construct OAuth callback URLs |
| `LOG_LEVEL` | `backend/utils/logger.js` | `'info'` | Winston logging verbosity |
| `DISABLE_RATE_LIMIT_FOR_TESTS` | `backend/middleware/rateLimiter.js` | Disabled by default | Must **never** be `'true'` in production |

### 3.2 Authentication, OAuth, Email & Bot Protection
| Variable | Consumer(s) | Requirement & Fallback Behavior |
|---|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `passport.js`, `routes/auth.js`, `calendarService.js` | Passport strategy skipped (`503` on route) if unset or `MOCK_*` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `passport.js`, `routes/auth.js` | Passport strategy skipped if unset or `MOCK_*` |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | `passport.js`, `routes/auth.js` | Passport strategy skipped if unset or `MOCK_*` |
| `EMAIL_USER`, `EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN`, `EMAIL_PASS` | `services/emailService.js` | If `EMAIL_USER` missing (and `MOCK_EMAIL !== 'true'`), logs full HTML to stdout (`SH-005`) |
| `MOCK_EMAIL` | `services/emailService.js` | Captures emails to `mockEmailOutbox` array for tests |
| `TURNSTILE_SECRET_KEY`, `RECAPTCHA_SECRET_KEY` | `middleware/captcha.js`, `routes/auth.js` | Bot check skipped / reported via `/api/auth/config` if unset |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_USERNAME`, `ADMIN_FULL_NAME` | `backend/scripts/provisionAdmin.js` | Explicit CLI admin seeding inputs (min 12-char password required) |

### 3.3 Payments, AI, Video, News & Push
| Variable | Consumer(s) | Requirement & Fallback Behavior |
|---|---|---|
| `STRIPE_SECRET_KEY` | `routes/webhooks.js`, `mentors.js`, `payments.js`, `adminFinancials.js`, `adminMentorsOverview.js` | Falls back to `'sk_test_mock'` (**must fix/fail closed on payment endpoints**) |
| `STRIPE_WEBHOOK_SECRET` | `routes/webhooks.js` | **SH-001 Critical:** Currently falls back to unsigned `JSON.parse(req.body)` if unset! |
| `GEMINI_API_KEY`, `GOOGLE_API_KEY` | `services/geminiService.js` + AI routes | Falls back to mock/random responses when unset (`this.isMock = true`) |
| `CLAUDE_API_KEY` | `services/claudeService.js` (orphan) | Optional / legacy AI provider |
| `ASSEMBLYAI_API_KEY` | `routes/webhooks.js`, `services/aiService.js` | Optional transcription webhook/service |
| `DAILY_API_KEY` | `services/videoService.js` | Optional Daily.co room creation; falls back/Jitsi when unset |
| `YOUTUBE_API_KEY` | `services/youtubeService.js`, `jobs/learningResourceCron.js` | Curated learning resource discovery |
| `NEWS_API_KEY` | `services/newsFetcherService.js` | Optional external news; skips NewsAPI when unset (`NEWS_API_KEY is not set`) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `routes/push.js` (unmounted), `services/notificationService.js` | Needed only if `/api/push` Web Push is enabled |

---

## 4. Infrastructure & Deployment Assumptions

1. **Decoupled Hosting (`DEPLOYMENT_GUIDE.md`, `vercel.json`)**:
   - Frontend hosted on Vercel (`npm run build` -> `dist/`), rewriting all routes to `/index.html`.
   - Backend hosted on a persistent Node host (Render/Railway) because of `Socket.IO` WebSockets and long-running `node-cron` / `setInterval` jobs.
2. **Database Reachability**:
   - Production requires a cloud MongoDB cluster (e.g. Atlas) reachable from the backend host. (`DEPLOYMENT_GUIDE.md` currently suggests `0.0.0.0/0` -> tracked as `SH-012`.)
   - Local development transparently uses `backend/.local-mongodb` via `mongodb-memory-server` when Atlas DNS fails.
3. **Filesystem State Assumptions (Fragile on Ephemeral Containers)**:
   - `backend/uploads/` (public user uploads), `backend/private_uploads/` (sensitive verification/scholarship/resume docs), `backend/.video-cache/` (33 MB hero demo MP4), `backend/logs/` (`error.log`, `combined.log`), and `backend/.local-mongodb/` all write directly to local disk.
4. **CI Assumptions (`.github/workflows/ci.yml`)**:
   - Runs on Node `20`, runs Vitest with **`continue-on-error: true`** (masks frontend test failures), runs Jest (`cd backend && npm test`), and runs `npm run build` — **does not run `tsc` or `eslint`**.
