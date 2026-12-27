# StudentHub — Incident Response Runbook (Phase 8)

## Severity Classification & Escalation
- **SEV-1 (Outage / Payment / Security):** API `/api/ready` down, DB unreachable, Stripe webhook failing, active credential leak. Respond within 15 minutes.
- **SEV-2 (Degraded Core Workflow):** Slow latency (`p95 > 500ms`), OAuth/Email failure, memory leak approaching limit. Respond within 1 hour.
- **SEV-3 (Non-Blocking Defect):** Secondary feed/news sync failure (`NEWS_API_KEY` or external RSS 403/429). Track next business day.

## Triage Steps
1. **Confirm Scope:** Check `GET /api/health` and `GET /api/ready` + Render/Vercel dashboards + MongoDB Atlas metrics.
2. **Stabilize First:** If a recent release triggered the regression, execute `ROLLBACK_AND_RECOVERY_GUIDE.md` immediately before deep debugging.
3. **Contain Security Incidents:** If admin/user tokens or keys may be compromised, rotate `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, and compromised API keys in Render immediately and verify `AuthEvent` logs.
4. **Verify Recovery:** Re-run read/login/readiness smoke checks, notify stakeholders, and record a blameless post-mortem referencing `MASTER_ISSUE_TRACKER.md`.
