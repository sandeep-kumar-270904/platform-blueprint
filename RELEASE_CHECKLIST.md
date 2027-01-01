# StudentHub — Release Checklist & Recovery Guide

This checklist tracks automated quality gates, preview vs. production promotion, schema migration safety, post-release verification, and rollback procedures for StudentHub (`Vercel` SPA + `Render` Node/Socket.IO API + `MongoDB Atlas`).

---

## 1. Environment Matrix

| Environment | Frontend (Vercel) | Backend (Render) | Database | Purpose |
|---|---|---|---|---|
| **Local Dev** | `npm run dev` (`:8080`, `VITE_*` from `.env`) | `backend/` (`:5000`, `NODE_ENV=development`) | Local MongoDB or `.local-mongodb` | Active feature development |
| **CI Gate** | GitHub Actions (`npm test`, `vite build`) | GitHub Actions (`npm run test:ci`) | Ephemeral `MongoMemoryServer` | PR & push automated validation |
| **Preview / Staging** | Vercel PR Preview deploys (`VITE_API_URL` -> staging API) | Staging Render service (`NODE_ENV=staging`) | Isolated staging MongoDB DB | Pre-production integration & QA |
| **Production** | Vercel `main` deploy (`VITE_API_URL` -> prod API) | Render `main` auto/manual deploy (`NODE_ENV=production`) | MongoDB Atlas (M10+ snapshots) | Live student traffic |

**Trigger Rules:**
- Pull requests into `main`/`master` trigger full CI (`.github/workflows/ci.yml`) and Vercel Preview builds; merge requires passing CI status checks (configured in GitHub branch protection).
- Production deploys trigger from verified `main` commits only.

---

## 2. Pre-Release Automated Gate (Must Pass Before Merging to `main`)
Run locally via `npm run verify` (mirrors `.github/workflows/ci.yml`):
1. Reproducible lockfile installs: `npm ci` (root) and `cd backend && npm ci`
2. Security audits: `npm audit --omit=dev --audit-level=high` (root + `backend`) and secret-pattern scan (`! git grep -nE 'AIza[0-9A-Za-z_-]{32,}'`)
3. Lint & types: `npm run lint` (`0` errors) and `npm run typecheck` (`tsc --noEmit`)
4. Backend syntax check: `npm run check:backend`
5. Frontend tests: `npm run test` (`26` Vitest files / `118` tests)
6. Backend CI tests: `cd backend && npm run test:ci` (`37` Jest suites / `172` tests with `--runInBand`)
7. Production bundle: `npm run build` producing `dist/index.html` and `dist/sw.js`

---

## 3. Database Migration & Release Sequencing Safety
- **Expand-before-contract only:** All schema changes must remain backward-compatible with the currently running `N-1` code so zero-downtime rolling deploys and rollbacks never break old instances.
- **No automatic destructive migrations:** Never auto-run `dropCollection`, destructive field removals, or breaking type changes inside `server.js` startup.
- **Deployment order:**
  1. Take a manual MongoDB Atlas snapshot (or verify latest automated snapshot) before running any backfill script.
  2. Deploy backend (`Render`) first when introducing additive API fields/endpoints; verify `/api/ready` (`200`).
  3. Deploy frontend (`Vercel`) second once new backend routes are live.

---

## 4. Post-Deployment Verification (External Hosts)
After deploy completes:
1. Run read-only health & readiness probe:
   ```bash
   node backend/scripts/opsHealthCheck.js https://api.yourdomain.com
   ```
   Confirm `/api/health` returns `200 {"status":"ok"}` and `/api/ready` returns `200 {"status":"ready","database":"connected"}`.
2. Smoke-test HTTPS sign-in, CORS headers from the Vercel origin, Socket.IO connection, `/settings`, and `/admin` (authenticated admin only).
3. Review Render logs for `startupEnvSummary` warnings (`ENV` validation) and confirm `0` 5xx errors in Admin -> Governance -> Platform Health.

---

## 5. Rollback Procedure (Zero Data Loss)
If post-deployment health checks or user workflows fail:
1. **Frontend (Vercel):** Open Vercel Dashboard -> **Deployments** -> select previous known-good `main` deploy -> **Instant Rollback** (zero-cache headers on `index.html` and `sw.js` ensure fast client recovery).
2. **Backend (Render):** Open Render Dashboard -> **Events / Deploys** -> **Rollback to this deploy** on the previous healthy commit SHA (`server.js` handles `SIGTERM` gracefully with Socket.IO + MongoDB drain).
3. **Database:** Because schema changes are additive, N-1 backend/frontend deploys continue reading safely. If a standalone backfill script caused bad state, pause writes via Maintenance Mode or restore the pre-release Atlas snapshot to a staging cluster to recover affected records cleanly without dropping production collections.

---

## 6. External Permissions & Accounts Required Outside Repository
- **GitHub:** Branch protection rule requiring the `CI/CD Pipeline` status check to pass before merging PRs into `main`.
- **Vercel:** Project access + separate Preview vs. Production `VITE_*` env vars configured cleanly.
- **Render:** Web Service access + Production secrets (`MONGO_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY`, integrations), Persistent Disk mount, and Deploy/Rollback permissions.
- **MongoDB Atlas:** Cluster M10+ backup snapshot access + restricted IP Access List (Render static outbound IPs / PrivateLink).
