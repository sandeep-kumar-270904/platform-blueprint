# StudentHub — Dependency & Integration Map (Phase 0 Discovery)

**Updated:** 2026-12-26 (verified against commit `d8aa1f0`)  
**Supersedes:** 2026-12-20 preliminary map.

---

## 1. Frontend-to-Backend-to-Database Execution Architecture

### 1.1 Transport Layer & Client Split (`src/`)
- **Primary Axios Client**: `src/lib/api.ts` reads `import.meta.env.VITE_API_URL`, strips trailing `/api`, appends `/api`, enables `withCredentials: true`, and injects `Authorization: Bearer ${localStorage.getItem('token')}`.
- **Global `fetch` Patch**: `src/main.tsx` wraps `window.fetch` to force `credentials: 'include'`.
- **Inconsistent Direct Callers (Architectural Risk)**:
  - `284` files construct URLs using `localhost:5000`; **`10` files** do NOT read `VITE_API_URL` at all (`HostelCard.tsx`, `HostelFormModal.tsx`, `HostelReviews.tsx`, `HostelsMapView.tsx`, `MyHostelsList.tsx`, `OASimulationTab.tsx`, `RoomRentalFormModal.tsx`, `useHostelInquiries.ts`, `useHostelReviews.ts`, `useHostels.ts`).
  - **`4` files** call relative `fetch('/api/...')` without base URL (`ATSScoreChecker.tsx`, `CompanyResumeTips.tsx`, `ResumeManager.tsx`, `AdminCareerOpportunities.tsx`), which works only under Vite's dev proxy and breaks in decoupled Vercel -> Render production.
  - **`242` files** directly read `localStorage.getItem('token')`.

---

## 2. Major Domain Dependency Chains (`Page/Hook -> API Mount -> Route -> Controller/Service -> Mongoose Models`)

| Domain Pillar | Frontend Entrypoints | Mounted API Prefixes | Primary Route / Controller / Service | Core Mongoose Models |
|---|---|---|---|---|
| **Auth & Account Settings** | `Auth.tsx`, `useAuth.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, `VerifyEmail.tsx`, `AccountSettings.tsx`, `ProfileSettings.tsx`, `UserProfile.tsx` | `/api/auth`, `/api/users`, `/api/me`, `/api/settings`, `/api/privacy`*(via settings/users)* | `routes/auth.js`, `passport.js`, `captcha.js`, `emailService.js`, `routes/users.js`, `routes/settings.js`, `routes/me.js` | `User` (`111` refs across backend), `Notification`, `Feedback`, etc. |
| **Dashboard & Global Navigation** | `Dashboard.tsx`, `CommandPalette.tsx`, `NotificationBell.tsx`, `Analytics.tsx` | `/api/dashboard`, `/api/search`, `/api/notifications`, `/api/site-content`, `/api/progress` | `routes/dashboard.js`, `routes/search.js`, `routes/notifications.js`, `notificationService.js` | Aggregates `24` models (`User`, `QuizAttempt`, `MentorBooking`, `StudyGroup`, `Resume`, etc.) |
| **Learning: Notes, Quizzes & Assessments** | `NotesHub.tsx`, `QuizHub.tsx`, `QuizTake.tsx`, `QuizCreate.tsx`, `QuestionBank.tsx`, `LiveQuizHost/Play.tsx`, `Assessments.tsx`, `LearningResources.tsx`, `Roadmaps.tsx` | `/api/notes`, `/api/note-comments`, `/api/quizzes`, `/api/attempts`, `/api/live-sessions`, `/api/challenges`, `/api/tournaments`, `/api/assessments`, `/api/learning-resources`, `/api/learning-paths`, `/api/roadmaps` | `routes/notes.js`, `noteComments.js`, `quizzes.js`, `attempts.js`, `liveSessions.js`, `learningResourceController`, `taxonomyController`, `sockets/liveSessions.js` | `Note`, `NoteComment`, `Quiz` (`36` refs), `QuizAttempt` (`24` refs), `LiveSession`, `LearningResource`, `LearningPath`, `QuestionBank`, `Challenge`, `Tournament` |
| **Virtual Classrooms & Live Video** | `VirtualClassroom.tsx`, `ClassPreview.tsx`, `MeetingRoom.tsx`, `HostDashboard.tsx`, `ClassroomRecap.tsx`, `VideoRoomPage.tsx`, `Index.tsx` (Hero demo) | `/api/classrooms`, `/api/video`, `/api/learning-sessions` | `routes/classrooms.js`, `routes/video.js`, `videoService.js`, `geminiService.js`, `classroomCron.js` | `VirtualClassroom`, `ClassroomParticipant`, `AMASession`, `MentorBooking` |
| **Career, Placement & OA** | `PlacementCell.tsx`, `PlacementDashboard.tsx`, `DSAPractice.tsx`, `InterviewPrep.tsx`, `MockInterviews.tsx`, `OASimulator.tsx`, `AptitudePractice.tsx`, `JobsPortal.tsx`, `DoubtSolving.tsx` | `/api/dsa`, `/api/aptitude`, `/api/oa`, `/api/placement-onboarding`, `/api/placement-referrals`, `/api/placement-schedule`, `/api/placement-resources`, `/api/companies`, `/api/interview-prep`, `/api/salary`, `/api/gd`, `/api/gd-live`, `/api/qa` | `routes/oa.js`, `codeExecutionService.js`, `placementSearchService.js`, `placementReferrals.js`, `gdLiveSessions.js`, `routes/qa.js` | `DSAProblem`, `OADefinition`, `OAAttempt`, `AptitudeQuestion`, `CompanyPrep`, `ReferrerProfile`, `ReferralRequest`, `Question`, `Job`, `JobApplication` *(jobs router missing)* |
| **Resume, Portfolio & Cover Letters** | `ResumeDashboard.tsx`, `ResumeEditorPage.tsx`, `PortfolioEditorPage.tsx`, `PublicPortfolioPage.tsx`, `CoverLetterEditorPage.tsx`, `CareerPath.tsx`, `CareerInsightsPage.tsx` | `/api/resumes`, `/api/portfolios`, `/api/cover-letters`, `/api/resume-feedback`, `/api/feedback`, `/api/career`, `/api/career-simulator`, `/api/offers`, `/api/templates` | `resumeController`, `portfolioController`, `coverLetterController`, `feedbackController`, `careerSimulatorController`, `geminiService.js` | `Resume`, `ResumeVersion`, `PortfolioPage`, `CoverLetter`, `CareerRole`, `GeminiUsage` |
| **Mentors, Alumni & Connections** | `Mentors.tsx`, `MentorProfilePage.tsx`, `AMASessionsPage.tsx`, `AlumniDirectory.tsx`, `AlumniConnectionsHub.tsx`, `MessagingPage.tsx`, `AskAlumniPage.tsx` | `/api/mentors`, `/api/mentor`, `/api/amas`, `/api/mentor-community`, `/api/alumni`, `/api/alumni/connections`, `/api/webhooks` | `routes/mentors.js`, `routes/amas.js`, `routes/alumniConnections.js`, `routes/webhooks.js`, `stripe`, `emailService.js` | `MentorProfile`, `MentorBooking`, `PayoutTracking`, `AMASession`, `AlumniProfile`, `AlumniRegistry` |
| **Scholarships & College Insights** | `CollegeInsights.tsx`, `CollegeDetail.tsx`, `CompareColleges.tsx`, `CampusInsights.tsx`, `InstitutionAllocation.tsx` | `/api/colleges`, `/api/college-qa`, `/api/college-applications`, `/api/comparisons`, `/api/insights`, `/api/scholarships`, `/api/institutions`, `/api/essays`, `/api/essay-bank`, `/api/compliance-checks` | `routes/colleges.js`, `routes/scholarships.js`, `scholarshipController`, `scholarshipAdminController`, `essayBankController`, `complianceChecks.js` | `College`, `Scholarship`, `ScholarshipApplication`, `Institution`, `CollegeReview`, `ComplianceCheck` |
| **Innovation, Study Groups & Community** | `Community.tsx`, `PostDetail.tsx`, `Forum.tsx`, `StudyGroups.tsx`, `InnovationHub.tsx`, `TeamHunt.tsx`, `SkillSwap.tsx`, `Events.tsx`, `CreatorsZone.tsx`, `TechNews.tsx` | `/api/community`, `/api/community-feed`, `/api/forum`, `/api/study-groups`, `/api/innovation`, `/api/ideas`, `/api/brainstorm`, `/api/teams`, `/api/skill-swap`, `/api/events`, `/api/creators`, `/api/news` | `routes/community.js`, `events.js`, `ideas.js`, `teamController`, `skillSwapRoutes.js`, `newsFetcherService.js`, `sockets/{teamChat,skillCircleChat}` | `CommunityPost`, `StudyGroup`, `Idea`, `Team`, `BrainstormSession`, `Event`, `EventRegistration`, `CreatorContent`, `NewsArticle` |
| **Housing, Roommates & Campus Repair** | `RoomRentals.tsx`, `RoommateFind.tsx`, `Hostels.tsx`, `Repair.tsx`, `RepairRequests.tsx`, `Wellness.tsx`, `DailyHacks.tsx` | `/api/room-rentals`, `/api/room-bookings`, `/api/room-agreements`, `/api/roommates/*`, `/api/hostels`, `/api/repair`, `/api/disputes` | `routes/roomRentals.js`, `roommateVerificationController`, `roommateChatController`, `repairController`, `hostels.js`, `workers/{slot,quote}Expiration` | `RoomRental`, `RoomBooking`, `RoommateProfile`, `RoommateGroup`, `Hostel`, `RepairProvider`, `RepairRequest` |
| **Admin Panels** | `AdminPanel.tsx` + 17 `Admin*Panel` / moderation pages | `/api/admin*` (20+ admin mount prefixes), `/api/moderation`, `/api/reports` | `admin.js`, `adminModeration.js`, `adminPlacement.js`, `adminCreators.js`, `adminFinancials.js`, etc. | Cross-platform moderation, `Report`, `AuditLog`, `SiteContent`, etc. |

---

## 3. Disconnected Frontend -> Backend Endpoints (`25` Unmatched Segments Found)

Every `/api/*` endpoint below is referenced in `src/` hooks, components, or pages, yet **no matching mount prefix exists in `backend/server.js`**:

| Unmatched Frontend Endpoint | Callers in `src/` | Existing Backend Counterpart / Reason Missing |
|---|---|---|
| `/api/jobs`, `/api/jobs/count` | `JobsPortal.tsx`, `useJobs.ts`, `JobCard.tsx`, `OpportunityMappingCard.tsx` | No `backend/routes/jobs.js` exists; only `adminCareerOpportunities.js` & `Job.js` exist |
| `/api/campaigns` | `CampaignTracker.tsx` | `SH-011`: UI displays disabled state notice (`/api/campaigns` absent) |
| `/api/peer-benchmarking` | `PeerBenchmarking.tsx` | `SH-011`: UI displays disabled state notice (`/api/peer-benchmarking` absent) |
| `/api/certifications` | `CertificationWallet.tsx` | `backend/routes/certifications.js` exists on disk but is **unmounted** |
| `/api/dev/token`, `/api/dev/tokens`, `/api/dev/public` | `DeveloperSettings.tsx` (routed `/resume/developer`) | `backend/routes/developerApi.js` exists on disk (`POST /token`, `GET /tokens`, `GET /public/resume-data`) but is **unmounted** |
| `/api/push/subscribe` | `NotificationSettings.tsx` (routed `/settings/notifications`) | `backend/routes/push.js` exists on disk but is **unmounted** (`VAPID` keys unset) |
| `/api/recommendations`, `/my`, `/request`, `/public` | `RecommendationManager.tsx`, `PublicRecommendationForm.tsx` (routed `/public/recommendation/:token`) | `backend/routes/recommendations.js` exists on disk but is **unmounted** |
| `/api/reviews` | `ReviewFormDialog.tsx`, `MyActivity.tsx`, `CollegeDetail.tsx` | `backend/routes/reviews.js` exists on disk but is **unmounted** |
| `/api/success-stories/public` | `SuccessStoriesPage.tsx` (routed `/success-stories`) | `backend/routes/successStories.js` exists on disk but is **unmounted** |
| `/api/workshops` | `ResumeWorkshops.tsx`, `WorkshopSession.tsx` (both routed) | `backend/routes/workshops.js` exists on disk but is **unmounted** |
| `/api/import` | `ResumeImportModal.tsx` (unused component) | Check whether resume import lives under `/api/resumes/import` |
| `/api/recruiter/verify` | `RecruiterVerify.tsx` (routed `/recruiter/verify`) | Check `/api/auth` or `/api/users` vs missing `/api/recruiter` mount |
| `/api/simulator/simulate` | `CareerSimulator.tsx` | Backend mounted at `/api/career-simulator`, caller uses `/api/simulator/simulate` (prefix mismatch!) |
| `/api/study-sessions` | `NotesHub.tsx` | Backend mounted at `/api/learning-sessions`, not `/api/study-sessions` |
| `/api/testimonials`, `/my`, `/request`, `/public` | `TestimonialManager.tsx`, `PublicTestimonialForm.tsx` (routed `/public/testimonial/:token`) | No `testimonials.js` router mounted |
| `/api/upload` | `RoommateProfileQuiz.tsx` (unused component) | Backend mounted at `/api/uploads` (plural) |

---

## 4. Third-Party External Integrations Map

| Integration | Packages / Env Keys | Backend Files (`backend/`) | Frontend Files (`src/`) | Phase 0 Observation |
|---|---|---|---|---|
| **Google Gemini AI** | `@google/generative-ai`, `GEMINI_API_KEY` | `services/geminiService.js` + 29 controllers/routes/jobs (`ai.js`, `aiPaths.js`, `resumeController.js`, `interviewController.js`, etc.) | Indirect via `/api/ai*`, `/api/resumes`, `/api/interviews`, `/api/coach`, etc. | `geminiService.js` sets `this.isMock = true` and returns mock/random ATS scores when `GEMINI_API_KEY` is missing |
| **Claude / AssemblyAI** | `CLAUDE_API_KEY`, `ASSEMBLYAI_API_KEY` | `services/claudeService.js`, `services/aiService.js`, `routes/webhooks.js` | Indirect | `claudeService.js` is unreferenced outside services; inspect `aiService.js` in Phase 6 |
| **Stripe Payments & Webhooks** | `stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `routes/webhooks.js`, `routes/payments.js` (unmounted), `routes/mentors.js`, `routes/adminFinancials.js`, `routes/subscriptions.js` | `@stripe/stripe-js` installed; subscription checkout calls `/api/subscriptions` | `SH-001` (unsigned webhook JSON parse fallback) & `SH-002` (mock instant tier upgrade) remain **unpatched** here |
| **Email Delivery** | `nodemailer`, `EMAIL_USER`, `EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN`, `EMAIL_PASS`, `MOCK_EMAIL` | `services/emailService.js`, `routes/auth.js`, `routes/settings.js`, `services/cronService.js`, `controllers/scholarshipController.js`, `jobs/backupJob.js` | Triggered via auth/signup/reset/notifications | `SH-005`: Logs raw `htmlContent` (containing tokens/links) when `!EMAIL_USER` unless `MOCK_EMAIL === 'true'` |
| **OAuth 2.0 (Google / GitHub / LinkedIn)** | `passport`, `passport-google-oauth20`, `passport-github2`, `passport-linkedin-oauth2`, client IDs/secrets | `auth/passport.js`, `routes/auth.js`, `server.js` | `Auth.tsx`, `useAuth.tsx` (`#token=` callback ingestion) | Conditionally registered only if non-`MOCK_` credentials exist |
| **Google Calendar & YouTube** | `googleapis`, `GOOGLE_*`, `YOUTUBE_API_KEY` | `services/calendarService.js`, `services/youtubeService.js`, `jobs/learningResourceCron.js` | `/api/calendar`, `/api/learning-resources` | Notice `calendarService.js:6` defaults `ENCRYPTION_KEY` to `'12345678901234567890123456789012'`! |
| **Live Video (Daily / Jitsi) & Hero MP4 Proxy** | `DAILY_API_KEY`, `@jitsi/react-sdk`, `VITE_JITSI_DOMAIN`, `VITE_DEMO_VIDEO_URL` | `services/videoService.js`, `routes/video.js` | `MeetingRoom.tsx`, `VideoRoomPage.tsx`, `Index.tsx` | `/api/video/hero-demo` caches `hero-demo.mp4` into `backend/.video-cache/` and streams HTTP `206` locally |
| **Real-Time Socket.IO** | `socket.io`, `socket.io-client` | `server.js`, `sockets/{socketSecurity,liveSessions,gdLiveSessions,teamChat,skillCircleChat}.js`, `routes/forum.js`, `roommateChatController.js` | `src/lib/socket.ts` + 31 frontend hooks/pages/components | `io.use(authenticateSocket)` enforces token/cookie auth on handshake; unauthenticated socket hooks must be checked in Phase 5/6 |
| **Turnstile / reCAPTCHA** | `@marsidev/react-turnstile`, `TURNSTILE_SECRET_KEY`, `RECAPTCHA_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY` | `middleware/captcha.js`, `routes/auth.js` | `src/pages/Auth.tsx` | Conditionally enforced; reports `captchaVerified` config honestly via `GET /api/auth/config` |
| **Web Push** | `web-push`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VITE_VAPID_PUBLIC_KEY` | `routes/push.js` (unmounted), `services/notificationService.js` | `NotificationSettings.tsx`, `src/sw.ts` | `/api/push` unmounted and VAPID keys absent |
| **Tech News Feeds** | `rss-parser`, `NEWS_API_KEY` | `services/newsFetcherService.js`, `config/newsSources.js` | `TechNews.tsx` | Server startup logs RSS XML parse warning (`AI News`) & `404` (`Reuters Tech`) and skips NewsAPI when key unset |
