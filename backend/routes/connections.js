const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const auth = require('../middleware/auth');
const Connection = require('../models/Connection');
const StudyGroup = require('../models/StudyGroup');
const User = require('../models/User');
const notificationService = require('../services/notificationService');
const {
  toIdString,
  getBlockedIdSet,
  isEitherBlocked,
  getUserAcceptedConnectionIds,
  formatDiscoverableUser
} = require('../services/socialPrivacyService');

const USER_PUBLIC_PROJECTION =
  'username full_name avatar_url bio role university department degree graduation_year skills interestTags institutionVerified privacySettings lastActiveAt blocked_users blockedUsers banned deletedAt';

// GET /api/connections - List accepted connections with optional search/filter
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { search = '', department = '', year = '', college = '' } = req.query;

    const me = await User.findById(userId).select('blocked_users blockedUsers').lean();
    const myBlocked = getBlockedIdSet(me);

    const connections = await Connection.find({
      status: 'accepted',
      $or: [{ userA: userId }, { userB: userId }]
    })
      .sort({ respondedAt: -1, updatedAt: -1 })
      .populate('userA', USER_PUBLIC_PROJECTION)
      .populate('userB', USER_PUBLIC_PROJECTION)
      .lean();

    const myConnIds = new Set(await getUserAcceptedConnectionIds(userId));
    const onlineUsers = req.app.get('onlineUsers');

    const normalizedSearch = String(search).trim().toLowerCase();
    const normalizedDept = String(department).trim().toLowerCase();
    const normalizedCollege = String(college).trim().toLowerCase();
    const parsedYear = year ? Number(year) : null;

    const results = [];
    for (const conn of connections) {
      const aId = toIdString(conn.userA);
      const peer = aId === userId ? conn.userB : conn.userA;
      if (!peer || peer.banned || peer.deletedAt) continue;

      const peerId = toIdString(peer);
      if (myBlocked.has(peerId) || getBlockedIdSet(peer).has(userId)) continue;

      const formatted = formatDiscoverableUser(peer, {
        connectionState: { status: 'connected', connectionId: conn._id.toString() },
        mutualConnectionsCount: 0,
        onlineUsers
      });

      if (normalizedSearch) {
        const hay = `${formatted.full_name} ${formatted.username} ${formatted.university} ${formatted.department} ${formatted.skills.join(' ')}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) continue;
      }
      if (normalizedDept && !(formatted.department || '').toLowerCase().includes(normalizedDept)) {
        continue;
      }
      if (normalizedCollege && !(formatted.university || '').toLowerCase().includes(normalizedCollege)) {
        continue;
      }
      if (parsedYear && Number(formatted.graduation_year) !== parsedYear) {
        continue;
      }

      results.push({
        _id: conn._id.toString(),
        connectedAt: conn.respondedAt || conn.updatedAt || conn.createdAt,
        note: conn.note || '',
        user: formatted,
        isMutualPeer: myConnIds.has(peerId)
      });
    }

    res.json({ connections: results, total: results.length });
  } catch (error) {
    console.error('Get connections error:', error);
    res.status(500).json({ message: 'Failed to load connections', error: error.message });
  }
});

// GET /api/connections/requests - Incoming and outgoing pending requests
router.get('/requests', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const me = await User.findById(userId).select('blocked_users blockedUsers').lean();
    const myBlocked = getBlockedIdSet(me);
    const onlineUsers = req.app.get('onlineUsers');

    const pending = await Connection.find({
      status: 'pending',
      $or: [{ userA: userId }, { userB: userId }]
    })
      .sort({ createdAt: -1 })
      .populate('userA', USER_PUBLIC_PROJECTION)
      .populate('userB', USER_PUBLIC_PROJECTION)
      .populate('requestedBy', USER_PUBLIC_PROJECTION)
      .populate('recipient', USER_PUBLIC_PROJECTION)
      .lean();

    const incoming = [];
    const outgoing = [];

    for (const conn of pending) {
      const requester = conn.requestedBy || conn.userA;
      const recipient = conn.recipient || conn.userB;
      const requesterId = toIdString(requester);
      const isOutgoing = requesterId === userId;
      const peer = isOutgoing ? recipient : requester;

      if (!peer || peer.banned || peer.deletedAt) continue;
      const peerId = toIdString(peer);
      if (myBlocked.has(peerId) || getBlockedIdSet(peer).has(userId)) continue;

      const entry = {
        _id: conn._id.toString(),
        note: conn.note || '',
        createdAt: conn.createdAt,
        user: formatDiscoverableUser(peer, {
          connectionState: {
            status: isOutgoing ? 'pending_sent' : 'pending_received',
            connectionId: conn._id.toString()
          },
          onlineUsers
        })
      };

      if (isOutgoing) outgoing.push(entry);
      else incoming.push(entry);
    }

    res.json({
      incoming,
      outgoing,
      counts: { incoming: incoming.length, outgoing: outgoing.length }
    });
  } catch (error) {
    console.error('Get connection requests error:', error);
    res.status(500).json({ message: 'Failed to load connection requests', error: error.message });
  }
});

// GET /api/connections/suggestions - Real suggested people (mutuals, college, department, skills, groups)
router.get('/suggestions', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 30);

    const me = await User.findById(userId).lean();
    if (!me) return res.status(404).json({ message: 'User not found' });

    const myBlocked = getBlockedIdSet(me);

    const existingConns = await Connection.find({
      $or: [{ userA: userId }, { userB: userId }],
      status: { $in: ['pending', 'accepted'] }
    }).select('userA userB status').lean();

    const excludedIds = new Set([userId, ...myBlocked]);
    const myAcceptedIds = [];
    for (const c of existingConns) {
      const peerId = toIdString(c.userA) === userId ? toIdString(c.userB) : toIdString(c.userA);
      excludedIds.add(peerId);
      if (c.status === 'accepted') myAcceptedIds.push(peerId);
    }

    // Friends-of-friends map for real mutual connection scoring
    const mutualCounts = new Map();
    if (myAcceptedIds.length > 0) {
      const fofConns = await Connection.find({
        status: 'accepted',
        $or: [{ userA: { $in: myAcceptedIds } }, { userB: { $in: myAcceptedIds } }]
      }).select('userA userB').lean();

      const acceptedSet = new Set(myAcceptedIds);
      for (const fc of fofConns) {
        const a = toIdString(fc.userA);
        const b = toIdString(fc.userB);
        if (acceptedSet.has(a) && !excludedIds.has(b)) {
          mutualCounts.set(b, (mutualCounts.get(b) || 0) + 1);
        }
        if (acceptedSet.has(b) && !excludedIds.has(a)) {
          mutualCounts.set(a, (mutualCounts.get(a) || 0) + 1);
        }
      }
    }

    // Peers in shared active study groups
    const sharedGroups = await StudyGroup.find({
      memberships: { $elemMatch: { user: userId, status: 'active' } }
    }).select('memberships.user memberships.status').lean();
    const sharedGroupPeers = new Set();
    for (const g of sharedGroups) {
      for (const m of g.memberships || []) {
        if (m.status === 'active') {
          const mid = toIdString(m.user);
          if (!excludedIds.has(mid)) sharedGroupPeers.add(mid);
        }
      }
    }

    const candidates = await User.find({
      _id: { $nin: Array.from(excludedIds) },
      banned: { $ne: true },
      deletedAt: null,
      'privacySettings.profileVisibility': { $ne: 'private' }
    })
      .select(USER_PUBLIC_PROJECTION)
      .sort({ lastActiveAt: -1, created_at: -1 })
      .limit(120)
      .lean();

    const mySkills = new Set(
      (me.skills || []).map((s) => (typeof s === 'string' ? s : s?.skillName || '').toLowerCase()).filter(Boolean)
    );
    const myInterests = new Set((me.interestTags || []).map((t) => String(t).toLowerCase()));
    const onlineUsers = req.app.get('onlineUsers');

    const scored = [];
    for (const candidate of candidates) {
      if (getBlockedIdSet(candidate).has(userId)) continue;
      const cid = toIdString(candidate);
      const mutual = mutualCounts.get(cid) || 0;
      const reasons = [];
      let score = mutual * 10;

      if (mutual > 0) {
        reasons.push(`${mutual} mutual connection${mutual > 1 ? 's' : ''}`);
      }
      if (me.university && candidate.university && me.university.toLowerCase() === candidate.university.toLowerCase()) {
        score += 5;
        reasons.push(`Same college`);
      }
      if (me.department && candidate.department && me.department.toLowerCase() === candidate.department.toLowerCase()) {
        score += 4;
        reasons.push(`Same department`);
      }
      if (sharedGroupPeers.has(cid)) {
        score += 4;
        reasons.push(`Shared study group`);
      }

      const candSkills = (candidate.skills || [])
        .map((s) => (typeof s === 'string' ? s : s?.skillName || '').toLowerCase())
        .filter(Boolean);
      const commonSkillCount = candSkills.filter((s) => mySkills.has(s)).length;
      if (commonSkillCount > 0) {
        score += commonSkillCount * 3;
        reasons.push(`${commonSkillCount} shared skill${commonSkillCount > 1 ? 's' : ''}`);
      }

      const commonInterests = (candidate.interestTags || []).filter((t) => myInterests.has(String(t).toLowerCase()));
      if (commonInterests.length > 0) {
        score += commonInterests.length * 2;
        if (reasons.length === 0) reasons.push(`Shared interests`);
      }

      scored.push({
        ...formatDiscoverableUser(candidate, {
          connectionState: { status: 'none' },
          mutualConnectionsCount: mutual,
          onlineUsers
        }),
        suggestionScore: score,
        suggestionReason: reasons[0] || (candidate.university ? `Student at ${candidate.university}` : 'Active on StudentHub')
      });
    }

    scored.sort((a, b) => b.suggestionScore - a.suggestionScore);
    res.json({ suggestions: scored.slice(0, limit) });
  } catch (error) {
    console.error('Get connection suggestions error:', error);
    res.status(500).json({ message: 'Failed to load suggestions', error: error.message });
  }
});

// POST /api/connections/request - Send a connection request
router.post('/request', auth, async (req, res) => {
  try {
    const senderId = req.user.id;
    const { targetUserId, note = '' } = req.body;

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ message: 'A valid targetUserId is required' });
    }
    if (senderId === String(targetUserId)) {
      return res.status(400).json({ message: 'You cannot send a connection request to yourself' });
    }

    const [sender, target] = await Promise.all([
      User.findById(senderId).select('username full_name avatar_url blocked_users blockedUsers'),
      User.findById(targetUserId).select('username full_name avatar_url blocked_users blockedUsers banned deletedAt')
    ]);

    if (!target || target.deletedAt) {
      return res.status(404).json({ message: 'Student not found' });
    }
    if (target.banned) {
      return res.status(403).json({ message: 'Cannot connect with this user' });
    }
    if (isEitherBlocked(sender, target)) {
      return res.status(403).json({ message: 'Connection blocked due to user block settings' });
    }

    const pairKey = senderId < String(targetUserId)
      ? `${senderId}_${targetUserId}`
      : `${targetUserId}_${senderId}`;

    let existing = await Connection.findOne({
      $or: [
        { pairKey },
        { userA: senderId, userB: targetUserId },
        { userA: targetUserId, userB: senderId }
      ]
    });

    if (existing) {
      if (existing.status === 'accepted') {
        return res.status(409).json({ message: 'You are already connected with this student', connection: existing });
      }
      if (existing.status === 'pending') {
        const requesterId = toIdString(existing.requestedBy || existing.userA);
        return res.status(409).json({
          message: requesterId === senderId
            ? 'Connection request already sent'
            : 'This student has already sent you a pending request. Accept it in Requests.',
          connection: existing
        });
      }
      // Previously declined -> allow clean re-request
      existing.userA = senderId;
      existing.userB = targetUserId;
      existing.requestedBy = senderId;
      existing.recipient = targetUserId;
      existing.pairKey = pairKey;
      existing.status = 'pending';
      existing.note = String(note || '').trim().slice(0, 300);
      existing.respondedAt = null;
      await existing.save();
    } else {
      existing = await Connection.create({
        userA: senderId,
        userB: targetUserId,
        requestedBy: senderId,
        recipient: targetUserId,
        pairKey,
        status: 'pending',
        note: String(note || '').trim().slice(0, 300)
      });
    }

    const senderName = sender?.full_name || sender?.username || 'A student';
    await notificationService.sendNotification({
      userId: targetUserId,
      actorId: senderId,
      type: 'connection_request',
      relatedContentId: existing._id,
      dedupKey: `conn_req:${senderId}:${targetUserId}`,
      title: 'New Connection Request',
      message: `${senderName} sent you a connection request.`,
      actionUrl: '/people?tab=requests',
      metadata: { connectionId: existing._id.toString(), requesterId: senderId }
    });

    if (req.io) {
      req.io.to(`user:${targetUserId}`).emit('connection:request', {
        connectionId: existing._id.toString(),
        fromUserId: senderId,
        fromName: senderName
      });
    }

    res.status(201).json({ message: 'Connection request sent', connection: existing });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Connection request already exists' });
    }
    console.error('Send connection request error:', error);
    res.status(500).json({ message: 'Failed to send connection request', error: error.message });
  }
});

// PUT /api/connections/:id/accept - Accept incoming request
router.put('/:id/accept', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid connection ID' });
    }
    const conn = await Connection.findById(req.params.id);
    if (!conn) return res.status(404).json({ message: 'Connection request not found' });

    const recipientId = toIdString(conn.recipient || conn.userB);
    const requesterId = toIdString(conn.requestedBy || conn.userA);

    if (recipientId !== req.user.id) {
      return res.status(403).json({ message: 'Only the recipient can accept this connection request' });
    }
    if (conn.status === 'accepted') {
      return res.json({ message: 'Already connected', connection: conn });
    }
    if (conn.status !== 'pending') {
      return res.status(400).json({ message: 'This request is no longer pending' });
    }

    const [me, peer] = await Promise.all([
      User.findById(req.user.id).select('username full_name blocked_users blockedUsers'),
      User.findById(requesterId).select('username full_name blocked_users blockedUsers banned deletedAt')
    ]);
    if (!peer || peer.banned || peer.deletedAt || isEitherBlocked(me, peer)) {
      return res.status(403).json({ message: 'Cannot accept connection request due to block or account status' });
    }

    conn.status = 'accepted';
    conn.respondedAt = new Date();
    await conn.save();

    const myName = me?.full_name || me?.username || 'A student';
    await notificationService.sendNotification({
      userId: requesterId,
      actorId: req.user.id,
      type: 'connection_accepted',
      relatedContentId: conn._id,
      dedupKey: `conn_accept:${conn._id}`,
      title: 'Connection Accepted',
      message: `${myName} accepted your connection request.`,
      actionUrl: '/people?tab=connections',
      metadata: { connectionId: conn._id.toString(), userId: req.user.id }
    });

    if (req.io) {
      req.io.to(`user:${requesterId}`).emit('connection:accepted', {
        connectionId: conn._id.toString(),
        userId: req.user.id
      });
      req.io.to(`user:${req.user.id}`).emit('connection:accepted', {
        connectionId: conn._id.toString(),
        userId: requesterId
      });
    }

    res.json({ message: 'Connection request accepted', connection: conn });
  } catch (error) {
    console.error('Accept connection error:', error);
    res.status(500).json({ message: 'Failed to accept connection', error: error.message });
  }
});

// PUT /api/connections/:id/decline - Decline incoming request
router.put('/:id/decline', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid connection ID' });
    }
    const conn = await Connection.findById(req.params.id);
    if (!conn) return res.status(404).json({ message: 'Connection request not found' });

    const recipientId = toIdString(conn.recipient || conn.userB);
    const requesterId = toIdString(conn.requestedBy || conn.userA);

    if (recipientId !== req.user.id) {
      return res.status(403).json({ message: 'Only the recipient can decline this connection request' });
    }
    if (conn.status !== 'pending') {
      return res.status(400).json({ message: 'Connection request is not pending' });
    }

    conn.status = 'declined';
    conn.respondedAt = new Date();
    await conn.save();

    if (req.io) {
      req.io.to(`user:${requesterId}`).emit('connection:declined', {
        connectionId: conn._id.toString(),
        userId: req.user.id
      });
    }

    res.json({ message: 'Connection request declined', connection: conn });
  } catch (error) {
    console.error('Decline connection error:', error);
    res.status(500).json({ message: 'Failed to decline connection', error: error.message });
  }
});

// DELETE /api/connections/:id - Cancel outgoing request or remove accepted connection
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid connection ID' });
    }
    const conn = await Connection.findById(req.params.id);
    if (!conn) return res.status(404).json({ message: 'Connection not found' });

    const userAId = toIdString(conn.userA);
    const userBId = toIdString(conn.userB);
    const requesterId = toIdString(conn.requestedBy || conn.userA);

    if (req.user.id !== userAId && req.user.id !== userBId) {
      return res.status(403).json({ message: 'Not authorized to remove this connection' });
    }

    if (conn.status === 'pending' && requesterId !== req.user.id) {
      return res.status(403).json({ message: 'Only the sender can cancel a pending request (use decline instead)' });
    }

    const otherUserId = userAId === req.user.id ? userBId : userAId;
    await conn.deleteOne();

    if (req.io) {
      req.io.to(`user:${otherUserId}`).emit('connection:removed', {
        connectionId: req.params.id,
        userId: req.user.id
      });
    }

    res.json({
      message: conn.status === 'pending' ? 'Connection request canceled' : 'Connection removed'
    });
  } catch (error) {
    console.error('Delete connection error:', error);
    res.status(500).json({ message: 'Failed to remove connection', error: error.message });
  }
});

module.exports = router;
