# StudentHub — Integration Resilience, Failure & Timeout Report (Phase 6)

## 1. Failure-Mode Protections Verified & Enforced

1. **External AI Latency & Outage Protection:**
   - `geminiService.js` wraps every SDK request in a strict `20s` timeout (`GEMINI_TIMEOUT` `504`) and retries ONLY transient `429` / `5xx` errors (max 2 retries with exponential backoff). Invalid requests (`400`) and unconfigured states (`503`) fail fast without retry storms.
   - `claudeService.js` uses `12s` Axios timeout; `aiService.js` (AssemblyAI) and `/api/webhooks/assemblyai` use `10s` Axios timeouts.
2. **Webhook Replay, Duplicate & Partial-Failure Recovery:**
   - Stripe webhooks store `StripeEvent` (`eventId` unique index) with `status: 'processing' | 'processed' | 'failed'`. Duplicate deliveries of processed events return `{ received: true, duplicate: true }` with zero duplicate notifications or double `PayoutTracking` entries (and `PayoutTracking` now upserts cleanly by unique `bookingId`). Failed handler execution transitions `StripeEvent` to `'failed'` so Stripe's automatic retries can succeed cleanly.
3. **Socket Reconnect & Leak Prevention:**
   - Frontend client socket helper `src/lib/socket.ts` caps reconnect attempts (`4` attempts, `2s–10s` backoff) so backend restarts don't trigger infinite connection storms in browser tabs.
4. **External Feed, Sync & Geocoding Bounds:**
   - RSS parser, NewsAPI, DEV.to HTTPS requests (`req.destroy()` on timeout), OSM Nominatim geocoding (`8s` timeout / `AbortSignal.timeout`), and dynamic `ScholarshipDataSource` syncing (`10s` timeout + SSRF `validatePublicHttpUrl`) all fail safely without stalling request workers or cron loops.
5. **Email Delivery Retry Classification:**
   - `cronService.processPendingEmails()` distinguishes permanent recipient/auth failures (`400`/`401`/`404`/`Invalid`) from temporary SMTP failures, applies a 5-minute processing lock (`emailLockedUntil`), and bounds retries to `3` attempts.
6. **Non-Critical Notification & Calendar Isolation:**
   - `notificationService` logs failures safely without crashing core booking/application mutations, and `calendarService.createEvent()` degrades cleanly to `null` when Google Calendar is disconnected or unconfigured.
