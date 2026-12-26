const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const MentorBooking = require('../models/MentorBooking');
const PayoutTracking = require('../models/PayoutTracking');
const MentorProfile = require('../models/MentorProfile');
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

// This needs to be raw body for signature verification!
// So it must be mounted BEFORE express.json() in server.js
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
    console.error(`Webhook signature verification failed:`, err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the event
  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;

        if (session?.metadata?.purpose === 'subscription') {
          const targetUserId = session.metadata.userId || session.client_reference_id;
          const targetTier = session.metadata.tier;
          if (targetUserId && ['plus', 'pro'].includes(targetTier)) {
            const User = require('../models/User');
            await User.findByIdAndUpdate(targetUserId, { subscriptionTier: targetTier });
          }
          break;
        }

        // Find booking by stripeSessionId
        const booking = await MentorBooking.findOne({ stripeSessionId: session.id });
        if (!booking) {
          console.error(`Booking not found for session ${session.id}`);
          break;
        }

        // Idempotency check: only confirm if pending
        if (booking.status === 'requested' && booking.paymentStatus === 'pending') {
          booking.status = 'confirmed';
          booking.paymentStatus = 'paid';
          booking.pricePaid = session.amount_total ? (session.amount_total / 100) : booking.pricePaid;
          booking.stripePaymentIntentId = session.payment_intent;
          booking.paymentExpiresAt = null; // Clear expiration hold
          
          // Generate dummy meeting link (Legacy)
          booking.meetingLink = `https://meet.studenthub.com/${booking._id}`;
          
          try {
            const room = await require('../services/videoService').createRoom(booking._id, booking.scheduledAt, 60);
            booking.dailyRoomId = room.name;
            booking.dailyRoomUrl = room.url;
          } catch (e) {
            console.error('Failed to provision Daily room in webhook:', e);
          }
          
          await booking.save();

          // Payout Ledger tracking
          const mentorProfile = await MentorProfile.findById(booking.mentorId).populate('user_id');
          if (mentorProfile) {
            const platformFee = booking.pricePaid * 0.10; // 10% fee
            await PayoutTracking.create({
              mentorId: mentorProfile._id,
              bookingId: booking._id,
              amount: booking.pricePaid - platformFee,
              platformFee: platformFee,
              currency: 'USD',
              status: 'pending'
            });

            // Notify mentor
            await notificationService.createNotification({
              userId: mentorProfile.user_id._id,
              type: 'booking_confirmed',
              relatedContentId: booking._id,
              message: `You have a new paid session booked!`
            });
          }

          // Notify mentee
          await notificationService.createNotification({
            userId: booking.menteeId,
            type: 'booking_confirmed',
            relatedContentId: booking._id,
            message: `Payment successful! Your session is confirmed.`
          });
        }
        break;
      }
      
      case 'checkout.session.expired': {
        const session = event.data.object;
        const booking = await MentorBooking.findOne({ stripeSessionId: session.id });
        
        // Release slot if expired and not paid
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
        
      default:
        console.log(`Unhandled event type ${event.type}`);
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Webhook handler error:', err);
    res.status(500).json({ error: 'Webhook processing failed' });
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
      const MentorBooking = require('../models/MentorBooking');
      const { AMASession } = require('../models/AMA');

      let booking = await MentorBooking.findOne({ dailyRoomId: roomName });
      if (booking) {
        booking.recordingUrl = downloadLink;
        await booking.save();
        await aiService.processRecording(booking._id, downloadLink, 'booking');
        return res.json({ received: true });
      }

      let ama = await AMASession.findOne({ daily_room_id: roomName });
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
      const axios = require('axios');
      
      const apiKey = process.env.ASSEMBLYAI_API_KEY;
      if (!apiKey) return res.json({ received: true });
      
      const response = await axios.get(`https://api.assemblyai.com/v2/transcript/${encodeURIComponent(transcript_id)}`, {
        headers: { authorization: apiKey }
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
