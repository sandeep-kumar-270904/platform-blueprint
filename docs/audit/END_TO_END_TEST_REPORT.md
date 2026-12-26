# StudentHub — End-to-End User Journey Test Report (Phase 7)

*(Distinguishes browser-executed journeys, Cypress specs on disk, and unexecuted workflows accurately.)*

## 1. Executed Browser Journeys (Chromium via Live Browser Verifier at `http://localhost:8080`)
- **Landing & Navigation (`/`, Desktop `1280x800` & Mobile `390x844`):** Loaded `200 OK`, hero H1 & CTAs interactive, `50` network requests (`0` failed), `0` console errors, `0` horizontal overflow.
- **Unauthenticated Admin Guard Redirect (`/admin` -> `/auth`):** Redirected unauthenticated visitor cleanly to `/auth` (`200 OK`, no blank screen); clicking `Sign in` opened interactive Email/Password + OAuth modal cleanly on both desktop and mobile (`390x844`).

## 2. Automated API+UI Workflow Coverage (`Jest` + `Vitest`)
- Account registration, bcrypt login, and lockout lifecycle (`auth.test.js`).
- Event creation -> capacity registration -> duplicate rejection -> concurrent race -> waitlist promotion (`events.test.js`, `reservations.test.js`).
- Placement Doubt Q&A feed fetch -> vote -> detail thread -> real asker acceptance (`SH-006` / `phase5FrontendRepairs.test.tsx`).
- Virtual classrooms public join + invite-code guard (`classrooms.test.js` + `virtualClassrooms.test.tsx`).

## 3. Cypress E2E Status (`BLOCKED` / `NOT EXECUTED`)
- `cypress/e2e/innovation-dashboard.cy.ts` exists on disk, but `cypress` is **not installed** in `package.json` `devDependencies` (`cypress.config.ts` uses placeholder credentials). Consequently, automated Cypress multi-user E2E specs remain **BLOCKED / NOT EXECUTED** until Cypress & seeded E2E test accounts are provisioned in CI.
