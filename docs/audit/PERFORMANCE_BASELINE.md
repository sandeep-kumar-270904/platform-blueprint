# StudentHub — Performance Baseline (Post-Phase 6 & 7)

**Environment:** Local development stack (`http://localhost:5000` API + local MongoDB, Vite build) on Windows Node.js `v26.13.1`. *(Local single-worker measurements do not represent multi-node production SLAs.)*

## 1. Frontend Production Build & Chunk Baseline (`npm run build`)
- **Build Time:** `28.77s` (`vite build`, `4,764` modules) + `298ms` SW build (`dist/sw.mjs` `35.12 kB`).
- **Service Worker Precache:** `260` entries (`8,089.82 KiB`).
- **Largest Bundle Chunks:** `react-pdf.browser` (`1,457.01 kB` / `488.99 kB` gzip), `index` (`737.63 kB` / `221.77 kB` gzip), `vendor-charts` (`409.86 kB`), `html5-qrcode-scanner` (`374.27 kB`), `vendor-ui` (`341.80 kB`).

## 2. Live API Baseline Latencies (`Normal 10×5 Concurrency`)
- Endpoints sampled: `/api/health`, `/api/events`, `/api/creators/content`, `/api/classrooms`, `/api/site-content`.
- **Throughput:** `92.4 req/s` (`50/50` HTTP `200`, `0%` errors).
- **Latency:** `p50 = 46.5 ms`, `p95 = 160.4 ms`, `p99 = 207.7 ms`, `max = 207.7 ms`.
