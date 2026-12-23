# Career & Placement User Journeys (Phase 5)

## End-to-End Student Preparation Flow

1. **Workspace Discovery (`/placement` & `/placement/dashboard`)**
   - Student enters **Placement Preparation Hub** (`/placement`), inspects live counts for DSA progress, company guides, and available mentors, and launches **Command Center** (`/placement/dashboard`) or **Career Path** (`/career-path`).
   - On `/placement/dashboard`, new users complete or skip `PlacementOnboardingWizard`, view live readiness, streak heatmap, target companies, focus areas, leaderboards, doubt solving, schedule, and referrals.
   - If any backend endpoint fails or is uninitialized, explicit `ErrorState` / `EmptyState` guidance points directly to actionable next modules.

2. **Target Goal Alignment (`/career-path`)**
   - Student sets or edits a target role via `POST /api/career/goal` (`CareerPath.tsx`).
   - Once set, matched alumni mentors connect via `/alumni/connections` and opportunity prompts navigate cleanly to `/jobs`.

3. **Technical & Assessment Practice (`/placement/dsa`, `/placement/interview-prep`, `/assessments`, `/placement/oa/simulate/:id`)**
   - Student filters DSA problems by difficulty, topic, and company (`useDSA`), toggles completion (`useToggleSolve`), or resets progress via `ConfirmationDialog`.
   - Student opens a Company Interview Guide (`/placement/interview-prep/:id`) to track technical questions, HR tips, peer debriefs, referrals, and Online Assessments.
   - For coding sections where `/api/oa` reports `executionCapability.available === false`, both `OASimulator` and `OAResults` explicitly communicate **Draft Only — Execution Unavailable** rather than inventing scores.

4. **Mock Interviews & Peer Communication (`/placement/mock-interviews`, `/placement/group-discussion`, `/placement/resources`, `/placement/search`)**
   - Student searches mentors, switches between `Find a Mentor` and `My Bookings`, books/cancels 60-minute slots via `BookingFlow` + `ConfirmationDialog` (`/api/interviews/*`).
   - Student practices group discussion topics (`/placement/group-discussion`), downloads or uploads shared prep PDFs (`/placement/resources`), and executes live cross-module search (`/placement/search` -> `GET /api/placement-search?q=...`).

5. **Resume, Portfolio & Insights (`/resume-builder`, `/resume-builder/editor/:id`, `/resume-builder/portfolio`, `/portfolio/:slug`, `/resume-builder/feedback`, `/resume-builder/insights`)**
   - Student creates, duplicates, sets default, tailors (`POST /api/resumes/:id/tailor`), rebuilds for urgent targets (`POST /api/resumes/:id/panic-rebuild`), or deletes resumes via `ConfirmationDialog`.
   - Student manages cover letters (`/resume-builder/cover-letter/:id`), submits or claims open resume feedback requests (`/resume-builder/feedback` -> `/api/resume-feedback/*`), publishes a resume-synced public portfolio (`/resume-builder/portfolio` -> `/portfolio/:slug`), and inspects ATS score progression & role benchmarks (`/resume-builder/insights`).

6. **Disconnected / Unbacked Paths Clearly Communicated**
   - **Jobs Portal (`/jobs`)**: Renders honest unavailable notice (`404` on `/api/jobs`) with direct CTAs to `/career-path` and `/resume-builder`.
   - **Job Campaigns (`/resume-builder/campaigns`) & Peer Benchmarking (`/resume-builder/benchmarking`)**: Surface honest backend unavailability states rather than hardcoded mock stats.
   - **Certifications Wallet (`CertificationWallet`)**: Surfaces `/api/certifications` unavailability notice and guides students to `/assessments`.
   - **College Application Tracker (`/tracker`)**: Clearly titled **College Application Tracker** so higher-ed admissions pipelines are distinct from Career campaigns.
