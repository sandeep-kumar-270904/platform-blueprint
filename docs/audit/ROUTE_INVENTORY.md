# Route, Consumer, Model, Job & Real-Time Inventory

Generated from direct static inspection of `src/App.tsx`, `src/components/layout/Header.tsx`, `backend/server.js`, `backend/routes/`, `backend/models/`, `backend/jobs/`, `backend/workers/`, and `backend/sockets/`.

## Summary Counts
- **Frontend `<Route>` declarations (`src/App.tsx`)**: `162`
- **Frontend page files (`src/pages/`)**: `172` (`16` unrouted / unreachable pages)
- **Header navigation links (`src/components/layout/Header.tsx`)**: `0` broken internal routes against `App.tsx`
- **Backend route files (`backend/routes/`)**: `167` (`145` mounted, `22` unmounted)
- **Backend `app.use()` mounts (`backend/server.js`)**: `165` (`18` mount paths registered more than once)
- **Mongoose models (`backend/models/`)**: `268` (including `UploadedDocument.js` added in Phase 1)
- **Scheduled jobs (`backend/jobs/`) & workers (`backend/workers/`)**: `11` jobs + `2` workers

---

## 1. Duplicate Backend Route Registrations in `backend/server.js`

| Mount Path | Registered Files / Line Numbers | Risk / Notes |
|---|---|---|
| `/api/webhooks` | `webhooks` (L526 & L656) | Duplicate mount; L526 sits intentionally before `express.json()` for raw Stripe signature verification. |
| `/api/auth` | `auth` (L623 with `authLimiter`, L648 without `authLimiter`) | **Security note**: L623 applies `authLimiter`; L648 is redundant. |
| `/api/room-rentals` | `roomRentals` (L633 & L792) | Duplicate mount of identical router. |
| `/api/users` | `users` (L649 & L746) | Duplicate mount. |
| `/api/notifications` | `notifications` (L650 & L748) | Duplicate mount. |
| `/api/quizzes` | `quizzes` (L655 & L688) | Duplicate mount. |
| `/api/salary` | `salary` (L657 & L719) | Duplicate mount. |
| `/api/insights` | `insights` (L667 & L756) | Duplicate mount. |
| `/api/assessments` | `assessments` (L668 & L754) | Duplicate mount. |
| `/api/admin` | `admin` (L670 & L705) | Duplicate mount. |
| `/api/interviews` | `interviews` (L671 & L683) | Duplicate mount. |
| `/api/negotiation` | `negotiation` (L672 & L684) | Duplicate mount. |
| `/api/portfolios` | `portfolios` (L673 & L685) | Duplicate mount. |
| `/api/resume-feedback` | `feedback` (L674 & L686; also at `/api/feedback` L632) | Mounted 3 times across 2 prefixes. |
| `/api/cover-letters` | `coverLetters` (L675 & L687) | Duplicate mount. |
| `/api/mentors` | `mentors` (L679 & L752) | Duplicate mount. |
| `/api/scholarships` | `scholarships` (L682), `providerFeedback` (L789) | Two distinct routers intentionally sharing `/api/scholarships`. |
| `/api/admin/resumes` | `adminResumes` (L743 & L759) | Duplicate mount. |
| Aliased Dual Mounts | `adminMentorsOverview` (`/api/admin/mentors` & `/api/admin/mentors-overview`), `adminTeamModeration` (`/api/admin/team-moderation` & `/api/admin/team-hunt`) | Same router mounted at 2 paths. |

---

## 2. Unreachable Frontend Pages (`src/pages/` not wired in `src/App.tsx`)

- `pages/AdminQuizModeration.tsx` (paired with unmounted `adminQuizModeration.js`)
- `pages/admin/AdminQuizzesOverview.tsx`
- `pages/AptitudePractice.tsx`
- `pages/AptitudeTestResult.tsx`
- `pages/AptitudeTestSimulator.tsx`
- `pages/AptitudeTopicSession.tsx`
- `pages/BillingSettings.tsx` (paired with unmounted `payments.js` / `subscriptions.js`)
- `pages/ComplianceTracker.tsx`
- `pages/InstitutionAdminDashboard.tsx` (paired with unmounted `institutionAdmin.js`)
- `pages/InstitutionAllocation.tsx` & `pages/InstitutionAllocations.tsx`
- `pages/PanicModeWizard.tsx`
- `pages/PlacementResumeTools.tsx`
- `pages/QuizAnalyticsDashboard.tsx`
- `pages/QuizAssignmentDashboard.tsx` (paired with unmounted `quizAssignments.js`)
- `pages/SettingsLayout.tsx` (helper layout file inside `pages/`)

---

## 3. Inconsistent API Base URLs in Frontend Consumers

### 3.1 Files Hardcoding `http://localhost:5000` Without `import.meta.env.VITE_API_URL` (`12` files)
- `src/components/hostels/HostelCard.tsx`
- `src/components/hostels/HostelFormModal.tsx`
- `src/components/hostels/HostelReviews.tsx`
- `src/components/hostels/HostelsMapView.tsx`
- `src/components/hostels/MyHostelsList.tsx`
- `src/components/placement/OASimulationTab.tsx`
- `src/components/room-rentals/RoomRentalFormModal.tsx`
- `src/hooks/useHostelInquiries.ts`
- `src/hooks/useHostelReviews.ts`
- `src/hooks/useHostels.ts`
- `src/hooks/useProgressDashboard.ts`
- `src/pages/Assessments.tsx`

*(Note: `OASimulator.tsx` and `OAResults.tsx` were updated in Phase 1 to use `import.meta.env.VITE_API_URL || "http://localhost:5000"`.)*

### 3.2 Files Using Relative `fetch('/api/...')` Paths (`5` files — fails in decoupled Vercel deployment without proxy)
- `src/components/placement/ATSScoreChecker.tsx`
- `src/components/placement/CompanyResumeTips.tsx`
- `src/components/placement/ResumeManager.tsx`
- `src/pages/PlacementResumeTools.tsx`
- `src/pages/admin/AdminCareerOpportunities.tsx`

---

## 4. Scheduled Jobs & Background Workers
- **Jobs (`backend/jobs/`)**: `annualReflectionJob.js`, `apiSyncJob.js`, `archiveQuizAttempts.js`, `backupJob.js`, `classroomCron.js`, `fraudDetectionJob.js`, `healthMonitorJob.js`, `learningResourceCron.js`, `quizCalibrationJob.js`, `roommateDigestCron.js`, `studyGroupCron.js`.
- **Workers (`backend/workers/`)**: `quoteExpirationWorker.js`, `slotExpirationWorker.js`.
- **Inline `server.js` Cron Loops**: 24h Event Reminder & Lifecycle completion, 24h/1h Mentor Booking reminders & auto-completion, Placement Streak Alert, Quiz Calibration, and 30-day Notification cleanup.

---

## 5. Real-Time Socket.IO Events Inventory
- **Server Listeners (`backend/server.js` & `backend/sockets/`)**:
  - Core rooms: `join_classroom`, `leave_classroom`, `join_forum_thread`, `leave_forum_thread`, `join_qa_question`, `leave_qa_question`, `join_community_post`, `leave_community_post`, `join_group_room`, `leave_group_room`, `group_typing`, `group_stop_typing`, `join_user_room`, `join_recruiter_room`, `join_roommate_chat`, `leave_roommate_chat`, `join_roommate_group_chat`, `leave_roommate_group_chat`, `join_brainstorm_session`, `leave_brainstorm_session`, `participant_joined`, `participant_left`.
  - Live Quiz (`liveSessions.js`): `joinSession`, `startSession`, `advanceQuestion`, `advanceSelfPaced`, `submitAnswer`, `kickParticipant`.
  - GD Live (`gdLiveSessions.js`): `join_gd_session`, `gd_vote_option`, `gd_host_advance`, `gd_chat_message`.
  - Team Chat (`teamChat.js`): `join_team_room`, `leave_team_room`, `send_team_message`, `mark_team_read`.
  - Skill Circle (`skillCircleChat.js`): `join_circle_room`, `leave_circle_room`, `send_circle_message`.
- **Security Hardening Applied**: All events now run behind `io.use(authenticateSocket)`, derive user identity from `socket.authUser.id`, enforce room membership/ownership, validate payloads, rate-limit events (`40 / 10s`), and clean up classroom connection maps on disconnect.
