# StudentHub — Administrator & Governance Guide

Authoritative guide for platform administrators, college coordinators, moderators, and support staff operating `/admin`.

## 1. Role Hierarchy & Scope (`backend/config/rbac.js`)
- **Super Admin (`super_admin`):** Full platform governance, RBAC role assignments, institutional provisioning, AI provider credentials, and audit review.
- **Platform Admin (`platform_admin`):** Day-to-day multi-college oversight, user moderation, announcements, content approvals, and institutional inquiry triage.
- **College Admin (`college_admin`):** Strictly scoped by `User.institutionId` (`checkInstitutionScope`). Can manage users, institutional department/batch configuration, and view product analytics **only within their assigned institution** (`403` across institutions).
- **Department Admin (`department_admin`):** Strictly scoped by `User.department` (`checkDepartmentScope`) for verification, resources, and department announcements.
- **Placement Admin / Event Manager / Moderators / Support Staff:** Task-specific permissions enforced server-side via `requirePermission(...)` and `requireAnyPermission(...)`.

## 2. Core Governance Console Sections (`/admin`)
- **Overview & Search:** Real DB KPIs, bounded date filters, and permission-aware global admin search.
- **Users & RBAC:** Search, verify academic accounts, suspend/reactivate, inspect user audit history, and assign permitted governance roles without privilege escalation.
- **Reports, Support & Feedback:** Manage abuse reports through lifecycle states, respond to student support tickets (`internalNotes` never leak to students), and prioritize `ProductFeedback` bug reports.
- **Health, AI & Placement Operations (`/admin` -> Health):** Monitor database readiness, grouped API `5xx` errors, `[UI]` `ErrorBoundary` crash telemetry, background worker `isStuck` indicators, `SEV-1`/`SEV-2` operational alerts, masked AI keys, and `SENTRY_DSN`/`PROMETHEUS_ENDPOINT` status.
- **Pilot & Multi-College (`?section=pilot-growth`):** View consented WAU/MAU, Day-7 retention cohorts, onboarding drop-off funnel, underused modules, onboard new `Institution` tenants, triage institutional inquiries, approve/pause Campus Ambassadors, and review the automated Pilot Expansion Recommendation.
- **Audit Logs:** Immutable, redacted trail of sensitive governance mutations.
