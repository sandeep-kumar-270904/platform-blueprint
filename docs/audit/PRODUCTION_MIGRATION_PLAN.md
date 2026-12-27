# StudentHub — Production Migration Plan (Phase 8)

## Pre-Release Schema & Index Checklist (Expand/Contract Pattern)
No destructive column/collection drops are required for the current StudentHub release candidate; all Phase 3–8 model changes are **backward-compatible additive updates**:

1. **`StripeEvent` Collection & Unique Index (`backend/models/StripeEvent.js`):**
   - *Impact:* New collection; zero existing documents affected.
   - *Migration Action:* Ensure unique index `{ eventId: 1 }` is built on initial boot or pre-created cleanly (`db.stripeevents.createIndex({ eventId: 1 }, { unique: true })`).
2. **`Notification.type` Enum Expansion (`backend/models/Notification.js`):**
   - *Impact:* Additive enum values (`repair_update`, `repair_slot_expired`, `annual_reflection`, `alert`).
   - *Compatibility:* Fully backward-compatible with existing notifications (`data loss risk: none`).
3. **`ScholarshipTemplate.originalEssayId` Ref Update (`PH1-DB-01`):**
   - *Impact:* Schema ref corrected from non-existent `'EssayBank'` -> `'EssayResponse'`. Any orphan legacy IDs pointing outside `EssayResponse` populate cleanly as `null` without crashing queries.
4. **Admin & Legacy PII Strip / Encryption (`calendarService.js`, `User`):**
   - *Impact:* Enforce `ENCRYPTION_KEY` identically before/after restart when existing `CalendarConnection` documents exist so AES-256-CBC decryption remains valid. Rotating `ENCRYPTION_KEY` requires invalidating/re-linking stored `CalendarConnection` tokens cleanly.

## Safe Migration Protocol (Mandatory Before Any Future Destructive Change)
1. Take on-demand MongoDB Atlas snapshot and verify snapshot ID before running any script.
2. Dry-run script against isolated staging database (`restore-staging`).
3. Apply additive schema ("expand") first, deploy new application code, backfill asynchronously in batches (`<= 500` docs), then clean deprecated fields ("contract") in a subsequent release.
