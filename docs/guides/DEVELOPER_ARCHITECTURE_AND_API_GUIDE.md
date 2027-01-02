# StudentHub — Developer Architecture & API Overview

## 1. Stack & Repository Structure
- **Frontend (`src/`):** React 18, TypeScript, Vite (`6.4.6`), React Router (`v7`), Tailwind CSS, Radix UI primitives, TanStack Query, `vite-plugin-pwa` (`dist/sw.js`). Entrypoint `src/main.tsx` + lazy-loaded routes in `src/App.tsx` inside `<ErrorBoundary>` and `<ShellRouterWrapper>`.
- **Backend (`backend/`):** Express `5.2.1`, Mongoose `9.14.2`, Socket.IO `4.8.4`, Passport OAuth2, Winston structured logger (`backend/utils/logger.js`), centralized startup validation (`backend/config/env.js`, `backend/config/secrets.js`).
- **Tests:** Vitest + React Testing Library (`src/**/*.test.tsx`) and Jest `--experimental-vm-modules` + Supertest + `MongoMemoryServer` (`backend/tests/**/*.test.js`). Run everything via `npm run verify`.

## 2. Core API Domains (`backend/server.js`)
- `/api/health`, `/api/ready`: Bounded MongoDB ping readiness & graceful drain (`503`).
- `/api/auth`: Registration (with optional `referralCode` & `pilotCohort`), login/lockout, JWT refresh cookies, OAuth, password recovery.
- `/api/users`: Profile CRUD, privacy controls (`allowProductAnalytics`), onboarding progress, blocked users, data export.
- `/api/dashboard`: `/summary`, `/activity`, `/recommendations` (contextual activation).
- `/api/communities`, `/api/study-groups`, `/api/classrooms`, `/api/events`, `/api/calendar`: Collaboration, WebRTC/Whiteboard signaling, atomic event registration & QR check-in.
- `/api/opportunities`, `/api/placement-drives`, `/api/resumes`, `/api/mentors`: Career tracking, ATS builder, Stripe Checkout + HMAC webhooks.
- `/api/ai-assistant`: Prompt-wrapped Gemini/provider integration, document text extraction, usage quotas, confirmation-gated mutations.
- `/api/institution`, `/api/institutions`: Public campus config & inquiry intake (`POST /api/institution/inquiries`) + multi-college lifecycle.
- `/api/analytics`: Consented deduplicated telemetry (`POST /api/analytics/event`) & pilot enrollment (`POST /api/analytics/pilot/enroll`).
- `/api/platform-referrals`: Cryptographic `SH-...` invite codes, 7-day attribution without fake cash credits, and Ambassador applications.
- `/api/admin/governance`: Permission-enforced governance workspace (users, institution- & department-scoped RBAC, moderation, feedback, audit logs, operational health alerts, and `/product-analytics` / `/institutions` / `/inquiries` / `/ambassadors`).
- `/api/monitoring`: Sanitized browser exception ingestion (`POST /api/monitoring/client-error`).

## 3. Coding & Operational Guardrails
- Always use `API_ORIGIN` (`src/lib/api.ts`) rather than hardcoded URLs.
- Always enforce authorization (`authMiddleware`, `requirePermission`, `checkInstitutionScope`, `checkDepartmentScope`) server-side from fresh DB user state.
- Follow `RELEASE_CHECKLIST.md`, `DEPLOYMENT_GUIDE.md`, and `docs/audit/INCIDENT_RESPONSE_RUNBOOK.md` for all production operations.
