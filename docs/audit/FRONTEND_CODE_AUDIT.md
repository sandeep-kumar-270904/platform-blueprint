# StudentHub — Frontend Source Code Audit (Phase 1)

**Audit Date:** 2026-12-26  
**Scope:** `src/` (`164` pages, `348` components, `65` hooks, `1` service, `8` Vitest files, `src/main.tsx`, `src/App.tsx`, `src/sw.ts`).

---

## 1. Automated Diagnostics Summary
- **TypeScript (`npx tsc -p tsconfig.app.json --noEmit`):** **FAIL — 244 errors** (Top error codes: `TS2339` x110, `TS2322` x65, `TS2367` x17, `TS2345` x11, `TS2304` x10, `TS2552` x5). Top error files: `EventDetail.tsx` (`22`), `QuizTake.tsx` (`22`), `CreatorsZone.tsx` (`16`), `mockRepairData.ts` (`13`), `MockInterviews.tsx` (`11`), `TechNews.tsx` (`11`), `sw.ts` (`11`), `CompanyPrepDetail.tsx` (`10`), `NotFound.tsx` (`7`), `DashboardOverview.tsx` (`6`).
- **ESLint (`npm run lint`):** **FAIL — 129 problems (14 errors, 115 warnings)**, despite `no-unused-vars`, `no-explicit-any`, and `no-empty` being disabled in `eslint.config.js`.
- **Vitest (`npm run test`):** `8/8` files (`35/35` tests) pass, though `src/tests/events.test.tsx` (`8` lines) is a trivial `expect(true).toBe(true)` smoke placeholder.

---

## 2. Confirmed Frontend Bugs, Runtime Crash Risks & UI Defects

| Finding ID | Severity | File(s) & Line Numbers | Problem & Impact |
|---|---|---|---|
| **PH1-FE-01** | **HIGH** | `src/components/roommates/RoommateConnectionsView.tsx:49–56` | **React Rules-of-Hooks Crash Risk:** Conditional early `return null;` on line `49` executes **before** `useToast()` (`line 51`) and `React.useState(...)` (`line 53`). Transitions between unloaded/loaded `myProfile` trigger React runtime exception (*Rendered more/fewer hooks than during previous render*). |
| **PH1-FE-02** | **HIGH** | `src/hooks/useScholarshipCircles.ts:60` | **Rules-of-Hooks Violation Inside Helper Function:** `getCircleDetails` calls `useQuery(...)` inside a non-hook inner function returned by `useScholarshipCircles()`. |
| **PH1-FE-04** | **HIGH** | `src/pages/CreatorsZone.tsx:383, 570–574, 590–598, 633–634, 666` | **Runtime `ReferenceError` & Mismatched Handler Signatures (`tsc`):** Calls undefined `setReviewItem` & `setIsReviewModalOpen` (`L570, 574`); passes `(item: CreatorContentItem)` where `(authorId: string)` is expected (`L383, 571, 633`); passes invalid `tab` union `"upload"` instead of `"preview" \| "edit"`. |
| **PH1-SEC-05** | **HIGH** | `src/pages/AlumniKnowledgePage.tsx:98` | **Unsanitized `dangerouslySetInnerHTML` (Stored XSS Risk):** Injects raw `post.content` directly into DOM without `DOMPurify` sanitization. |
| **SH-006** | **HIGH** | `src/pages/QuestionDetail.tsx:11, 15–34, 42–53`, `src/components/placement/QnAFeed.tsx:11, 56`, `src/components/placement/AskQuestionForm.tsx:7, 16` | **Mock Data & Fake Ownership (Confirmed Open):** Placement Doubt Q&A feed/detail relies on hardcoded `mockQuestions`/`mockAnswers`, hardcodes `const isAsker = true;`, and keeps accepted-answer state local to React. |
| **SH-010** | **MEDIUM** | `src/pages/AlumniConnectionsHub.tsx:142,146`, `AlumniEventsPage.tsx:125`, `AlumniKnowledgePage.tsx:117`, `AlumniOpportunitiesPage.tsx:162`, `src/pages/admin/AdminRepairPanel.tsx:198` | **Non-Functional "Coming Soon" Action Buttons:** Five user-facing alumni actions and one admin repair edit action show `"coming soon"` toasts instead of navigating/persisting. |
| **SH-011** | **MEDIUM** | `src/pages/CampaignTracker.tsx:8–41`, `src/pages/PeerBenchmarking.tsx:8–41` | **Disabled Modules Exposed in Router:** Both routed pages display explicit disabled notices because `/api/campaigns` and `/api/peer-benchmarking` do not exist on backend. |
| **PH0-003** | **HIGH** | Multiple routed pages (`JobsPortal`, `DeveloperSettings`, `NotificationSettings`, `SuccessStoriesPage`, `ResumeWorkshops`, `PublicRecommendationForm`, `PublicTestimonialForm`, `RecruiterVerify`, `CollegeDetail`, `NotesHub`, `CareerSimulator`) | **25 Unmatched Frontend `/api/*` Endpoints:** Routed pages call endpoints that are unmounted or mismatched on `backend/server.js` (e.g. `CareerSimulator.tsx` calls `/api/simulator/simulate` instead of mounted `/api/career-simulator`; `NotesHub.tsx` calls `/api/study-sessions` instead of `/api/learning-sessions`). |
| **PH0-004** | **HIGH** | `src/components/hostels/*` (5), `src/hooks/useHostel*` (3), `OASimulationTab.tsx`, `RoomRentalFormModal.tsx`, `ATSScoreChecker.tsx`, `CompanyResumeTips.tsx`, `ResumeManager.tsx`, `AdminCareerOpportunities.tsx` | **Broken Production API URLs:** `10` files hardcode `http://localhost:5000` without reading `VITE_API_URL`, and `4` call relative `fetch('/api/...')`, breaking decoupled production deployments. Also `242` files read `localStorage.getItem('token')` directly instead of unified `api` interceptor / `useAuth()`. |
| **PH1-FE-05** | **MEDIUM** | `src/components/dashboard/DashboardOverview.tsx:409, 416, 561, 620` | **Invalid Props Passed to Shared Design System Primitives:** Passes `count={...}` instead of `rows` to loading skeleton and `actionHref` prop mismatch on `EmptyState`, flagged by `tsc`. |
| **PH1-FE-06** | **MEDIUM** | `59` catch blocks across `src/` + `115` `react-hooks/exhaustive-deps` / `react-refresh` ESLint warnings | **Silent Catch Swallowing & Stale Effect Dependencies:** Catch blocks silently ignore failures across `AdminPageManager.tsx`, `RichComposer.tsx`, `NotificationsPanel.tsx`, `ProfileManager.tsx`, `BrainstormRooms.tsx`, `TeamChat.tsx`, `ErrorBoundary.tsx`; stale closures exist across `useEffect` dependencies in `QuizTake.tsx`, `StudyGroupDetail.tsx`, `Repair.tsx`, etc. |
| **PH1-FE-03** | **LOW** | `src/components/roommates/RoommateSavedView.tsx:72`, `src/main.tsx:9`, `src/components/ui/command.tsx:24`, `Community/Creators` regex escapes | **Remaining ESLint Errors:** Unused expression `a && b()`, mutable `let resource`, unnecessary regex escapes, and `require()` in `tailwind.config.ts:197`. |
