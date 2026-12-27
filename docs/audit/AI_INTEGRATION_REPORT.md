# StudentHub — AI Integration, Verification & Usage Report (Phase 6)

**Scope:** All generative AI, transcription, and explanation consumers across StudentHub (`@google/generative-ai`, Anthropic Claude REST, AssemblyAI REST).

## 1. Discovered Defects & Repairs Completed

1. **Unimplemented Method Crashes in `geminiService.js`:**
   - **Finding:** Controllers for Career Simulator (`simulateCareerPath`), Interview Prep (`generateInterviewQuestions`, `evaluateInterviewAnswer`), Offer Negotiation (`generateNegotiationPoints`), Essay tools (`generateText`, `callGeminiAPI`), and Resume tools (`exportLinkedInSummary`, `translateResume`, `proposeResumeEdit`) invoked methods that did not exist on `GeminiService`, resulting in `TypeError: ... is not a function`.
   - **Repair:** Implemented all 9 methods in `backend/services/geminiService.js` with strict JSON parsing (`stripMarkdownJson`), per-feature rate limits, and clean HTTP `statusCode` propagation in all controllers.
2. **Deceptive Random / Static Mock Fallbacks (`PH1-INT-01`):**
   - **Finding:** `geminiService.js` returned `Math.floor(Math.random() * 40) + 60` ATS scores and fake resume/coach responses when unconfigured; `claudeService.js` returned hardcoded "Claude-generated" strings; `routes/quizzes.js` returned `"Mock Topic Question 1"`; `routes/colleges.js` returned fake `matchScore: 85` buckets; `routes/mentor.js` persisted offline fallback text as a model turn in `MentorChatHistory`; `routes/adminNews.js` `/quota` returned `Math.floor(Math.random() * 200) + 300`.
   - **Repair:** Replaced all deceptive AI mocks with explicit fail-closed `503` responses (`unavailable: true`, `GEMINI_NOT_CONFIGURED` / `CLAUDE_NOT_CONFIGURED`). Replaced `/quota` randomness with actual MongoDB `NewsArticle` and `NewsIngestionLog` daily counts plus configuration status.
3. **Missing Study Content Endpoint (`NoteAIFeatures.tsx`):**
   - **Finding:** `src/components/NoteAIFeatures.tsx` calls `POST /api/ai/generate-content`, which did not exist in `backend/routes/ai.js`.
   - **Repair:** Added `POST /api/ai/generate-content` validating `noteId` and `type` (`summary` | `quiz`), loading real `Note` content, and failing closed (`503`) if `GEMINI_API_KEY` is unset.
4. **Job & Usage Tracking Fixes:**
   - Fixed `resumeController.generateCareerNextSteps(...)` argument order (`userSkills, gapSkills, userId`).
   - Fixed `healthMonitorJob.js` passing `"General Application"` as `userId` (`CastError` in `GeminiUsage`) and fixed `annualReflectionJob.js` / `healthMonitorJob.js` writing `Notification.user` instead of `userId`.
   - Added `REQUEST_TIMEOUT_MS = 20000` race protection + backoff retries (`429`/`5xx`) in `geminiService.js` and `timeout: 12000` in `claudeService.js`.

## 2. AI Usage & Cost Governance
- Per-user daily quota enforcement via `GeminiUsage` unique compound index `(userId, date, feature)` capping at `50 calls/day` (`429` on exhaustion), plus `express-rate-limit` (`aiLimiter`: 5–10 requests per 15 min) on heavy endpoints (`/api/ai-paths/generate`, `/api/quizzes/ai-*`).
- API keys (`GEMINI_API_KEY`, `GOOGLE_API_KEY`, `CLAUDE_API_KEY`, `ASSEMBLYAI_API_KEY`) exist strictly on the backend and are never leaked to `src/`.

## 3. Verification Status
- **Isolated Contract & Failure Tests:** Covered in `backend/tests/integration/phase6Integrations.test.js` (unconfigured `503` enforcement, mocked SDK strict-JSON parsing, `GeminiUsage` persistence, `429` cap enforcement, and non-ObjectId safety).
- **Live External Gemini / Claude / AssemblyAI Calls:** **BLOCKED** (no live third-party AI API keys provisioned in this local environment).
