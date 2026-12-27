# StudentHub — Production Environment Reference (Phase 8)

*(Contains variable names, constraints, and safe placeholders ONLY — never live secrets.)*

## 1. Backend Required Variables (`NODE_ENV=production`)
| Variable | Validation & Format | Failure Mode if Missing / Weak |
|---|---|---|
| `NODE_ENV` | `production` (or `staging`) | Disables production security cookies (`secure`, `sameSite: 'none'`) and strict startup checks |
| `MONGO_URI` | `mongodb+srv://<user>:<pass>@<host>/<db>` (`readWrite` user) | `process.exit(1)` at startup (`backend/db.js`) |
| `ALLOW_LOCAL_DEV_DB` | `false` | Already disabled automatically when `NODE_ENV=production\|staging` |
| `JWT_SECRET` | Random >= 32 chars (must not match `WEAK_SECRETS`) | Startup `Error` via `validateDeploymentSecrets()` |
| `JWT_REFRESH_SECRET` | Distinct random >= 32 chars | Startup `Error` via `validateDeploymentSecrets()` |
| `SESSION_SECRET` | Distinct random >= 32 chars | Startup `Error` via `validateDeploymentSecrets()` |
| `ENCRYPTION_KEY` | Exact 32-byte key (or >= 16-char hashed secret) | Startup `Error` via `validateDeploymentSecrets()` (Phase 8) |
| `FRONTEND_URL` | `https://app.yourdomain.com` (no trailing `/`) | Blocks CORS browser requests from frontend |
| `CORS_ALLOWED_ORIGINS` | Comma-separated additional allowed HTTPS origins | Optional extension alongside `FRONTEND_URL` |
| `BACKEND_URL` | `https://api.yourdomain.com` (no trailing `/`) | Breaks OAuth callback & AssemblyAI webhook URL construction |

## 2. Backend Feature-Specific Variables (Fail-Closed `503` when Unset)
- **Email:** `EMAIL_USER` + `EMAIL_PASS` (or `EMAIL_CLIENT_ID`, `EMAIL_CLIENT_SECRET`, `EMAIL_REFRESH_TOKEN`)
- **Payments:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PRO`
- **AI:** `GEMINI_API_KEY` (or `GOOGLE_API_KEY`), `CLAUDE_API_KEY`, `ASSEMBLYAI_API_KEY`, `ASSEMBLYAI_WEBHOOK_SECRET`
- **Video / Calendar / OAuth:** `DAILY_API_KEY`, `DAILY_WEBHOOK_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`
- **Web Push / Feeds / Bot Protection:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NEWS_API_KEY`, `YOUTUBE_API_KEY`, `TURNSTILE_SECRET_KEY`, `RECAPTCHA_SECRET_KEY`, `LOG_LEVEL`

## 3. Frontend Build-Time Variables (Vercel — Public Only)
| Variable | Safe Format | Notes |
|---|---|---|
| `VITE_API_URL` | `https://api.yourdomain.com` (**no `/api` suffix**) | Embedded in bundle; never put server secrets in `VITE_*` |
| `VITE_VAPID_PUBLIC_KEY` | Public base64 VAPID key (optional) | Falls back cleanly to `GET /api/push/vapid-public-key` |
| `VITE_TURNSTILE_SITE_KEY` | Public Cloudflare Turnstile site key | Paired with server `TURNSTILE_SECRET_KEY` |
| `VITE_JITSI_DOMAIN` | `meet.jit.si` (or custom Jitsi domain) | Meeting room fallback |
