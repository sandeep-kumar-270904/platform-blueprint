# StudentHub — Core API Contract Specification (Phase 3)

Authoritative contract for security-sensitive, auth, billing, verification, and repaired core APIs.

---

## 1. Authentication & Session (`/api/auth`)
- `POST /api/auth/register` — Public | Rate-limited (`authLimiter`, `verifyCaptcha`) | Body: `{ email, password (min 8), full_name?, username?, consent: true }` | Returns `201 { message, token, user }` + HTTP-only `accessToken`/`refreshToken` cookies | Errors: `400`, `403` (banned/deleted), `409` duplicate.
- `POST /api/auth/login` — Public | Rate-limited (`authLimiter`) | Body: `{ email, password }` | Sets device fingerprint alert, resets `failedLoginAttempts` (locks 15m after 5 fails -> `429`) | Returns `200 { token, user, linkedProvider, newDeviceDetails }` | Errors: `400`, `401` (incl. OAuth-without-password message), `403`, `429`.
- `GET /api/auth/session` — `optionalAuth` + refresh cookie fallback | Never returns `401` | Returns `200 { authenticated: boolean, user: User | null, token?: string }` (clears stale cookies automatically).
- `GET /api/auth/me` — `authMiddleware` | Returns `200 { user }` | Errors: `401`.
- `POST /api/auth/refresh` / `POST /api/auth/logout` — Rotates or revokes `User.refreshToken` & clears cookies.

## 2. Subscriptions & Webhooks (`/api/subscriptions`, `/api/webhooks`)
- `POST /api/subscriptions/create-checkout-session` — `authMiddleware` | Body: `{ tier: 'plus' | 'pro' }` | Returns `200 { sessionId, url }` when Stripe configured; `503` when billing unconfigured; NEVER writes `subscriptionTier` directly.
- `GET /api/subscriptions/status` — `authMiddleware` | Returns `200 { subscriptionTier }`.
- `POST /api/webhooks/stripe` — Stripe `stripe-signature` verified against `STRIPE_WEBHOOK_SECRET` on raw body (`503` if unconfigured, `400` invalid sig) | Confirms `MentorBooking` + creates `PayoutTracking`, or activates `User.subscriptionTier` on `metadata.purpose === 'subscription'`.
- `POST /api/webhooks/daily` — Raw HMAC `x-webhook-signature` (`DAILY_WEBHOOK_SECRET`, `503` if unconfigured, `401` invalid sig) | Stores recording URL and invokes `aiService.processRecording`.
- `POST /api/webhooks/assemblyai` — JSON body + `x-assemblyai-secret` (`ASSEMBLYAI_WEBHOOK_SECRET`, `503`/`401`) | Fetches completed transcript cleanly when `ASSEMBLYAI_API_KEY` set.

## 3. Admin & Moderation Consoles (`/api/admin/*`)
- `GET/PUT/POST/DELETE /api/admin/*`, `/api/admin/site-content/*`, `/api/admin/roommates/*`, `/api/repair/admin/*`, `POST /api/events/sync` — Mandatory `[authMiddleware, adminMiddleware]` (`401` unauthenticated, `403` non-admin).

## 4. Repaired Core Domain Contracts
- `GET /api/mentors` & `GET /api/mentors/recommendations` — Filters approved, active mentors passing `isMentorBookingReady(m)` | Returns `200 { mentors, total, page, totalPages }` / `200 MentorProfile[]`.
- `POST /api/placement-referrals/opt-in` & `POST /api/placement-referrals/verify-otp` — `authMiddleware` | Stores SHA-256 CSPRNG 6-digit OTP (`verificationCode`), dispatches email via `emailService`, omits OTP fields from all responses (`sanitizeReferrerProfile`), verifies `{ company, otp }` (`200 Verified` or `400 Failed`).
- `POST /api/roommates/verification/request-email-code` & `confirm-email-code` — `authMiddleware`, `checkSuspended` | `.edu`/`.ac.uk` check, stores hashed 6-digit OTP + expiry + 5-attempt limit on `RoommateProfile`, returns `429` above limit, `200 { verificationStatus: 'email_verified' }`.
- `POST /api/note-comments/comments/:id/helpful` — `authMiddleware` + parent `Note.user_id === req.user.id || admin` check (`403` otherwise) | Persists `is_helpful: boolean`.
- `POST /api/recruiter/verify` & `GET /api/recruiter/status` — `authMiddleware` | Validates `companyName` (`1..120`), `http(s)` `companyWebsite`, sets `User.recruiterProfile.verificationStatus = 'pending'` (`201`).
- `GET /api/repair` & `GET /api/repair/providers` — `optionalAuth` | Returns filtered/sorted active repair providers (`200`).
- `GET /api/dashboard/my-collaborations` — `authMiddleware` | Returns `{ team_id, role, team_name, idea_title, idea_category }[]`.
- `GET /api/me/quiz-dashboard` — `authMiddleware` | Returns `{ summary: { totalAttempts, completedAttempts, abandonedAttempts, averageScore, currentStreak, longestStreak, totalPoints, globalRank }, recentActivity, ... }`.
- `POST /api/ai/*` & `POST /api/ai-paths/generate` — `authMiddleware` (`aiLimiter`) | Invokes Gemini when `GEMINI_API_KEY` set; returns `503 { unavailable: true }` when unconfigured.
