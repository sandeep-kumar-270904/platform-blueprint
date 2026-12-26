# StudentHub — Complete Project Inventory (Phase 0 Discovery)

**Inventory Date:** 2026-12-26  
**Working Directory:** `c:\Users\edhub\Desktop\Anti Gravity Projects\platform-blueprint`  
**Recalculated Directly From Disk** (vs. initial prompt figures)

---

## 1. Summary Inventory Counts

| Category | Initial Prompt Figure | Current Recalculated Count | Notes |
|---|---:|---:|---|
| Frontend Pages (`src/pages/**/*.{ts,tsx}`) | 164 | **164** | 163 routed in `src/App.tsx` + 1 layout file (`SettingsLayout.tsx`) |
| Frontend Routes (`src/App.tsx` `<Route>`) | — | **167** | 131 `<ProtectedRoute>`, 36 public routes; 21 `/admin*` routes; 0 missing target files |
| Frontend Components (`src/components/**/*.{ts,tsx}`) | 348 | **348** | 50 component files have 0 internal imports (`src/` grep) |
| Frontend Hooks (`src/hooks/**/*.{ts,tsx}`) | — | **65** | 6 hook files have 0 external imports |
| Frontend Services (`src/services/**/*.{ts,tsx}`) | — | **1** | `src/services/userStatsService.ts` |
| Frontend Tests (`src/**/*.test.{ts,tsx}`) | — | **8** | 7 in `src/tests/`, 1 in `src/components/notifications/` |
| Cypress E2E Files (`cypress/**/*.{ts,js}`) | — | **3** | `innovation-dashboard.cy.ts`, `commands.ts`, `e2e.ts` |
| Backend Route Files (`backend/routes/**/*.js`) | 167 | **167** | 148 mounted (incl. aliased/shared), 21 unmounted |
| Backend `app.use()` Mounts (`backend/server.js`) | — | **172** | 170 `/api` or `/uploads` entries; 20 duplicate/shared mount paths |
| Backend Controllers (`backend/controllers/**/*.js`) | 53 | **53** | 2 empty/stub (`complianceController.js`, `scholarshipCircleController.js`); 4 unreferenced |
| Backend Services (`backend/services/**/*.js`) | 35 | **35** | 0 tiny stubs; 8 unreferenced outside services |
| Backend Models (`backend/models/**/*.js`) | 268 | **268** | 7 unreferenced in non-test backend code |
| Backend Middleware (`backend/middleware/**/*.js`) | — | **9** | `admin`, `auth`, `captcha`, `checkSuspended`, `isNotBanned`, `rateLimiter`, `roleAuth`, `sanitize`, `uploadRepairPhoto` |
| Backend Jobs & Workers | — | **11 jobs + 2 workers** | `backend/jobs/` (11) + `backend/workers/` (2) |
| Backend Sockets (`backend/sockets/*.js`) | — | **5** | `gdLiveSessions`, `liveSessions`, `skillCircleChat`, `socketSecurity`, `teamChat` |
| Backend Test Suites (`backend/tests/*.js`) | — | **8** | 17 Jest tests total |
| Total Backend JS Files (`backend/**/*.js`, excl. `node_modules`) | 585 | **585** | Clean CommonJS tree; 0 circular `require()` cycles detected |
| Documentation Markdown Files (`docs/**/*.md` + root `*.md`) | — | **65 docs + 2 root** | Includes 13 architecture docs, prior `docs/audit/` (2026-12-20), `docs/design/` reports |

---

## 2. Package Manifests, Build Scripts & Test Configuration

### 2.1 Root / Frontend (`package.json`)
- **Type:** ESM (`"type": "module"`)
- **Scripts:**
  - `dev`: `concurrently -k -n "API,WEB" -c "cyan,green" "cd backend && npm start" "vite"`
  - `dev:web`: `vite` (port `8080`, proxies `/api` and `/socket.io` -> `http://localhost:5000`)
  - `dev:api`: `cd backend && npm run dev` (`nodemon server.js`)
  - `build`: `vite build` (outputs `dist/` + PWA `dist/sw.js`)
  - `build:dev`: `vite build --mode development`
  - `lint`: `eslint .` (`eslint.config.js`)
  - `test`: `vitest run` (`vitest.config.ts`)
  - `preview`: `vite preview`
  - `start:all`: `concurrently "npm run dev:web" "cd backend && npm start"`

### 2.2 Backend (`backend/package.json`)
- **Type:** CommonJS (`"type": "commonjs"`)
- **Scripts:**
  - `start`: `node server.js`
  - `dev`: `nodemon server.js`
  - `seed:quizzes`: `node scripts/quizSeed.js`
  - `test`: `jest --passWithNoTests`

### 2.3 Phase 0 Verification Baseline (Observed Tool Outputs — Pre-Repair)

| Check | Command | Status | Observed Result |
|---|---|---|---|
| App TypeScript check | `npx tsc -p tsconfig.app.json --noEmit` | **FAIL** | **244** TypeScript errors (masked by root `tsconfig.json` project-ref setup and `vite build` esbuild transpilation) |
| ESLint check | `npm run lint` | **FAIL** (Exit 1) | **129 problems** (**14 errors**, **115 warnings**) |
| Frontend Unit Tests | `npm run test` | **PASS** | `8` test files passed, `35` tests passed (`vitest run`) |
| Frontend Production Build | `npm run build` | **PASS** | `4,763` modules built cleanly + PWA `dist/sw.js` (`259` precache entries) |
| Backend Tests | `cd backend && npm test` | **PASS** | `8` test suites passed, `17` tests passed (`jest` + `supertest` + `mongodb-memory-server`) |
| E2E Cypress | `cypress/e2e/innovation-dashboard.cy.ts` | **NOT RUN (Phase 0)** | 1 E2E spec present; requires live seeded DB + running servers |

---

## 3. Unrouted, Unmounted, Duplicate & Orphaned Modules

### 3.1 Frontend Unrouted Pages (`src/pages/`)
- `src/pages/SettingsLayout.tsx` — helper layout wrapper inside `pages/` rather than `components/layout/`. (All 163 other page files are mapped in `src/App.tsx`.)

### 3.2 Unmounted Backend Route Files (`21` files in `backend/routes/`)
| Route File | Endpoints | Paired Consumer / Status Notes |
|---|---:|---|
| `admin/resumes.js` | 1 (`GET /stats`) | Unmounted; `/api/admin/resumes` mounts `adminResumes.js` twice instead |
| `adminNews.js` | 2 (`GET /analytics`, `GET /quota`) | Unmounted |
| `adminQuizModeration.js` | 5 (`GET /flagged`, `POST /attempts/:id/clear`, ...) | Unmounted (`AdminQuizModeration` page was previously removed from `src/pages`) |
| `certifications.js` | 6 (`GET /`, `POST /`, `PUT /:id`, `DELETE /:id`, ...) | **Active UI orphan**: `CertificationWallet.tsx` calls `/api/certifications` |
| `dataSources.js` | 4 (`POST /`, `PATCH /:id`, `GET /`, `POST /:id/trigger-sync-now`) | Intentionally unmounted (`apiSyncService.js` security concerns) |
| `developerApi.js` | 4 (`POST /token`, `GET /tokens`, `PUT /token/:id/revoke`, `GET /public/resume-data`) | **Active UI orphan**: routed `DeveloperSettings.tsx` calls `/api/dev/*` |
| `institutionAdmin.js` | 1 (`GET /dashboard/stats`) | Unmounted |
| `payments.js` | 3 (`POST /create-checkout-session`, `/mock-success`, `/purchase-quiz`) | **SH-013**: Contains mock payment & entitlement grant logic; unmounted |
| `push.js` | 3 (`POST /subscribe`, `/unsubscribe`, `/test`) | **Active UI orphan**: routed `NotificationSettings.tsx` calls `/api/push/subscribe` |
| `quizAssignments.js` | 2 (`POST /`, `GET /roster/:rosterId`) | Paired with `classes.js` (note: `classes.js` IS mounted at `/api/classes`, `quizAssignments.js` is not) |
| `quizCollections.js` | 4 | Unmounted |
| `quizComments.js` | 3 | Unmounted |
| `quizSeries.js` | 2 | Unmounted |
| `recommendations.js` | 8 | **Active UI orphan**: `RecommendationManager.tsx` & routed `PublicRecommendationForm.tsx` call `/api/recommendations/*` |
| `reviews.js` | 3 | **Active UI orphan**: `ReviewFormDialog.tsx`, `MyActivity.tsx`, `CollegeDetail.tsx` call `/api/reviews` |
| `roommateAnalytics.js` | 2 | Unmounted |
| `roommateCalendar.js` | 4 | Unmounted |
| `scholarshipTrust.js` | 2 (duplicate `GET /:id/community-trust`) | Unmounted |
| `successStories.js` | 7 | **Active UI orphan**: routed `SuccessStoriesPage.tsx` calls `/api/success-stories/public` |
| `syllabus.js` | 3 | Unmounted |
| `workshops.js` | 5 | **Active UI orphan**: routed `ResumeWorkshops.tsx` & `WorkshopSession.tsx` call `/api/workshops` |

### 3.3 Duplicate / Shared Mount Paths in `backend/server.js` (`20` paths — `SH-008`)
- Duplicate identical router mounts (17): `/api/webhooks` (L527 raw body & L657 post-JSON), `/uploads` (L559 & L814), `/api/auth` (L624 w/ `authLimiter` & L649 without!), `/api/room-rentals` (L634 & L793), `/api/users` (L650 & L747), `/api/notifications` (L651 & L749), `/api/quizzes` (L656 & L689), `/api/salary` (L658 & L720), `/api/companies` (L667 & L754), `/api/insights` (L668 & L757), `/api/assessments` (L669 & L755), `/api/admin` (L671 & L706), `/api/interviews` (L672 & L684), `/api/negotiation` (L673 & L685), `/api/portfolios` (L674 & L686), `/api/resume-feedback` (L675 & L687; plus `/api/feedback` at L633), `/api/cover-letters` (L676 & L688), `/api/mentors` (L680 & L753), `/api/admin/resumes` (L744 & L760).
- Intentional multi-router shared prefix (1): `/api/scholarships` mounts both `scholarships.js` (L683) and `providerFeedback.js` (L790).
- Dual alias mounts: `adminMentorsOverview.js` (`/api/admin/mentors` & `/api/admin/mentors-overview`), `adminTeamModeration.js` (`/api/admin/team-moderation` & `/api/admin/team-hunt`).

### 3.4 Stub / Orphaned Backend Controllers, Services & Models
- **Empty/Stub Controllers (`SH-009`)**:
  - `backend/controllers/complianceController.js` (2 lines: `getAtRisk` empty body)
  - `backend/controllers/scholarshipCircleController.js` (2 lines: `getSharedCalendar` empty body)
- **Unreferenced Controllers (`4`)**: `buddyController.js`, `complianceController.js`, `essayController.js`, `scholarshipCircleController.js` (note: `buddyController` / `complianceController` / `scholarshipCircleController` should be checked against dynamic or partial imports in Phase 1).
- **Unreferenced Services (`8`)**: `applicationService.js`, `claudeService.js`, `eventNormalizer.js`, `jobNotifications.js`, `newsFetcherService.js` *(Note: `server.js` runs RSS/news cron — verify if imported dynamically via `services/...` or `news.js`)*, `providers/DevToProvider.js`, `quizIntegrationService.js`, `teamIntegrationService.js`.
- **Unreferenced Models (`7` outside tests)**: `ApplicantFeedback.js`, `ClassroomTransaction.js`, `DailyChallenge.js`, `FundingResource.js`, `JobInvite.js`, `ScholarshipTemplate.js`, `SubmitterTrustProfile.js`.

### 3.5 Orphaned Frontend Hooks (`6`) & Unimported Components (`50`)
- **Unimported Hooks (`6`)**: `useEssays.ts`, `useIsOnline.ts`, `useLearningSessions.ts`, `useOfflineSync.ts`, `useScholarshipCircles.ts`, `useScholarships.ts`.
- **Unimported Components (`50`)**: Includes leftover animation/auth experiments (`HeroOrbit.tsx`, `BookTransition.tsx`, `IntroSequence.tsx`), unused dashboard widgets (`CommunityDashboardWidget.tsx`, `PlacementPrepWidget.tsx`, `RepairDashboardWidget.tsx`, `RoommatesDashboardWidget.tsx`, `StudyGroupsDashboardWidget.tsx`, `ThisWeekStrip.tsx`, etc.), unused placement resume components (`ATSScoreChecker.tsx`, `CompanyResumeTips.tsx`, `ResumeManager.tsx`), unused UI primitives (`drawer.tsx`, `context-menu.tsx`, etc.), and test artifact `NotificationBell.test.tsx`.
