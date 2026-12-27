<div align="center">

# StudentHub

### Modular Full-Stack Campus & Career Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Mongoose](https://img.shields.io/badge/Mongoose-9.x-880000?style=for-the-badge&logo=mongoose&logoColor=white)](https://mongoosejs.com/)
[![Socket.io](https://img.shields.io/badge/Socket.io-4.x-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-AI-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

[Live Demo](https://platform-blueprint.vercel.app/) · [Repository](https://github.com/sandeep-kumar-270904/platform-blueprint) · [Project Walkthrough & Maintainer Guide](./PROJECT_GUIDE.md) · [Deployment Guide](./DEPLOYMENT_GUIDE.md)

</div>

---

## 1. Project Title
**StudentHub** (`platform-blueprint`)

## 2. One-Sentence Description
StudentHub is a modular full-stack web application that brings university event discovery, hackathon team matchmaking, AI-powered placement preparation, verified campus housing and repair services, and real-time virtual classrooms into one unified platform.

## 3. Live Demo
- **Web Application**: [https://platform-blueprint.vercel.app/](https://platform-blueprint.vercel.app/)
- **Source Code**: [https://github.com/sandeep-kumar-270904/platform-blueprint](https://github.com/sandeep-kumar-270904/platform-blueprint)
- **What You Can Explore**: Browse campus events, community feeds, study resources, and housing listings right away, or sign in (local auth or Google / GitHub / LinkedIn OAuth) to test AI resume scoring, team applications, and live Socket.IO rooms.

## 4. Screenshots

<div align="center">
  <img src="./docs/screenshots/landing.png" width="48%" alt="StudentHub Landing Page" />
  <img src="./docs/screenshots/dashboard.png" width="48%" alt="Main Student Dashboard" />
  <img src="./docs/screenshots/community.png" width="48%" alt="Global Community Feed" />
  <img src="./docs/screenshots/team-hunt.png" width="48%" alt="Team Matchmaking" />
</div>

## 5. Problem
University students navigate disconnected tools across their academic, career, and campus life:
- **Platform Fragmentation**: Events, hackathon team chats, study notes, placement prep, and hostel listings live in separate, noisy channels.
- **Team Discovery Friction**: Finding hackathon or project teammates with complementary skills and availability mostly depends on ad-hoc group chats.
- **Career Preparation Gaps**: Students often apply to placement drives without ATS feedback on their resumes or structured mock interview practice.
- **Booking & Rental Conflicts**: Off-campus room searches and campus repair bookings suffer from unverified listings and double-booking race conditions during peak demand.

## 6. Solution
StudentHub unifies these workflows in a single React + Express + MongoDB platform:
- **Skill-Based Team Hunt**: Helps students discover, filter, and apply to hackathon and project teams based on skill overlap and open roles.
- **Gemini-Powered Career Prep**: Scores resumes against target job descriptions, surfaces missing keywords and quantified impact gaps, and supports mock interviews and DSA/company prep.
- **Real-Time Classrooms & Quizzes**: Uses Socket.IO and Jitsi integration for live virtual classrooms, synchronized whiteboards, group discussion rooms, and quiz buzzers.
- **Verified Campus Services**: Combines hostel/roommate matching with concurrency-safe repair slot reservations backed by MongoDB unique partial indexes.

## 7. Key Features
- **People, Connections & 1:1 Direct Messaging**: Student discovery (`/people`), connection requests, 1:1 Socket.IO direct messaging (`/messages`), tokenized friend & community/study-group invitations (`/invite/:token`), privacy controls, and notification preferences.
- **Communities, Spaces & Collaborative Workspaces**: Subject communities (`/communities`, `/communities/:idOrSlug`) with role-gated spaces (`announcements`, `general`, `qa`, `resources`, `showcase`, `events`), threaded discussions with `@mentions`, Q&A accepted answers, curated resources, linked live sessions, and moderator audit logs.
- **Unified Command Center Dashboard**: Single dashboard aggregating learning stats, peer suggestions, direct chats, study groups, community discussions, open Q&A, schedule calendar, and cross-module activity feed.
- **Events, Hackathons & Team Matchmaking**: Multi-step event creation with admin moderation, waitlist/registration flows, and skill-matched team discovery (`Team Hunt`).
- **Real-Time Virtual Classrooms & Tournaments**: Live Socket.IO rooms for interactive whiteboards, quiz buzzers, team messaging, and free Jitsi-backed virtual classrooms.
- **AI Career & Placement Suite**: Gemini-backed ATS resume scoring, learning path generation, offer analysis, and DSA/Company Prep tracking.
- **Concurrency-Safe Service Reservations & Living**: Atomic MongoDB slot holds (`RepairSlotHold`) with background expiration cleanup (`slotExpirationWorker`), verified college/hostel reviews, roommate matching, and Stripe webhook flows.

## 8. Architecture

### 8.1 High-Level Design (HLD)

```mermaid
graph TB
    subgraph Client_Tier ["Client Presentation Layer (React 18 + Vite)"]
        SPA["168 Page Views / 349 Components SPA"]
        State["TanStack React Query + Auth Context + i18next"]
        PWA["Vite PWA Service Worker"]
    end

    subgraph Ingress_Tier ["Edge & API Gateway"]
        Vercel["Vercel Edge CDN (SPA Routing)"]
        Security["CORS Allowlist + Express Rate Limiter + DOMPurify Sanitizer"]
    end

    subgraph Service_Tier ["Application & Real-Time Engine (Express 5 + Node.js)"]
        API["170 Express Route Modules"]
        Services["37 Domain & Integration Services"]
        AuthSvc["JWT + Passport OAuth + Role Guards"]
        SocketServer["Socket.IO Real-Time Server"]
        Workers["Background Cron & Expiration Workers"]
    end

    subgraph AI_Tier ["Generative Intelligence"]
        Gemini["Google Gemini (2.5 Flash / 1.5 Flash / Pro)"]
        RetryQuota["Exponential Backoff + Daily Usage Cap (50/day)"]
    end

    subgraph Data_Tier ["Persistence Layer"]
        Mongoose["Mongoose 9 ODM (277 Models)"]
        MongoDB[("MongoDB Atlas")]
    end

    Client_Tier -->|HTTPS / REST| Ingress_Tier
    Ingress_Tier --> Security
    Security --> API
    Client_Tier <-->|WSS / WebSockets| SocketServer
    API --> AuthSvc
    API --> Services
    Services --> RetryQuota
    RetryQuota --> Gemini
    Services --> Mongoose
    API --> Mongoose
    SocketServer <--> Mongoose
    Workers --> Mongoose
    Mongoose --> MongoDB
```

### 8.2 Low-Level Design (LLD): Layered Request Pipeline

```mermaid
graph LR
    R["Express Router (backend/routes/)"] --> M["Middleware: Rate Limit, DOMPurify Sanitize, JWT & requireRole"]
    M --> C["Controllers (backend/controllers/)"]
    C --> S["Services (backend/services/)"]
    S --> D["Mongoose Models & Indexes (backend/models/)"]
    D --> DB[("MongoDB Atlas")]
```

- **Routes (`backend/routes/`)**: 170 modular route files mapping REST endpoints, upload handling (`multer`), and webhook raw-body parsing (`/api/webhooks`).
- **Middleware (`backend/middleware/`)**: Request rate limiting (`authLimiter`, `globalLimiter`), recursive DOMPurify input sanitization (`sanitize.js`), JWT verification, and role-based guards (`roleAuth.js`).
- **Controllers & Services (`backend/controllers/`, `backend/services/`)**: Domain logic across 37 service modules covering Gemini AI orchestration, community RBAC permissions (`communityPermissionService`), social privacy, review fraud checks, college review aggregation, notifications, and gamification.
- **Mongoose Models (`backend/models/`)**: 277 schema definitions enforcing validation rules, enums, compound indexes, and MongoDB relationship references.

### 8.3 AI & Resume Scoring Pipeline

```mermaid
flowchart TD
    Input["Structured Resume JSON + Optional Job Description"] --> Quota["Track Per-User Daily Quota (GeminiUsage <= 50/day)"]
    Quota --> KeyCheck{"GEMINI_API_KEY configured?"}
    KeyCheck -->|No| Mock["Deterministic Dev/Mock ATS Fallback"]
    KeyCheck -->|Yes| Retry["withRetry(): Exponential Backoff (up to 3 retries on 429/5xx)"]
    Retry --> Model["Gemini Model (gemini-1.5-flash / gemini-2.5-flash / gemini-pro)"]
    Model --> Parse["JSON Output Extraction & Field Validation"]
    Parse --> Result["Return Overall Score, Category Breakdown, Missing Keywords & Tips"]
```

**ATS Evaluation Dimensions:**
- **Keyword Relevance & JD Match**: Compares structured resume skills/experience against target job descriptions and surfaces `missingKeywords` and match percentage.
- **Quantified Impact**: Checks experience bullets for measurable outcomes and action-verb strength.
- **Completeness & Formatting**: Evaluates section coverage, summary clarity, and structural readiness with severity-tagged (`high` / `medium` / `low`) recommendations.

### 8.4 Concurrency-Safe Slot Hold Flow (`RepairSlotHold`)

```mermaid
flowchart TD
    User(["User Requests Repair Slot"]) --> API["POST /api/repair/hold-slot"]
    API --> HoldInsert["Insert RepairSlotHold (status: 'held', expiresAt)"]
    HoldInsert --> UniqueIdx{"Unique Partial Index Check\n(providerId + date + time\nwhere status in ['held', 'confirmed'])"}
    UniqueIdx -->|Duplicate Key Error| Reject["409 Conflict: Slot Already Held or Booked"]
    UniqueIdx -->|Success| Held["200 OK: Slot Temporarily Held"]
    Held --> Outcome{"Confirmed Before expiresAt?"}
    Outcome -->|Yes| Confirm["Update status -> 'confirmed'"]
    Outcome -->|No / Abandoned| Worker["slotExpirationWorker releases expired 'held' records"]
```

### 8.5 Database Design & Core Relationships

```mermaid
erDiagram
    USER ||--o{ EVENT : "hosts / attends"
    USER ||--o{ TEAM : "creates / joins"
    USER ||--o{ RESUME : "owns"
    USER ||--o{ SCHOLARSHIP_APPLICATION : "submits"
    USER ||--o{ ROOM_RENTAL : "lists / rents"
    USER ||--o{ REPAIR_REQUEST : "books"
    USER ||--o{ QUIZ_ATTEMPT : "takes"

    EVENT ||--o{ EVENT_REGISTRATION : "has"
    EVENT ||--o{ TEAM : "participates_in"
    TEAM ||--o{ TEAM_APPLICATION : "receives"
    RESUME ||--o{ ATS_ANALYSIS_RESULT : "generates"
    SCHOLARSHIP ||--o{ SCHOLARSHIP_APPLICATION : "receives"
    REPAIR_PROVIDER ||--o{ REPAIR_SLOT_HOLD : "holds"
```

**Key Indexing Patterns in Mongoose Schemas:**
- **Unique Partial Index**: `RepairSlotHold` (`{ providerId: 1, date: 1, time: 1 }` with `partialFilterExpression: { status: { $in: ['held', 'confirmed'] } }`) prevents double-bookings atomically at the database layer.
- **Unique & Sparse Constraints**: `User` (`email` unique, `username` unique + sparse) supports both local and OAuth onboarding.
- **Query & Aggregation Indexes**: Domain models index status, timestamps, and foreign keys (`providerId`, `userId`, `eventId`, `collegeId`) for leaderboard, analytics, and feed aggregations.

### 8.6 Real-Time & Background Workers
- **Socket.IO Engine**: Handles real-time quiz sessions, classroom events, notifications, and group chat messaging attached to Express via `app.set('io', io)`.
- **Background Jobs (`backend/jobs/`, `backend/workers/`)**: Runs `classroomCron`, `studyGroupCron`, `roommateDigestCron`, `fraudDetectionJob`, `learningResourceCron`, `slotExpirationWorker`, `quoteExpirationWorker`, and hourly event/mentor reminder and notification-cleanup tasks.

## 9. Tech Stack

| Layer | Technologies | Role in Codebase |
|:---|:---|:---|
| **Frontend UI** | React 18.3, TypeScript 5.8, Vite 5.4 | Component SPA (`168` pages, `349` components), fast Vite bundling, PWA support (`vite-plugin-pwa`) |
| **Styling & Components** | Tailwind CSS 3.4, Radix UI, Shadcn UI, Recharts, Leaflet | Accessible primitives, responsive dashboards, charts, and campus maps |
| **Client State & i18n** | TanStack React Query 5, React Router 6, i18next | Server-state caching, routing, and English/Telugu (`en`/`te`) localization |
| **Backend Runtime** | Node.js, Express 5.2 | REST API gateway (`170` route modules, `37` services) |
| **Database & ODM** | MongoDB Atlas, Mongoose 9.7 | Persistence across `277` schemas, aggregation pipelines, and partial unique indexes |
| **Real-Time & Video** | Socket.IO 4.8, Jitsi React SDK | Low-latency rooms, quiz buzzers, notifications, and video classrooms |
| **AI & Payments** | Google Generative AI (`@google/generative-ai`), Stripe | ATS resume scoring, AI learning paths, and verified webhook payments |
| **Security & Auth** | JWT, bcryptjs, Passport (Google/GitHub/LinkedIn), DOMPurify, Rate Limit, Turnstile | Multi-provider auth, sanitization, bot protection, and endpoint rate limits |
| **Testing & CI** | Jest 30, Supertest, Vitest 4, Cypress, GitHub Actions | Unit/integration API tests, component tests, E2E specs, and CI checks |

## 10. Engineering Decisions
- **Mongoose ODM + MongoDB**: Chosen because campus entities (events, hackathons, resumes, study rooms, and 260+ domain sub-collections) vary in nested attributes while still benefiting from Mongoose schema validation, enums, hooks, and partial indexes.
- **Database-Enforced Partial Unique Index for Slot Holds**: Instead of relying on in-memory locks or check-then-insert race conditions, `RepairSlotHold` delegates uniqueness of active `held`/`confirmed` slots to MongoDB's unique partial index and cleans up expired holds via `slotExpirationWorker`.
- **Decoupled Frontend & Persistent Backend Hosting**: Because the backend runs long-lived Socket.IO connections and background cron workers, the SPA is configured for Vercel (`vercel.json`) while the Express server targets persistent Node hosting (e.g., Render).
- **Resilient AI Wrapper with Quota & Fallback**: `GeminiService` isolates third-party LLM calls behind exponential backoff retries (`withRetry`), per-user daily quotas (`GeminiUsage`), and a built-in mock fallback so local development works even without a paid API key.
- **Raw-Body Webhook Isolation**: `server.js` mounts `/api/webhooks` before `express.json()` so Stripe webhook signature verification receives the exact unmodified payload.

## 11. Setup

### Prerequisites
- Node.js `v20.x` or higher
- npm `v10.x` or higher
- MongoDB connection string (MongoDB Atlas or local `mongod`)

### Local Installation & Startup
```bash
# 1. Clone the repository
git clone https://github.com/sandeep-kumar-270904/platform-blueprint.git
cd platform-blueprint

# 2. Install frontend/root dependencies
npm install

# 3. Install backend dependencies
cd backend && npm install && cd ..

# 4. Configure backend/.env (see Environment Variables below)
cp backend/.env.example backend/.env

# 5. Start both Vite frontend (:8080) and Express backend (:5000)
npm run dev
```

- **Frontend URL**: `http://localhost:8080`
- **Backend API & Health Check**: `http://localhost:5000/api/health`
- **Full Walkthrough & Maintainer Handbook**: See [`PROJECT_GUIDE.md`](./PROJECT_GUIDE.md).

## 12. Environment Variables

### Backend (`backend/.env` — see [`backend/.env.example`](./backend/.env.example))
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/database?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_jwt_key
JWT_REFRESH_SECRET=your_refresh_secret_key
SESSION_SECRET=your_session_secret
FRONTEND_URL=http://localhost:8080
GEMINI_API_KEY=your_gemini_api_key_here
```

### Frontend (optional `.env` in root for production/custom backend)
> Set `VITE_API_URL` as the **origin only** (no trailing `/api` or `/`), because client API calls already prepend `/api/...`.
```env
VITE_API_URL=https://your-backend-service.onrender.com
```

## 13. Testing
Automated test suites (`16` backend Jest suites / `66` tests and `13` frontend Vitest suites / `55` tests) and CI configuration live in:

```text
platform-blueprint/
├── backend/tests/
│   ├── auth.test.js                    # Authentication, tokens & session security
│   ├── classrooms.test.js              # Virtual classroom permissions & flows
│   ├── events.test.js                  # Event listing & lifecycle tests
│   ├── phase1Ecosystem.test.js         # People, connections, DMs & invites
│   ├── phase1Security.test.js          # Social privacy & negative security cases
│   ├── phase2Communities.test.js       # Communities, spaces, Q&A & moderation
│   ├── phase3BackendRepairs.test.js    # Backend hardening & concurrency checks
│   ├── phase4SecurityAudit.test.js     # Security controls & RBAC regression
│   ├── reservations.test.js            # Slot reservation checks
│   ├── resume.test.js                  # Resume & ATS endpoints
│   ├── teams.test.js                   # Team workflows
│   └── integration/                    # Phase 6 integrations & reliability tests
├── src/tests/
│   ├── auth.test.tsx                   # Frontend auth component tests
│   ├── careerPlacement.test.tsx        # Career & placement workflows
│   ├── componentSystem.test.tsx        # UI design system checks
│   ├── events.test.tsx                 # Frontend event UI tests
│   ├── phase1SocialEcosystem.test.tsx  # People, messaging, invites & notifications
│   ├── phase2Communities.test.tsx      # Communities, spaces, Q&A & search
│   ├── shellNavigation.test.tsx        # Navigation & Command Center dashboard
│   ├── virtualClassrooms.test.tsx      # Virtual classroom UI tests
│   └── xssSelfXssProtection.test.tsx   # DOMPurify & XSS guards
├── cypress/
│   └── e2e/innovation-dashboard.cy.ts
└── .github/workflows/ci.yml            # GitHub Actions CI workflow
```

**Running Tests & Full Build Verification Locally:**
```bash
# Single pre-push check (typecheck + lint + Vitest + backend syntax + Vite build + Jest)
npm run verify

# Or run individual gates:
npm run typecheck           # TypeScript strict check
npm run lint                # ESLint check
npm test                    # Frontend Vitest suite
npm run build               # Production Vite build + PWA service worker
cd backend && npm test      # Backend Jest + MongoMemoryServer suite
```

## 14. Deployment
See [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md) for the complete deployment checklist:
- **Frontend (Vercel)**: Configured via [`vercel.json`](./vercel.json) with SPA rewrites (`/(.*) -> /index.html`), build command `npm run build`, output directory `dist`, and `VITE_API_URL` pointing to the backend API.
- **Backend (Render / Persistent Node Host)**: Deployed from the `backend/` root directory (`npm install` / `npm start`) so Socket.IO WebSockets and background workers remain active.
- **Database (MongoDB Atlas)**: Managed cluster with `MONGO_URI` and network access configured for the backend host.

## 15. Security
Security measures implemented across [`backend/server.js`](./backend/server.js) and middleware include:
- **Rate Limiting**: `express-rate-limit` applies separate ceilings for `/api/auth` and `/api/settings` (`authLimiter`) vs. general API routes (`globalLimiter`).
- **Input Sanitization**: Recursive DOMPurify + JSDOM middleware ([`backend/middleware/sanitize.js`](./backend/middleware/sanitize.js)) sanitizes `req.body`, `req.query`, and `req.params`, alongside `sanitize-html` / `xss-clean`.
- **CORS Allowlist**: Production requests are restricted to `FRONTEND_URL`, while development restricts origins to localhost/local LAN patterns.
- **Authentication & Authorization**: `bcryptjs` password hashing, signed JWT verification, OAuth 2.0 via Passport, `express-session` cookie hardening in production, and role enforcement via `requireRole`.
- **Bot & Webhook Protection**: Cloudflare Turnstile integration on the frontend and raw-body verification on Stripe webhooks (`/api/webhooks`).

## 16. Limitations
- **In-Process Background Jobs & Workers**: Scheduled jobs and expiration workers run inside the Express Node process; horizontal scaling across multiple backend instances requires moving jobs to a dedicated queue (e.g., BullMQ + Redis) to avoid duplicate execution.
- **Single-Instance Socket.IO State**: Socket.IO rooms rely on single-node memory unless paired with `@socket.io/redis-adapter`.
- **External Service Dependencies**: Live AI scoring depends on `GEMINI_API_KEY` availability (falling back to deterministic output locally when omitted), email delivery depends on SMTP/Resend configuration, and live persistence requires reachable MongoDB.

## 17. Future Work
- **Distributed Real-Time & Job Queues**: Add Redis + `@socket.io/redis-adapter` and BullMQ for multi-instance backend scaling.
- **Live Browser E2E Coverage**: Expand Cypress/Playwright E2E tests covering full multi-user real-time classroom and community flows against staging databases.
- **Additional Compliance Hardening**: Ongoing periodic dependency patching (`npm audit`) and persistent object storage (S3/R2) for user uploads.

## 18. My Role

**Full-Stack Developer**

Designed and built the application end-to-end:
- **Frontend**: Implemented the React 18 + TypeScript + Tailwind/Shadcn UI experience across `168` pages and `349` components, localized UI (`en`/`te`), and PWA setup.
- **Backend & APIs**: Engineered the Express 5 REST API (`170` route modules, `37` service modules), JWT + OAuth 2.0 auth, community RBAC, and role-based access control.
- **Database Modeling**: Modeled `277` Mongoose schemas with compound, sparse, and partial unique indexes on MongoDB.
- **Real-Time & AI**: Built Socket.IO virtual classroom/community/messaging workflows and Gemini AI resume/career pipelines with retry and quota controls.
- **Quality & Deployment**: Established automated `mongodb-memory-server` Jest (`16` suites) and Vitest (`13` suites) pipelines, `npm run verify`, GitHub Actions CI, and decoupled Vercel + Render deployment guides.
