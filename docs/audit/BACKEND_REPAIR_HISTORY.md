# StudentHub — Backend Repair History (Phase 3)

Chronological changelog of Phase 3 engineering batches applied on top of commit `7dca87b`.

---

### Batch A/B — Server Mounts, Middleware Ordering & Webhooks
- `backend/server.js`: Consolidated `18` duplicate `app.use()` registrations (`SH-008`), preserved raw-body `/api/webhooks` before `express.json()` and `/api/auth` behind `authLimiter`.
- `backend/middleware/admin.js`: Added `!req.user?.id -> 401` guard (`PH1-BE-01`), `.select().lean()`, and unified `role === 'admin' || adminRole` support.
- `backend/routes/webhooks.js`: Enforced fail-closed `503` when `STRIPE_WEBHOOK_SECRET` unset (`SH-001`); fixed `/daily` raw HMAC verification (`X-Webhook-Signature`) and `/assemblyai` `express.json()` + secret verification (`PH1-BE-03`).
- `backend/routes/repairRoutes.js`: Enforced `adminMiddleware` on `/admin/*`, added `GET /providers` before `/:id` (`PH2-BE-02`), and moved `module.exports` to EOF.

### Batch C — Authorization, Cryptography, OTP Persistence & Log Redaction
- `backend/routes/adminSiteContent.js`: Enforced router-level `authMiddleware, adminMiddleware` (`PH1-SEC-01`).
- `backend/routes/roommateAdmin.js`: Enforced router-level `auth, adminMiddleware` (`PH1-SEC-04`).
- `backend/routes/events.js`: Enforced `authMiddleware, adminMiddleware` on `POST /sync` (`PH1-SEC-02`).
- `backend/routes/noteComments.js`: Enforced parent `Note.user_id` ownership/admin check on `POST /comments/:id/helpful` (`SH-007`).
- `backend/routes/colleges.js`: Added `optionalAuth`, `qaPostLimiter`, regex escaping, and `.select().limit(20).lean()` to `POST /recommend` (`PH1-SEC-03`).
- `backend/routes/placementReferrals.js`: Replaced `"123456"` OTP (`SH-003`) with CSPRNG 6-digit SHA-256 hash, dispatched via `emailService`, and stripped OTP fields from JSON responses.
- `backend/models/RoommateProfile.js` + `backend/controllers/roommateVerificationController.js`: Replaced `Math.random()` / in-memory `Map()` / stdout OTP log (`SH-004`) with DB-persisted SHA-256 OTP, `15m` expiry, and `5`-attempt cap (`429`).
- `backend/services/emailService.js`: Stopped logging raw `htmlContent` (containing reset/verify URLs) when `EMAIL_USER` is unconfigured (`SH-005`).
- `backend/services/calendarService.js`: Replaced hardcoded fallback `ENCRYPTION_KEY` (`PH0-005`) with deployed-env validation + `scryptSync(getSessionSecret(), ...)` dev fallback.

### Batch D — Database Schema & Duplicate Controller Fixes
- `backend/models/ScholarshipTemplate.js`: Fixed `ref: 'EssayBank'` -> `'EssayResponse'` (`PH1-DB-01`).
- `backend/models/{RepairProvider,PortfolioPage,LiveSession,AlumniProfile,MentorProfile}.js`: Resolved all `5` startup duplicate-index warnings (`PH1-DB-02`).
- `backend/controllers/teamController.js`: Removed duplicate `exports.getMyTeams`.

### Batch E/F — Broken Core Handlers, Billing Security, Honest AI & Disconnected Routes
- `backend/routes/mentors.js`: Defined `isMentorBookingReady(mentor)` fixing `500` crash on `GET /api/mentors` & `/recommendations` (`PH2-BE-01`).
- `backend/routes/subscriptions.js` + `webhooks.js`: Removed direct DB tier mutation (`SH-002`); wired real Stripe Checkout session creation + fail-closed `503` + webhook subscription fulfillment.
- `backend/routes/users.js`: Escaped ReDoS characters in `/api/users/search`.
- `backend/services/aiService.js` + `routes/ai.js` + `routes/aiPaths.js`: Stopped fake `5s` transcript DB writes and returned honest `503` `{ unavailable: true }` when `GEMINI_API_KEY` missing (`PH1-INT-01`).
- `backend/routes/recruiter.js` *(NEW)* & `backend/server.js`: Implemented `POST /api/recruiter/verify` (`PH2-DIS-01`) and mounted `/api/workshops`, `/api/dev`, `/api/recommendations`, `/api/success-stories`, `/api/certifications`, and `/api/reviews` (`PH0-003`).

### Batch G–I — Regression Verification & Audit Updates
- Created `backend/tests/phase3BackendRepairs.test.js` (`10` Jest integration tests); full backend Jest (`9/9` suites, `27/27` tests) & frontend Vitest (`8/8` files, `36/36` tests) green.
