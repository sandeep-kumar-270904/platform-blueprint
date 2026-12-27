# StudentHub — Test Coverage & Gap Report (Post-Phase 6 & 7)

## 1. Backend Istanbul Coverage (`npm --prefix backend test -- --runInBand --coverage ...`)
Measured across `30` critical/repaired backend files (`routes/*`, `services/*`, `middleware/*`, `utils/*`):
- **Statements:** `26.91%` | **Branches:** `19.84%` | **Functions:** `20.50%` | **Lines:** `28.78%`
- **Middleware (`87%` Stmts / `77.77%` Branch / `90%` Funcs / `87.5%` Lines):**
  - `middleware/auth.js`: `90.69%` Stmts / `83.33%` Branch / `100%` Funcs
  - `middleware/sanitize.js`: `84.44%` Stmts / `60%` Branch / `80%` Funcs *(resolved from `0%` via `PH7-INF-01` fix)*
  - `middleware/admin.js`: `83.33%` Stmts / `90%` Branch / `100%` Funcs
- **Utilities (`63.2%` Stmts / `57.93%` Branch / `77.77%` Funcs / `69.76%` Lines):**
  - `utils/regexSafety.js`: `85.71%` Stmts / `100%` Funcs / `100%` Lines
  - `utils/urlSafety.js`: `61.61%` Stmts / `57.03%` Branch / `71.42%` Funcs
- **Sampled Routes & Services:** `teams.js` (`80%`), `resumes.js` (`65.38%`), `calendar.js` (`64.1%`), `claudeService.js` (`59.09%`), `webhooks.js` (`52.57%`), `videoService.js` (`51.85%`), `subscriptions.js` (`46.87%`), `mentor.js` (`44.56%`), `adminCrud.js` (`43.37%`), `emailService.js` (`41.86%`), `aiPaths.js` (`40.67%`), `auth.js` (`38.68%`), `push.js` (`36.5%`), `qa.js` (`33.16%`), `events.js` (`31.88%`), `ai.js` (`31.42%`), `apiSyncService.js` (`28.81%`), `calendarService.js` (`22.47%`), `notificationService.js` (`18.37%`), `geminiService.js` (`17.03%`), `mentors.js` (`17%`), `adminAnalytics.js` (`14.66%`), `creators.js` (`11.96%`), `colleges.js` (`11.77%`), `community.js` (`8.76%`).
- **Uncovered Areas:** Secondary routes/controllers (~140 domain endpoints not in the sampled 30 files) have minimal automated coverage and remain Phase 8 expansion targets.

## 2. Frontend Coverage (`Vitest`)
- `44` component/hook/utility tests pass across `10` files, while **`@vitest/coverage-v8` is not installed** in `package.json`; exact frontend statement/branch percentage metrics remain **BLOCKED** pending package installation.
