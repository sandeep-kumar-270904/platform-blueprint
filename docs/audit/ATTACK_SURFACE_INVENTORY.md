# StudentHub — Attack Surface Inventory

## 1. Public & Unauthenticated HTTP Entry Points
- `GET /`, `GET /api/health` (`backend/server.js`) — Health and connectivity metadata (no secrets).
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, OAuth callbacks (`/api/auth/google`, `/github`, `/linkedin`) — Rate-limited via `authLimiter`.
- `POST /api/webhooks/stripe` (`backend/routes/webhooks.js`) — Signature-verified raw-body endpoint.
- Public catalog feeds (read-only published content): `/api/creators/content`, `/api/colleges`, `/api/events`, `/api/site-content`, `/api/scholarships`, `/api/video/*`.

## 2. Authenticated User Endpoints (`authMiddleware`)
- Profiles, Resumes, Interviews, Aptitude, Quizzes, DSA, AI Career/Tutor paths (`/api/ai/*`, `/api/ai-paths/*`, `/api/mentor/*`).
- Community, Q&A, Forums, Study Groups, Teams, Virtual Classrooms (`/api/community/*`, `/api/classrooms/*`). Note `GET /api/community/link-preview` was moved behind `authMiddleware` + SSRF guard in Phase 4.
- File uploads & private document downloads (`/api/uploads/*`, `/api/uploads/private/:id`).
- Calendar OAuth linking (`/api/calendar/auth/google`, `/api/calendar/auth/google/callback`).

## 3. Privileged & Administrative Surfaces (`authMiddleware` + `adminMiddleware` / `requireRole`)
- `/api/admin/*` (~24 routers mounted in `backend/server.js` across analytics, CRUD collections, moderation, financial disputes, quizzes, resumes, roommate verification, site content, repair, alumni registry).
- `/api/creators/admin/*` (fixed in Phase 4 to require `adminMiddleware`).
- `/api/recruiter/*`, `POST /api/jobs` (recruiter/admin role enforcement).

## 4. Client & WebSocket Surfaces
- **Socket.IO (`ws://`/`wss://`):** Handshake JWT verification in `authenticateSocket`; room membership & rate guards via `socketSecurity.js`.
- **HTML Rendering Sinks (`src/`):** Identified 2 `dangerouslySetInnerHTML` usages in frontend: `src/components/ui/chart.tsx` (CSS custom property variables generated from internal `ChartConfig`) and `src/pages/AlumniKnowledgePage.tsx` (remediated with `sanitizeHtml()`).
