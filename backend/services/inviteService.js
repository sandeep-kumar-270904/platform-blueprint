const crypto = require('crypto');
const mongoose = require('mongoose');
const Invite = require('../models/Invite');
const StudyGroup = require('../models/StudyGroup');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const User = require('../models/User');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const NotificationPreference = require('../models/NotificationPreference');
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
  communityId = null,
  classroomId = null,
  eventId = null,
  role = 'member',
  note = '',
  expiresInDays = 7,
  maxUses = 1,
  io = null
}) {
  if (!['platform_friend', 'study_group', 'community', 'classroom', 'event'].includes(type)) {
    const err = new Error('Invalid invite type');
    err.statusCode = 400;
    throw err;
  }

  let group = null;
  let communityDoc = null;
  let classroomDoc = null;
  let eventDoc = null;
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
  } else if (type === 'community') {
    if (!communityId || !mongoose.Types.ObjectId.isValid(communityId)) {
      const err = new Error('Valid communityId is required for a community invitation');
      err.statusCode = 400;
      throw err;
    }
    communityDoc = await Community.findById(communityId);
    if (!communityDoc) {
      const err = new Error('Community not found');
      err.statusCode = 404;
      throw err;
    }
    const inviterMembership = await CommunityMembership.findOne({
      community: communityDoc._id,
      user: inviterId,
      status: 'active'
    }).lean();
    const isOwner = toIdString(communityDoc.owner) === String(inviterId);
    if (!isOwner && (!inviterMembership || !['owner', 'admin', 'moderator'].includes(inviterMembership.role))) {
      const err = new Error('Only community owners, admins, and moderators can invite members');
      err.statusCode = 403;
      throw err;
    }
  } else if (type === 'classroom') {
    if (!classroomId || !mongoose.Types.ObjectId.isValid(classroomId)) {
      const err = new Error('Valid classroomId is required for a classroom invitation');
      err.statusCode = 400;
      throw err;
    }
    classroomDoc = await VirtualClassroom.findById(classroomId);
    if (!classroomDoc) {
      const err = new Error('Classroom not found');
      err.statusCode = 404;
      throw err;
    }
    const isHost = toIdString(classroomDoc.host_id) === String(inviterId);
    const isCoHost = (classroomDoc.co_hosts || []).some((id) => toIdString(id) === String(inviterId));
    if (!isHost && !isCoHost && classroomDoc.sessionCategory !== 'study_room') {
      const err = new Error('Only the classroom host or co-hosts can send invitations');
      err.statusCode = 403;
      throw err;
    }
  } else if (type === 'event') {
    if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
      const err = new Error('Valid eventId is required for an event invitation');
      err.statusCode = 400;
      throw err;
    }
    eventDoc = await Event.findById(eventId);
    if (!eventDoc) {
      const err = new Error('Event not found');
      err.statusCode = 404;
      throw err;
    }
    const isOrg = toIdString(eventDoc.hostedBy) === String(inviterId) || (eventDoc.coOrganizers || []).some((id) => toIdString(id) === String(inviterId));
    if (eventDoc.visibility === 'invite_only' && !isOrg) {
      const err = new Error('Only organizers can send invitations for private invite-only events');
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
  const clampedMaxUses = targetUser ? 1 : Math.min(Math.max(Number(maxUses) || (group || communityDoc || classroomDoc ? 25 : 5), 1), 100);
  const token = crypto.randomBytes(18).toString('hex');
  const expiresAt = new Date(Date.now() + clampedDays * 24 * 60 * 60 * 1000);

  let assignedRole = 'member';
  if (group && role === 'admin' && toIdString(group.owner_id) === String(inviterId)) {
    assignedRole = 'admin';
  } else if (communityDoc && ['member', 'moderator', 'admin'].includes(role) && toIdString(communityDoc.owner) === String(inviterId)) {
    assignedRole = role;
  } else if (classroomDoc && ['member', 'moderator'].includes(role) && toIdString(classroomDoc.host_id) === String(inviterId)) {
    assignedRole = role;
  }

  const invite = await Invite.create({
    token,
    type,
    inviter: inviterId,
    inviteeEmail: normalizedEmail,
    targetUser: targetUserId || null,
    studyGroup: studyGroupId || null,
    community: communityId || null,
    classroom: classroomId || null,
    event: eventId || null,
    role: assignedRole,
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
  } else if (targetUser && communityDoc) {
    const inviterUser = await User.findById(inviterId).select('full_name username').lean();
    const inviterName = inviterUser?.full_name || inviterUser?.username || 'A student';
    await notificationService.sendNotification({
      userId: targetUserId,
      actorId: inviterId,
      type: 'community_invite',
      relatedContentId: communityDoc._id,
      dedupKey: `comm_invite:${communityDoc._id}:${targetUserId}`,
      title: 'Community Invitation',
      message: `${inviterName} invited you to join "${communityDoc.name}" community.`,
      actionUrl: `/invite/${invite.token}`,
      metadata: { inviteId: invite._id.toString(), token: invite.token, communityId: communityDoc._id.toString() }
    });
    if (io) {
      io.to(`user:${targetUserId}`).emit('community:invitation-created', {
        inviteId: invite._id.toString(),
        communityId: communityDoc._id.toString()
      });
    }
  } else if (targetUser && classroomDoc) {
    const inviterUser = await User.findById(inviterId).select('full_name username').lean();
    const inviterName = inviterUser?.full_name || inviterUser?.username || 'A student';
    const isStudyRoom = classroomDoc.sessionCategory === 'study_room';
    await notificationService.sendNotification({
      userId: targetUserId,
      actorId: inviterId,
      type: isStudyRoom ? 'study_room_invite' : 'classroom_invite',
      relatedLiveSession: classroomDoc._id,
      relatedContentId: classroomDoc._id,
      dedupKey: `cls_invite:${classroomDoc._id}:${targetUserId}`,
      title: isStudyRoom ? 'Study Room Invitation' : 'Classroom Invitation',
      message: `${inviterName} invited you to join "${classroomDoc.title}".`,
      actionUrl: `/invite/${invite.token}`,
      metadata: { inviteId: invite._id.toString(), token: invite.token, classroomId: classroomDoc._id.toString() }
    });
  } else if (targetUser && eventDoc) {
    const inviterUser = await User.findById(inviterId).select('full_name username').lean();
    const inviterName = inviterUser?.full_name || inviterUser?.username || 'A student';
    await notificationService.sendNotification({
      userId: targetUserId,
      actorId: inviterId,
      type: 'event_invite',
      relatedContentId: eventDoc._id,
      dedupKey: `evt_invite:${eventDoc._id}:${targetUserId}`,
      title: 'Event Invitation',
      message: `${inviterName} invited you to "${eventDoc.title}".`,
      actionUrl: `/invite/${invite.token}`,
      metadata: { inviteId: invite._id.toString(), token: invite.token, eventId: eventDoc._id.toString() }
    });
  }

  if (io) {
    io.to(`user:${inviterId}`).emit('invitation:created', { inviteId: invite._id.toString(), type });
    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('invitation:created', { inviteId: invite._id.toString(), type });
    }
  }

  // Send invite email when inviteeEmail is supplied or targetUser has not disabled invite alerts
  try {
    const emailRecipient = normalizedEmail || targetUser?.email || null;
    if (emailRecipient && emailRecipient.includes('@')) {
      let allowEmail = true;
      if (targetUser?._id) {
        const pref = await NotificationPreference.findOne({ user_id: targetUser._id }).lean();
        if (pref?.toggles) {
          if (type === 'study_group' && pref.toggles.phase1?.group_invites === false) allowEmail = false;
          if (type === 'community' && pref.toggles.phase2?.community_invites === false) allowEmail = false;
          if (type === 'classroom') {
            const isRoom = classroomDoc?.sessionCategory === 'study_room';
            if (isRoom && pref.toggles.phase3?.study_room_invites === false) allowEmail = false;
            if (!isRoom && pref.toggles.phase3?.classroom_invites === false) allowEmail = false;
          }
          if (type === 'event' && pref.toggles.phase4?.event_invites === false) allowEmail = false;
        }
      }
      if (allowEmail) {
        const inviterUser = await User.findById(inviterId).select('full_name username').lean();
        const inviterName = inviterUser?.full_name || inviterUser?.username || 'A student';
        const targetTitle = group?.name || communityDoc?.name || classroomDoc?.title || eventDoc?.title || '';
        emailService
          .sendInvitationEmail(emailRecipient, {
            inviterName,
            type,
            targetTitle,
            inviteToken: invite.token,
            note: invite.note,
          })
          .catch((e) => console.error('Invite email dispatch failed:', e?.message || e));
      }
    }
  } catch (e) {
    console.error('Invite email preference check error:', e?.message || e);
  }

  return invite;
}

async function getInvitePreviewByToken(token) {
  const invite = await Invite.findOne({ token })
    .populate('inviter', 'username full_name avatar_url university department')
    .populate('studyGroup', 'name description category privacy membership_policy member_limit memberships image_url')
    .populate('community', 'name slug description category visibility membershipPolicy memberCount spaceCount coverImage icon')
    .populate('classroom', 'title description subject scheduled_at duration_minutes sessionCategory studyRoomType visibility participant_count max_participants status')
    .populate('event', 'title description eventType eventMode isVirtual venue startDate endDate startTime endTime bannerImage status lifecycleStatus registrationCount capacity approvalRequired');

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

  const communitySummary = invite.community
    ? {
        _id: invite.community._id,
        name: invite.community.name,
        slug: invite.community.slug,
        description: invite.community.description,
        category: invite.community.category,
        visibility: invite.community.visibility,
        membershipPolicy: invite.community.membershipPolicy,
        memberCount: invite.community.memberCount,
        spaceCount: invite.community.spaceCount,
        coverImage: invite.community.coverImage || '',
        icon: invite.community.icon || 'sparkles'
      }
    : null;

  const classroomSummary = invite.classroom
    ? {
        _id: invite.classroom._id,
        title: invite.classroom.title,
        description: invite.classroom.description,
        subject: invite.classroom.subject,
        scheduled_at: invite.classroom.scheduled_at,
        duration_minutes: invite.classroom.duration_minutes,
        sessionCategory: invite.classroom.sessionCategory || 'classroom',
        studyRoomType: invite.classroom.studyRoomType || null,
        visibility: invite.classroom.visibility,
        participant_count: invite.classroom.participant_count,
        max_participants: invite.classroom.max_participants,
        status: invite.classroom.status
      }
    : null;

  const eventSummary = invite.event
    ? {
        _id: invite.event._id,
        title: invite.event.title,
        description: invite.event.description,
        eventType: invite.event.eventType,
        eventMode: invite.event.eventMode,
        isVirtual: invite.event.isVirtual,
        venue: invite.event.venue,
        startDate: invite.event.startDate,
        endDate: invite.event.endDate,
        startTime: invite.event.startTime,
        endTime: invite.event.endTime,
        bannerImage: invite.event.bannerImage,
        status: invite.event.status,
        lifecycleStatus: invite.event.lifecycleStatus,
        registrationCount: invite.event.registrationCount,
        capacity: invite.event.capacity,
        approvalRequired: invite.event.approvalRequired
      }
    : null;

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
    group: groupSummary,
    community: communitySummary,
    classroom: classroomSummary,
    event: eventSummary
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
  let joinedCommunity = null;
  let joinedClassroom = null;
  let joinedEvent = null;
  if (invite.type === 'event') {
    const evt = await Event.findById(invite.event);
    if (!evt || evt.lifecycleStatus === 'cancelled' || evt.status === 'rejected') {
      const err = new Error('This event is no longer available');
      err.statusCode = 404;
      throw err;
    }
    joinedEvent = { _id: evt._id, title: evt.title };
    // Auto-create EventRegistration only when no approval/questions needed and open seat exists
    const existingReg = await EventRegistration.findOne({ eventId: evt._id, userId });
    if (!existingReg && evt.status === 'approved' && !evt.approvalRequired && (!evt.registrationQuestions || evt.registrationQuestions.length === 0)) {
      let regStatus = 'registered';
      if (evt.capacity) {
        const reserved = await Event.findOneAndUpdate(
          { _id: evt._id, registrationCount: { $lt: evt.capacity } },
          { $inc: { registrationCount: 1 } },
          { returnDocument: 'after' }
        );
        if (!reserved && evt.waitlistEnabled !== false) regStatus = 'waitlisted';
      } else {
        await Event.findByIdAndUpdate(evt._id, { $inc: { registrationCount: 1 } });
      }
      await EventRegistration.create({ eventId: evt._id, userId, status: regStatus }).catch(() => {});
    }
  } else if (invite.type === 'classroom') {
    const cls = await VirtualClassroom.findById(invite.classroom);
    if (!cls || cls.status === 'cancelled' || cls.status === 'completed') {
      const err = new Error('This classroom session is no longer active');
      err.statusCode = 404;
      throw err;
    }
    const existingPart = await ClassroomParticipant.findOne({ classroom_id: cls._id, user_id: userId });
    if (existingPart && existingPart.status === 'removed') {
      const err = new Error('You cannot join this session');
      err.statusCode = 403;
      throw err;
    }
    if (!existingPart || ['left', 'waiting_admission', 'rejected'].includes(existingPart.status)) {
      const nextStatus = cls.participant_count >= cls.max_participants ? 'waitlisted' : 'registered';
      await ClassroomParticipant.findOneAndUpdate(
        { classroom_id: cls._id, user_id: userId },
        {
          $set: {
            role: invite.role === 'moderator' ? 'moderator' : 'participant',
            status: nextStatus,
            admitted_at: new Date()
          }
        },
        { upsert: true, returnDocument: 'after' }
      );
      if (nextStatus === 'registered') {
        cls.participant_count += 1;
        await cls.save();
      }
    }
    joinedClassroom = { _id: cls._id, title: cls.title, sessionCategory: cls.sessionCategory || 'classroom' };
  } else if (invite.type === 'community') {
    const comm = await Community.findById(invite.community);
    if (!comm) {
      const err = new Error('Community no longer exists');
      err.statusCode = 404;
      throw err;
    }
    const existingMem = await CommunityMembership.findOne({ community: comm._id, user: userId });
    if (existingMem && existingMem.status === 'banned') {
      const err = new Error('You cannot join this community');
      err.statusCode = 403;
      throw err;
    }
    if (!existingMem || existingMem.status !== 'active') {
      await CommunityMembership.findOneAndUpdate(
        { community: comm._id, user: userId },
        {
          $set: {
            role: invite.role || 'member',
            status: 'active',
            joinedAt: new Date(),
            approvedBy: invite.inviter
          }
        },
        { upsert: true, returnDocument: 'after' }
      );
      const count = await CommunityMembership.countDocuments({ community: comm._id, status: 'active' });
      comm.memberCount = count;
      comm.lastActivityAt = new Date();
      await comm.save();
    }
    joinedCommunity = { _id: comm._id, name: comm.name, slug: comm.slug };
    if (io) {
      io.to(`community_${comm._id}`).emit('community:member-joined', {
        communityId: comm._id.toString(),
        userId
      });
    }
  } else if (invite.type === 'study_group') {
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
    relatedContentId: joinedGroup
      ? joinedGroup._id
      : joinedCommunity
      ? joinedCommunity._id
      : joinedClassroom
      ? joinedClassroom._id
      : invite._id,
    title: 'Invitation Accepted',
    message: joinedGroup
      ? `${acceptorName} accepted your invitation and joined "${joinedGroup.name}".`
      : joinedCommunity
      ? `${acceptorName} accepted your invitation and joined "${joinedCommunity.name}" community.`
      : joinedClassroom
      ? `${acceptorName} accepted your invitation to "${joinedClassroom.title}".`
      : `${acceptorName} joined StudentHub via your invitation.`,
    actionUrl: joinedGroup
      ? `/study-groups/${joinedGroup._id}`
      : joinedCommunity
      ? `/communities/${joinedCommunity.slug}`
      : joinedClassroom
      ? `/classroom/${joinedClassroom._id}`
      : `/profile/${userId}`,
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
      groupId: joinedGroup ? joinedGroup._id.toString() : null,
      communityId: joinedCommunity ? joinedCommunity._id.toString() : null
    });
  }

  // IMPORTANT PRODUCT INVARIANT: Accepting a platform friend invite NEVER auto-creates a Connection.
  const connState = await getConnectionState(userId, invite.inviter);

  const redirectTo = joinedGroup
    ? `/study-groups/${joinedGroup._id}`
    : joinedCommunity
    ? `/communities/${joinedCommunity.slug}`
    : joinedClassroom
    ? `/classroom/${joinedClassroom._id}`
    : joinedEvent
    ? `/events/${joinedEvent._id}`
    : `/profile/${toIdString(invite.inviter)}`;

  return {
    type: invite.type,
    groupId: joinedGroup ? joinedGroup._id : null,
    group: joinedGroup,
    communityId: joinedCommunity ? joinedCommunity._id : null,
    community: joinedCommunity,
    classroomId: joinedClassroom ? joinedClassroom._id : null,
    classroom: joinedClassroom,
    eventId: joinedEvent ? joinedEvent._id : null,
    event: joinedEvent,
    redirectTo,
    inviter: inviterUser,
    connectionStatus: connState.status,
    autoConnected: false,
    message: joinedGroup
      ? `Successfully joined ${joinedGroup.name}!`
      : joinedCommunity
      ? `Successfully joined ${joinedCommunity.name}!`
      : joinedClassroom
      ? `Successfully joined ${joinedClassroom.title}!`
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
