# StudentHub — End-to-End User Journey Test Report (Phase 7)

*(Distinguishes browser-executed multi-step journeys, Cypress specs on disk, and unexecuted workflows.)*

## 1. Live Authenticated End-to-End Browser Journeys (Playwright Chromium at `http://localhost:8080` + `:5000`)
- **Account Registration & Session Establishment (`/auth` -> `/dashboard`):**
  - Initial state: unauthenticated guest at `/auth`.
  - User actions: switched to `"Create your account"`, entered `"QA E2E Student"`, `"qa.e2e.phase7@studenthub.test"`, password, accepted Terms & Privacy Policy, submitted `"Create Account"`.
  - API requests & DB changes: `POST http://localhost:5000/api/auth/register` -> `201 Created`; `GET /api/auth/session` -> `200 OK`; persisted synthetic student user in local dev MongoDB.
  - Expected/Actual result: Toast `"Account created! Welcome to StudentHub."` rendered and SPA navigated automatically to `/dashboard` displaying authenticated workspace modules and user menu (`0` HTTP `>= 400`, `0` console errors).
- **Authenticated Core Module Traversal (`/dashboard`, `/notes`, `/events`, `/mentors`, `/team-hunt`, `/settings/notifications`):**
  - All 6 modules rendered real data headings cleanly with `0` HTTP `>= 400` and `0` console/ErrorBoundary errors.
- **Notifications Route Defect Found & Fixed (`/notifications` -> `/settings/notifications`):**
  - Initial run caught `/notifications` (linked from `CommunityDashboardWidget.tsx`) rendering `<NotFound />` `404`.
  - Added `<ProtectedRoute><Navigate to="/settings/notifications" replace /></ProtectedRoute>` in `src/App.tsx`; re-verification in browser confirmed redirect to `/settings/notifications` (`"Notification Settings"`, `0` HTTP `>= 400`, `0` console errors).
- **Role-Based Admin Guard (`/admin`):**
  - Navigating to `/admin` as the authenticated regular student rendered `"Access Restricted"` / `"Your account does not have permission to view this section."` with zero admin UI exposure.

## 2. Cypress Multi-User Specs (`BLOCKED / NOT EXECUTED`)
- `cypress/e2e/innovation-dashboard.cy.ts` exists on disk, but `cypress` is absent from `package.json` `devDependencies`; Cypress CLI runs remain **BLOCKED / NOT EXECUTED** until Cypress & seeded two-user CI credentials are installed.
