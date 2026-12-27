# StudentHub — Continuous Monitoring Plan (Phase 9)

**Deployment Status Check:** StudentHub is currently running in local development/verification mode (`http://localhost:8080` + `:5000`); remote Vercel/Render production hosting has not yet been provisioned.

## Monitoring Cadence & Tooling
1. **Automated Liveness & Readiness Probes (`backend/scripts/opsHealthCheck.js`):**
   - Polls `GET /api/health` and `GET /api/ready` cleanly (`timeout: 5s`), verifying HTTP `200`, `database: 'connected'`, `uptimeSeconds`, and `memoryRssMb` without exposing secrets.
   - Configured in production via external synthetic monitors (60s interval) + Render health check target `/api/ready`.
2. **Infrastructure & Database Metrics (Post-Provisioning):**
   - Render service metrics: CPU utilization, container RSS RAM (`>80%` threshold), HTTP `5xx` rate (`>2%`), restart count.
   - MongoDB Atlas metrics: connection count (`maxPoolSize: 100`), slow queries (`>100ms`), disk capacity.
3. **Application & Integration Queue Monitoring (`backend/scripts/dataIntegrityAudit.js`):**
   - Periodic read-only sweep reporting `failedStripeEvents`, `failedEmailNotifications`, `stuckEmailLocks`, `negativeCapacityEvents`, and `expiredPendingBookings`.
4. **Structured Log Drainage (`backend/utils/logger.js`):**
   - Streams structured JSON logs (`error`, `warn`, `info`) to stdout in `production`/`staging` alongside `morgan` HTTP summaries.
