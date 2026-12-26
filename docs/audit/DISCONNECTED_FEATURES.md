# StudentHub — Disconnected Features Registry (Phase 2)

Documents features where parts exist on disk across frontend/backend yet fail to connect due to missing mounts, URL prefix mismatches, hardcoded URLs, or split middleware ordering.

---

## 1. Routed Frontend Pages Calling Unmounted Backend Routers (`404 Not Found`)
All backend files below exist in `backend/routes/`, **are not mounted in `backend/server.js`**, and returned HTTP **`404`** when probed at runtime (`2026-12-26`):

| Feature ID | Frontend Page(s) (Mounted in `src/App.tsx`) | Requested API Path | Unmounted Backend Router on Disk | Gap Classification | Priority |
|---|---|---|---|---|---|
| **F-015** | `NotificationSettings.tsx` (`/settings/notifications`) | `POST /api/push/subscribe` | `backend/routes/push.js` *(VAPID keys unset)* | **G (Disconnected)** | P3 |
| **F-060** | `DeveloperSettings.tsx` (`/resume/developer`) | `/api/dev/token`, `/api/dev/tokens`, `/api/dev/public` | `backend/routes/developerApi.js` | **G (Disconnected)** | P2 |
| **F-060** | `ResumeWorkshops.tsx`, `WorkshopSession.tsx` (`/resume/workshops*`) | `/api/workshops/*` | `backend/routes/workshops.js` | **G (Disconnected)** | P2 |
| **F-060** | `SuccessStoriesPage.tsx` (`/success-stories`) | `/api/success-stories/public` | `backend/routes/successStories.js` | **G (Disconnected)** | P2 |
| **F-060** | `CertificationWallet.tsx` | `/api/certifications` | `backend/routes/certifications.js` | **G (Disconnected)** | P2 |
| **F-061** | `PublicRecommendationForm.tsx`, `RecommendationManager.tsx` (`/public/recommendation/:token`) | `/api/recommendations/*` | `backend/routes/recommendations.js` | **G (Disconnected)** | P2 |
| **F-074** | `ReviewFormDialog.tsx`, `CollegeDetail.tsx`, `MyActivity.tsx` | `/api/reviews` | `backend/routes/reviews.js` | **G (Disconnected)** | P2 |

---

## 2. API Prefix Mismatches (Frontend & Mounted Backend Disagree)
| Feature ID | Frontend Caller | Path Requested by Frontend | Actual Mounted Backend Path | Live Probe Result | Priority |
|---|---|---|---|---|---|
| **F-057** | `src/components/career/CareerSimulator.tsx` | `POST /api/simulator/simulate` | `/api/career-simulator` (`backend/server.js`) | `/simulator/simulate` -> `404` | P1 |
| **F-021** | `src/pages/NotesHub.tsx` (`StudySessions`) | `/api/study-sessions` | `/api/learning-sessions` (`backend/server.js`) | `/study-sessions` -> `404`; `/learning-sessions` -> `200` | P2 |
| *(Legacy)* | `src/components/roommates/RoommateProfileQuiz.tsx` *(unused)* | `/api/upload` | `/api/uploads` (`backend/server.js`) | Singular/plural mismatch | P3 |
| *(Unused)* | `src/components/resume/ResumeImportModal.tsx` | `/api/import` | Needs audit against `/api/resumes/*` | Orphaned caller | P3 |

---

## 3. Frontend Exists Without Any Backend Router (`E`)
| Feature ID | Frontend Page (`App.tsx`) | Requested API Path | Backend State |
|---|---|---|---|
| **F-049** | `JobsPortal.tsx` (`/jobs`) | `/api/jobs`, `/api/jobs/count` | `Job` & `JobApplication` models exist; zero `jobs.js` router. |
| **F-050** | `RecruiterVerify.tsx` (`/recruiter/verify`) | `POST /api/recruiter/verify` | Zero `/api/recruiter` router (`PH2-DIS-01`). |
| **F-061** | `PublicTestimonialForm.tsx` (`/public/testimonial/:token`) | `/api/testimonials/*` | Zero `testimonials.js` router (`PH2-DIS-02`). |
| **F-089** | `DailyHacks.tsx` (`/daily-hacks`) | None (empty `mockHacks = []`) | Zero backend endpoint (`PH2-FE-01`). |

---

## 4. Middleware Ordering & Origin Coupling Disconnects
| Issue | Scope | Details |
|---|---|---|
| **Daily & AssemblyAI Webhooks Unreadable (`PH1-BE-03`)** | `backend/server.js:527`, `backend/routes/webhooks.js:129-192` | `webhooks.js` is mounted BEFORE global `express.json()`. Only `/stripe` calls `express.raw(...)`; `/daily` and `/assemblyai` lack route-level `express.json()`, leaving `req.body` `undefined`. |
| **Hardcoded `localhost:5000` & Relative `/api/` Fetch Callers (`PH0-004`)** | `17` frontend files (`Hostel*` x8, `RoomRentalFormModal`, `OASimulationTab`, `Assessments`, `useProgressDashboard`, `ATSScoreChecker`, `CompanyResumeTips`, `ResumeManager`, `PlacementResumeTools`, `AdminCareerOpportunities`) | Bypass `import.meta.env.VITE_API_URL`, breaking cross-origin deployed Vercel builds. |
| **Mock Q&A UI Bypassing Live `/api/qa` (`SH-006`)** | `DoubtSolving.tsx`, `QuestionDetail.tsx`, `QnAFeed.tsx` | Live `GET /api/qa/questions` returns `200`, yet UI displays hardcoded mock arrays instead of calling `/api/qa`. |
| **Duplicate / Redundant Backend Router Mounts (`SH-008`)** | `backend/server.js:526-814` | `18` mount prefixes registered more than once (including `/api/auth` mounted twice: once with `authLimiter`, once without), plus duplicate `exports.getMyTeams` in `teamController.js:712 & 860`. |
| **Orphaned Unmounted Backend Routers (`13` Additional Files)** | `adminNews.js`, `adminQuizModeration.js`, `dataSources.js`, `institutionAdmin.js`, `payments.js`, `quizAssignments.js`, `quizCollections.js`, `quizComments.js`, `quizSeries.js`, `scholarshipTrust.js`, `syllabus.js`, etc. | Exist in `backend/routes/` with no mount in `server.js` (some paired with unrouted `src/pages/` files like `AdminQuizModeration.tsx`, `InstitutionAdminDashboard.tsx`, `BillingSettings.tsx`). |
