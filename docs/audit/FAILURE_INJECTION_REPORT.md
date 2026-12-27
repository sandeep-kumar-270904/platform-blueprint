# StudentHub — Controlled Failure-Injection Report (Post-Phase 6 & 7)

*(All fault scenarios executed in isolated test harnesses — zero production mutations)*

| Injected Fault | Test Location | Expected Behavior | Observed Result |
|---|---|---|---|
| Unconfigured `GEMINI_API_KEY` / `CLAUDE_API_KEY` | `phase6Integrations.test.js`, `phase3BackendRepairs.test.js` | Fail closed `503 unavailable` (never fabricate scores/text or persist offline model turns) | **PASSED** (`503` across all `geminiService`, `claudeService`, `/ai*`, `/quizzes/ai*`, `/colleges/recommend`, `/mentor/chat`) |
| Daily Gemini Quota Exhaustion (`50/day`) | `phase6Integrations.test.js` | Enforce `429 Rate limit exceeded` and preserve valid `GeminiUsage` state | **PASSED** |
| Unconfigured `EMAIL_USER` / SMTP Failure | `qaReliabilityLoad.test.js`, `phase1Security.test.js` | Redact recipient logs, avoid unhandled promise rejection | **PASSED** |
| Unconfigured/Forged Stripe Webhook Signature & Concurrent Replay | `phase3BackendRepairs.test.js`, `phase6Integrations.test.js`, `qaReliabilityLoad.test.js` | Reject `503`/`400`, block duplicate side effects atomically (`StripeEvent`) | **PASSED** |
| Empty Request Body on Express 5 `POST /api/events/:id/register` | `qaReliabilityLoad.test.js` *(caught & fixed in Phase 7)* | Safely default optional body fields without `500 TypeError` | **PASSED** (`200 OK`) |
| SSRF Private IP (`169.254.169.254` / `127.0.0.1`) on Link Preview & `apiSyncService` | `phase4SecurityAudit.test.js`, `phase6Integrations.test.js` | Block outbound SSRF fetch cleanly & mark source failed | **PASSED** |
| Truncated JSON & Invalid ObjectIds | `qaReliabilityLoad.test.js` | Recover with `400` / `404` cleanly | **PASSED** |
