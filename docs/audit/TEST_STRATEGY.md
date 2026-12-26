# StudentHub — Complete Test Strategy (Phase 7)

| Test Layer | Tooling | Target Modules & Ownership | Execution Mode |
|---|---|---|---|
| **Static & Syntax** | `node --check`, `eslint .`, `vite build`, `tsc` | All `590` backend JS files + `src/` TSX/TS (`tsc` tracked separately under `PH0-001`) | Local & CI |
| **Backend Unit & API Integration** | `jest` (`--runInBand`), `supertest`, `mongodb-memory-server` | `auth`, `events`, `teams`, `resumes`, `reservations`, `classrooms`, `qa`, `creators`, `community`, `webhooks`, `admin*`, `urlSafety`, `regexSafety`, `emailService` | Isolated in-memory MongoDB (`NODE_ENV=test`) |
| **Frontend Component & Integration** | `vitest`, `@testing-library/react`, `jsdom` | `ProtectedRoute`, `Events`, `QnAFeed`, `QuestionDetail`, `DailyHacks`, `AlumniKnowledgePage`, `RoommateConnectionsView`, `VirtualClassroom`, `DashboardOverview`, `NotificationBell`, `Auth` | Deterministic `vi.stubGlobal` / API mocks |
| **Concurrency, Fuzz & Reliability** | `jest` + `supertest` + `child_process` (`qaReliabilityLoad.test.js`) | Parallel seat booking races, malformed JSON recovery, ReDoS/NoSQL operator fuzzing, `sanitizeMiddleware` Node execution, unconfigured `emailService` | Isolated (`0` prod writes) |
| **Live Browser & Responsive UI** | Chromium Playwright agent | Desktop `1280x800` & Mobile `390x844` across `/`, `/admin` -> `/auth`, `/auth` | Local dev `:8080` + `:5000` |
| **Synthetic HTTP Burst Benchmark** | Node `fetch` load harness | Read endpoints under Normal (`10x3`), Peak (`25x4`), Spike (`60x2`) | Local dev `:5000` |
