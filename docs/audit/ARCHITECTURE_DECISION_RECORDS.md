# StudentHub — Architecture Decision Records (Phase 9)

## ADR-001: Decoupled Static Frontend (Vercel) + Stateful Container API (Render)
- **Decision:** Keep React 18 Vite SPA on Vercel Edge CDN and Express 5 + Socket.IO + in-process cron workers on a single persistent Render container (`1` replica) rather than refactoring into serverless functions or Kubernetes microservices.
- **Rationale:** Socket.IO rooms (`activeClassroomConnections`) and embedded `node-cron` schedulers require persistent long-lived processes. Prematurely introducing microservices/Kubernetes adds cost and failure modes unsupported by current traffic.

## ADR-002: Fail-Closed `503` Third-Party SaaS Integrations Over Synthetic Fallbacks
- **Decision:** Unconfigured AI (`Gemini`, `Claude`), Payments (`Stripe`), Video (`Daily`), Calendar (`Google`), and Web Push (`VAPID`) return explicit `503 Service Unavailable` errors instead of random scores or synthetic transcripts.
- **Rationale:** Protects data integrity, security (`SH-002`, `SH-013`), and user trust (`PH1-INT-01`) while isolating optional SaaS outages cleanly from core LMS/event/note functionality.

## ADR-003: Atomic MongoDB `StripeEvent` Locking for Webhook Idempotency
- **Decision:** Use unique-indexed `StripeEvent.create()` claim + retry reclaim on `'failed'` rather than check-then-upsert.
- **Rationale:** Eliminates concurrent duplicate webhook delivery race conditions (`PH7-BE-01`) without requiring Redis or multi-node distributed lock infrastructure.

## ADR-004: Safe CJS Fallback in `middleware/sanitize.js` (`PH7-INF-01`)
- **Decision:** Keep `DOMPurify` + `JSDOM` in Node runtime while falling back safely to `sanitize-html` / strict regex scrubber inside CommonJS Jest test VMs where `jsdom@29` ESM subdependencies cannot load directly.
- **Rationale:** Preserves production XSS scrubbing while unblocking `84.44%` direct Jest test coverage without invasive Babel ESM rewrites.
