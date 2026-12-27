# StudentHub — Database Health Report (Phase 9)

- **Environment Checked:** Local Persistent Dev MongoDB (`127.0.0.1` WiredTiger) via `/api/health` + `/api/ready`, plus ephemeral `MongoMemoryServer` verification across all `13` Jest suites.
- **Connection Pool Config:** `maxPoolSize: 100`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000` (`backend/db.js`).
- **Critical Indexes Verified Active in Schema / Tests:**
  - `EventRegistration`: unique `(eventId, userId)` + atomic capacity reservation.
  - `StripeEvent`: unique `eventId` locking index (`webhooks.js`).
  - `PayoutTracking`: unique `bookingId` + `(mentorId, payoutStatus)`.
  - `GeminiUsage`: unique `(userId, date, feature)` rate-limit counter.
  - `Notification`: `(userId, isRead)`, `(userId, createdAt)`, `(deliveryChannels, emailStatus, emailLockedUntil)`.
- **Known Non-Critical Warnings Observed:** Mongoose deprecation warnings (`{ new: true }` option vs `{ returnDocument: 'after' }`) and reserved schema key `errors` notice, plus `20` quiet duplicate index declarations (`PH1-DB-02`) — queued for safe non-breaking cleanup.
