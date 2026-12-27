# StudentHub — Complete Test Strategy (Phase 7)

| Test Layer | Tooling | Target Modules & Ownership | Execution Mode |
|---|---|---|---|
| **Static & Syntax** | `node --check`, `eslint .`, `vite build`, `tsc` | All `593` backend `.js` files + `src/` TSX/TS (`tsc` tracked under `PH0-001`) | Local & CI |
| **Backend Unit & API Integration** | `jest` (`--runInBand --coverage`), `supertest`, `mongodb-memory-server` | `auth`, `events`, `teams`, `resumes`, `reservations`, `classrooms`, `qa`, `creators`, `community`, `webhooks`, `subscriptions`, `mentors`, `push`, `ai*`, `colleges`, `calendar`, `admin*`, `urlSafety`, `regexSafety`, `emailService`, `geminiService`, `claudeService`, `videoService`, `notificationService`, `apiSyncService` | Isolated in-memory MongoDB (`NODE_ENV=test`) |
| **Frontend Component & Integration** | `vitest`, `@testing-library/react`, `jsdom` | `ProtectedRoute`, `Events`, `QnAFeed`, `QuestionDetail`, `DailyHacks`, `AlumniKnowledgePage`, `RoommateConnectionsView`, `VirtualClassroom`, `DashboardOverview`, `NotificationBell`, `Auth`, `MenteeSubscription` | Deterministic `vi.stubGlobal` / API mocks |
| **Concurrency, Fuzz, Race & Reliability** | `jest` + `supertest` (`qaReliabilityLoad.test.js`, `phase6Integrations.test.js`) | Parallel seat booking races, concurrent Stripe webhook `event.id` races, double-cancellation state guards, malformed JSON recovery, ReDoS/NoSQL operator fuzzing, unconfigured SaaS failure injection | Isolated (`0` prod writes) |
| **Live End-to-End & Responsive UI** | Chromium Playwright Browser Verifier | Desktop `1280x800` & Mobile `390x844` across `/`, `/auth` sign-up, `/dashboard`, `/notes`, `/events`, `/mentors`, `/team-hunt`, `/notifications` -> `/settings/notifications`, `/admin` RBAC | Local dev `:8080` + `:5000` |
| **Synthetic HTTP Burst Benchmark** | Node `fetch` load harness | Normal (`10x5`), Peak (`25x4`), Stress (`80x2`), Spike (`100x2`), Recovery (`10x3`) | Local dev `:5000` |
