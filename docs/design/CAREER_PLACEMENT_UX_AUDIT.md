# Career & Placement UX Audit (Phase 5)

## Scope Audited

Audited the Career & Placement, Resume Builder, Portfolio, Interview Preparation, Assessments, and Opportunities routes on branch `ui-ux/phase-1-design-proposal` against mounted Express endpoints (`backend/server.js`), active React Router declarations (`src/App.tsx`), and the Phase 2–4 Focus Slate & Cobalt design system.

## Confirmed Runtime, Integration & Navigation Defects Found Before Fix

1. **Auth Header & Storage Key Mismatches (Critical Functional Break)**
   - [`useInterviewPrep.ts`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/hooks/useInterviewPrep.ts) and [`useDSA.ts`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/hooks/useDSA.ts) read `localStorage.getItem('accessToken')`, while `useAuth.tsx` persists JWT access tokens under `'token'`. Requests sent `Bearer null`.
   - [`useProgressDashboard.ts`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/hooks/useProgressDashboard.ts) sent only `x-auth-token` instead of `Authorization: Bearer <token>`, failing `backend/middleware/auth.js` verification and causing `PlacementDashboard` to show `"Failed to load progress"` on direct visits.

2. **Runtime Crashes (`ReferenceError` / Undefined Calls)**
   - [`CareerInsightsPage.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/CareerInsightsPage.tsx) passed an undefined `resumeId` identifier to `<CareerSimulator />` and read `data.currentScore` without a `data` variable in scope.
   - [`PortfolioEditorPage.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PortfolioEditorPage.tsx) retained an unused broken helper calling undefined `updateCustomBlock` and `toast.success`/`toast.error` on `useToast().toast`.
   - [`PlacementDashboard.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PlacementDashboard.tsx) referenced `ScrollReveal` around `ActivityHeatmap` and `TargetCompaniesWidget` after removing the import during the gradient/card cleanup (caught by headless Chromium verification and immediately repaired).
   - [`ApplicationTracker.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/ApplicationTracker.tsx) called `applications.forEach(...)` without `Array.isArray(...)` defensive guards.
   - [`CareerPath.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/CareerPath.tsx) treated an empty Mongoose default object `user.careerGoal = {}` as a completed goal while `/api/career/path` returned `400`, resulting in a blank body below the header.

3. **Broken 404 Links & Fake / Hardcoded Content**
   - [`PlacementCell.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PlacementCell.tsx) displayed hardcoded badges (`250 Problems`, `50+ Guides`, `12 Available`) and linked to unrouted paths (`/placement/resume-tools`, `/placement/study-groups`).
   - [`PlacementDashboard.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PlacementDashboard.tsx) linked to unrouted `/placement/aptitude` and rendered `<PlacementNotificationBell />` in `fixed top-4 right-20 z-50` overlapping the restored Top Navigation Bar.
   - [`CareerPath.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/CareerPath.tsx) linked to unrouted `/jobs/:id` and `/alumni` instead of `/jobs` and `/alumni/connections`.
   - [`PlacementSearch.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PlacementSearch.tsx) filtered static `MOCK_SEARCH_DATA` instead of querying the mounted `GET /api/placement-search?q=...` route.
   - [`FeedbackThreads.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/FeedbackThreads.tsx) rendered hardcoded mock threads instead of querying `/api/resume-feedback/*`.
   - [`CampaignTracker.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/CampaignTracker.tsx), [`PeerBenchmarking.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PeerBenchmarking.tsx), [`JobsPortal.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/JobsPortal.tsx), and [`CertificationWallet.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/resume/CertificationWallet.tsx) hid missing/unmounted APIs (`/api/campaigns`, `/api/peer-benchmarking`, `/api/jobs`, `/api/certifications`) behind mock cards or silent empty divs.

4. **Visual, Theme & Accessibility Defects**
   - [`MockInterviews.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/MockInterviews.tsx) and [`Assessments.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/Assessments.tsx) omitted the shared `<Header />`; `MockInterviews.tsx` hardcoded dark zinc classes (`bg-zinc-900/80`, `border-zinc-800`) that broke Light Mode.
   - [`Assessments.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/Assessments.tsx) and [`OASimulator.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/OASimulator.tsx) used clickable `<div>` elements instead of semantic `role="radio"` `<button>` controls for MCQ answers.
   - [`DSAPractice.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity Projects/platform-blueprint/src/pages/DSAPractice.tsx), [`MockInterviews.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/MockInterviews.tsx), and [`ApplicationTracker.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/ApplicationTracker.tsx) used `window.confirm()` or custom dialogs instead of accessible `ConfirmationDialog` modals.
