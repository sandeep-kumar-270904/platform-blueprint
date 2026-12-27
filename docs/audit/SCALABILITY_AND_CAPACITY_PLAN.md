# StudentHub — Scalability & Capacity Planning (Phase 8)

## Measured Single-Process Local Baseline (Phase 7)
- **Workload Observed (`http://localhost:5000`, Node `v26.13.1`, local WiredTiger MongoDB):**
  - Normal (`10x5`): `92.4 req/s`, `p50: 46.5 ms`, `p95: 160.4 ms`
  - Peak (`25x4`): `185.7 req/s`, `p50: 84.9 ms`, `p95: 134.4 ms`
  - Stress (`80x2`): `241.0 req/s`, `p50: 187.4 ms`, `p95: 311.9 ms`
  - Spike (`100x2`): `297.2 req/s`, `p50: 221.6 ms`, `p95: 327.5 ms`, `0` errors
  - Recovery (`10x3`): `288.0 req/s`, `p50: 25.1 ms`, `p95: 34.2 ms`
- **Database Pool:** `maxPoolSize: 100` (`backend/db.js`).

## Architectural Scaling Bottlenecks & Priority Order
1. **Priority 1 — Persistent Object Storage (`S3` / `Cloudflare R2`):** Replace container-local `uploads/` & `private_uploads/` writes so API processes become filesystem-stateless.
2. **Priority 2 — Socket.IO Redis Adapter + Separate Cron Worker Process:** Move in-memory `activeClassroomConnections` and background jobs (`cronService.js`, `slotExpirationWorker.js`, `quoteExpirationWorker.js`) out of the web process or guard cron execution via distributed lock + Redis pub/sub adapter before scaling beyond `1` Render instance.
3. **Priority 3 — Frontend Chunk Optimization (`PH1-CFG-02`):** Lazy-isolate `@react-pdf/renderer` / `pdfjs-dist` (`1.46 MB`) cleanly and tune SW precache glob rules to trim initial client bandwidth.
4. **Priority 4 — MongoDB Atlas Tier Upgrade:** Move from shared M0/M2 (`<= 500` total shared connections, no PITR) to M10+ dedicated replica set as concurrent active users & storage grow past initial launch.
