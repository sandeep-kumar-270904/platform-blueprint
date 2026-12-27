# StudentHub — Infrastructure Cost & Operational Efficiency Assessment (Phase 8)

*(Zero confirmed live hosting bills exist in this local workspace; items below document architectural cost drivers and practical optimization controls rather than invented dollar forecasts.)*

## Cost Drivers & Architecture Efficiency
1. **Frontend Hosting (Vercel Static Vite CDN):** Zero compute overhead (SSR unused); minimal egress cost aside from `dist/assets/react-pdf.browser` (`1.46 MB`) + service worker precache (`8.09 MB`).
2. **Backend Hosting (Render Persistent Web Service + Persistent Disk):** Persistent Node process + attached Disk required for Socket.IO, embedded cron jobs, and local `uploads/`. Vertical scaling (`1` instance) avoids needing managed Redis until concurrent Socket.IO demand exceeds single-node capacity.
3. **Database Hosting (MongoDB Atlas):** M10+ dedicated cluster recommended for automated snapshots/PITR & VPC security vs shared starter tiers (`M0`/`M2`).
4. **AI Usage Controls (`Gemini` / `Claude`):** Protected by backend-only keys, `GeminiUsage` `50 calls/day/feature` user cap, and Express route `aiLimiter` (`5` requests / 15 min) preventing runaway token bills.
5. **External Cron API Consumption (`CronService` / `learningResourceCron`):** RSS/news fetcher runs every 15m (can skip NewsAPI if key unset); YouTube sync runs daily at `2 AM`; review fraud check runs hourly.
6. **Payment Fees (`Stripe`):** Percentage + per-transaction fee on checkout; idempotent `StripeEvent` deduplication prevents accidental double payouts or refund errors.

## High-ROI Cost & Efficiency Optimizations
- Remove unused packages (`zod`, `@stripe/stripe-js` vs `package.json` audit; `PH1-CFG-02`) and move PDF viewer dependencies cleanly to dynamic user-triggered imports.
- Prune old notifications (`>90d` read notification cron in `server.js`) and `NewsArticle` / `SyncLog` growth periodically so database storage tier remains bounded.
