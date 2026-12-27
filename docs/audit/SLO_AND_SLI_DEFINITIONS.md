# StudentHub — SLO & SLI Definitions (Phase 9)

*(Grounded in single-node Render/Vercel/Atlas architecture capabilities; does not invent unsupported multi-region availability SLAs.)*

| Service Area | SLI (Measured Signal) | Initial Target SLO | Alert Trigger |
|---|---|---|---|
| **API Availability / Readiness** | Fraction of `60s` probes returning HTTP `200` on `/api/ready` (`database: connected`) | `99.5%` monthly | `>= 2` consecutive probe failures (SEV-1) |
| **Core Read API Latency** | `p95` HTTP response time across `/api/events`, `/api/creators`, `/api/qa`, `/api/classrooms` *(local Phase 7 spike `100x2` `p95` = `327.5 ms`, peak `134.4 ms`)* | `p95 <= 500 ms` | Sustained `p95 > 800 ms` for `5 min` (SEV-2) |
| **Server Error Rate** | Percentage of non-4xx HTTP requests returning `>= 500` | `< 0.5%` of total requests | `> 2%` `5xx` rate over `5 min` (SEV-2) |
| **Stripe Webhook Processing** | Percentage of valid signed webhook deliveries reaching `StripeEvent` `status: 'processed'` within `10s` | `>= 99.9%` | Any `StripeEvent` `status: 'failed'` (SEV-1) |
| **Transactional Email Dispatch** | Percentage of queued `Notification` emails (`deliveryChannels: 'email'`) exiting `'pending'` without hitting 3-strike `'failed'` | `>= 98%` within `5 min` | Backlog older than `15 min` or spike in `'failed'` count (SEV-3) |
