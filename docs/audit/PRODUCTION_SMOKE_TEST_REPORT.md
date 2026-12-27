# StudentHub — Production & Release Verification Smoke Report (Phase 8)

*(Distinguishes checks executed against the local release candidate stack `http://localhost:8080` + `:5000` from remote Vercel / Render / MongoDB Atlas checks blocked until production infrastructure access is provisioned.)*

## 1. Local Release Candidate Smoke Checks (**PASSED**)
| Check | Target | Measured Result |
|---|---|---|
| **API Liveness Probe** | `GET http://localhost:5000/api/health` | `200 {"status":"ok","database":"connected","environment":"development"}` |
| **API Readiness & Memory Probe** | `GET http://localhost:5000/api/ready` | `200 {"status":"ready","database":"connected","uptimeSeconds":167,"memoryRssMb":368}` |
| **Production Secret Enforcement (`NODE_ENV=production`)** | `validateDeploymentSecrets()` (`tests/health.test.js`) | Fails startup cleanly (`Missing or weak ENCRYPTION_KEY`) when required production secrets omitted |
| **Production CORS Origin Isolation (`NODE_ENV=production`)** | `cors.isOriginAllowed()` (`tests/health.test.js`) | Allows configured `FRONTEND_URL` & `CORS_ALLOWED_ORIGINS`; rejects `localhost:8080` and `evil.example` |
| **Auth Sign-Up -> Session -> Dashboard E2E** | Browser Chromium (`:8080` + `:5000`) | `POST /api/auth/register` `201`, `GET /api/auth/session` `200`, landed on `/dashboard` (`0` console/HTTP errors) |
| **Core Routes & Admin RBAC** | Browser Chromium (`/notes`, `/events`, `/mentors`, `/team-hunt`, `/notifications`->`/settings/notifications`, `/admin`) | Core pages `200 OK`; `/admin` displays `"Access Restricted"` for non-admin student |
| **Web Push Key Fail-Closed** | `GET http://localhost:5000/api/push/vapid-public-key` | `503 {"configured":false}` when VAPID keys omitted |
| **AI & Stripe Unconfigured Fail-Closed + Webhook Replay** | Jest (`phase6Integrations.test.js`, `qaReliabilityLoad.test.js`) | `503` unconfigured AI/checkout; `StripeEvent` concurrent replay dedup `1` processed / `1` `duplicate: true` |

## 2. Live Remote Production Smoke Checks (**BLOCKED Pending Hosting Cutover**)
- Deployed Vercel HTTPS CDN domain accessibility & header check (`Cache-Control: max-age=0` on `index.html` / `sw.js`).
- Deployed Render API HTTPS liveness/readiness over TLS + persistent `/uploads` survival across redeploy.
- Live MongoDB Atlas static-IP / PrivateLink connectivity & snapshot restoration drill (`BACKUP_VERIFICATION_REPORT.md`).
- Live third-party webhooks/OAuth/SMTP/Gemini smoke checks in staging & production with real provider keys.
