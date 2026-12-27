# StudentHub — Database & Data Integrity Test Report (Phase 7)

## Isolated Test Database Checks (`mongodb-memory-server`)
1. **Atomic Seat Allocation & Double-Cancellation Guard (`events.test.js`, `reservations.test.js`, `qaReliabilityLoad.test.js`):**
   - Concurrent 5-way registration on capacity `2` guarantees `registrationCount === 2` (`2` registered, `3` waitlisted).
   - Repeat `DELETE /api/events/:id/register` returns `404` cleanly and keeps `registrationCount === 0` (`>= 0`).
2. **Atomic Webhook Idempotency Lock (`StripeEvent` in `phase6Integrations.test.js` & `qaReliabilityLoad.test.js`):**
   - Unique index on `StripeEvent.eventId` ensures concurrent identical-event deliveries yield exactly one `'processed'` state, one `PayoutTracking` record (`amountEarned = 90`, `platformFee = 10`, upserted by `bookingId`), and one user notification.
3. **Reference Integrity, Projections & Schema Alignment:**
   - `ScholarshipTemplate.populate('originalEssayId')` resolves `'EssayResponse'` (`PH1-DB-01`).
   - `Notification.type` enum validated with `'repair_update'`, `'repair_slot_expired'`, `'annual_reflection'`, `'alert'`.
   - `AdminCrud` User projections strip sensitive credential/reset/2FA fields.
4. **Remaining Mongoose Warnings:** Pre-existing `{ new: true }` option deprecation warnings and one reserved schema path warning remain queued for non-breaking cleanup.
