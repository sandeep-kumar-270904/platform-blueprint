# StudentHub — Domain, DNS & HTTPS Audit (Phase 8)

*(Custom production domains & live DNS zones are not connected in this local workspace; audit covers application configuration & required live DNS checklist.)*

## 1. Application HTTPS, Cookie & Origin Alignment
- **HTTPS Cookie Enforcement (`routes/auth.js`, `server.js`):**
  - `accessToken` & `refreshToken` cookies enforce `httpOnly: true`, `secure: true`, and `sameSite: 'none'` when `NODE_ENV === 'production'`, enabling cross-site Vercel <-> Render requests over HTTPS.
  - Express `server.js` sets `trust proxy = 1` so `req.secure` and client IPs from Render/Cloudflare TLS termination resolve accurately.
- **CORS & Redirect Safety (`config/cors.js`, `routes/auth.js`, `routes/calendar.js`):**
  - `corsOriginValidator` accepts strictly configured HTTPS origins (`FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`) in `production`/`staging`.
  - OAuth & Stripe redirects read `FRONTEND_URL` / `BACKEND_URL` cleanly (preventing mixed-content HTTP redirects in prod once HTTPS URLs are supplied).

## 2. Live DNS & Email Authentication Requirements (**BLOCKED Pending Production Domain Access**)
- Enforce TLS 1.2+ / Auto-HTTPS redirection on both **Vercel** (frontend domain) and **Render** (API subdomain, e.g., `api.yourdomain.com`).
- Configure Email sender domain DNS records (**SPF**, **DKIM**, and **DMARC** `p=quarantine` or `p=reject`) before sending transactional mail from a custom domain.
- Verify OAuth authorized redirect URIs match `https://api.yourdomain.com/api/auth/{google,github,linkedin}/callback` and `https://api.yourdomain.com/api/calendar/auth/google/callback`.
