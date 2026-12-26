# StudentHub — Frontend Component & Hook Inventory (Phase 5 Recalculated)

**Recalculated Counts (`src/`):** `605` `.ts`/`.tsx`/`.css` files before adding Phase 5 regression suite (`164` pages, `348` components, `65` hooks, `7` lib modules, `2` utils, `1` service, `1` config, `1` types, `8` root files, plus `10` Vitest files).

## Core & Repaired Shared Primitives
1. **Navigation & Routing Guards:**
   - [ProtectedRoute.tsx](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/auth/ProtectedRoute.tsx) — Enforces authenticated session + declarative `allowedRoles` check (`PH0-006` repaired).
   - `AppShell.tsx`, `Header.tsx`, `TopNav.tsx`, `CommandPalette.tsx`, `ErrorBoundary.tsx`, `MaintenanceMode.tsx`.
2. **API & Media Resolution (`src/lib/api.ts`, `src/utils/sanitizeHtml.ts`):**
   - [api.ts](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/lib/api.ts) — Unified Axios client + `API_ORIGIN` + `resolveMediaUrl()` (`PH0-004` repaired across `14` callers).
   - [sanitizeHtml.ts](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/utils/sanitizeHtml.ts) — DOMParser HTML allowlist sanitizer (`PH1-SEC-05`).
3. **Domain Component Groups Updated in Phase 5:**
   - **Placement (`src/components/placement/`):** `QnAFeed.tsx`, `AskQuestionForm.tsx`, `OASimulationTab.tsx`, `ATSScoreChecker.tsx`, `CompanyResumeTips.tsx`, `ResumeManager.tsx`.
   - **Creators (`src/components/creators/`):** `CreatorCard.tsx`, `CreatorMediaAndBody.tsx` (ESLint regex escape fixed), `CreatorReviewModal.tsx` (union author guard fixed).
   - **Roommates (`src/components/roommates/`):** `RoommateConnectionsView.tsx` (Rules-of-Hooks crash fixed), `RoommateSavedView.tsx` (ESLint unused expression fixed).
   - **Hostels & Housing (`src/components/hostels/`, `src/components/room-rentals/`):** `HostelFormModal.tsx`, `HostelReviews.tsx`, `HostelsMapView.tsx`, `MyHostelsList.tsx`, `RoomRentalFormModal.tsx`, `useHostels.ts`, `useHostelInquiries.ts`, `useHostelReviews.ts`.
   - **Scholarships (`src/hooks/useScholarshipCircles.ts`):** Extracted `useScholarshipCircleDetails` top-level hook (`PH1-FE-02`).
   - **Dashboard & UI Primitives:** `DashboardOverview.tsx` (`SkeletonList rows` fix), `command.tsx` (`CommandDialogProps` type alias), `RichText.tsx`, `LinkPreview.tsx`, `CareerSimulator.tsx`.
