const express = require('express');
const router = express.Router();
const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');
const authMiddleware = require('../middleware/auth');

function getConfiguredVapidKeys() {
  const publicVapidKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateVapidKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (!publicVapidKey || !privateVapidKey) return null;
  return { publicVapidKey, privateVapidKey };
}

const initialVapid = getConfiguredVapidKeys();
if (initialVapid) {
  webpush.setVapidDetails('mailto:support@studenthub.local', initialVapid.publicVapidKey, initialVapid.privateVapidKey);
}

// @route   GET /api/push/vapid-public-key
// @desc    Expose public VAPID key only when configured
router.get('/vapid-public-key', (_req, res) => {
  const keys = getConfiguredVapidKeys();
  if (!keys) {
    return res.status(503).json({
      configured: false,
      message: 'Web Push is unavailable because VAPID keys are not configured on this server.'
    });
  }
  return res.json({ configured: true, publicKey: keys.publicVapidKey });
});

// @route   POST /api/push/subscribe
// @desc    Subscribe user to web push
router.post('/subscribe', authMiddleware, async (req, res) => {
  try {
    const keys = getConfiguredVapidKeys();
    if (!keys) {
      return res.status(503).json({
        message: 'Web Push is unavailable because VAPID keys are not configured on this server.'
      });
    }

    const subscription = req.body;
    if (!subscription || typeof subscription.endpoint !== 'string' || !subscription.keys) {
      return res.status(400).json({ message: 'Valid push subscription payload required' });
    }

    const existingSub = await PushSubscription.findOne({ endpoint: subscription.endpoint });
    if (existingSub) {
      if (existingSub.userId.toString() !== req.user.id) {
        existingSub.userId = req.user.id;
        await existingSub.save();
      }
      return res.status(200).json({ success: true, message: 'Subscription already exists' });
    }

    const newSub = new PushSubscription({
      userId: req.user.id,
      endpoint: subscription.endpoint,
      keys: subscription.keys
    });
    await newSub.save();

    res.status(201).json({ success: true, message: 'Subscribed successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error subscribing to push' });
  }
});

// @route   POST /api/push/unsubscribe
// @desc    Unsubscribe user from web push
router.post('/unsubscribe', authMiddleware, async (req, res) => {
  try {
    const { endpoint } = req.body || {};
    await PushSubscription.deleteOne({ userId: req.user.id, endpoint });
    res.status(200).json({ success: true, message: 'Unsubscribed successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error unsubscribing from push' });
  }
});

// @route   POST /api/push/test
// @desc    Test send push notification
router.post('/test', authMiddleware, async (req, res) => {
  try {
    const keys = getConfiguredVapidKeys();
    if (!keys) {
      return res.status(503).json({
        message: 'Web Push delivery is unavailable because VAPID keys are not configured on this server.'
      });
    }
    webpush.setVapidDetails('mailto:support@studenthub.local', keys.publicVapidKey, keys.privateVapidKey);

    const subscriptions = await PushSubscription.find({ userId: req.user.id });
    if (subscriptions.length === 0) {
      return res.status(404).json({ message: 'No subscriptions found' });
    }

    const payload = JSON.stringify({
      title: 'Test Notification',
      body: 'This is a test web push notification!',
      icon: '/vite.svg',
      data: { url: '/' }
    });

    const sendPromises = subscriptions.map((sub) =>
      webpush
        .sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload)
        .catch(async (err) => {
          if (err.statusCode === 410 || err.statusCode === 404) {
            await PushSubscription.deleteOne({ _id: sub._id });
          }
        })
    );

    await Promise.all(sendPromises);
    res.status(200).json({ success: true, message: 'Test notification sent' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error sending push notification' });
  }
});

module.exports = router;
