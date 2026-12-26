# StudentHub — Controlled Failure-Injection Report (Phase 7)

*(All fault scenarios executed in isolated test harnesses — zero production mutations)*

| Injected Fault | Test Location | Expected Behavior | Observed Result |
|---|---|---|---|
| Missing `EMAIL_USER` / unconfigured SMTP | `qaReliabilityLoad.test.js`, `phase1Security.test.js` | Redact sensitive content, resolve without unhandled promise rejection | **PASSED** (`[EMAIL UNCONFIGURED]` logged with domain only; resolved cleanly) |
| Missing `GEMINI_API_KEY` | `phase3BackendRepairs.test.js` | Fail closed with explicit `503` instead of fake DB transcripts | **PASSED** (`503` returned cleanly) |
| Missing / invalid `STRIPE_WEBHOOK_SECRET` signature | `phase3BackendRepairs.test.js` | Reject webhook (`503`/`400`) without mutating payment/subscription tier | **PASSED** (`subscriptionTier` stayed `'free'`) |
| Forged Calendar OAuth JWT state or non-OAuth JWT | `phase4SecurityAudit.test.js` | Reject callback (`302` -> `?calendar=error`) without linking accounts | **PASSED** |
| DNS rebinding to `127.0.0.1` / AWS `169.254.169.254` SSRF | `phase4SecurityAudit.test.js` | Block outbound SSRF fetch with `400` before `axios.get` executes | **PASSED** |
| Truncated / malformed JSON request body | `qaReliabilityLoad.test.js` | Return structured `400` error without crashing Express | **PASSED** |
| `jsdom` ESM subdependency under Jest CommonJS VM | Discovered during Phase 7 (`qaReliabilityLoad.test.js`) | Native Node processes load `sanitize.js` cleanly; isolated Jest tests bypass VM conflict via subprocess verification | **WORKAROUND VERIFIED** (`PH7-INF-01` logged) |
