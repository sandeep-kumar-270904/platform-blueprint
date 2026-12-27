# StudentHub — Backup Monitoring Log (Phase 9)

| Date | Target | Check Status | Findings / Limitations |
|---|---|---|---|
| **2026-12-27** | Production MongoDB Atlas Cloud Backup | **BLOCKED (Unprovisioned)** | Live production Atlas cluster has not yet been provisioned; backup schedule & snapshot alerts must be enabled at cluster setup (`M10+` recommended). |
| **2026-12-27** | Render Persistent Disk Snapshots (`uploads/`, `private_uploads/`) | **BLOCKED (Unprovisioned)** | Render Persistent Disk snapshots must be enabled when provisioning `studenthub-api`. |
| **2026-12-27** | Local Persistent Dev Storage (`backend/.local-mongodb`) | **OBSERVED OK** | Survived multiple server restarts cleanly during Phase 6–8 local testing (`200` on `/api/ready`). |
