# StudentHub — Project Walkthrough, Build Safety & Maintenance Guide

This guide is designed so you can **explain StudentHub clearly** (in demos, interviews, or code reviews), **build & verify it without surprise build failures**, and **maintain or extend it cleanly**.

---

## 1. How to Explain StudentHub (Elevator Pitch -> Deep Dive)

### 30-Second Explanation
> **StudentHub** is a full-stack university ecosystem built with React 18, TypeScript, Express 5, MongoDB/Mongoose, WebRTC, and Socket.IO. Instead of scattering campus life across separate apps, students get one unified workspace covering **People & 1:1 Messaging**, **Subject Communities & Role-Gated Spaces**, **Free WebRTC & Jitsi Virtual Classrooms + Live Study Rooms**, **Hackathon Team Hunt**, **AI ATS Resume Prep (Google Gemini)**, **Welcome & Transactional Email Services**, and **Concurrency-Safe Campus Services**.

### Core Product Boundaries (Easy Interview Summary)
| Concept | Role in StudentHub | Key Implementation |
|---|---|---|
| **Community** | Subject/interest hub (`public`, `private`, or `unlisted`) with membership policy (`open`, `approval`, `invite_only`) and RBAC (`owner > admin > moderator > member`). | `Community`, `CommunityMembership` ([backend/routes/communities.js](backend/routes/communities.js)) |
| **Space** | Focused channel inside a community (`announcements`, `general`, `qa`, `resources`, `showcase`, `events`) with role/posting permissions. | `Space`, `communityPermissionService.js` |
| **Discussion / Q&A** | Threaded posts (`discussion`, `question`, `announcement`, `showcase`, `poll`) with `@mentions`, reactions, bookmarks, and accepted Q&A answers. | `CommunityPost`, `CommunityComment` |
| **Study Group** | Smaller peer group with shared learning goal, resources, and group sessions. | `StudyGroup`, `/study-groups` |
| **Team (Team Hunt)** | Project/hackathon squad recruiting members by skill match. | `Team`, `/team-hunt` |
| **Virtual Classroom & Study Room** | Pre-join camera/mic lobby, peer WebRTC mesh + screen share + Jitsi stage option, collaborative HTML5 Whiteboard, shared Markdown notes, waiting room admission, shared Pomodoro timer, chat/polls/Q&A/recap (`/classrooms`, `/study-rooms`, `/classroom/:id`). | `VirtualClassroom`, `useWebRTCRoom`, `PreJoinLobby`, `WhiteboardStage` |
| **Events & Campus Activity** | Multi-mode events (`in_person`, `online`, `hybrid`), Draft/Publish/Reschedule/Cancel workflows, host approval/waitlist queue, announcements, HMAC-SHA256 QR passes (`sh_evt.*`) & check-in console (`/events`, `/events/create`, `/events/:id/manage`). | `Event`, `EventRegistration`, `EventAttendance`, `eventAccessService.js` |
| **Unified Calendar & Reminders** | Single student schedule view (`Month`, `Week`, `Day`, `Agenda`) aggregating Events, Classrooms, Study Rooms, Study Group Sessions, Team Meetings & Private Personal Reminders + RFC 5545 `.ics` export (`/calendar`). | `PersonalReminder`, `/api/calendar/entries`, `/api/reminders`, `CalendarPage.tsx` |
| **Email Services** | StudentHub welcome email on signup/OAuth, verification + resend flow, invite emails, 15-min classroom & 24h/1h event reminders, job/connection alerts, and XSS-safe templates over SMTP, Resend API, or Gmail OAuth2/App Password. | `emailService.js`, `VerifyEmail.tsx`, `/api/admin/email-status` |
| **Opportunities & Placement Drives** | Student opportunity discovery, honest eligibility evaluation, ATS resume tracking, placement drive registration, round progression, and placement admin review/scheduling (`/opportunities`, `/placement/drives`, `/placement/admin/drives`, `/admin/career-opportunities`). | `Job`, `PlacementDrive`, `PlacementRegistration`, `opportunities.js`, `placementDrives.js` |
| **Learning Workspace** | Subject/course organization, study plans, learning goals, academic tasks, shared notes/resources, and progress tracking (`/learning`). | `StudyPlan`, `LearningGoal`, `AcademicTask`, `/api/learning` |
| **AI Assistant & Vault** | Context-aware Gemini / OpenAI-compatible chat, 14+ academic & career tools, document/PDF intelligence, and AES-256-GCM encrypted key vault (`/ai`). | `AIProviderConfig`, `AIUsageRecord`, `aiAssistant.js`, `aiUsageService.js` |
| **Governance & RBAC Admin** | 10-role / 23-permission RBAC governance, department-scoped admin isolation, user & institutional config, unified reporting/moderation center, targeted announcements with cron scheduler, immutable `GovernanceAuditLog`, live platform health, support/feedback management, deletion queue, and scoped global search (`/admin`). | `rbac.js`, `adminGovernance.js`, `GovernanceAuditLog`, `PlatformAnnouncement`, `announcementCron.js` |
| **Onboarding, Settings & Support** | 7-stage onboarding (`/onboarding`), central account/profile/privacy/security/preferences workspace (`/settings/*`), timezone-aware quiet hours & dashboard widget personalization, Help Center CMS (`/help`, `/help/:slug`), Support Tickets (`/support`, `/support/:id`), Product Feedback (`/feedback`), and 14-day self-service account deletion/cancellation (`/settings/account`). | `OnboardingFlow.tsx`, `SettingsLayout.tsx`, `HelpArticle`, `SupportTicket`, `ProductFeedback`, `settings.js`, `support.js`, `productFeedback.js` |
| **Production Reliability & Security (Phase 10)** | Centralized startup env/URI validation, `/health` & `/health/ready` `503` drain probes, NoSQL `$`/prototype-key stripping in Express 5 `req.query`/`req.body`, correlation `X-Request-Id` & normalized errors, PII-redacting logger, tracked background worker telemetry, and admin runtime/worker monitoring cards. | `env.js`, `sanitize.js`, `requestContext.js`, `errorHandler.js`, `jobTracker.js`, `GovernanceCampusCommsOpsPanel.tsx` |
| **People & Connections** | Student discovery, connection requests, mutual friends, 1:1 direct messages, and tokenized friend/group/community/classroom invites. | `Connection`, `DirectMessage`, `Invite` |

### Key Architecture Decisions You Should Highlight
1. **Decoupled Hosting (`Vercel` SPA + `Render` Stateful Node Backend):**  
   Static React UI deploys to Vercel's CDN ([`vercel.json`](vercel.json)), while Express + Socket.IO + background cron jobs stay alive on a persistent Node host (e.g., Render).
2. **Database-Level Concurrency Safety:**  
   Booking slots use a MongoDB **unique partial index** on `RepairSlotHold` (`{ providerId, date, time }` while `status` is `held` or `confirmed`) instead of fragile application-only checks, preventing double-bookings under concurrent requests.
3. **Resilient AI Pipeline:**  
   `GeminiService` wraps Google Gemini behind exponential backoff retries (`withRetry`), daily usage ceilings (`GeminiUsage`), and deterministic local fallbacks when API keys are omitted.
4. **Fail-Closed Production Secret Validation:**  
   [`backend/config/secrets.js`](backend/config/secrets.js) validates `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, and `ENCRYPTION_KEY` at boot so weak or missing secrets never silently run in production.
5. **Defense-in-Depth Security:**  
   DOMPurify/JSDOM input sanitization, strict HTTP/HTTPS URL protocol validation (blocking `javascript:` / `data:` URIs), `express-rate-limit` ceilings on auth/settings endpoints, raw-body verification on `/api/webhooks`, and permission-aware search & dashboard APIs.

---

## 2. Repository Structure at a Glance

```text
platform-blueprint/
├── src/                        # React 18 + TypeScript + Vite SPA
│   ├── components/             # 378 reusable UI & domain components
│   ├── config/navigation.ts    # Centralized role-aware navigation & routes
│   ├── hooks/                  # API hooks (useAuth, useCommandCenterData, usePhase1Social, usePhase2Communities, usePhase9Ux, ...)
│   ├── pages/                  # Route-level page modules
│   └── tests/                  # Vitest + React Testing Library suites (26 test files, 118 tests)
├── backend/                    # Express 5 + Mongoose 9 + MongoDB 7 + Socket.IO server
│   ├── config/secrets.js       # Production secret validation
│   ├── controllers/            # Domain request handlers
│   ├── jobs/ & workers/        # Cron reminders, announcement scheduler & slot/quote expiration cleanup
│   ├── middleware/             # auth, optionalAuth, rbac, sanitize, rate limiters
│   ├── models/                 # Mongoose schemas (including GovernanceAuditLog, HelpArticle, SupportTicket, ProductFeedback, ...)
│   ├── routes/                 # Express route modules (server.js mounts all /api/* routes)
│   ├── services/               # Domain services (RBAC, notifications, invites, email, Gemini, payments)
│   └── tests/                  # Jest + Supertest + MongoMemoryServer suites (35 suites, 165 tests)
├── docs/                       # Architecture, DB, API, security, and audit runbooks
├── .github/workflows/ci.yml    # Automated lint, typecheck, test, syntax, and build CI gate
├── DEPLOYMENT_GUIDE.md         # Vercel + Render + MongoDB Atlas checklist
├── README.md                   # High-level overview and setup
└── package.json                # Root scripts (`dev`, `verify`, `typecheck`, `test`, `lint`, `build`)
```

---

## 3. Running, Building & Never Breaking the Build

### Local Development
```bash
# First time only
npm install
cd backend && npm install && cd ..

# Run both Express API (:5000) and Vite Web (:8080) together
npm run dev
```

### One-Command Pre-Commit / Pre-Deploy Safety Gate
Always run this before committing or deploying to catch **every** category of build failure locally:

```bash
npm run verify
```

What `npm run verify` runs in order:
1. `npm run typecheck` — `tsc -p tsconfig.app.json --noEmit` (catches missing types, broken imports, prop mismatches)
2. `npm run lint` — `eslint .` (catches hook/lint issues across `src/`, ignoring `dist/` and `coverage/`)
3. `npm test` — `vitest run` (runs all `26` frontend test files / `118` tests)
4. `npm run check:backend` — validates JS syntax (`node --check`) on every `.js` file under `backend/`
5. `npm run build` — compiles production Vite bundle + PWA service worker (`dist/` + `dist/sw.js`)
6. `cd backend && npm test` — runs all `35` backend Jest integration & security suites (`165` tests) against `MongoMemoryServer` (using `--experimental-vm-modules` for `mongodb@7.10.1` compatibility)

---

## 4. Safe Maintenance Playbook (When Adding a New Feature)

Follow this order whenever you build a new module so frontend, backend, permissions, and builds never drift out of sync:

1. **Data Model (`backend/models/`):** Add schema fields/indexes carefully; extend existing models (`CommunityPost`, `Invite`, `Notification`) before creating duplicate tables.
2. **Permission & Service Layer (`backend/services/`):** Put role checks, ownership verification, URL safety checks, and notifications in reusable services—never only on the frontend.
3. **Routes (`backend/routes/` & `backend/server.js`):** Register static routes (`/discover`, `/mine`) **before** parameterized routes (`/:idOrSlug`) in Express 5, add rate limiters where needed, and emit Socket.IO updates safely.
4. **Frontend Hook + UI (`src/hooks/`, `src/pages/`, `src/components/`):** Type every API response in a hook, validate external links, and implement explicit loading, empty, error, and permission-denied UI states.
5. **Routing & Navigation (`src/App.tsx`, `Header.tsx`, `navigation.ts`):** Register routes cleanly (lazy-loaded) and keep `Header` / `Sidebar` / Search in sync.
6. **Tests (`backend/tests/`, `src/tests/`):** Write both happy-path tests AND negative security tests (`401`/`403` for unauthorized/banned/private access).
7. **Verify & Commit Fully:**
   ```bash
   npm run verify
   git status
   git add -A
   git commit -m "feat(scope): concise summary of completed work"
   git push
   ```

---

## 5. Quick Troubleshooting Cheatsheet

| Symptom | Root Cause & Fix |
|---|---|
| `GET http://localhost:5000/... net::ERR_CONNECTION_REFUSED` | Backend isn't running. Start both servers with `npm run dev` from the repo root. |
| API requests go to `/api/api/...` (404) | `VITE_API_URL` has a trailing `/api`. Set `VITE_API_URL=http://localhost:5000` (or `https://your-api.onrender.com`) without `/api`. |
| Production startup crashes: `Missing or weak JWT_SECRET` | `backend/config/secrets.js` requires high-entropy env vars (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY`) in Render/host Environment settings when `NODE_ENV=production`. |
| Guest visitors see `401` spam on `/api/auth/me` or `/api/direct-messages/unread-count` | Fixed: use `/api/auth/session` (optional session check) and gate authenticated polling/Socket.IO on confirmed `user` state. |
| Cross-origin CORS error on deployed site | Ensure `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS` on the backend match the exact deployed Vercel URL (`https://...vercel.app`). |
| `[EMAIL UNCONFIGURED]` in backend logs | Configure `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`, `RESEND_API_KEY`, or `EMAIL_USER`/`EMAIL_PASS` + `EMAIL_FROM` in `backend/.env` or Render Environment. Check status via `GET /api/admin/email-status`. |
| ESLint complains about `coverage/` files | Already ignored in `eslint.config.js` (`dist`, `coverage`, `backend/coverage`, `node_modules`). |
| Jest fails with `ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING_FLAG` | `backend/package.json` runs Jest with `node --experimental-vm-modules ./node_modules/jest/bin/jest.js` so `mongodb@7.10.1` dynamic imports work cleanly inside Jest's VM. |
