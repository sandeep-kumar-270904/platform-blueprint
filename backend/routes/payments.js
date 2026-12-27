const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const User = require('../models/User');
const Quiz = require('../models/Quiz');

function getConfiguredStripe() {
  const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!stripeKey || stripeKey.startsWith('sk_test_mock') || stripeKey === 'sk_test_unconfigured') {
    return null;
  }
  return require('stripe')(stripeKey);
}

// Create checkout session for Subscription (entitlement is granted only by verified Stripe webhook)
router.post('/create-checkout-session', authMiddleware, async (req, res) => {
  try {
    const stripe = getConfiguredStripe();
    const priceId = (process.env.STRIPE_PRICE_PRO || process.env.STRIPE_PRICE_PLUS || '').trim();
    if (!stripe || !priceId) {
      return res.status(503).json({
        message: 'Paid checkout is unavailable because Stripe billing is not configured on this server.'
      });
    }

    const user = await User.findById(req.user.id).select('email');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'subscription',
      success_url: `${frontendUrl}/dashboard?subscription=success`,
      cancel_url: `${frontendUrl}/dashboard?subscription=cancelled`,
      client_reference_id: req.user.id,
      metadata: {
        purpose: 'subscription',
        userId: req.user.id,
        tier: process.env.STRIPE_PRICE_PRO ? 'pro' : 'plus'
      },
      customer_email: user.email
    });

    return res.json({ id: session.id, url: session.url });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to initialize checkout session' });
  }
});

// Disabled: paid entitlements must never be self-granted via a mock endpoint
router.post('/mock-success', authMiddleware, (_req, res) => {
  return res.status(410).json({
    message: 'Direct mock entitlement activation is disabled. Subscriptions activate exclusively via verified Stripe webhooks.'
  });
});

// Purchase a single paid quiz via Stripe Checkout (no free bypass)
router.post('/purchase-quiz', authMiddleware, async (req, res) => {
  try {
    const stripe = getConfiguredStripe();
    if (!stripe) {
      return res.status(503).json({
        message: 'Paid quiz checkout is unavailable because Stripe billing is not configured on this server.'
      });
    }

    const { quizId } = req.body || {};
    const quiz = await Quiz.findById(quizId);
    if (!quiz || !quiz.price || quiz.price <= 0) {
      return res.status(400).json({ error: 'Invalid paid quiz or price' });
    }

    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: { name: quiz.title || 'Paid Quiz Access' },
          unit_amount: Math.round(quiz.price * 100)
        },
        quantity: 1
      }],
      mode: 'payment',
      client_reference_id: req.user.id,
      metadata: { purpose: 'quiz_purchase', quizId: String(quiz._id), userId: req.user.id },
      success_url: `${frontendUrl}/quizzes/${quizId}?purchase=success`,
      cancel_url: `${frontendUrl}/quizzes/${quizId}?purchase=cancelled`
    });

    return res.json({ id: session.id, url: session.url });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
