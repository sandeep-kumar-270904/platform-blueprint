# StudentHub — Dependency & Package Audit (Phase 1)

**Audit Date:** 2026-12-26  
**Sources:** `package.json`, `package-lock.json`, `backend/package.json`, `backend/package-lock.json`, `npm audit --json`, static import scans across `src/` & `backend/`.

---

## 1. Security Vulnerabilities (`npm audit`)

*(Raw audit outputs inspected cleanly; no packages were upgraded or modified during Phase 1.)*

| Manifest | Total Advisories | Critical | High | Moderate | Low | Notable Critical / High Packages |
|---|---:|---:|---:|---:|---:|---|
| **Root / Frontend (`package.json`)** | **45** | **4** | **28** | **12** | **1** | `@remix-run/router` (Open Redirect/XSS), `axios` (prototype pollution/SSRF gadget), `concurrently` -> `shell-quote` (Critical), `cross-spawn` (Critical), `lodash`, `js-yaml`, `glob`, `follow-redirects`, `engine.io-client` / `ws` |
| **Backend (`backend/package.json`)** | **55** | **4** | **27** | **24** | **0** | `axios`, `body-parser` (DoS), `cross-spawn` (Critical), `dompurify` (XSS bypass advisory), `engine.io` / `engine.io-client`, `cheerio` / `htmlparser2` / `domutils`, `follow-redirects`, `ip-address` (SSRF octal bypass), `faker` (`^6.6.6` devDep) |

> [!WARNING]
> **Actionable Priority Packages:** `dompurify` (backend XSS sanitizer), `axios` (used in server HTTP calls & AI/API sync), `@remix-run/router` (React Router v6 routing), and `body-parser` / `engine.io` directly sit in runtime request/rendering paths and must be evaluated carefully for safe patch/minor upgrades in Phase 4/7 without breaking Express 5 / Vite compatibility.

---

## 2. Potentially Unused, Misplaced & Overlapping Dependencies

### 2.1 Root / Frontend (`package.json`)
- **Misplaced Server Native Dependency:** `"sharp": "^0.35.3"` is listed in root **frontend** `dependencies` (used in `backend/routes/uploads.js`, **0** imports in `src/`). Can bloat/fail browser-only CI environments lacking native build toolchains.
- **Unimported Frontend Runtime Dependencies (`src/` string/import scan):**
  - `@hookform/resolvers` (0 imports in `src/`)
  - `zod` (0 imports in `src/`)
  - `@stripe/stripe-js` (`@stripe/stripe-js` is in root `package.json`, yet **0** frontend files import it — Stripe checkout relies on server redirect URLs or mock flows)
  - `@types/canvas-confetti` (type package in `dependencies` instead of `devDependencies`)
  - `pdfjs-dist` (Note: verify whether `react-pdf` / dynamic worker uses it implicitly or if explicit entry is unused)
- **Duplicate/Overlapping Libraries:** Three notification/modal alert libraries installed simultaneously (`sonner`, `@radix-ui/react-toast`, and `sweetalert2` + `sweetalert2-react-content`). Both `lucide-react` and `react-icons` are installed.
- **Unused Dev/Legacy Artifacts:** Root `puppeteer` `^25.5.0` and `idb` `^8.0.3` (verify before removal).

### 2.2 Backend (`backend/package.json`)
- **Unimported Sanitization Dependencies (`0` imports in `backend/`):**
  - `sanitize-html` (`^2.17.6`) — never imported anywhere in `backend/`.
  - `xss-clean` (`^0.1.4`) — obsolete middleware package, never imported anywhere in `backend/`.
  - Meanwhile, Express 5 routes rely inconsistently on `dompurify` or raw unescaped inputs (`SH-*` / `AlumniKnowledgePage`).
- **Outdated / Risky Dev Dependency:** `"faker": "^6.6.6"` flagged by `npm audit` (sabotaged upstream v6.6.6 version); verify if used in scripts or replaceable with `@faker-js/faker` / native fixtures.
- **Production vs Dev Placement:** `mongodb-memory-server` (`^11.2.0`) sits in `dependencies` (required because `backend/db.js` dynamically loads it in non-production when `MONGO_URI` fails!). Ensure `NODE_ENV=production` skips it cleanly and document binary size implications in Phase 8.
