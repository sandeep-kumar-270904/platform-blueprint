# StudentHub — Dependency Update & Advisory Register (Phase 9)

**Audit Baseline Observed (`2026-12-27`, `npm audit --json`):**
- **Frontend Root (`package.json`):** `45` advisories (`4` critical, `28` high, `12` moderate, `1` low).
- **Backend (`backend/package.json`):** `55` advisories (`4` critical, `27` high, `24` moderate, `0` low).

*(No risky blind `npm audit fix --force` breaking upgrades were applied during Phase 9.)*

| Scope | Observed Sample High/Critical Packages | Planned Upgrade Approach (Isolated Branch + Full Test Suite) | Priority |
|---|---|---|---|
| **Frontend Root** | `concurrently` (critical), `cross-spawn` (critical), `axios` (high), `@remix-run/router` (high), `lodash` (high), `glob` (high), `js-yaml` (high) | Remove unused `sharp` / `zod` / `@stripe/stripe-js` (`PH1-CFG-02`) cleanly and update `axios`, `react-router-dom`/`@remix-run/router`, and dev toolchain packages in dedicated PR tested with `vitest` + `vite build`. | **HIGH** |
| **Backend** | `cross-spawn` (critical), `axios` (high), `body-parser` (high), `cheerio` (high), `dompurify` (high), `faker` (dev), `engine.io` (high), `follow-redirects` (high) | Update minor/patch advisories (`axios`, `dompurify`, `socket.io`/`engine.io`), replace/remove dev-only `faker` legacy v6 package, and verify via `npm --prefix backend test -- --runInBand` + Socket.IO tests. | **HIGH** |
| **CI/Testing Dev Extras** | `cypress` & `@vitest/coverage-v8` missing from root `package.json` | Evaluate & add cleanly when enabling Cypress two-user E2E & Vitest coverage reporting. | **MEDIUM** |
