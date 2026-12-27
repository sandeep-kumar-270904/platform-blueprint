# StudentHub — Performance Trend Report (Phase 9)

**Comparison Baseline:** Phase 7 Local Benchmark vs Phase 8 Verification (`http://localhost:5000`, Vite production build).

| Metric | Phase 7 Measurement | Current Phase 8/9 Measurement | Trend & Observation |
|---|---|---|---|
| **Backend Normal Latency (`10x5`)** | `p50: 46.5 ms` \| `p95: 160.4 ms` (`92.4 req/s`) | `GET /api/ready`: `44.4 ms`, `GET /api/health`: `113.1 ms` | Stable (`200 OK`, `0` errors) |
| **Backend Peak -> Spike (`100x2`)** | `p50: 221.6 ms` \| `p95: 327.5 ms` (`297.2 req/s`, `0%` errors) | `368 MB` live Node RSS under idle+cron load | Zero crash or connection exhaustion |
| **Frontend Vite Build Time** | `28.77s` (`4,764` modules) | `37.14s` (`4,764` modules, parallel disk contention) | Clean output (`dist/sw.js` `260` entries / `8,089.82 KiB`) |
| **Largest JS Bundles** | `react-pdf.browser`: `1,457.01 kB`, `index`: `737.63 kB` | Unchanged (`1,457.01 kB`, `737.63 kB`) | Stable; queued for dynamic-import splitting (`IMP-03`) |
