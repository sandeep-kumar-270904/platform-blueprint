const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const isNotBanned = require('../middleware/isNotBanned');
const InterviewExperience = require('../models/InterviewExperience');
const CompanyPrep = require('../models/CompanyPrep');
const { buildSafeRegex } = require('../utils/regexSafety');

function serializeExperience(exp, viewerUserId) {
  const isAnon = Boolean(exp.isAnonymous);
  const isSelf = viewerUserId && String(exp.author?._id || exp.author) === viewerUserId;
  return {
    _id: exp._id,
    companyId: exp.companyId || null,
    companyName: exp.companyName || exp.companyId?.name || 'Company',
    role: exp.role || '',
    recruitmentType: exp.recruitmentType || 'full-time',
    title: exp.title,
    outcome: exp.outcome,
    rounds: exp.rounds || [],
    topicsCovered: exp.topicsCovered || [],
    questionsAsked: exp.questionsAsked || [],
    prepResources: exp.prepResources || [],
    advice: exp.advice || '',
    summary: exp.summary || '',
    isAnonymous: isAnon,
    userSubmittedLabel: true,
    status: exp.status,
    reportCount: exp.reportCount || 0,
    isOwner: isSelf,
    author: isAnon
      ? { _id: null, full_name: 'Anonymous Contributor', username: 'anonymous' }
      : exp.author,
    createdAt: exp.createdAt
  };
}

// GET /api/interview-experiences - Search & filter approved user-submitted interview experiences
router.get('/', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const { company = '', role = '', recruitmentType = '', search = '', status = 'approved' } = req.query;
    const isAdmin = req.user?.role === 'admin';
    const filter = {};

    if (isAdmin && ['pending', 'approved', 'rejected', 'removed', 'all'].includes(String(status))) {
      if (status !== 'all') filter.status = String(status);
    } else {
      filter.status = 'approved';
    }

    const andClauses = [];
    if (company && String(company).trim()) {
      const rx = buildSafeRegex(String(company).trim().slice(0, 60), 'i');
      andClauses.push({ companyName: { $regex: rx } });
    }
    if (role && String(role).trim()) {
      const rx = buildSafeRegex(String(role).trim().slice(0, 60), 'i');
      andClauses.push({ role: { $regex: rx } });
    }
    if (recruitmentType && recruitmentType !== 'all') {
      andClauses.push({ recruitmentType: String(recruitmentType) });
    }
    if (search && String(search).trim()) {
      const rx = buildSafeRegex(String(search).trim().slice(0, 80), 'i');
      andClauses.push({
        $or: [
          { companyName: { $regex: rx } },
          { role: { $regex: rx } },
          { title: { $regex: rx } },
          { summary: { $regex: rx } },
          { topicsCovered: { $regex: rx } }
        ]
      });
    }
    if (andClauses.length > 0) filter.$and = andClauses;

    const docs = await InterviewExperience.find(filter)
      .populate('companyId', 'name companyType')
      .populate('author', 'full_name username avatar_url role')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      experiences: docs.map((d) => serializeExperience(d, req.user?.id))
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load interview experiences', error: err.message });
  }
});

// GET /api/interview-experiences/mine - Current user's submitted experiences (including pending)
router.get('/mine', authMiddleware, async (req, res) => {
  try {
    const docs = await InterviewExperience.find({ author: req.user.id })
      .populate('companyId', 'name')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ experiences: docs.map((d) => serializeExperience(d, req.user.id)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load your experiences', error: err.message });
  }
});

// POST /api/interview-experiences - Submit a user/alumni interview experience (moderated, optionally anonymous)
router.post('/', authMiddleware, isNotBanned, async (req, res) => {
  try {
    const {
      companyId,
      companyName,
      role,
      recruitmentType = 'full-time',
      title,
      outcome = 'Shared Advice',
      rounds = [],
      topicsCovered = [],
      questionsAsked = [],
      prepResources = [],
      advice = '',
      summary = '',
      isAnonymous = false
    } = req.body || {};

    let resolvedCompanyName = typeof companyName === 'string' ? companyName.trim() : '';
    let resolvedCompanyId = null;

    if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
      const comp = await CompanyPrep.findById(companyId).select('name').lean();
      if (comp) {
        resolvedCompanyId = comp._id;
        if (!resolvedCompanyName) resolvedCompanyName = comp.name;
      }
    }

    if (!resolvedCompanyName || !title?.trim() || !role?.trim()) {
      return res.status(400).json({ message: 'Company name, role, and experience title are required.' });
    }

    const cleanRounds = Array.isArray(rounds) && rounds.length > 0
      ? rounds.filter((r) => r?.roundName?.trim() && r?.details?.trim())
      : [{ roundName: 'Overview', details: summary?.trim() || advice?.trim() || 'Shared interview preparation notes.' }];

    const exp = await InterviewExperience.create({
      companyId: resolvedCompanyId,
      companyName: resolvedCompanyName,
      role: String(role).trim(),
      recruitmentType,
      author: req.user.id,
      title: String(title).trim(),
      outcome,
      rounds: cleanRounds,
      topicsCovered: Array.isArray(topicsCovered) ? topicsCovered.filter(Boolean) : [],
      questionsAsked: Array.isArray(questionsAsked) ? questionsAsked.filter(Boolean) : [],
      prepResources: Array.isArray(prepResources) ? prepResources.filter(Boolean) : [],
      advice: String(advice || '').trim(),
      summary: String(summary || '').trim(),
      isAnonymous: Boolean(isAnonymous),
      userSubmittedLabel: true,
      status: req.user.role === 'admin' ? 'approved' : 'pending'
    });

    res.status(201).json({ experience: serializeExperience(exp.toObject(), req.user.id) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit interview experience', error: err.message });
  }
});

// POST /api/interview-experiences/:id/report - Report inappropriate or confidential content
router.post('/:id/report', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid experience ID' });
    }
    const exp = await InterviewExperience.findById(req.params.id);
    if (!exp) return res.status(404).json({ message: 'Interview experience not found' });

    const alreadyReported = exp.reportedBy.some((id) => String(id) === req.user.id);
    if (alreadyReported) {
      return res.status(400).json({ message: 'You have already reported this submission.' });
    }

    exp.reportedBy.push(req.user.id);
    exp.reportCount = (exp.reportCount || 0) + 1;
    if (req.body?.reason) {
      exp.moderationNotes = String(req.body.reason).trim().slice(0, 500);
    }
    await exp.save();

    try {
      const GovernanceReport = require('../models/GovernanceReport');
      const reportReason = String(req.body?.reason || 'Inappropriate or confidential interview experience').trim().slice(0, 400);
      await GovernanceReport.create({
        category: 'inappropriate_content',
        targetType: 'interview_experience',
        targetId: String(exp._id),
        targetUserId: exp.author || null,
        targetTitle: exp.title || exp.companyName,
        reporterId: req.user.id,
        reason: reportReason,
        status: 'submitted',
        statusHistory: [{ fromStatus: null, toStatus: 'submitted', action: 'report_submitted', reason: reportReason, actorId: req.user.id, actorName: 'Reporter (Protected)', actorRole: 'reporter' }],
      });
    } catch {
      // Ignore duplicate GovernanceReport mirrors safely
    }

    res.json({ reportCount: exp.reportCount, message: 'Submitted for moderation review' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to report experience', error: err.message });
  }
});

// PATCH /api/interview-experiences/:id/moderate - Admin moderation (approve, reject, remove)
router.patch('/:id/moderate', authMiddleware, async (req, res) => {
  try {
    const User = require('../models/User');
    const { hasAnyPermission } = require('../config/rbac');
    const actor = await User.findById(req.user.id).select('role adminRole governanceRole customPermissions banned deletedAt').lean();
    if (!hasAnyPermission(actor, ['moderate_content', 'publish_opportunities'])) {
      return res.status(403).json({ message: 'Moderator privileges required.' });
    }
    const { status, moderationNotes } = req.body || {};
    if (!['approved', 'rejected', 'removed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid moderation status' });
    }

    const exp = await InterviewExperience.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status,
          ...(moderationNotes !== undefined ? { moderationNotes: String(moderationNotes).trim() } : {})
        }
      },
      { returnDocument: 'after' }
    ).lean();
    if (!exp) return res.status(404).json({ message: 'Interview experience not found' });
    res.json({ experience: serializeExperience(exp, req.user.id) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to moderate experience', error: err.message });
  }
});

module.exports = router;
