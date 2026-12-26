# StudentHub — Missing Frontend Features (Phase 2)

Identifies user-facing UI controls, pages, route guards, and error feedback that are missing for backend capabilities or expected workflows.

| Missing Item | Feature ID | Related Backend / Files | Current Gap & Impact | Priority |
|---|---|---|---|---|
| **Billing & Subscription Management UI** | `F-066` | `backend/routes/subscriptions.js`, `src/pages/BillingSettings.tsx` *(unrouted)* | `BillingSettings.tsx` exists on disk but has no `<Route>` in `src/App.tsx` and no link in `SettingsLayout`. Users cannot view plan status or manage billing in the UI. | P1 |
| **Role-Based Route Guard on 21 `/admin/*` Routes** | `F-096` | `src/components/auth/ProtectedRoute.tsx`, `src/App.tsx` | `ProtectedRoute` checks only `Boolean(user)`, allowing non-admin logged-in users to load `/admin/*` pages before backend `403` rejections fire (`PH0-006`). Also `/institution-dashboard` (`F-062`) omits `ProtectedRoute` entirely. | P1 |
| **Alumni Quick Actions & Event/Opportunity Creation Controls** | `F-069`, `F-071`, `F-072` | `AlumniConnectionsHub.tsx:142,146`, `AlumniEventsPage.tsx:125`, `AlumniKnowledgePage.tsx:117`, `AlumniOpportunitiesPage.tsx:162` | UI tiles/buttons show `toast.info('... coming soon')` instead of navigation or modals. | P2 |
| **Admin Repair Shop Edit Dialog** | `F-095` / `F-096` | `src/pages/admin/AdminRepairPanel.tsx:198` | "Edit" action shows `"Edit functionality coming soon"` instead of opening an edit form for existing repair providers. | P2 |
| **Daily Hacks Submission Form & Persistence UI** | `F-089` | `src/pages/DailyHacks.tsx:35` | `"Share Your Hack"` button has no `onClick` handler or modal, and cards iterate empty local arrays. | P3 |
| **Backend-Only Unwired Consoles (`AdminQuizModeration`, `QuizAssignmentDashboard`, `InstitutionAdminDashboard`, `ComplianceTracker`)** | `F-029`, `F-075`, `F-078` | `src/pages/*` (`16` unrouted pages) + `backend/routes/{dataSources,scholarshipTrust,adminNews,quizAssignments,institutionAdmin}.js` | Multiple admin/teacher workflows exist on backend/page disk files without router wiring in `App.tsx`. | P2 |
| **Honest UI Degradation for Unconfigured AI & Sandboxed OA** | `F-038`, `F-042`, `F-058` | `OASimulator.tsx`, `AIMentor.tsx`, `AILearningPaths.tsx` | When `GEMINI_API_KEY` is absent or OA code runner is disabled, UI should clearly present unavailable/MCQ-only notices rather than displaying random mock scores or mock paths (`PH1-INT-01`). | P2 |
| **User-Facing Error States for 59 Empty Catch Blocks** | Cross-Module | `ErrorBoundary.tsx:38`, `ProfileManager.tsx`, `NotificationsPanel.tsx`, `TeamChat.tsx`, etc. | Empty `catch {}` blocks leave users without failure banners or retry triggers when requests fail (`PH1-FE-06`). | P2 |
