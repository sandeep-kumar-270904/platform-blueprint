# StudentHub — Staging Environment Guide (Phase 8)

**Purpose:** Validate builds, database migrations, OAuth redirects, and test webhooks before touching production data.

## Required Isolation Rules
1. **Separate MongoDB Cluster / Database:** Staging MUST use a dedicated Atlas cluster or isolated staging database with sanitized/synthetic accounts only (`ALLOW_LOCAL_DEV_DB=false`).
2. **Test-Only SaaS Keys:**
   - Stripe: Use `sk_test_...` and staging webhook secret ONLY (`sk_live_...` strictly prohibited in staging).
   - Email: Set `MOCK_EMAIL=true` or use a sandbox Mailtrap/test Gmail inbox so real users never receive staging notifications.
   - Gemini/OAuth: Separate staging OAuth app / API key quotas with staging callback URLs (`https://staging-api.yourdomain.com/api/...`).
3. **CORS & Environment Mode:** Set `NODE_ENV=staging`, `FRONTEND_URL=https://staging.yourdomain.com`, `BACKEND_URL=https://staging-api.yourdomain.com` (`config/secrets.js` & `config/cors.js` enforce full production security checks identically in `'staging'`!).

*Note: Dedicated live Vercel/Render staging instances have not been provisioned from this workspace yet (`BLOCKED` pending cloud provider account configuration).*
