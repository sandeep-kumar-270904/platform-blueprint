# StudentHub — Rollback & Release Recovery Guide (Phase 8)

## 1. Frontend Rollback (Vercel)
1. Open Vercel Dashboard -> **Deployments**.
2. Locate the previous verified healthy production deployment (matching previous `main` commit SHA).
3. Click **Promote to Production / Instant Rollback**.
4. Because `vercel.json` serves `index.html`, `sw.js`, and `manifest.webmanifest` with `max-age=0, must-revalidate`, clients pick up the rolled-back build cleanly without stale cached HTML.

## 2. Backend Rollback (Render Web Service)
1. Open Render Dashboard -> **studenthub-api** -> **Events / Deploys**.
2. Select the last healthy deploy commit -> click **Rollback to this deploy** (note Render's 10s SIGTERM wait aligns with `server.js` `shutdown()` draining `io.close()`, HTTP connections, and `mongoose.connection.close()`).
3. Confirm `GET /api/ready` returns `200 {"status":"ready","database":"connected"}`.

## 3. Database Migration Rollback Rule
- **NEVER run destructive backward migrations (`dropCollection`, column wipes) on production.**
- Additive migrations (`PRODUCTION_MIGRATION_PLAN.md`) are forward/backward compatible with N-1 code releases. If an irreversible data mutation occurred cleanly restore the pre-deploy Atlas snapshot into a recovery cluster first and perform targeted reconciliation.
