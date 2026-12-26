# StudentHub — Secrets & Credential Hygiene Audit

*(In compliance with audit policy, zero actual secret values, tokens, or credentials are printed in this report.)*

## 1. Tracked Source Code Scan
- Static regex scan across `src/` and `backend/` identified **zero** hardcoded cloud keys (`sk_live_`, `AIza`, `ghp_`, `AKIA`, or PEM private keys) in currently tracked source files.
- All hardcoded JWT secret fallbacks previously detected (`calendar.js`, `creators.js`, `notes.js`, `hostels.js`, `scripts/seedLocalFallback.js`) were replaced with `getJwtSecret()` (`PH4-SEC-03`), and calendar encryption key fallback (`PH0-005`) was replaced with `scryptSync` derivation + deployed fail-fast checks.
- `emailService.js` (`SH-005`) redacts email content and verification tokens whenever SMTP credentials are absent.

## 2. Git Commit History Finding (`MEDIUM` / Operational Hygiene)
- Git history inspection (`git log --all --stat -- "**/.env"`) showed that `backend/.env` was previously committed on `2026-07-09` (commits `f1a5192bc`, `bae6ce01b`) and subsequently removed from tracking on `2026-07-14` (`1c3f74522` / `.env.example` added).
- Although `.env` is excluded from `HEAD` and `.gitignore`, historical git objects remain reachable in repo history.
- **Required Production Action:** Rotate all secrets/credentials that existed prior to `2026-07-14`, and run `git filter-repo` (or BFG Cleaner) before granting broad repository access or mirroring publicly.
