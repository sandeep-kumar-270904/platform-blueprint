# StudentHub — Alerting Strategy (Phase 8)

*(Actionable low-noise alert thresholds aligned to StudentHub telemetry; requires external monitoring provider setup during hosting provisioning.)*

| Alert Condition | Trigger Threshold | Severity | Primary Channel | Runbook Link |
|---|---|---|---|---|
| **API Readiness Down** | `GET /api/ready != 200` for `2` consecutive 60s checks | **SEV-1 (Critical)** | Pager / SMS / Slack `#ops-alerts` | `INCIDENT_RESPONSE_RUNBOOK.md` |
| **HTTP 5xx Spike** | `5xx` error rate `> 2%` over 5 minutes | **SEV-2 (High)** | Slack `#ops-alerts` + Email | `INCIDENT_RESPONSE_RUNBOOK.md` |
| **Stripe Webhook Failures** | Any `StripeEvent` `status: 'failed'` or repeated Stripe webhook `500`s | **SEV-1 (Billing)** | Email + Slack `#ops-alerts` | `DISASTER_RECOVERY_PLAN.md` |
| **MongoDB Atlas Connections / Latency** | Connection count `> 80%` tier limit or `p95 > 500ms` sustained 5m | **SEV-2 (High)** | Atlas Alert + Slack | `DATABASE_MAINTENANCE_PLAN.md` |
| **Container Memory Pressure** | `memoryRssMb > 80%` of Render plan RAM for 5 minutes | **SEV-2 (High)** | Render Alert | `SCALABILITY_AND_CAPACITY_PLAN.md` |
| **Pending Email Queue Backlog** | Unsent `Notification` (`deliveryChannels: 'email'`, `emailStatus: 'pending'`) older than 15 minutes | **SEV-3 (Medium)** | Daily Ops Digest | `EMAIL_INTEGRATION_REPORT.md` |
