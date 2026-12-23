# StudentHub — Phase 4 Unresolved Issues & Limitations

1. **Pre-existing Full-Repo `npm run lint` Failures (`15` errors):** Untouched legacy files (`LinkPreview.tsx`, `RichText.tsx`, `CreatorMediaAndBody.tsx`, `NotificationSettings.tsx`, `tailwind.config.ts`) still fail repo-wide ESLint; Phase 4 scoped files pass with `0` errors.
2. **Desktop Dropdown Pointer Note:** `Header.tsx` uses Radix `NavigationMenuTrigger`, which opens on hover or keyboard focus/`Enter` and toggles shut on a direct click while hovered; works cleanly via hover or keyboard navigation.
3. **Standalone Pages Previously Omitting `<Header />`:** Approximately `37` specialized/sub-pages (including settings subpages and quiz players) do not render `<Header />` inside their own JSX; interactive browser checks covered `/`, `/dashboard`, and `/events`.
4. **Missing Unified Server Recent-Activity Endpoint:** Backend does not yet expose `GET /api/users/recent-activity`; cross-module `"Continue where you left off"` currently persists up to `3` visited routes per `user.id` in `localStorage` and wipes cleanly on sign-out (`clearAllRecentModulesStorage`).
5. **Intentionally Omitted / Unmounted Modules:** `/jobs` (`backend/routes/jobs.js` absent) and `/quiz/classes` (`backend/routes/classes.js` unmounted) remain excluded from Phase 4 navigation, and Coding OA execution stays Draft Mode only.
6. **Live Admin/Recruiter Role Browser Testing:** Verified via automated unit tests (`shellNavigation.test.tsx`); live seeded admin/recruiter login checks skipped to avoid modifying database/auth records.
