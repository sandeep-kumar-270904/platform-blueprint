# StudentHub — Student User Guide

Welcome to StudentHub. This guide covers every verified workflow available to student accounts.

## 1. Getting Started & Onboarding
1. Create an account at `/auth?mode=signup` (or accept a peer invite / pilot link `/auth?mode=signup&pilot=pilot-cohort-1`).
2. Complete the 7-stage onboarding flow (`/onboarding`):
   - **Welcome & Basic Profile:** Name, username, and bio.
   - **Academic Info:** College/university, department, academic year/graduation year.
   - **Skills, Learning Preferences & Career Goals:** Enables personalized workspace shortcuts and recommendations.
   - Optional stages can be skipped and resumed anytime from your `/dashboard`.

## 2. Core Academic & Campus Modules
- **Learning Workspace (`/learning`):** Manage subjects, personal notes, weekly study plans, flashcard decks, and study session logs.
- **Virtual Classrooms & Study Rooms (`/classrooms`, `/study-rooms`):** Schedule or join live rooms with pre-join mic/camera checks, shared whiteboard, focus timer, polls, Q&A, and session chat.
- **Communities & Study Groups (`/communities`, `/study-groups`):** Discover open communities or join invite-only/approval groups for structured subject discussions and shared notes.
- **Events & Unified Calendar (`/events`, `/calendar`):** Register for campus workshops and hackathons with capacity enforcement, QR attendance passes, and preference-aware reminders.
- **Opportunities & Placement Prep (`/opportunities`, `/placement`):** Track job/internship applications, check eligibility criteria, practice DSA/aptitude sets, build ATS resumes (`/resume-builder`), and book mock interviews (`/mentors`).
- **StudentHub AI (`/ai`):** Ask context-aware study questions or upload readable documents (`PDF`/`TXT`). Suggested workspace actions (flashcards, study goals, note drafts) always require explicit confirmation before saving.

## 3. Privacy, Analytics Opt-Out & Pilot Feedback
- Manage profile visibility (`Public`, `Connections Only`, `Private`), search discoverability, DM permissions, and **Privacy-Conscious Product Analytics** opt-out at `/settings/privacy`.
- Export your personal data anytime (`GET /api/users/me/export` via Privacy Settings), or deactivate/delete your account safely at `/settings/account`.
- Join the Student Pilot Programme, share your non-predictable peer referral link (`SH-...`), or apply as a Campus Ambassador at `/pilot`.
- Submit bug reports, UI usability feedback, or support tickets at `/support` or `/support?tab=feedback`, and consult documentation at `/help`.
