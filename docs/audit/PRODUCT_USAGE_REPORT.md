# StudentHub — Product Usage Report (Phase 9)

**Reporting Period:** Pre-Launch Candidate Baseline (`2026-12-27`)  
**Status:** StudentHub is not yet serving external public users in production, so zero live user engagement metrics exist.

## Privacy-Preserving Telemetry Principles (Ready for Post-Launch Aggregation)
- Measure aggregated counters ONLY (event registrations, anonymous module visits via non-PII counters, active quizzes, notification open/read counts, AI feature daily aggregate calls in `GeminiUsage`).
- **Strictly Excluded:** Never store or aggregate private resume text, personal messages, password/verification tokens, or unredacted IP addresses in analytics dashboards.
- *Baseline DB Verification:* Verified seeded & QA smoke test data routes cleanly (`GET /api/dashboard/placement-summary`, `/api/events`, `/api/notes`, `/api/mentors`, `/api/resumes` all returned HTTP `200` during E2E traversal).
