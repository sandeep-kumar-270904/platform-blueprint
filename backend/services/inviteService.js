const crypto = require('crypto');
const mongoose = require('mongoose');
const Invite = require('../models/Invite');
const StudyGroup = require('../models/StudyGroup');
const User = require('../models/User');
const notificationService = require('./notificationService');
const { getConnectionState, isEitherBlocked, toIdString } = require('./socialPrivacyService');

function isGroupOwnerOrAdmin(group, userId) {
  if (!group || !userId) return false;
  if (toIdString(group.owner_id) === String(userId)) return true;
  return (group.memberships || []).some(
    (m) => toIdString(m.user) === String(userId) && m.status === 'active' && ['owner', 'admin'].includes(m.role)
  );
}

function getEffectiveInviteStatus(invite) {
  if (!invite) return 'expired';
  if (invite.status === 'revoked' || invite.revokedAt) return 'revoked';
  if (invite.uses >= invite.maxUses && invite.status !== 'pending') return 'accepted';
  if (invite.uses >= invite.maxUses) return 'accepted';
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) return 'expired';
  return invite.status || 'pending';
}

async function createInvite({
  inviterId,
  type = 'platform_friend',
  inviteeEmail = null,
  targetUserId = null,
  studyGroupId = null,
  role = 'member',
  note = '',
  expiresInDays = 7,
  maxUses = 1,
  io = null
}) {
  if (!['platform_friend', 'study_group'].includes(type)) {
    const err = new Error('Invalid invite type');
    err.statusCode = 400;
    throw err;
  }

  let group = null;
  if (type === 'study_group') {
    if (!studyGroupId || !mongoose.Types.ObjectId.isValid(studyGroupId)) {
      const err = new Error('Valid studyGroupId is required for a study group invitation');
      err.statusCode = 400;
      throw err;
    }
    group = await StudyGroup.findById(studyGroupId);
    if (!group) {
      const err = new Error('Study group not found');
      err.statusCode = 404;
      throw err;
    }
    if (!isGroupOwnerOrAdmin(group, inviterId)) {
      const err = new Error('Only group owners and admins can send group invitations');
      err.statusCode = 403;
      throw err;
    }
  }

  let targetUser = null;
  if (targetUserId) {
    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      const err = new Error('Invalid targetUserId');
      err.statusCode = 400;
      throw err;
    }
    if (String(targetUserId) === String(inviterId)) {
      const err = new Error('You cannot invite yourself');
      err.statusCode = 400;
      throw err;
    }
    const inviter = await User.findById(inviterId).select('blocked_users blockedUsers full_name username');
    targetUser = await User.findById(targetUserId).select('blocked_users blockedUsers banned deletedAt email full_name username');
    if (!targetUser || targetUser.banned || targetUser.deletedAt) {
      const err = new Error('Target student not found');
      err.statusCode = 404;
      throw err;
    }
    if (isEitherBlocked(inviter, targetUser)) {
      const err = new Error('Cannot invite a blocked user');
      err.statusCode = 403;
      throw err;
    }
    if (group) {
      const existingMember = (group.memberships || []).find(
        (m) => toIdString(m.user) === String(targetUserId) && m.status === 'active'
      );
      if (existingMember) {
        const err = new Error('This student is already a member of the study group');
        err.statusCode = 409;
        throw err;
      }
      const existingInvite = await Invite.findOne({
        type: 'study_group',
        studyGroup: group._id,
        targetUser: targetUserId,
        status: 'pending',
        expiresAt: { $gt: new Date() }
      });
      if (existingInvite) {
        const err = new Error('An active invitation to this study group already exists for this student');
        err.statusCode = 409;
        throw err;
      }
    }
  }

  const normalizedEmail = inviteeEmail ? String(inviteeEmail).trim().toLowerCase() : null;
  const clampedDays = Math.min(Math.max(Number(expiresInDays) || 7, 1), 30);
  const clampedMaxUses = targetUser ? 1 : Math.min(Math.max(Number(maxUses) || (group ? 25 : 5), 1), 100);
  const token = crypto.randomBytes(18).toString('hex');
  const expiresAt = new Date(Date.now() + clampedDays * 24 * 60 * 60 * 1000);

  const invite = await Invite.create({
    token,
    type,
    inviter: inviterId,
    inviteeEmail: normalizedEmail,
    targetUser: targetUserId || null,
    studyGroup: studyGroupId || null,
    role: role === 'admin' && toIdString(group?.owner_id) === String(inviterId) ? 'admin' : 'member',
    note: String(note || '').trim().slice(0, 240),
    status: 'pending',
    maxUses: clampedMaxUses,
    uses: 0,
    expiresAt
  });

  if (targetUser && group) {
    const inviterUser = await User.findById(inviterId).select('full_name username').lean();
    const inviterName = inviterUser?.full_name || inviterUser?.username || 'A student';
    await notificationService.sendNotification({
      userId: targetUserId,
      actorId: inviterId,
      type: 'study_group_invite',
      relatedContentId: group._id,
      dedupKey: `group_invite:${group._id}:${targetUserId}`,
      title: 'Study Group Invitation',
      message: `${inviterName} invited you to join "${group.name}".`,
      actionUrl: `/invite/${invite.token}`,
      metadata: { inviteId: invite._id.toString(), token: invite.token, groupId: group._id.toString() }
    });
  }

  if (io) {
    io.to(`user:${inviterId}`).emit('invitation:created', { inviteId: invite._id.toString(), type });
    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('invitation:created', { inviteId: invite._id.toString(), type });
    }
  }

  return invite;
}

async function getInvitePreviewByToken(token) {
  const invite = await Invite.findOne({ token })
    .populate('inviter', 'username full_name avatar_url university department')
    .populate('studyGroup', 'name description category privacy membership_policy member_limit memberships image_url');

  if (!invite) {
    return null;
  }

  const effectiveStatus = getEffectiveInviteStatus(invite);
  if (effectiveStatus !== invite.status && ['expired', 'accepted'].includes(effectiveStatus)) {
    invite.status = effectiveStatus;
    await invite.save().catch(() => {});
  }

  let groupSummary = null;
  if (invite.studyGroup) {
    const activeCount = (invite.studyGroup.memberships || []).filter((m) => m.status === 'active').length;
    groupSummary = {
      _id: invite.studyGroup._id,
      name: invite.studyGroup.name,
      description: invite.studyGroup.description,
      category: invite.studyGroup.category,
      privacy: invite.studyGroup.privacy,
      membership_policy: invite.studyGroup.membership_policy || (invite.studyGroup.privacy === 'private' ? 'approval' : 'open'),
      member_count: activeCount,
      member_limit: invite.studyGroup.member_limit,
      image_url: invite.studyGroup.image_url || ''
    };
  }

  return {
    invite: {
      _id: invite._id,
      token: invite.token,
      type: invite.type,
      role: invite.role,
      note: invite.note,
      status: effectiveStatus,
      revoked: effectiveStatus === 'revoked',
      uses: invite.uses,
      maxUses: invite.maxUses,
      max_uses: invite.maxUses,
      expiresAt: invite.expiresAt,
      expires_at: invite.expiresAt,
      createdAt: invite.createdAt
    },
    inviter: invite.inviter,
    group: groupSummary
  };
}

async function acceptInviteByToken({ token, userId, io = null }) {
  const invite = await Invite.findOne({ token });
  if (!invite) {
    const err = new Error('Invitation not found');
    err.statusCode = 404;
    throw err;
  }

  const effectiveStatus = getEffectiveInviteStatus(invite);
  if (effectiveStatus === 'revoked') {
    const err = new Error('This invitation has been revoked');
    err.statusCode = 410;
    throw err;
  }
  if (effectiveStatus === 'expired') {
    invite.status = 'expired';
    await invite.save();
    const err = new Error('This invitation has expired');
    err.statusCode = 410;
    throw err;
  }
  if (effectiveStatus === 'accepted' && invite.uses >= invite.maxUses) {
    const err = new Error('This invitation has already reached its usage limit');
    err.statusCode = 410;
    throw err;
  }

  if (toIdString(invite.inviter) === String(userId)) {
    const err = new Error('You cannot accept your own invitation');
    err.statusCode = 400;
    throw err;
  }

  if (invite.targetUser && toIdString(invite.targetUser) !== String(userId)) {
    const err = new Error('This invitation was issued to a different student');
    err.statusCode = 403;
    throw err;
  }

  const alreadyAcceptedByUser = (invite.acceptedBy || []).some((a) => toIdString(a.user) === String(userId));
  if (alreadyAcceptedByUser && invite.type === 'platform_friend') {
    const inviterUser = await User.findById(invite.inviter)
      .select('username full_name avatar_url university department bio')
      .lean();
    const connState = await getConnectionState(userId, invite.inviter);
    return {
      alreadyAccepted: true,
      type: invite.type,
      inviter: inviterUser,
      connectionStatus: connState.status,
      autoConnected: false,
      message: 'You already accepted this invitation.'
    };
  }

  let joinedGroup = null;
  if (invite.type === 'study_group') {
    const group = await StudyGroup.findById(invite.studyGroup);
    if (!group) {
      const err = new Error('Study group no longer exists');
      err.statusCode = 404;
      throw err;
    }

    const activeCount = (group.memberships || []).filter((m) => m.status === 'active').length;
    const existingMembership = (group.memberships || []).find((m) => toIdString(m.user) === String(userId));

    if (existingMembership) {
      if (existingMembership.status !== 'active') {
        if (activeCount >= group.member_limit) {
          const err = new Error('Study group has reached its member limit');
          err.statusCode = 400;
          throw err;
        }
        existingMembership.status = 'active';
        if (invite.role === 'admin') existingMembership.role = 'admin';
        await group.save();
      }
    } else {
      if (activeCount >= group.member_limit) {
        const err = new Error('Study group has reached its member limit');
        err.statusCode = 400;
        throw err;
      }
      group.memberships.push({
        user: userId,
        role: invite.role || 'member',
        status: 'active',
        joinedAt: new Date()
      });
      group.last_activity = new Date();
      await group.save();
    }

    joinedGroup = { _id: group._id, name: group.name };

    if (io) {
      const populatedGroup = await StudyGroup.findById(group._id)
        .populate('memberships.user', 'username avatar_url learningStreak quizStreak full_name');
      io.to('group_' + group._id).emit('membership_updated', {
        groupId: group._id,
        memberships: populatedGroup.memberships
      });
      io.to('group_' + group._id).emit('studygroup:member-joined', {
        groupId: group._id.toString(),
        userId
      });
    }
  }

  invite.uses += 1;
  invite.acceptedBy.push({ user: userId, acceptedAt: new Date() });
  if (invite.uses >= invite.maxUses) {
    invite.status = 'accepted';
  }
  await invite.save();

  const [acceptorUser, inviterUser] = await Promise.all([
    User.findById(userId).select('username full_name avatar_url').lean(),
    User.findById(invite.inviter).select('username full_name avatar_url university department bio').lean()
  ]);

  const acceptorName = acceptorUser?.full_name || acceptorUser?.username || 'A student';
  await notificationService.sendNotification({
    userId: invite.inviter,
    actorId: userId,
    type: 'invitation_accepted',
    relatedContentId: joinedGroup ? joinedGroup._id : invite._id,
    title: 'Invitation Accepted',
    message: joinedGroup
      ? `${acceptorName} accepted your invitation and joined "${joinedGroup.name}".`
      : `${acceptorName} joined StudentHub via your invitation.`,
    actionUrl: joinedGroup ? `/study-groups/${joinedGroup._id}` : `/profile/${userId}`,
    metadata: {
      inviteId: invite._id.toString(),
      type: invite.type,
      acceptedByUserId: userId
    }
  });

  if (io) {
    io.to(`user:${toIdString(invite.inviter)}`).emit('invitation:accepted', {
      inviteId: invite._id.toString(),
      type: invite.type,
      userId,
      groupId: joinedGroup ? joinedGroup._id.toString() : null
    });
  }

  // IMPORTANT PRODUCT INVARIANT: Accepting a platform friend invite NEVER auto-creates a Connection.
  const connState = await getConnectionState(userId, invite.inviter);

  return {
    type: invite.type,
    groupId: joinedGroup ? joinedGroup._id : null,
    group: joinedGroup,
    inviter: inviterUser,
    connectionStatus: connState.status,
    autoConnected: false,
    message: joinedGroup
      ? `Successfully joined ${joinedGroup.name}!`
      : 'Invitation accepted! Send a connection request whenever you would like to connect.'
  };
}

module.exports = {
  isGroupOwnerOrAdmin,
  getEffectiveInviteStatus,
  createInvite,
  getInvitePreviewByToken,
  acceptInviteByToken
};
