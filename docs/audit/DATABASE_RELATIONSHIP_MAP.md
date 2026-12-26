# StudentHub — Database Relationship Map (Phase 3)

Authoritative ownership, foreign-key references, cardinality, and deletion semantics across core StudentHub collections.

---

## 1. Root Identity (`User`) Relationships
| Owner Model | Referenced Model | FK Field(s) | Cardinality | Delete / Integrity Rule |
|---|---|---|---|---|
| **Auth & Profile** | `User` (`_id`) | Root identity | 1:1 | Soft delete via `deletedAt` + PII anonymization in `POST /api/settings/delete-account` (`settings.js:145`) preserving forum/community attribution as `"Deleted User"`. |
| `AuthEvent` | `User` | `userId` | N:1 | Audit trail retained on security events (`login_success`, `login_failed`, `password_changed`, `account_deleted`). |
| `Notification` | `User` | `userId` | N:1 | 30-day TTL/cron cleanup in `server.js`. |
| `NotificationPreference` | `User` | `user_id` | 1:1 | Upserted on preference saves (`settings.js`). |

## 2. Learning, Notes, Quizzes & Classrooms
| Owner / Record | Parent / Target | FK Field(s) | Ownership Rule | Cascade / Cleanup Behavior |
|---|---|---|---|---|
| `Note` | `User` | `user_id` | Owner (`user_id === req.user.id`) or Admin | File upload stored in `UploadedDocument` / local disk. |
| `NoteComment` | `Note`, `User` | `note_id`, `user_id` | Comment author edits/deletes; **Note owner (`Note.user_id`)** or Admin toggles `is_helpful` (`SH-007` fixed) | Comment votes tracked in `CommentVote`. |
| `Quiz` | `User` | `createdBy` | Creator or Admin | Referenced by `QuizAttempt.quiz` and `LiveSession.quiz`. |
| `QuizAttempt` | `Quiz`, `User`, `LiveSession` | `quiz`, `user`, `sourceLiveSession` | User owns attempt | Archived via `archiveQuizAttempts` job. |
| `VirtualClassroom` | `User` | `host_id`, `co_hosts[]` | Verified Host (`is_verified_host`) or Admin creates; Host/Co-host manages | Participations stored in `ClassroomParticipant` (`classroom_id`, `user_id`). |

## 3. Career, Placement, Resumes & Mentorship
| Owner / Record | Parent / Target | FK Field(s) | Ownership Rule | Integrity Note |
|---|---|---|---|---|
| `Resume` / `ResumeVersion` | `User` | `user_id` | Owner (`user_id === req.user.id`) | `DeveloperToken` (`userId`, `resumeId`) grants scoped token access; `RecommendationLetter` embeds sanitized snapshot. |
| `EssayResponse` / `ScholarshipTemplate` | `User`, `EssayResponse` | `userId`, `originalEssayId` | Owner | **`PH1-DB-01` Fixed:** `ScholarshipTemplate.originalEssayId` now cleanly references `'EssayResponse'`. |
| `ReferrerProfile` | `User`, `CompanyPrep` | `user`, `company` | Unique compound `(user, company)`; Owner verifies work OTP | `ReferralRequest` stores immutable `resumeSnapshot` + `requester` + `referrer_profile`. |
| `MentorProfile` | `User` | `user_id` *(unique)* | Owner applies; Admin approves (`verificationStatus: 'approved'`) | Re-approval triggered if `pricePerHour` or `expertise` changes. |
| `MentorBooking` | `MentorProfile`, `User` | `mentorId`, `menteeId` | Mentee/Mentor scoped; `PayoutTracking` created only on webhook payment | `slotExpirationWorker` releases expired unpaid `requested` holds. |

## 4. Innovation, Community, Events & Housing
| Owner / Record | Parent / Target | FK Field(s) | Ownership Rule | Integrity Note |
|---|---|---|---|---|
| `Team` / `TeamMember` / `TeamApplication` | `User`, `Team`, `Event` | `creator`, `team_id`, `user_id`, `applicant` | Creator manages team & applicants; members stored in `TeamMember` | Command Center `/my-collaborations` aggregates `TeamMember`, `Team`, `TeamApplication`, and `Idea.collaborators`. |
| `Idea` | `User` | `owner`, `collaborators[].user` | Owner | Pre-delete hooks cascade remove `IdeaComment`, `IdeaUpvote`, `IdeaSave`. |
| `Event` / `EventRegistration` | `User`, `Event` | `organizer`, `event`, `user` | Organizer/Admin manages event; registrations capacity-checked | Reminders run via `server.js` cron. |
| `RoommateProfile` | `User` | `user` *(unique)* | Owner | Now stores hashed `.edu` OTP metadata (`select: false`); admin ID queue backed by `RoommateVerificationRequest` (`roommateAdmin.js` admin-gated). |
| `RepairProvider` / `RepairRequest` / `QuoteRequest` | `User`, `RepairProvider` | `userId`, `providerId` | User owns requests/quotes; Admin verifies providers | `quoteExpirationWorker` expires stale quote holds; `2dsphere` index on `location.coordinates`. |
