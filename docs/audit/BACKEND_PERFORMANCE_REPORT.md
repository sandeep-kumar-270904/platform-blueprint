# StudentHub — Backend Performance & Scalability Report (Phase 3)

Records concrete Phase 3 efficiency improvements and measured remaining bottlenecks for future sprints.

---

## 1. Phase 3 Improvements Applied
- **Eliminated Duplicate Route Dispatch Overhead (`SH-008`):** Removed `18` duplicate `app.use()` router registrations in `backend/server.js`, reducing Express route-tree traversal depth per request.
- **Eliminated 5 Duplicate Index Definitions (`PH1-DB-02`):** Removed duplicate index declarations on `RepairProvider` (`2dsphere`), `PortfolioPage` (`slug`), `LiveSession` (`joinCode`), `AlumniProfile` (`userId`), and `MentorProfile` (`user_id`), eliminating Mongoose index-conflict warnings and redundant write amplification.
- **Bounded Recommender Query (`colleges.js:676`):** Replaced full unprojected `College.find({ draft: { $ne: true } })` collection load + unescaped RegExp scan with server-side `.select('name location fees rating coursesOffered').limit(20).lean()` + escaped ReDoS-safe regex filter.
- **Bounded User Search (`users.js:15`):** Added `64`-char slice + regex escaping on `/api/users/search` preventing catastrophic regex backtracking.
- **Lightweight Admin Check (`middleware/admin.js`):** Added `.select('role adminRole banned deletedAt').lean()` instead of hydrating full `User` Mongoose documents on every admin request.

---

## 2. Measured / Known Remaining Efficiency Debt (Non-Blocking for Dev, Tracked for Phase 7)
- **Unbounded `.find()` Queries (`PH1-DB-03`):** `238` query sites (especially bulk admin dashboards) should adopt capped pagination & `.lean()` projections.
- **N+1 Loop Queries (`PH1-DB-04`):** `62` loop query sites (`placementReferrals.js`, `collegeQA.js`, `creators.js`, `interviewPrep.js`) should migrate to `$in` + `$group` aggregations.
- **Synchronous Filesystem Calls (`PH1-BE-05`):** `18` `readFileSync` / `unlinkSync` / `statSync` calls (`resumeController.js`, `adminAlumniRegistry.js`, `uploads.js`) should convert to `fs.promises.*`.
- **Test Timing Observed (`MongoMemoryServer`):** Full backend Jest suite (`9` suites, `27` tests) runs cleanly in `5.26s`.
