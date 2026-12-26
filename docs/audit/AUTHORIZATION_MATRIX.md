# StudentHub — Backend Authorization & Access Control Matrix (Phase 3)

| Resource / Endpoint Group | Unauthenticated | Student / `user` | Verified Host / Creator / Owner | Recruiter | Admin / Super / Mod | Enforcing Middleware / Handler Verification |
|---|---|---|---|---|---|---|
| `/api/auth/{register,login,session}` | Allowed (`session` returns `200 false`) | Allowed | Allowed | Allowed | Allowed | `routes/auth.js` (`authLimiter`, lockout after 5 fails, `optionalAuth`) |
| `/api/admin/*` (`/users`, `/moderation`, etc.) | `401` | `403` | `403` | `403` | Allowed | `authMiddleware` + `adminMiddleware` (`role === 'admin' \|\| adminRole`) |
| `/api/admin/site-content/*` *(REPAIRED `PH1-SEC-01`)* | **`401`** | **`403`** | `403` | `403` | Allowed (`200`) | `router.use(authMiddleware, adminMiddleware)` in `adminSiteContent.js` |
| `/api/admin/roommates/*` *(REPAIRED `PH1-SEC-04`)* | **`401`** | **`403`** | `403` | `403` | Allowed (`200`) | `router.use(auth, adminMiddleware)` in `roommateAdmin.js` |
| `/api/repair/admin/*` *(REPAIRED)* | **`401`** | **`403`** | `403` | `403` | Allowed | `protect, adminMiddleware` on `/admin/{providers,reports}/*` (`repairRoutes.js`) |
| `POST /api/events/sync` *(REPAIRED `PH1-SEC-02`)* | **`401`** | **`403`** | `403` | `403` | Allowed | `[authMiddleware, adminMiddleware]` in `events.js` |
| `POST /api/classrooms` | `401` | `403` | Allowed (`is_verified_host`) | `403` | Allowed | `authMiddleware` + explicit `is_verified_host \|\| admin` check (`classrooms.js:397`) |
| `POST /api/note-comments/comments/:id/helpful` *(REPAIRED `SH-007`)* | `401` | `403` (unless note owner) | Allowed (`Note.user_id === req.user.id`) | `403` | Allowed | Parent `Note.user_id` ownership check (`noteComments.js`) |
| `POST /api/webhooks/{stripe,daily,assemblyai}` *(REPAIRED)* | Verified Secret / HMAC (`503` unconfigured / `400`/`401` bad sig) | Verified Secret / HMAC | Verified Secret / HMAC | Verified Secret / HMAC | Verified Secret / HMAC | `stripe.webhooks.constructEvent`, HMAC-SHA256 `/daily`, timing-safe secret `/assemblyai` |
| `POST /api/subscriptions/create-checkout-session` *(REPAIRED `SH-002`)* | `401` | Creates Checkout session (`503` if unconfigured; never mutates tier) | Same | Same | Same | Tier mutated ONLY inside verified Stripe webhook |
| `POST /api/placement-referrals/verify-otp` & `roommates/verification/*` | `401` | Owner OTP verified (`SHA-256` hash + attempt limit) | Owner | Owner | Owner | `placementReferrals.js`, `roommateVerificationController.js` |
| `POST /api/recruiter/verify` *(NEW)* | `401` | Submits pending company proof (`201`) | Submits pending | Rejected if already verified | Submits pending | `authMiddleware` + URL validation (`recruiter.js`) |
