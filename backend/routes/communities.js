const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const auth = require('../middleware/auth');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const Space = require('../models/Space');
const CommunityPost = require('../models/CommunityPost');
const CommunityComment = require('../models/CommunityComment');
const SavedCommunityPost = require('../models/SavedCommunityPost');
const CommunityResource = require('../models/CommunityResource');
const CommunityModerationAction = require('../models/CommunityModerationAction');
const Invite = require('../models/Invite');
const Report = require('../models/Report');
const StudyGroup = require('../models/StudyGroup');
const Event = require('../models/Event');
const VirtualClassroom = require('../models/VirtualClassroom');
const LearningResource = require('../models/LearningResource');
const Note = require('../models/Note');
const User = require('../models/User');
const UserFollow = require('../models/UserFollow');
const Team = require('../models/Team');
const notificationService = require('../services/notificationService');
const inviteService = require('../services/inviteService');
const {
  slugify,
  isSafeHttpUrl,
  getMemberRole,
  canEditCommunitySettings,
  canManageSpaces,
  canManageMembers,
  canModerateContent,
  canAccessCommunityWorkspace,
  canAccessSpace,
  canPostInSpace,
  extractMentionUsernames
} = require('../services/communityPermissionService');
const { toIdString, getConnectionState, isEitherBlocked } = require('../services/socialPrivacyService');

async function resolveCommunity(idOrSlug) {
  if (!idOrSlug) return null;
  if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
    const byId = await Community.findById(idOrSlug);
    if (byId) return byId;
  }
  return Community.findOne({ slug: String(idOrSlug).toLowerCase().trim() });
}

async function resolveMembership(communityId, userId) {
  if (!communityId || !userId) return null;
  return CommunityMembership.findOne({ community: communityId, user: userId });
}

async function hasValidCommunityInvite(communityId, token) {
  if (!token || !communityId) return false;
  const inv = await Invite.findOne({
    token,
    type: 'community',
    community: communityId,
    status: 'pending',
    expiresAt: { $gt: new Date() }
  }).lean();
  return Boolean(inv && inv.uses < inv.maxUses);
}

async function notifyStaff(communityId, payload, excludeUserId = null) {
  const staff = await CommunityMembership.find({
    community: communityId,
    status: 'active',
    role: { $in: ['owner', 'admin', 'moderator'] }
  }).select('user').lean();

  const recipientIds = [...new Set(staff.map((m) => toIdString(m.user)).filter(Boolean))];
  for (const uid of recipientIds) {
    if (excludeUserId && uid === String(excludeUserId)) continue;
    await notificationService.sendNotification({ userId: uid, ...payload });
  }
}

// ---------------------------------------------------------------------------
// 1. DISCOVERY & CATEGORIES
// ---------------------------------------------------------------------------

// GET /api/communities/categories
router.get('/categories', auth.optionalAuth, async (_req, res) => {
  try {
    const rows = await Community.aggregate([
      { $match: { visibility: 'public', status: { $ne: 'archived' } } },
      { $group: { _id: '$category', count: { $sum: 1 }, members: { $sum: '$memberCount' } } },
      { $sort: { count: -1, _id: 1 } }
    ]);
    res.json({
      categories: rows.map((r) => ({ name: r._id, count: r.count, members: r.members }))
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load community categories', error: error.message });
  }
});

// GET /api/communities/discover
router.get('/discover', auth.optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const {
      q = '',
      category = '',
      subject = '',
      department = '',
      interest = '',
      sort = 'recommended',
      page = 1,
      limit = 24
    } = req.query;

    const filter = {
      visibility: 'public',
      status: { $ne: 'archived' }
    };

    if (q && String(q).trim()) {
      const safe = String(q).trim().slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(safe, 'i');
      filter.$or = [
        { name: regex },
        { description: regex },
        { category: regex },
        { subject: regex },
        { department: regex },
        { tags: regex }
      ];
    }

    if (category && category !== 'all') {
      filter.category = new RegExp(`^${String(category).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
    if (subject && subject !== 'all') {
      filter.subject = new RegExp(String(subject).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (department && department !== 'all') {
      filter.department = new RegExp(String(department).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (interest && interest !== 'all') {
      filter.tags = new RegExp(String(interest).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }

    let user = null;
    const membershipMap = new Map();
    if (userId) {
      const [userDoc, myMemberships] = await Promise.all([
        User.findById(userId).select('university department skills interestTags').lean(),
        CommunityMembership.find({ user: userId }).select('community status role').lean()
      ]);
      user = userDoc;
      for (const m of myMemberships) {
        membershipMap.set(toIdString(m.community), m);
      }
    }

    const communities = await Community.find(filter)
      .populate('owner', 'username full_name avatar_url')
      .sort(sort === 'newest' ? { createdAt: -1 } : sort === 'popular' ? { memberCount: -1 } : { lastActivityAt: -1 })
      .limit(100)
      .lean();

    const userSkills = new Set(
      (user?.skills || []).map((s) => (typeof s === 'string' ? s : s?.skillName || '').toLowerCase()).filter(Boolean)
    );
    const userInterests = new Set((user?.interestTags || []).map((t) => String(t).toLowerCase()));

    const enriched = communities.map((c) => {
      const mem = membershipMap.get(toIdString(c._id));
      let matchScore = (c.memberCount || 0) * 0.5 + (c.discussionCount || 0) * 0.3;
      const tags = (c.tags || []).map((t) => t.toLowerCase());
      if (user) {
        if (user.department && c.department && user.department.toLowerCase() === c.department.toLowerCase()) matchScore += 6;
        for (const t of tags) {
          if (userSkills.has(t)) matchScore += 5;
          if (userInterests.has(t)) matchScore += 4;
        }
        if (userSkills.has((c.category || '').toLowerCase())) matchScore += 4;
      }
      return {
        ...c,
        myMembership: mem ? { status: mem.status, role: mem.role } : null,
        recommendationScore: matchScore
      };
    });

    if (sort === 'recommended') {
      enriched.sort((a, b) => b.recommendationScore - a.recommendationScore);
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 24, 1), 60);
    const paged = enriched.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    const departments = [...new Set(communities.map((c) => c.department).filter(Boolean))].sort();
    const subjects = [...new Set(communities.map((c) => c.subject).filter(Boolean))].sort();

    res.json({
      communities: paged,
      total: enriched.length,
      page: pageNum,
      filters: { departments, subjects }
    });
  } catch (error) {
    console.error('Discover communities error:', error);
    res.status(500).json({ message: 'Failed to load communities', error: error.message });
  }
});

// GET /api/communities/mine
router.get('/mine', auth, async (req, res) => {
  try {
    const memberships = await CommunityMembership.find({
      user: req.user.id,
      status: { $in: ['active', 'pending'] }
    })
      .populate({
        path: 'community',
        populate: { path: 'owner', select: 'username full_name avatar_url' }
      })
      .sort({ updatedAt: -1 })
      .lean();

    const activeCommunityIds = memberships
      .filter((m) => m.status === 'active' && m.community)
      .map((m) => m.community._id);

    const spaces = activeCommunityIds.length
      ? await Space.find({ community: { $in: activeCommunityIds }, isArchived: false })
          .select('community lastPostAt postCount')
          .lean()
      : [];

    const spacesByCommunity = new Map();
    for (const s of spaces) {
      const cid = toIdString(s.community);
      if (!spacesByCommunity.has(cid)) spacesByCommunity.set(cid, []);
      spacesByCommunity.get(cid).push(s);
    }

    const items = memberships
      .filter((m) => m.community)
      .map((m) => {
        const cid = toIdString(m.community._id);
        const commSpaces = spacesByCommunity.get(cid) || [];
        const visitMap = m.spaceLastVisited || {};
        let unreadSpacesCount = 0;
        for (const sp of commSpaces) {
          const lastVisit = visitMap[sp._id.toString()];
          if (sp.postCount > 0 && (!lastVisit || new Date(sp.lastPostAt) > new Date(lastVisit))) {
            unreadSpacesCount += 1;
          }
        }
        return {
          ...m.community,
          myRole: m.role,
          membershipStatus: m.status,
          unreadSpacesCount
        };
      });

    res.json({
      communities: items.filter((i) => i.membershipStatus === 'active'),
      pending: items.filter((i) => i.membershipStatus === 'pending')
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load your communities', error: error.message });
  }
});

// ---------------------------------------------------------------------------
// 2. CREATE & UPDATE COMMUNITY
// ---------------------------------------------------------------------------

// POST /api/communities
router.post('/', auth, async (req, res) => {
  try {
    const {
      name,
      slug,
      description,
      category,
      subject = '',
      department = '',
      tags = [],
      coverImage = '',
      icon = 'sparkles',
      guidelines,
      visibility = 'public',
      membershipPolicy = 'open'
    } = req.body;

    if (!name || !String(name).trim() || !description || !String(description).trim() || !category) {
      return res.status(400).json({ message: 'Community name, description, and category are required.' });
    }

    if (!['public', 'private', 'unlisted'].includes(visibility)) {
      return res.status(400).json({ message: 'Invalid visibility value' });
    }
    if (!['open', 'approval', 'invite_only'].includes(membershipPolicy)) {
      return res.status(400).json({ message: 'Invalid membership policy value' });
    }
    if (coverImage && !isSafeHttpUrl(coverImage)) {
      return res.status(400).json({ message: 'Invalid cover image URL' });
    }

    const baseSlug = slugify(slug || name);
    if (!baseSlug) {
      return res.status(400).json({ message: 'A valid community name or URL slug is required' });
    }

    const existingConflict = await Community.findOne({
      $or: [{ slug: baseSlug }, { name: new RegExp(`^${String(name).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }]
    }).lean();
    if (existingConflict) {
      return res.status(409).json({
        message: existingConflict.slug === baseSlug
          ? 'A community with this URL slug already exists.'
          : 'A community with this name already exists.'
      });
    }

    const cleanTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
      : String(tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12);

    const community = await Community.create({
      name: String(name).trim(),
      slug: baseSlug,
      description: String(description).trim(),
      category: String(category).trim(),
      subject: String(subject || '').trim(),
      department: String(department || '').trim(),
      tags: cleanTags,
      coverImage: coverImage ? String(coverImage).trim() : '',
      icon: String(icon || 'sparkles').trim(),
      guidelines: guidelines ? String(guidelines).trim() : undefined,
      visibility,
      membershipPolicy,
      owner: req.user.id,
      memberCount: 1,
      spaceCount: 3
    });

    await CommunityMembership.create({
      community: community._id,
      user: req.user.id,
      role: 'owner',
      status: 'active',
      joinedAt: new Date()
    });

    const starterSpaces = await Space.insertMany([
      {
        community: community._id,
        name: 'Announcements',
        slug: 'announcements',
        description: 'Official community updates, milestones, and pinned notices.',
        type: 'announcements',
        order: 0,
        visibility: 'all_members',
        postingPermission: 'staff_only',
        isPinned: true,
        createdBy: req.user.id
      },
      {
        community: community._id,
        name: 'General Discussion',
        slug: 'general',
        description: 'Open peer discussions, introductions, and collaborative ideas.',
        type: 'general',
        order: 1,
        visibility: 'all_members',
        postingPermission: 'all_members',
        isDefault: true,
        createdBy: req.user.id
      },
      {
        community: community._id,
        name: 'Questions & Answers',
        slug: 'qa',
        description: 'Ask subject questions and share helpful verified answers.',
        type: 'qa',
        order: 2,
        visibility: 'all_members',
        postingPermission: 'all_members',
        createdBy: req.user.id
      }
    ]);

    res.status(201).json({
      community,
      spaces: starterSpaces
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Community name or slug already exists.' });
    }
    console.error('Create community error:', error);
    res.status(500).json({ message: 'Failed to create community', error: error.message });
  }
});

// GET /api/communities/:idOrSlug - Community Preview or Full Workspace Bootstrap
router.get('/:idOrSlug', auth.optionalAuth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.idOrSlug);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const userId = req.user?.id || null;
    const isPlatformAdmin = req.user?.role === 'admin';
    const inviteToken = req.query.inviteToken ? String(req.query.inviteToken) : null;
    const membership = userId ? await resolveMembership(community._id, userId) : null;

    if (membership?.status === 'banned') {
      return res.status(403).json({ message: 'You do not have access to this community.' });
    }

    const validInvite = await hasValidCommunityInvite(community._id, inviteToken);
    if (!canAccessCommunityWorkspace(community, membership, { isValidInvite: validInvite, isPlatformAdmin })) {
      return res.status(403).json({ message: 'This community is private or invite-only.' });
    }

    await community.populate('owner', 'username full_name avatar_url university department');

    const moderators = await CommunityMembership.find({
      community: community._id,
      status: 'active',
      role: { $in: ['owner', 'admin', 'moderator'] }
    })
      .populate('user', 'username full_name avatar_url')
      .lean();

    const myRole = getMemberRole(membership, community, userId);
    const isRestrictedPreview = community.visibility !== 'public' && !myRole && !isPlatformAdmin;

    const allSpaces = isRestrictedPreview
      ? []
      : await Space.find({ community: community._id }).sort({ isPinned: -1, order: 1, createdAt: 1 }).lean();

    const visitMap = membership?.spaceLastVisited || new Map();
    const visibleSpaces = allSpaces
      .filter((sp) => canAccessSpace(sp, community, membership, userId))
      .map((sp) => {
        const lastVisit = visitMap instanceof Map ? visitMap.get(sp._id.toString()) : visitMap?.[sp._id.toString()];
        const hasUnread = Boolean(
          myRole && sp.postCount > 0 && (!lastVisit || new Date(sp.lastPostAt) > new Date(lastVisit))
        );
        return { ...sp, hasUnread };
      });

    const [upcomingEvents, upcomingClassrooms, linkedGroups, pendingRequestsCount] = isRestrictedPreview
      ? [[], [], [], 0]
      : await Promise.all([
          Event.find({
            communityId: community._id,
            status: 'approved',
            endDate: { $gte: new Date() }
          })
            .sort({ startDate: 1 })
            .limit(4)
            .select('title startDate startTime eventType isVirtual venue')
            .lean(),
          VirtualClassroom.find({
            communityId: community._id,
            status: { $in: ['scheduled', 'live'] }
          })
            .sort({ scheduled_at: 1 })
            .limit(4)
            .select('title subject scheduled_at duration_minutes status')
            .lean(),
          StudyGroup.find({
            $or: [
              { _id: { $in: community.linkedStudyGroups || [] } },
              { category: community.category }
            ],
            privacy: 'public'
          })
            .limit(4)
            .select('name description category privacy member_limit memberships')
            .lean(),
          canManageMembers(myRole, community, 'member')
            ? CommunityMembership.countDocuments({ community: community._id, status: 'pending' })
            : Promise.resolve(0)
        ]);

    res.json({
      community,
      spaces: visibleSpaces,
      moderators,
      myMembership: membership
        ? { status: membership.status, role: myRole || membership.role }
        : null,
      myRole,
      isRestrictedPreview,
      pendingRequestsCount,
      upcomingEvents,
      upcomingClassrooms,
      relatedStudyGroups: linkedGroups.map((g) => ({
        ...g,
        member_count: (g.memberships || []).filter((m) => m.status === 'active').length
      }))
    });
  } catch (error) {
    console.error('Get community error:', error);
    res.status(500).json({ message: 'Failed to load community', error: error.message });
  }
});

// PUT /api/communities/:id - Edit settings (Owner / Admin)
router.put('/:id', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const membership = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(membership, community, req.user.id);
    if (!canEditCommunitySettings(role)) {
      return res.status(403).json({ message: 'Only community owners and admins can edit settings.' });
    }

    const {
      name,
      description,
      category,
      subject,
      department,
      tags,
      coverImage,
      icon,
      guidelines,
      visibility,
      membershipPolicy,
      permissionsConfig
    } = req.body;

    if (name !== undefined) community.name = String(name).trim();
    if (description !== undefined) community.description = String(description).trim();
    if (category !== undefined) community.category = String(category).trim();
    if (subject !== undefined) community.subject = String(subject).trim();
    if (department !== undefined) community.department = String(department).trim();
    if (guidelines !== undefined) community.guidelines = String(guidelines).trim();
    if (icon !== undefined) community.icon = String(icon).trim();
    if (coverImage !== undefined) {
      if (coverImage && !isSafeHttpUrl(coverImage)) {
        return res.status(400).json({ message: 'Invalid cover image URL' });
      }
      community.coverImage = coverImage;
    }
    if (Array.isArray(tags)) {
      community.tags = tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12);
    }
    if (['public', 'private', 'unlisted'].includes(visibility)) {
      community.visibility = visibility;
    }
    if (['open', 'approval', 'invite_only'].includes(membershipPolicy)) {
      community.membershipPolicy = membershipPolicy;
    }
    if (permissionsConfig && typeof permissionsConfig === 'object') {
      community.permissionsConfig = {
        moderatorsCanManageSpaces:
          typeof permissionsConfig.moderatorsCanManageSpaces === 'boolean'
            ? permissionsConfig.moderatorsCanManageSpaces
            : community.permissionsConfig?.moderatorsCanManageSpaces,
        moderatorsCanApproveMembers:
          typeof permissionsConfig.moderatorsCanApproveMembers === 'boolean'
            ? permissionsConfig.moderatorsCanApproveMembers
            : community.permissionsConfig?.moderatorsCanApproveMembers
      };
    }

    await community.save();
    res.json({ message: 'Community settings updated', community });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'A community with this name already exists.' });
    }
    res.status(500).json({ message: 'Failed to update community', error: error.message });
  }
});

// ---------------------------------------------------------------------------
// 3. MEMBERSHIP, INVITES & ROLES
// ---------------------------------------------------------------------------

// POST /api/communities/:id/join
router.post('/:id/join', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const existing = await resolveMembership(community._id, req.user.id);
    if (existing) {
      if (existing.status === 'banned') {
        return res.status(403).json({ message: 'You have been banned from this community.' });
      }
      if (existing.status === 'active') {
        return res.status(400).json({ message: 'You are already a member of this community.' });
      }
      if (existing.status === 'pending') {
        return res.status(409).json({ message: 'Your join request is already pending approval.' });
      }
    }

    if (community.membershipPolicy === 'invite_only') {
      return res.status(403).json({ message: 'This community is invite-only.' });
    }

    const nextStatus = community.membershipPolicy === 'open' && community.visibility === 'public'
      ? 'active'
      : 'pending';

    const note = String(req.body?.note || '').trim().slice(0, 300);

    const membership = await CommunityMembership.findOneAndUpdate(
      { community: community._id, user: req.user.id },
      {
        $set: {
          role: 'member',
          status: nextStatus,
          requestNote: note,
          requestedAt: nextStatus === 'pending' ? new Date() : null,
          joinedAt: nextStatus === 'active' ? new Date() : null
        }
      },
      { upsert: true, returnDocument: 'after' }
    );

    if (nextStatus === 'active') {
      community.memberCount = await CommunityMembership.countDocuments({
        community: community._id,
        status: 'active'
      });
      community.lastActivityAt = new Date();
      await community.save();

      if (req.io) {
        req.io.to(`community_${community._id}`).emit('community:member-joined', {
          communityId: community._id.toString(),
          userId: req.user.id
        });
      }
    } else {
      const requester = await User.findById(req.user.id).select('full_name username').lean();
      const requesterName = requester?.full_name || requester?.username || 'A student';
      await notifyStaff(community._id, {
        actorId: req.user.id,
        type: 'community_join_request',
        relatedContentId: community._id,
        dedupKey: `comm_join_req:${community._id}:${req.user.id}`,
        title: 'New Community Join Request',
        message: `${requesterName} requested to join "${community.name}".`,
        actionUrl: `/communities/${community.slug}?tab=members`
      }, req.user.id);

      if (req.io) {
        req.io.to(`community_${community._id}`).emit('community:join-request', {
          communityId: community._id.toString(),
          userId: req.user.id
        });
      }
    }

    res.json({
      message: nextStatus === 'active' ? `Joined ${community.name}!` : 'Join request sent to community admins.',
      status: nextStatus,
      membership
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to join community', error: error.message });
  }
});

// POST /api/communities/:id/leave
router.post('/:id/leave', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    if (community.owner.toString() === req.user.id) {
      return res.status(400).json({ message: 'Community owner must transfer ownership before leaving.' });
    }

    await CommunityMembership.deleteOne({ community: community._id, user: req.user.id });
    community.memberCount = await CommunityMembership.countDocuments({
      community: community._id,
      status: 'active'
    });
    await community.save();

    if (req.io) {
      req.io.to(`community_${community._id}`).emit('community:member-left', {
        communityId: community._id.toString(),
        userId: req.user.id
      });
    }

    res.json({ message: 'Left community successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to leave community', error: error.message });
  }
});

// GET /api/communities/:id/members
router.get('/:id/members', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const myMembership = await resolveMembership(community._id, req.user.id);
    const myRole = getMemberRole(myMembership, community, req.user.id);

    if (!myRole && community.visibility !== 'public') {
      return res.status(403).json({ message: 'Join this community to view its members.' });
    }
    if (!myRole) {
      return res.status(403).json({ message: 'Only community members can inspect the member directory.' });
    }

    const { search = '', roleFilter = 'all' } = req.query;
    const isStaff = canModerateContent(myRole);

    const statusFilter = isStaff ? ['active', 'pending', 'banned'] : ['active'];
    const rows = await CommunityMembership.find({
      community: community._id,
      status: { $in: statusFilter }
    })
      .populate('user', 'username full_name avatar_url university department graduation_year bio privacySettings lastActiveAt')
      .sort({ joinedAt: 1 })
      .lean();

    const searchLower = String(search).trim().toLowerCase();
    const onlineUsers = req.app.get('onlineUsers');

    const members = [];
    const pendingRequests = [];
    const bannedMembers = [];

    for (const row of rows) {
      if (!row.user) continue;
      const u = row.user;
      if (searchLower) {
        const hay = `${u.full_name || ''} ${u.username || ''} ${u.university || ''} ${u.department || ''}`.toLowerCase();
        if (!hay.includes(searchLower)) continue;
      }

      const uid = toIdString(u._id);
      const conn = uid !== req.user.id
        ? await getConnectionState(req.user.id, uid)
        : { status: 'self', connectionId: null };

      const entry = {
        _id: row._id,
        role: toIdString(community.owner) === uid ? 'owner' : row.role,
        status: row.status,
        joinedAt: row.joinedAt,
        requestedAt: row.requestedAt,
        requestNote: row.requestNote || '',
        bannedReason: row.bannedReason || null,
        warningsCount: Array.isArray(row.warnings) ? row.warnings.length : 0,
        connectionStatus: conn.status,
        connectionId: conn.connectionId || null,
        user: {
          _id: uid,
          username: u.username || '',
          full_name: u.full_name || u.username || 'Student',
          avatar_url: u.avatar_url || '',
          university: u.university || '',
          department: u.privacySettings?.showDepartmentYear === false ? '' : u.department || '',
          graduation_year: u.privacySettings?.showDepartmentYear === false ? null : u.graduation_year || null,
          isOnline:
            u.privacySettings?.showOnlineStatus !== false &&
            Boolean(onlineUsers && typeof onlineUsers.has === 'function' && onlineUsers.has(uid))
        }
      };

      if (row.status === 'pending') pendingRequests.push(entry);
      else if (row.status === 'banned') bannedMembers.push(entry);
      else if (roleFilter === 'all' || entry.role === roleFilter) members.push(entry);
    }

    res.json({ members, pendingRequests, bannedMembers });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load community members', error: error.message });
  }
});

// PUT /api/communities/:id/members/:userId - Approve, Reject, Role Update, Remove, Ban, Unban
router.put('/:id/members/:userId', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const actorMembership = await resolveMembership(community._id, req.user.id);
    const actorRole = getMemberRole(actorMembership, community, req.user.id);
    if (!actorRole) return res.status(403).json({ message: 'Not authorized' });

    const targetId = req.params.userId;
    if (toIdString(community.owner) === targetId) {
      return res.status(400).json({ message: 'Cannot modify the community owner membership here.' });
    }

    const targetMembership = await resolveMembership(community._id, targetId);
    if (!targetMembership) {
      return res.status(404).json({ message: 'Member record not found' });
    }

    const { action, role: requestedRole, reason = '' } = req.body;
    const targetCurrentRole = targetMembership.role || 'member';

    if (action === 'approve' || action === 'reject') {
      if (!canManageMembers(actorRole, community, 'member')) {
        return res.status(403).json({ message: 'You do not have permission to review join requests.' });
      }
      if (targetMembership.status !== 'pending') {
        return res.status(400).json({ message: 'Membership request is not pending.' });
      }

      if (action === 'approve') {
        targetMembership.status = 'active';
        targetMembership.joinedAt = new Date();
        targetMembership.approvedBy = req.user.id;
        await targetMembership.save();

        community.memberCount = await CommunityMembership.countDocuments({ community: community._id, status: 'active' });
        await community.save();

        await notificationService.sendNotification({
          userId: targetId,
          actorId: req.user.id,
          type: 'community_join_approved',
          relatedContentId: community._id,
          title: 'Join Request Approved',
          message: `Your request to join "${community.name}" was approved!`,
          actionUrl: `/communities/${community.slug}`
        });
      } else {
        targetMembership.status = 'rejected';
        await targetMembership.save();

        await notificationService.sendNotification({
          userId: targetId,
          actorId: req.user.id,
          type: 'community_join_rejected',
          relatedContentId: community._id,
          title: 'Join Request Declined',
          message: `Your request to join "${community.name}" was declined.`,
          actionUrl: `/communities`
        });
      }
      return res.json({ message: `Request ${action}ed`, membership: targetMembership });
    }

    if (action === 'role' || requestedRole) {
      const nextRole = requestedRole;
      if (!['member', 'moderator', 'admin'].includes(nextRole)) {
        return res.status(400).json({ message: 'Invalid role' });
      }
      if (actorRole !== 'owner' && !(actorRole === 'admin' && nextRole !== 'admin' && targetCurrentRole !== 'admin')) {
        return res.status(403).json({ message: 'Insufficient permission to change this member role.' });
      }
      targetMembership.role = nextRole;
      await targetMembership.save();

      await notificationService.sendNotification({
        userId: targetId,
        actorId: req.user.id,
        type: 'community_role_updated',
        relatedContentId: community._id,
        message: `Your role in "${community.name}" is now ${nextRole}.`,
        actionUrl: `/communities/${community.slug}`
      });

      return res.json({ message: 'Member role updated', membership: targetMembership });
    }

    if (['remove', 'ban', 'unban'].includes(action)) {
      if (!canManageMembers(actorRole, community, targetCurrentRole)) {
        return res.status(403).json({ message: 'Insufficient permission to manage this member.' });
      }

      if (action === 'remove') {
        await targetMembership.deleteOne();
      } else if (action === 'ban') {
        targetMembership.status = 'banned';
        targetMembership.bannedReason = String(reason || 'Removed by moderator');
        await targetMembership.save();
      } else if (action === 'unban') {
        await targetMembership.deleteOne();
      }

      community.memberCount = await CommunityMembership.countDocuments({ community: community._id, status: 'active' });
      await community.save();

      if (action === 'ban' || action === 'remove') {
        await CommunityModerationAction.create({
          community: community._id,
          actor: req.user.id,
          targetType: 'member',
          targetId,
          action: action === 'ban' ? 'ban_member' : 'remove_member',
          reason: String(reason || '')
        });
        await notificationService.sendNotification({
          userId: targetId,
          actorId: req.user.id,
          type: 'community_moderation_action',
          relatedContentId: community._id,
          message: action === 'ban'
            ? `You were banned from "${community.name}".`
            : `You were removed from "${community.name}".`,
          actionUrl: `/communities`
        });
      }

      return res.json({ message: `Member ${action} completed` });
    }

    res.status(400).json({ message: 'Unsupported membership action' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update member', error: error.message });
  }
});

// POST /api/communities/:id/transfer-ownership
router.post('/:id/transfer-ownership', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });
    if (toIdString(community.owner) !== req.user.id) {
      return res.status(403).json({ message: 'Only the community owner can transfer ownership.' });
    }

    const { newOwnerId } = req.body;
    const newOwnerMem = await CommunityMembership.findOne({
      community: community._id,
      user: newOwnerId,
      status: 'active'
    });
    if (!newOwnerMem) {
      return res.status(400).json({ message: 'Target user must be an active member of the community.' });
    }

    const oldOwnerMem = await CommunityMembership.findOne({ community: community._id, user: req.user.id });
    if (oldOwnerMem) {
      oldOwnerMem.role = 'admin';
      await oldOwnerMem.save();
    }
    newOwnerMem.role = 'owner';
    await newOwnerMem.save();

    community.owner = newOwnerId;
    await community.save();

    res.json({ message: 'Ownership transferred successfully', community });
  } catch (error) {
    res.status(500).json({ message: 'Failed to transfer ownership', error: error.message });
  }
});

// GET/POST /api/communities/:id/invites
router.get('/:id/invites', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canModerateContent(role)) {
      return res.status(403).json({ message: 'Only staff can view community invites.' });
    }

    const invites = await Invite.find({ type: 'community', community: community._id })
      .sort({ createdAt: -1 })
      .populate('inviter', 'username full_name avatar_url')
      .populate('targetUser', 'username full_name avatar_url')
      .lean();
    res.json({ invites });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load invites', error: error.message });
  }
});

router.post('/:id/invites', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const { targetUserId = null, inviteeEmail = null, role = 'member', note = '', maxUses = 25 } = req.body;
    const invite = await inviteService.createInvite({
      inviterId: req.user.id,
      type: 'community',
      communityId: community._id.toString(),
      targetUserId,
      inviteeEmail,
      role,
      note,
      maxUses,
      io: req.io
    });
    res.status(201).json({ invite, inviteUrl: `/invite/${invite.token}` });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || 'Failed to create invite' });
  }
});

// ---------------------------------------------------------------------------
// 4. SPACES & CHANNELS
// ---------------------------------------------------------------------------

// GET /api/communities/:id/spaces
router.get('/:id/spaces', auth.optionalAuth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const userId = req.user?.id || null;
    const mem = userId ? await resolveMembership(community._id, userId) : null;
    if (!canAccessCommunityWorkspace(community, mem, { isPlatformAdmin: req.user?.role === 'admin' })) {
      return res.status(403).json({ message: 'Access to this community is restricted.' });
    }

    const spaces = await Space.find({ community: community._id })
      .sort({ isPinned: -1, order: 1, createdAt: 1 })
      .lean();
    const visible = spaces.filter((sp) => canAccessSpace(sp, community, mem, userId));
    res.json({ spaces: visible });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load spaces', error: error.message });
  }
});

// POST /api/communities/:id/spaces
router.post('/:id/spaces', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canManageSpaces(role, community)) {
      return res.status(403).json({ message: 'You do not have permission to create spaces in this community.' });
    }

    const {
      name,
      description = '',
      type = 'general',
      visibility = 'all_members',
      allowedRoles = ['owner', 'admin', 'moderator', 'member'],
      allowedMembers = [],
      postingPermission = type === 'announcements' ? 'staff_only' : 'all_members',
      isPinned = false
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Space name is required.' });
    }
    if (!['general', 'announcements', 'qa', 'resources', 'showcase', 'events'].includes(type)) {
      return res.status(400).json({ message: 'Invalid space type' });
    }

    let spaceSlug = slugify(name);
    if (!spaceSlug) spaceSlug = `space-${Date.now()}`;
    const existingSlug = await Space.findOne({ community: community._id, slug: spaceSlug }).lean();
    if (existingSlug) {
      spaceSlug = `${spaceSlug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const maxOrderDoc = await Space.findOne({ community: community._id }).sort({ order: -1 }).select('order').lean();
    const space = await Space.create({
      community: community._id,
      name: String(name).trim(),
      slug: spaceSlug,
      description: String(description || '').trim(),
      type,
      order: (maxOrderDoc?.order ?? -1) + 1,
      visibility: ['all_members', 'roles', 'explicit'].includes(visibility) ? visibility : 'all_members',
      allowedRoles: Array.isArray(allowedRoles) ? allowedRoles : ['owner', 'admin'],
      allowedMembers: Array.isArray(allowedMembers) ? allowedMembers.filter((id) => mongoose.Types.ObjectId.isValid(id)) : [],
      postingPermission: ['all_members', 'staff_only'].includes(postingPermission) ? postingPermission : 'all_members',
      isPinned: Boolean(isPinned),
      createdBy: req.user.id
    });

    community.spaceCount = await Space.countDocuments({ community: community._id, isArchived: false });
    await community.save();

    if (req.io) {
      req.io.to(`community_${community._id}`).emit('space:created', {
        communityId: community._id.toString(),
        space
      });
    }

    res.status(201).json({ space });
  } catch (error) {
    res.status(500).json({ message: 'Failed to create space', error: error.message });
  }
});

// PUT /api/communities/:id/spaces/reorder
router.put('/:id/spaces/reorder', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canManageSpaces(role, community)) {
      return res.status(403).json({ message: 'Not authorized to reorder spaces' });
    }

    const { spaceIds } = req.body;
    if (!Array.isArray(spaceIds)) return res.status(400).json({ message: 'spaceIds array is required' });

    for (let i = 0; i < spaceIds.length; i += 1) {
      if (mongoose.Types.ObjectId.isValid(spaceIds[i])) {
        await Space.updateOne({ _id: spaceIds[i], community: community._id }, { $set: { order: i } });
      }
    }
    res.json({ message: 'Spaces reordered' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to reorder spaces', error: error.message });
  }
});

// PUT /api/communities/:id/spaces/:spaceId - Edit, Archive, Restore, Permissions
router.put('/:id/spaces/:spaceId', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canManageSpaces(role, community)) {
      return res.status(403).json({ message: 'You do not have permission to edit spaces.' });
    }

    const space = await Space.findOne({ _id: req.params.spaceId, community: community._id });
    if (!space) return res.status(404).json({ message: 'Space not found' });

    const {
      name,
      description,
      type,
      visibility,
      allowedRoles,
      allowedMembers,
      postingPermission,
      isPinned,
      isArchived
    } = req.body;

    if (name !== undefined) space.name = String(name).trim();
    if (description !== undefined) space.description = String(description).trim();
    if (type && ['general', 'announcements', 'qa', 'resources', 'showcase', 'events'].includes(type)) {
      space.type = type;
    }
    if (visibility && ['all_members', 'roles', 'explicit'].includes(visibility)) {
      space.visibility = visibility;
    }
    if (Array.isArray(allowedRoles)) space.allowedRoles = allowedRoles;
    if (Array.isArray(allowedMembers)) {
      space.allowedMembers = allowedMembers.filter((id) => mongoose.Types.ObjectId.isValid(id));
    }
    if (postingPermission && ['all_members', 'staff_only'].includes(postingPermission)) {
      space.postingPermission = postingPermission;
    }
    if (typeof isPinned === 'boolean') space.isPinned = isPinned;
    if (typeof isArchived === 'boolean') {
      space.isArchived = isArchived;
      space.archivedAt = isArchived ? new Date() : null;
    }

    await space.save();
    community.spaceCount = await Space.countDocuments({ community: community._id, isArchived: false });
    await community.save();

    res.json({ space });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update space', error: error.message });
  }
});

// POST /api/communities/:id/spaces/:spaceId/visit
router.post('/:id/spaces/:spaceId/visit', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    await CommunityMembership.updateOne(
      { community: community._id, user: req.user.id, status: 'active' },
      { $set: { [`spaceLastVisited.${req.params.spaceId}`]: new Date() } }
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update visit timestamp', error: error.message });
  }
});

// ---------------------------------------------------------------------------
// 5. DISCUSSIONS, COMMENTS, REACTIONS, BOOKMARKS & Q&A
// ---------------------------------------------------------------------------

// GET /api/communities/:id/discussions
router.get('/:id/discussions', auth.optionalAuth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const userId = req.user?.id || null;
    const mem = userId ? await resolveMembership(community._id, userId) : null;
    if (!canAccessCommunityWorkspace(community, mem, { isPlatformAdmin: req.user?.role === 'admin' })) {
      return res.status(403).json({ message: 'Join this private community to view discussions.' });
    }
    if (community.visibility !== 'public' && !getMemberRole(mem, community, userId)) {
      return res.status(403).json({ message: 'Join this private community to view discussions.' });
    }

    const { spaceId = '', sort = 'latest', postType = 'all', tag = '', q = '' } = req.query;

    const allSpaces = await Space.find({ community: community._id }).lean();
    const accessibleSpaces = allSpaces.filter((sp) => canAccessSpace(sp, community, mem, userId));
    const accessibleSpaceIds = accessibleSpaces.map((s) => s._id);

    if (spaceId) {
      if (!mongoose.Types.ObjectId.isValid(spaceId)) {
        return res.status(400).json({ message: 'Invalid spaceId' });
      }
      const targetSpace = allSpaces.find((s) => s._id.toString() === spaceId);
      if (!targetSpace || !canAccessSpace(targetSpace, community, mem, userId)) {
        return res.status(403).json({ message: 'You do not have access to this space.' });
      }
    }

    const query = {
      communityId: community._id,
      status: { $nin: ['hidden', 'deleted'] },
      spaceId: spaceId ? new mongoose.Types.ObjectId(spaceId) : { $in: accessibleSpaceIds }
    };

    if (postType && postType !== 'all') {
      query.postType = postType;
    }
    if (tag) {
      query.tags = new RegExp(String(tag).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (q && String(q).trim()) {
      const safe = String(q).trim().slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(safe, 'i');
      query.$or = [{ title: regex }, { content: regex }, { tags: regex }];
    }
    if (sort === 'unanswered') {
      query.postType = 'question';
      query.isAnswered = { $ne: true };
    } else if (sort === 'pinned') {
      query.is_pinned = true;
    } else if (sort === 'following' && userId) {
      const follows = await UserFollow.find({ follower_id: userId }).select('followed_id').lean();
      query.user_id = { $in: follows.map((f) => f.followed_id) };
    }

    const sortSpec = sort === 'popular'
      ? { is_pinned: -1, like_count: -1, comment_count: -1, createdAt: -1 }
      : { is_pinned: -1, createdAt: -1 };

    const posts = await CommunityPost.find(query)
      .sort(sortSpec)
      .limit(50)
      .populate('user_id', 'username full_name avatar_url university department')
      .populate('spaceId', 'name slug type')
      .populate('linkedTeamId', 'title category status')
      .populate('linkedStudyGroupId', 'name category privacy')
      .populate('linkedResourceId', 'title technology topic')
      .lean();

    let savedIds = new Set();
    if (userId && posts.length) {
      const saved = await SavedCommunityPost.find({
        user_id: userId,
        post_id: { $in: posts.map((p) => p._id) }
      }).select('post_id').lean();
      savedIds = new Set(saved.map((s) => toIdString(s.post_id)));
    }

    const enriched = posts.map((p) => ({
      ...p,
      isBookmarked: savedIds.has(toIdString(p._id)),
      myReaction: userId
        ? (p.reactions || []).find((r) => toIdString(r.userId) === userId)?.emoji || null
        : null
    }));

    res.json({ discussions: enriched });
  } catch (error) {
    console.error('Get community discussions error:', error);
    res.status(500).json({ message: 'Failed to load discussions', error: error.message });
  }
});

// POST /api/communities/:id/discussions
router.post('/:id/discussions', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const {
      spaceId,
      title = '',
      content,
      postType = 'discussion',
      tags = [],
      attachments = [],
      linkedTeamId = null,
      linkedStudyGroupId = null,
      linkedResourceId = null,
      pollOptions = []
    } = req.body;

    if (!content || !String(content).trim()) {
      return res.status(400).json({ message: 'Post content is required.' });
    }

    const space = spaceId
      ? await Space.findOne({ _id: spaceId, community: community._id })
      : await Space.findOne({ community: community._id, isArchived: false }).sort({ isDefault: -1, order: 1 });

    if (!space) return res.status(404).json({ message: 'Space not found in this community' });

    const perm = canPostInSpace(space, community, mem, req.user.id);
    if (!perm.allowed) {
      return res.status(403).json({ message: perm.reason });
    }

    if (postType === 'announcement' && !canModerateContent(getMemberRole(mem, community, req.user.id))) {
      return res.status(403).json({ message: 'Only community owners, admins, and moderators can publish announcements.' });
    }

    const cleanTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
      : String(tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8);

    const safeAttachments = Array.isArray(attachments)
      ? attachments
          .filter((a) => a && a.url && isSafeHttpUrl(a.url))
          .slice(0, 6)
          .map((a) => ({
            name: String(a.name || 'Attachment').slice(0, 120),
            url: String(a.url).trim(),
            fileType: String(a.fileType || 'link'),
            isPrivate: Boolean(a.isPrivate)
          }))
      : [];

    // Resolve @mentions
    const mentionedUsernames = extractMentionUsernames(`${title} ${content}`);
    const mentionedUsers = mentionedUsernames.length
      ? await User.find({ username: { $in: mentionedUsernames }, banned: { $ne: true } }).select('_id username').lean()
      : [];

    const cleanPollOptions = Array.isArray(pollOptions)
      ? pollOptions
          .map((o) => ({ text: String(typeof o === 'string' ? o : o?.text || '').trim(), voteCount: 0 }))
          .filter((o) => o.text)
          .slice(0, 6)
      : [];

    const categoryMap = {
      discussion: 'discussion',
      question: 'question',
      announcement: 'announcement',
      resource: 'resource',
      showcase: 'showcase',
      poll: 'poll'
    };

    const post = await CommunityPost.create({
      user_id: req.user.id,
      communityId: community._id,
      spaceId: space._id,
      title: String(title || '').trim(),
      content: String(content).trim(),
      postType: ['discussion', 'question', 'announcement', 'resource', 'showcase', 'poll'].includes(postType)
        ? postType
        : 'discussion',
      category: categoryMap[postType] || 'discussion',
      tags: cleanTags,
      attachments: safeAttachments,
      mentions: mentionedUsers.map((u) => u._id),
      linkedTeamId: linkedTeamId && mongoose.Types.ObjectId.isValid(linkedTeamId) ? linkedTeamId : null,
      linkedStudyGroupId: linkedStudyGroupId && mongoose.Types.ObjectId.isValid(linkedStudyGroupId) ? linkedStudyGroupId : null,
      linkedResourceId: linkedResourceId && mongoose.Types.ObjectId.isValid(linkedResourceId) ? linkedResourceId : null,
      pollOptions: cleanPollOptions,
      isOfficial: postType === 'announcement'
    });

    space.postCount = (space.postCount || 0) + 1;
    space.lastPostAt = new Date();
    community.discussionCount = (community.discussionCount || 0) + 1;
    community.lastActivityAt = new Date();
    await Promise.all([space.save(), community.save()]);

    const populatedPost = await CommunityPost.findById(post._id)
      .populate('user_id', 'username full_name avatar_url university department')
      .populate('spaceId', 'name slug type')
      .populate('linkedTeamId', 'title category status')
      .populate('linkedStudyGroupId', 'name category privacy')
      .lean();

    const authorName = populatedPost.user_id?.full_name || populatedPost.user_id?.username || 'A member';

    // Notify mentioned users (only users permitted to view this community & space)
    for (const mu of mentionedUsers) {
      if (toIdString(mu._id) === req.user.id) continue;
      if (community.visibility !== 'public' || space.visibility !== 'all_members') {
        const targetMem = await resolveMembership(community._id, mu._id);
        if (!canAccessSpace(space, community, targetMem, toIdString(mu._id))) continue;
      }
      await notificationService.sendNotification({
        userId: mu._id,
        actorId: req.user.id,
        type: 'community_mention',
        relatedContentId: post._id,
        message: `${authorName} mentioned you in ${community.name} (${space.name}).`,
        actionUrl: `/communities/${community.slug}?space=${space._id}&post=${post._id}`
      });
      if (req.io) {
        req.io.to(`user:${toIdString(mu._id)}`).emit('discussion:mentioned', {
          communityId: community._id.toString(),
          spaceId: space._id.toString(),
          postId: post._id.toString()
        });
      }
    }

    // Notify community members for official announcements (capped batch to avoid spam)
    if (post.postType === 'announcement') {
      const members = await CommunityMembership.find({
        community: community._id,
        status: 'active',
        user: { $ne: req.user.id }
      }).select('user').limit(200).lean();
      for (const member of members) {
        await notificationService.sendNotification({
          userId: member.user,
          actorId: req.user.id,
          type: 'community_announcement',
          relatedContentId: post._id,
          dedupKey: `comm_ann:${post._id}`,
          title: `Announcement in ${community.name}`,
          message: post.title || `${authorName} posted a new announcement in ${community.name}.`,
          actionUrl: `/communities/${community.slug}?space=${space._id}&post=${post._id}`
        });
      }
    }

    if (req.io) {
      req.io.to(`community_${community._id}`).emit('discussion:created', {
        communityId: community._id.toString(),
        spaceId: space._id.toString(),
        post: populatedPost
      });
    }

    res.status(201).json({ post: populatedPost });
  } catch (error) {
    console.error('Create discussion error:', error);
    res.status(500).json({ message: 'Failed to create discussion', error: error.message });
  }
});

// GET /api/communities/:id/discussions/:postId - Full Thread + Comments
router.get('/:id/discussions/:postId', auth.optionalAuth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const userId = req.user?.id || null;
    const mem = userId ? await resolveMembership(community._id, userId) : null;
    if (community.visibility !== 'public' && !getMemberRole(mem, community, userId)) {
      return res.status(403).json({ message: 'Join this community to view discussions.' });
    }

    const post = await CommunityPost.findOne({ _id: req.params.postId, communityId: community._id })
      .populate('user_id', 'username full_name avatar_url university department')
      .populate('spaceId', 'name slug type visibility allowedRoles allowedMembers isArchived')
      .populate('linkedTeamId', 'title category status')
      .populate('linkedStudyGroupId', 'name category privacy')
      .lean();

    if (!post || post.status === 'deleted' || (post.status === 'hidden' && !canModerateContent(getMemberRole(mem, community, userId)))) {
      return res.status(404).json({ message: 'Discussion not found' });
    }

    if (post.spaceId && !canAccessSpace(post.spaceId, community, mem, userId)) {
      return res.status(403).json({ message: 'You do not have access to this space.' });
    }

    const comments = await CommunityComment.find({ post_id: post._id, status: 'active' })
      .sort({ isAcceptedAnswer: -1, createdAt: 1 })
      .populate('user_id', 'username full_name avatar_url university department')
      .lean();

    const isBookmarked = userId
      ? Boolean(await SavedCommunityPost.exists({ user_id: userId, post_id: post._id }))
      : false;

    res.json({
      post: {
        ...post,
        isBookmarked,
        myReaction: userId
          ? (post.reactions || []).find((r) => toIdString(r.userId) === userId)?.emoji || null
          : null
      },
      comments
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load discussion', error: error.message });
  }
});

// PUT /api/communities/:id/discussions/:postId - Edit Post or Moderate Pin/Lock
router.put('/:id/discussions/:postId', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    const post = await CommunityPost.findOne({ _id: req.params.postId, communityId: community._id });
    if (!post) return res.status(404).json({ message: 'Discussion not found' });

    const isAuthor = toIdString(post.user_id) === req.user.id;
    const isMod = canModerateContent(role);
    if (!isAuthor && !isMod) {
      return res.status(403).json({ message: 'Not authorized to edit this discussion' });
    }

    const { title, content, tags, is_pinned, isLocked } = req.body;
    if (title !== undefined && isAuthor) post.title = String(title).trim();
    if (content !== undefined && isAuthor) {
      post.content = String(content).trim();
      post.edited_at = new Date();
    }
    if (Array.isArray(tags) && isAuthor) {
      post.tags = tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
    }
    if (typeof is_pinned === 'boolean') {
      if (!isMod) return res.status(403).json({ message: 'Only moderators can pin/unpin discussions.' });
      post.is_pinned = is_pinned;
    }
    if (typeof isLocked === 'boolean') {
      if (!isMod) return res.status(403).json({ message: 'Only moderators can lock/unlock discussions.' });
      post.isLocked = isLocked;
    }

    await post.save();
    if (req.io) {
      req.io.to(`community_${community._id}`).emit('discussion:updated', {
        communityId: community._id.toString(),
        postId: post._id.toString(),
        post
      });
    }
    res.json({ post });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update discussion', error: error.message });
  }
});

// DELETE /api/communities/:id/discussions/:postId
router.delete('/:id/discussions/:postId', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    const post = await CommunityPost.findOne({ _id: req.params.postId, communityId: community._id });
    if (!post) return res.status(404).json({ message: 'Discussion not found' });

    const isAuthor = toIdString(post.user_id) === req.user.id;
    const isMod = canModerateContent(role);
    if (!isAuthor && !isMod) {
      return res.status(403).json({ message: 'Not authorized to delete this discussion' });
    }

    post.status = 'deleted';
    await post.save();
    community.discussionCount = Math.max((community.discussionCount || 1) - 1, 0);
    await community.save();

    res.json({ message: 'Discussion deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete discussion', error: error.message });
  }
});

// POST /api/communities/:id/discussions/:postId/react
router.post('/:id/discussions/:postId/react', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    if (!getMemberRole(mem, community, req.user.id)) {
      return res.status(403).json({ message: 'Join this community to react to posts.' });
    }

    const emoji = ['like', 'helpful', 'celebrate', 'insightful'].includes(req.body?.emoji)
      ? req.body.emoji
      : 'like';

    const post = await CommunityPost.findOne({ _id: req.params.postId, communityId: community._id });
    if (!post || post.status !== 'active') return res.status(404).json({ message: 'Discussion not found' });

    const existingIdx = (post.reactions || []).findIndex((r) => toIdString(r.userId) === req.user.id);
    let myReaction = emoji;
    if (existingIdx !== -1) {
      if (post.reactions[existingIdx].emoji === emoji) {
        post.reactions.splice(existingIdx, 1);
        myReaction = null;
      } else {
        post.reactions[existingIdx].emoji = emoji;
      }
    } else {
      post.reactions.push({ userId: req.user.id, emoji });
    }

    post.like_count = post.reactions.length;
    await post.save();

    if (req.io) {
      req.io.to(`community_${community._id}`).emit('discussion:reaction-updated', {
        communityId: community._id.toString(),
        postId: post._id.toString(),
        like_count: post.like_count,
        reactions: post.reactions
      });
    }

    res.json({ like_count: post.like_count, myReaction, reactions: post.reactions });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update reaction', error: error.message });
  }
});

// POST /api/communities/:id/discussions/:postId/bookmark
router.post('/:id/discussions/:postId/bookmark', auth, async (req, res) => {
  try {
    const existing = await SavedCommunityPost.findOne({
      user_id: req.user.id,
      post_id: req.params.postId
    });
    if (existing) {
      await existing.deleteOne();
      return res.json({ isBookmarked: false });
    }
    await SavedCommunityPost.create({ user_id: req.user.id, post_id: req.params.postId });
    res.json({ isBookmarked: true });
  } catch (error) {
    res.status(500).json({ message: 'Failed to bookmark post', error: error.message });
  }
});

// POST /api/communities/:id/discussions/:postId/comments
router.post('/:id/discussions/:postId/comments', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    if (!getMemberRole(mem, community, req.user.id)) {
      return res.status(403).json({ message: 'Join this community to reply.' });
    }

    const post = await CommunityPost.findOne({ _id: req.params.postId, communityId: community._id });
    if (!post || post.status !== 'active') return res.status(404).json({ message: 'Discussion not found' });
    if (post.isLocked) {
      return res.status(403).json({ message: 'This discussion has been locked by a moderator.' });
    }

    const text = String(req.body?.text || req.body?.content || '').trim();
    const parentId = req.body?.parent_id && mongoose.Types.ObjectId.isValid(req.body.parent_id)
      ? req.body.parent_id
      : null;

    if (!text) return res.status(400).json({ message: 'Comment text is required.' });

    const mentionedUsernames = extractMentionUsernames(text);
    const mentionedUsers = mentionedUsernames.length
      ? await User.find({ username: { $in: mentionedUsernames }, banned: { $ne: true } }).select('_id').lean()
      : [];

    const comment = await CommunityComment.create({
      post_id: post._id,
      user_id: req.user.id,
      parent_id: parentId,
      text,
      mentions: mentionedUsers.map((u) => u._id)
    });

    post.comment_count = (post.comment_count || 0) + 1;
    await post.save();

    const populated = await CommunityComment.findById(comment._id)
      .populate('user_id', 'username full_name avatar_url university department')
      .lean();

    const commenterName = populated.user_id?.full_name || populated.user_id?.username || 'Someone';
    const postAuthorId = toIdString(post.user_id);

    if (postAuthorId && postAuthorId !== req.user.id) {
      const notifType = post.postType === 'question' ? 'community_question_answered' : 'community_reply';
      await notificationService.sendNotification({
        userId: postAuthorId,
        actorId: req.user.id,
        type: notifType,
        relatedContentId: post._id,
        message: post.postType === 'question'
          ? `${commenterName} answered your question in "${community.name}".`
          : `${commenterName} replied to your discussion in "${community.name}".`,
        actionUrl: `/communities/${community.slug}?space=${post.spaceId}&post=${post._id}`
      });
    }

    for (const mu of mentionedUsers) {
      const mId = toIdString(mu._id);
      if (mId === req.user.id || mId === postAuthorId) continue;
      await notificationService.sendNotification({
        userId: mId,
        actorId: req.user.id,
        type: 'community_mention',
        relatedContentId: post._id,
        message: `${commenterName} mentioned you in a reply in "${community.name}".`,
        actionUrl: `/communities/${community.slug}?space=${post.spaceId}&post=${post._id}`
      });
    }

    if (req.io) {
      req.io.to(`community_${community._id}`).emit('discussion:commented', {
        communityId: community._id.toString(),
        postId: post._id.toString(),
        comment: populated,
        comment_count: post.comment_count
      });
    }

    res.status(201).json({ comment: populated, comment_count: post.comment_count });
  } catch (error) {
    res.status(500).json({ message: 'Failed to post reply', error: error.message });
  }
});

// PUT /api/communities/:id/discussions/:postId/accept-answer/:commentId
router.put('/:id/discussions/:postId/accept-answer/:commentId', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);

    const post = await CommunityPost.findOne({ _id: req.params.postId, communityId: community._id });
    if (!post) return res.status(404).json({ message: 'Discussion not found' });
    if (post.postType !== 'question') {
      return res.status(400).json({ message: 'Only questions can have an accepted answer.' });
    }

    const isQuestionAuthor = toIdString(post.user_id) === req.user.id;
    const isMod = canModerateContent(role);
    if (!isQuestionAuthor && !isMod) {
      return res.status(403).json({ message: 'Only the question author or community moderators can accept an answer.' });
    }

    const comment = await CommunityComment.findOne({ _id: req.params.commentId, post_id: post._id, status: 'active' });
    if (!comment) return res.status(404).json({ message: 'Answer not found' });

    await CommunityComment.updateMany({ post_id: post._id }, { $set: { isAcceptedAnswer: false } });
    comment.isAcceptedAnswer = true;
    await comment.save();

    post.acceptedAnswerId = comment._id;
    post.isAnswered = true;
    await post.save();

    if (toIdString(comment.user_id) !== req.user.id) {
      await notificationService.sendNotification({
        userId: comment.user_id,
        actorId: req.user.id,
        type: 'community_question_answered',
        relatedContentId: post._id,
        message: `Your answer in "${community.name}" was marked as the accepted answer!`,
        actionUrl: `/communities/${community.slug}?space=${post.spaceId}&post=${post._id}`
      });
    }

    res.json({ message: 'Accepted answer saved', acceptedAnswerId: comment._id });
  } catch (error) {
    res.status(500).json({ message: 'Failed to accept answer', error: error.message });
  }
});

// ---------------------------------------------------------------------------
// 6. RESOURCES, STUDY GROUPS, EVENTS & CLASSROOM SESSIONS
// ---------------------------------------------------------------------------

// GET /api/communities/:id/resources
router.get('/:id/resources', auth.optionalAuth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const userId = req.user?.id || null;
    const mem = userId ? await resolveMembership(community._id, userId) : null;
    if (community.visibility !== 'public' && !getMemberRole(mem, community, userId)) {
      return res.status(403).json({ message: 'Join this community to view resources.' });
    }

    const { spaceId = '', q = '', category = 'all' } = req.query;
    const query = { community: community._id, status: 'active' };
    if (spaceId && mongoose.Types.ObjectId.isValid(spaceId)) query.space = spaceId;
    if (category && category !== 'all') query.category = category;
    if (q && String(q).trim()) {
      const regex = new RegExp(String(q).trim().slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ title: regex }, { description: regex }, { tags: regex }];
    }

    const resources = await CommunityResource.find(query)
      .sort({ createdAt: -1 })
      .populate('sharedBy', 'username full_name avatar_url')
      .populate('space', 'name slug isArchived')
      .populate('learningResourceId', 'title technology topic difficulty youtubeId thumbnailUrl')
      .populate('noteId', 'title subject file_type')
      .lean();

    const filtered = resources.filter((r) => !r.space || !r.space.isArchived);
    res.json({ resources: filtered });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load community resources', error: error.message });
  }
});

// POST /api/communities/:id/resources
router.post('/:id/resources', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    if (!getMemberRole(mem, community, req.user.id)) {
      return res.status(403).json({ message: 'Only active members can share resources in this community.' });
    }

    const {
      spaceId = null,
      title,
      description = '',
      category = 'Guide',
      tags = [],
      resourceType = 'link',
      externalUrl = '',
      fileUrl = '',
      learningResourceId = null,
      noteId = null
    } = req.body;

    if (spaceId) {
      const space = await Space.findOne({ _id: spaceId, community: community._id });
      if (!space) return res.status(404).json({ message: 'Target space not found' });
      const perm = canPostInSpace(space, community, mem, req.user.id);
      if (!perm.allowed) return res.status(403).json({ message: perm.reason });
    }

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Resource title is required' });
    }
    if (externalUrl && !isSafeHttpUrl(externalUrl)) {
      return res.status(400).json({ message: 'Resource URL must use http or https' });
    }
    if (fileUrl && !isSafeHttpUrl(fileUrl)) {
      return res.status(400).json({ message: 'Invalid file URL' });
    }

    const resource = await CommunityResource.create({
      community: community._id,
      space: spaceId || null,
      sharedBy: req.user.id,
      title: String(title).trim(),
      description: String(description || '').trim(),
      category: String(category || 'Guide').trim(),
      tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [],
      resourceType,
      externalUrl: externalUrl ? String(externalUrl).trim() : '',
      fileUrl: fileUrl ? String(fileUrl).trim() : '',
      learningResourceId: learningResourceId && mongoose.Types.ObjectId.isValid(learningResourceId) ? learningResourceId : null,
      noteId: noteId && mongoose.Types.ObjectId.isValid(noteId) ? noteId : null
    });

    const populated = await CommunityResource.findById(resource._id)
      .populate('sharedBy', 'username full_name avatar_url')
      .populate('space', 'name slug')
      .lean();

    res.status(201).json({ resource: populated });
  } catch (error) {
    res.status(500).json({ message: 'Failed to share resource', error: error.message });
  }
});

// DELETE /api/communities/:id/resources/:resId
router.delete('/:id/resources/:resId', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    const resource = await CommunityResource.findOne({ _id: req.params.resId, community: community._id });
    if (!resource) return res.status(404).json({ message: 'Resource not found' });

    if (toIdString(resource.sharedBy) !== req.user.id && !canModerateContent(role)) {
      return res.status(403).json({ message: 'Not authorized to remove this resource' });
    }

    await resource.deleteOne();
    res.json({ message: 'Resource removed' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to remove resource', error: error.message });
  }
});

// GET /api/communities/:id/sessions - Linked Events + Virtual Classrooms
router.get('/:id/sessions', auth.optionalAuth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const userId = req.user?.id || null;
    const mem = userId ? await resolveMembership(community._id, userId) : null;
    if (community.visibility !== 'public' && !getMemberRole(mem, community, userId)) {
      return res.status(403).json({ message: 'Join this community to view sessions.' });
    }

    const [events, classrooms] = await Promise.all([
      Event.find({ communityId: community._id, status: 'approved' })
        .sort({ startDate: 1 })
        .limit(20)
        .populate('hostedBy', 'username full_name avatar_url')
        .lean(),
      VirtualClassroom.find({ communityId: community._id, status: { $ne: 'cancelled' } })
        .sort({ scheduled_at: 1 })
        .limit(20)
        .populate('host_id', 'username full_name avatar_url')
        .lean()
    ]);

    res.json({ events, classrooms });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load community sessions', error: error.message });
  }
});

// POST /api/communities/:id/sessions/link - Associate an existing Classroom or Event with this Community
router.post('/:id/sessions/link', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canModerateContent(role)) {
      return res.status(403).json({ message: 'Only community staff can link events or classrooms.' });
    }

    const { sessionType, targetId, spaceId = null } = req.body;
    if (!['event', 'classroom'].includes(sessionType) || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({ message: 'Valid sessionType and targetId are required.' });
    }

    if (sessionType === 'event') {
      const evt = await Event.findById(targetId);
      if (!evt) return res.status(404).json({ message: 'Event not found' });
      evt.communityId = community._id;
      if (spaceId && mongoose.Types.ObjectId.isValid(spaceId)) evt.spaceId = spaceId;
      await evt.save();
      return res.json({ message: 'Event linked to community', event: evt });
    }

    const cls = await VirtualClassroom.findById(targetId);
    if (!cls) return res.status(404).json({ message: 'Classroom not found' });
    cls.communityId = community._id;
    if (spaceId && mongoose.Types.ObjectId.isValid(spaceId)) cls.spaceId = spaceId;
    await cls.save();
    return res.json({ message: 'Classroom linked to community', classroom: cls });
  } catch (error) {
    res.status(500).json({ message: 'Failed to link session', error: error.message });
  }
});

// POST /api/communities/:id/study-groups/link
router.post('/:id/study-groups/link', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canModerateContent(role)) {
      return res.status(403).json({ message: 'Only community staff can link study groups.' });
    }

    const { studyGroupId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(studyGroupId)) {
      return res.status(400).json({ message: 'Valid studyGroupId is required.' });
    }

    const group = await StudyGroup.findById(studyGroupId).select('name category privacy');
    if (!group) return res.status(404).json({ message: 'Study group not found' });

    await Community.updateOne(
      { _id: community._id },
      { $addToSet: { linkedStudyGroups: group._id } }
    );
    res.json({ message: 'Study group linked', group });
  } catch (error) {
    res.status(500).json({ message: 'Failed to link study group', error: error.message });
  }
});

// ---------------------------------------------------------------------------
// 7. MODERATION & SAFETY
// ---------------------------------------------------------------------------

// POST /api/communities/:id/reports
router.post('/:id/reports', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    if (!getMemberRole(mem, community, req.user.id)) {
      return res.status(403).json({ message: 'Only active members can submit reports.' });
    }

    const { contentType, contentId, reason, notes = '' } = req.body;
    if (!['community_post', 'community_comment', 'community_member', 'community_resource'].includes(contentType)) {
      return res.status(400).json({ message: 'Invalid report contentType' });
    }
    if (!contentId || !mongoose.Types.ObjectId.isValid(contentId) || !reason) {
      return res.status(400).json({ message: 'Valid contentId and reason are required' });
    }

    const report = await Report.create({
      content_type: contentType,
      content_id: contentId,
      reported_by: req.user.id,
      reason: String(reason).trim(),
      notes: notes ? String(notes).trim() : null,
      context_data: { communityId: community._id.toString(), communitySlug: community.slug }
    });

    await notifyStaff(community._id, {
      actorId: req.user.id,
      type: 'community_moderation_action',
      relatedContentId: community._id,
      message: `New moderation report in "${community.name}": ${reason}`,
      actionUrl: `/communities/${community.slug}?tab=moderation`
    }, req.user.id);

    res.status(201).json({ report, message: 'Report submitted for review.' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to submit report', error: error.message });
  }
});

// GET /api/communities/:id/moderation/reports & logs
router.get('/:id/moderation/reports', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canModerateContent(role)) {
      return res.status(403).json({ message: 'Moderator access required.' });
    }

    const [reports, logs] = await Promise.all([
      Report.find({
        'context_data.communityId': community._id.toString(),
        content_type: { $in: ['community_post', 'community_comment', 'community_member', 'community_resource'] }
      })
        .sort({ created_at: -1 })
        .limit(50)
        .populate('reported_by', 'username full_name avatar_url')
        .lean(),
      CommunityModerationAction.find({ community: community._id })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate('actor', 'username full_name')
        .lean()
    ]);

    res.json({ reports, logs });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load moderation queue', error: error.message });
  }
});

// POST /api/communities/:id/moderation/actions
router.post('/:id/moderation/actions', auth, async (req, res) => {
  try {
    const community = await resolveCommunity(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    const mem = await resolveMembership(community._id, req.user.id);
    const role = getMemberRole(mem, community, req.user.id);
    if (!canModerateContent(role)) {
      return res.status(403).json({ message: 'Moderator access required.' });
    }

    const { action, targetType, targetId, reportId = null, reason = '', notes = '' } = req.body;
    const allowedActions = [
      'warn', 'hide_post', 'restore_post', 'lock_post', 'unlock_post',
      'pin_post', 'unpin_post', 'remove_comment', 'remove_member', 'ban_member',
      'resolve_report', 'dismiss_report', 'remove_resource'
    ];
    if (!allowedActions.includes(action)) {
      return res.status(400).json({ message: 'Invalid moderation action' });
    }

    if (targetType === 'post' && mongoose.Types.ObjectId.isValid(targetId)) {
      const update = {};
      if (action === 'hide_post') update.status = 'hidden';
      if (action === 'restore_post') update.status = 'active';
      if (action === 'lock_post') update.isLocked = true;
      if (action === 'unlock_post') update.isLocked = false;
      if (action === 'pin_post') update.is_pinned = true;
      if (action === 'unpin_post') update.is_pinned = false;
      if (Object.keys(update).length > 0) {
        await CommunityPost.updateOne({ _id: targetId, communityId: community._id }, { $set: update });
      }
    } else if (targetType === 'comment' && action === 'remove_comment' && mongoose.Types.ObjectId.isValid(targetId)) {
      await CommunityComment.updateOne({ _id: targetId }, { $set: { status: 'hidden' } });
    } else if (targetType === 'member' && mongoose.Types.ObjectId.isValid(targetId)) {
      if (toIdString(community.owner) === String(targetId)) {
        return res.status(400).json({ message: 'Cannot apply moderation sanctions to the community owner.' });
      }
      if (action === 'warn') {
        await CommunityMembership.updateOne(
          { community: community._id, user: targetId },
          { $push: { warnings: { reason: reason || 'Community guideline warning', issuedBy: req.user.id } } }
        );
        await notificationService.sendNotification({
          userId: targetId,
          actorId: req.user.id,
          type: 'community_moderation_action',
          relatedContentId: community._id,
          message: `You received a warning in "${community.name}": ${reason || 'Please follow community guidelines.'}`,
          actionUrl: `/communities/${community.slug}`
        });
      } else if (action === 'ban_member' || action === 'remove_member') {
        const targetMem = await resolveMembership(community._id, targetId);
        if (!canManageMembers(role, community, targetMem?.role || 'member')) {
          return res.status(403).json({ message: 'Insufficient permission to remove or ban this member.' });
        }
        if (action === 'ban_member') {
          await CommunityMembership.updateOne(
            { community: community._id, user: targetId },
            { $set: { status: 'banned', bannedReason: reason || 'Banned by moderator' } }
          );
        } else {
          await CommunityMembership.deleteOne({ community: community._id, user: targetId });
        }
        community.memberCount = await CommunityMembership.countDocuments({ community: community._id, status: 'active' });
        await community.save();
      }
    }

    if (reportId && mongoose.Types.ObjectId.isValid(reportId)) {
      await Report.updateOne(
        { _id: reportId },
        { $set: { status: 'reviewed', admin_note: `${action}: ${notes || reason}` } }
      );
    }

    const log = await CommunityModerationAction.create({
      community: community._id,
      actor: req.user.id,
      targetType: targetType || 'report',
      targetId: mongoose.Types.ObjectId.isValid(targetId) ? targetId : reportId,
      reportId: reportId && mongoose.Types.ObjectId.isValid(reportId) ? reportId : null,
      action,
      reason: String(reason || ''),
      notes: String(notes || '')
    });

    res.status(201).json({ message: 'Moderation action recorded', log });
  } catch (error) {
    res.status(500).json({ message: 'Failed to execute moderation action', error: error.message });
  }
});

// Helper metadata endpoint for showcase/resource/session linking
router.get('/:id/link-options', auth, async (req, res) => {
  try {
    const [teams, groups, learningResources, notes, events, classrooms] = await Promise.all([
      Team.find({ $or: [{ creator: req.user.id }, { 'members.user': req.user.id }] })
        .select('title category status')
        .limit(12)
        .lean(),
      StudyGroup.find({
        $or: [
          { owner_id: req.user.id },
          { memberships: { $elemMatch: { user: req.user.id, status: 'active' } } },
          { privacy: 'public' }
        ]
      })
        .select('name category privacy')
        .limit(15)
        .lean(),
      LearningResource.find({}).sort({ views: -1 }).select('title technology topic').limit(15).lean(),
      Note.find({}).sort({ created_at: -1 }).select('title subject').limit(15).lean(),
      Event.find({
        $or: [{ hostedBy: req.user.id }, { createdBy: req.user.id }, { status: 'approved' }]
      })
        .sort({ startDate: 1 })
        .select('title startDate isVirtual venue status')
        .limit(20)
        .lean(),
      VirtualClassroom.find({
        status: { $ne: 'cancelled' },
        $or: [{ host_id: req.user.id }, { visibility: 'public' }]
      })
        .sort({ scheduled_at: 1 })
        .select('title scheduled_at subject status visibility')
        .limit(20)
        .lean()
    ]);

    res.json({ teams, groups, learningResources, notes, events, classrooms });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load link options', error: error.message });
  }
});

module.exports = router;
