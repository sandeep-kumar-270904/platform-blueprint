const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const User = require('../models/User');
const { recordProductEvent } = require('../services/productAnalyticsService');

const telemetryLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Analytics rate limit exceeded' },
});

// POST /api/analytics/event - Consented, deduplicated, non-PII product engagement tracking
router.post('/event', authMiddleware, telemetryLimiter, async (req, res) => {
  try {
    const { eventType, module: mod, targetId = null, dedupeKey = null, metadata = {} } = req.body || {};
    const result = await recordProductEvent({
      userId: req.user.id,
      eventType,
      module: mod,
      targetId,
      dedupeKey,
      metadata,
    });
    res.status(result.recorded ? 201 : 202).json(result);
  } catch {
    res.status(202).json({ recorded: false, reason: 'ignored' });
  }
});

// POST /api/analytics/pilot/enroll - Enroll authenticated account into a pilot cohort with clear status
router.post('/pilot/enroll', authMiddleware, telemetryLimiter, async (req, res) => {
  try {
    const cohort = String(req.body?.cohort || 'pilot-cohort-1').trim().slice(0, 60) || 'pilot-cohort-1';
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const alreadyEnrolled = Boolean(user.isPilotParticipant);
    user.isPilotParticipant = true;
    if (!user.pilotCohort) {
      user.pilotCohort = cohort;
    }
    await user.save();

    if (!alreadyEnrolled) {
      await recordProductEvent({
        userId: user._id,
        eventType: 'pilot_joined',
        module: 'onboarding',
        dedupeKey: `pilot_join:${user._id}`,
        metadata: { isPilot: true, source: cohort },
      });
    }

    res.json({
      enrolled: true,
      alreadyEnrolled,
      pilotCohort: user.pilotCohort,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to join pilot cohort', error: err.message });
  }
});

module.exports = router;
