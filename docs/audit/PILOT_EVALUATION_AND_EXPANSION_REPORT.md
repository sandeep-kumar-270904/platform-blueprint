# StudentHub — Pilot Evaluation & Institutional Expansion Assessment (Phase 11H)

**Evaluation Date:** 2027-01-02  
**Evaluated Baseline:** `platform-blueprint` (Phases 1–11 implementation)  
**Recommended Decision:** **`Continue Pilot (Controlled Student & Single-Cohort Rollout)`**

---

## 1. Purpose & Honest Data Baseline

This evaluation applies the Phase 11H framework strictly to **verified codebase state, real database telemetry infrastructure, and local verification results**. Because live external student pilot cohorts have not yet completed a multi-week field trial in cloud production, StudentHub deliberately **does not fabricate student adoption curves, WAU/MAU numbers, or satisfaction ratings**. Instead, this report records:
1. The exact metrics and decision thresholds wired into `GET /api/admin/governance/product-analytics`.
2. Verified pre-pilot technical, operational, and UX findings from live testing.
3. Concrete triggers required to transition from **Controlled Pilot** to **Broader Multi-College Rollout**.

---

## 2. Evaluation Across Required Dimensions

| Dimension | Current Verified State | Evidence & Grounded Findings |
|---|---|---|
| **User Adoption & Activation (`11A/11D`)** | **Ready for controlled cohort intake** | Public landing (`Index.tsx`) removes fabricated testimonials (`VERIFIED_WORKFLOW_CARDS` only) and routes students/coordinators to `/pilot` & `/auth?mode=signup`. Dashboard `/api/dashboard/recommendations` surfaces personalized next actions (`complete_onboarding`, `join_first_community`, `pilot_program`) using real authorized DB queries. |
| **Engagement & Retention Tracking (`11C/11H`)** | **Live measurement ready (`null` until cohort runs)** | `ProductEvent` + `productAnalyticsService.js` measures deduplicated `wau`, `mau`, `stickinessPct`, 7-stage onboarding drop-off funnel, `day7RetentionPct` (`null` when 7–37d cohort size is `0`), and underused modules while honoring `privacySettings.allowProductAnalytics = false` opt-out strictly. |
| **Feedback & Support Triage (`11B/9D/9E`)** | **Verified operational workflow** | Students report bugs/usability friction via `/support?tab=feedback` (`ProductFeedback` & `SupportTicket`), while moderators triage priority, duplicates, and resolution in `/admin?section=support` without leaking `internalNotes`. |
| **Reliability & Performance (`10C–10G`)** | **Verified stable locally** | Full `npm run verify` passes (`27/27` Vitest, `38/38` Jest, `0` TS/ESLint/build errors); `opsHealthCheck.js` confirms `/api/health` and `/api/ready`; `phase10G` adds grouped error telemetry, client `ErrorBoundary` reporting, stuck-job flags, and `SEV-1/SEV-2` alerts. |
| **Multi-College Readiness (`11E`)** | **Isolation implemented & tested; live multi-tenant pilot unexecuted** | `checkInstitutionScope()` enforces `college_admin` isolation across `/users`, `/institution`, `/institutions`, and `/product-analytics`. Cross-college queries return `403` (`phase11LaunchAdoption.test.js`). Legacy single-campus / ANITS data remains compatible via `configKey: 'default'`. |
| **Growth & Ethical Referrals (`11F`)** | **Verified non-abusive attribution** | Replaced unbacked wallet cash rewards with cryptographic `SH-...` referral links, 7-day attribution caps, self-referral blocking, and an Ambassador approval workflow granting aggregate link metrics with zero admin PII privileges. |
| **External Hosting & Live Services** | **Gmail API & MongoDB verified locally; Render/Vercel/TURN pending dashboard setup** | Live Gmail OAuth2 & Gmail REST API (`studenthub.official.support@gmail.com`) and MongoDB Atlas are verified locally. Production Render (`render.yaml`) + Vercel env vars, `GEMINI_API_KEY`, and open-source/free TURN relay (`VITE_ICE_SERVERS_JSON` e.g. `coturn`) still require dashboard provisioning. |

---

## 3. Automated Rollout Decision Thresholds (`computeProductEngagementMetrics`)

The governance platform automatically evaluates real database telemetry into three transparent states:

1. **`continue_pilot` (Current Baseline Classification):**
   - Active while real registered student cohort `< 15` users or before a 7-day retention cohort (`day7CohortSize >= 1`) exists.
   - Focus: Run a controlled 1–2 week pilot with initial campus students, collect `/support?tab=feedback` bug/usability reports, and monitor `underusedModules` in `/admin?section=pilot-growth`.
2. **`improve_before_expansion`:**
   - Triggered if unresolved open `bug_report` submissions reach `>= 5` OR observed `day7RetentionPct < 20%`.
   - Focus: Resolve onboarding drop-off friction, broken workflows, or latency issues flagged by pilot users before adding new colleges.
3. **`proceed_with_rollout`:**
   - Triggered once real cohort volume reaches `>= 50` active users, observed `day7RetentionPct >= 30%` (where cohort data exists), open bug reports remain `<= 2`, and live Render/Vercel/Atlas production health & backups are active.

---

## 4. Documented Expansion Risks

1. **Google Gmail Quota & OAuth Publishing Status:** `emailService.js` now uses Google Gmail REST API (`googleapis` over HTTPS `443`) + OAuth2 SMTP fallback as the primary email transport (`studenthub.official.support@gmail.com`), avoiding third-party paid email dependencies like Resend. Note: consumer `@gmail.com` accounts allow ~500 emails/day (Google Workspace ~2,000/day), and Google Cloud OAuth apps left in **Testing** mode expire refresh tokens after 7 days unless published (**In Production**) or using a Google Workspace account.
2. **Classroom Media Across Campus NATs:** Real-time WebRTC requires a self-hosted `coturn` or free-tier TURN relay (`VITE_ICE_SERVERS_JSON`) for strict university Wi-Fi firewalls.
3. **Single-Instance Socket State:** Current deployment targets 1 stateful Render container; horizontal scaling beyond 1 instance requires `@socket.io/redis-adapter` + `DISABLE_CRONS=true` on extra replicas.

---

## 5. Final Phase 11 Recommendation

**Decision: `Continue Pilot` (Execute Controlled Student Cohort & Single-Institution Validation)**  
StudentHub has complete public positioning, opt-in/opt-out privacy controls, deduplicated engagement analytics, scoped multi-college administration, ethical peer referral attribution, Google Gmail REST API + OAuth2 email delivery, and comprehensive documentation (`docs/guides/*`). Execute a controlled pilot with the configured Gmail account, observe real student onboarding & Week-1 retention in `/admin?section=pilot-growth`, and only then trigger multi-college onboarding.
