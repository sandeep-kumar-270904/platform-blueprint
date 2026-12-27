# StudentHub — Notification & Web Push Integration Report (Phase 6)

**Scope:** `backend/services/notificationService.js`, `backend/routes/notifications.js`, `backend/routes/push.js`, `backend/models/Notification.js`, `backend/workers/{slotExpirationWorker,quoteExpirationWorker}.js`, `src/pages/NotificationSettings.tsx`, `src/components/notifications/NotificationBell.tsx`.

## 1. Phase 6 Repairs Applied
1. **Added Missing `notificationService.notifyUser` Export:** `quoteExpirationWorker.js` and `controllers/repairController.js` called `notificationService.notifyUser(userId, payload)`, which threw `TypeError` because only `sendNotification` and `createNotification` were exported. Added `exports.notifyUser = (userId, payload) => sendNotification({ userId, ...payload })`.
2. **Completed `Notification.type` Schema Enum:** Added `'repair_update'`, `'repair_slot_expired'`, `'annual_reflection'`, and `'alert'` so repair quote workers, slot expiration workers, resume health monitor, and annual reflection jobs persist notifications cleanly without Mongoose `ValidationError`.
3. **Mounted `/api/push` & Removed Hardcoded Demo VAPID Keys:**
   - Fixed broken `require('../middleware/authMiddleware')` -> `require('../middleware/auth')` in `backend/routes/push.js`.
   - Mounted `app.use('/api/push', require('./routes/push'))` in `backend/server.js`.
   - Removed static fallback demo VAPID keys on backend (`push.js`) and frontend (`NotificationSettings.tsx`); added `GET /api/push/vapid-public-key` returning `503` when unconfigured.
4. **Dead Web Push Subscription Pruning:** `notificationService.js` now automatically pulls (`$pull`) `410 Gone` / `404` push endpoints from `User.webPushSubscriptions`.

## 2. Multi-Channel Pipeline
- **In-App:** Persists in `Notification` collection + real-time emit to `user:{userId}` via Socket.IO (honoring per-category toggles, roommate digests, post muting, and UTC `quiet_hours`).
- **Email Rollup:** Queues `deliveryChannels: ['email']`, processed every minute by `cronService.processPendingEmails()`.
- **Web Push:** `web-push` delivery across stored `PushSubscription` / `user.webPushSubscriptions` when VAPID keys are configured.
