# Module Registry & Classification

This registry classifies disconnected, partially wired, deprecated, and focus modules across `backend/routes/`, `backend/server.js`, and `src/pages/`. **No disconnected routers were blindly enabled in Phase 1.**

## Classification Legend
- **Actively Required (Mounted & Used)**: Wired in `backend/server.js` and consumed by active frontend routes.
- **Pending Owner Decision**: Code exists (complete or partial), disconnected in `server.js` or missing active UI integration; requires owner sign-off before enabling or removing.
- **Intentionally Removed / Deprecated**: Replaced by newer modules or explicitly removed/commented out.
- **Unfinished / Incomplete**: Stubs or partial implementations lacking full backend or frontend wiring.
- **Insecure (Hardened / Disabled in Phase 1)**: Contained critical defects mitigated in Phase 1.

---

## 1. Focus Modules Audited

| Module | Backend Route File | Mounted in `server.js`? | Frontend Consumer(s) | Classification | Phase 1 Action & Notes |
|---|---|---|---|---|---|
| **Jobs** | Missing (`backend/routes/jobs.js` absent) | No | `src/pages/JobsPortal.tsx`, `src/hooks/useJobs.ts`, `src/components/JobCard.tsx`, `src/components/learning-resources/OpportunityMappingCard.tsx` | **Intentionally Removed / Pending Owner Decision** | `jobs.js` route was previously removed/archived while `JobsPortal.tsx` and `useJobs.ts` still call `/api/jobs`. Needs decision: restore `jobs` API or retire `JobsPortal` route. |
| **Courses** | Missing (`backend/routes/courses.js` absent) | No (`Course.js` marked deprecated) | Search fallback in `backend/routes/search.js` (`Course` + `LearningPath`) | **Intentionally Removed** | Replaced by `learningResources` (`/api/learning-resources`) and `learningPaths` (`/api/learning-paths`). `Course.js` exists only as a compatibility schema. |
| **Scholarship Community** | Missing standalone file; `/api/scholarships/circles` mounted (`scholarshipCircles.js`) | Partial (`scholarshipCircles.js` yes; `scholarshipTrust.js` no) | `src/pages/Scholarship*` | **Pending Owner Decision / Partial** | `scholarshipTrust.js` (`GET /:id/community-trust`) is unmounted; `scholarshipCircles.js` is mounted at `/api/scholarships/circles`. |
| **Classes** | `backend/routes/classes.js` (131 lines) | **No** (commented out at line 663) | None active (superseded by `/virtual-classroom` -> `/api/classrooms`) | **Intentionally Removed / Pending Owner Decision** | `classes.js` manages `ClassRoster` for quiz classes; `classrooms.js` (`/api/classrooms`) is the active Virtual Classroom module. |
| **Recommendations** | `backend/routes/recommendations.js` (20 lines) | **No** | `src/components/resume/RecommendationManager.tsx`, `src/pages/PublicRecommendationForm.tsx` (`/public/recommendation/:token`) | **Pending Owner Decision** | Syntax & PII/ownership bugs repaired in `recommendationController.js` + `geminiService.draftRecommendation` added. Kept unmounted pending owner decision. |
| **Certifications** | `backend/routes/certifications.js` (28 lines) | **No** | `src/components/resume/CertificationWallet.tsx` | **Pending Owner Decision** | CRUD + admin verification endpoints exist in `certifications.js`, but router is unmounted in `server.js`. |
| **Workshops** | `backend/routes/workshops.js` (12 lines) | **No** | `src/pages/ResumeWorkshops.tsx`, `src/pages/WorkshopSession.tsx` | **Pending Owner Decision** | Endpoints exist in `workshops.js` (delegate to `workshopController`), currently unmounted while UI pages are routed in `App.tsx`. |
| **Payments** | `backend/routes/payments.js` (77 lines) | **No** | `src/pages/BillingSettings.tsx` (unreachable in `App.tsx`) | **Insecure / Superseded** | `payments.js` includes `POST /mock-success` (simulated payment completion). Production Stripe webhooks & subscriptions are mounted via `/api/webhooks` and `/api/subscriptions`. Keep `payments.js` disabled. |
| **Push Notifications** | `backend/routes/push.js` (89 lines) | **No** | `src/pages/NotificationSettings.tsx`, `src/sw.ts` | **Pending Owner Decision** | `push.js` (`POST /subscribe`, `/unsubscribe`, `/test`) and `sw.ts` `push` listener exist, but `push.js` is not mounted in `server.js`. |
| **Quiz Assignments** | `backend/routes/quizAssignments.js` (97 lines) | **No** | `src/pages/QuizAssignmentDashboard.tsx` (unreachable in `App.tsx`) | **Unfinished / Pending Owner Decision** | Paired with unmounted `classes.js` (`ClassRoster`) and unreachable `QuizAssignmentDashboard.tsx`. |

---

## 2. All Unmounted Backend Route Files (22 Total)

| Route File | Endpoints | Classification | Notes |
|---|---|---|---|
| `addRoutes.js` | 4 | **Unfinished / Legacy Patch** | Standalone host-verification & classroom helper snippet; verify if merged into `classrooms.js`. |
| `adminNews.js` | 2 | **Pending Owner Decision** | News analytics & quota (`GET /analytics`, `/quota`). |
| `adminQuizModeration.js` | 5 | **Pending Owner Decision** | Flagged quiz attempts & disputes (`QuizDispute`). |
| `certifications.js` | 6 | **Pending Owner Decision** | Used by `CertificationWallet.tsx`. |
| `classes.js` | 6 | **Intentionally Removed / Superseded** | Commented out in `server.js`; uses `ClassRoster`. |
| `dataSources.js` | 4 | **Pending Owner Decision** | Admin scholarship API sync triggers (`ScholarshipDataSource` repaired in Task 2). |
| `developerApi.js` | 4 | **Unfinished / Pending Owner Decision** | API token management & `/public/resume-data`; `DeveloperSettings.tsx` routed in `App.tsx`. |
| `institutionAdmin.js` | 1 | **Pending Owner Decision** | Institution stats (`InstitutionAdminDashboard.tsx` unreachable in `App.tsx`). |
| `payments.js` | 3 | **Insecure / Superseded** | Contains `/mock-success`; superseded by `webhooks.js` & `subscriptions.js`. |
| `push.js` | 3 | **Pending Owner Decision** | Web push subscription management (`NotificationSettings.tsx`). |
| `quizAssignments.js` | 2 | **Unfinished / Pending Owner Decision** | Depends on `ClassRoster` (`classes.js`). |
| `quizCollections.js` | 4 | **Pending Owner Decision** | Curated quiz collections. |
| `quizComments.js` | 3 | **Pending Owner Decision** | Quiz comment threads. |
| `quizSeries.js` | 2 | **Pending Owner Decision** | Multi-quiz series. |
| `recommendations.js` | 8 | **Pending Owner Decision** | Repaired in Task 2; used by `RecommendationManager.tsx` & `PublicRecommendationForm.tsx`. |
| `reviews.js` | 3 | **Pending Owner Decision** | Report/edit/delete college reviews. |
| `roommateAnalytics.js` | 2 | **Pending Owner Decision** | Imported in `server.js` (line 666) but never `app.use()`-mounted. |
| `roommateCalendar.js` | 4 | **Pending Owner Decision** | Imported in `server.js` (line 665) but never `app.use()`-mounted. |
| `scholarshipTrust.js` | 2 | **Unfinished / Duplicate** | Imported in `server.js` (line 662) but never mounted; defines `GET /:id/community-trust` twice. |
| `successStories.js` | 7 | **Pending Owner Decision** | Success story submissions & admin approval (`SuccessStoriesPage.tsx`). |
| `syllabus.js` | 3 | **Pending Owner Decision** | Syllabus tracking (`SyllabusProgressTracker`). |
| `workshops.js` | 5 | **Pending Owner Decision** | Used by `ResumeWorkshops.tsx` & `WorkshopSession.tsx`. |

---

## 3. Commented-Out / Legacy Stubs in `backend/server.js`
- `// app.use('/api/classes', require('./routes/classes'));` (line 663) — file exists, disabled.
- `// app.use('/api/skills', require('./routes/skills'));` (line 664) — file does not exist.
- `// app.use('/api/projects', require('./routes/projects'));` (line 665) — file does not exist.
- `// app.use('/api/companies', require('./routes/companies'));` (line 666) — later mounted at line 753.
