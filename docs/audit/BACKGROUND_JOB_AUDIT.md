# StudentHub — Background Jobs & Workers Audit (Phase 6)

**Scope:** `backend/server.js`, `backend/services/cronService.js`, `backend/jobs/*`, `backend/workers/*`.

| Job / Worker | Schedule / Interval | Responsibilities & Integration Points | Findings & Phase 6 Repairs |
|---|---|---|---|
| `cronService.init(io)` (`services/cronService.js`) | Startup + `*/1m`, `*/5m`, hourly, daily, weekly (`node-cron`) | Pending email queue (`processPendingEmails`), news fetch (`15m`), event lifecycle, AMA transitions, no-shows, session reminders, scholarship/job digests, external DEV.to sync | Email queue uses atomic 5-min Mongo `emailLockedUntil` lock + max 3 retry attempts + permanent error classification. |
| `classroomCron.js` | `setInterval` `60s` (`startCron`) | Sends 15-min class reminders via `Notification.insertMany` and clears `reminders_opt_in` flag to avoid duplicates | Note `server.js` calls `startCron()` at startup (`L41`) and again inside DB callback (`L1256`) in non-test environments — safe idempotent DB check, though deduplicating startup call cleanly avoids double timers in single-process runs. |
| `studyGroupCron.js` | `*/5 * * * *` | Sends 15-min group session notifications | Uses valid `'group_session_starting'` notification type. |
| `roommateDigestCron.js` | Daily `0 8 * * *` | Emits accumulated `roommate_digest` notifications over `io.to('user:id')` | Safe try/catch wrapper; requires Socket.IO instance `io`. |
| `learningResourceCron.js` | Daily `0 2 * * *` | Syncs YouTube stats via `youtubeService` | Safely returns early when `YOUTUBE_API_KEY` is missing. |
| `fraudDetectionJob.js` | Cron job | Flags duplicate IP reviews, high text similarity (`>80%`), and rating spikes in `ReviewFlag` | Safe batched aggregation; idempotent flag checks. |
| `slotExpirationWorker.js` | `setInterval` `60s` | Releases expired `RepairSlotHold` holds and notifies requester via `createNotification` | **Repaired:** Added `'repair_slot_expired'` to `Notification.type` enum so insert succeeds cleanly. |
| `quoteExpirationWorker.js` | `setInterval` `5m` | Marks 24h-old quote requests `Expired`, expires quotes, notifies user & providers | **Repaired:** Implemented `notificationService.notifyUser()` alias and added `'repair_update'` to `Notification.type` enum (previously crashed with `TypeError` + `ValidationError`). |
| `healthMonitorJob.js` | On-demand / scheduler | Re-scores monitored resumes older than 30 days | **Repaired:** Fixed `scoreResume(resumeContext, null, "General Application")` (`CastError` fix) and fixed `Notification.user` -> `userId`. |
| `annualReflectionJob.js` | On-demand / scheduler | Annual career summary notification | **Repaired:** Fixed `Notification.user` -> `userId`, gated on `GEMINI_API_KEY` cleanly without placeholder client errors. |
| `apiSyncJob.js` & `apiSyncService.js` | Daily midnight cron + admin | Fetches active external `ScholarshipDataSource` APIs | **Repaired:** Removed `'Bearer mock-key'`, enforced `validatePublicHttpUrl()` SSRF check, added `10s` Axios timeouts. |
| `quizCalibrationJob.js` | Hourly cron (`server.js`) | Aggregates completed `QuizAttempt` rates (`>=20` responses) to update difficulty | Safe aggregation; pure DB operation. |
| `backupJob.js` | Scheduler helper | Updates `resumeBackupSettings.lastBackupAt` | Note email dispatch of zip buffers remains commented (`emailService.sendBackupEmail` unimplemented); UI provides direct synchronous download backup (`resumeController`). |
| `archiveQuizAttempts.js` | Standalone CLI script | Archives >12 month quiz attempts into `UserQuizArchive` | Standalone CLI (`MONGODB_URI || MONGO_URI`). |
