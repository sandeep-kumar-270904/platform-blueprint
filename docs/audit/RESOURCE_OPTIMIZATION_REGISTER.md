# StudentHub — Resource Optimization Register (Phase 9)

| Optimization Item | Evidence Source | Expected Impact | Status |
|---|---|---|---|
| **Deduplicated `classroomCron.startCron()` Interval** | Phase 8 (`server.js` double-start guard) | Prevents redundant 60s DB polling timers in process | **Completed** (`b9a8ab1`) |
| **CJS Fallback on `middleware/sanitize.js` (`PH7-INF-01`)** | Phase 7 (`sanitize-html` / fast fallback under Jest VM) | Eliminated Jest VM crash; keeps fast startup in tests | **Completed** (`f9830bb`) |
| **Prune Expired Web Push Subscriptions (`410`/`404`)** | Phase 6 (`notificationService.js`) | Prevents repeated wasted network calls to dead endpoints | **Completed** (`f822f13`) |
| **Split `react-pdf.browser` (`1.46 MB`) & Remove Unused Packages (`PH1-CFG-02`)** | `vite.config.ts` build telemetry (`dist/`) | Cuts initial download & SW precache size (`8.09 MB` -> `< 6 MB`) | **Planned (`IMP-03`)** |
| **Migrate Local Uploads (`backend/uploads/`) -> S3 / R2 (`IR-01`)** | Architecture audit | Enables stateless horizontal backend scaling | **Planned (`IMP-04`)** |
