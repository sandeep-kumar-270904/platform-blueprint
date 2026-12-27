# StudentHub — Security Incident Log (Phase 9)

*(Logs live security incidents post-deployment and tracks pre-launch exposure findings cleanly.)*

| ID | Date | Classification | Description & Evidence | Resolution Status |
|---|---|---|---|---|
| **SEC-PRE-01 (`IR-03`)** | Pre-Launch Backlog | Historical Git Secret Exposure | Early repository commits (`bae6ce0`..`1c3f745`) committed `backend/.env` values (current `HEAD` does not track `.env`). | **OPEN (Pre-Launch Mandatory):** Rotate all historical credentials & purge git history before live launch (`FINAL_RELEASE_ASSESSMENT.md`). |
| **SEC-PRE-02** | `2026-12-27` | Live Production Incidents | Zero runtime security breaches (application not yet exposed on live public production domain). | N/A |
