# StudentHub — Phased Feature Implementation & Remediation Plan (Phase 2 Output)

Prioritized roadmap for **Phases 3–8**, ordered strictly by user safety, security impact, broken core functionality, and feature dependencies (never by convenience).

---

## Stage 1 — P0: Critical Security & Broken Core Containment (Phase 3/4 First Batch)
1. **Lock Down Unprotected Admin & Moderation Routes (`PH1-SEC-01`, `PH1-SEC-04`, `PH1-SEC-02`, `PH1-BE-01`):**
   - Apply `[authMiddleware, adminMiddleware]` on `backend/routes/adminSiteContent.js` (`/api/admin/site-content`) and `backend/routes/roommateAdmin.js` (`/api/admin/roommates`).
   - Add `authMiddleware` + `adminMiddleware` to `POST /api/events/sync` (`routes/events.js`).
   - Add `!req.user?.id` guard to `backend/middleware/admin.js` and add role checks to `<ProtectedRoute>` for `/admin/*` UI routes (`PH0-006`).
2. **Fail-Closed Stripe Webhooks & Payment Checkout (`SH-001`, `SH-002`, `SH-013`, `PH1-BE-03`):**
   - Reject unsigned `POST /api/webhooks/stripe` when `STRIPE_WEBHOOK_SECRET` is absent (`webhooks.js`).
   - Remove direct `user.subscriptionTier = tier` mutation in `POST /api/subscriptions/create-checkout-session`; create real Stripe Checkout Sessions and fulfill tiers solely via verified webhooks.
   - Delete or sanitize unmounted `backend/routes/payments.js` (`mock-success`, `mock_pi_123`).
   - Add route-level `express.json()` + webhook auth tokens/HMAC verification to `/api/webhooks/{daily,assemblyai}`.
3. **Replace Weak/Hardcoded OTPs & Stop Secret/Token Email Logging (`SH-003`, `SH-004`, `SH-005`, `PH0-005`):**
   - `placementReferrals.js`: Replace `mockOtp = "123456"` with hashed CSPRNG `crypto.randomInt(100000, 1000000)`, expiry, attempt limit, and `emailService` dispatch.
   - `roommateVerificationController.js`: Move OTPs out of in-memory `Map()` + `Math.random()` + `console.log` into persisted DB records with hashed CSPRNG codes.
   - `emailService.js`: Never print full HTML reset/verify links in stdout when SMTP is unconfigured.
   - `calendarService.js`: Replace hardcoded fallback `ENCRYPTION_KEY` with validated secret helper.
4. **Restore Broken `/api/mentors` & Secure `noteComments` / `colleges/recommend` (`PH2-BE-01`, `SH-007`, `PH1-SEC-03`, `PH1-SEC-05`):**
   - Implement/export `isMentorBookingReady(mentor)` in `backend/routes/mentors.js` to fix the `500` crash blocking `Mentors.tsx` (`F-063`) and `MockInterviews.tsx` (`F-044`).
   - Add parent `Note.uploadedBy` ownership verification in `noteComments.js:170-181`.
   - Escape RegExp inputs, add `optionalAuth`/rate limiting, and cap queries in `POST /api/colleges/recommend`.
   - Sanitize `post.content` with `DOMPurify` in `AlumniKnowledgePage.tsx:98`.

---

## Stage 2 — P1: Repair Crashes, Disconnected Core Workflows & Hardcoded Frontends
1. **Fix Frontend Crashes & Hooks Violations (`PH1-FE-01`, `PH1-FE-02`, `PH1-FE-04`):**
   - `RoommateConnectionsView.tsx`: Move hooks above conditional `return null`.
   - `useScholarshipCircles.ts`: Extract `useCircleDetails` hook out of `getCircleDetails`.
   - `CreatorsZone.tsx`: Restore missing state setters (`setReviewItem`, `setIsReviewModalOpen`) & resolve TypeScript errors.
   - Fix `TS` compile errors in `EventDetail.tsx`, `QuizTake.tsx`, and `DashboardOverview.tsx` (`PH0-001`, `PH1-FE-05`).
2. **Reconnect Broken Endpoints & Replace Mock Q&A (`SH-006`, `PH0-003`, `PH0-004`):**
   - Wire `DoubtSolving.tsx` / `QuestionDetail.tsx` / `QnAFeed.tsx` to live `/api/qa/questions` with real ownership (`F-046`).
   - Fix `CareerSimulator.tsx` (`/api/simulator/simulate` -> `/api/career-simulator`) and `NotesHub.tsx` (`/api/study-sessions` -> `/api/learning-sessions`).
   - Standardize the `17` frontend files hardcoding `localhost:5000` or relative `/api/` onto shared `src/lib/api.ts` base URL logic.
   - Deduplicate `backend/server.js` double-mounted routes (`SH-008`, keeping `/api/auth` behind `authLimiter` cleanly!) and duplicate `getMyTeams` in `teamController.js`.
3. **Jobs & Recruiter Scope Resolution (`F-049`, `F-050`):**
   - Product decision needed before Stage 2 build: implement secured `backend/routes/jobs.js` + `recruiter.js` against `Job`/`JobApplication` models OR cleanly sunset `/jobs` & `/recruiter/verify` while preserving `/tracker`.
4. **Fix Broken Schema Ref (`PH1-DB-01`, `PH1-DB-02`):**
   - Repair `ScholarshipTemplate.js:5` `ref: 'EssayBank'`, clean `36` duplicate Mongoose schema indexes (`RepairProvider`, `AlumniProfile`, etc.).

---

## Stage 3 — P2: Complete Partial Features, Reconcile Unmounted Modules & Honest AI
1. **Unmounted Backend Modules (`22` routers vs `16` unrouted pages):**
   - Audit security & product need for `workshops.js`, `developerApi.js`, `successStories.js`, `recommendations.js`, `certifications.js`, `reviews.js`, `push.js`, `adminNews.js`, `quizAssignments.js`. Mount verified routes OR remove dead frontend callers cleanly.
   - Reconcile `PublicTestimonialForm.tsx` (needs backend `/api/testimonials` or removal) and `DailyHacks.tsx` (`PH2-FE-01`).
2. **Resolve Alumni "Coming Soon" & Repair Edit Controls (`SH-010`):**
   - Complete or remove `"coming soon"` actions in `AlumniConnectionsHub`, `AlumniEventsPage`, `AlumniKnowledgePage`, `AlumniOpportunitiesPage`, and `AdminRepairPanel`.
3. **AI & Integration Honesty (`PH1-INT-01`):**
   - Replace silent random mock scores/paths in `geminiService.js`, `ai.js`, `aiPaths.js`, and `aiService.js` with structured `503` / explicit `"AI unavailable without API key"` responses so users never mistake simulated text/scores for real analysis.
4. **OA Code Sandbox (`F-042`):**
   - Integrate an isolated container/microVM runner if live coding tests are required; otherwise mark OA challenges as MCQ/offline-evaluated in UI.

---

## Stage 4 — P3: Hygiene, Performance, Test Coverage & CI Enforcement (Phases 7–8)
1. Replace the `6` trivial backend Jest placeholder tests + `events.test.tsx` with real Supertest + MongoDB integration tests.
2. Convert `18` `*Sync` fs operations (`PH1-BE-05`), paginate `238` unbounded `.find()` queries (`PH1-DB-03`), fix `62` N+1 loops (`PH1-DB-04`), and eliminate `81` silent empty `catch` blocks (`PH1-BE-04`, `PH1-FE-06`).
3. Remove confirmed obsolete files (`complianceController.js`, `scholarshipCircleController.js`, `claudeService.js`, unused widgets), patch `npm audit` advisories (`PH1-CFG-02`), and remove `continue-on-error: true` from `.github/workflows/ci.yml` (`PH0-007`).
