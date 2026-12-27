# StudentHub — Synthetic Load, Stress, Spike & Recovery Report (Phase 7)

**Target:** Local Express 5 + MongoDB instance (`http://localhost:5000`, single Node `v26.13.1` process)  
**Workload:** Mixed public API reads (`/api/health`, `/api/events`, `/api/creators/content`, `/api/classrooms`, `/api/site-content`).  
*(Measurements are actual observed local benchmarks, not production multi-region capacity claims.)*

| Load Stage | Concurrency × Rounds | Requests | Failures | Throughput | `p50` | `p95` | `p99` | `max` |
|---|---|---|---|---|---|---|---|---|
| **Normal** | `10 × 5` | `50` | `0` (`0%`) | `92.4 req/s` | `46.5 ms` | `160.4 ms` | `207.7 ms` | `207.7 ms` |
| **Peak** | `25 × 4` | `100` | `0` (`0%`) | `185.7 req/s` | `84.9 ms` | `134.4 ms` | `145.2 ms` | `145.2 ms` |
| **Stress** | `80 × 2` | `160` | `0` (`0%`) | `241.0 req/s` | `187.4 ms` | `311.9 ms` | `335.7 ms` | `343.9 ms` |
| **Spike** | `100 × 2` | `200` | `0` (`0%`) | `297.2 req/s` | `221.6 ms` | `327.5 ms` | `354.6 ms` | `356.4 ms` |
| **Recovery** | `10 × 3` | `30` | `0` (`0%`) | `288.0 req/s` | `25.1 ms` | `34.2 ms` | `35.2 ms` | `35.2 ms` |

- **Total Requests Executed:** `540 / 540` succeeded (`0%` error rate).
- **Post-Load Health:** `GET /api/health` -> `200 OK {"status":"ok","database":"connected","environment":"development"}`.

## Concurrent Write Integrity Checks (`Jest`)
- **Event Registration Race (`tests/reservations.test.js`):** `5` simultaneous registrations on a capacity-`2` event admitted `2` registered and `3` waitlisted (`registrationCount === 2`, `0` overbooking).
- **Stripe Webhook Concurrency Race (`tests/integration/qaReliabilityLoad.test.js`):** `2` parallel identical `checkout.session.completed` events claimed `StripeEvent` lock atomically (`1` processed + `1` `duplicate: true`, single notification emitted).
