# Phase 5 Unresolved Issues & Backend Dependencies

Per Phase 5 strict boundaries, no backend business logic, routes, or database schemas were modified. The following backend gaps and pre-existing server issues require future backend work or owner decisions:

1. **Mock Interview Mentors Route Collision (`500` Error on `GET /api/interviews/mentors`)**
   - **Observed Behavior:** Calling `GET /api/interviews/mentors` returns HTTP `500` (`Cast to ObjectId failed for value "mentors" (type string) at path "_id" for model "InterviewSession"`), likely due to a parameterized `/:id` route matching before `/mentors` in the Express `/api/interviews` router stack (`backend/server.js`).
   - **Frontend Mitigation:** [`MockInterviews.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/MockInterviews.tsx) displays an honest retryable `ErrorState`.

2. **Unmounted / Absent Backend Routers**
   - `/api/jobs` (`backend/routes/jobs.js` absent) -> [`JobsPortal.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/JobsPortal.tsx) and job matching cards in [`CareerPath.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/CareerPath.tsx) cannot fetch live listings; surfaced cleanly with `EmptyState` (`variant="offline"`).
   - `/api/certifications` (`backend/routes/certifications.js` unmounted in `backend/server.js`) -> [`CertificationWallet.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/resume/CertificationWallet.tsx) surfaces an unavailable notice and guides users to `/assessments`.
   - `/api/campaigns` & `/api/peer-benchmarking` (absent) -> [`CampaignTracker.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/CampaignTracker.tsx) and [`PeerBenchmarking.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PeerBenchmarking.tsx) replace hardcoded fake cards with honest unavailable states.
   - `/api/applications/insights/rejections` (absent) -> Removed broken `404` fetch call from [`CareerInsightsPage.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/CareerInsightsPage.tsx).

3. **Unimplemented Independent Portfolio Block Editor**
   - In [`PortfolioEditorPage.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PortfolioEditorPage.tsx), `sync-from-resume` is fully functional; `independent` mode publishes header/slug metadata cleanly and guides users to Resume Sync for rich experience and project blocks because custom portfolio block CRUD endpoints are not present.

4. **OA Coding Auto-Scoring Disabled Pending Sandbox Runner**
   - [`OASimulator.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/OASimulator.tsx) and [`OAResults.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/OAResults.tsx) continue saving code drafts safely while surfacing `Execution Unavailable — Draft Saved` when `executionCapability.available === false`.

5. **Pre-Existing Hook Dependency Warnings & Search Bar Popover**
   - [`UnifiedSearchBar.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/placement/UnifiedSearchBar.tsx) still exports/uses client-side quick-suggestion items on focus before navigating to live [`PlacementSearch.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/PlacementSearch.tsx).
   - [`useJobs.ts`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/hooks/useJobs.ts) and [`OASimulator.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/pages/OASimulator.tsx) retain pre-existing `react-hooks/exhaustive-deps` warnings.
