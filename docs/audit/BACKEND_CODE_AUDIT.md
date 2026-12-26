# StudentHub — Backend Source Code Audit (Phase 1)

**Audit Date:** 2026-12-26  
**Scope:** Static & targeted manual inspection of `585` backend JS files (`167` routes, `53` controllers, `35` services, `9` middlewares, `11` jobs, `2` workers, `5` socket modules, `backend/server.js`, `backend/db.js`).

---

## 1. Automated Syntax & Structural Summary
- **JS Syntax Check (`node --check` on all 585 files):** `585 / 585` passed (`0` syntax errors).
- **Circular `require()` Graph:** `0` circular dependencies detected across `backend/`.
- **Oversized Monolithic Files (`>1,000` lines):** `backend/routes/classrooms.js` (`2,162`), `admin.js` (`1,701`), `controllers/repairController.js` (`1,670`), `services/cronService.js` (`1,633`), `controllers/teamController.js` (`1,440`), `server.js` (`1,309`), `routes/community.js` (`1,289`), `controllers/resumeController.js` (`1,243`), `routes/quizzes.js` (`1,201`), `routes/studyGroups.js` (`1,137`), `routes/mentors.js` (`1,071`), `routes/news.js` (`1,051`).

---

## 2. Newly Discovered & Re-Confirmed Backend Defects

*(Payment/Auth/Security items SH-001–SH-013 are also tracked authoritatively in [MASTER_ISSUE_TRACKER.md](./MASTER_ISSUE_TRACKER.md).)*

| Finding ID | Severity | File(s) & Line Numbers | Defect Description & Verified Evidence |
|---|---|---|---|
| **PH1-SEC-01** | **CRITICAL** | `backend/routes/adminSiteContent.js:1–146`, `backend/server.js:806` | **Unauthenticated Admin CMS Write/Revert Endpoints:** `server.js:806` mounts `/api/admin/site-content` without `authMiddleware` or `adminMiddleware`, and `adminSiteContent.js` relies explicitly on caller middleware (`lines 7–8`). Any anonymous user can enable `maintenanceMode`, rewrite `SiteNavigation`, revert revisions, or inject XSS/deface `SiteContent`. |
| **PH1-SEC-04** | **CRITICAL** | `backend/routes/roommateAdmin.js:1–66`, `backend/server.js:803` | **Authenticated User Can Approve/Reject All Roommate ID Verifications:** Commented-out `// const { checkAdmin } = ...` (`line 7`). Routes `GET /verification-requests`, `POST /verification-requests/:id/approve`, `POST /verification-requests/:id/reject` apply `auth` only with zero role verification, exposing all pending student ID verification records and allowing self-approval. |
| **SH-001** | **CRITICAL** | `backend/routes/webhooks.js:15–30` | **Unsigned Stripe Webhook Acceptance (Confirmed Open):** When `STRIPE_WEBHOOK_SECRET` is unset, `POST /stripe` parses `JSON.parse(req.body)` unverified and confirms bookings + creates `PayoutTracking` rows + provisions video rooms. |
| **SH-002** | **CRITICAL** | `backend/routes/subscriptions.js:6–29` | **Free Tier Escalation Without Payment (Confirmed Open):** `POST /create-checkout-session` directly overwrites `user.subscriptionTier = tier` in MongoDB with no Stripe session or webhook confirmation. |
| **SH-003** | **CRITICAL** | `backend/routes/placementReferrals.js:49–50, 68, 86` | **Fixed Hardcoded Referral OTP `"123456"` (Confirmed Open):** `const mockOtp = "123456";` used for company referrer email verification. |
| **SH-004** | **HIGH** | `backend/controllers/roommateVerificationController.js:7, 25–31, 42–67` | **Volatile In-Memory OTP, `Math.random()`, and Logged Codes (Confirmed Open):** Uses weak PRNG + `Map()` (breaks across restarts/multi-instance) and logs code via `console.log`. |
| **PH1-BE-03** | **HIGH** | `backend/server.js:527, 657`, `backend/routes/webhooks.js:129–192` | **Middleware Order Bug Breaking `/daily` & `/assemblyai` Webhooks:** `server.js:527` mounts `webhooks.js` **before** `express.json()`. Inside `webhooks.js`, `POST /daily` (`line 129`) and `POST /assemblyai` (`line 168`) lack `express.json()` middleware and read `req.body` directly (`req.body.type` / destructuring), causing `req.body` to be `undefined` (`500 Webhook Error`). Duplicate mount at `L657` never runs because `L527` catches and fails first; both routes also lack webhook signature verification. |
| **PH1-SEC-02** | **HIGH** | `backend/routes/events.js:14–22` | **Unauthenticated External Event Ingestion Trigger:** `POST /api/events/sync` executes `ingestEvents(provider)` with zero authentication or admin guard. |
| **PH1-SEC-03** | **HIGH** | `backend/routes/colleges.js:676–715` | **Unauthenticated AI / ReDoS Endpoint:** `POST /api/colleges/recommend` has no auth or dedicated limiter, loads non-draft colleges into memory, builds unescaped `new RegExp(course, 'i')` from user input, and triggers Gemini calls if key configured. |
| **PH0-005** | **HIGH** | `backend/services/calendarService.js:6` | **Hardcoded Weak Encryption Key Fallback:** `process.env.ENCRYPTION_KEY || '12345678901234567890123456789012'` for Google Calendar OAuth token encryption. |
| **SH-007** | **HIGH** | `backend/routes/noteComments.js:170–181` | **Missing Ownership Check on Comment Helpful Status:** `POST /comments/:id/helpful` lets any authenticated user toggle `comment.is_helpful` on any note's comments. |
| **PH1-BE-01** | **MEDIUM** | `backend/middleware/admin.js:5` | **Unsafe `req.user.id` Dereference:** `adminMiddleware` accesses `req.user.id` without guarding `if (!req.user?.id)`, returning `500 Server error` instead of `401` if mounted without preceding auth middleware, and duplicates DB user lookup already performed in `middleware/auth.js`. |
| **PH1-INT-01** | **MEDIUM** | `backend/services/{geminiService,aiService,claudeService}.js`, `backend/routes/adminNews.js:47` | **Mock Data Returned From Production Services:** `geminiService` mocks ATS score (`Math.floor(Math.random()*40)+60`) when key absent; `aiService` schedules fake 5s `setTimeout` transcripts; `claudeService` returns canned prose (`generateNewsSummary` always returns mock string even with key!); unmounted `adminNews.js` simulates quota via `Math.random()`. |
| **PH1-BE-04** | **MEDIUM** | `22` locations across `backend/` (e.g., `routes/classrooms.js:1512,1576,1789`, `routes/community.js:42,204,586`, `routes/notes.js:85,311`, `services/cronService.js:995,1087`, `sockets/teamChat.js:103`) | **Empty `catch` Blocks Swallowing Errors Silently:** `22` catch blocks swallow exceptions without logging or surfacing failure state. |
| **PH1-BE-05** | **LOW** | `18` locations in `backend/routes/` & `controllers/` (e.g., `resumeController.js:632,636,640,671`, `adminAlumniRegistry.js:54,115,128`, `uploads.js:127,311`) | **Synchronous Filesystem Calls in Request Handlers:** Blocking `readFileSync` / `unlinkSync` / `statSync` inside HTTP request lifecycles stalls Node's event loop under load. |
| **PH1-BE-02** | **MEDIUM** | `backend/routes/syllabus.js:16–23` *(unmounted)* | **Unauthenticated Mass-Assignment Router:** `POST /` passes raw `req.body` into `new Syllabus(req.body)` with no auth middleware. Must harden before ever mounting. |
