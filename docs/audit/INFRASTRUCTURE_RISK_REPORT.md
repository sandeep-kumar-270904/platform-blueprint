# StudentHub — Infrastructure Risk Report (Phase 8)

| Risk ID | Area | Severity | Analysis & Current Mitigation | Residual Action Required |
|---|---|---|---|---|
| **IR-01** | Ephemeral Container Filesystem for Uploads | **HIGH** | Container rebuilds wipe local `uploads/` and `private_uploads/` unless a Persistent Disk is attached. | Attach Render Persistent Disk or migrate uploads to S3/R2 signed URLs before multi-replica scaling. |
| **IR-02** | Single-Instance Stateful Memory (`Socket.IO` + In-Process Crons) | **MEDIUM** | Scaling backend to `>=2` instances causes Socket.IO session disconnects and duplicate `node-cron` runs (`newsFetcher`, digests). | Keep replica count = `1` vertically scaled until Redis Socket.IO adapter & leader-election locks are added. |
| **IR-03** | Historical `.env` Commits in Git History | **HIGH** | `.env` is untracked at `HEAD`, but commits `bae6ce0`..`1c3f745` committed historical values (`SECRETS_AUDIT.md`). | Rotate all historical secret/API keys and purge legacy commits via `git filter-repo` before public launch. |
| **IR-04** | Dependency Advisories (`npm audit`) & Unpinned Build Type Errors | **MEDIUM** | `45` root & `55` backend advisories exist; `232` strict `tsc` errors remain (`PH0-001`). | Run targeted `npm audit` patches and resolve `PH0-001` TS errors incrementally. |
| **IR-05** | Missing Production Staging & External Key Access | **HIGH** | Live SaaS credentials, Vercel project settings, Render environment, and Atlas console are unavailable in this local session. | Execute `PRODUCTION_SMOKE_TEST_REPORT.md` verification in authorized staging before customer cutover. |
