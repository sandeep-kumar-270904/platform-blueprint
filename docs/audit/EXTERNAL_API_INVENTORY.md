# StudentHub — External API & Feed Inventory (Phase 6)

| Provider | Endpoint / SDK | Calling Module | Timeout / Guard (Phase 6 Verified) | Status |
|---|---|---|---|---|
| **Google Gemini** | `@google/generative-ai` | `services/geminiService.js`, `routes/{ai,aiPaths,quizzes,colleges,mentor,classrooms}.js`, `jobs/annualReflectionJob.js` | `20s` Promise race + exponential backoff (`geminiService.js`), daily `50/feature` limit + `503` unconfigured | Fail-closed verified; Live **BLOCKED** |
| **Anthropic Claude** | `https://api.anthropic.com/v1/messages` | `services/claudeService.js` | `12s` Axios timeout + `503` unconfigured (`claudeService.js`) | Fail-closed verified; Live **BLOCKED** |
| **AssemblyAI** | `https://api.assemblyai.com/v2/transcript` | `services/aiService.js`, `routes/webhooks.js` | `10s` Axios timeout + timing-safe webhook secret | Verified webhook auth; Live **BLOCKED** |
| **Stripe API** | `stripe` SDK (`checkout`, `refunds`, `webhooks`) | `routes/{subscriptions,mentors,webhooks,payments}.js` | Raw body HMAC + `StripeEvent` dedup + `503` unconfigured | Verified test sigs; Live **BLOCKED** |
| **Daily.co Video** | `https://api.daily.co/v1/{rooms,meeting-tokens}` | `services/videoService.js`, `routes/webhooks.js` | `10s` Axios timeout + HMAC webhook check + `503` unconfigured | Fail-closed verified; Live **BLOCKED** |
| **Google Calendar** | `googleapis` (`oauth2`, `calendar v3`) | `services/calendarService.js`, `routes/calendar.js` | AES-256-CBC encrypted tokens + `purpose` state JWT + `503` unconfigured | Verified state guard; Live **BLOCKED** |
| **Social OAuth** | Google / GitHub / LinkedIn Passport | `auth/passport.js`, `routes/auth.js` | Credential presence check + `linking_required` guard | Fail-closed verified; Live **BLOCKED** |
| **NewsAPI & RSS Feeds** | `https://newsapi.org/v2/everything` & curated RSS | `services/newsFetcherService.js`, `config/newsSources.js` | `10s` `rss-parser` & Axios timeout + spam filter + dedup | Local parser safe; NewsAPI key unset |
| **DEV.to Public API** | `https://dev.to/api/articles` | `services/providers/DevToProvider.js`, `services/eventIngestion.js` | `10s` socket timeout + composite external ID upsert | Graceful empty fallback on error |
| **YouTube Data API v3** | `https://www.googleapis.com/youtube/v3` | `services/youtubeService.js`, `jobs/learningResourceCron.js` | Skips cron if `YOUTUBE_API_KEY` unset | Live sync **BLOCKED** (key unset) |
| **OSM Nominatim Geocoding** | `https://nominatim.openstreetmap.org/search` | `routes/{hostels,roommates,roommateGroups}.js` | `8s` Axios / `AbortSignal.timeout(8000)` + `User-Agent` + privacy jitter | Non-blocking geocode fallback |
| **Configured Scholarship Feeds** | Admin `ScholarshipDataSource.apiEndpoint` | `services/apiSyncService.js`, `jobs/apiSyncJob.js` | `validatePublicHttpUrl()` SSRF check + `10s` timeout | SSRF-blocking verified in Jest |
| **CAPTCHA Providers** | Google reCAPTCHA / Cloudflare Turnstile | `backend/middleware/captcha.js`, `src/pages/Auth.tsx` | Fails closed on configured verification errors | Tested in `phase1Security.test.js` |
