# StudentHub — Dependency Vulnerability Report

## 1. `npm audit` Baseline (2026-12-26)
*(No blind major version upgrades were executed during Phase 4 to avoid breaking build/runtime contracts without full frontend E2E regression.)*

### Frontend (`package.json`)
- **Total Advisories:** `45` (`4` Critical, `28` High, `12` Moderate, `1` Low, `0` Info).
- **Notable Packages:** `@remix-run/router` (transitive via `react-router-dom`), `axios` (note runtime package was `1.18.1` — advisories include dev tooling like `concurrently`/Vite plugins), `cross-spawn`, `lodash`.
- **Mitigation Context:** Frontend executes browser-side requests cleanly (`sanitizeHtml` protects DOM sinks; server-side SSRF fixes live on backend). Removing unused `zod`/`@stripe/stripe-js` and server-only `sharp` from root `package.json` (`PH1-CFG-02`) will shrink frontend advisory exposure in Phase 7/8.

### Backend (`backend/package.json`)
- **Total Advisories:** `55` (`4` Critical, `27` High, `24` Moderate, `0` Low, `0` Info).
- **Notable Packages:** `dompurify` (`^3.4.12`), `axios` (`^1.18.1`), `body-parser` (Express 5 internal dep), `engine.io`, `cross-spawn`, `ip-address`, `cheerio`, plus unused `xss-clean` and duplicate `sanitize-html`.
- **Mitigation Context:** `axios` calls to arbitrary URLs are now protected by `backend/utils/urlSafety.js` (`maxRedirects: 0`, IP/DNS blocklist, size caps). Removal of unused `xss-clean` and lockfile `npm audit fix` (non-breaking minor bumps + Phase 7 full regression run) is scheduled in Phase 7/8.
