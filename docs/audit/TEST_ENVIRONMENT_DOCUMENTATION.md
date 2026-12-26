# StudentHub — Test Environment Documentation

- **OS / Runtime:** Windows host running Node.js `v26.13.1`.
- **Database Isolation:** All `11` backend Jest suites spin up ephemeral `mongodb-memory-server` instances (`100%` isolated from local/production MongoDB). No `.env` credentials or production records are mutated during test execution.
- **Test Secrets:** Security and route suites inject explicit deterministic `NODE_ENV=test` secrets (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`) strictly for in-memory test tokens.
- **External Integrations:** Email (`MOCK_EMAIL=true` or omitted `EMAIL_USER`), Google Gemini, and Stripe run in fail-closed / mocked test modes (`STRIPE_WEBHOOK_SECRET` test keys for HMAC checks in Jest). Live third-party SaaS credentials are not committed or invoked automatically in CI.
- **Execution Commands:**
  - Backend Jest: `npm --prefix backend test -- --runInBand`
  - Frontend Vitest: `npm run test`
  - ESLint Gate: `npm run lint`
  - Frontend Production Build: `npm run build`
