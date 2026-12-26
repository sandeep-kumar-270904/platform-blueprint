# StudentHub — Database Migration & Safety Plan (Phase 3)

**Rule:** No destructive schema or index drops were run against production. Local dev `.local-mongodb` and isolated `MongoMemoryServer` test instances verified all backward-compatible Phase 3 model updates cleanly.

---

## 1. Backward-Compatible Schema Changes Applied
1. **`RoommateProfile` (`backend/models/RoommateProfile.js:94-112`):**
   - **Change:** Added optional `select: false` fields (`emailVerificationCodeHash`, `emailVerificationExpires`, `emailVerificationPendingEmail`, `emailVerificationAttempts`) with `null` / `0` defaults.
   - **Compatibility:** Existing documents read cleanly with zero required migration backfill.
   - **Rollback:** Revert model schema lines; optional fields remain ignored cleanly by earlier code.
2. **`ScholarshipTemplate` (`backend/models/ScholarshipTemplate.js:5`):**
   - **Change:** Corrected broken Mongoose `ref: 'EssayBank'` -> `ref: 'EssayResponse'`.
   - **Compatibility:** ObjectId values already point to `EssayResponse` documents; no collection data changes needed.
3. **Duplicate Index Consolidation (`RepairProvider`, `PortfolioPage`, `LiveSession`, `AlumniProfile`, `MentorProfile`):**
   - **Change:** Removed duplicate Mongoose schema declaration wrappers while keeping the exact underlying MongoDB index specs (`2dsphere`, unique `slug`, unique `joinCode`, unique `userId`, unique `user_id`).
   - **Deployment Verification:** On production MongoDB, verify `db.<collection>.getIndexes()` confirms expected unique & geospatial indexes exist; if an old non-unique index previously shadowed a unique index, inspect duplicate rows cleanly before rebuilding.

---

## 2. Pre-Production Operational Recommendations (Before Phase 8 Cutover)
- **Primary MongoDB Atlas Connectivity:** Current dev `.env` points to `_mongodb._tcp.cluster0.gznlyfi.mongodb.net` which fails DNS (`querySrv ENOTFOUND`). Confirm active staging/production `MONGO_URI` and configure strict IP allowlists / VPC peering (never `0.0.0.0/0` per `SH-012`).
- **Pre-Migration Duplicate Email Normalization:** Normalize legacy mixed-case `User.email` records in staging only after taking a `mongodump` backup snapshot and verifying no case-collision duplicates exist.
- **OTP Field Backfill Hygiene:** Any pre-existing `ReferrerProfile` documents containing legacy plaintext `"123456"` `verificationCode` values in staging/prod should have pending codes invalidated (`{ $unset: { verificationCode: "", verificationCodeExpires: "" } }`) so deploy forces fresh CSPRNG OTP re-issuance.
