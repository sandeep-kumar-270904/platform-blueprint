# StudentHub — Phase 4 Security Baseline

**Assessment Scope:** StudentHub MERN Application (`src/` React + TypeScript + Vite frontend, `backend/` Express 5 + Mongoose + Socket.IO API)  
**Baseline Commit Reference:** Post-Phase 3 commit `efe1dc0` + Phase 4 security remediation patches  
**Environment:** Local isolated development/test environment (`NODE_ENV=test` with `mongodb-memory-server` for verification; `task-11376` dev daemon on ports `5000`/`8080`). No secrets, tokens, or PII values are printed in this report.

## 1. Entry Points & Exposure Surface
- **Web Frontend (`src/main.tsx`, `src/App.tsx`):** SPA served on `:8080` in dev; communicates with `:5000` `/api/*` and Socket.IO WebSocket channel via cookie/Bearer authentication.
- **Backend HTTP API (`backend/server.js`):** Express 5 server mounting `cors`, HTTP security headers middleware, `express.json`/`urlencoded` (`10mb`), `sanitizeMiddleware` (recursive DOMPurify over `body`/`query`/`params`), `cookieParser`, `express-session`, `passport`, raw-body Stripe/provider webhook router (`/api/webhooks` mounted *before* `express.json`), rate limiters (`globalLimiter`, `authLimiter`), and 60+ domain routers.
- **Real-Time Transport (`backend/server.js` + `backend/sockets/socketSecurity.js`):** Socket.IO server requiring JWT handshake authentication (`authenticateSocket`), room ObjectId validation (`isValidObjectId`), and per-socket rate limiting (`attachSocketRateLimiter`).
- **Static & Private Storage:** Public disk uploads under `/uploads` and private verification/evidence artifacts under `backend/private_uploads/evidence` served exclusively through owner/admin-gated `GET /api/uploads/private/:id`.

## 2. Sensitive Data Categories
1. **Authentication Credentials & Tokens:** Bcrypt password hashes, short-lived JWT access tokens, HTTP-only `sameSite: 'lax'` refresh/access cookies (`secure: true` in production), OAuth tokens, OTP codes (referrals, roommates, email verification, password reset).
2. **Identity & Academic PII:** Email addresses, student/alumni institutional verification documents, resumes, referral evidence, roommate verification documents.
3. **Commercial & Financial Records:** Stripe checkout sessions, webhook events (`StripeEvent` idempotency store), subscription tiers, paid plan entitlements.
4. **AI Usage & Prompts:** User queries, resume content, study prompts transmitted to Google Gemini / configured AI services (`aiService.js`, `geminiService.js`).

## 3. Core Security Controls Verified Present at Baseline
- `backend/config/secrets.js`: Fails fast in `production`/`staging` when `JWT_SECRET`, `JWT_REFRESH_SECRET`, or `SESSION_SECRET` is missing, weak, or under 16 chars; generates ephemeral CSPRNG secrets per process in dev/test.
- `backend/config/cors.js`: Strict origin allowlist (`FRONTEND_URL` + localhost/RFC1918 LAN only outside production).
- `backend/routes/webhooks.js`: Fail-closed Stripe signature verification via `stripe.webhooks.constructEvent` with persistent `StripeEvent` deduplication.
- `backend/routes/uploads.js`: Magic-byte content inspection (`validateUploadedFileContent`), per-user storage quota enforcement, Sharp re-encoding on images, and private owner/admin retrieval checks with `X-Content-Type-Options: nosniff`.
- **Previously Closed Phase 1 / Phase 3 Controls Confirmed Active:** `PH1-SEC-01`..`04`, `SH-001`..`005`, `SH-007`..`008`.
- **Newly Identified & Remediated in Phase 4:** `PH4-SEC-01`..`06` and open `PH1-SEC-05`.
