# StudentHub — Multi-College & Institution Onboarding Guide

Workflow for onboarding a new college, department cohort, or placement cell without affecting existing ANITS or single-campus records.

## 1. Architecture & Isolation Model
- **Tenant Registry (`backend/models/Institution.js`):** Tracks college `name`, unique email `domain`, `seatLimit`, `seatsUsed`, `adminUserIds`, and `status` (`trial`, `active`, `suspended`).
- **Per-Institution Configuration (`backend/models/InstitutionalConfig.js`):** Stores departments, programs, academic years, sections, semesters, batches, and feature flags keyed by `configKey = inst_<institutionId>` (`'default'` preserves backward compatibility with existing single-campus/ANITS data).
- **User Affiliation (`User.institutionId`):** Associates students and `college_admin` accounts with a specific `Institution._id`. Cross-college access in `/api/admin/governance/*` is blocked server-side (`403 Forbidden`) by `checkInstitutionScope()`.

## 2. Step-by-Step Campus Onboarding Workflow
1. **Coordinator Inquiry:** Institutional representatives submit an onboarding request via `/pilot#institutions` (`POST /api/institution/inquiries`).
2. **Verification & Provisioning:** A `super_admin` or `platform_admin` opens `/admin?section=pilot-growth`, reviews queued inquiries, verifies the institutional email domain, and creates the tenant (`POST /api/admin/governance/institutions`), optionally assigning an existing verified coordinator account as `college_admin`.
3. **Academic Setup:** The assigned `college_admin` opens `/admin?section=institution` to customize their institution's departments, academic programs, batches, and event/content approval flags.
4. **Student Pilot Rollout:** Share the campus signup/pilot URL (`/auth?mode=signup&pilot=pilot-cohort-1`) or verified peer invite links (`/invite/:token`). Students matching an `active` institution domain can claim seats (`POST /api/institutions/claim-seat`) where enabled.
5. **Suspension & Safeguards:** Suspending an institution (`POST /api/institutions/:id/suspend`) preserves data while revoking Pro institution seats safely and logging an audit entry.
