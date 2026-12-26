# StudentHub — AI & Gemini Security Report

## 1. Key & Credential Protection
- API keys (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) are read exclusively server-side (`backend/services/aiService.js`, `backend/services/geminiService.js`, `backend/services/claudeService.js`, `backend/routes/mentor.js`, `backend/routes/quizzes.js`). Zero AI provider keys are bundled or referenced in `src/`.

## 2. Fail-Closed Behavior & Authentication
- `/api/ai/*`, `/api/ai-paths/*`, `/api/mentor/*`, and quiz AI endpoints enforce `authMiddleware` so anonymous users cannot exhaust AI API quotas.
- `backend/services/aiService.js` (`PH1-INT-01` partial repair in Phase 3) returns an explicit `503` error when `GEMINI_API_KEY` is absent rather than writing synthetic transcripts to the database.
- Residual heuristic/mock fallbacks remain documented under `PH1-INT-01` (`geminiService.scoreResume` and `claudeService.js`) for Phase 6 completion.

## 3. ReDoS & Injection Mitigations in AI-Adjacent Queries
- `backend/routes/mentor.js` (`locationPreference`, `branchOfInterest` regex filters building LLM RAG context) and `backend/controllers/negotiationController.js` (`role`, `location`) were hardened with `buildSafeRegex` (`PH4-SEC-05`) so malformed profile/query strings cannot stall the Node.js event loop prior to AI calls.
- User inputs across AI routes pass through global `sanitizeMiddleware` before reaching controllers.
