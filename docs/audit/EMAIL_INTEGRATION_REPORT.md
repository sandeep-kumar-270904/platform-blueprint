# StudentHub — Email Integration Report (Phase 6)

**Scope:** `backend/services/emailService.js`, `backend/services/cronService.js` (`processPendingEmails`, `sendNewsDigest`), auth & verification workflows.

## 1. Architecture & Delivery Workflows
- **Transporter (`emailService.js`):** Supports Gmail OAuth2 (`EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN`, `EMAIL_USER`) and standard SMTP auth (`EMAIL_USER`, `EMAIL_PASS`) via `nodemailer`, now hardened with `connectionTimeout: 10000`, `greetingTimeout: 10000`, and `socketTimeout: 15000`.
- **Templates Covered:** Verification emails, password reset & password changed confirmations, new device login alerts, email change confirmation, job application status/deadlines, live quiz invites/results/moderation, alumni connection requests/responses/invitations, mentor booking confirmations/reminders/cancellations, referral & roommate OTP codes.
- **Background Queue (`cronService.processPendingEmails`):** Polls `Notification` documents with `deliveryChannels: 'email'`, applies atomic 5-minute lock (`emailLockedUntil`), caps retries at `3` (`emailAttempts`), classifies permanent errors (`400`/`401`/`404`/`Invalid`) vs transient retries, and persists `emailStatus` (`sent` / `failed`).

## 2. Security & Privacy Controls
- **Zero Secret/Token Leakage:** Unconfigured dispatch (`!EMAIL_USER`) and test mode (`MOCK_EMAIL=true`) log redacted recipient domain/subject only without exposing reset tokens, verification URLs, or OTP codes (`SH-005`).
- **XSS Escaping in HTML Bodies:** Connection requests, session details, and alumni invitations escape dynamic strings via `escapeHTML()`.

## 3. Verification Status
- `MOCK_EMAIL=true` dispatch verified in `phase3BackendRepairs.test.js` and `phase6Integrations.test.js`.
- Live SMTP / Gmail OAuth2 inbox delivery **BLOCKED** pending staging email credentials.
