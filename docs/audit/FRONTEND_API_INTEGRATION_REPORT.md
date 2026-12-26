# StudentHub — Frontend API Integration Report (Phase 5)

## 1. Environment-Independent API Origin Resolution (`PH0-004`)
- Exported `API_ORIGIN` and `resolveMediaUrl()` from [src/lib/api.ts](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/lib/api.ts), normalizing `VITE_API_URL` and falling back to `http://localhost:5000` only in local dev.
- Eliminated hardcoded `http://localhost:5000` and relative `/api/*` fetch failures across all `14` identified files:
  - Hooks: `useHostels.ts`, `useHostelInquiries.ts`, `useHostelReviews.ts`.
  - Components: `HostelFormModal.tsx`, `HostelReviews.tsx`, `HostelsMapView.tsx`, `MyHostelsList.tsx`, `RoomRentalFormModal.tsx`, `OASimulationTab.tsx`, `ATSScoreChecker.tsx`, `CompanyResumeTips.tsx`, `ResumeManager.tsx`, `CareerSimulator.tsx`.
  - Pages: `EventCreate.tsx`, `AdminCareerOpportunities.tsx`.

## 2. Connected Prefix Mismatches & Live Workflows (`PH0-003`, `SH-006`, `PH2-FE-01`)
- **Placement Q&A (`SH-006`):** Added `GET /api/qa/questions/:id`, optional `?mine=true` & `?bookmarked=true` filters on [backend/routes/qa.js](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/backend/routes/qa.js), and replaced mock data in `QnAFeed.tsx`, `AskQuestionForm.tsx`, and `QuestionDetail.tsx` with live API calls and DB-verified `isAsker` ownership checks.
- **Career Path Simulator (`PH0-003`):** Fixed `CareerSimulator.tsx` endpoint path from `/api/simulator/simulate` (`404`) to `/api/career-simulator/simulate`.
- **Notes Study Sessions (`PH0-003`):** Fixed `NotesHub.tsx` endpoint path from `/api/study-sessions` (`404`) to `/api/learning-sessions`.
- **Daily Hacks (`PH2-FE-01`):** Replaced empty `mockHacks`/`mockAchievements` arrays in `DailyHacks.tsx` with live `/api/community/posts?tag=daily-hack` and `?tag=achievement` queries, creation modal, like toggle, and save bookmarking.
- **Admin Repair Edit (`SH-010`):** Wired `AdminRepairPanel.tsx` edit action to live `PUT /api/admin/repair/providers/:id`.

## 3. Remaining Unbacked Frontend Endpoints (Backend Scoped Outside Phase 5)
- `/jobs` (`JobsPortal.tsx`) -> needs `/api/jobs` router or integration with `/api/career-opportunities`.
- `/public/testimonial/:token` (`PublicTestimonialForm.tsx`) -> needs `/api/testimonials` router (`PH2-DIS-02`).
- `/resume-builder/campaigns` & `/resume-builder/benchmarking` -> intentionally display offline EmptyStates until Phase 6+ backend modules are added (`SH-011`).
