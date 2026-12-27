# StudentHub — Integration Environment Reference (Phase 6)

*(Scanned across all `backend/` and `src/` source files; contains variable names and purposes ONLY — never real secret values.)*

## Backend Environment Variables
| Variable | Category | Required in Prod? | Purpose |
|---|---|---|---|
| `NODE_ENV` | Core | Yes (`production`) | Enforces prod cookie `secure`, strict CORS & secret checks |
| `PORT` | Core | No (default `5000`) | HTTP + Socket.IO server listen port |
| `MONGO_URI` / `MONGODB_URI` | Database | Yes | Primary MongoDB connection string |
| `ALLOW_LOCAL_DEV_DB` | Database | No (`dev` only) | Enables fallback local MongoDB URI in non-prod |
| `JWT_SECRET` | Auth / Security | Yes | Access token signing & WebSocket auth (`config/secrets.js`) |
| `JWT_REFRESH_SECRET` | Auth / Security | Yes | Refresh token signing |
| `SESSION_SECRET` | Auth / Security | Yes | Express session & dev fallback derivation key |
| `ENCRYPTION_KEY` | Calendar Security | Yes (32 bytes) | AES-256-CBC key for Google Calendar OAuth tokens |
| `FRONTEND_URL` | CORS / Redirects | Yes | Allowed CORS origin & post-checkout/OAuth redirect base |
| `BACKEND_URL` | Webhooks / OAuth | Yes | OAuth callback base URL & AssemblyAI webhook callback |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | AI (Gemini) | Feature-gated (`503`) | Enables Resume/Coach/Quiz/College/Note/Class AI |
| `CLAUDE_API_KEY` | AI (Anthropic) | Feature-gated (`503`) | Enables Anthropic Claude text & news summarization |
| `ASSEMBLYAI_API_KEY`, `ASSEMBLYAI_WEBHOOK_SECRET` | Transcription AI | Feature-gated (`503`) | Recording transcription & webhook shared secret check |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Payments | Feature-gated (`503`) | Checkout sessions, refunds, & raw-body webhook HMAC |
| `STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PRO` | Subscriptions | Feature-gated (`503`) | Authoritative server-side Stripe Price IDs |
| `DAILY_API_KEY`, `DAILY_WEBHOOK_SECRET` | Video Rooms | Feature-gated (`503`) | Private Daily.co room creation & recording webhook HMAC |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | OAuth & Calendar | Feature-gated (`503`) | Google OAuth sign-in & Calendar sync |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Social OAuth | Feature-gated (`503`) | GitHub OAuth sign-in |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | Social OAuth | Feature-gated (`503`) | LinkedIn OAuth sign-in |
| `EMAIL_USER`, `EMAIL_PASS` | SMTP Mail | Feature-gated | SMTP sender credentials (`nodemailer`) |
| `EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN` | Gmail OAuth2 Mail | Optional | OAuth2 mail transport alternative to `EMAIL_PASS` |
| `MOCK_EMAIL` | Testing | No (`true` in tests) | Captures/skips outbound SMTP during automated tests |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push | Feature-gated (`503`) | Server VAPID signing pair for `/api/push/*` & `notificationService` |
| `NEWS_API_KEY` | Tech News | Optional | Enables NewsAPI article ingestion alongside RSS feeds |
| `YOUTUBE_API_KEY` | Learning Resources | Optional | Syncs YouTube course metadata & view counts |
| `TURNSTILE_SECRET_KEY`, `RECAPTCHA_SECRET_KEY` | Bot Protection | Optional | Captcha verification middleware |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_USERNAME`, `ADMIN_FULL_NAME` | Admin Seeding | Script-only | Used by `backend/scripts/provisionAdmin.js` |
| `LOG_LEVEL` | Logging | No | Winston logger level override |
| `DISABLE_RATE_LIMIT_FOR_TESTS` | Testing | Test-only | Relaxes auth rate limits in test runs |

## Frontend Build Environment Variables (`Vite`)
| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend REST + Socket.IO origin (default `http://localhost:5000`) |
| `VITE_VAPID_PUBLIC_KEY` | Optional inline build-time VAPID key (falls back to `GET /api/push/vapid-public-key`) |
| `VITE_TURNSTILE_SITE_KEY` | Optional Cloudflare Turnstile client site key (`Auth.tsx`) |
| `VITE_JITSI_DOMAIN` | Video fallback domain for `MeetingRoom.tsx` |
| `VITE_DEMO_VIDEO_URL` | Optional hero demo video override (`Index.tsx`) |
