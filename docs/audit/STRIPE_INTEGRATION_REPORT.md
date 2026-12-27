# StudentHub — Stripe Payment, Subscription Lifecycle & Webhook Report (Phase 6)

**Scope:** `backend/routes/subscriptions.js`, `backend/routes/mentors.js`, `backend/routes/webhooks.js`, `backend/routes/payments.js`, `backend/models/StripeEvent.js`, `src/components/dashboard/MenteeSubscription.tsx`.

## 1. Payment & Pricing Integrity
- **Server-Side Pricing Authority:** Subscription tiers (`plus`, `pro`) resolve exclusively against server env price IDs (`STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PRO`) in `routes/subscriptions.js`. Paid mentor bookings compute discounted pricing (`pro` 15%, `plus` 5%) server-side from `MentorProfile.pricePerHour` in `routes/mentors.js`.
- **Fail-Closed Checkout:** Both `routes/subscriptions.js` and `routes/mentors.js` reject unconfigured/mock Stripe keys with `503` before attempting payment session creation. Legacy `routes/payments.js` mock endpoints (`POST /mock-success`, free `mock_pi_123` `/purchase-quiz`) were disabled/replaced with `410 Gone` and webhook-gated Stripe Checkout.
- **Frontend Checkout Alignment (`MenteeSubscription.tsx`):** Fixed optimistic tier upgrade bug where UI called `setCurrentTier(tier)` immediately on `POST /create-checkout-session`; now redirects to `data.url` cleanly when Stripe returns a hosted Checkout URL.

## 2. Webhook Security & Lifecycle Coverage
- **Signature Verification:** `/api/webhooks/stripe` is mounted in `backend/server.js` BEFORE `express.json()`, reads `express.raw({ type: 'application/json' })`, rejects missing `STRIPE_WEBHOOK_SECRET` with `503`, and verifies `stripe-signature` via `stripe.webhooks.constructEvent()`.
- **Idempotency Ledger (`StripeEvent`):** Records unique `event.id` status (`processing` -> `processed` / `failed`). Duplicate deliveries of an already-processed `eventId` return `200 { received: true, duplicate: true }` without double-crediting `PayoutTracking` or duplicating notifications. Failed handler executions allow Stripe retry recovery.
- **Lifecycle Events Supported:**
  - `checkout.session.completed`: Upgrades `User.subscriptionTier` (`subscription` purpose) with confirmation notification, or confirms `MentorBooking` + creates 90/10 `PayoutTracking` ledger + notifies mentor and mentee.
  - `checkout.session.expired`: Cancels pending mentor booking (`paymentStatus: 'failed'`) and releases slot hold.
  - `customer.subscription.updated` & `customer.subscription.deleted`: Syncs `subscriptionTier` (`canceled` / `unpaid` / deleted -> `'free'`) and sends `subscription_failure` alert.
  - `invoice.payment_succeeded` & `invoice.payment_failed`: Synchronizes renewal status and alerts users on failed renewals (`subscription_failure`).
  - `charge.refunded`: Updates matching `MentorBooking` to `paymentStatus: 'refunded'`, `refundStatus: 'full'`.

## 3. Verification Status
- **Isolated Signature & Lifecycle Tests:** Verified in `phase6Integrations.test.js` using `stripe.webhooks.generateTestHeaderString()` + `MongoMemoryServer`.
- **Live Stripe Account / Live Card Charge:** **BLOCKED** (no live/test Stripe API credentials configured).
