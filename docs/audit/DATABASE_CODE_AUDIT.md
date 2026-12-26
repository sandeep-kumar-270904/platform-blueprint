# StudentHub — Database Code Audit (Phase 1)

**Audit Date:** 2026-12-26  
**Scope:** Static inspection of all `268` Mongoose schema files (`backend/models/`), `backend/db.js`, and query patterns across routes, controllers, and services. **No production or test databases were modified.**

---

## 1. Schema & Connection Overview
- **Connection Layer (`backend/db.js`):** Mongoose `^9.7.3` (`maxPoolSize: 100`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`). When primary `MONGO_URI` is unreachable (e.g., Atlas `ENOTFOUND`) in non-production (`ALLOW_LOCAL_DEV_DB !== 'false'`), automatically falls back to `mongodb-memory-server` persisted at `backend/.local-mongodb/`.
- **Total Model Files:** `268` (`276` registered model names).
- **Index Coverage:** `156` models call `schema.index(...)`; `140` declare field-level `index: true` or `unique: true`.

---

## 2. Confirmed Schema, Relationship & Query Defects (Static)

| Finding ID | Severity | Category | Evidence / Exact Location | Impact & Recommended Fix |
|---|---|---|---|---|
| **PH1-DB-01** | **MEDIUM** | Broken Schema `ref` | `backend/models/ScholarshipTemplate.js:5` (`originalEssayId: { type: ObjectId, ref: 'EssayBank' }`) | No Mongoose model named `'EssayBank'` is registered anywhere in `backend/models/` (causing `MissingSchemaError` if `.populate('originalEssayId')` is invoked). Verify actual model name (e.g. `Essay` or `EssayBankEntry`) before Phase 3 repair. |
| **PH1-DB-02** | **LOW** | Duplicate Index Declarations | `36` fields across `25` models (e.g., `RepairProvider.js` reported live at Jest runtime `[MONGOOSE] Warning: Duplicate schema index on {"location.coordinates":"2dsphere"}`; plus `AlumniProfile.userId`, `AlumniRegistry.institutionalEmail`, `CareerRole.title`, `CommunityFollow.*`, `LearningResource.*`, `LiveSession.joinCode`, `MentorProfile.user_id`, `PortfolioPage.slug`, `SiteContent.pageSlug`, `UserFollow.*`, etc.) | Declaring both `{ index: true }` / `{ unique: true }` at field level AND `schema.index(...)` produces startup warnings and redundant index build metadata. Consolidate on `schema.index(...)` in Phase 3. |
| **PH1-DB-03** | **MEDIUM** | Unbounded Queries (Missing Pagination / Limits) | `238` `.find(...)` calls across backend routes/controllers without `.limit(...)` (e.g., `backend/routes/admin.js:102, 1349, 1350`, `adminMentorsOverview.js:150, 160, 168, 178`, `adminPlacement.js:58, 100, 184`, `colleges.js:680` `College.find({ draft: { $ne: true } })`, `alumniConnections.js:384, 405, 431`, `aptitude.js:146`, `assessments.js:60`, `career.js:12`) | Large collections risk memory spikes, high GC pressure, and slow event-loop stalls under realistic data volume. Enforce cursor/limit pagination and field projections (`.select()`/`.lean()`). |
| **PH1-DB-04** | **MEDIUM** | N+1 Query Patterns in Loops | `62` query invocations inside `for` / `while` / `.map(async)` loops across backend handlers (e.g., `placementReferrals.js:23` `ReferralRequest.countDocuments` inside `profiles.map`, `collegeQA.js:17, 64` `CollegeAnswer.find` & `CollegeOfficialAccount.findOne` per question, `creators.js:656-657` `QuizAttempt.countDocuments` x2 per quiz, `interviewPrep.js:30` `countDocuments` per company, `news.js:121, 274`) | Multiplies MongoDB roundtrips linearly with list length. Replace with `$in` + Mongoose aggregation `$group` / `$lookup` pipelines in Phase 3. |
| **PH1-DB-05** | **LOW** | Missing Schema Timestamps & Unreferenced Models | `45` schemas omit `{ timestamps: true }` (e.g., `Job`, `JobAlert`, `Hostel`, `HostelReview`, `EventDiscussion`, `AuthEvent`, `ClassroomTransaction`); `7` models have `0` non-test imports (`ApplicantFeedback.js`, `ClassroomTransaction.js`, `DailyChallenge.js`, `FundingResource.js`, `JobInvite.js`, `ScholarshipTemplate.js`, `SubmitterTrustProfile.js`). | Reduces auditability (`createdAt`/`updatedAt` inconsistency) and leaves orphaned schema definitions from removed/unmounted modules. |
| **PH1-DB-06** | **LOW** | Inconsistent Foreign-Key Naming | Mixed FK names (`user`, `userId`, `user_id`, `author`, `creator`, `poster`, `menteeId`, `teacherId`) across models (e.g. `MentorProfile.user_id` vs `AlumniProfile.userId` vs `RoommateProfile.user`) | Requires callers to normalize lookups carefully and contributed to past frontend/backend DTO mismatches. |

*See [MASTER_ISSUE_TRACKER.md](./MASTER_ISSUE_TRACKER.md) for authoritative tracking.*
