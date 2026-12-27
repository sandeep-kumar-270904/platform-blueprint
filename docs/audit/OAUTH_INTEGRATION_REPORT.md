# StudentHub — OAuth & Calendar Integration Report (Phase 6)

**Scope:** `backend/auth/passport.js`, `backend/routes/auth.js`, `backend/services/calendarService.js`, `backend/routes/calendar.js`.

## 1. Social OAuth (`passport.js` & `routes/auth.js`)
- **Providers:** Google (`passport-google-oauth20`), GitHub (`passport-github2`), LinkedIn (`passport-linkedin-oauth2` / OpenID Connect `userinfo`).
- **Configuration Gating:** `configuredProviders` rejects empty or `MOCK_*` client credentials; `requireOAuthProvider(provider)` returns clean `503` rather than mounting broken strategies or insecure defaults.
- **Account Linking Protection (`linking_required`):** When an OAuth email matches an existing local/different-provider account, login is NOT auto-merged silently; instead `pendingLinkProvider` (15-minute expiry) is recorded and user is redirected to `/auth?error=linking_required&method=<existingMethod>` to verify password first.
- **Session Issuance:** Issues HttpOnly `accessToken` + `refreshToken` cookies alongside frontend hash redirect (`/#token=...`), records device fingerprint (`knownDevices`), and audits `AuthEvent`.

## 2. Google Calendar Integration (`calendarService.js` & `routes/calendar.js`)
- **State Validation (`PH4-SEC-03`):** `/api/calendar/auth/google` signs a 10-minute JWT (`getJwtSecret()`) containing `id` and explicit claim `purpose: 'google_calendar_oauth'`, validated on callback before storing encrypted tokens.
- **Token Storage Encryption (`PH0-005`):** OAuth access & refresh tokens are AES-256-CBC encrypted using `ENCRYPTION_KEY` (mandatory in deployed environments; `scryptSync(getSessionSecret())` in dev).
- **Phase 6 Fix:** Removed synthetic `'mock_access_token'` / `'mock@example.com'` database writes when `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are absent; initiation and callback now fail closed (`503`) while `createEvent()` and `getBusyBlocks()` safely return `null`/`[]` when unconfigured so mentor booking workflows are not disrupted.

## 3. Verification Status
- Unconfigured `503` OAuth gating and forged/wrong-purpose calendar state rejection verified in `phase4SecurityAudit.test.js` and `phase6Integrations.test.js`.
- Live third-party consent screens **BLOCKED** pending registered OAuth client IDs/secrets.
