# StudentHub — Monthly Operating Cost Report (Phase 9)

*(Current monthly spend is **`\$0` confirmed external bills** because live production Vercel, Render, MongoDB Atlas, Stripe, and Gemini accounts have not been provisioned from this workspace. This document tracks active quota caps & budget controls ready for production.)*

| Cost Category | Implemented Guardrail / Budget Control | Operational Review Trigger |
|---|---|---|
| **Gemini AI Usage** | Per-user daily `50 calls/day/feature` hard cap in `GeminiUsage` + `aiLimiter` (5 req / 15m) + fail-closed `503` | Inspect Google AI Studio monthly quota & `GeminiUsage` collection weekly once enabled. |
| **Render Compute & Disk** | Single vertical Web Service + single Persistent Disk (`10–20 GB` initial), `keepAliveTimeout` + socket disconnect cleanup | Review Render bandwidth & RAM (`>80%` threshold) before upgrading plan tier. |
| **MongoDB Atlas** | `90`-day read-notification cleanup cron + archival script `archiveQuizAttempts.js` for >12mo attempts | Monitor storage utilization weekly so disk auto-scale does not cause silent tier jumps. |
| **Vercel Bandwidth** | Static bundle + hashed immutable asset caching; heavy PDF chunks queued for lazy dynamic import (`IMP-03`) | Monitor monthly Fast Data Transfer metrics after launch. |
