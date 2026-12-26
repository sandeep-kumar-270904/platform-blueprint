# StudentHub — Feature Dependency Map (Phase 2)

Mapping cross-module dependencies and shared platform services to ensure Phase 3–6 repairs avoid duplicating existing infrastructure or breaking downstream callers.

---

## 1. Core Foundation Services (Every Feature Depends Here)
```text
[Auth & JWT Middleware] (backend/middleware/auth.js, config/secrets.js, routes/auth.js)
  ├──> [User Model] (111 backend references; stores role, adminRole, is_verified_host, institutionId, banned, deletedAt, subscriptionTier)
  ├──> [Upload & Media Service] (routes/uploads.js + UploadedDocument model + local disk storage)
  ├──> [Notification Service] (services/notificationService.js + Notification model + Socket.IO `join_user_room`)
  ├──> [Email Service] (services/emailService.js + Nodemailer OAuth2)
  └──> [Frontend HTTP Client & Socket Helper] (src/lib/api.ts, main.tsx fetch wrapper, src/lib/socket.ts)
```

---

## 2. Domain Dependency Chains & Critical Blockers

| Target Feature | Direct Upstream Dependencies | Shared Services Involved | Current Dependency Breakpoint |
|---|---|---|---|
| **Mock Interviews (`F-044`)** | `Mentor Directory (F-063)` -> `User Auth (F-002)` + `MentorProfile` | `routes/mentors.js`, `slotExpirationWorker`, `videoService`, `webhooks.js` | `F-063` throws `500 isMentorBookingReady is not defined`, blocking all mentor discovery & mock interview booking |
| **Paid Mentor Bookings (`F-064`)** | `Mentor Availability` -> `Stripe Checkout` -> `Stripe Webhook (F-067)` -> `Payout Ledger` -> `Daily Video Room` | `stripe`, `webhooks.js`, `videoService.js`, `notificationService`, `emailService` | `F-067` accepts unsigned webhooks (`SH-001`); `Daily` fallback fails if webhook body parser missing (`PH1-BE-03`) |
| **Recorded Session Recaps (`F-033`, `F-065`)** | `Daily Recording Complete` -> `Daily Webhook (F-034)` -> `AssemblyAI Transcription` -> `AssemblyAI Webhook (F-034)` | `aiService.js`, `webhooks.js` | Both webhook receivers sit before `express.json()` (`500`, `PH1-BE-03`) + mock transcripts when key missing |
| **Placement Referrals (`F-048`)** | `User Auth` + `CompanyPrep (F-043)` + `Resume Builder (F-053)` -> `Work Email OTP (SH-003)` -> `ReferrerProfile` | `emailService`, `placementSearchService`, `notificationService` | `mockOtp = "123456"` & missing `emailService` dispatch compromise trust verification |
| **Alumni Connections & Mentorship (`F-069`–`F-072`)** | `User Auth` -> `Alumni Registry / Profile Claim (F-068)` -> `Connection Graph (F-069)` -> `Direct Messaging (F-070)` | `routes/alumniConnections.js`, `routes/ai.js`, Socket.IO | `AlumniConnectionsHub` / `Events` / `Opportunities` / `Knowledge` hit `"coming soon"` dead ends (`SH-010`) + XSS risk (`PH1-SEC-05`) |
| **OA Coding Assessments (`F-042`)** | `Placement Profile` + `OADefinition` -> `Sandboxed Code Runner` -> `OAAttempt` + `Readiness Dashboard (F-039)` | `codeExecutionService.js`, `dashboardCache` | `codeExecutionService` is intentionally disabled (`unavailable`) until isolated microVM/container runner exists |
| **Team Hunt & Collaboration (`F-008`, `F-080`, `F-081`)** | `User Auth` -> `Team CRUD` -> `Applications / Invites` -> `TeamMember` + `TeamChat` -> `Command Center Collabs (F-008)` | `teamController.js`, `teamInviteController.js`, `sockets/teamChat.js`, `notificationService` | Duplicate `getMyTeams` in `teamController.js` |
| **Scholarships & Aid (`F-075`–`F-077`)** | `User Auth` + `Institution` -> `Scholarship` -> `Essay Bank / Templates` -> `Application` -> `Institution Allocation` | `scholarshipController`, `essayBankController`, `geminiService` | `ScholarshipTemplate` broken `EssayBank` ref (`PH1-DB-01`); empty `scholarshipCircleController` & `complianceController` stubs (`SH-009`) |
| **Global AI Features (`F-038`, `F-053`, `F-058`, `F-073`)** | `User Auth` + `GeminiUsage` quota tracker -> `GEMINI_API_KEY` -> `@google/generative-ai` | `geminiService.js`, `routes/ai.js`, `routes/aiPaths.js`, `routes/colleges.js` | When `GEMINI_API_KEY` is unset, services silently emit fake random scores/mock strings (`PH1-INT-01`) |
| **Hostel & Rental Search (`F-092`, `F-093`)** | `User Auth` -> `VITE_API_URL` env config -> `Hostel` / `RoomRental` models | `src/lib/api.ts` (bypassed by 12 direct `localhost:5000` callers!) | 12 frontend files fail on any non-localhost deployment (`PH0-004`) |

---

## 3. Shared Service Duplication & Consolidation Opportunities
1. **Frontend API Clients:** `src/lib/api.ts` exists with token injection and `VITE_API_URL` handling, yet `242` files read `localStorage.getItem('token')` directly and `17` files either hardcode `localhost:5000` or call relative `/api/`. Consolidating onto `api` / `buildApiUrl` fixes all decoupled deploy issues cleanly.
2. **Data Export:** Both `GET /api/users/me/export` (`routes/users.js`) and `POST /api/settings/request-data-export` (`routes/settings.js`) exist with overlapping partial exports. Merge into one authoritative full-account export service.
3. **Notification UI:** Both `NotificationBell.tsx` (tested & active in `Header.tsx`) and legacy `NotificationCenter.tsx` connect independent Socket.IO listeners. Unify into one shared notification subscriber.
4. **Q&A Systems:** `routes/qa.js` backs `QABoard.tsx` (wired), while `DoubtSolving.tsx` / `QuestionDetail.tsx` (`SH-006`) use hardcoded mocks instead of `routes/qa.js`. Reuse `routes/qa.js` rather than building a second Q&A backend.
