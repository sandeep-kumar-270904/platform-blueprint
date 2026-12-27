# StudentHub — Changelog

All notable engineering changes from audit remediation through production release candidate preparation:

## [Phase 9 — Operational Governance & Tooling] - 2026-12-27
- **Added:** Read-only SRE probe CLI (`backend/scripts/opsHealthCheck.js`) and read-only DB/queue integrity auditor (`backend/scripts/dataIntegrityAudit.js`) with unit/integration coverage (`backend/tests/opsMaintenance.test.js`).
- **Added:** Complete Phase 9 operational documentation (SLOs/SLIs, monitoring plan, incident & post-incident procedures, dependency update register, retention policy, usage/cost governance, release logs, and ADRs).

## [Phase 8 — Production Readiness] - 2026-12-27 (`b9a8ab1`)
- **Added:** Readiness endpoint `GET /api/ready` (`503` when MongoDB disconnected), `app.set('trust proxy', 1)`, HTTP keep-alive timeouts (`65s`/`66s`), graceful `io.close()` shutdown drain, `ENCRYPTION_KEY` production startup enforcement, and CI backend JS syntax validation.
- **Fixed:** Enabled JSON `Console` logging in production/staging (`utils/logger.js`), fixed `SH-012` & wrong `VITE_API_URL` `/api` instruction in `DEPLOYMENT_GUIDE.md`, and completed `backend/.env.example`.

## [Phase 7 — Complete QA & E2E Re-Verification] - 2026-12-27 (`f9830bb`)
- **Fixed:** Express 5 `req.body.skills` empty-body crash (`PH7-BE-01`), atomic `StripeEvent` concurrent lock race, broken `/notifications` route redirect (`PH7-E2E-01`), `DailyHacks` dialog ARIA description, and Jest VM ESM fallback in `middleware/sanitize.js` (`PH7-INF-01`).

## [Phase 6 — Integrations Engineering] - 2026-12-27 (`f822f13`)
- **Added:** 9 missing `geminiService` methods (`simulateCareerPath`, `generateInterviewQuestions`, `evaluateInterviewAnswer`, `generateNegotiationPoints`, `exportLinkedInSummary`, `translateResume`, `proposeResumeEdit`, `generateText`, `callGeminiAPI`), `POST /api/ai/generate-content`, `StripeEvent` idempotency, subscription webhook lifecycle, `/api/push` mount, and `notificationService.notifyUser`.
- **Fixed:** Replaced deceptive AI/news/payment mock fallbacks with fail-closed `503`/`410`, fixed `PayoutTracking.amountEarned` schema bug, and enforced timeouts/SSRF guards across external API fetchers.

## [Phases 3–5 — Security, Backend & Frontend Remediation] - 2026-12-26 (`efe1dc0`, `b4e474e`, `c6af0ca`)
- Remediated critical auth/RBAC/webhook/OTP/SSRF/ReDoS/XSS vulnerabilities, unified `API_ORIGIN`, repaired Placement Q&A & Daily Hacks live UI, eliminated ESLint errors, and established `10/10` Vitest + `11/11` Jest baseline suites.
