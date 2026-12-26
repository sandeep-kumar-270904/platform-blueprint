# StudentHub — Database Engineering Report (Phase 3)

**Engine:** MongoDB + Mongoose `^9.7.3` | **Schemas Inventoried:** `268` model files (`276` model registrations) | **Connection Strategy:** `MONGO_URI` primary -> `.local-mongodb` persistent dev fallback (`backend/db.js`).

---

## 1. Schema Repairs Completed in Phase 3
| File | Defect Resolved | Change Applied | Runtime Impact |
|---|---|---|---|
| `backend/models/ScholarshipTemplate.js:5` | `PH1-DB-01`: Broken `ref: 'EssayBank'` (`MissingSchemaError` on `.populate('originalEssayId')`) | Updated to `ref: 'EssayResponse'` matching `EssayResponse.js` | `.populate('originalEssayId')` verified passing in Jest |
| `backend/models/RoommateProfile.js:94-112` | `SH-004`: Lacked DB storage for `.edu` verification OTPs (used volatile `Map()`) | Added `select: false` fields `emailVerificationCodeHash`, `emailVerificationExpires`, `emailVerificationPendingEmail`, `emailVerificationAttempts` | Persistent across restarts + brute-force attempt limit enforced |
| `backend/models/RepairProvider.js:51` | `PH1-DB-02`: Duplicate `2dsphere` index on `location.coordinates` | Removed inline `index: '2dsphere'`; kept canonical `schema.index({ "location.coordinates": "2dsphere" })` | Eliminated Mongoose startup warning observed in Jest & server logs |
| `backend/models/PortfolioPage.js:18` | `PH1-DB-02`: Duplicate unique index (`unique: true, index: true` + `schema.index`) | Removed inline `unique`/`index` duplicate; kept `portfolioPageSchema.index({ slug: 1 }, { unique: true })` | Clean index definition |
| `backend/models/LiveSession.js:36` | `PH1-DB-02`: Duplicate unique index on `joinCode` | Removed inline `unique: true`; kept `liveSessionSchema.index({ joinCode: 1 }, { unique: true })` | Clean index definition |
| `backend/models/AlumniProfile.js:77` | `PH1-DB-02`: Redundant secondary index alongside `userId: { unique: true }` | Removed redundant `schema.index({ userId: 1 })` | Clean unique index preserved |
| `backend/models/MentorProfile.js:63` | `PH1-DB-02`: Redundant secondary index alongside `user_id: { unique: true }` | Removed redundant `schema.index({ user_id: 1 })` | Clean unique index preserved |

---

## 2. Transaction & Concurrency Architecture Notes
- **Standalone / Local Dev Fallback Compatibility:** Because `backend/.local-mongodb` runs via `mongodb-memory-server` as a standalone single-node instance (no replica set oplog), multi-document Mongoose ACID `session.withTransaction(...)` would fail if forced unconditionally outside replica sets.
- **Consistency Strategy Applied & Recommended:**
  - Use **idempotency guards + atomic conditional updates** (`findOneAndUpdate` with status preconditions) — e.g., `webhooks.js` checks `booking.status === 'requested' && booking.paymentStatus === 'pending'` and `roommateAdmin.js` checks `status === 'pending'` before transitioning.
  - Persist ephemeral security state (OTPs, lockouts, refresh tokens, attempt counters) directly in MongoDB with expiry timestamps instead of in-memory `Map()` stores.
- **Remaining Schema/Query Backlog (`Phase 7 / Incremental`):**
  - `20` remaining models still mix field-level `index`/`unique` with `schema.index(...)` (lower runtime impact, non-blocking).
  - `45` schemas omit `timestamps: true` (`PH1-DB-05`), and `238` `.find()` queries lack pagination/caps (`PH1-DB-03`) — tracked cleanly in [MASTER_ISSUE_TRACKER.md](./MASTER_ISSUE_TRACKER.md).
