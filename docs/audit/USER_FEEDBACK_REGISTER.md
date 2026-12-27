# StudentHub — User Feedback Register (Phase 9)

*(Tracks pre-launch usability/QA observations cleanly alongside future post-launch support triage categories: Confirmed Defect | Usability Problem | Missing Requirement | Feature Request | Documentation Problem | Support Request | Expectation Mismatch.)*

| Feedback ID | Date | Source | Category | Summary & Evidence | Disposition |
|---|---|---|---|---|---|
| **FB-PRE-01** | `2026-12-27` | E2E Browser Check | **Confirmed Defect** | Dashboard widget link to `/notifications` returned 404. | Fixed (`PH7-E2E-01` redirect to `/settings/notifications`). |
| **FB-PRE-02** | `2026-12-27` | Operator / Docs Review | **Documentation Problem** | `DEPLOYMENT_GUIDE.md` example `VITE_API_URL` included trailing `/api` + `0.0.0.0/0` DB rule. | Fixed (`SH-012` + clean URL format). |
| **FB-PRE-03** | `2026-12-27` | QA UX Inspection | **Usability / Perf Problem** | Large PDF/initial chunks (`1.46 MB` `react-pdf.browser`, `8.09 MB` PWA precache) slow first load on mobile networks. | Queued in `PRODUCT_IMPROVEMENT_BACKLOG.md` (`IMP-03`). |
| **FB-PRE-04** | `2026-12-27` | Audit Baseline | **Missing Requirement** | Testimonials public submission (`PublicTestimonialForm.tsx`) lacks backend `/api/testimonials*` endpoint; PeerBenchmarking & CampaignTracker retired cleanly. | Queued in `PRODUCT_IMPROVEMENT_BACKLOG.md` (`IMP-05`). |
