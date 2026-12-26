# StudentHub — Test Coverage & Gap Report (Phase 7)

## 1. Backend Istanbul Coverage (`npm --prefix backend test -- --runInBand --coverage ...`)
Sampled critical backend routes (`auth`, `events`, `teams`, `resumes`, `qa`, `creators`, `webhooks`, `community`), `services/emailService.js`, `utils/{urlSafety,regexSafety}.js`, and `middleware/{auth,admin}.js`:

- **Statements:** `27.59%` (`702 / 2,544`)
- **Branches:** `20.55%` (`318 / 1,547`)
- **Functions:** `16.27%` (`42 / 258`)
- **Lines:** `29.11%` (`685 / 2,353`)

**Highest Verified Module Coverage:**
- `middleware/admin.js`: `83.33%` Stmts / `90%` Branch / `100%` Funcs
- `middleware/auth.js`: `76.74%` Stmts / `64.28%` Branch / `100%` Funcs
- `utils/regexSafety.js`: `85.71%` Stmts / `100%` Funcs / `100%` Lines
- `utils/urlSafety.js`: `61.61%` Stmts / `57.03%` Branch / `71.42%` Funcs
- `routes/resumes.js`: `65.38%` Stmts | `routes/teams.js`: `80%` Stmts | `routes/auth.js`: `38.03%` Stmts | `routes/events.js`: `31.33%` Stmts | `routes/qa.js`: `33.16%` Stmts

**Under-Tested Backend Modules (<15% coverage):** `community.js` (`8.76%`), `creators.js` (`11.96%`), plus remaining ~150 secondary route files not in the sampled set (hostels, room rentals, repair requests, DSA, aptitude, alumni directory).

## 2. Frontend Coverage (`Vitest`)
- `44` real component/hook/utility tests pass across `10` files, but **`@vitest/coverage-v8` is not installed** in `package.json`, so exact frontend percentage metrics are **BLOCKED** pending package installation in Phase 8.
