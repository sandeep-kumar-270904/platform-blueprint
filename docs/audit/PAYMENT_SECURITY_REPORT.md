# StudentHub — Payment & Subscription Security Report

## 1. Webhook Verification & Idempotency (`backend/routes/webhooks.js`, `backend/server.js`)
- **Raw Body Ordering:** `/api/webhooks` is mounted in `backend/server.js` **prior to** `express.json()` so Stripe HMAC signature computation receives the unmodified raw request buffer.
- **Fail-Closed Verification:** When `STRIPE_WEBHOOK_SECRET` is absent, `/api/webhooks/stripe` fails closed (`503`) rather than processing unsigned JSON (`SH-001` remediated). Invalid signatures are rejected (`400`).
- **Event Deduplication:** Processed webhook event IDs are persisted in `StripeEvent` so replays cannot double-credit bookings or subscriptions.
- **Daily & AssemblyAI Webhooks:** `/api/webhooks/daily` uses `express.raw` + HMAC verification; `/api/webhooks/assemblyai` validates configured shared webhook secret (`PH1-BE-03` remediated).

## 2. Subscription Entitlement Integrity (`backend/routes/subscriptions.js`)
- Direct client-initiated tier mutation (`SH-002`) remains disabled (`503` unconfigured without Stripe Checkout); paid tier updates occur exclusively inside verified Stripe webhook processing.

## 3. Residual Legacy Code (`SH-013`)
- `backend/routes/payments.js` contains legacy mock routes (`POST /mock-success`, `POST /purchase-quiz` returning `mock_pi_123`) on disk. It is **not mounted** in `backend/server.js`, so it is unreachable at runtime, and remains scheduled for archival/removal.
