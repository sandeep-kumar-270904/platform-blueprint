# StudentHub — Incident Response Procedures (Phase 9)

1. **Detection & Declaration:** Alert triggers via `/api/ready`, Render logs, Stripe webhook failure alerts, or operator escalation -> Assign Incident Commander -> Open entry in `INCIDENT_REGISTER.md`.
2. **Immediate Containment (`INCIDENT_RESPONSE_PROCEDURES`):**
   - *Faulty Deploy:* Roll back Render service & Vercel deployment immediately (`ROLLBACK_AND_RECOVERY_GUIDE.md`).
   - *Database/Data Incident:* Freeze mutating workers/traffic (enable Maintenance Mode via `SiteSettings.maintenanceMode`), capture diagnostic snapshot, run read-only `node backend/scripts/dataIntegrityAudit.js`.
   - *Credential Exposure / Auth Abuse:* Rotate affected secrets (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, SaaS API keys), invalidate refresh tokens, inspect `AuthEvent` records.
   - *External SaaS Outage (Gemini/Stripe/SMTP):* Confirm graceful degradation (`503` fail-closed vs queueing); inspect `StripeEvent` & `Notification.emailStatus`.
3. **Permanent Fix & Verification:** Author patch on `fix/*`, add regression test preventing recurrence, pass CI (`lint` -> `syntax` -> `vitest` -> `jest --runInBand` -> `build`), verify in staging, and update `POST_INCIDENT_REVIEW.md`.
