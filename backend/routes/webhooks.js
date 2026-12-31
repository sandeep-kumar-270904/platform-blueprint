const express = require('express');
const crypto = require('crypto');
const axios = require('axios');
const router = express.Router();
const MentorBooking = require('../models/MentorBooking');
const PayoutTracking = require('../models/PayoutTracking');
const MentorProfile = require('../models/MentorProfile');
const StripeEvent = require('../models/StripeEvent');
const User = require('../models/User');
const notificationService = require('../services/notificationService');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY || 'sk_test_unconfigured');

function timingSafeMatch(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) {
    return false;
  }
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function resolveStripeCustomerUser(customerId, emailFallback = null) {
  if (emailFallback && typeof emailFallback === 'string') {
    const byEmail = await User.findOne({ email: emailFallback.trim().toLowerCase() });
    if (byEmail) return byEmail;
  }
  return null;
}

function tierFromStripeObject(obj) {
  const metaTier = obj?.metadata?.tier;
  if (['free', 'plus', 'pro'].includes(metaTier)) return metaTier;

  const priceId = obj?.items?.data?.[0]?.price?.id;
  if (priceId && process.env.STRIPE_PRICE_PLUS && priceId === process.env.STRIPE_PRICE_PLUS) return 'plus';
  if (priceId && process.env.STRIPE_PRICE_PRO && priceId === process.env.STRIPE_PRICE_PRO) return 'pro';
  return null;
}

// ==========================================
// 1. STRIPE WEBHOOKS
// Must remain raw body for signature verification (mounted BEFORE express.json() in server.js)
// ==========================================
router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    return res.status(503).json({ error: 'Stripe webhook verification is not configured on this server.' });
  }
  if (!sig) {
    return res.status(400).send('Webhook Error: Missing stripe-signature header');
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Atomic idempotency claim across concurrent webhook deliveries & replays
  if (event?.id) {
    try {
      const existingClaim = await StripeEvent.findOne({
        eventId: event.id,
        status: { $in: ['processing', 'processed'] }
      }).lean();
      if (existingClaim) {
        return res.json({ received: true, duplicate: true });
      }
      const retryClaim = await StripeEvent.findOneAndUpdate(
        { eventId: event.id, status: 'failed' },
        { $set: { type: event.type, status: 'processing', errorMessage: null } },
        { returnDocument: 'after' }
      );
      if (!retryClaim) {
        await StripeEvent.create({ eventId: event.id, type: event.type, status: 'processing' });
      }
    } catch (dupErr) {
      if (dupErr && dupErr.code === 11000) {
        return res.json({ received: true, duplicate: true });
      }
      throw dupErr;
    }
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;

        if (session?.metadata?.purpose === 'subscription') {
          const targetUserId = session.metadata.userId || session.client_reference_id;
          const targetTier = session.metadata.tier;
          if (targetUserId && ['plus', 'pro'].includes(targetTier)) {
            await User.findByIdAndUpdate(targetUserId, { subscriptionTier: targetTier });
            await notificationService.createNotification({
              userId: targetUserId,
              type: 'subscription_renewal',
              message: `Your ${targetTier.toUpperCase()} subscription is now active.`
            });
          }
          break;
        }

        const booking = await MentorBooking.findOne({ stripeSessionId: session.id });
        if (!booking) {
          console.error(`Booking not found for session ${session.id}`);
          break;
        }

        if (booking.status === 'requested' && booking.paymentStatus === 'pending') {
          booking.status = 'confirmed';
          booking.paymentStatus = 'paid';
          booking.pricePaid = session.amount_total ? session.amount_total / 100 : booking.pricePaid;
          booking.stripePaymentIntentId = session.payment_intent;
          booking.paymentExpiresAt = null;
          booking.meetingLink = `https://meet.studenthub.com/${booking._id}`;

          try {
            const room = await require('../services/videoService').createRoom(booking._id, booking.scheduledAt, 60);
            booking.dailyRoomId = room.name;
            booking.dailyRoomUrl = room.url;
          } catch (e) {
            console.warn('Video room provisioning skipped in Stripe webhook:', e.message);
          }

          await booking.save();

          const mentorProfile = await MentorProfile.findById(booking.mentorId).populate('user_id');
          if (mentorProfile) {
            const platformFee = booking.pricePaid * 0.10;
            await PayoutTracking.findOneAndUpdate(
              { bookingId: booking._id },
              {
                $setOnInsert: {
                  mentorId: mentorProfile._id,
                  bookingId: booking._id,
                  amountEarned: booking.pricePaid - platformFee,
                  platformFee,
                  payoutStatus: 'pending'
                }
              },
              { upsert: true, new: true }
            );

            await notificationService.createNotification({
              userId: mentorProfile.user_id._id,
              type: 'booking_confirmed',
              relatedContentId: booking._id,
              message: 'You have a new paid session booked!'
            });
          }

          await notificationService.createNotification({
            userId: booking.menteeId,
            type: 'booking_confirmed',
            relatedContentId: booking._id,
            message: 'Payment successful! Your session is confirmed.'
          });
        }
        break;
      }

      case 'checkout.session.expired': {
        const session = event.data.object;
        const booking = await MentorBooking.findOne({ stripeSessionId: session.id });
        if (booking && booking.paymentStatus === 'pending') {
          booking.status = 'cancelled';
          booking.paymentStatus = 'failed';
          booking.cancellationReason = 'Payment expired';
          booking.cancelledBy = 'system';
          booking.paymentExpiresAt = null;
          await booking.save();
        }
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object;
        const targetUserId = subscription?.metadata?.userId;
        const nextStatus = subscription?.status;
        const resolvedTier = ['canceled', 'unpaid', 'incomplete_expired'].includes(nextStatus)
          ? 'free'
          : tierFromStripeObject(subscription);

        if (targetUserId && resolvedTier) {
          await User.findByIdAndUpdate(targetUserId, { subscriptionTier: resolvedTier });
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object;
        const targetUserId = subscription?.metadata?.userId;
        if (targetUserId) {
          await User.findByIdAndUpdate(targetUserId, { subscriptionTier: 'free' });
          await notificationService.createNotification({
            userId: targetUserId,
            type: 'subscription_failure',
            message: 'Your subscription has ended and your account has been reverted to the Free plan.'
          });
        }
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        const subMetaUserId = invoice?.subscription_details?.metadata?.userId || invoice?.metadata?.userId;
        const targetUser = subMetaUserId
          ? await User.findById(subMetaUserId)
          : await resolveStripeCustomerUser(invoice?.customer, invoice?.customer_email);
        if (targetUser) {
          await notificationService.createNotification({
            userId: targetUser._id,
            type: 'subscription_failure',
            message: 'We could not process your subscription renewal payment. Please update your billing method.'
          });
        }
        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object;
        const subMetaUserId = invoice?.subscription_details?.metadata?.userId || invoice?.metadata?.userId;
        const subMetaTier = invoice?.subscription_details?.metadata?.tier || invoice?.metadata?.tier;
        if (subMetaUserId && ['plus', 'pro'].includes(subMetaTier)) {
          await User.findByIdAndUpdate(subMetaUserId, { subscriptionTier: subMetaTier });
          if (invoice.billing_reason === 'subscription_cycle') {
            await notificationService.createNotification({
              userId: subMetaUserId,
              type: 'subscription_renewal',
              message: `Your ${subMetaTier.toUpperCase()} subscription renewed successfully.`
            });
          }
        }
        break;
      }

      case 'charge.refunded': {
        const charge = event.data.object;
        if (charge?.payment_intent) {
          const booking = await MentorBooking.findOne({ stripePaymentIntentId: charge.payment_intent });
          if (booking && booking.paymentStatus !== 'refunded') {
            booking.paymentStatus = 'refunded';
            booking.refundStatus = 'full';
            await booking.save();
          }
        }
        break;
      }

      default:
        break;
    }

    if (event?.id) {
      await StripeEvent.findOneAndUpdate(
        { eventId: event.id },
        { $set: { status: 'processed', processedAt: new Date(), errorMessage: null } }
      );
    }

    return res.json({ received: true });
  } catch (err) {
    if (event?.id) {
      await StripeEvent.findOneAndUpdate(
        { eventId: event.id },
        { $set: { status: 'failed', errorMessage: err.message } }
      ).catch(() => {});
    }
    console.error('Webhook handler error:', err);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// ==========================================
// 2. DAILY.CO WEBHOOKS
// ==========================================
router.post('/daily', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const dailySecret = process.env.DAILY_WEBHOOK_SECRET;
    if (!dailySecret) {
      return res.status(503).json({ error: 'Daily webhook verification is not configured on this server.' });
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const sigHeader = String(req.headers['x-webhook-signature'] || '');
    const expectedSig = crypto.createHmac('sha256', dailySecret).update(rawBody).digest('base64');
    if (!timingSafeMatch(sigHeader, expectedSig)) {
      return res.status(401).json({ error: 'Invalid Daily webhook signature' });
    }

    const event = JSON.parse(rawBody.toString('utf8') || '{}');

    if (event.type === 'recording.ready-to-download') {
      const roomName = event.payload?.room_name;
      const downloadLink = event.payload?.download_link;
      if (!roomName || !downloadLink) {
        return res.status(400).json({ error: 'Missing room_name or download_link' });
      }

      const aiService = require('../services/aiService');
      const { AMASession } = require('../models/AMA');

      const booking = await MentorBooking.findOne({ dailyRoomId: roomName });
      if (booking) {
        booking.recordingUrl = downloadLink;
        await booking.save();
        await aiService.processRecording(booking._id, downloadLink, 'booking');
        return res.json({ received: true });
      }

      const ama = await AMASession.findOne({ daily_room_id: roomName });
      if (ama) {
        ama.recording_url = downloadLink;
        await ama.save();
        await aiService.processRecording(ama._id, downloadLink, 'ama');
        return res.json({ received: true });
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Daily webhook error:', err.message);
    res.status(500).send('Webhook Error');
  }
});

// ==========================================
// 3. ASSEMBLYAI WEBHOOKS
// ==========================================
router.post('/assemblyai', express.json(), async (req, res) => {
  try {
    const assemblySecret = process.env.ASSEMBLYAI_WEBHOOK_SECRET;
    if (!assemblySecret) {
      return res.status(503).json({ error: 'AssemblyAI webhook verification is not configured on this server.' });
    }

    const providedHeader = String(req.headers['x-assemblyai-secret'] || req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    if (!timingSafeMatch(providedHeader, assemblySecret)) {
      return res.status(401).json({ error: 'Invalid AssemblyAI webhook secret' });
    }

    const { transcript_id, status } = req.body || {};
    if (!transcript_id || typeof transcript_id !== 'string') {
      return res.status(400).json({ error: 'transcript_id is required' });
    }

    if (status === 'completed') {
      const aiService = require('../services/aiService');
      const apiKey = process.env.ASSEMBLYAI_API_KEY;
      if (!apiKey) return res.json({ received: true });

      const response = await axios.get(`https://api.assemblyai.com/v2/transcript/${encodeURIComponent(transcript_id)}`, {
        headers: { authorization: apiKey },
        timeout: 10000
      });

      const { text, summary, chapters } = response.data;
      await aiService.handleWebhook(transcript_id, status, summary, text, chapters);
    }

    res.json({ received: true });
  } catch (err) {
    console.error('AssemblyAI webhook error:', err.message);
    res.status(500).send('Webhook Error');
  }
});

module.exports = router;
