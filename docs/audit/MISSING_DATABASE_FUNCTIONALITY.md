# StudentHub — Missing Database Functionality & Schema Defects (Phase 2)

Covers missing persistence stores, broken Mongoose references, schema hygiene gaps, index conflicts, and query scalability risks across the `268` Mongoose models.

---

## 1. Volatile / Missing Persistence Stores
| Feature Area | File & Lines | Problem | Required Fix | Priority |
|---|---|---|---|---|
| **Roommate Email Verification Tokens (`F-094`)** | `backend/controllers/roommateVerificationController.js:7, 26` | Stores verification OTP codes in an in-memory `Map()`, losing active codes across restarts/horizontal scaling and storing plaintext codes (`SH-004`). | Persist hashed OTP, expiry timestamp, email, and retry counter on a MongoDB schema (`RoommateProfile` or `RoommateVerificationToken` w/ TTL index). | **P0** |
| **Room Chat History & Active Classroom Map** | `backend/server.js` (`roomChatHistory`, `activeClassroomConnections`) | Live classroom chat messages & active participant maps are held only in single-process memory. | Persist classroom chat/Q&A if recap persistence is required, or document explicitly as ephemeral single-instance WS state; use Redis adapter before multi-instance scale. | P2 |
| **Doubt Solving / Placement Q&A (`F-046`)** | `QuestionDetail.tsx`, `QnAFeed.tsx`, `AskQuestionForm.tsx` | Q&A answers, comments, votes, and accepted flags exist only in React component state (`SH-006`) instead of persisting to `Question` collection via `/api/qa`. | Bind frontend Q&A components to `routes/qa.js` & `Question` model. | P1 |

---

## 2. Broken References, Missing Models & Schema Integrity Issues
| Issue ID | File & Lines | Defect | Impact | Priority |
|---|---|---|---|---|
| **PH1-DB-01** | `backend/models/ScholarshipTemplate.js:5` | `ref: 'EssayBank'` references a non-existent Mongoose model name. | Any `.populate()` call fails with `MissingSchemaError`. | P1 |
| **PH1-DB-02** | `25` model files (`RepairProvider.js`, `AlumniProfile.js`, `MentorProfile.js`, `PortfolioPage.js`, `LiveSession.js`, etc.) | `36` duplicate index declarations (combining inline `index: true`/`unique: true` with `schema.index(...)`). | Emits runtime Mongoose duplicate-index warnings at startup and creates redundant index maintenance overhead. | P2 |
| **PH1-DB-05** | `45` models across `backend/models/` | Omit `{ timestamps: true }` (`Job`, `Hostel`, `ClassroomTransaction`, etc.). | Missing `createdAt`/`updatedAt` audit trail. | P3 |
| **PH1-DB-06** | Cross-schema FKs (`User` references) | Mixed foreign key conventions (`user`, `userId`, `user_id`, `owner`, `creator`, `host_id`) across modules. | Increases subtle ownership-query bugs and requires careful adapter mapping. | P3 |
| **Orphaned Models** | `backend/models/` (`7` models incl. `ClassroomTransaction.js`) | Defined on disk with zero active callers (`ClassroomTransaction` leftover from stripped paid classroom UI). | Audit & prune obsolete schemas cleanly in Phase 3. | P3 |

---

## 3. Query Correctness, Performance & Environment Availability
| Issue | Scope | Evidence | Impact | Priority |
|---|---|---|---|---|
| **Primary Atlas DNS Failure in Local Dev** | `backend/db.js`, `backend/.env` | Live startup logs `querySrv ENOTFOUND _mongodb._tcp.cluster0.gznlyfi.mongodb.net`; falls back to persistent local `.local-mongodb`. | Data created in local dev `.local-mongodb` is isolated from remote Atlas cluster; local dev vs staging DB mismatch risks. | P1 |
| **Unbounded Collection Scans (`PH1-DB-03`)** | `238` `.find()` queries (`admin.js`, `colleges.js:680`, `adminMentorsOverview.js`, `alumniConnections.js`) | Missing `.limit()` / pagination & `.select()` field caps. | Memory spikes & slow responses under production collection growth. | P2 |
| **N+1 Query Loops (`PH1-DB-04`)** | `62` locations (`placementReferrals.js:23`, `collegeQA.js:17,64`, `creators.js:656`, `interviewPrep.js:30`) | Sequential per-item queries inside `map`/`for` loops. | Latency multiplies linearly with result counts. | P2 |
| **Missing DB Pagination/Constraints Audit** | `User.js`, `Auth.tsx` / `passport.js` | Case-insensitive email normalization fixed in `passport.js`, but legacy non-normalized emails or duplicate team methods (`teamController.js:712,860`) need migration check before strict constraints. | Low-risk normalization cleanup in Phase 3. | P3 |
