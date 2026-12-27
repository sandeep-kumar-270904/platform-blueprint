# StudentHub — Production Architecture & Service Dependency Map

## 1. Production Deployment Topology
```
[Browser / Mobile PWA]
   │  HTTPS
   ├──► [Vercel Edge CDN] (React 18 SPA + dist/sw.js + Static Assets)
   │
   └──► [Render Web Service / Node.js Container (:5000)]
           ├── TLS Terminated at Render Proxy (trust proxy = 1)
           ├── Express 5 REST API (/api/*) + Security Headers + Rate Limiting
           ├── Webhook Ingress (/api/webhooks/{stripe,daily,assemblyai} raw-body verified)
           ├── Socket.IO Stateful Server (JWT Handshake Auth + In-Memory Room Maps)
           ├── Embedded Background Schedulers (node-cron + setInterval workers)
           ├── Persistent Disk Mount (/uploads & /private_uploads)
           │
           ├──► [MongoDB Atlas Cluster] (Mongoose Pool max=100, TLS + Static IP/PrivateLink)
           └──► [External SaaS Providers (Optional / Fail-Closed 503 if unset)]
                   ├── Stripe Checkout & Webhooks
                   ├── Google Gemini & Anthropic Claude REST
                   ├── Daily.co Video & AssemblyAI Transcription
                   ├── Gmail OAuth2 / SMTP & Web Push VAPID
                   └── Google / GitHub / LinkedIn OAuth & Calendar v3
```

## 2. Service Communication Constraints
- **Stateful Single-Instance Assumption:** `server.js` stores `activeClassroomConnections` (`Map`), live poll/Q&A state, and `node-cron` timers in process memory. Horizontal scaling beyond 1 Render replica requires a Redis Socket.IO adapter (`@socket.io/redis-adapter`) and distributed cron locking (noting `processPendingEmails` already uses atomic MongoDB `emailLockedUntil` locks).
- **Decoupled Origin Cookies:** Vercel <-> Render cross-site sessions rely on `httpOnly`, `secure: true`, `sameSite: 'none'` auth cookies (`routes/auth.js`) plus `Authorization: Bearer` tokens (`src/lib/api.ts`).
