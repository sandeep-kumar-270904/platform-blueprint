# StudentHub — Deployment Pipeline & Release Promotion Report (Phase 8)

## Standard Promotion Flow (`fix/*` -> `main` -> Staging -> Production)
1. Developer opens PR to `main`; GitHub Actions `CI/CD Pipeline` executes lint, backend syntax validation, Vitest, Jest `--runInBand`, and `vite build`.
2. Merge to `main` after passing CI + code review.
3. **Staging First (`STAGING_ENVIRONMENT_GUIDE.md`):** Staging Render service + Vercel preview/staging branch deploy automatically using `NODE_ENV=staging`, sandbox Stripe (`sk_test_`), `MOCK_EMAIL` / test mailbox, and isolated staging MongoDB database.
4. **Release Tag & Production Cutover:** Tag release (`git tag v1.x.y`), verify MongoDB Atlas snapshot exists prior to cutover, trigger Render + Vercel production deploy, and execute `PRODUCTION_SMOKE_TEST_REPORT.md` verification.
5. **Emergency Revert:** Use **Render Deploy Rollback** + **Vercel Instant Rollback** (see `ROLLBACK_AND_RECOVERY_GUIDE.md`).
