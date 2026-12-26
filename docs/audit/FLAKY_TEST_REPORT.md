# StudentHub — Flaky Test & Test Quality Investigation (Phase 7)

## 1. Root-Cause Flakiness Diagnosed & Resolved
- **Windows Parallel `MongoMemoryServer` Teardown Timeout:**
  - *Symptom:* Running Jest with parallel workers caused `afterAll()` 5s timeout failures when 4+ `mongod` processes terminated simultaneously under CPU contention.
  - *Resolution:* Added explicit `20000ms` timeouts on `beforeAll`/`afterAll` hooks in new/upgraded DB suites AND configured CI (`.github/workflows/ci.yml`) + local QA execution to use `jest --runInBand`. Zero teardown flakes observed across repeated runs with `--runInBand`.
- **Node 26 `jsdom` LocalStorage Warning in Vitest:**
  - *Symptom:* Node 26 warns when `localStorage` is accessed without stubbing in raw jsdom environments.
  - *Resolution:* Phase 4 & 5 Vitest suites explicitly stub `window.localStorage` deterministically inside `beforeEach`.
- **Placeholder Suite Removal (`PH1-TEST-01`):** Replaced all `6` backend placeholder files and `src/tests/events.test.tsx` with genuine assertions testing real database persistence, HTTP status codes, and React DOM behavior.

## 2. Remaining Quality Defect Observed
- **Vitest `act(...)` Console Warning (`shellNavigation.test.tsx`):** `DashboardOverview` logs React `act(...)` async state-update warnings during test run (tests pass reliably without flake, cleanup queued for Phase 8).
- **Jest CommonJS vs `jsdom@29.1.1` ESM Subdependency (`PH7-INF-01`):** Importing `backend/middleware/sanitize.js` directly inside Jest fails parsing `@exodus/bytes`; tested via `execFileSync` subprocess instead.
