# StudentHub — Infrastructure Inventory (Phase 8)

| Layer | Provider / Component | Source Config | Stateful? | Key Operational Requirement |
|---|---|---|---|---|
| **Frontend Host** | Vercel (`vite` framework preset) | `vercel.json`, `vite.config.ts` | No (CDN) | Build `npm run build` -> `dist/`; set `VITE_API_URL` without `/api`. |
| **Backend Host** | Render Web Service (`backend/`) | `backend/package.json`, `backend/server.js` | **Yes** | `npm start`, `trust proxy = 1`, health `/api/health`, readiness `/api/ready`, `1` instance (or Redis adapter before scaling out). |
| **Primary Database** | MongoDB Atlas | `backend/db.js` | **Yes** | `MONGO_URI`, `ALLOW_LOCAL_DEV_DB=false`, restricted Atlas IP/PrivateLink (`SH-012`), M10+ automated snapshots. |
| **File Storage** | Local Disk (`uploads/`, `private_uploads/`) | `backend/routes/uploads.js`, `server.js` | **Yes** | Attach Render Persistent Disk across deploys so uploaded avatars/resumes/ID proofs persist. |
| **CI/CD Runner** | GitHub Actions (`ubuntu-latest`, Node 20) | `.github/workflows/ci.yml` | No | Blocking lint, backend syntax sweep, Vitest, Jest `--runInBand`, Vite build. |
| **External SaaS** | Stripe, Gemini, Claude, Daily, AssemblyAI, Google/GitHub/LinkedIn, Gmail, VAPID, NewsAPI, YouTube, Turnstile | Env vars in `backend/.env.example` | Managed | Endpoints fail closed (`503`) cleanly when unconfigured. |
