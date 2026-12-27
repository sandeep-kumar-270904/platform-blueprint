# StudentHub — Continuous Security Maintenance Plan (Phase 9)

| Control Area | Cadence | Verification / Action | Owner |
|---|---|---|---|
| **Dependency Advisories** | Weekly / Per PR | Run `npm audit --json` & `npm --prefix backend audit --json`; evaluate Dependabot alerts in isolated PRs with full Jest/Vitest/Build suite (`DEPENDENCY_UPDATE_REGISTER.md`). | Engineering / SecOps |
| **Secret & Token Hygiene** | Quarterly + Incident-Driven | Rotate `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `STRIPE_WEBHOOK_SECRET`; verify `.env` ignored cleanly in Git (`git ls-files`); complete historical git history scrub (`IR-03`) prior to public launch. | SRE / SecOps |
| **Admin RBAC & Auth Review** | Monthly | Audit users with `role: 'admin'` / `'moderator'` (`adminCrud.js`), inspect `AuthEvent` brute-force spikes, verify `ProtectedRoute` & backend middleware parity. | Security Engineer |
| **Webhook & SSRF Regression Tests** | Every CI Run | Keep `phase1Security.test.js`, `phase3BackendRepairs.test.js`, `phase4SecurityAudit.test.js`, `phase6Integrations.test.js`, and `qaReliabilityLoad.test.js` mandatory in `.github/workflows/ci.yml`. | CI Gate |
