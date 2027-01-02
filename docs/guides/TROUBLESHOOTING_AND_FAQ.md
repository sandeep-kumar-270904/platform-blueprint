# StudentHub — Troubleshooting Guide & Frequently Asked Questions

## Frequently Asked Questions (Verified Behavior)

### Do I need a `.edu` email to join StudentHub?
No. Any valid email address can register for core student features. An official college domain or admin verification unlocks institution-verified status and college-scoped programs.

### How does StudentHub protect my privacy?
Under `/settings/privacy`, you control profile visibility (`Public`, `Connections Only`, `Private`), search discoverability, department/year display, contact email hiding (off by default), DM permissions, and **Privacy-Conscious Product Analytics**. Opting out prevents `ProductEvent` telemetry from recording your activity.

### Why did the AI assistant say a feature is unavailable?
AI completions require a server-side provider API key (`GEMINI_API_KEY` or configured compatible key in admin AI governance) or user key if allowed by policy. StudentHub fails safely (`503`) rather than returning fabricated answers, and never mutates your notes/goals without explicit confirmation.

### Why is Virtual Classroom audio/video struggling on campus Wi-Fi?
Direct peer-to-peer WebRTC uses Google STUN servers by default. Strict symmetric NAT or university firewalls require configuring a TURN relay via `VITE_ICE_SERVERS_JSON` (or switching the classroom transport mode to Jitsi where permitted). MeetingRoom displays an explicit warning banner whenever connection quality drops without TURN configured.

## Troubleshooting Common Issues
- **Email verification / reset email not arriving:** Check your Spam/Junk folder. In unconfigured local environments (`!EMAIL_USER` / `!RESEND_API_KEY`), emails are skipped with redacted server logs unless `MOCK_EMAIL=true` in test runs.
- **Session logged out on Render/Vercel:** Verify `VITE_API_URL` matches the backend origin without `/api` or trailing slashes, and `COOKIE_SAMESITE=none` is set when Vercel and Render use different apex domains.
- **`429 Too many requests` on feedback, inquiries, or referrals:** Rate limits protect endpoints from spam; wait 15 minutes before retrying.
- **Admin page shows "Access Restricted":** Standard student and Campus Ambassador accounts intentionally do not receive `/admin` privileges. Contact a `super_admin` or `college_admin` for role assignment.
