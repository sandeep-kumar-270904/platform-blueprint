# Phase 1 Changelog

**Rollback Checkpoint:** Git tag `phase-1-rollback-checkpoint` (commit `fcb3d28`)  
**Scope:** Critical syntax repairs, authentication/secrets hardening, Socket.IO security, upload/search/offline cache isolation, unsafe assessment execution removal, and route/module reconciliation.

---

## Backend Files Added
- `backend/config/secrets.js` — Centralized secret loader/validator (`getJwtSecret`, `getJwtRefreshSecret`, `getSessionSecret`, `validateDeploymentSecrets`); enforces non-default secrets in `production`/`staging` and ephemeral CSPRNG dev fallbacks.
- `backend/config/cors.js` — Shared strict CORS origin allowlist (`isOriginAllowed`, `corsOriginValidator`) used by both Express and Socket.IO.
- `backend/scripts/provisionAdmin.js` — Explicit CLI admin provisioning script requiring `ADMIN_EMAIL` and `ADMIN_PASSWORD` (>= 12 chars).
- `backend/sockets/socketSecurity.js` — Socket.IO handshake JWT/cookie authenticator (`authenticateSocket`), ObjectId/string validators, and per-socket event rate limiter.
- `backend/models/UploadedDocument.js` — Metadata & ownership model for uploaded public/private files (`ownerId`, `storageKey`, `visibility`, `category`, `size`).
- `backend/utils/uploadSecurity.js` — Filename sanitization, magic-byte file content verification, per-user storage quota check, and isolated `private_uploads` path management.
- `backend/tests/phase1Security.test.js` — Isolated `mongodb-memory-server` integration & negative authorization test suite covering Tasks 2–6.

## Backend Files Modified
- `backend/controllers/recommendationController.js` — Repaired invalid destructuring & undefined `resumeSnapshot` references; enforced `Resume` ownership; minimized PII in public token responses (`sanitizeResumeSnapshot`); fixed `Notification` schema fields and null `writtenBy` authorization bypass.
- `backend/models/ScholarshipDataSource.js` — Moved `isStale` inside `scholarshipDataSourceSchema` definition.
- `backend/services/apiSyncService.js` — Reset `isStale = false` on sync success/partial and set `isStale = true` in `flagStaleDataSources`.
- `backend/services/geminiService.js` — Added `draftRecommendation(relationship, resumeSnapshot, requestNotes)` with mock fallback.
- `backend/middleware/auth.js` — Used `getJwtSecret()`, rejected `banned` (`403`) and `deletedAt` (`403`) users in `authMiddleware` and `optionalAuth`.
- `backend/middleware/captcha.js` — Added real server-side verification for Cloudflare Turnstile (`TURNSTILE_SECRET_KEY`) and reCAPTCHA (`RECAPTCHA_SECRET_KEY`); honestly sets `req.captchaVerified = false` when unconfigured.
- `backend/auth/passport.js` — Registered OAuth strategies only when non-mock credentials exist; exported `isProviderConfigured`.
- `backend/routes/auth.js` — Removed `PUT /test/upgrade-role`; wired `verifyCaptcha` on `/register`; enforced `banned`/`deletedAt` checks across `/register`, `/login`, `/refresh`, `/reset-password`, and OAuth callbacks; added `GET /config`; replaced query `?token=` OAuth redirect with `#token=`.
- `backend/routes/settings.js`, `roomRentals.js`, `news.js`, `amas.js`, `community.js`, `learningSessions.js`, `noteComments.js` — Replaced hardcoded/fallback JWT & refresh secrets with `backend/config/secrets.js`.
- `backend/routes/adminAltFunding.js` — Fixed moderator check (`req.user.role !== 'admin' && req.user.adminRole !== 'moderator' && req.user.adminRole !== 'super'`).
- `backend/server.js` — Called `validateDeploymentSecrets()`; removed hardcoded `admin@studenthub.com` / `admin123` seeding; enforced `corsOriginValidator` on Express & Socket.IO; secured session secret; wired `authenticateSocket`, event rate limiting, strict room membership checks across all rooms, and multi-room disconnect cleanup.
- `backend/sockets/{teamChat,skillCircleChat,gdLiveSessions,liveSessions}.js` — Enforced verified `socket.authUser.id` identity, payload validation, and host/membership permissions.
- `backend/routes/uploads.js`, `scholarships.js`, `resumes.js`, `adminAlumniRegistry.js` — Required auth + ban check + rate limits + magic-byte checks + quotas on uploads; isolated private documents to `backend/private_uploads/` with authorized `GET /api/uploads/private/:id`.
- `backend/routes/search.js` — Filtered out `banned: true` / `deletedAt` users, rejected rentals, and corrected `RoommateGroup` status filter (`open`).
- `backend/services/codeExecutionService.js` & `backend/routes/oa.js` — Removed unsafe Node.js `vm` code execution and fake fallback test cases/scores; stripped answer keys & hidden test cases during `In Progress` attempts; enforced timer/status checks on submission and added `GET /api/oa/capability`.

## Frontend Files Added / Modified
- `src/lib/socket.ts` — Added `createAuthenticatedSocket` & `getAuthToken` helper.
- `src/tests/authStateCleanup.test.tsx` — Added Vitest tests verifying unauthenticated state (`null` instead of mock user) and logout cache/token cleanup.
- `src/hooks/useAuth.tsx` — Removed `mock_id` / `mock_token` fallbacks; added `User` role/profile fields; parsed `#token=` OAuth hash; added `clearOfflineUserState()` on `signOut`.
- `src/components/layout/Header.tsx` — Removed `admin@studenthub.com` email backdoor and fixed `adminRole === 'super'`.
- `src/pages/Auth.tsx` — Removed hardcoded Turnstile dummy key (`1x00000000000000000000AA`) when `VITE_TURNSTILE_SITE_KEY` is unconfigured; surfaced `account_banned` / `account_deleted` OAuth errors.
- `src/components/notifications/NotificationBell.tsx` — Used `getAuthToken()` cleanly, skipped fetching/sockets when unauthenticated, and authenticated Socket.IO connections.
- `src/components/colleges/AddCollegeDialog.tsx` — Added `Authorization` header and `credentials: 'include'` on `/api/uploads/multiple`.
- `src/hooks/useTeamChat.ts`, `useClassroomChat.ts`, `src/components/skill-swap/CirclesView.tsx`, `src/components/study-groups/GroupChat.tsx`, `src/pages/StudyGroupDetail.tsx`, `src/components/virtual-classroom/MeetingSidebar.tsx`, `src/pages/MeetingRoom.tsx`, `src/pages/CollaborativeQuizPlay.tsx`, `src/pages/LiveQuizHost.tsx`, `src/pages/LiveQuizPlay.tsx`, `src/pages/MyQuizzes.tsx`, `src/components/NotificationCenter.tsx`, `src/pages/dashboard/RepairRequests.tsx` — Updated Socket.IO client initialization to pass `auth: { token }` and `withCredentials: true` (and fixed `RepairRequests.tsx` `join_user_room` event name).
- `src/sw.ts` — Added `CLEAR_AUTH_CACHES` handler, purged user caches & Workbox background sync queues on auth transitions, and excluded `/api/auth/` & `/api/uploads/private/` from caching.
- `src/pages/OASimulator.tsx` & `src/pages/OAResults.tsx` — Updated API URL handling and clearly communicated disabled automated code execution (`Draft Only` / `Execution Unavailable — Draft Saved`).

## Audit Deliverables Created
- `docs/audit/BASELINE_AUDIT.md`
- `docs/audit/SECURITY_FINDINGS.md`
- `docs/audit/MODULE_REGISTRY.md`
- `docs/audit/ROUTE_INVENTORY.md`
- `docs/audit/DEPENDENCY_MAP.md`
- `docs/audit/PHASE_1_CHANGELOG.md`
- `docs/audit/PHASE_1_TEST_RESULTS.md`
- `docs/audit/UNRESOLVED_ISSUES.md`
