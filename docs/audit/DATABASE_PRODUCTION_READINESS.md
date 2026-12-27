# StudentHub — Database Production Readiness Report (Phase 8)

**Database Engine:** MongoDB (Mongoose ODM v9, connection pooling `maxPoolSize: 100`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`).

## Verified Readiness Controls
- **No Unauthenticated Local Fallback in Prod:** `db.js` refuses `.local-mongodb` fallback when `NODE_ENV` is `'production'` or `'staging'`.
- **Network & Privilege Policy (`SH-012` Remediated in `DEPLOYMENT_GUIDE.md`):** Production Atlas cluster must allow only Render static egress IP CIDR ranges or AWS PrivateLink/VPC peering (never `0.0.0.0/0`), using a `readWrite`-scoped StudentHub DB user rather than cluster-admin credentials.
- **Unique & Critical Constraints Verified:** `User.email`, `EventRegistration` `(eventId, userId)` + atomic `registrationCount < capacity`, `StripeEvent.eventId` unique idempotency index, `PayoutTracking.bookingId` unique index, `GeminiUsage` `(userId, date, feature)` unique compound index, `Notification` `(userId, isRead)` + `(deliveryChannels, emailStatus, emailLockedUntil)`.
- **Open Schema Technical Debt (`PH1-DB-02`, `PH1-DB-05`):** Remaining quiet duplicate indexes (`20` models), missing `timestamps: true` (`45` legacy models), and Mongoose deprecation notices (`new` option & reserved `errors` path warning) require planned Phase 8/post-launch cleanup.
