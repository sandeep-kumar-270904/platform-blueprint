# StudentHub — Business Continuity Plan (Phase 8)

- **Core Continuity Principle:** StudentHub degrades non-critical third-party dependencies cleanly rather than taking down the entire student portal:
  - *Gemini / Claude Outage:* Core auth, notes, events, resumes, teams, classrooms, and Q&A continue functioning; AI endpoints return `503` without corrupting saved records (`PH1-INT-01`).
  - *Google Calendar / Daily Video Outage:* Free/paid session bookings succeed cleanly using built-in meeting links while skipping optional calendar sync.
  - *NewsAPI / DEV.to Outage:* Internal events, notes, and curated database feeds stay online cleanly (`DevToProvider` / `newsFetcherService` catch & bound errors).
- **Maintenance Mode UI (`src/components/layout/MaintenanceMode.tsx`, `/api/site-content`):** Admins can toggle site-wide maintenance notice when planned DB maintenance or recovery requires pausing student mutations.
- **Operator Ownership:** Maintain at least two team administrators with independent access to GitHub, Vercel, Render, MongoDB Atlas, Stripe, and domain registrar accounts.
