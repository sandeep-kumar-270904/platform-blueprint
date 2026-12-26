# StudentHub — Database & Data Integrity Test Report (Phase 7)

## Isolated Test Database Checks (`mongodb-memory-server`)
1. **Atomic Seat Allocation & Waitlist Promotion (`events.test.js`, `reservations.test.js`):**
   - Verified `Event.findOneAndUpdate({ _id, registrationCount: { $lt: capacity } }, { $inc: { registrationCount: 1 } })` under 5-way concurrent load never exceeds `capacity: 2` (`2` `registered`, `3` `waitlisted`, `Event.registrationCount === 2`, matching `EventRegistration.countDocuments`).
   - Verified cancelling a `registered` seat atomically promotes the oldest `waitlisted` attendee cleanly.
2. **Ownership, Reference Integrity & Mass-Assignment Protection (`resume.test.js`, `teams.test.js`, `phase3BackendRepairs.test.js`, `phase4SecurityAudit.test.js`):**
   - Verified `Resume` updates delete protected `user_id` / `atsScore` fields so client requests cannot reassign document ownership or tamper scores.
   - Verified `ScholarshipTemplate.populate('originalEssayId')` resolves `'EssayResponse'` cleanly (`PH1-DB-01`).
   - Verified `AdminCrud` `User` queries exclude `password`, `passwordHash`, `resetPasswordToken`, `emailVerificationToken`, and `twoFactorSecret`.
3. **Observed Mongoose Deprecation / Schema Warnings:**
   - Tests logged existing Mongoose warnings (`new` option deprecation in favor of `returnDocument: 'after'`, and reserved key `errors` on an existing schema). Zero data corruption resulted; queued for Phase 8 cleanup.
