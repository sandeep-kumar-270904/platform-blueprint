# StudentHub — Release Approval Record (Phase 9)

| Release Target | Candidate SHA | Approval Status | Approving Conditions Before Live Traffic |
|---|---|---|---|
| **StudentHub Release Candidate v1.0-rc1** | `b9a8ab1` + Phase 9 ops commit | **`CONDITIONALLY APPROVED FOR STAGING; HOLD PROD CUTOVER UNTIL PREREQUISITES MET`** | 1. Rotate legacy secrets committed in early Git history (`IR-03`).<br>2. Provision Atlas (`M10+`, IP/PrivateLink `SH-012`), Render Persistent Disk (`IR-01`), & valid prod env vars.<br>3. Pass staging smoke test & isolated backup restoration drill (`DRILL-001`). |
