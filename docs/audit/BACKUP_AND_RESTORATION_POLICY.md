# StudentHub — Backup & Data Protection Policy (Phase 8)

## Scope of Critical Data
1. **MongoDB Atlas Primary Database:** Users, resumes, scholarships, events/registrations, mentor profiles/bookings, payout ledgers (`PayoutTracking`), idempotency logs (`StripeEvent`), notifications, classroom transcripts.
2. **Uploaded User Assets (`backend/uploads/`, `backend/private_uploads/`):** Hostels photos, user avatars, verification documents.
3. **Configuration & Secrets (Backed Up Separately):** Production environment values stored encrypted inside Render/Vercel dashboards and team password vault — NEVER in Git or database dumps.

## Backup Schedule & Retention (Production Standard)
- **Database (MongoDB Atlas Continuous / Automated Cloud Backups):**
  - *Frequency:* Daily automated snapshots + continuous Oplog Point-in-Time Recovery (PITR) where tier allows (M10+ required for Atlas Cloud Backup; Atlas M0/M2 free/shared tiers do NOT include automated PITR — if starting on lower tier, schedule authenticated `mongodump --archive --gzip` encrypted exports).
  - *Retention:* `7` daily snapshots, `4` weekly snapshots, `3` monthly snapshots, encrypted at rest with Atlas KMS.
- **Persistent Disk (`uploads/` & `private_uploads/`):** Render daily disk snapshots alongside quarterly offline archive verification.
- **Target RPO / RTO (with M10+ Atlas PITR & Render Persistent Disk):**
  - **RPO:** `<= 24 hours` (daily snapshot) or `<= 15 minutes` (if PITR continuous backup enabled).
  - **RTO:** `<= 60 minutes` (snapshot restore + service redeploy).
