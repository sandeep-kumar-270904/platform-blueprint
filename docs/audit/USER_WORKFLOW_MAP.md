# StudentHub — Full-Stack User Workflow Map (Phase 2)

This document traces end-to-end execution paths (`User Action -> Page/Component -> State/API Client -> Route -> Auth/RBAC -> Controller/Service -> Database -> Response -> UI Feedback`) across core StudentHub modules and pinpoints exact breakpoints or vulnerabilities.

---

## 1. Authentication & Session Restoration Flow (`F-001`, `F-002`, `F-003`) — Status: **Verified (`A`)**
```text
User visits / or /auth -> AuthProvider mounts (src/hooks/useAuth.tsx)
  └─> fetch(`${VITE_API_URL}/api/auth/session`, { Authorization: Bearer <token>, credentials: 'include' })
        └─> backend/routes/auth.js (optionalAuth)
              ├─ Valid access token/cookie -> User.findById -> 200 { authenticated: true, user }
              ├─ Expired access + valid refreshToken cookie -> rotate JWTs -> setCookies -> 200 { authenticated: true, user, token }
              └─ Missing/invalid tokens -> clearAuthCookies -> 200 { authenticated: false, user: null }
                    └─> useAuth clears localStorage.token cleanly without 401 console errors
```
- **Observed Behavior:** Executed via `POST /api/auth/register` (`201`), `POST /api/auth/login` (`401` invalid / `200` valid), and `GET /api/auth/session` (`200` valid & `200 { authenticated: false }` for stale Bearer token).
- **Remaining Gap (`F-004`):** Password reset & verify-email tokens fall back to console HTML dump (`SH-005`) when SMTP env vars (`EMAIL_USER`, `EMAIL_CLIENT_*`) are absent.

---

## 2. Command Center Dashboard & Collaborations (`F-007`, `F-008`) — Status: **Verified (`A`)**
```text
Authenticated user opens /dashboard (Dashboard.tsx)
  └─> useCommandCenterData + Dashboard.tsx fetch in parallel:
        ├─ GET /api/dashboard/summary       -> 200 { stats, achievements }
        ├─ GET /api/dashboard/profile       -> 200 user metrics & readiness
        ├─ GET /api/dashboard/notifications -> 200 recent notifications
        └─ GET /api/dashboard/my-collaborations -> 200 TeamMember + Team + TeamApplication + Idea aggregation
```
- **Breakpoint Found & Repaired Before Phase 2 Audit:** `MyCollaborations.tsx` polled `/api/dashboard/my-collaborations` every 5s while the backend route was missing (`404`); registered & verified `200`.
- **Remaining UI Gap (`PH1-FE-05`):** `DashboardOverview.tsx` has 4 minor `tsc` prop mismatches against `LoadingSkeleton`/`EmptyState` that require type cleanup in Phase 5.

---

## 3. Virtual Classrooms Discovery & Host Creation (`F-030`, `F-031`, `F-034`) — Status: **Verified (`A`) / Webhook Broken (`H`)**
```text
Student opens /classrooms (VirtualClassroom.tsx) -> GET /api/classrooms -> 200 public + invite-only cards (Free)
Host submits Create Classroom modal -> POST /api/classrooms (routes/classrooms.js:397)
  └─> authMiddleware -> checks (user.is_verified_host || user.role === 'admin')
        ├─ Unverified Student -> 403 "Host verification required" (VERIFIED IN LIVE PROBE!)
        └─ Verified Host / Admin -> saves VirtualClassroom -> 201
Daily.co / AssemblyAI webhook callback -> POST /api/webhooks/daily or /assemblyai
  └─> BREAKPOINT (PH1-BE-03): server.js:527 mounts webhooks BEFORE express.json(); subroutes lack body parser & signature verification -> req.body === undefined -> 500!
```

---

## 4. Mentors Directory & Mock Interviews Booking (`F-044`, `F-063`, `F-066`, `F-067`) — Status: **Broken (`H`) & Mock (`D`)**
```text
Student opens /mentors OR /placement/mock-interviews
  └─> useMentors() -> GET /api/mentors (backend/routes/mentors.js:93)
        └─> BREAKPOINT (PH2-BE-01): mentors.filter(m => !isMentorBookingReady(m))
              └─> ReferenceError: isMentorBookingReady is not defined -> HTTP 500 Server Error! (VERIFIED LIVE!)

Paid Tier Upgrade Flow (SH-002):
  └─> POST /api/subscriptions/create-checkout-session (routes/subscriptions.js:6)
        └─> BREAKPOINT (CRITICAL SECURITY): Skips Stripe Checkout completely, immediately writes user.subscriptionTier = tier -> 200 { success: true }!

Stripe Webhook Flow (SH-001):
  └─> POST /api/webhooks/stripe (routes/webhooks.js:15)
        └─> BREAKPOINT (CRITICAL SECURITY): When STRIPE_WEBHOOK_SECRET is absent, parses unsigned JSON body & confirms paid booking + creates PayoutTracking!
```

---

## 5. Notes Hub Upload, Study Session Tracking & Comments (`F-017`, `F-018`, `F-020`, `F-021`) — Status: **Partial (`C`) / Disconnected (`G`)**
```text
Student opens /notes (NotesHub.tsx)
  ├─ Browse Notes: GET /api/notes -> 200 (VERIFIED LIVE)
  ├─ Study Session Logger (StudySessions): calls /api/study-sessions
  │     └─> BREAKPOINT (PH0-003): Backend mounted at /api/learning-sessions -> 404!
  └─ Note Comments -> Author marks comment helpful: POST /api/note-comments/comments/:id/helpful
        └─> BREAKPOINT (SH-007): No ownership validation against parent Note -> ANY authenticated user can toggle helpful on ANY note's comment!
```

---

## 6. Placement Q&A (`DoubtSolving` / `QuestionDetail`) & Referrals (`F-046`, `F-048`) — Status: **Mock (`D`) / Critical Security (`C`)**
```text
Student opens /placement/doubt-solving -> DoubtSolving.tsx -> QnAFeed.tsx / AskQuestionForm.tsx
  └─> BREAKPOINT (SH-006): QnAFeed renders hardcoded mockQuestions instead of GET /api/qa/questions (which IS live and returned 200!)
  └─> Opens /placement/doubt-solving/:id -> QuestionDetail.tsx
        └─> Uses mockAnswers + hardcoded `const isAsker = true;` -> Accept answer mutates React local state only, ZERO persistence!

Employee Referral Opt-In (/settings/account -> AccountSettings.tsx):
  └─> POST /api/placement-referrals/opt-in (routes/placementReferrals.js:49)
        └─> BREAKPOINT (SH-003): Stores hardcoded `const mockOtp = "123456"` as verificationCode, never sends verification email -> anyone can verify corporate domains!
```

---

## 7. Jobs Portal & Recruiter Verification (`F-049`, `F-050`) — Status: **Frontend Only (`E`)**
```text
User visits /jobs -> JobsPortal.tsx -> useJobs() -> GET /api/jobs
  └─> BREAKPOINT: backend/routes/jobs.js does not exist -> 404 (JobsPortal gracefully renders EmptyState "Jobs Portal Temporarily Unavailable")
Recruiter visits /recruiter/verify -> submits company details -> POST /api/recruiter/verify
  └─> BREAKPOINT (PH2-DIS-01): No /api/recruiter router mounted -> 404 toast error!
```

---

## 8. Resume Workshops, Developer API, Recommendations & Testimonials (`F-060`, `F-061`) — Status: **Disconnected (`G`)**
```text
Routed pages in App.tsx:
  ├─ /resume/workshops -> GET /api/workshops                -> 404 (routes/workshops.js exists UNMOUNTED!)
  ├─ /resume/developer -> GET /api/dev/tokens               -> 404 (routes/developerApi.js exists UNMOUNTED!)
  ├─ /success-stories  -> GET /api/success-stories/public   -> 404 (routes/successStories.js exists UNMOUNTED!)
  ├─ /public/recommendation/:token -> /api/recommendations/* -> 404 (routes/recommendations.js exists UNMOUNTED!)
  └─ /public/testimonial/:token    -> /api/testimonials/*    -> 404 (NO router exists on disk!)
```

---

## 9. Roommate Finder Verification & Admin Moderation (`F-094`, `F-096`) — Status: **Critical RBAC & OTP Gaps (`C`)**
```text
Student requests .edu email code -> POST /api/roommates/verify/email-request (roommateVerificationController.js)
  └─> BREAKPOINT (SH-004): Uses Math.random(), stores code in volatile in-memory Map(), logs code to console!
Any logged-in Student opens or scripts GET /api/admin/roommates/verification-requests (roommateAdmin.js)
  └─> BREAKPOINT (PH1-SEC-04 - VERIFIED LIVE 200!): `checkAdmin` middleware is commented out -> leaks all verification requests & lets any student approve/reject IDs!
Any unauthenticated client calls PUT /api/admin/site-content/{settings,navigation} (adminSiteContent.js)
  └─> BREAKPOINT (PH1-SEC-01): Mounted with ZERO authMiddleware or adminMiddleware -> allows global defacement or enabling maintenanceMode!
```

---

## 10. Creators Zone & Events Flows (`F-086`, `F-087`) — Status: **Broken (`H`) / Partial (`B`)**
```text
Visitor/Creator opens /creators -> CreatorsZone.tsx
  └─> BREAKPOINT (PH1-FE-04): Calls undeclared `setReviewItem(...)` & `setIsReviewModalOpen(...)` (`TS2552`) + 16 TypeScript errors -> review/moderation modal crashes at runtime!
Admin/User imports external events -> POST /api/events/sync (routes/events.js:14)
  └─> BREAKPOINT (PH1-SEC-02): Zero auth or admin middleware -> unauthenticated callers can trigger external sync jobs!
```
