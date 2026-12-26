# StudentHub — API Implementation Report (Phase 3)

Documents backend API route consolidation, new endpoints implemented, bug fixes, error contract normalization, and remaining unmatched callers.

---

## 1. Consolidated Route Registration (`backend/server.js`)
- Removed `18` duplicate `app.use()` mounts (`SH-008`), preserving exact first-match middleware behavior:
  - Kept `/api/webhooks` **before** global `express.json()` (`server.js:527`) so `POST /api/webhooks/stripe` and `/daily` verify raw signatures cleanly.
  - Kept `/api/auth` behind `authLimiter` cleanly (`server.js:624`) and removed the redundant un-throttled mount.
  - Kept `/api/settings` behind `authLimiter`.

---

## 2. Newly Created & Newly Mounted Routers (`+7` Active API Prefixes)
| Mount Prefix | Router File | Purpose | Security & Validation Applied | Verification |
|---|---|---|---|---|
| `/api/recruiter` | `backend/routes/recruiter.js` *(NEW)* | `POST /verify`, `GET /status` | `authMiddleware`, companyName length guard, `http(s)` URL validation, persists `User.recruiterProfile` `pending` | Jest `phase3BackendRepairs` (`201`) |
| `/api/workshops` | `backend/routes/workshops.js` | Resume workshops CRUD/join/share | All routes protected by `auth` | Syntax & `require()` clean |
| `/api/dev` | `backend/routes/developerApi.js` | Developer API tokens for resume data | `auth` on token CRUD; Bearer `tokenHash` lookup on `/public/resume-data` | Syntax & `require()` clean |
| `/api/recommendations` | `backend/routes/recommendations.js` | Request/submit public recommendations | `auth` on internal CRUD + PII-sanitized public token snapshots | Tested in `phase1Security.test.js` |
| `/api/success-stories` | `backend/routes/successStories.js` | Public & student success stories | Public `/public`, `auth` on user CRUD, `requireAdmin` on moderation | Syntax & `require()` clean |
| `/api/certifications` | `backend/routes/certifications.js` | User certifications wallet + admin verify | `auth` + `requireAdmin` | Syntax & `require()` clean |
| `/api/reviews` | `backend/routes/reviews.js` | Report/manage reviews & college averages | `auth` on mutations | Syntax & `require()` clean |

---

## 3. Existing Endpoints Fixed or Hardened
| Endpoint | Fix Applied | Evidence |
|---|---|---|
| `GET /api/mentors` & `GET /api/mentors/recommendations` | Defined `isMentorBookingReady(mentor)` (`PH2-BE-01`) preventing `500 ReferenceError` and null `user_id` dereferences | Jest `200` with verified mentor match |
| `GET /api/repair/providers` & `/api/repair/admin/*` | Registered explicit `/providers` handler above `/:id` (`200`) and enforced `adminMiddleware` on `/admin/*`; moved `module.exports = router` to EOF | Jest `200` on `/api/repair/providers` |
| `POST /api/webhooks/{stripe,daily,assemblyai}` | Fail-closed `503` when secrets absent; `express.raw` + Stripe/HMAC verification on `/stripe` & `/daily`; `express.json()` + secret check (`401`) on `/assemblyai` | Jest `503`, `401`, `200` |
| `POST /api/subscriptions/create-checkout-session` | Removed mock direct tier mutation (`SH-002`); creates real Stripe Checkout session when configured or returns `503` | Jest `503` + `tier === 'free'` unchanged |
| `POST /api/placement-referrals/{opt-in,verify-otp}` | Replaced `"123456"` (`SH-003`) with CSPRNG 6-digit SHA-256 OTP + email dispatch; stripped code fields from responses | Jest `400` on `"123456"`, `200` on real OTP |
| `POST /api/roommates/verification/{request,confirm}-email-code` | Persisted hashed OTP + 5-attempt limit on `RoommateProfile` (`SH-004`); removed stdout code log | Jest `200` on dispatched OTP |
| `POST /api/note-comments/comments/:id/helpful` | Enforced parent `Note.user_id` or `admin` ownership (`403` for non-owners, `SH-007`) | Jest `403` non-owner, `200` owner |
| `PUT/POST /api/admin/site-content/*` & `/api/admin/roommates/*` | Applied router-level `authMiddleware` + `adminMiddleware` (`PH1-SEC-01`, `PH1-SEC-04`) | Jest `401` / `403` / `200` |
| `POST /api/events/sync` | Added `authMiddleware, adminMiddleware` (`PH1-SEC-02`) | Jest `401` / `403` |
| `POST /api/colleges/recommend` & `GET /api/users/search` | Escaped regex metacharacters (`ReDoS`), capped lengths/limits, added `optionalAuth` + `qaPostLimiter` on recommender | Jest & code verified |
| `POST /api/ai/*` & `POST /api/ai-paths/generate` | Returned honest `503` `{ unavailable: true }` instead of fake text/paths when `GEMINI_API_KEY` missing (`PH1-INT-01`) | Jest `503` |
| `GET /api/dashboard/my-collaborations` & `GET /api/me/quiz-dashboard` | Registered team/idea aggregation endpoint (`200`) and computed real `summary.averageScore` | Live `200` probe |

---

## 4. Remaining Unimplemented / Unmounted Scope (Requires Product Confirmation)
- `/api/jobs*` (`JobsPortal.tsx` currently shows an intentional offline notice), `/api/campaigns` & `/api/peer-benchmarking` (`SH-011` disabled), `/api/testimonials*`, `/api/push/subscribe` (awaiting VAPID keys), `/api/study-sessions` -> `/api/learning-sessions` & `/api/simulator/simulate` -> `/api/career-simulator` (frontend URL mismatches queued for Phase 5).
