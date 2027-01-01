const mongoose = require('mongoose');
const DirectMessage = require('../models/DirectMessage');
const DirectMessageItem = require('../models/DirectMessageItem');
const User = require('../models/User');
const notificationService = require('../services/notificationService');
const {
  toIdString,
  isEitherBlocked,
  getEffectivePrivacy,
  canUsersMessage
} = require('../services/socialPrivacyService');

async function computeUnreadMap(userId, conversationIds) {
  if (!conversationIds.length) return new Map();
  const rows = await DirectMessageItem.aggregate([
    {
      $match: {
        conversationId: { $in: conversationIds },
        sender: { $ne: new mongoose.Types.ObjectId(userId) },
        readBy: { $ne: new mongoose.Types.ObjectId(userId) }
      }
    },
    { $group: { _id: '$conversationId', count: { $sum: 1 } } }
  ]);
  const map = new Map();
  for (const r of rows) {
    map.set(r._id.toString(), r.count);
  }
  return map;
}

exports.getUnreadCount = async (req, res) => {
  try {
    const userId = req.user.id;
    const convs = await DirectMessage.find({ participants: userId })
      .select('_id messages.sender messages.readBy')
      .lean();
    const convIds = convs.map((c) => c._id);
    const unreadMap = await computeUnreadMap(userId, convIds);

    let total = 0;
    for (const c of convs) {
      const normalizedCount = unreadMap.get(c._id.toString()) || 0;
      if (normalizedCount > 0) {
        total += normalizedCount;
      } else if (Array.isArray(c.messages) && c.messages.length > 0) {
        // Legacy fallback if normalized items have not been backfilled for this conversation
        const legacyUnread = c.messages.filter(
          (m) => toIdString(m.sender) !== userId && !(m.readBy || []).some((r) => toIdString(r) === userId)
        ).length;
        total += legacyUnread;
      }
    }

    res.json({ unreadCount: total });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getConversations = async (req, res) => {
  try {
    const userId = req.user.id;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);
    const skip = (page - 1) * limit;
    const search = String(req.query.q || '').trim().toLowerCase();

    const me = await User.findById(userId).select('blocked_users blockedUsers').lean();
    const onlineUsers = req.app?.get('onlineUsers');

    const conversations = await DirectMessage.find({ participants: userId })
      .sort({ 'lastMessage.sentAt': -1, updated_at: -1 })
      .skip(skip)
      .limit(limit)
      .populate(
        'participants',
        'username full_name avatar_url university department privacySettings lastActiveAt blocked_users blockedUsers banned deletedAt'
      )
      .lean();

    const convIds = conversations.map((c) => c._id);
    const unreadMap = await computeUnreadMap(userId, convIds);

    const enriched = [];
    for (const conv of conversations) {
      const participants = (conv.participants || []).map((p) => {
        const pId = toIdString(p);
        const privacy = getEffectivePrivacy(p);
        const showStatus = pId === userId || privacy.showOnlineStatus;
        const isOnline =
          showStatus &&
          Boolean(
            (onlineUsers && typeof onlineUsers.has === 'function' && onlineUsers.has(pId)) ||
            (p.lastActiveAt && Date.now() - new Date(p.lastActiveAt).getTime() < 5 * 60 * 1000)
          );
        return {
          _id: pId,
          username: p.username,
          full_name: p.full_name || p.username,
          avatar_url: p.avatar_url || '',
          university: p.university || '',
          department: p.department || '',
          isOnline,
          allowMessagesFrom: privacy.allowMessagesFrom
        };
      });

      const otherRaw = (conv.participants || []).find((p) => toIdString(p) !== userId);
      const isBlocked = otherRaw ? isEitherBlocked(me, otherRaw) : false;

      const legacyLast = Array.isArray(conv.messages) && conv.messages.length > 0
        ? conv.messages[conv.messages.length - 1]
        : null;
      const lastMessage = conv.lastMessage?.sentAt
        ? conv.lastMessage
        : legacyLast
        ? { sender: legacyLast.sender, content: legacyLast.content, sentAt: legacyLast.sentAt }
        : null;

      let unreadCount = unreadMap.get(conv._id.toString()) || 0;
      if (unreadCount === 0 && Array.isArray(conv.messages) && conv.messages.length > 0) {
        unreadCount = conv.messages.filter(
          (m) => toIdString(m.sender) !== userId && !(m.readBy || []).some((r) => toIdString(r) === userId)
        ).length;
      }

      if (search) {
        const other = participants.find((p) => p._id !== userId) || {};
        const haystack = `${other.full_name || ''} ${other.username || ''} ${lastMessage?.content || ''}`.toLowerCase();
        if (!haystack.includes(search)) continue;
      }

      enriched.push({
        _id: conv._id,
        participants,
        lastMessage,
        messages: lastMessage ? [lastMessage] : [],
        unreadCount,
        isBlocked,
        created_at: conv.created_at,
        updated_at: conv.updated_at
      });
    }

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getConversationById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }

    const conversation = await DirectMessage.findById(req.params.id)
      .populate(
        'participants',
        'username full_name avatar_url university department privacySettings lastActiveAt blocked_users blockedUsers banned deletedAt'
      );

    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (!conversation.participants.some((p) => p._id.toString() === req.user.id)) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const before = req.query.before ? new Date(req.query.before) : null;

    const itemQuery = { conversationId: conversation._id };
    if (before && !Number.isNaN(before.getTime())) {
      itemQuery.sentAt = { $lt: before };
    }

    const normalizedItems = await DirectMessageItem.find(itemQuery)
      .sort({ sentAt: -1 })
      .limit(limit + 1)
      .populate('sender', 'username full_name avatar_url')
      .lean();

    const hasMore = normalizedItems.length > limit;
    const sliced = hasMore ? normalizedItems.slice(0, limit) : normalizedItems;
    let messages = sliced.reverse();

    // Legacy fallback if normalized collection has no records yet for this conversation
    if (messages.length === 0 && !before && Array.isArray(conversation.messages) && conversation.messages.length > 0) {
      await conversation.populate('messages.sender', 'username full_name avatar_url');
      messages = conversation.messages.slice(-limit);
    }

    const me = await User.findById(req.user.id).select('blocked_users blockedUsers banned deletedAt').lean();
    const other = conversation.participants.find((p) => p._id.toString() !== req.user.id);
    const permission = other ? await canUsersMessage(me, other) : { allowed: true };
    const isBlocked = other ? isEitherBlocked(me, other) : false;

    const onlineUsers = req.app?.get('onlineUsers');
    const cleanParticipants = conversation.participants.map((p) => {
      const pId = p._id.toString();
      const privacy = getEffectivePrivacy(p);
      const showStatus = pId === req.user.id || privacy.showOnlineStatus;
      return {
        _id: pId,
        username: p.username,
        full_name: p.full_name || p.username,
        avatar_url: p.avatar_url || '',
        university: p.university || '',
        department: p.department || '',
        isOnline:
          showStatus &&
          Boolean(
            (onlineUsers && typeof onlineUsers.has === 'function' && onlineUsers.has(pId)) ||
            (p.lastActiveAt && Date.now() - new Date(p.lastActiveAt).getTime() < 5 * 60 * 1000)
          )
      };
    });

    res.json({
      _id: conversation._id,
      participants: cleanParticipants,
      messages,
      hasMore,
      isBlocked,
      canMessage: permission.allowed,
      blockReason: permission.allowed ? null : permission.reason,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const senderId = req.user.id;
    const { participantIds, recipientId, content } = req.body;
    const trimmedContent = typeof content === 'string' ? content.trim() : '';

    if (!trimmedContent) {
      return res.status(400).json({ message: 'Message content cannot be empty' });
    }
    if (trimmedContent.length > 4000) {
      return res.status(400).json({ message: 'Message exceeds maximum length of 4000 characters' });
    }

    const senderDoc = await User.findById(senderId).select(
      'username full_name avatar_url blocked_users blockedUsers banned deletedAt'
    );
    if (!senderDoc) return res.status(404).json({ message: 'Sender not found' });

    let conversation;
    let targetRecipientId = null;

    if (req.params.id) {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: 'Invalid conversation ID' });
      }
      conversation = await DirectMessage.findById(req.params.id);
      if (!conversation || !conversation.participants.some((p) => p.toString() === senderId)) {
        return res.status(403).json({ message: 'Not authorized' });
      }
      targetRecipientId = conversation.participants.find((p) => p.toString() !== senderId)?.toString() || null;
    } else {
      const requestedTargets = Array.isArray(participantIds)
        ? participantIds
        : recipientId
        ? [recipientId]
        : [];
      const cleanTargets = requestedTargets.filter((id) => id && mongoose.Types.ObjectId.isValid(id));
      const pIds = [...new Set([...cleanTargets.map(String), senderId])];
      if (pIds.length < 2) {
        return res.status(400).json({ message: 'A valid recipient is required' });
      }
      targetRecipientId = pIds.find((id) => id !== senderId);
      const dmKey = [...pIds].sort().join('_');

      conversation = await DirectMessage.findOne({
        $or: [{ dmKey }, { participants: { $all: pIds, $size: pIds.length } }]
      });
      if (!conversation) {
        conversation = new DirectMessage({ participants: pIds, dmKey, messages: [] });
      }
    }

    // Security & privacy checks against recipient(s)
    if (targetRecipientId) {
      const recipientDoc = await User.findById(targetRecipientId).select(
        'username full_name privacySettings blocked_users blockedUsers banned deletedAt'
      );
      const permission = await canUsersMessage(senderDoc, recipientDoc);
      if (!permission.allowed) {
        return res.status(403).json({ message: permission.reason });
      }
    }

    const now = new Date();
    if (!conversation._id) {
      await conversation.save();
    }

    const item = await DirectMessageItem.create({
      conversationId: conversation._id,
      sender: senderId,
      recipient: targetRecipientId,
      content: trimmedContent,
      readBy: [senderId],
      sentAt: now
    });

    conversation.lastMessage = {
      sender: senderId,
      content: trimmedContent,
      sentAt: now
    };
    conversation.messages.push({
      _id: item._id,
      sender: senderId,
      content: trimmedContent,
      readBy: [senderId],
      sentAt: now
    });
    if (conversation.messages.length > 50) {
      conversation.messages = conversation.messages.slice(-50);
    }
    await conversation.save();

    const populatedMessage = {
      _id: item._id,
      conversationId: conversation._id,
      sender: {
        _id: senderDoc._id.toString(),
        username: senderDoc.username,
        full_name: senderDoc.full_name || senderDoc.username,
        avatar_url: senderDoc.avatar_url || ''
      },
      content: item.content,
      readBy: item.readBy,
      sentAt: item.sentAt
    };

    if (req.io) {
      conversation.participants.forEach((pId) => {
        const room = `user:${pId.toString()}`;
        req.io.to(room).emit('new_direct_message', {
          conversationId: conversation._id,
          message: populatedMessage
        });
        req.io.to(room).emit('message:received', {
          conversationId: conversation._id,
          message: populatedMessage
        });
      });
    }

    if (targetRecipientId) {
      const senderDisplay = senderDoc.full_name || senderDoc.username || 'Someone';
      await notificationService.sendNotification({
        userId: targetRecipientId,
        actorId: senderId,
        type: 'direct_message',
        relatedContentId: conversation._id,
        dedupKey: `dm:${conversation._id}:${senderId}`,
        title: `Message from ${senderDisplay}`,
        message: `${senderDisplay} sent you a direct message.`,
        actionUrl: `/messages?conversationId=${conversation._id}`,
        metadata: { conversationId: conversation._id.toString(), senderId }
      });
    }

    res.status(201).json({
      _id: conversation._id,
      conversationId: conversation._id,
      participants: conversation.participants,
      lastMessage: conversation.lastMessage,
      message: populatedMessage,
      messages: [populatedMessage]
    });
  } catch (error) {
    res.status(400).json({ message: 'Validation error', error: error.message });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }
    const conversation = await DirectMessage.findById(req.params.id);
    if (!conversation || !conversation.participants.some((p) => p.toString() === req.user.id)) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const updateRes = await DirectMessageItem.updateMany(
      {
        conversationId: conversation._id,
        sender: { $ne: req.user.id },
        readBy: { $ne: req.user.id }
      },
      { $addToSet: { readBy: req.user.id } }
    );

    let modified = updateRes.modifiedCount > 0;
    conversation.messages.forEach((msg) => {
      if (!msg.readBy.some((id) => id.toString() === req.user.id)) {
        msg.readBy.push(req.user.id);
        modified = true;
      }
    });

    if (modified) {
      await conversation.save();
    }

    if (req.io && modified) {
      conversation.participants.forEach((pId) => {
        if (pId.toString() !== req.user.id) {
          req.io.to(`user:${pId.toString()}`).emit('message:read', {
            conversationId: conversation._id.toString(),
            readBy: req.user.id,
            readAt: new Date().toISOString()
          });
        }
      });
    }

    res.json({ message: 'Marked as read', modified });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
