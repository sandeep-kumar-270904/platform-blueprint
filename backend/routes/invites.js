const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const auth = require('../middleware/auth');
const Invite = require('../models/Invite');
const StudyGroup = require('../models/StudyGroup');
const { getMyInvites, respondToInvite } = require('../controllers/teamInviteController');
const {
  createInvite,
  getInvitePreviewByToken,
  acceptInviteByToken,
  isGroupOwnerOrAdmin,
  getEffectiveInviteStatus
} = require('../services/inviteService');
const { toIdString } = require('../services/socialPrivacyService');

// Preserve existing TeamHunt invite routes
router.get('/me', auth, getMyInvites);
router.put('/:id/respond', auth, respondToInvite);

// POST /api/invites - Create a platform friend invite or study group invite
router.post('/', auth, async (req, res) => {
  try {
    const {
      type = 'platform_friend',
      inviteeEmail = null,
      targetUserId = null,
      studyGroupId = null,
      communityId = null,
      classroomId = null,
      eventId = null,
      role = 'member',
      note = '',
      expiresInDays = 7,
      maxUses = 1
    } = req.body;

    const invite = await createInvite({
      inviterId: req.user.id,
      type,
      inviteeEmail,
      targetUserId,
      studyGroupId,
      communityId,
      classroomId,
      eventId,
      role,
      note,
      expiresInDays,
      maxUses,
      io: req.io
    });

    res.status(201).json({
      invite,
      inviteUrl: `/invite/${invite.token}`
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message || 'Server error creating invitation' });
  }
});

// GET /api/invites/sent - List invitations created by logged-in user
router.get('/sent', auth, async (req, res) => {
  try {
    const invites = await Invite.find({ inviter: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('studyGroup', 'name category privacy')
      .populate('community', 'name slug category visibility')
      .populate('classroom', 'title subject scheduled_at status sessionCategory studyRoomType')
      .populate('event', 'title eventType startDate startTime venue isVirtual status')
      .populate('targetUser', 'username full_name avatar_url')
      .populate('acceptedBy.user', 'username full_name avatar_url')
      .lean();

    const formatted = invites.map((inv) => ({
      ...inv,
      status: getEffectiveInviteStatus(inv),
      inviteUrl: `/invite/${inv.token}`
    }));

    res.json({ invites: formatted });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load sent invitations', error: err.message });
  }
});

// GET /api/invites/received - Direct study group / friend invitations targeted at logged-in user
router.get('/received', auth, async (req, res) => {
  try {
    const invites = await Invite.find({
      targetUser: req.user.id,
      status: 'pending',
      expiresAt: { $gt: new Date() }
    })
      .sort({ createdAt: -1 })
      .populate('inviter', 'username full_name avatar_url university')
      .populate('studyGroup', 'name description category privacy member_limit')
      .populate('community', 'name slug description category visibility memberCount spaceCount')
      .populate('classroom', 'title subject scheduled_at status sessionCategory studyRoomType')
      .populate('event', 'title eventType startDate startTime venue isVirtual status')
      .lean();

    res.json({ invites });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load received invitations', error: err.message });
  }
});

// GET /api/invites/token/:token - Public metadata lookup for /invite/:token
router.get('/token/:token', async (req, res) => {
  try {
    const preview = await getInvitePreviewByToken(req.params.token);
    if (!preview) return res.status(404).json({ message: 'Invitation not found' });
    res.json(preview);
  } catch (err) {
    res.status(500).json({ message: 'Failed to inspect invitation', error: err.message });
  }
});

// POST /api/invites/token/:token/accept - Accept friend or study group invitation
router.post('/token/:token/accept', auth, async (req, res) => {
  try {
    const result = await acceptInviteByToken({
      token: req.params.token,
      userId: req.user.id,
      io: req.io
    });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message || 'Failed to accept invitation' });
  }
});

// POST /api/invites/:id/revoke - Revoke a pending invitation
router.post('/:id/revoke', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invitation ID' });
    }
    const invite = await Invite.findById(req.params.id);
    if (!invite) return res.status(404).json({ message: 'Invitation not found' });

    let authorized = toIdString(invite.inviter) === req.user.id;
    if (!authorized && invite.studyGroup) {
      const group = await StudyGroup.findById(invite.studyGroup).lean();
      authorized = isGroupOwnerOrAdmin(group, req.user.id);
    }
    if (!authorized && invite.community) {
      const CommunityMembership = require('../models/CommunityMembership');
      const mem = await CommunityMembership.findOne({
        community: invite.community,
        user: req.user.id,
        status: 'active',
        role: { $in: ['owner', 'admin', 'moderator'] }
      }).lean();
      authorized = Boolean(mem);
    }

    if (!authorized && invite.classroom) {
      const VirtualClassroom = require('../models/VirtualClassroom');
      const cls = await VirtualClassroom.findById(invite.classroom).select('host_id co_hosts').lean();
      if (cls) {
        authorized =
          toIdString(cls.host_id) === req.user.id ||
          (cls.co_hosts || []).some((id) => toIdString(id) === req.user.id);
      }
    }

    if (!authorized) {
      return res.status(403).json({ message: 'Not authorized to revoke this invitation' });
    }

    if (invite.status === 'accepted') {
      return res.status(400).json({ message: 'Accepted invitations cannot be revoked' });
    }

    invite.status = 'revoked';
    invite.revokedAt = new Date();
    await invite.save();

    res.json({ message: 'Invitation revoked', invite });
  } catch (err) {
    res.status(500).json({ message: 'Failed to revoke invitation', error: err.message });
  }
});

module.exports = router;
