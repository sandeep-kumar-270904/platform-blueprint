# StudentHub — Data Retention Policy (Phase 9)

*(No user records or operational data are purged without explicit retention authorization.)*

| Data Category | Model / Storage | Retention Rule | Deletion / Archival Mechanism |
|---|---|---|---|
| **User Accounts & Profiles** | `User`, `StudentProfile`, `MentorProfile`, `AlumniProfile` | Retained while active; soft-deleted (`deletedAt`) on account deletion request | Requires user/admin action (`account deletion` anonymization & `refreshToken: null`). |
| **Financial & Billing Records** | `PayoutTracking`, `MentorBooking`, `StripeEvent` | Retained permanently (audit/tax/refund compliance; never TTL-deleted) | Never auto-purged. |
| **In-App Notifications** | `Notification` | Read/delivered notifications older than `90` days subject to scheduled cleanup (`server.js` cleanup cron) | Automated non-billing cleanup; preserve pending/unread items appropriately. |
| **Quiz Attempts (>12 Months)** | `QuizAttempt` -> `UserQuizArchive` | Raw detailed answers archived into aggregate summary after `12` months (`backend/jobs/archiveQuizAttempts.js`) | Manual/scheduled run ONLY after verifying database backup snapshot. |
| **Ephemeral Verification Tokens & Holds** | `Reset/Email Tokens`, `RepairSlotHold` | Password reset tokens expire `1h`; roommate/referral OTPs expire shortly after issue; slot holds expire via `slotExpirationWorker.js` | Automated worker expiration. |
| **Uploaded User Media** | `backend/uploads/`, `backend/private_uploads/` | Retained while parent entity exists; orphaned objects reconciled quarterly after snapshot backup | Never delete live files without orphan-reference verification. |
