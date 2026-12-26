# StudentHub — Synthetic Load & Burst Benchmark Report (Phase 7)

**Target:** Local Express 5 + MongoDB instance (`http://localhost:5000`, single Node `v26.13.1` worker)  
**Workload:** Mixed read endpoints (`/api/health`, `/api/events`, `/api/creators/content`, `/api/classrooms`, `/api/site-content`).  
*(Note: Local single-node localhost benchmarks do not establish multi-region production capacity limits.)*

| Load Profile | Concurrency × Rounds | Total Requests | Failures | Measured Throughput | `p50` Latency | `p95` Latency | `max` Latency |
|---|---|---|---|---|---|---|---|
| **Normal** | `10 × 3` | `30` | `0` (`0%`) | `134.2 req/s` | `31.9 ms` | `73.5 ms` | `120.6 ms` |
| **Peak** | `25 × 4` | `100` | `0` (`0%`) | `308.6 req/s` | `55.1 ms` | `84.7 ms` | `90.9 ms` |
| **Spike** | `60 × 2` | `120` | `0` (`0%`) | `308.7 req/s` | `125.8 ms` | `202.9 ms` | `205.0 ms` |

## Additional Concurrency Check (`tests/reservations.test.js`)
- `5` concurrent `POST /api/events/:id/register` write operations against a capacity-`2` event atomically admitted `2` registered users, waitlisted `3` users, and persisted `registrationCount = 2` with `0` duplicate/overbooked records.
