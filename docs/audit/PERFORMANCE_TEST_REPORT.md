# StudentHub — Performance Test Report (Phase 7)

## Executed Performance Checks
1. **In-Memory API + MongoDB Burst Benchmark (`tests/integration/qaReliabilityLoad.test.js`):**
   - `60` parallel HTTP reads across `/api/qa/questions?category=DSA`, `/api/events`, and `/api/creators/content` against `MongoMemoryServer` completed cleanly inside a `<10,000 ms` bound with `0` HTTP errors.
2. **ReDoS Bound Timing (`tests/phase4SecurityAudit.test.js`):**
   - Verified pathological regex input `(a+)+$` executes safely in `<50 ms` via `regexSafety.buildSafeRegex`.
3. **Production Chunking (`npm run build`):**
   - Lazy route splitting keeps domain routes small (`0.68 kB – 83.79 kB`), while 2 chunks (`react-pdf.browser` `1.46 MB` and `index` `737.5 kB`) remain above Vite's `500 kB` threshold (`PH1-CFG-02`).

## Core Web Vitals Limitation
- Automated Lighthouse / CrUX field metrics (`LCP`, `INP`, `CLS`) were not executed against a throttled production CDN build during Phase 7 and should be measured in Phase 8 pre-production staging.
