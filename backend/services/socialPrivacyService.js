const mongoose = require('mongoose');
const Connection = require('../models/Connection');
const User = require('../models/User');

function toIdString(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return val.toString();
}

function getBlockedIdSet(userDoc) {
  const set = new Set();
  if (!userDoc) return set;
  for (const id of userDoc.blocked_users || []) set.add(toIdString(id));
  for (const id of userDoc.blockedUsers || []) set.add(toIdString(id));
  return set;
}

function isEitherBlocked(userA, userB) {
  if (!userA || !userB) return false;
  const idA = toIdString(userA._id || userA);
  const idB = toIdString(userB._id || userB);
  if (!idA || !idB) return false;
  const blockedByA = getBlockedIdSet(userA);
  const blockedByB = getBlockedIdSet(userB);
  return blockedByA.has(idB) || blockedByB.has(idA);
}

async function getConnectionState(viewerId, targetId) {
  if (!viewerId || !targetId) return { status: 'none', connectionId: null, requestedBy: null };
  const vId = toIdString(viewerId);
  const tId = toIdString(targetId);
  if (vId === tId) return { status: 'self', connectionId: null, requestedBy: null };

  const pairKey = vId < tId ? `${vId}_${tId}` : `${tId}_${vId}`;
  const conn = await Connection.findOne({
    $or: [
      { pairKey },
      { userA: vId, userB: tId },
      { userA: tId, userB: vId }
    ]
  }).lean();

  if (!conn || conn.status === 'declined') {
    return { status: 'none', connectionId: null, requestedBy: null };
  }
  if (conn.status === 'accepted') {
    return {
      status: 'connected',
      connectionId: conn._id.toString(),
      requestedBy: toIdString(conn.requestedBy || conn.userA),
      connectedAt: conn.respondedAt || conn.updatedAt || conn.createdAt
    };
  }
  const requester = toIdString(conn.requestedBy || conn.userA);
  return {
    status: requester === vId ? 'pending_sent' : 'pending_received',
    connectionId: conn._id.toString(),
    requestedBy: requester
  };
}

async function getUserAcceptedConnectionIds(userId) {
  const uid = toIdString(userId);
  if (!mongoose.Types.ObjectId.isValid(uid)) return [];
  const conns = await Connection.find({
    status: 'accepted',
    $or: [{ userA: uid }, { userB: uid }]
  }).select('userA userB').lean();

  const ids = [];
  for (const c of conns) {
    const a = toIdString(c.userA);
    const b = toIdString(c.userB);
    ids.push(a === uid ? b : a);
  }
  return ids;
}

function getEffectivePrivacy(userDoc) {
  const p = userDoc?.privacySettings || {};
  return {
    profileVisibility: p.profileVisibility || 'public',
    searchable: p.searchable !== false,
    showDepartmentYear: p.showDepartmentYear !== false,
    showConnections: p.showConnections !== false,
    showActivity: p.showActivity !== false,
    showOnlineStatus: p.showOnlineStatus !== false,
    showContactInfo: Boolean(p.showContactInfo),
    showLearningProgress: p.showLearningProgress !== false,
    showSharedResources: p.showSharedResources !== false,
    showCommunityMemberships: p.showCommunityMemberships !== false,
    showSkillsProfile: p.showSkillsProfile !== false,
    allowProductAnalytics: p.allowProductAnalytics !== false,
    allowMessagesFrom: p.allowMessagesFrom || 'everyone'
  };
}

function formatDiscoverableUser(userDoc, options = {}) {
  const {
    connectionState = { status: 'none', connectionId: null },
    mutualConnectionsCount = 0,
    onlineUsers = null,
    viewerIsSelf = false
  } = options;

  const privacy = getEffectivePrivacy(userDoc);
  const uid = toIdString(userDoc._id);
  const showDeptYear = viewerIsSelf || privacy.showDepartmentYear;
  const showSkills = viewerIsSelf || privacy.showSkillsProfile;
  const showContact = viewerIsSelf || privacy.showContactInfo;
  const isOnline =
    (viewerIsSelf || privacy.showOnlineStatus) &&
    Boolean(
      (onlineUsers && typeof onlineUsers.has === 'function' && onlineUsers.has(uid)) ||
      (userDoc.lastActiveAt && Date.now() - new Date(userDoc.lastActiveAt).getTime() < 5 * 60 * 1000)
    );

  const skillList = showSkills && Array.isArray(userDoc.skills)
    ? userDoc.skills
        .map((s) => (typeof s === 'string' ? s : s?.skillName))
        .filter(Boolean)
    : [];

  return {
    _id: uid,
    username: userDoc.username || '',
    full_name: userDoc.full_name || userDoc.username || 'Student',
    avatar_url: userDoc.avatar_url || '',
    bio: userDoc.bio || '',
    email: showContact ? (userDoc.email || '') : undefined,
    role: userDoc.role || 'student',
    university: userDoc.university || '',
    degree: showDeptYear ? userDoc.degree || '' : '',
    department: showDeptYear ? userDoc.department || '' : '',
    graduation_year: showDeptYear ? userDoc.graduation_year || null : null,
    skills: skillList,
    interestTags: Array.isArray(userDoc.interestTags) ? userDoc.interestTags : [],
    institutionVerified: Boolean(userDoc.institutionVerified),
    connectionStatus: connectionState.status,
    connectionId: connectionState.connectionId || null,
    mutualConnectionsCount,
    isOnline,
    lastActiveAt: (viewerIsSelf || privacy.showOnlineStatus) ? userDoc.lastActiveAt || null : null,
    allowMessagesFrom: privacy.allowMessagesFrom
  };
}

async function canUsersMessage(senderDoc, recipientDoc) {
  if (!senderDoc || !recipientDoc) {
    return { allowed: false, reason: 'User not found' };
  }
  if (senderDoc.banned || senderDoc.deletedAt || recipientDoc.banned || recipientDoc.deletedAt) {
    return { allowed: false, reason: 'This user is unavailable for messaging.' };
  }
  if (isEitherBlocked(senderDoc, recipientDoc)) {
    return { allowed: false, reason: 'Messaging is unavailable because one of you has blocked the other.' };
  }
  const recipientPrivacy = getEffectivePrivacy(recipientDoc);
  if (recipientPrivacy.allowMessagesFrom === 'none') {
    return { allowed: false, reason: 'This student has disabled direct messages in their privacy settings.' };
  }
  if (recipientPrivacy.allowMessagesFrom === 'connections') {
    const connState = await getConnectionState(senderDoc._id, recipientDoc._id);
    if (connState.status !== 'connected') {
      return { allowed: false, reason: 'This student only accepts messages from connected students.' };
    }
  }
  return { allowed: true };
}

module.exports = {
  toIdString,
  getBlockedIdSet,
  isEitherBlocked,
  getConnectionState,
  getUserAcceptedConnectionIds,
  getEffectivePrivacy,
  formatDiscoverableUser,
  canUsersMessage
};
