# Career & Placement Component Usage (Phase 5)

Phase 3 reusable primitives from `src/components/ui/` applied consistently across Phase 5 Career & Placement modules:

| Component | Source | Usage Across Phase 5 |
| :--- | :--- | :--- |
| `SectionHeader` | [`section-header.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/section-header.tsx) | Used as primary `as="h1"` page header, eyebrow, description, breadcrumbs, and toolbar actions across redesigned Career & Placement pages. |
| `StatCard` | [`stat-card.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/stat-card.tsx) | Used in `PlacementCell` (live DSA count, companies, mentors), `PlacementDashboard` (DSA Solved, Interview Prep Readiness, Mock Interviews), and `GroupDiscussionPrep`. |
| `StatusBadge` | [`badge.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/badge.tsx) | Used for semantic difficulty, interview outcome, booking status, verification, and ATS readiness badges. |
| `SearchInput` | [`search-input.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/search-input.tsx) | Used in `DSAPractice`, `InterviewPrep`, and `JobsPortal` with keyboard Escape-to-clear support. |
| `SimplePagination` | [`pagination.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/pagination.tsx) | Replaced custom Previous/Next buttons in `DSAPractice`. |
| `EmptyState` & `ErrorState` | [`EmptyState.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/EmptyState.tsx) | Used for standardized zero states, `variant="offline"` unavailable services (`/jobs`, `/certifications`, `/campaigns`, `/peer-benchmarking`), and retryable `ErrorState` panels. |
| `SkeletonCard` & `SkeletonList` | [`skeleton.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/skeleton.tsx) | Used for loading states across `PlacementDashboard`, `DSAPractice`, `InterviewPrep`, `MockInterviews`, `Assessments`, `PlacementResources`, `ResumeDashboard`, `CareerPath`, `CareerInsightsPage`, `JobsPortal`, and `ApplicationTracker`. |
| `ConfirmationDialog` | [`confirmation-dialog.tsx`](file:///c:/Users/edhub/Desktop/Anti%20Gravity%20Projects/platform-blueprint/src/components/ui/confirmation-dialog.tsx) | Replaced `window.confirm()` and ad-hoc confirmation dialogs for DSA progress reset, mock interview cancellation, resume deletion, and college application deletion. |
