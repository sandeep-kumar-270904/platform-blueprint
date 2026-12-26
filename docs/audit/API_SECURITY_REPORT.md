# StudentHub — API Security Report

## 1. SSRF Prevention (`PH4-SEC-02` — HIGH, Fixed)
- **Vulnerability:** `backend/routes/community.js` (`GET /api/community/link-preview` and URL metadata extraction during post creation) passed user-controlled URLs directly into `axios.get(url)` with zero scheme/IP validation, and `/link-preview` was publicly unauthenticated.
- **Remediation:** Added `backend/utils/urlSafety.js` (`validatePublicHttpUrl`, `isPrivateOrReservedIp`, `safeFetchExternalHtml`):
  - Enforces strictly `http:`/`https:`, forbids credentials in URL, blocks `localhost`, `*.local`, `*.internal`, metadata hostnames, IPv4/IPv6 loopback, RFC1918 private networks, CGNAT (`100.64.0.0/10`), and link-local/metadata (`169.254.0.0/16`).
  - Performs DNS resolution verification to block DNS rebinding to internal IPs.
  - Disables HTTP redirects (`maxRedirects: 0`), enforces 5s timeout, 2MB payload ceiling, and requires `text/html`/`xhtml` content type.
  - Mounted `authMiddleware` on `GET /api/community/link-preview`.

## 2. ReDoS Mitigation (`PH4-SEC-05` — MEDIUM, Fixed)
- **Vulnerability:** Unescaped query strings passed into `new RegExp(input, 'i')` across 9 files (`negotiationController.js`, `adminAlumniRegistry.js`, `adminCrud.js`, `alumni.js`, `creators.js`, `dsa.js`, `mentor.js`, `mentorCommunity.js`, `quizzes.js`).
- **Remediation:** Created `backend/utils/regexSafety.js` (`escapeRegex`, `buildSafeRegex`, 100-char limit + full metacharacter escaping) and updated all 9 files.

## 3. HTTP Security Headers (`PH4-SEC-04` — MEDIUM, Fixed)
- **Finding:** `backend/server.js` exposed `X-Powered-By: Express` and lacked standard protective headers.
- **Remediation:** Disabled `x-powered-by` and added global security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(self), geolocation=(self)`, `X-XSS-Protection: 0`).

## 4. Input Sanitization & Rate Limiting
- Global `sanitizeMiddleware` (`backend/middleware/sanitize.js`) runs DOMPurify recursively over request bodies/queries/params, paired with `AlumniKnowledgePage.tsx` client HTML sanitization (`src/utils/sanitizeHtml.ts`).
- `globalLimiter` and `authLimiter` remain configured with tight production ceilings (`1000` and `100` req / 15 min).
