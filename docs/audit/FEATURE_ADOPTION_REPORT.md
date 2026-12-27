# StudentHub — Feature Adoption Report (Phase 9)

*(Live production user adoption metrics are **BLOCKED / N/A** pending launch. Table maps implemented module availability and Feature-Flag / Gating controls (`SiteSettings` + env gating) at release candidate time.)*

| Module | Operational Gate / Rollout Mechanism | Current Release State |
|---|---|---|
| **Auth, Dashboard, Notes Hub, Events, Team Hunt, Q&A, Classrooms, Admin RBAC** | Always Enabled (Core Platform; `ProtectedRoute` + JWT auth + `SiteSettings.maintenanceMode` maintenance override) | **Enabled & Verified Locally** |
| **Mentors & Subscriptions Billing (`Stripe`)** | Requires live `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_{PLUS,PRO}` (otherwise `503` fail-closed) | **Gated Pending Stripe Keys** |
| **AI Tools (`Gemini`, `Claude`, `AssemblyAI`)** | Requires `GEMINI_API_KEY` / `CLAUDE_API_KEY` / `ASSEMBLYAI_API_KEY` (`503` fail-closed + `50/day` user cap) | **Gated Pending AI Keys** |
| **Google Calendar, Social OAuth, Web Push, Video (`Daily`)** | Requires client secrets / VAPID keys / Daily key (`503` fail-closed; free Jitsi room URL fallback on booking) | **Gated Pending Provider Creds** |
| **Deprecated Placeholders (`PeerBenchmarking`, `CampaignTracker`, `/payments/mock-success`)** | Retired (`410 Gone` / notice screen cleanly preventing false expectations) | **Disabled Cleanly** |
