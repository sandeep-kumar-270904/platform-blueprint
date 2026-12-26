# StudentHub — Technical Debt & Maintainability Register (Phase 1)

*(Distinguished from active defects in [MASTER_ISSUE_TRACKER.md](./MASTER_ISSUE_TRACKER.md): these items reduce maintainability, velocity, and long-term reliability.)*

---

## 1. Oversized Monolithic Files (`>700` lines)
- **Backend (12 files `>1,000` lines):** `backend/routes/classrooms.js` (`2,162`), `admin.js` (`1,701`), `controllers/repairController.js` (`1,670`), `services/cronService.js` (`1,633`), `controllers/teamController.js` (`1,440`), `server.js` (`1,309`), `routes/community.js` (`1,289`), `controllers/resumeController.js` (`1,243`), `routes/quizzes.js` (`1,201`), `routes/studyGroups.js` (`1,137`), `routes/mentors.js` (`1,071`), `routes/news.js` (`1,051`).
- **Frontend (13 files `>700` lines):** `src/pages/Index.tsx` (`1,275`), `RoomRentals.tsx` (`1,045`), `VirtualClassroom.tsx` (`1,011`), `CollegeDetail.tsx` (`892`), `Auth.tsx` (`845`), `HostDashboard.tsx` (`823`), `Header.tsx` (`775`), `MyActivity.tsx` (`758`), `EventCreate.tsx` (`756`), `navigation.ts` (`754`), `EventDetail.tsx` (`747`), `SkillSwap.tsx` (`733`), `DashboardOverview.tsx` (`705`).

---

## 2. Client-Side Transport & State Fragmentation
- **Split HTTP Client Architecture:** `src/lib/api.ts` exists as the centralized Axios client, yet `284` files use `fetch`/`localhost:5000` strings manually (`10` omit `VITE_API_URL`, `4` use relative `/api/`), and `242` files read `localStorage.getItem('token')` independently.
- **Socket Auth Fragmentation:** Over a dozen feature hooks/pages import `socket.io-client` directly vs. using authenticated helper `src/lib/socket.ts` (`useForum`, `useCommunity`, `useEvents`, `useIdeas`, `useNews`, `useQABoard`, `useRoadmaps`, `useAMA`, `useMentors`, `useMyBookings`).
- **Redundant UI Alert Stacks:** Three parallel toast/alert systems (`sonner`, `@radix-ui/react-toast`, `sweetalert2`) and two icon libraries (`lucide-react`, `react-icons`).

---

## 3. Orphaned, Superseded & Duplicate Artifacts
- **Unimported Frontend Hooks (`6`):** `useEssays.ts`, `useIsOnline.ts`, `useLearningSessions.ts`, `useOfflineSync.ts`, `useScholarshipCircles.ts`, `useScholarships.ts`.
- **Unimported Frontend Components (`50`):** Unused animation/auth experiments (`HeroOrbit.tsx`, `BookTransition.tsx`, `IntroSequence.tsx`), legacy dashboard cards (`CommunityDashboardWidget.tsx`, `PlacementPrepWidget.tsx`, `RepairDashboardWidget.tsx`, `RoommatesDashboardWidget.tsx`, `StudyGroupsDashboardWidget.tsx`, `ThisWeekStrip.tsx`, etc.), unused placement/roommate sheets, and test file inside `src/components/notifications/`.
- **Orphaned Backend Files:**
  - `2` empty stub controllers (`complianceController.js`, `scholarshipCircleController.js` — `SH-009`), plus `buddyController.js`, `essayController.js`.
  - `8` unreferenced backend services (`applicationService.js`, `claudeService.js`, `eventNormalizer.js`, `jobNotifications.js`, `newsFetcherService.js`, `providers/DevToProvider.js`, `quizIntegrationService.js`, `teamIntegrationService.js`).
  - `7` unreferenced models (`ApplicantFeedback.js`, `ClassroomTransaction.js`, `DailyChallenge.js`, `FundingResource.js`, `JobInvite.js`, `ScholarshipTemplate.js`, `SubmitterTrustProfile.js`).
  - `21` unmounted route files (`12` purely orphaned/legacy; `9` actively called by routed frontend pages).
- **Duplicate Route Mounts (`20` paths in `backend/server.js`):** Obscures precedence and maintenance (`SH-008`).

---

## 4. Schema, Query & Build Hygiene Debt
- `238` unbounded `.find()` queries lacking `.limit()`.
- `62` N+1 query loops across handlers.
- `36` duplicate field/schema indexes across `25` models (`PH1-DB-02`).
- `45` models missing `{ timestamps: true }` and mixed FK naming (`user` / `userId` / `user_id` / `author`).
- Permissive `tsconfig.json` / `tsconfig.app.json` (`strict: false`, `strictNullChecks: false`) hiding `244` TypeScript errors and unused backend dependencies (`sanitize-html`, `xss-clean`, frontend `sharp`, `zod`, `@hookform/resolvers`, `@stripe/stripe-js`).
- Inline `setInterval` loops inside `backend/server.js` mixed with `node-cron` files (`backend/jobs/`) and `backend/workers/` without leader election for multi-instance deployment.
