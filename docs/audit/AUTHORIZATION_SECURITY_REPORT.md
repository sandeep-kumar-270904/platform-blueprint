# StudentHub — Authorization & Access Control Report

## Audited Privilege Boundaries
1. **`/api/creators/admin/*` (`PH4-SEC-01` — CRITICAL, Fixed):**
   - `GET /api/creators/admin/content` and `POST /api/creators/admin/content/:id/action` in `backend/routes/creators.js` used `authMiddleware` only, allowing any student to view moderation lists and approve, suspend, or delete arbitrary creator posts.
   - **Fix:** Enforced `authMiddleware, adminMiddleware` on both endpoints.
2. **`/api/admin/collections` & `/api/admin/analytics` (`PH4-SEC-06` — HIGH, Fixed):**
   - `backend/routes/adminCrud.js` and `backend/routes/adminAnalytics.js` applied local `isAdmin` (`req.user.id`) via `router.use(isAdmin)` *without* mounting `authMiddleware` first, causing unauthenticated requests to crash (`500` TypeError) instead of rejecting cleanly at `401`.
   - **Fix:** Both routers now enforce `router.use(authMiddleware, adminMiddleware)`. In `adminCrud.js`, `User` collection queries also strip `password`, `passwordHash`, `resetPasswordToken`, `emailVerificationToken`, and `twoFactorSecret`, and block `password`/`passwordHash` overwrites.
3. **Other Admin & Object-Level Routes Checked:**
   - Verified `backend/routes/community.js` (`L1066`, `1122`, `1141`, `1160`) and `backend/routes/hostels.js` (`L127`, `711`) explicitly validate `req.user.role === 'admin'` (or `moderator`).
   - Verified `backend/routes/adminCareerOpportunities.js` and `backend/routes/adminResumes.js` enforce `req.user.role === 'admin'` inside handlers.
   - Verified `backend/routes/uploads.js` `GET /private/:id` validates `doc.visibility === 'private'` and `isOwner || isPrivileged`.
4. **Authorization Matrix Summary:**
   - **Anonymous:** Public read feeds & auth endpoints only (`401` on all private & admin APIs, including `/api/community/link-preview`).
   - **Student:** Own resources (`resumes`, `applications`, `bookings`, `notifications`, `ai-paths`) with `user_id`/`ownerId` ownership checks; `403` on `/api/admin/*`, `/api/creators/admin/*`, `/api/recruiter/*`.
   - **Admin / Moderator:** Verified live against MongoDB `User` record via `adminMiddleware` (`role === 'admin' || adminRole === 'super' || adminRole === 'moderator'`) rejecting banned/deleted accounts.
