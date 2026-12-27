# StudentHub — Monitoring & Service Health Architecture (Phase 8)

## Health Probes Implemented (`backend/server.js`)
1. **Liveness (`GET /api/health`):** Confirms Express process responsiveness (`200 OK`, JSON `{ status, timestamp, database, environment }`). Does not reveal secrets, URIs, or stack traces.
2. **Readiness (`GET /api/ready`, Added Phase 8):** Checks live Mongoose connection state (`mongoose.connection.readyState === 1`) and returns HTTP **`503 Service Unavailable`** when DB is disconnected, or **`200 OK`** with `{ status: 'ready', database: 'connected', uptimeSeconds, memoryRssMb }`. Wire Render/load-balancer health checks to `/api/ready` for zero-downtime deploy verification!

## Recommended External Uptime & Metrics Stack
- **Uptime Synthetic Monitor (e.g. UptimeRobot / Better Stack):** Poll `GET https://api.yourdomain.com/api/ready` and `GET https://app.yourdomain.com/` every 60 seconds with Slack/email alerts on 2 consecutive failures.
- **Database Telemetry (MongoDB Atlas Alerts):** Monitor connections % (`maxPoolSize: 100`), replication lag, slow queries (`>100ms`), and disk utilization (`>80%`).
- **Process Telemetry (Render Metrics):** Track container CPU, RSS memory vs `memoryRssMb` baseline, HTTP 5xx rate, and zero-downtime restart counts.
