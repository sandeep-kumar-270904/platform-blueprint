# StudentHub — Privacy & Data Protection Audit

## 1. Data Exposure & PII Controls
- **User Credential Stripping (`PH4-SEC-06`):** `backend/routes/adminCrud.js` now explicitly excludes `password`, `passwordHash`, `resetPasswordToken`, `emailVerificationToken`, and `twoFactorSecret` from `User` collection queries and blocks mass-assignment overwrites to `password`/`passwordHash`.
- **Email & Log Redaction (`SH-005`, `SH-003`, `SH-004`):** Verification OTP codes and raw token-bearing emails are neither returned in API responses nor printed to application logs outside explicit `MOCK_EMAIL=true` test harnesses. `seedLocalFallback.js` no longer prints admin JWT tokens to stdout.
- **Socket Privacy (`socketSecurity.js`):** Real-time Socket.IO events enforce JWT authentication and room ObjectId membership authorization.
- **Private Uploads (`/api/uploads/private/:id`):** Identity/evidence verification documents are accessible solely to the owning user or verified `admin`/`moderator` roles with `Cache-Control: private, no-store`.

## 2. Account Deletion, Export & Retention
- Scheduled 30-day notification retention cleanup runs via hourly cron in `backend/server.js`.
- `AccountSettings` export (`PH2-AC-01`) remains split between `GET /api/users/me/export` and `POST /api/settings/request-data-export`; consolidating both into one audited GDPR export endpoint is queued cleanly for backend/frontend alignment.
- `authMiddleware` enforces immediate access denial (`403`) when `user.deletedAt` or `user.banned` is set in MongoDB, overriding any un-expired JWT token.
