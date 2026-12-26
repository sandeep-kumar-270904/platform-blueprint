# StudentHub — Missing & Broken Backend Features (Phase 2)

Catalogs backend endpoints, services, business logic, and security controls that are absent, broken, or missing authorization.

---

## 1. Missing Backend Routes & Routers Required by Active Frontend Routes
| Missing Endpoint / Router | Feature ID | Frontend Caller(s) | Observed Status | Priority |
|---|---|---|---|---|
| `GET/POST /api/jobs*` (`jobs` router) | `F-049` | `JobsPortal.tsx`, `useJobs.ts`, `JobCard.tsx`, `OpportunityMappingCard.tsx` | `404 Not Found` (`Job` & `JobApplication` models exist, `routes/jobs.js` missing) | P1 |
| `POST /api/recruiter/verify` (`recruiter` router) | `F-050` | `RecruiterVerify.tsx:41` | `404 Not Found` (`PH2-DIS-01`) | P1 |
| `/api/testimonials*` (`testimonials` router) | `F-061` | `PublicTestimonialForm.tsx`, `TestimonialManager.tsx` | `404 Not Found` (`PH2-DIS-02`) | P2 |
| `/api/campaigns` & `/api/peer-benchmarking` | `F-059` | `CampaignTracker.tsx`, `PeerBenchmarking.tsx` | Missing (`SH-011`; UI disabled cleanly) | P3 |
| `/api/wellness*` | `F-096` | `Wellness.tsx` | Missing (`E` Frontend-only check) | P3 |

---

## 2. Missing Helper / Broken Production Handlers & Stubs
| Defect / Missing Logic | Feature ID | File & Lines | Impact | Priority |
|---|---|---|---|---|
| **Undefined `isMentorBookingReady(m)` Helper** | `F-044`, `F-063` | `backend/routes/mentors.js:93, 164, 184` | **`500 ReferenceError: isMentorBookingReady is not defined`** breaks Mentor Directory, Recommendations & Mock Interview booking (`PH2-BE-01`). | **P0** |
| **Broken Webhook Middleware & Auth (`/daily`, `/assemblyai`)** | `F-034` | `backend/server.js:527`, `backend/routes/webhooks.js:129-192` | `express.json()` never runs for `/daily` & `/assemblyai`; missing webhook auth (`PH1-BE-03`). | **P0** |
| **Sandboxed Code Execution Service Disabled** | `F-042` | `backend/services/codeExecutionService.js:1-43` | Intentionally returns `unavailable` until isolated container/microVM runner is provisioned. | P2 |
| **Empty Stub Controllers (`complianceController`, `scholarshipCircleController`)** | `F-075`, `F-076` | `backend/controllers/{compliance,scholarshipCircle}Controller.js` | Two 2-line stub files with empty bodies (`SH-009`). | P2 |
| **Route Ambiguity `/api/repair/providers`** | `F-095` | `backend/routes/repairRoutes.js` | `GET /api/repair/providers` matches `/:id` (`500 Server Error`) instead of `/api/repair` (`200`). | P2 |

---

## 3. Missing Backend Authorization, Verification & Webhook Security
| Missing Protection | Feature ID | File & Lines | Verified Evidence | Priority |
|---|---|---|---|---|
| **Admin Auth/RBAC Missing on Site Content CMS** | `F-096` | `backend/routes/adminSiteContent.js:1-146`, `server.js:806` | Anyone can mutate global `SiteSettings`, `maintenanceMode`, & navigation (`PH1-SEC-01`). | **P0** |
| **Admin RBAC Commented Out on Roommate Moderation** | `F-094` | `backend/routes/roommateAdmin.js:7`, `server.js:803` | Live probe confirmed logged-in student received **`200`** on `GET /api/admin/roommates/verification-requests` (`PH1-SEC-04`). | **P0** |
| **Stripe Webhook Accepts Unsigned Payloads When Secret Missing** | `F-067` | `backend/routes/webhooks.js:15-30` | Parses raw unverified JSON into `checkout.session.completed` confirmation (`SH-001`). | **P0** |
| **Direct Tier Mutation Without Payment Verification** | `F-066` | `backend/routes/subscriptions.js:6-29` | Live probe confirmed `POST /create-checkout-session` saves `subscriptionTier = 'pro'` (`200`) with zero Stripe session (`SH-002`). | **P0** |
| **Unauthenticated Event Sync & Weak AI Search Guards** | `F-073`, `F-086` | `routes/events.js:14-22`, `routes/colleges.js:676-715` | `POST /events/sync` lacks `[authMiddleware, adminMiddleware]` (`PH1-SEC-02`); `POST /colleges/recommend` allows ReDoS & unauthenticated AI calls (`PH1-SEC-03`). | **P0** |
| **Note Comment Helpful Missing Ownership Check** | `F-020` | `backend/routes/noteComments.js:170-181` | Any user can toggle `comment.is_helpful` without owning parent `Note` (`SH-007`). | **P0** |
| **Missing Real OTP Delivery in Placement Referrals & Roommates** | `F-048`, `F-094` | `routes/placementReferrals.js:49`, `roommateVerificationController.js:7` | Hardcoded `"123456"` OTP (`SH-003`) and `Math.random` + in-memory `Map` + `console.log` (`SH-004`). | **P0** |
