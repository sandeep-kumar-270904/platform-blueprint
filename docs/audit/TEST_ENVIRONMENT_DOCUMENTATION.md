# StudentHub — Test Environment Documentation (Phase 7)

- **OS / Runtime:** Windows host running Node.js `v26.13.1`.
- **Database Isolation:** All `12` backend Jest suites spin up ephemeral `mongodb-memory-server` instances (`100%` isolated from local/production MongoDB). Zero production records or `.env` secrets are mutated during test execution.
- **Test Secrets:** Security, webhook, and auth suites inject deterministic `NODE_ENV=test` secrets (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, test `STRIPE_WEBHOOK_SECRET`) strictly for in-memory token & signature verification.
- **External Integrations:** Email (`MOCK_EMAIL=true`), Gemini (`geminiService` fail-closed `503` + mocked SDK spy), Claude (`claudeService` fail-closed `503`), Stripe (`503` fail-closed + `stripe.webhooks.generateTestHeaderString()`), Daily Video, Calendar, and Web Push run without hitting live paid third-party SaaS endpoints.
- **Live Dev Verification Environment:** Concurrent Vite `:8080` + Express `:5000` backed by persistent local MongoDB (`127.0.0.1`).
- **Execution Commands:**
  - Backend Jest + Coverage: `npm --prefix backend test -- --runInBand --coverage`
  - Frontend Vitest: `npm run test -- --run`
  - ESLint Gate: `npm run lint`
  - Production Build: `npm run build`
