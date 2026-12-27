# StudentHub — Database Maintenance Plan (Phase 8)

| Task | Frequency | Target Collections & Indexes | Execution Safety |
|---|---|---|---|
| **Automated Atlas Snapshot Verification** | Weekly | All StudentHub collections (`users`, `mentorbookings`, `stripeevents`, `resumes`, `events`, `notes`) | Verify snapshot completion status in Atlas & run quarterly isolated restore drill (`BACKUP_VERIFICATION_REPORT.md`). |
| **Notification & Processed Webhook Retention** | Monthly / Weekly Cron | Clean read notifications >90d (`server.js` cleanup cron); monitor `StripeEvent` & `NewsIngestionLog` / `EventSyncLog` growth | Never delete `PayoutTracking`, financial audit records, or active `User` records via TTL. |
| **Slow Query & Index Usage Review** | Bi-weekly | `events`, `qaquestions`, `communityposts`, `notifications`, `users` | Inspect Atlas Performance Advisor / `.explain("executionStats")` before adding compound indexes (`autoIndex` best disabled or pre-migrated during maintenance windows on large collections). |
| **Old Quiz Attempt Archival** | Quarterly | `QuizAttempt` > 12 months -> `UserQuizArchive` (`backend/jobs/archiveQuizAttempts.js`) | Run ONLY after taking a verified database snapshot; test first against staging DB. |
| **Schema Warning Hygiene** | Planned Maintenance PR | Migrate deprecated `findOneAndUpdate(..., { new: true })` -> `{ returnDocument: 'after' }` and resolve remaining `20` duplicate model indexes (`PH1-DB-02`) | Zero-downtime application code updates tested via `npm --prefix backend test -- --runInBand`. |
