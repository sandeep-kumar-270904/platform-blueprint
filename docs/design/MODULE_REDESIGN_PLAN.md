# StudentHub — Module-Specific Redesign Plan

This document reviews **every active module** in StudentHub individually, respecting each module's distinct purpose, functional backend dependencies, Phase 1 security boundaries, and verified backend gaps. Modules lacking mounted backend routers (`Jobs`, `Courses`, `Payments`, `Recommendations`, `Certifications`, `Workshops`, `Classes`, `QuizAssignments`, `Push`) are explicitly guarded against phantom features.

---

## Module 1: Landing & Authentication (`/`, `/auth`, `/auth/reset-password`)
* **Purpose:** Introduce StudentHub clearly and onboard/authenticate students securely.
* **Intended Users:** Prospective students, returning users, hosts, faculty, admins.
* **Primary User Actions:** Understand platform scope -> Register / Sign In / OAuth / Reset password.
* **Current UI/UX Problems (Verified):** `/auth` shows legacy `"NotesHub"` text, empty programmatic input `label: ""`, unlabeled password toggle & OAuth buttons; `/` packs `9` backdrop blurs, `7` gradients, slow `1.2s` Framer transitions, `CustomCursor`, `4s` glow loop, mojibake footer (`Ã‚Â©`), mobile back-to-top overlapping `"Terms of Service"`, and desktop header overflow.
* **Proposed Layout:** Crisp above-the-fold split hero (`order-1` headline + CTA on mobile, clean workspace preview on desktop), UTF-8 clean footer; `/auth` unified clean card centered (`max-w-md`) with `StudentHub` branding and optional OAuth.
* **Improved User Journey:** Discover `/` -> Click `Get Started` -> Clean `/auth` with visible labels & inline validation -> Smooth 3-step `/onboarding` -> `/dashboard`.
* **Required Shared Components:** `PublicShell`, `Button`, `Input`+`Label`, `Alert`, `Separator`.
* **Mobile Behavior:** Headline/CTA first; `44×44px` OAuth & password toggle buttons; `16px` input font size.
* **Accessibility Requirements:** Associate `<label htmlFor>`, `aria-label` on OAuth/eye buttons, `role="alert"` on auth errors, `h1` semantics without `80px` global reset.
* **Existing Functional Dependencies:** `/api/auth/*`, OAuth callbacks, Phase 1 CAPTCHA & lockout enforcement.
* **Missing Backend Capabilities Affecting UI:** Server CAPTCHA sitekey availability varies by env — show widget cleanly only when configured (never claim false CAPTCHA checks).
* **Acceptance Criteria:** Zero `"NotesHub"` text; zero `1280px` overflow; `axe` 0 critical/serious errors on `/` and `/auth`.

---

## Module 2: Command Center Dashboard (`/dashboard`)
* **Purpose:** Personal daily launchpad surfacing active commitments, progress, and next actions.
* **Intended Users:** Authenticated students (`Student` default; conditional host/creator/mentor banners).
* **Primary User Actions:** Resume prior task, review deadlines/sessions, act on career readiness checklist.
* **Current UI/UX Problems:** `Dashboard.tsx` eagerly imports `26` widget components (`192.31 kB` chunk), displays `23` redundant sidebar links, `animate-ping` dot, equal-priority cards.
* **Proposed Layout:** Asymmetric `8+4` Command Center inside `AppShell` (`Continue Activity`, `Deadlines & Schedule`, `Active Teams/Groups` + `Readiness Rail`).
* **Improved User Journey:** Open app -> Immediately click `Continue` or `Join upcoming session` in 1 tap instead of hunting across 5 dropdowns.
* **Required Shared Components:** `AppShell`, `PageHeader`, `Card`, `StatusBadge`, `EmptyState`, `Skeleton`.
* **Mobile Behavior:** Priority-ordered single column (`Next Action` -> `Schedule` -> `Continue` -> `Checklist`).
* **Accessibility Requirements:** Landmark `<main>`, heading sequence `h1 -> h2`, static status badges (no `animate-ping`).
* **Existing Functional Dependencies:** `/api/dashboard`, `/api/events`, `/api/classrooms`, `/api/mentors`, `/api/resumes`, `/api/teams`, `/api/study-groups`.
* **Missing Backend Capabilities Affecting UI:** Lacks unified cross-module `GET /api/users/recent-activity` endpoint (use client per-user recent store wiped on logout until added); `/api/jobs` missing (do not mock jobs card).
* **Acceptance Criteria:** `<= 6` core cards on default view; lazy-load role extensions; truthful empty states for 0-record users.

---

## Module 3: Events & Hackathons (`/events`, `/events/:id`, `/events/create`, `/events/:id/manage`)
* **Purpose:** Discover, calendar-plan, register for, and host campus events & hackathons.
* **Intended Users:** Students exploring hackathons/fests; Event Hosts organizing events.
* **Primary User Actions:** Filter by category/mode/timeframe -> View detail -> RSVP / Download calendar -> Jump to Team Hunt.
* **Current UI/UX Problems (Verified):** Mobile filter/view toggle buttons `<44px` (`35.6–38.25px`); mobile Filter drawer crowds bottom items near fold; `CalendarView.tsx` has `rounded-3xl`, `backdrop-blur`, clickable `<div>`; offline state spins infinitely without Retry.
* **Proposed Layout:** Top inline search/filter strip on desktop + compact card/list/calendar view switch; clean `EventDetail` split (`Overview` + sticky `RSVP / Team Hunt` rail).
* **Improved User Journey:** Browse `/events` -> Filter -> Open `/events/:id` -> One-click contextual `"Find Teammates"` -> `/team-hunt?eventId=...`.
* **Required Shared Components:** `ModuleSearchInput`, `Drawer` (mobile filters), `Calendar`, `EmptyState` (`error` + `Retry`), `StatusBadge`.
* **Mobile Behavior:** Bottom `Drawer` filter sheet with `44px` radio/checkbox rows and sticky `Apply` button; `44×44px` view toggle buttons.
* **Accessibility Requirements:** Replace clickable `<div>` in `CalendarView.tsx` with `<button>`; label view switches (`aria-pressed`).
* **Existing Functional Dependencies:** `/api/events/*`, `/api/teams`.
* **Missing Backend Capabilities Affecting UI:** `addRoutes.js` host verification snippets unmounted — rely strictly on mounted `events` endpoints.
* **Acceptance Criteria:** All mobile interactive targets `>= 44×44px`; API error shows `Retry` button within `<=3s`.

---

## Module 4: Team Hunt (`/team-hunt`, `/teams/:id`, `/team-hunt/dashboard`, `/team-hunt/manage`)
* **Purpose:** Match hackathon & project teammates by skills, availability, and project roles.
* **Intended Users:** Hackathon participants, student project leads.
* **Primary User Actions:** Post team opening, browse compatible teams, request to join, chat in real time.
* **Current UI/UX Problems:** `SkillGapAdvisorPanel.tsx` uses `5` gradients; `TeamHuntDashboardWidget.tsx` uses `2` gradients, pulse dot, and clickable `<div>`.
* **Proposed Layout:** Two-tab discovery/my-teams workspace; clean skill-match tag strips (matched vs missing skills) + dedicated real-time Team Chat pane (`TeamChat`).
* **Improved User Journey:** Jump from Event -> Browse teams needing your skills -> Apply -> Collaborate in authenticated Socket room.
* **Required Shared Components:** `Card`, `Badge`, `Tabs`, `ChatThread`, `StatusBadge`, `EmptyState`.
* **Mobile Behavior:** Stacked team cards with bottom sticky `"Request to Join"` CTA bar on detail page; fullscreen tabbed Chat on `< 768px`.
* **Accessibility Requirements:** Replace clickable `<div>` in `TeamHuntDashboardWidget`; keyboard-navigable skill tag filters.
* **Existing Functional Dependencies:** `/api/teams/*`, Socket team rooms (authenticated in Phase 1).
* **Missing Backend Capabilities Affecting UI:** None for core flow; socket auth errors must show clear `"Reconnect"` prompt instead of silent drop.
* **Acceptance Criteria:** Zero gradients in `SkillGapAdvisorPanel`; clean empty state when zero teams match filters.

---

## Module 5: Placement Hub & OA Simulator (`/placement`, `/oa-simulator`, `/oa-results`, `/assessments`)
* **Purpose:** Centralized company placement preparation, aptitude/OA simulation, and progress tracking.
* **Intended Users:** Final/pre-final year placement candidates.
* **Primary User Actions:** Browse company prep tracks -> Take timed Aptitude OA -> Inspect score breakdown -> Draft Coding OA safely.
* **Current UI/UX Problems:** `PlacementDashboard` is `268.75 kB` with `4` gradients; `PlacementNotificationBell` duplicates `NotificationBell`; `4` placement files contain clickable `<div>`s; `OASimulationTab.tsx` / `Assessments.tsx` reference hardcoded localhost URLs and previously relied on unsafe `vm` code execution.
* **Proposed Layout:** Workspace hub with clear mode tabs (`Overview`, `Company Prep`, `Aptitude OA`, `Coding Drafts`, `Schedule`); split question navigator + timer + problem sheet inside simulator.
* **Improved User Journey:** Select track -> Complete Aptitude OA with live timer (`tabular-nums`) -> View honest analytics -> Open DSA/Interview Prep cleanly.
* **Required Shared Components:** `Tabs`, `StatusBadge`, `TimerBadge`, `Alert`, `Progress`, `Unified NotificationPopover`.
* **Mobile Behavior:** Collapsible question palette drawer in simulator; sticky bottom `Prev / Mark / Next` control bar (`>= 44px`).
* **Accessibility Requirements:** Remove clickable `<div>`s (`CommunicationLessons`, `PlacementScheduleTab`, `UnifiedSearchBar`); timer updates politely without flooding screen readers every second.
* **Existing Functional Dependencies:** `/api/placement-*`, `/api/oa`, `/api/companies`.
* **Missing Backend Capabilities Affecting UI:** **Remote untrusted code execution (`vm`) is disabled for security (Phase 1 Task 6)**. UI MUST display prominent `Draft Mode Only — Remote Execution Disabled` banner and never display fake pass/fail test outputs. Also remove dead relative calls if any hit unmounted `/api/jobs`.
* **Acceptance Criteria:** Zero fake OA coding scores; consolidated notification bell; zero clickable `<div>`s.

---

## Module 6: DSA, Interview Prep & GD Arena (`/dsa-practice`, `/interview-prep`, `/mock-interviews`, `/gd-prep`, `/company-prep/:id`)
* **Purpose:** Algorithmic problem tracking, behavioral/technical interview prep, and group discussion practice.
* **Intended Users:** Job/internship-seeking students.
* **Primary User Actions:** Filter DSA problems by pattern/difficulty, log mock interview drills, join GD practice sessions.
* **Current UI/UX Problems:** `useMockInterviews.ts` & `MockInterviews.tsx` mix `mockData` fallbacks; `GroupDiscussionPrep.tsx` contains gradient chrome; difficulty colors sometimes stand alone without text consistency.
* **Proposed Layout:** Clean table/list split with status filter bar (`Solved`, `Review`, `Todo`) on `/dsa-practice`; structured prep workspace with real session notes on Interview Prep & GD Prep.
* **Improved User Journey:** Identify weak skill on Placement Hub -> Solve targeted DSA pattern -> Schedule peer Mock/GD -> Log honest reflection.
* **Required Shared Components:** `Table`, `Tabs`, `StatusBadge`, `Dialog`, `EmptyState`.
* **Mobile Behavior:** Problem list switches cleanly to compact cards showing `[Difficulty Badge + Topic + Status]`; GD room controls sit in `>= 44px` bottom bar.
* **Accessibility Requirements:** Never represent difficulty/solved status by dot color alone (`Easy` / `Medium` / `Hard` text always shown).
* **Existing Functional Dependencies:** `/api/dsa`, `/api/interview-prep`, `/api/gd`, `/api/gd-live`, `/api/question-bank`.
* **Missing Backend Capabilities Affecting UI:** Separate clearly where mock interviews rely on client-side local rehearsal vs backend persistence (`mockData` removal/labeling so users know what saves to account).
* **Acceptance Criteria:** Honest labeling of local rehearsal vs server-saved progress; WCAG AA contrast on dark code blocks.

---

## Module 7: Resume, Cover Letters, Portfolio & Application Tracker (`/resume-builder`, `/cover-letters`, `/portfolio-builder`, `/application-tracker`)
* **Purpose:** Author ATS-friendly resumes, cover letters, public portfolios, and track job/internship applications.
* **Intended Users:** All students preparing applications.
* **Primary User Actions:** Edit structured resume sections -> Live preview PDF -> Run ATS check -> Build portfolio -> Track application status.
* **Current UI/UX Problems:** `PDFRenderer.tsx` mixes `24` hardcoded hexes; `CoverLetterList.tsx` has clickable `<div>`; `ATSScoreChecker`, `CompanyResumeTips`, `ResumeManager` use relative `/api` fetch calls; `react-pdf.browser` is `1,457.01 kB` heavy; `Recommendations`, `Certifications`, `Workshops`, `DeveloperAPI` routers are unmounted in backend.
* **Proposed Layout:** Desktop 50/50 resizable editor + isolated light-paper `.pdf-print-sheet` preview; contextual links between Resume Builder, Cover Letters, and Application Tracker.
* **Improved User Journey:** Edit resume -> Verify ATS checklist -> Export PDF -> Track applications cleanly in Kanban/Table toggle.
* **Required Shared Components:** `ResizablePanelGroup`, `Tabs`, `Form`+`Input`, `Table`, `Button` (`loading` state), `EmptyState`.
* **Mobile Behavior:** Segmented `[Edit Form | Live Preview]` top switcher (`44px` height); stacked section reorder controls (`Up`/`Down` buttons).
* **Accessibility Requirements:** Replace clickable `<div>` in `CoverLetterList.tsx`; full keyboard reordering alternatives alongside drag-and-drop; PDF preview includes accessible HTML text summary fallback.
* **Existing Functional Dependencies:** `/api/resumes`, `/api/cover-letters`, `/api/portfolios`, `/api/feedback`.
* **Missing Backend Capabilities Affecting UI:** **`recommendations.js`, `certifications.js`, `workshops.js`, and `developerApi.js` are unmounted in `server.js`** — hide or badge those sub-tabs (`Recommendations`, `Certification Wallet`, `Workshops`, `Developer API`) as unavailable until owner enables their backend routers; fix relative `/api` calls to use centralized API client base URL.
* **Acceptance Criteria:** `react-pdf` strictly code-split (never loaded outside Resume/Note preview); isolated `.pdf-print-sheet` stays crisp white in app dark mode; zero phantom unmounted sub-features.

---

## Module 8: Virtual Classrooms & Study Groups (`/classrooms`, `/classroom/:id`, `/study-groups`, `/study-groups/:id`)
* **Purpose:** Real-time and async faculty classrooms, peer study cohorts, classroom recaps, and authenticated group chat.
* **Intended Users:** Students, Faculty/Teachers (`TeacherDashboard`).
* **Primary User Actions:** Join classroom/study group -> Access materials/recap -> Participate in live session & chat.
* **Current UI/UX Problems (Verified):** Offline `/classrooms` spins infinitely without error/retry UI; `MeetingRoom.tsx` contains `5` backdrop blurs; old `classes.js` commented out in backend (`classrooms.js` is the active one).
* **Proposed Layout:** Clean `My Active Classrooms` + `Discover Groups` grid; focused `VirtualClassroom` stage with collapsible right `MeetingSidebar` (Chat / Participants / Notes tabs).
* **Improved User Journey:** Dashboard upcoming class card -> 1-click enter room -> Smooth WebRTC/Socket room state with clear audio/chat controls.
* **Required Shared Components:** `Card`, `Tabs`, `Sheet` (mobile sidebar), `EmptyState` (`error`+`Retry`), `StatusBadge`.
* **Mobile Behavior:** Video/stage anchored top + swipeable/tabbed bottom panel (`Chat`, `Resources`, `Members`); `>= 44px` media mute/leave buttons.
* **Accessibility Requirements:** Screen-reader live region (`aria-live="polite"`) for new incoming chat messages (rate-limited announcements); keyboard focusable mute/end-call controls.
* **Existing Functional Dependencies:** `/api/classrooms/*`, `/api/study-groups/*`, `/api/live-sessions/*`, authenticated Socket classroom/group handlers.
* **Missing Backend Capabilities Affecting UI:** Ensure classroom links never route to removed `classes.js` endpoints.
* **Acceptance Criteria:** Offline `/classrooms` displays Retry alert cleanly; zero `backdrop-blur` clutter on meeting controls.

---

## Module 9: Notes Hub, Learning Resources & Roadmaps (`/notes`, `/learning-resources`, `/roadmaps`, `/ai-learning-paths`)
* **Purpose:** Share verified study notes, curated learning resources, and structured learning roadmaps.
* **Intended Users:** Students studying coursework or self-paced tracks; contributors uploading notes.
* **Primary User Actions:** Search/filter notes & resources -> Preview PDF -> Rate/Bookmark -> Upload notes -> Follow roadmap milestones.
* **Current UI/UX Problems (Verified):** Offline `/learning-resources` fails silently/infinitely; `NoteUploadDialog` & `BatchUploadDialog` use clickable `<div>` dropzones; `AILearningPaths.tsx` uses gradients; `OpportunityMappingCard` references missing Jobs module.
* **Proposed Layout:** Clean filter rail + resource cards showing subject, semester, file type, and rating (`tabular-nums`); milestone checklist timeline on `/roadmaps`.
* **Improved User Journey:** Search topic -> Open note preview (lazy PDF viewer) -> Save/bookmark -> Jump to related quiz or roadmap step.
* **Required Shared Components:** `ModuleSearchInput`, `MediaUploader` (semantic `<button>` + `<input type="file">`), `EmptyState`, `Progress`, `Pagination`.
* **Mobile Behavior:** Collapsible filter drawer (`44px` triggers); inline PDF preview switches to clean page-by-page viewer or external open button.
* **Accessibility Requirements:** Keyboard-accessible file uploader displaying exact allowed MIME/size constraints (`NoteUploadDialog`, `BatchUploadDialog`).
* **Existing Functional Dependencies:** `/api/notes`, `/api/learning-resources`, `/api/learning-paths`, `/api/roadmaps`, `/api/uploads`.
* **Missing Backend Capabilities Affecting UI:** Deprecated `courses.js` stays unmounted; `syllabus.js` unmounted; `OpportunityMappingCard` must not link dead `/jobs` actions until `/api/jobs` exists.
* **Acceptance Criteria:** Accessible upload dropzone via keyboard `Enter`/`Space`; clear Retry on API failure.

---

## Module 10: Quiz Hub, Live Arena & Tournaments (`/quizzes`, `/live-quiz*`, `/tournaments`, `/question-bank`, `/challenges`)
* **Purpose:** Self-paced quizzes, real-time Kahoot-style live quiz rooms, tournaments, and peer challenges.
* **Intended Users:** Students competing/practicing; Hosts running live sessions.
* **Primary User Actions:** Browse/create quiz -> Host or join Live Quiz by code -> Answer timed questions -> View verified leaderboard.
* **Current UI/UX Problems:** `AdminQuizModeration.tsx`, `QuizAnalyticsDashboard.tsx`, `QuizAssignmentDashboard.tsx`, `AdminQuizzesOverview.tsx` exist in `src/pages/` as unreachable routes tied to unmounted `adminQuizModeration.js`, `quizAssignments.js`, `quizCollections.js`, `quizSeries.js`.
* **Proposed Layout:** High-focus quiz runner layout (`64px` top progress/timer bar, centered question card `max-w-2xl`, clear `A/B/C/D` answer buttons with `48px` height and keyboard shortcuts `1–4`).
* **Improved User Journey:** Join quiz -> Clean distraction-free play state -> Instant feedback + detailed answer review.
* **Required Shared Components:** `Progress`, `RadioGroup` / answer button group, `StatusBadge`, `Table` (leaderboard).
* **Mobile Behavior:** Full-width stacked `A/B/C/D` options (`>= 48px` tall, `12px` spacing to prevent mis-taps under time pressure).
* **Accessibility Requirements:** No color-only correctness indicators (pair emerald/red with `CheckCircle2`/`XCircle` + `"Correct"`/`"Incorrect"` text); configurable/visible timer warnings.
* **Existing Functional Dependencies:** `/api/quizzes`, `/api/attempts`, `/api/tournaments`, `/api/question-bank`, `/api/challenges`, Socket live quiz room.
* **Missing Backend Capabilities Affecting UI:** Keep unmounted quiz assignments/collections/series unexposed; do not link unreachable pages.
* **Acceptance Criteria:** Zero mis-tap adjacent touch issues on `390×844`; full keyboard `1–4` / `Arrow` + `Enter` quiz play.

---

## Module 11: Creators Zone, Community, Forum, Q&A & Tech News (`/creators`, `/community`, `/forum`, `/qa-board`, `/news`)
* **Purpose:** Student content creators, discussions, Q&A boards, and curated tech news feed.
* **Intended Users:** Student readers, writers/creators, peer helpers.
* **Primary User Actions:** Browse creators/posts -> React/comment/ask questions -> Publish content (`CreatorDashboard`).
* **Current UI/UX Problems (Verified):** `/creators` clips `"For You"` tab (`"For Yo"`) at `1280px`; offline `/creators` fails silently; `CreatorCard.tsx` uses `5` backdrop blurs & clickable `<div>`; duplicate `CreatorAnalytics.tsx` (`pages/` vs `components/creators/`) with `8`+`7` hardcoded hexes; `PostItem`, `ImageGallery`, `RichComposer` use clickable `<div>`s.
* **Proposed Layout:** Focused `max-w-4xl` feed + clean category tabs (`px-4`, zero negative clipping); card density tuned for scanability (avatar, role badge, concise summary, engagement metrics).
* **Improved User Journey:** Browse `For You` / `Trending` seamlessly -> Open post/profile -> Bookmark or reply with clean composer.
* **Required Shared Components:** `Tabs`, `Card`, `Dialog` (`ImageGallery` migrated to Radix `Dialog`), `EmptyState`, `StatusBadge`.
* **Mobile Behavior:** Edge-to-edge swipeable tab strip without left-edge clip; `44×44px` upvote/bookmark/share buttons.
* **Accessibility Requirements:** Fix clickable `<div>`s in `PostItem`, `ImageGallery`, `RichComposer`, `CreatorCard`, `CollectionsModal`; lightboxed gallery focus-trapped in `Dialog` with image `alt` descriptions.
* **Existing Functional Dependencies:** `/api/creators`, `/api/forum`, `/api/qa`, `/api/news`.
* **Missing Backend Capabilities Affecting UI:** `adminNews.js` unmounted; `successStories.js` unmounted (`SuccessStoriesPage` should guard/report cleanly if backend returns 404).
* **Acceptance Criteria:** `"For You"` tab 100% unclipped at `1280×800` & `390×844`; zero duplicate `CreatorAnalytics` styling divergence.

---

## Module 12: Innovation Hub & Skill Swap (`/innovation-hub`, `/skill-swap`)
* **Purpose:** Ideation boards, live brainstorm rooms, idea circles, and peer-to-peer skill bartering.
* **Intended Users:** Student builders, interdisciplinary learners.
* **Primary User Actions:** Pitch idea, join brainstorm circle, offer/request skill swap match.
* **Current UI/UX Problems:** `BrainstormRooms.tsx`, `IdeaLiveChat.tsx`, `PresenceIndicator.tsx`, `TeamChat.tsx` emit continuous `animate-pulse`/`animate-bounce` distractions.
* **Proposed Layout:** Structured Kanban/list card board for Innovation Hub + clear `Offering <-> Seeking` split pill cards on Skill Swap.
* **Improved User Journey:** Post skill offer -> Match peer -> Open real-time chat/session.
* **Required Shared Components:** `Card`, `Badge`, `Tabs`, `ChatThread`, `StatusBadge`.
* **Mobile Behavior:** Single-column idea/swap cards with persistent search + quick `"Post Idea / Swap"` floating primary action clear of bottom nav.
* **Accessibility Requirements:** Replace infinite bounce/pulse presence animations with crisp solid status pills (`"Online"`, `"In Room"`).
* **Existing Functional Dependencies:** `/api/ideas`, `/api/brainstorm`, `/api/idea-circles`, `/api/innovation`, `/api/skill-swap`, Socket brainstorm/skill-swap rooms.
* **Missing Backend Capabilities Affecting UI:** Unmounted commented stubs (`// /api/skills`, `// /api/projects`) remain absent; use mounted `skill-swap` & `innovation` APIs strictly.
* **Acceptance Criteria:** Zero continuous pulse/bounce animations in active rooms.

---

## Module 13: Mentorship & Alumni Network (`/mentors`, `/alumni/connections`, `/ama-sessions`, `/ask-alumni`)
* **Purpose:** Connect students with senior mentors & alumni for 1:1 bookings, AMAs, and career guidance.
* **Intended Users:** Students seeking advice; Verified Alumni/Mentors.
* **Primary User Actions:** Filter mentors by company/domain -> Book session -> Join AMA / Alumni thread.
* **Current UI/UX Problems:** `mockMentorData.ts` exists alongside real APIs; `MentorChat.tsx` & `CollegeAlumniDirectory.tsx` animate status indicators continuously.
* **Proposed Layout:** Clean filterable mentor directory cards (`Role @ Company`, `Verified` badge, `Topics`, `Book Session`) + dedicated My Bookings drawer/tab.
* **Improved User Journey:** Filter mentor -> Inspect availability & reviews -> Book -> Receive confirmation reflected on Dashboard Command Center.
* **Required Shared Components:** `Card`, `Avatar`, `StatusBadge`, `Calendar`+TimeSlot picker, `EmptyState`.
* **Mobile Behavior:** Swipeable/stackable filter chips + sticky `"Book Session"` footer on mentor profile sheet.
* **Accessibility Requirements:** Verified alumni/mentor badges pair color with `CheckCircle2` + `"Verified Alumni"` label; keyboard-navigable date/slot picker.
* **Existing Functional Dependencies:** `/api/mentors`, `/api/mentor`, `/api/mentor-community`, `/api/amas`, `/api/alumni`, `/api/alumni/connections`.
* **Missing Backend Capabilities Affecting UI:** Remove mock mentor fallbacks in production builds or label clearly when sandboxed; note `PublicRecommendationForm` (`recommendations.js`) remains unmounted pending owner decision.
* **Acceptance Criteria:** Clear error/empty states without silent mock fallback impersonating real mentors.

---

## Module 14: College Insights, Comparison & Scholarships (`/college-insights`, `/compare-colleges`, `/scholarships`)
* **Purpose:** Compare colleges, read verified student reviews/Q&A, track college applications, and discover scholarships.
* **Intended Users:** Incoming applicants, transferring students, scholarship seekers.
* **Primary User Actions:** Search colleges -> Side-by-side Compare -> Inspect cutoff/placement/hostel insights -> Track scholarships.
* **Current UI/UX Problems:** `CampusInsights.tsx` contains `6` hardcoded hexes; `CollegeCard` / `CollegeRecommenderDialog` / `RealityCheck` use blur/gradient clutter; `CollegeQA.tsx` has clickable `<div>`.
* **Proposed Layout:** Filterable directory + horizontal sticky-header side-by-side comparison matrix (`/compare-colleges`).
* **Improved User Journey:** Compare 2–3 colleges -> Check Q&A + scholarships -> Deep-link directly to near-campus Hostels.
* **Required Shared Components:** `Table` (comparison matrix), `Card`, `Dialog`, `chart.tsx`, `EmptyState`.
* **Mobile Behavior:** Comparison matrix stacks paired attributes cleanly (`2` colleges visible with selector dropdowns rather than crushed 4-column horizontal tables).
* **Accessibility Requirements:** Replace clickable `<div>` in `CollegeQA.tsx`; semantic `<th scope="col">` / `<th scope="row">` inside comparison matrix.
* **Existing Functional Dependencies:** `/api/colleges`, `/api/comparisons`, `/api/college-applications`, `/api/college-qa`, `/api/scholarships`, `/api/scholarships/circles`.
* **Missing Backend Capabilities Affecting UI:** `scholarshipTrust.js` & `dataSources.js` & `reviews.js` are unmounted — do not wire unmounted trust-score endpoints or dead review-edit controls until mounted.
* **Acceptance Criteria:** Tokenized chart colors on insights views; accessible table markup.

---

## Module 15: Accommodation — Hostels, Room Rentals & Roommate Finder (`/hostels`, `/room-rentals`, `/roommate-finder`, `/saved-hostels`)
* **Purpose:** Find verified hostels, private room rentals, booking/rental agreements, and compatible roommates.
* **Intended Users:** Relocating students, hostel/property owners.
* **Primary User Actions:** Search/map-browse listings -> Inspect photos & reviews -> Send inquiry / agreement -> Complete roommate compatibility quiz.
* **Current UI/UX Problems:** `HostelCard` (`4` blurs), `RoomRentals` (`4` blurs), `HostelsMapView` (`2` `rounded-3xl`), `RoommateFind` (`225.14 kB` + separate CSS), missing `alt` attributes in `HostelFormModal` & `RoomRentalFormModal`, clickable `<div>`s in `HostelFormModal`, `RoomRentalFormModal`, `RoommateProfileForm`, `RoommateProfileQuiz`, plus hardcoded localhost API/image URLs across `8` files.
* **Proposed Layout:** Split `List + Map` toggle on desktop (no cramped mini-map), crisp listing cards with explicit price/distance/amenity icons, step-by-step wizard for Roommate Quiz.
* **Improved User Journey:** Filter by college proximity & budget -> View verified photos cleanly -> Save or chat in authorized rental chat.
* **Required Shared Components:** `Card`, `Dialog` (gallery), `Stepper`, `RadioGroup` (`44px` cards), `EmptyState`.
* **Mobile Behavior:** Toggle `[List | Map]` bar (`44px` height); image carousel swipeable with visible `1/N` indicator.
* **Accessibility Requirements:** Mandatory `alt` tags on every listing/preview photo; replace clickable `<div>` quiz choices with Radix `RadioGroupItem` / `<button>`; centralize media URL resolver instead of hardcoded `localhost`.
* **Existing Functional Dependencies:** `/api/hostels`, `/api/room-rentals`, `/api/room-bookings`, `/api/room-agreements`, `/api/room-rental-chats`, `/api/room-rental-reviews`, `/api/roommates/*`.
* **Missing Backend Capabilities Affecting UI:** `roommateAnalytics.js` & `roommateCalendar.js` are unmounted in `server.js` — keep roommate analytics/calendar subviews disabled or clearly scoped to mounted `/api/roommates/*` routes.
* **Acceptance Criteria:** Zero missing `alt` attributes; zero clickable `<div>` quiz controls; central env-driven API/upload URLs.

---

## Module 16: Campus Repair, Wellness & Daily Hacks (`/repair`, `/wellness`, `/daily-hacks`)
* **Purpose:** Local campus repair provider directory plus daily student wellness & productivity utilities.
* **Intended Users:** Campus residents & daily students.
* **Primary User Actions:** Browse repair providers -> Inspect service sheet/contact -> Log daily hacks / wellness trackers.
* **Current UI/UX Problems:** Duplicate `/repair` route in `src/App.tsx` (lines 315 & 357); `Repair.tsx` uses gradients + `mockRepairData.ts`; `ProviderDetailsSheet.tsx` has missing `img` `alt` and clickable `<div>`.
* **Proposed Layout:** Clean `max-w-5xl` service cards with category pills (`Laptop`, `Phone`, `Cycle`, `Appliances`) + clean right-side `Sheet` for provider details.
* **Improved User Journey:** Select device issue -> Open verified provider sheet -> Call/message cleanly.
* **Required Shared Components:** `Card`, `Sheet`, `Badge`, `EmptyState`.
* **Mobile Behavior:** Full-width cards + bottom `Sheet` (`44px` action buttons).
* **Accessibility Requirements:** Add `alt` to provider photo in `ProviderDetailsSheet.tsx`; convert clickable `<div>`s to `<button>`.
* **Existing Functional Dependencies:** `/api/repair`, user wellness/local endpoints where mounted.
* **Missing Backend Capabilities Affecting UI:** Ensure `/repair` fetches mounted `/api/repair` directly without silently falling back to `mockRepairData.ts` as real live providers if the API errors.
* **Acceptance Criteria:** Duplicate `/repair` route removed from `App.tsx`; zero missing `alt`s.

---

## Module 17: Career AI, Settings, Profile, Messaging & Admin (`/ai-mentor`, `/career-simulator`, `/profile`, `/settings`, `/messages`, `/admin`)
* **Purpose:** AI career coaching, account/security settings, 1:1 messaging, and platform moderation/analytics.
* **Intended Users:** Students (Profile/Settings/AI/Messaging) and Admins/Institution staff (Admin panel).
* **Primary User Actions:** Update profile & security/sessions -> Message peers/mentors -> Admin reviews moderation queues & analytics.
* **Current UI/UX Problems:** `AdminAnalyticsHub.tsx` uses `6` hardcoded hexes; `7` admin components use continuous `animate-pulse`/`bounce` dots; `SecuritySettings.tsx` has `4` hexes; `SettingsLayout.tsx` & `BillingSettings.tsx` exist unrouted; `DeveloperSettings.tsx` is routed while `developerApi.js` is unmounted; `NotificationSettings.tsx` references unmounted `push.js`.
* **Proposed Layout:** Unified `/settings` tabs (`Profile`, `Account & Security`, `Notifications`, `Privacy`) inside `max-w-3xl`; clean Role-gated `/admin` sidebar/tabs with tokenized Recharts tables & charts.
* **Improved User Journey:** Avatar menu -> `/settings` -> Clear security controls (password/sessions/logout-all) without orphan links.
* **Required Shared Components:** `Tabs`, `Form`, `Table`, `chart.tsx` (`<figure>` + table fallback), `StatusBadge`, `AlertDialog`.
* **Mobile Behavior:** Settings sub-tabs stack into horizontal scrollable pill bar (`min-h-11`); Admin tables scroll horizontally inside contained wrappers.
* **Accessibility Requirements:** Chart data-table toggles on `AdminAnalyticsHub`; explicit `AlertDialog` confirmations for destructive admin/account actions.
* **Existing Functional Dependencies:** `/api/users`, `/api/auth`, `/api/career*`, `/api/admin/*`, `/api/notifications`.
* **Missing Backend Capabilities Affecting UI:** Hide or mark `Web Push` toggle (`push.js` unmounted), `Developer API Keys` (`developerApi.js` unmounted), and keep `BillingSettings` / `payments.js` unmounted/archived.
* **Acceptance Criteria:** Clean `/settings` shell; zero hardcoded hexes in `AdminAnalyticsHub` and `SecuritySettings`; zero infinite pulse animations in Admin queues.
