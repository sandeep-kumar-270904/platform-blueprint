# StudentHub — Authentication & Session Security Report

## Findings & Verification Summary
1. **JWT Secret Management (`PH4-SEC-03`):**
   - `backend/config/secrets.js` enforces strong >=16-char secrets in `production`/`staging` and generates CSPRNG per-process fallbacks in dev/test.
   - **Defect Found & Remediated:** `backend/routes/calendar.js` (`L11`, `L27`), `backend/routes/creators.js` (`L727`), `backend/routes/notes.js` (`L81`, `L306`), `backend/routes/hostels.js` (`L361`), and `backend/scripts/seedLocalFallback.js` (`L29`) bypassed `getJwtSecret()` with raw `process.env.JWT_SECRET` or hardcoded `'secret'` / `'studenthub_secret_key_2024'` / `'your-secret-key'`. All were migrated to `getJwtSecret()`.
2. **OAuth State Token Confusion (`calendar.js`):**
   - `GET /api/calendar/auth/google/callback` previously accepted any JWT signed with `'secret'` or without a purpose discriminator.
   - **Fix Applied:** OAuth `state` token now includes `purpose: 'google_calendar_oauth'` signed with `getJwtSecret()` and is explicitly verified on callback before calling `calendarService.handleCallback(...)`.
3. **Cookies, Sessions, & Rate Limiting (`backend/server.js` & `backend/middleware/auth.js`):**
   - `express-session` uses `getSessionSecret()`, `resave: false`, `saveUninitialized: false`, and `cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' }`.
   - `authMiddleware` checks live DB user existence, `deletedAt`, and `banned` flags rather than trusting JWT payload flags alone.
   - `/api/auth` and `/api/settings` are protected by `authLimiter` (`100` req / 15 min in production).
4. **Password Hashing & Verification Workflows:**
   - Passwords are hashed with `bcryptjs` (`User` model pre-save hook). Hardcoded OTPs (`SH-003`) and `Math.random` roommate tokens (`SH-004`) remain remediated via CSPRNG codes, expiry, attempt limits, and `bcrypt`/hashed verification from Phase 3.
