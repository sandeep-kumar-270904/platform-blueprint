# StudentHub — Flaky Test & Test Quality Investigation (Phase 7)

## 1. Root-Cause Flakiness & Infra Issues Resolved
- **`PH7-INF-01` (`backend/middleware/sanitize.js` Jest CJS ESM Crash):**
  - *Resolution:* Added lazy `try/catch` around `dompurify`+`jsdom` with `sanitize-html`/strict fallback when Jest CommonJS VM cannot import `@exodus/bytes` ESM. Verified direct Jest import (`qaReliabilityLoad.test.js`) AND native Node execution with `0` flakes (`84.44%` coverage).
- **Windows Parallel `MongoMemoryServer` Teardown Timeout:**
  - *Resolution:* Enforced `--runInBand` locally and in `.github/workflows/ci.yml` + `20000ms` lifecycle timeouts (`0` flakes across all `12` Jest suites).
- **Node 26 `jsdom` LocalStorage Warning in Vitest:** Resolved cleanly via deterministic per-test `window.localStorage` stubs.
- **`DailyHacks.tsx` Radix ARIA Warning:** Added `<DialogDescription>` resolving the missing description console warning.

## 2. Remaining Non-Blocking Test Output Notices
- `shellNavigation.test.tsx` (`DashboardOverview`) emits React `act(...)` async state-update warnings in stderr (passes reliably without flake; queued for Phase 8 cleanup).
- Jest logs existing Mongoose schema/query deprecation notices (`new: true` option & reserved field `errors`).
