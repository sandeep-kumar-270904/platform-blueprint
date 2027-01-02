# StudentHub — Incident Response Runbook (Phase 10G)

## 1. Severity Levels, Alert Thresholds & Escalation
- **SEV-1 (Outage / Database / Security Breach):** Primary `/api/ready` failing (`503`), MongoDB disconnected, `>= 10` backend `5xx` errors in process, Stripe webhook failing, or suspected secret/account compromise. **Target ack:** <= 15 minutes.
- **SEV-2 (Degraded Core Workflow):** Email failure rate `> 20%` (`>= 5` failures in 24h), stuck/errored background workers, AI provider error rate `> 50%`, Socket.IO disconnects/errors, or `p95` latency `> 500ms`. **Target ack:** <= 1 hour.
- **SEV-3 (Non-Blocking Defect):** Secondary external RSS/news sync (`NEWS_API_KEY` rate-limit or third-party RSS 403). **Target ack:** Next business day.
- **Alert Deduplication / Cooldown:** `GET /api/admin/governance/health` emits structured alerts (`[OPERATIONAL ALERT]`) with a **15-minute cooldown** per alert ID (`db_unhealthy`, `api_5xx_spike`, `email_failure_rate`, `background_worker_degraded`, `ai_provider_degraded`) to prevent log/alert spam.
- **External Monitoring Status:** `SENTRY_DSN` / `PROMETHEUS_ENDPOINT` are **not configured in repository defaults** and must be set in Render/Vercel dashboards to enable automated push paging (PagerDuty/Slack/Email) outside the admin console.

---

## 2. Operational Scenario Runbooks

### 1. Database Outage
- **Detection Signals:** `GET /api/ready` or `/health/ready` returns `503 {"status":"not_ready"}`; `[OPERATIONAL ALERT][SEV-1] Primary MongoDB Connectivity Degraded`; `databaseTelemetry.connectionErrors` rising.
- **Investigation:** Check MongoDB Atlas cluster status, network IP Access List (Render static outbound IPs vs Atlas allowlist), and Render logs (`MongoDB connection error` — credentials redacted automatically).
- **Mitigation & Recovery:** Verify Render `MONGO_URI` and Atlas IP allowlist; if primary node failover is stuck, restart Render service cleanly or restore latest Atlas M10+ snapshot per `BACKUP_AND_RESTORATION_POLICY.md`.
- **Verification:** `node backend/scripts/opsHealthCheck.js https://api.yourdomain.com` returns `200 {"status":"ready","database":"connected"}`.
- **External Access Needed:** MongoDB Atlas Project Owner/Cluster Manager + Render Dashboard.

### 2. Backend Outage
- **Detection Signals:** `/health` / `/api/health` unreachable (`502`/`504`) or startup crash loop in Render (`[ENV]` / `[SECURITY]`).
- **Investigation:** Inspect Render deploy & runtime logs for missing `JWT_SECRET`/`MONGO_URI`, port binding, or OOM kill (`memoryRssMb` in `/api/ready`).
- **Mitigation & Recovery:** Fix missing env variable or trigger **Render Rollback to previous healthy deploy** (`ROLLBACK_AND_RECOVERY_GUIDE.md`). Enable `MaintenanceMode` via env/site config if partial outage persists.
- **Verification:** `opsHealthCheck.js` passes and login + `/api/dashboard/summary` return `200`.
- **External Access Needed:** Render Service Operator access.

### 3. Failed Deployment
- **Detection Signals:** GitHub Actions `CI/CD Pipeline` failure, Vercel build failure, or Render health check timeout during deploy.
- **Investigation:** Review failing CI step (`lint`, `typecheck`, `test`, `test:ci`, `npm audit`, or `vite build`) or Render startup boot error.
- **Mitigation & Recovery:** Do **not** force-bypass failing CI checks. Revert faulty commit on `main` or roll back Vercel (`Instant Rollback`) and Render (`Rollback to this deploy`) in parallel.
- **Verification:** Previous release SHA passes `/api/ready` (`200`) and Vercel serves updated `index.html`.
- **External Access Needed:** GitHub maintainer + Vercel/Render deployment permissions.

### 4. Email Provider Failure
- **Detection Signals:** `email_delivery_queue` worker error counter climbs; `24h Failed Email Reasons` in `/admin` shows Gmail API/OAuth or SMTP timeouts; `[OPERATIONAL ALERT][SEV-2] Notification Email Failure Rate Exceeded 20%`.
- **Investigation:** Inspect `failedEmailBreakdown` in Admin -> Governance -> Health (redacted) and `GET /api/admin/email-status` (`transportMode`, `gmail_api`, `EMAIL_USER`, `EMAIL_CLIENT_ID`, or `SMTP_*` status).
- **Mitigation & Recovery:** Refresh/re-authorize `EMAIL_REFRESH_TOKEN` in Google Cloud OAuth Console (ensure OAuth app publishing status is `In Production` so refresh tokens do not expire after 7 days), or check Gmail daily quota (~500/day consumer Gmail, ~2,000/day Google Workspace). Permanent `400` invalid recipient or `invalid_grant` errors remain `'failed'`; transient `5xx`/timeouts auto-retry up to 3 attempts with exponential backoff.
- **Verification:** Trigger test verification email or check `pendingEmailQueue` draining down in `/admin`.
- **External Access Needed:** Google Cloud Console (OAuth2 + Gmail API) / Workspace Admin + Render Environment settings.

### 5. AI Provider Outage
- **Detection Signals:** `aiErrorRatePct24h > 50%` or `PlatformAnnouncement`/AI Assistant returns `503`/deterministic fallback responses; `[OPERATIONAL ALERT][SEV-2] AI Provider Error Rate Elevated`.
- **Investigation:** Check AI Governance section in `/admin` (`provider`, `model`, `validationStatus`), rate-limit quotas, and redacted `AIUsageRecord` failure statuses.
- **Mitigation & Recovery:** Re-validate or rotate key in AI Governance Admin, toggle fallback model (`gemini-2.5-flash`), or temporarily lower per-user rate limit quotas; unrelated StudentHub modules remain unaffected.
- **Verification:** Run a test AI Assistant prompt and inspect `/api/admin/governance/health` AI check returning `healthy`.
- **External Access Needed:** Google AI Studio / OpenAI billing console + Super Admin role.

### 6. Real-Time Communication (Socket.IO) Failure
- **Detection Signals:** Clients fail WebSocket upgrade or `socketClients === 0` during active traffic; browser console reports `Socket authentication failed`.
- **Investigation:** Inspect Render proxy/WebSocket logs, CORS origins (`CORS_ALLOWED_ORIGINS` vs `FRONTEND_URL`), and ensure backend runs single stateful instance (unless Redis adapter + sticky sessions configured).
- **Mitigation & Recovery:** Align `FRONTEND_URL` & `CORS_ALLOWED_ORIGINS` (HTTPS, no trailing slash); verify clients re-sync state on `reconnect`.
- **Verification:** Authenticate in browser and confirm live presence, classroom chat, or DM delivery without `connect_error`.
- **External Access Needed:** Render Dashboard & Vercel Environment variables.

### 7. Unexpected Error Spikes
- **Detection Signals:** `[OPERATIONAL ALERT][SEV-1] Elevated Backend 5xx Exception Volume`, grouped `recentServerErrors` count rising, or `[UI]` `ErrorBoundary` browser crash telemetry accumulating.
- **Investigation:** Match `X-Request-Id` from user report or `/admin` grouped error list (`method`, `path`, `statusCode`, `message`) against Render Winston JSON logs.
- **Mitigation & Recovery:** Identify culprit endpoint/deployment, apply targeted fix or roll back deploy immediately, and monitor grouped error `count` stabilization.
- **Verification:** Confirm `serverErrors5xx` and `clientExceptionsTotal` stop incrementing cleanly across fresh traffic.
- **External Access Needed:** Render Log Stream (+ external Sentry dashboard if configured).

### 8. Suspected Security Incident
- **Detection Signals:** Unexpected admin role change in `GovernanceAuditLog`, anomalous `AuthEvent` brute-force/revocation bursts, leaked credential alert, or unauthorized data-access report.
- **Investigation:** Inspect immutable `GovernanceAuditLog` and `AuthEvent` records, filter recent user suspensions/role changes in `/admin`, and review Render access logs.
- **Mitigation & Recovery:** Rotate `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY`, DB credentials, and exposed third-party keys immediately (forces invalidation of active sessions), suspend compromised accounts via Admin Governance, and patch vulnerability.
- **Verification:** Confirm old tokens fail `401`, clean accounts re-authenticate normally, and security audit tests pass.
- **External Access Needed:** Render, Vercel, MongoDB Atlas, and GitHub Security Admin access.
