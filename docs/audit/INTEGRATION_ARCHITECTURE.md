# StudentHub — Integration Architecture (Phase 6)

## 1. High-Level External & Internal Integration Topology

```
[React SPA (Vite :8080)]
   ├── REST Fetch (API_URL + JWT/HttpOnly Cookie) ──> [Express 5 API (:5000)]
   │      ├── /api/webhooks/stripe  (express.raw BEFORE express.json -> HMAC + StripeEvent dedup)
   │      ├── /api/webhooks/daily   (express.raw -> HMAC SHA-256 verification)
   │      ├── /api/webhooks/assemblyai (express.json -> shared secret header verification)
   │      ├── /api/subscriptions & /api/mentors -> Stripe Checkout Sessions (503 if unconfigured)
   │      ├── /api/ai, /api/ai-paths, /api/quizzes, /api/colleges, /api/resumes/* -> GeminiService (20s timeout + retry + daily cap)
   │      ├── /api/auth/{google,github,linkedin} & /api/calendar/auth/google -> Passport / Google OAuth2 (503 if unconfigured)
   │      ├── /api/push/* -> WebPush VAPID key lookup + subscription persistence (503 if unconfigured)
   │      └── /api/uploads/* -> Multer disk storage + magic-byte validation + Sharp image normalization
   │
   └── Socket.IO Client (createAuthenticatedSocket) ──> [Socket.IO Server (:5000)]
          ├── authenticateSocket (JWT handshake / cookie auth + suspension check)
          ├── attachSocketRateLimiter (40 events / 10s window)
          └── Namespaced rooms: user:{id}, classroom:{id}, live sessions, skill circles, teams
```

## 2. Core Integration Guarantees Enforced in Phase 6

1. **Honest Fail-Closed Configuration:** Missing API keys (`GEMINI_API_KEY`, `CLAUDE_API_KEY`, `STRIPE_SECRET_KEY`, `DAILY_API_KEY`, `GOOGLE_CLIENT_ID`, `VAPID_*`, `ASSEMBLYAI_*`) return explicit `503 Service Unavailable` responses or documented `null` non-blocking skips (never fabricated random scores, placeholder text billed as AI output, hardcoded demo VAPID keys, or self-granted subscription tiers).
2. **Webhook Verification & Idempotency:** Raw body signature checking happens before `express.json()`, `StripeEvent` prevents replay double-crediting/double-notification, and `timingSafeEqual` guards Daily/AssemblyAI webhook headers.
3. **Outbound Network Safety & Timeouts:** All outbound Axios, `https.get`, `fetch`, `rss-parser`, and SMTP transports enforce explicit timeouts (8s–20s), and dynamic URL ingestion (`apiSyncService.js`, `jobs/apiSyncJob.js`, `community.js`) runs through `validatePublicHttpUrl()`.
4. **Unified Internal Dispatch:** Background workers (`quoteExpirationWorker.js`, `slotExpirationWorker.js`, `repairController.js`, `webhooks.js`) share unified `notificationService` entrypoints (`sendNotification`, `createNotification`, `notifyUser`) wired to MongoDB persistence, Socket.IO `user:{id}` push, Web Push cleanup (`410`/`404` pruning), and `cronService.processPendingEmails()`.
