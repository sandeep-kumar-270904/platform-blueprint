# StudentHub — Phase 7 Quality Baseline

**Assessment Date:** 2026-12-26  
**Scope:** Full-stack QA assessment (`src/` frontend, `backend/` API/DB, `.github/workflows/ci.yml` CI gates).

## Baseline Deficiencies Discovered Before Phase 7 Repairs
1. **Six Legacy Backend Test Placeholders (`PH1-TEST-01`):** `backend/tests/{auth,events,teams,resume,reservations,health}.test.js` contained trivial `expect(true).toBe(true)` / inline mock assertions instead of exercising Express routes or Mongoose models.
2. **One Frontend Smoke Placeholder (`PH1-TEST-01`):** `src/tests/events.test.tsx` asserted `expect(true).toBe(true)` instead of rendering `Events.tsx`.
3. **Permissive CI Workflow (`PH0-007`):** `.github/workflows/ci.yml` set `continue-on-error: true` on Vitest, omitted `npm run lint`, and omitted `--runInBand` on Jest.
4. **Empty Backend Integration Suite Directory & Uninstalled Cypress Binary:** `backend/tests/integration/` was empty; `cypress/` specs existed on disk without `cypress` installed in `package.json`, and `@vitest/coverage-v8` was absent from `devDependencies`.
5. **Jest + `jsdom` ESM Incompatibility in CommonJS Test VM:** Requiring `backend/middleware/sanitize.js` directly inside Jest throws `SyntaxError: Unexpected token 'export'` in `@exodus/bytes` (`jsdom@29.1.1`), whereas native Node 26 `server.js` loads it cleanly via native `require(esm)`.
