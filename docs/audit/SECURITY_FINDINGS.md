# Security Findings & Phase 1 Remediation Report

**Scope:** Authentication, authorization, secrets management, Socket.IO real-time channels, file uploads, global search, offline/service-worker state, and assessment code execution.  
**Constraint Compliance:** No secret values are exposed; no production databases were modified.

---

## Summary of Confirmed Findings

| ID | Severity | Area | File Location | Status |
|---|---|---|---|---|
| SEC-01 | **Critical** | Unauthenticated role-upgrade backdoor | `backend/routes/auth.js:42-57` | **Fixed** |
| SEC-02 | **Critical** | Hardcoded default admin (`admin@studenthub.com` / `admin123`) auto-seeded at boot | `backend/server.js:60-77` | **Fixed** |
| SEC-03 | **Critical** | Hardcoded / weak JWT, refresh, & session secret fallbacks (`"supersecret_antigravity_jwt_key_2026"`, `'your-secret-key'`, `'keyboard cat'`) | `backend/routes/roomRentals.js:22`, `auth.js`, `middleware/auth.js`, `settings.js`, `server.js`, `amas.js`, `community.js`, `learningSessions.js`, `news.js`, `noteComments.js` | **Fixed** |
| SEC-04 | **Critical** | Unsafe Node.js `vm` execution of untrusted user code (sandbox escape / RCE) | `backend/services/codeExecutionService.js`, `backend/routes/oa.js` | **Fixed** |
| SEC-05 | **Critical** | Unauthenticated Socket.IO connections, wildcard CORS (`origin: "*"`), client-spoofed `userId`, unvalidated room joins | `backend/server.js`, `backend/sockets/{teamChat,skillCircleChat,gdLiveSessions,liveSessions}.js` | **Fixed** |
| SEC-06 | **High** | Unauthenticated file uploads + private evidence/resumes/scholarship docs stored in public static `/uploads` | `backend/routes/uploads.js`, `scholarships.js`, `resumes.js`, `adminAlumniRegistry.js` | **Fixed** |
| SEC-07 | **High** | Frontend mock user/token fallback (`mock_id` / `mock_token`) + email-based admin bypass in `Header.tsx` | `src/hooks/useAuth.tsx:125`, `src/components/layout/Header.tsx:90` | **Fixed** |
| SEC-08 | **High** | Banned/deleted users not rejected in `authMiddleware`, `/login`, `/refresh`, or OAuth callbacks | `backend/middleware/auth.js`, `backend/routes/auth.js` | **Fixed** |
| SEC-09 | **High** | CAPTCHA only checked token truthiness + frontend used Turnstile dummy test key `1x00000000000000000000AA` | `backend/routes/auth.js`, `backend/middleware/captcha.js`, `src/pages/Auth.tsx` | **Fixed** |
| SEC-10 | **High** | OA answer keys, explanations, & hidden test cases leaked during `In Progress` attempts | `backend/routes/oa.js` | **Fixed** |
| SEC-11 | **Medium** | Service Worker caches & Workbox background sync queues retained across account logout/switch | `src/sw.ts`, `src/hooks/useAuth.tsx` | **Fixed** |
| SEC-12 | **Medium** | Recommendation token & controller PII/ownership gaps (`resumeSnapshot` leakage, missing resume ownership check, null `writtenBy` bypass) | `backend/controllers/recommendationController.js` | **Fixed** |
| SEC-13 | **Medium** | Global search returned `banned: true` / deleted users & mismatched `RoommateGroup` status | `backend/routes/search.js` | **Fixed** |
| SEC-14 | **Medium** | Role inconsistency (`adminRole: 'super_admin'` vs `'super'`, `role: 'moderator'` in `adminAltFunding.js`) | `src/components/layout/Header.tsx`, `backend/routes/adminAltFunding.js` | **Fixed** |

---

## Detailed Findings

### SEC-01 — Unauthenticated Test Role-Upgrade Endpoint (Critical)
- **Location:** `backend/routes/auth.js` (`PUT /api/auth/test/upgrade-role`, lines 42–57)
- **Root Cause:** Allowed any unauthenticated HTTP client to pass `{ email, role }` and promote any account to `admin` or `recruiter`.
- **Implemented Solution:** Permanently removed the endpoint from `backend/routes/auth.js`.
- **Evidence & Test Result:** Verified `PUT /api/auth/test/upgrade-role` returns `404` in `backend/tests/phase1Security.test.js` (**PASSED**).
- **Remaining Limitations:** None.

### SEC-02 — Hardcoded Default Admin Auto-Seeding (Critical)
- **Location:** `backend/server.js` (lines 60–77)
- **Root Cause:** Server boot automatically created `admin@studenthub.com` with hardcoded password `admin123` if absent.
- **Implemented Solution:** Removed automatic admin creation from `backend/server.js`. Added `backend/scripts/provisionAdmin.js`, an explicit CLI script requiring `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` (>= 12 chars, rejecting `admin123`).
- **Evidence & Test Result:** Verified via code inspection and startup check; live DB execution of `provisionAdmin.js` against Atlas is **BLOCKED** due to unreachable Atlas DNS.
- **Remaining Limitations:** Existing databases that already ran old seeding must rotate or remove `admin@studenthub.com` manually.

### SEC-03 — Weak / Hardcoded Secrets & Fallbacks (Critical)
- **Location:** `backend/routes/roomRentals.js:22`, `backend/routes/auth.js`, `backend/middleware/auth.js`, `backend/routes/settings.js`, `backend/server.js`, `backend/routes/{amas,community,learningSessions,news,noteComments}.js`
- **Root Cause:** Multiple files fell back to `'your-secret-key'`, `'your-refresh-secret'`, `'keyboard cat'`, and a hardcoded literal `"supersecret_antigravity_jwt_key_2026"`.
- **Implemented Solution:** Added `backend/config/secrets.js` (`getJwtSecret`, `getJwtRefreshSecret`, `getSessionSecret`, `validateDeploymentSecrets`). Deployed environments (`production`/`staging`) fail fast on startup if secrets are missing, short (<16 chars), or weak; dev/test generates ephemeral per-process CSPRNG secrets when unset. Replaced all hardcoded/fallback strings. Also updated `backend/auth/passport.js` and `backend/routes/auth.js` to register OAuth strategies only when real credentials exist (returning `503` if unconfigured).
- **Evidence & Test Result:** `validateDeploymentSecrets()` throws on weak secret in `production` mode in `phase1Security.test.js` (**PASSED**).
- **Remaining Limitations:** Production deployments must define `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `SESSION_SECRET` in environment variables before booting.

### SEC-04 & SEC-10 — Unsafe `vm` Code Execution & OA Answer-Key Exposure (Critical / High)
- **Location:** `backend/services/codeExecutionService.js`, `backend/routes/oa.js`, `src/pages/OASimulator.tsx`, `src/pages/OAResults.tsx`
- **Root Cause:** Node.js `vm.Script` ran untrusted user JS in-process; `oa.js` invented fallback test cases (`1, 2 -> 3`); `GET /api/oa/results/:attemptId` exposed `correctAnswer`, `explanation`, and hidden `testCases` while `status === 'In Progress'`; `POST /submit` lacked status/grace guards.
- **Implemented Solution:** Removed `vm` execution (`executeCode` now returns `executed: false`, `status: 'unavailable'`). Removed fake fallback test cases and fake coding scores (`maxScore` counts only graded aptitude items; coding drafts are saved without fake scoring). Added `sanitizeAttemptForInProgress` and `sanitizeCodingQuestion` to strip answer keys/explanations/hidden test cases prior to completion. Updated `OASimulator.tsx` and `OAResults.tsx` to communicate execution unavailability clearly.
- **Evidence & Test Result:** Verified in `phase1Security.test.js` (**PASSED**).
- **Remaining Limitations:** Automated coding grading requires provisioning a dedicated sandboxed execution runner (e.g., isolated container/microVM service with cgroups, seccomp, and no network).

### SEC-05 — Unauthenticated Socket.IO & Missing Room Authorization (Critical)
- **Location:** `backend/server.js`, `backend/sockets/{liveSessions,gdLiveSessions,teamChat,skillCircleChat}.js`, `backend/config/cors.js`, `src/lib/socket.ts`
- **Root Cause:** Socket.IO allowed `origin: "*"`, had no handshake auth middleware, accepted client-supplied `userId` on room joins, allowed unverified joins to user/recruiter/classroom/roommate/GD/brainstorm rooms, and lacked rate limiting.
- **Implemented Solution:** Added `corsOriginValidator` on Socket.IO, `io.use(authenticateSocket)` (verifying JWT/cookie and rejecting banned/deleted users), `attachSocketRateLimiter`, `isValidObjectId` / payload checks, and strict membership/ownership checks across all 10 room classes. Updated frontend socket consumers to pass `auth: { token }` and `withCredentials: true`.
- **Evidence & Test Result:** Verified unauthenticated rejection and unauthorized room join rejection vs. authorized join success in `phase1Security.test.js` (**PASSED**).
- **Remaining Limitations:** Live browser verification against all 10 Socket.IO room UIs with live Atlas DB is **BLOCKED** pending DB connectivity.

### SEC-06 — Unauthenticated Uploads & Public Exposure of Private Documents (High)
- **Location:** `backend/routes/uploads.js`, `scholarships.js`, `resumes.js`, `adminAlumniRegistry.js`, `backend/models/UploadedDocument.js`, `backend/utils/uploadSecurity.js`, `src/components/colleges/AddCollegeDialog.tsx`
- **Root Cause:** `/api/uploads`, `/multiple`, and `/evidence` had no auth/ban checks, accepted spoofed MIME headers without magic-byte verification, saved sensitive evidence/resumes/scholarship docs inside static `/uploads`, and lacked storage quotas.
- **Implemented Solution:** Added `auth`, `isNotBanned`, and `uploadRateLimiter`; implemented magic-byte validation (`validateUploadedFileContent`), filename sanitization, and 100MB per-user quota checks (`checkUserStorageQuota`). Separated private files into `backend/private_uploads/` (not statically served) and added authorized `GET /api/uploads/private/:id` (owner or admin/moderator only). Updated `scholarships.js`, `resumes.js`, and `adminAlumniRegistry.js` to store private files in `private_uploads/`. Added auth header to `AddCollegeDialog.tsx`.
- **Evidence & Test Result:** Verified 401 unauthenticated rejection, spoofed PNG rejection, private upload, owner 200 vs. other-user 403 retrieval in `phase1Security.test.js` (**PASSED**).
- **Remaining Limitations:** Previously uploaded files stored under `backend/uploads/` from prior sessions remain on their original paths unless migrated after inspecting DB references (`User.recruiterProfile.verificationDocUrl`, `RoomRental.verificationProof`, `ScholarshipApplication`).

### SEC-07, SEC-08, SEC-09, SEC-14 — Auth Bypass Fallbacks, Ban Enforcement, CAPTCHA & Roles (High / Medium)
- **Location:** `src/hooks/useAuth.tsx`, `src/components/layout/Header.tsx`, `src/pages/Auth.tsx`, `backend/middleware/{auth,captcha}.js`, `backend/routes/{auth,adminAltFunding,settings}.js`
- **Root Cause:** `useAuth.tsx` fell back to `mock_id`/`mock_token`; `Header.tsx` granted admin UI via `admin@studenthub.com` email check and checked `super_admin` instead of `super`; `auth.js`/`middleware/auth.js` did not reject banned users on all paths; `/register` only checked `Boolean(captchaToken)` while `Auth.tsx` hardcoded Turnstile's test site key.
- **Implemented Solution:** Removed `mock_id`/`mock_token` fallback in `useAuth.tsx`; removed email backdoor and fixed `super` role check in `Header.tsx`; enforced `banned` & `deletedAt` rejection in `authMiddleware`, `optionalAuth`, `/login`, `/refresh`, `/reset-password`, and OAuth callbacks; implemented real Turnstile/reCAPTCHA server verification in `captcha.js` (setting `captchaVerified: false` when unconfigured and exposing honest config via `GET /api/auth/config`); removed hardcoded dummy Turnstile key from `Auth.tsx` when `VITE_TURNSTILE_SITE_KEY` is absent; fixed `adminAltFunding.js` moderator check.
- **Evidence & Test Result:** Verified via `phase1Security.test.js` and `authStateCleanup.test.tsx` (**PASSED**); live Cloudflare Turnstile & OAuth provider round-trips are **BLOCKED** pending live provider keys.

### SEC-11, SEC-12, SEC-13 — SW Cache Isolation, Recommendation PII, & Search Hygiene (Medium)
- **Location:** `src/sw.ts`, `src/hooks/useAuth.tsx`, `backend/controllers/recommendationController.js`, `backend/routes/search.js`
- **Root Cause:** Workbox caches/queues persisted across user logout; `recommendationController.js` failed syntax and leaked raw `Resume` fields without ownership validation; `search.js` returned banned users.
- **Implemented Solution:** Added SW cache & `workbox-background-sync` IDB purge on `signOut()` and `/api/auth/*` transitions; repaired `recommendationController.js` with resume ownership check and `sanitizeResumeSnapshot` PII minimization; filtered `banned`/`deletedAt` users and `Rejected` rentals in `search.js`.
- **Evidence & Test Result:** Verified via `authStateCleanup.test.tsx` and `phase1Security.test.js` (**PASSED**).
