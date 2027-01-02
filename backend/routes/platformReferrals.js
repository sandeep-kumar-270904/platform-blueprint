const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const router = express.Router();
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { recordProductEvent } = require('../services/productAnalyticsService');

const referralApplyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: 'Too many referral attempts. Please wait a few minutes.' },
});

const ambassadorApplyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { message: 'Too many ambassador applications submitted recently.' },
});

function generateNonPredictableReferralCode() {
  return `SH-${crypto.randomBytes(6).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 10).toUpperCase()}`;
}

const ensureReferralCode = async (user) => {
  if (!user.referralCode || user.referralCode.length < 8) {
    for (let i = 0; i < 5; i += 1) {
      const candidate = generateNonPredictableReferralCode();
      const collision = await User.findOne({ referralCode: candidate, _id: { $ne: user._id } }).select('_id').lean();
      if (!collision) {
        user.referralCode = candidate;
        await user.save();
        break;
      }
    }
  }
  return user.referralCode;
};

// GET /api/platform-referrals/me - Personal referral link, accurate non-PII attribution stats, and ambassador status
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const code = await ensureReferralCode(user);

    const [referredUsersCount, referredOnboardedCount] = await Promise.all([
      User.countDocuments({ referredBy: user._id, deletedAt: null, banned: { $ne: true } }),
      User.countDocuments({ referredBy: user._id, hasCompletedOnboarding: true, deletedAt: null, banned: { $ne: true } }),
    ]);

    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
    const weeklyActiveReferredCount = await User.countDocuments({
      referredBy: user._id,
      deletedAt: null,
      banned: { $ne: true },
      lastActiveAt: { $gte: sevenDaysAgo },
    });

    res.json({
      referralCode: code,
      inviteUrl: `/auth?mode=signup&ref=${encodeURIComponent(code)}`,
      referredUsersCount,
      referredOnboardedCount,
      weeklyActiveReferredCount,
      ambassador: {
        status: user.ambassadorStatus || 'none',
        appliedAt: user.ambassadorAppliedAt || null,
        approvedAt: user.ambassadorApprovedAt || null,
        institutionId: user.ambassadorInstitutionId || user.institutionId || null,
        permissionsNote:
          user.ambassadorStatus === 'approved'
            ? 'Verified Campus Ambassador: authorized to share tracked campus invite links and view aggregate anonymous funnel metrics only.'
            : 'Apply below to coordinate verified peer onboarding at your campus (no administrative or user-PII access).',
      },
      rewardsNotice:
        'Referral tracking measures real peer signups and onboarding only; no paid credits or partner rewards are active unless officially announced.',
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load referral overview', error: err.message });
  }
});

// POST /api/platform-referrals/apply - Attribute an account within 7 days of signup without fake monetary credits
router.post('/apply', authMiddleware, referralApplyLimiter, async (req, res) => {
  try {
    const cleanCode = String(req.body?.code || '').trim().toUpperCase().slice(0, 40);
    if (!cleanCode || cleanCode.length < 6) {
      return res.status(400).json({ message: 'A valid referral code is required.' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.referredBy) {
      return res.status(400).json({ message: 'Referral attribution is already recorded for your account.' });
    }

    const createdMs = user.created_at ? new Date(user.created_at).getTime() : Date.now();
    if (Date.now() - createdMs > 7 * 86400000) {
      return res.status(400).json({ message: 'Referral codes can only be attributed within 7 days of account creation.' });
    }

    const referrer = await User.findOne({
      referralCode: cleanCode,
      deletedAt: null,
      banned: { $ne: true },
    }).select('_id referralCode');

    if (!referrer) {
      return res.status(404).json({ message: 'Referral code not found or inactive.' });
    }

    if (String(referrer._id) === String(user._id)) {
      return res.status(400).json({ message: 'You cannot attribute your own referral code.' });
    }

    user.referredBy = referrer._id;
    user.referredAt = new Date();
    await user.save();

    await recordProductEvent({
      userId: user._id,
      eventType: 'referral_attributed',
      module: 'referrals',
      targetId: String(referrer._id),
      dedupeKey: `ref_attr:${user._id}`,
      metadata: { source: 'post_signup_apply' },
    });

    res.json({
      message: 'Referral attributed successfully. Thank you for helping peers discover StudentHub.',
      attributed: true,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to apply referral code', error: err.message });
  }
});

// POST /api/platform-referrals/ambassador/apply - Apply for ethical Student Ambassador role
router.post('/ambassador/apply', authMiddleware, ambassadorApplyLimiter, async (req, res) => {
  try {
    const motivation = String(req.body?.motivation || '').trim().slice(0, 600);
    const institutionId =
      req.body?.institutionId && mongoose.Types.ObjectId.isValid(req.body.institutionId)
        ? req.body.institutionId
        : null;

    if (motivation.length < 15) {
      return res.status(400).json({
        message: 'Please briefly describe your campus community or outreach plan (at least 15 characters).',
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.ambassadorStatus === 'approved') {
      return res.status(400).json({ message: 'Your account is already approved as a Campus Ambassador.' });
    }
    if (user.ambassadorStatus === 'pending') {
      return res.status(400).json({ message: 'Your Campus Ambassador application is already pending review.' });
    }

    await ensureReferralCode(user);
    user.ambassadorStatus = 'pending';
    user.ambassadorMotivation = motivation;
    user.ambassadorInstitutionId = institutionId || user.institutionId || null;
    user.ambassadorAppliedAt = new Date();
    await user.save();

    res.status(201).json({
      message: 'Campus Ambassador application submitted for administrative review.',
      ambassadorStatus: user.ambassadorStatus,
      appliedAt: user.ambassadorAppliedAt,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit ambassador application', error: err.message });
  }
});

module.exports = router;
