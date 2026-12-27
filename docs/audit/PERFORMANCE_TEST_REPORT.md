# StudentHub — Performance Test Report (Post-Phase 6 & 7)

## Executed Performance Checks
1. **In-Memory API + MongoDB Burst Benchmark (`tests/integration/qaReliabilityLoad.test.js`):**
   - `60` concurrent HTTP reads (`/api/qa/questions?category=DSA`, `/api/events`, `/api/creators/content`) completed with `0` errors inside `<10,000 ms`.
2. **Live HTTP Stack Stress & Latency Distribution (`http://localhost:5000`):**
   - `540` total requests across Normal (`10x5`), Peak (`25x4`), Stress (`80x2`), Spike (`100x2`), and Recovery (`10x3`) completed with `0%` HTTP failures and sub-35ms post-spike recovery (`p50 = 25.1 ms`).
3. **ReDoS Complexity Guard (`tests/phase4SecurityAudit.test.js`):**
   - Verified pathological regex `(a+)+$` completes in `<50 ms` via `regexSafety.buildSafeRegex`.
4. **Bundle Weight Observation (`npm run build`):**
   - Two frontend bundles (`react-pdf.browser` `1.46 MB` and main `index` `737.63 kB`) exceed Vite's `500 kB` chunk threshold (`PH1-CFG-02`).

## Core Web Vitals Limitation
- Formal throttled Lighthouse field captures (`LCP`, `INP`, `CLS`) against deployed CDN origins remain unexecuted and are queued for pre-production staging.
