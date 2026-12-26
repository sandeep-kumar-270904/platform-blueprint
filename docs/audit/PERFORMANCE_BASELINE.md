# StudentHub — Performance Baseline (Phase 7)

**Environment:** Local development instance (`http://localhost:5000` API + MongoDB, `npm run build` Vite output) on Windows Node `v26.13.1`. *(Measurements represent reproducible local baselines, not production multi-node SLAs.)*

## 1. Frontend Build & Chunk Baseline (`npm run build`)
- **Build Time:** `30.06s` (`vite build`, `4,763` modules) + `372ms` SW build (`dist/sw.mjs` `35.12 kB`).
- **Service Worker Precache:** `260` entries (`8,089.13 KiB`).
- **Largest Chunks:** `react-pdf.browser` (`1,457.01 kB` / `488.99 kB` gzip), `index` (`737.52 kB` / `221.74 kB` gzip), `vendor-charts` (`409.86 kB`), `html5-qrcode-scanner` (`374.27 kB`), `vendor-ui` (`341.80 kB`).

## 2. Live API Baseline Latencies (`Normal 10-way Concurrency`)
- Endpoints sampled: `/api/health`, `/api/events`, `/api/creators/content`, `/api/classrooms`, `/api/site-content`.
- **Throughput:** `134.2 req/s` (`30/30` HTTP `2xx/3xx`, `0%` errors).
- **Latency:** `p50 = 31.9 ms`, `p95 = 73.5 ms`, `max = 120.6 ms`.
