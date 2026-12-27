# StudentHub — Production Readiness Baseline (Phase 8)

**Baseline Date:** 2026-12-27  
**Target Topology Preserved:** Decoupled **Vercel** static PWA frontend + **Render** persistent Node.js/Express/Socket.IO backend + **MongoDB Atlas** database.

## Baseline Infrastructure Discovered
1. **Frontend Hosting (`vercel.json`, `vite.config.ts`):** Vite 5 React 18 SPA with SPA rewrite fallback (`/(.*) -> /index.html`), PWA service worker (`src/sw.ts` -> `dist/sw.js`), and explicit zero-cache headers for `index.html`, `sw.js`, and `manifest.webmanifest`.
2. **Backend Hosting (`backend/server.js`, `DEPLOYMENT_GUIDE.md`):** Persistent Node.js Express 5 + Socket.IO server (`npm start` -> `node server.js`) running 13+ background cron jobs & workers inside the API process (`cronService`, `classroomCron`, `studyGroupCron`, `roommateDigestCron`, `fraudDetectionJob`, `learningResourceCron`, `slotExpirationWorker`, `quoteExpirationWorker`).
3. **Database Hosting (`backend/db.js`):** MongoDB via Mongoose (`maxPoolSize: 100`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`). In deployed environments (`NODE_ENV=production|staging`), missing `MONGO_URI` or failed primary connection terminates startup cleanly (`process.exit(1)`).
4. **File Storage (`backend/routes/uploads.js`):** Local filesystem storage (`backend/uploads/`, `backend/private_uploads/`). Requires persistent Render Disk mount across deploys or S3/R2 migration prior to horizontal multi-instance scaling.

## Production Gaps Identified & Fixed During Phase 8
- **`logger.js` Missing Production Console Transport:** Production logs previously wrote only to ephemeral container files; added JSON `Console` transport in `production|staging`.
- **`server.js` Reverse Proxy & Readiness:** Added `app.set('trust proxy', 1)`, `GET /api/ready` (`503` when DB disconnected), HTTP `keepAliveTimeout = 65000` / `headersTimeout = 66000`, and Socket.IO `io.close()` graceful drain in `shutdown()`.
- **`DEPLOYMENT_GUIDE.md` (`SH-012` & URL Bug):** Fixed `0.0.0.0/0` Atlas whitelist recommendation and fixed wrong `VITE_API_URL` trailing `/api` example.
- **`secrets.js` & `cors.js`:** Enforced `ENCRYPTION_KEY` startup check in deployed environments and multi-origin comma-separated `CORS_ALLOWED_ORIGINS` parsing.
