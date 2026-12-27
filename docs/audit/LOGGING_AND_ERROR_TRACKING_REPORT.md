# StudentHub — Logging & Error Tracking Report (Phase 8)

## Logging Pipeline (`backend/utils/logger.js` + `server.js`)
- **Winston Logger (`logger.js`):** Structured JSON format (`timestamp`, `errors({ stack: true })`, `service: 'student-hub-backend'`).
- **Phase 8 Fix Applied:** Previously `NODE_ENV === 'production'` suppressed console logging completely, leaving PaaS log drains blind (`logs/*.log` disappears on container recycle). Updated `logger.js` to always emit structured JSON logs to `Console` stdout in `production` / `staging` alongside file transports.
- **HTTP Access Logs:** `morgan('combined')` pipes standardized request metrics (without request bodies or Auth headers) into `logger.info`.
- **Error Response Hygiene (`server.js` global error middleware):** When `NODE_ENV === 'production'`, `5xx` responses return `{ message: 'Internal Server Error' }` only (no stack traces leaked to clients), while full stacks log to structured stderr/file logs.
- **PII / Secret Redaction Verified:** `emailService.js` logs domain-masked dispatches only (`*@domain`, `SH-005`), auth/OTP controllers (`SH-003`, `SH-004`) do not log raw verification codes or tokens.
- **External Error Aggregation:** Optional Sentry SDK (`@sentry/node` / `@sentry/react`) is not currently installed; structured Winston stdout logs serve as primary aggregation source until Sentry DSN is provisioned post-launch.
