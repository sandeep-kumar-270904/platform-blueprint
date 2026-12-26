const express = require('express');
const router = express.Router();
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');

const STRIPE_PRICE_MAP = {
  plus: process.env.STRIPE_PRICE_PLUS || '',
  pro: process.env.STRIPE_PRICE_PRO || ''
};

// Create a Stripe Checkout session (never grants paid tiers directly without webhook confirmation)
router.post('/create-checkout-session', authMiddleware, async (req, res) => {
  try {
    const { tier } = req.body || {};
    if (!['plus', 'pro'].includes(tier)) {
      return res.status(400).json({ message: 'Invalid paid subscription tier (expected plus or pro)' });
    }

    const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
    const priceId = (STRIPE_PRICE_MAP[tier] || '').trim();
    if (!stripeKey || stripeKey.startsWith('sk_test_mock') || !priceId) {
      return res.status(503).json({
        message: 'Paid subscription checkout is currently unavailable because Stripe billing is not configured on this server.'
      });
    }

    const user = await User.findById(req.user.id).select('email subscriptionTier');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const stripe = require('stripe')(stripeKey);
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: user.email,
      client_reference_id: req.user.id,
      metadata: {
        purpose: 'subscription',
        userId: req.user.id,
        tier
      },
      success_url: `${frontendUrl}/dashboard?subscription=success`,
      cancel_url: `${frontendUrl}/dashboard?subscription=cancelled`
    });

    return res.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error('Subscription error:', error.message);
    return res.status(500).json({ message: 'Failed to create checkout session' });
  }
});

// Get current subscription status
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('subscriptionTier');
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({
      subscriptionTier: user.subscriptionTier || 'free'
    });
  } catch (error) {
    console.error('Subscription status error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
