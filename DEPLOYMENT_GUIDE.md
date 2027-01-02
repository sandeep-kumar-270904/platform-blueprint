# StudentHub — Production Deployment Guide

StudentHub consists of a React 18 + Vite PWA frontend (`src/`) and a stateful Express 5 + Socket.IO + MongoDB backend (`backend/`) with scheduled background jobs. Because Vercel Serverless Functions do not maintain long-lived WebSocket connections or cron timers, the frontend deploys to **Vercel** (static CDN + SPA rewrites) and the backend deploys to a persistent container host such as **Render Web Services**.

> Operational and SLA runbooks live under `docs/audit/` (see `PRODUCTION_OPERATIONS_GUIDE.md`, `DISASTER_RECOVERY_PLAN.md`, and `ROLLBACK_AND_RECOVERY_GUIDE.md`).

---

## 1. Prerequisites
- Node.js `22.x` / `24.x` LTS (CI baseline: `24.x`) with `npm`
- MongoDB Atlas (M10+ recommended for production automated snapshots, or managed MongoDB 7+ with least-privilege application user)
- Persistent volume mounted at `backend/uploads` & `backend/private_uploads` (or future object-storage migration) if hosting user uploads across restarts
- External service accounts/keys for any enabled features (Stripe, Gemini, SMTP/OAuth, Daily.co, VAPID Web Push)
- Optional external APM (`SENTRY_DSN` / `PROMETHEUS_ENDPOINT`) if centralized remote error tracking & uptime alerting are required

---

## 2. Frontend Deployment (Vercel)
1. Push verified release commit from `main` to GitHub.
2. Import the repository root in Vercel (`vercel.json` is already configured for SPA fallback rewrites and zero-cache headers on `index.html`, `sw.js`, and `manifest.webmanifest`).
3. Build settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Set Vercel Environment Variables (no trailing `/api` or `/`):
   - `VITE_API_URL=https://api.yourdomain.com`
   - `VITE_VAPID_PUBLIC_KEY=...` (if Web Push enabled)
   - `VITE_TURNSTILE_SITE_KEY=...` (if Cloudflare Turnstile enabled)
   - `VITE_JITSI_DOMAIN=meet.jit.si` (or private Jitsi host)

---

## 3. Backend Deployment (Render Web Service)
1. Create a Web Service targeting this repository with **Root Directory:** `backend`.
2. Build & Start Commands:
   - **Build Command:** `npm ci`
   - **Start Command:** `npm start`
   - **Health Check Paths:** `/api/health` or `/health/live` (liveness) and `/api/ready` or `/health/ready` (DB readiness & graceful shutdown `503` gating)
3. Configure ALL required environment variables using high-entropy secrets (validated on startup by `backend/config/env.js` & `backend/config/secrets.js`, see `backend/.env.example`):
   - `NODE_ENV=production`
   - `MONGO_URI=<least-privilege MongoDB connection string>`
   - `ALLOW_LOCAL_DEV_DB=false`
   - `DISABLE_CRONS=false` (set to `true` only on extra stateless workerless replicas if scaling horizontally)
   - `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY` (validated strictly at startup by `config/secrets.js`)
   - `FRONTEND_URL=https://app.yourdomain.com`
   - `CORS_ALLOWED_ORIGINS=https://app.yourdomain.com`
   - `BACKEND_URL=https://api.yourdomain.com`
   - Enabled third-party credentials (`EMAIL_USER`, `EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN` for Google Gmail REST API/OAuth2 delivery, `GEMINI_API_KEY`, OAuth client secrets, `VAPID_*`)
4. Alternatively deploy with `render.yaml` (Blueprint deploy), which pre-configures `rootDir: backend`, `/api/ready` health checks, `DISABLE_CRONS=false`, and the `/opt/render/project/src/uploads` persistent disk.
5. Attach a **Persistent Disk** mounted to `/opt/render/project/src/uploads` (and `private_uploads`) so uploaded resumes, avatars, and private verification IDs survive deploys.
5. **Socket.IO Multi-Instance Note:** StudentHub runs as a single stateful Express + Socket.IO Render instance cleanly out of the box. If scaling horizontally above `1` backend instance, configure sticky sessions on the load balancer and attach `@socket.io/redis-adapter` (not currently installed because current scale is single-instance), and set `DISABLE_CRONS=true` on extra workerless instances so scheduled jobs execute only once.
6. Configure external webhooks to point at HTTPS backend endpoints:
   - Stripe: `https://api.yourdomain.com/api/webhooks/stripe`
   - Daily.co: `https://api.yourdomain.com/api/webhooks/daily`
   - AssemblyAI: `https://api.yourdomain.com/api/webhooks/assemblyai`

---

## 4. Network Security & Database Controls (`SH-012` Remediated)
- **NEVER open MongoDB Atlas IP Access List to `0.0.0.0/0` in production.**
- Instead:
  1. Enable **Render Static Outbound IP Addresses** and add ONLY those exact CIDR IPs to MongoDB Atlas IP Access List, OR use **MongoDB Atlas AWS PrivateLink / VPC Peering**.
  2. Restrict database user permissions cleanly to `readWrite` on the StudentHub production database (avoid `atlasAdmin` / `dbAdminAnyDatabase`).

---

## 5. Backups, Incident Response & Rollback
- **Post-Deploy Probes:** Run `node backend/scripts/opsHealthCheck.js https://api.yourdomain.com` (checks `/api/health` and `/api/ready` `{"status":"ready","database":"connected"}`).
- Verify CORS preflight, HTTPS session login, `/settings/notifications`, and `/admin` role protection.
- **Database Backups:** Use MongoDB Atlas Continuous Backups (M10+) with daily snapshots retained >= 7 days, or scheduled encrypted `mongodump --archive --gzip` runs to off-host storage; test restoration quarterly into a staging cluster (`docs/audit/BACKUP_AND_RESTORATION_POLICY.md`).
- **Rollback & Incident Response:** On deployment regression, trigger **Render Manual Rollback** to the previous passing deploy and **Vercel Instant Rollback** in parallel without running destructive DB migrations (`docs/audit/ROLLBACK_AND_RECOVERY_GUIDE.md`, `docs/audit/INCIDENT_RESPONSE_RUNBOOK.md`).
