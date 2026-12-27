# StudentHub — Production Operations Guide (Phase 8)

## Daily / Routine Operational Checks
- Verify external uptime alerts for `GET /api/ready` (`200 ready`) and frontend `/` (`200`).
- Review Render structured stdout logs (`level: "error"`) and MongoDB Atlas slow-query / connection pool graphs.
- Monitor pending email retry failures (`Notification` where `emailStatus: "failed"`) and `StripeEvent` (`status: "failed"`).

## Safe Maintenance Procedures
- **Deploying Releases:** Follow CI (`lint` -> `syntax check` -> `vitest` -> `jest --runInBand` -> `build`) -> Stage in `STAGING_ENVIRONMENT_GUIDE.md` -> Tag release -> Deploy `main` -> Execute `PRODUCTION_SMOKE_TEST_REPORT.md` checklist.
- **Secret Rotation:** Always rotate `JWT_SECRET` / `JWT_REFRESH_SECRET` cleanly during scheduled low-traffic windows (existing user sessions will re-authenticate cleanly). Rotating `ENCRYPTION_KEY` invalidates stored `CalendarConnection` OAuth tokens and requires prompting users to reconnect Google Calendar.
- **Admin Provisioning:** Use `node backend/scripts/provisionAdmin.js` with temporary `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars (`SH-001` compliant; never embed default admin creds in `server.js`).
