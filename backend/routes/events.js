const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const router = express.Router();
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const EventAttendance = require('../models/EventAttendance');
const EventFeedback = require('../models/EventFeedback');
const EventBookmark = require('../models/EventBookmark');
const EventDiscussion = require('../models/EventDiscussion');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const StudyGroup = require('../models/StudyGroup');
const Team = require('../models/Team');
const TeamMember = require('../models/TeamMember');
const User = require('../models/User');
const notificationService = require('../services/notificationService');
const inviteService = require('../services/inviteService');
const authMiddleware = require('../middleware/auth');
const adminMiddleware = require('../middleware/admin');
const { notifyDashboardUpdate } = require('../services/dashboardCache');
const { ingestEvents } = require('../services/eventIngestion');
const {
  EVENT_CATEGORIES,
  isSafeUrlOrNull,
  isOrganizerOrCoHost,
  isEventStaff,
  getUserScopedContextIds,
  canUserViewEvent,
  issueEventTicketToken,
  verifyEventTicketToken,
} = require('../services/eventAccessService');
const { hasPermission } = require('../config/rbac');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

function sanitizeEventPayload(body = {}, existing = null) {
  const out = {};

  if (typeof body.title === 'string') out.title = body.title.trim().slice(0, 200);
  if (typeof body.description === 'string') out.description = body.description.trim().slice(0, 5000);
  if (typeof body.eventType === 'string') out.eventType = body.eventType.trim();
  if (typeof body.hostName === 'string') out.hostName = body.hostName.trim().slice(0, 120);
  if (typeof body.department === 'string') out.department = body.department.trim().slice(0, 100) || null;
  if (typeof body.timezone === 'string' && body.timezone.trim()) out.timezone = body.timezone.trim().slice(0, 64);

  if (body.bannerImage !== undefined) out.bannerImage = isSafeUrlOrNull(body.bannerImage);
  if (body.rulesDocument !== undefined) out.rulesDocument = isSafeUrlOrNull(body.rulesDocument);
  if (body.meetingUrl !== undefined) out.meetingUrl = isSafeUrlOrNull(body.meetingUrl);
  if (body.externalRegistrationLink !== undefined) {
    out.externalRegistrationLink = isSafeUrlOrNull(body.externalRegistrationLink);
  }

  if (['online', 'in_person', 'hybrid'].includes(body.eventMode)) {
    out.eventMode = body.eventMode;
    out.isVirtual = body.eventMode === 'online';
  } else if (typeof body.isVirtual === 'boolean') {
    out.isVirtual = body.isVirtual;
    out.eventMode = body.isVirtual ? 'online' : 'in_person';
  }

  if (typeof body.venue === 'string') out.venue = body.venue.trim().slice(0, 300);
  if (typeof body.venueInstructions === 'string') out.venueInstructions = body.venueInstructions.trim().slice(0, 500);

  if (body.startDate !== undefined) out.startDate = new Date(body.startDate);
  if (body.endDate !== undefined) out.endDate = new Date(body.endDate);
  if (typeof body.startTime === 'string') out.startTime = body.startTime.trim().slice(0, 20);
  if (typeof body.endTime === 'string') out.endTime = body.endTime.trim().slice(0, 20);

  if (['public', 'community', 'group', 'invite_only', 'college'].includes(body.visibility)) {
    out.visibility = body.visibility;
  }

  if (typeof body.registrationRequired === 'boolean') out.registrationRequired = body.registrationRequired;
  if (body.registrationOpenAt !== undefined) {
    out.registrationOpenAt = body.registrationOpenAt ? new Date(body.registrationOpenAt) : null;
  }
  if (body.registrationDeadline !== undefined) {
    out.registrationDeadline = body.registrationDeadline ? new Date(body.registrationDeadline) : null;
  }
  if (body.capacity !== undefined) {
    out.capacity = body.capacity === null || body.capacity === '' ? null : Number(body.capacity);
  }
  if (typeof body.approvalRequired === 'boolean') out.approvalRequired = body.approvalRequired;
  if (typeof body.waitlistEnabled === 'boolean') out.waitlistEnabled = body.waitlistEnabled;
  if (typeof body.cancellationPolicy === 'string') out.cancellationPolicy = body.cancellationPolicy.trim().slice(0, 500);
  if (typeof body.attendanceRequired === 'boolean') out.attendanceRequired = body.attendanceRequired;
  if (typeof body.attendanceEnabled === 'boolean') out.attendanceEnabled = body.attendanceEnabled;
  if (body.checkInWindowMinutes !== undefined) {
    out.checkInWindowMinutes = Math.min(1440, Math.max(15, Number(body.checkInWindowMinutes) || 120));
  }
  if (typeof body.requirements === 'string') out.requirements = body.requirements.trim().slice(0, 1500);

  if (Array.isArray(body.tags)) {
    out.tags = body.tags.slice(0, 20).map((t) => String(t).trim()).filter(Boolean);
  }
  if (Array.isArray(body.prizes)) {
    out.prizes = body.prizes.slice(0, 10).map((p) => String(p).trim()).filter(Boolean);
  }
  if (body.teamSize && typeof body.teamSize === 'object') {
    out.teamSize = {
      min: Math.max(1, Number(body.teamSize.min) || 1),
      max: Math.max(1, Number(body.teamSize.max) || 4),
    };
  }
  if (Array.isArray(body.agenda)) {
    out.agenda = body.agenda.slice(0, 40).map((item) => ({
      time: typeof item.time === 'string' ? item.time.trim().slice(0, 40) : '',
      endTime: typeof item.endTime === 'string' ? item.endTime.trim().slice(0, 40) : '',
      title: typeof item.title === 'string' ? item.title.trim().slice(0, 160) : '',
      description: typeof item.description === 'string' ? item.description.trim().slice(0, 500) : '',
      speakerName: typeof item.speakerName === 'string' ? item.speakerName.trim().slice(0, 120) : '',
      locationOrLink: typeof item.locationOrLink === 'string' ? item.locationOrLink.trim().slice(0, 300) : '',
    })).filter((a) => a.title);
  }
  if (Array.isArray(body.speakers)) {
    out.speakers = body.speakers.slice(0, 20).map((sp) => ({
      name: typeof sp.name === 'string' ? sp.name.trim().slice(0, 120) : '',
      role: typeof sp.role === 'string' ? sp.role.trim().slice(0, 160) : '',
      bio: typeof sp.bio === 'string' ? sp.bio.trim().slice(0, 600) : '',
      avatarUrl: isSafeUrlOrNull(sp.avatarUrl) || '',
      userId: isValidId(sp.userId) ? sp.userId : null,
    })).filter((s) => s.name);
  }
  if (Array.isArray(body.relatedResources)) {
    out.relatedResources = body.relatedResources
      .slice(0, 15)
      .map((r) => ({
        title: typeof r.title === 'string' ? r.title.trim().slice(0, 160) : '',
        url: isSafeUrlOrNull(r.url) || '',
      }))
      .filter((r) => r.title && r.url);
  }
  if (Array.isArray(body.registrationQuestions)) {
    out.registrationQuestions = body.registrationQuestions
      .slice(0, 10)
      .map((q, idx) => ({
        id: String(q.id || `q_${idx + 1}`).slice(0, 32),
        label: typeof q.label === 'string' ? q.label.trim().slice(0, 200) : '',
        required: Boolean(q.required),
      }))
      .filter((q) => q.label);
  }

  if (body.classroomId && isValidId(body.classroomId)) out.classroomId = body.classroomId;
  if (body.communityId !== undefined) out.communityId = isValidId(body.communityId) ? body.communityId : null;
  if (body.spaceId !== undefined) out.spaceId = isValidId(body.spaceId) ? body.spaceId : null;
  if (body.studyGroupId !== undefined) out.studyGroupId = isValidId(body.studyGroupId) ? body.studyGroupId : null;
  if (body.teamId !== undefined) out.teamId = isValidId(body.teamId) ? body.teamId : null;
  if (body.hostCollegeId !== undefined) out.hostCollegeId = isValidId(body.hostCollegeId) ? body.hostCollegeId : null;

  if (Array.isArray(body.coOrganizers)) {
    out.coOrganizers = body.coOrganizers.filter((id) => isValidId(id)).slice(0, 10);
  }
  if (Array.isArray(body.moderators)) {
    out.moderators = body.moderators.filter((id) => isValidId(id)).slice(0, 10);
  }

  if (!existing && typeof body.draft === 'boolean') {
    out.draft = body.draft;
  }

  return out;
}

async function verifyParentEntityPrivilege(userId, isAdmin, { communityId, studyGroupId, teamId }) {
  if (isAdmin) return { authorized: true };
  if (communityId) {
    const comm = await Community.findById(communityId).select('owner').lean();
    if (!comm) return { authorized: false, status: 404, message: 'Community not found' };
    const mem = await CommunityMembership.findOne({ community: communityId, user: userId, status: 'active' }).lean();
    const isStaff = comm.owner?.toString() === userId || (mem && ['owner', 'admin', 'moderator'].includes(mem.role));
    if (!isStaff) {
      return { authorized: false, status: 403, message: 'Only community admins or moderators can create community events' };
    }
  }
  if (studyGroupId) {
    const grp = await StudyGroup.findById(studyGroupId).select('owner_id memberships').lean();
    if (!grp) return { authorized: false, status: 404, message: 'Study group not found' };
    const isGrpStaff =
      grp.owner_id?.toString() === userId ||
      (grp.memberships || []).some((m) => m.user?.toString() === userId && m.status === 'active');
    if (!isGrpStaff) {
      return { authorized: false, status: 403, message: 'Only study group members can create group sessions/events' };
    }
  }
  if (teamId) {
    const team = await Team.findById(teamId).select('creator_id').lean();
    if (!team) return { authorized: false, status: 404, message: 'Team not found' };
    const isTeamMember = team.creator_id?.toString() === userId || Boolean(await TeamMember.exists({ team_id: teamId, user_id: userId }));
    if (!isTeamMember) {
      return { authorized: false, status: 403, message: 'Only team members can create team events or meetings' };
    }
  }
  return { authorized: true };
}

// ============================================================
// STATIC ROUTES (must remain BEFORE /:id routes!)
// ============================================================

// POST /api/events/sync - Trigger external event ingestion (Admin only)
router.post('/sync', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const provider = req.body.provider || 'EXTERNAL_API';
    const log = await ingestEvents(provider);
    res.json({ message: 'Sync complete', log });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/events/categories - Manageable event categories catalog
router.get('/categories', (_req, res) => {
  res.json({ categories: EVENT_CATEGORIES });
});

// GET /api/events/mine - Personal events hub (created, registered, waitlisted, saved, past)
router.get('/mine', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const now = new Date();
    const [created, registrations, bookmarks] = await Promise.all([
      Event.find({
        $or: [{ hostedBy: userId }, { coOrganizers: userId }, { moderators: userId }],
      })
        .sort({ createdAt: -1 })
        .populate('communityId', 'name slug')
        .populate('studyGroupId', 'name')
        .lean(),
      EventRegistration.find({
        userId,
        status: { $ne: 'cancelled' },
      })
        .populate({
          path: 'eventId',
          populate: [
            { path: 'hostedBy', select: 'username full_name avatar_url' },
            { path: 'communityId', select: 'name slug' },
          ],
        })
        .lean(),
      EventBookmark.find({ userId })
        .populate({
          path: 'eventId',
          populate: [
            { path: 'hostedBy', select: 'username full_name avatar_url' },
            { path: 'communityId', select: 'name slug' },
          ],
        })
        .lean(),
    ]);

    const registered = [];
    const waitlisted = [];
    const past = [];
    for (const r of registrations) {
      if (!r.eventId) continue;
      const evtObj = {
        ...r.eventId,
        id: r.eventId._id,
        registrationStatus: r.status,
        registrationId: r._id,
        checkedIn: r.checkedIn,
      };
      const isPastEvt = r.eventId.lifecycleStatus === 'completed' || new Date(r.eventId.endDate) < now;
      if (isPastEvt) {
        past.push(evtObj);
      } else if (r.status === 'waitlisted') {
        waitlisted.push(evtObj);
      } else {
        registered.push(evtObj);
      }
    }

    const saved = bookmarks
      .filter((b) => b.eventId)
      .map((b) => ({ ...b.eventId, id: b.eventId._id }));

    res.json({
      created: created.map((e) => ({ ...e, id: e._id })),
      registered,
      waitlisted,
      saved,
      past,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load your events', error: err.message });
  }
});

// GET /api/events/bookmarks/me
router.get('/bookmarks/me', authMiddleware, async (req, res) => {
  try {
    const bookmarks = await EventBookmark.find({ userId: req.user.id })
      .populate({
        path: 'eventId',
        populate: [
          { path: 'hostedBy', select: 'username full_name avatar_url' },
          { path: 'hostCollegeId', select: 'name' },
          { path: 'communityId', select: 'name slug' },
        ],
      })
      .sort({ createdAt: -1 });

    const validBookmarks = bookmarks.filter((b) => b.eventId);
    res.json(validBookmarks.map((b) => b.eventId));
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/events - Permission-aware event discovery
router.get('/', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const {
      type,
      eventType,
      status,
      filter,
      timeFilter,
      search,
      sort,
      mode,
      eventMode,
      isVirtual,
      scope,
      communityId,
      studyGroupId,
      department,
      dateFrom,
      dateTo,
    } = req.query;
    const userId = req.user?.id || null;
    const activeType = eventType || type;
    const activeMode = eventMode || mode || (isVirtual === 'true' ? 'online' : isVirtual === 'false' ? 'in_person' : '');
    const activeFilter = timeFilter || filter;

    const query = {
      draft: { $ne: true },
    };

    if (hasPermission(req.user, 'manage_events')) {
      if (status && status !== 'all') query.status = status;
    } else {
      query.status = 'approved';
    }

    if (activeType && activeType !== 'all') {
      query.eventType = activeType;
    }

    if (activeMode === 'online') {
      query.$or = [{ eventMode: 'online' }, { isVirtual: true }];
    } else if (activeMode === 'in_person') {
      query.$or = [{ eventMode: 'in_person' }, { isVirtual: false, eventMode: { $ne: 'hybrid' } }];
    } else if (activeMode === 'hybrid') {
      query.eventMode = 'hybrid';
    }

    if (communityId && isValidId(communityId)) query.communityId = communityId;
    if (studyGroupId && isValidId(studyGroupId)) query.studyGroupId = studyGroupId;
    if (department && typeof department === 'string') {
      query.department = new RegExp(department.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }

    if (activeFilter === 'upcoming') {
      query.lifecycleStatus = { $in: ['upcoming', 'live', 'rescheduled', 'postponed'] };
    } else if (activeFilter === 'past') {
      query.lifecycleStatus = { $in: ['completed', 'archived'] };
    } else if (activeFilter === 'this_week') {
      const now = new Date();
      const in7Days = new Date();
      in7Days.setDate(in7Days.getDate() + 7);
      query.startDate = { $gte: now, $lte: in7Days };
    }

    if (req.query.month && /^\d{4}-\d{1,2}$/.test(req.query.month)) {
      const [year, month] = req.query.month.split('-');
      const startOfMonth = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
      const endOfMonth = new Date(parseInt(year, 10), parseInt(month, 10), 0, 23, 59, 59, 999);
      query.startDate = { $gte: startOfMonth, $lte: endOfMonth };
    } else if (dateFrom || dateTo) {
      query.startDate = {};
      if (dateFrom && !Number.isNaN(new Date(dateFrom).getTime())) query.startDate.$gte = new Date(dateFrom);
      if (dateTo && !Number.isNaN(new Date(dateTo).getTime())) query.startDate.$lte = new Date(dateTo);
      if (Object.keys(query.startDate).length === 0) delete query.startDate;
    }

    // Visibility gating: never leak private / invite-only / non-member community/group events
    let visibilityClause;
    if (req.user?.role === 'admin' && scope !== 'mine') {
      visibilityClause = null;
    } else if (userId) {
      const ctx = await getUserScopedContextIds(userId);
      visibilityClause = {
        $or: [
          ...(scope === 'mine' ? [] : [{ visibility: { $in: ['public', 'college', null] } }, { visibility: { $exists: false } }]),
          { hostedBy: userId },
          { coOrganizers: userId },
          ...(ctx.registeredEventIds.length ? [{ _id: { $in: ctx.registeredEventIds } }] : []),
          ...(ctx.communityIds.length ? [{ communityId: { $in: ctx.communityIds } }] : []),
          ...(ctx.groupIds.length ? [{ studyGroupId: { $in: ctx.groupIds } }] : []),
        ],
      };
    } else {
      visibilityClause = {
        $or: [
          { visibility: { $in: ['public', 'college', null] } },
          { visibility: { $exists: false } },
        ],
      };
    }

    if (search) {
      query.$text = { $search: String(search).slice(0, 120) };
    }

    const combinedQuery = visibilityClause ? { $and: [query, visibilityClause] } : query;

    let sortObj = { startDate: 1 };
    if (sort === 'newest') sortObj = { createdAt: -1 };
    if (sort === 'oldest') sortObj = { createdAt: 1 };
    if (sort === 'date_desc') sortObj = { startDate: -1 };
    if (sort === 'popular') sortObj = { registrationCount: -1, startDate: 1 };
    if (sort === 'deadline') sortObj = { registrationDeadline: 1 };
    if (search) sortObj = { score: { $meta: 'textScore' } };

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const queryOpts = search ? { score: { $meta: 'textScore' } } : {};
    const [events, total] = await Promise.all([
      Event.find(combinedQuery, queryOpts)
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .populate('hostedBy', 'username full_name avatar_url')
        .populate('hostCollegeId', 'name')
        .populate('communityId', 'name slug')
        .populate('studyGroupId', 'name')
        .lean(),
      Event.countDocuments(combinedQuery),
    ]);

    const eventsWithCount = events.map((e) => ({
      ...e,
      id: e._id,
      registrationCount: e.registrationCount || 0,
    }));

    res.json({
      events: eventsWithCount,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ============================================================
// EVENT DETAIL, CREATION & LIFECYCLE
// ============================================================

// GET /api/events/:id
router.get('/:id', authMiddleware.optionalAuth, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event ID' });
    }
    const event = await Event.findById(req.params.id)
      .populate('hostedBy', 'username full_name avatar_url')
      .populate('coOrganizers', 'username full_name avatar_url')
      .populate('hostCollegeId', 'name')
      .populate('communityId', 'name slug')
      .populate('studyGroupId', 'name')
      .populate('teamId', 'title');
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const allowed = await canUserViewEvent(event, req.user);
    if (!allowed) {
      return res.status(403).json({ message: 'You do not have permission to view this event' });
    }

    const [registrationCount, checkedInCount] = await Promise.all([
      EventRegistration.countDocuments({
        eventId: event._id,
        status: { $in: ['registered', 'approved', 'attended', 'waitlisted'] },
      }),
      EventRegistration.countDocuments({ eventId: event._id, checkedIn: true }),
    ]);

    const eventObj = event.toObject();
    eventObj.id = event._id;
    eventObj.registrationCount = registrationCount;
    eventObj.checkedInCount = checkedInCount;

    if (req.user) {
      eventObj.myRegistration = await EventRegistration.findOne({
        eventId: event._id,
        userId: req.user.id,
      }).lean();
    }

    res.json(eventObj);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/events
router.post('/', authMiddleware, async (req, res) => {
  try {
    const clean = sanitizeEventPayload(req.body);
    const hasVenueOrLink = clean.eventMode === 'online' || clean.isVirtual ? Boolean(clean.venue || clean.meetingUrl || clean.classroomId || true) : Boolean(clean.venue);

    if (!clean.title || !clean.description || !clean.eventType || !clean.startDate || !clean.endDate || !clean.startTime || !clean.endTime || !hasVenueOrLink || !clean.hostName) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (Number.isNaN(clean.startDate.getTime()) || Number.isNaN(clean.endDate.getTime())) {
      return res.status(400).json({ message: 'Invalid event dates' });
    }
    if (clean.startDate < new Date(new Date().setHours(0, 0, 0, 0))) {
      return res.status(400).json({ message: 'Start date cannot be in the past' });
    }
    if (clean.endDate < clean.startDate) {
      return res.status(400).json({ message: 'End date must be after or equal to start date' });
    }
    if (clean.capacity !== undefined && clean.capacity !== null && clean.capacity <= 0) {
      return res.status(400).json({ message: 'Capacity must be positive' });
    }

    const user = await User.findById(req.user.id);
    const isAdmin = Boolean(user && (user.role === 'admin' || hasPermission(user, 'manage_events')));
    const isVerified = Boolean(user && (user.is_verified_host || isAdmin));

    const privCheck = await verifyParentEntityPrivilege(req.user.id, isAdmin, {
      communityId: clean.communityId,
      studyGroupId: clean.studyGroupId,
      teamId: clean.teamId,
    });
    if (!privCheck.authorized) {
      return res.status(privCheck.status).json({ message: privCheck.message });
    }

    const hasScopedParent = Boolean(clean.communityId || clean.studyGroupId || clean.teamId);
    const isDirectPublish = !clean.draft && (isAdmin || isVerified || hasScopedParent || clean.visibility === 'invite_only');

    if (!isAdmin && !isDirectPublish) {
      const pendingCount = await Event.countDocuments({ hostedBy: req.user.id, status: 'pending_approval' });
      if (pendingCount >= 3) {
        return res.status(403).json({ message: 'You have reached the maximum limit of 3 pending events. Please wait for them to be reviewed.' });
      }
    }

    const checkInSecret = crypto.randomBytes(16).toString('hex');
    const event = new Event({
      ...clean,
      venue: clean.venue || (clean.isVirtual ? 'Online' : ''),
      hostedBy: req.user.id,
      draft: Boolean(clean.draft),
      status: isDirectPublish ? 'approved' : 'pending_approval',
      lifecycleStatus: clean.draft ? 'draft' : 'upcoming',
      checkInSecret,
      registrationCount: 0,
    });

    await event.save();

    if (req.io && event.status === 'approved' && !event.draft) {
      req.io.emit('event:published', { eventId: event._id.toString(), title: event.title });
      req.io.emit('event_created', { eventId: event._id.toString() });
    }

    res.status(201).json(event);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/events/:id
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    const isAdmin = Boolean(user && (user.role === 'admin' || hasPermission(user, 'manage_events')));
    if (!isOrganizerOrCoHost(event, { ...req.user, role: user?.role })) {
      return res.status(403).json({ message: 'Unauthorized to edit this event' });
    }

    const clean = sanitizeEventPayload(req.body, event);

    if (clean.startDate && clean.startDate < new Date(new Date().setHours(0, 0, 0, 0)) && clean.startDate.getTime() !== event.startDate.getTime()) {
      return res.status(400).json({ message: 'Start date cannot be in the past' });
    }
    const nextStart = clean.startDate || event.startDate;
    const nextEnd = clean.endDate || event.endDate;
    if (nextEnd < nextStart) {
      return res.status(400).json({ message: 'End date must be after or equal to start date' });
    }
    if (clean.capacity !== undefined && clean.capacity !== null && clean.capacity <= 0) {
      return res.status(400).json({ message: 'Capacity must be positive' });
    }

    const scheduleChanged =
      (clean.startDate && clean.startDate.getTime() !== new Date(event.startDate).getTime()) ||
      (clean.venue && clean.venue !== event.venue);
    const needsReapproval =
      (clean.title && clean.title !== event.title) || scheduleChanged;

    Object.assign(event, clean);
    if (needsReapproval && event.status === 'approved' && !isAdmin && !user?.is_verified_host && !event.communityId) {
      event.status = 'pending_approval';
    }

    await event.save();

    if (scheduleChanged || needsReapproval) {
      const attendees = await EventRegistration.find({
        eventId: event._id,
        status: { $in: ['registered', 'approved', 'waitlisted'] },
      });
      for (const attendee of attendees) {
        await notificationService.sendNotification({
          userId: attendee.userId,
          actorId: req.user.id,
          type: 'event_updated',
          relatedContentId: event._id,
          message: `The event "${event.title}" details (date, time, or venue) were updated.`,
          actionUrl: `/events/${event._id}`,
        });
      }
    }

    if (req.io) {
      req.io.emit('event:updated', { eventId: event._id.toString() });
      req.io.emit('event_updated', { eventId: event._id.toString() });
    }

    res.json(event);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/events/:id/publish - Publish a draft event
router.post('/:id/publish', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    if (!isOrganizerOrCoHost(event, { ...req.user, role: user?.role })) {
      return res.status(403).json({ message: 'Unauthorized to publish this event' });
    }

    const isPrivilegedPublisher = Boolean(
      user?.role === 'admin' || hasPermission(user, 'manage_events') || user?.is_verified_host || event.communityId || event.studyGroupId || event.teamId || event.visibility === 'invite_only'
    );

    event.draft = false;
    event.status = isPrivilegedPublisher ? 'approved' : 'pending_approval';
    event.lifecycleStatus = 'upcoming';
    await event.save();

    if (req.io && event.status === 'approved') {
      req.io.emit('event:published', { eventId: event._id.toString(), title: event.title });
    }

    res.json({ message: event.status === 'approved' ? 'Event published' : 'Event submitted for approval', event });
  } catch (err) {
    res.status(500).json({ message: 'Failed to publish event', error: err.message });
  }
});

// POST /api/events/:id/cancel - Cancel event gracefully preserving records & notifying attendees
router.post('/:id/cancel', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    if (!isOrganizerOrCoHost(event, { ...req.user, role: user?.role })) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    event.status = 'cancelled';
    event.lifecycleStatus = 'cancelled';
    event.cancelledReason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : 'Cancelled by organizer';
    await event.save();

    const attendees = await EventRegistration.find({
      eventId: event._id,
      status: { $in: ['registered', 'approved', 'pending', 'waitlisted'] },
    });
    for (const attendee of attendees) {
      await notificationService.sendNotification({
        userId: attendee.userId,
        actorId: req.user.id,
        type: 'event_cancelled',
        relatedContentId: event._id,
        message: `"${event.title}" has been cancelled.${event.cancelledReason ? ` Reason: ${event.cancelledReason}` : ''}`,
        actionUrl: `/events/${event._id}`,
      });
    }

    if (req.io) {
      req.io.emit('event:cancelled', { eventId: event._id.toString() });
      req.io.emit('event_updated', { eventId: event._id.toString() });
    }

    res.json({ message: 'Event cancelled', event });
  } catch (err) {
    res.status(500).json({ message: 'Failed to cancel event', error: err.message });
  }
});

// POST /api/events/:id/postpone - Postpone or reschedule event with new date/times & attendee alert
router.post('/:id/postpone', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    if (!isOrganizerOrCoHost(event, { ...req.user, role: user?.role })) {
      return res.status(403).json({ message: 'Unauthorized' });
    }
    if (event.lifecycleStatus === 'cancelled' || event.lifecycleStatus === 'completed') {
      return res.status(400).json({ message: `Cannot reschedule a ${event.lifecycleStatus} event` });
    }

    const { mode = 'rescheduled', startDate, endDate, startTime, endTime } = req.body;
    if (startDate) {
      const sd = new Date(startDate);
      if (Number.isNaN(sd.getTime())) return res.status(400).json({ message: 'Invalid startDate' });
      event.startDate = sd;
      event.postponedTo = sd;
    }
    if (endDate) {
      const ed = new Date(endDate);
      if (Number.isNaN(ed.getTime()) || ed < event.startDate) return res.status(400).json({ message: 'Invalid endDate' });
      event.endDate = ed;
    }
    if (startTime) event.startTime = String(startTime).trim().slice(0, 20);
    if (endTime) event.endTime = String(endTime).trim().slice(0, 20);

    event.lifecycleStatus = mode === 'postponed' ? 'postponed' : 'rescheduled';
    event.reminded24h = false;
    event.reminded1h = false;
    await event.save();

    const attendees = await EventRegistration.find({
      eventId: event._id,
      status: { $in: ['registered', 'approved', 'waitlisted'] },
    });
    for (const attendee of attendees) {
      await notificationService.sendNotification({
        userId: attendee.userId,
        actorId: req.user.id,
        type: mode === 'postponed' ? 'event_postponed' : 'event_rescheduled',
        relatedContentId: event._id,
        message: `"${event.title}" has been ${mode === 'postponed' ? 'postponed' : 'rescheduled'} to ${new Date(event.startDate).toLocaleDateString()}.`,
        actionUrl: `/events/${event._id}`,
      });
    }

    if (req.io) req.io.emit('event:updated', { eventId: event._id.toString() });
    res.json({ message: `Event marked ${event.lifecycleStatus}`, event });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update schedule', error: err.message });
  }
});

// DELETE /api/events/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    if (event.hostedBy.toString() !== req.user.id && (!user || (user.role !== 'admin' && !hasPermission(user, 'manage_events')))) {
      return res.status(403).json({ message: 'Unauthorized to delete this event' });
    }

    await Event.findByIdAndDelete(req.params.id);

    const attendees = await EventRegistration.find({ eventId: event._id, status: { $in: ['registered', 'approved', 'waitlisted'] } });
    for (const attendee of attendees) {
      await notificationService.sendNotification({
        userId: attendee.userId,
        type: 'event_cancelled',
        message: `The event "${event.title}" has been cancelled by the host.`,
      });
    }

    await Promise.all([
      EventRegistration.deleteMany({ eventId: req.params.id }),
      EventFeedback.deleteMany({ eventId: req.params.id }),
      EventAttendance.deleteMany({ event_id: req.params.id }),
    ]);

    res.json({ message: 'Event deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ============================================================
// BOOKMARKS & INVITATIONS
// ============================================================

router.get('/:id/bookmarks/me', authMiddleware, async (req, res) => {
  try {
    const bookmark = await EventBookmark.findOne({ eventId: req.params.id, userId: req.user.id });
    res.json({ bookmarked: !!bookmark });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/:id/bookmark', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    await EventBookmark.findOneAndUpdate(
      { eventId: req.params.id, userId: req.user.id },
      { eventId: req.params.id, userId: req.user.id },
      { upsert: true, returnDocument: 'after' }
    );
    res.json({ message: 'Event bookmarked' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.delete('/:id/bookmark', authMiddleware, async (req, res) => {
  try {
    await EventBookmark.findOneAndDelete({ eventId: req.params.id, userId: req.user.id });
    res.json({ message: 'Bookmark removed' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/:id/invites', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const invite = await inviteService.createInvite({
      inviterId: req.user.id,
      type: 'event',
      eventId: req.params.id,
      targetUserId: req.body?.targetUserId || null,
      inviteeEmail: req.body?.inviteeEmail || null,
      note: req.body?.note || '',
      maxUses: req.body?.maxUses || 10,
      io: req.io,
    });
    res.status(201).json({ invite, inviteUrl: `/invite/${invite.token}` });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message || 'Failed to create event invite' });
  }
});

// ============================================================
// REGISTRATION, APPROVAL, WAITLIST & CAPACITY
// ============================================================

router.get('/:id/registrations/me', authMiddleware, async (req, res) => {
  try {
    const reg = await EventRegistration.findOne({ eventId: req.params.id, userId: req.user.id });
    if (!reg) return res.status(404).json({ message: 'Not registered' });
    res.json(reg);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/events/:id/register
router.post('/:id/register', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const allowed = await canUserViewEvent(event, req.user);
    if (!allowed) return res.status(403).json({ message: 'You do not have permission to register for this event' });

    if (event.status !== 'approved' || event.draft) {
      return res.status(400).json({ message: 'Event is not open for registration' });
    }
    if (['cancelled', 'completed', 'archived'].includes(event.lifecycleStatus)) {
      return res.status(400).json({ message: 'Registration is closed for this event' });
    }
    if (event.registrationOpenAt && new Date() < new Date(event.registrationOpenAt)) {
      return res.status(400).json({ message: 'Registration has not opened yet' });
    }
    if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
      return res.status(400).json({ message: 'Registration deadline has passed' });
    }

    const existingReg = await EventRegistration.findOne({ eventId: event._id, userId: req.user.id });
    if (existingReg && existingReg.status !== 'cancelled') {
      return res.status(400).json({ message: 'Already registered' });
    }

    const questions = Array.isArray(event.registrationQuestions) ? event.registrationQuestions : [];
    const submittedAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    for (const q of questions) {
      if (q.required) {
        const match = submittedAnswers.find((a) => a.questionId === q.id && String(a.answer || '').trim());
        if (!match) {
          return res.status(400).json({ message: `Required question "${q.label}" must be answered` });
        }
      }
    }

    const cleanAnswers = submittedAnswers.slice(0, 15).map((a) => ({
      questionId: String(a.questionId || ''),
      label: String(a.label || '').slice(0, 200),
      answer: String(a.answer || '').trim().slice(0, 1000),
    }));
    const skills = (req.body && typeof req.body.skills === 'string' ? req.body.skills : '').trim().slice(0, 300);

    let regStatus = 'registered';
    if (event.approvalRequired) {
      regStatus = 'pending';
    } else if (event.capacity) {
      const updatedEvent = await Event.findOneAndUpdate(
        { _id: event._id, registrationCount: { $lt: event.capacity } },
        { $inc: { registrationCount: 1 } },
        { returnDocument: 'after' }
      );
      if (!updatedEvent) {
        if (event.waitlistEnabled === false) {
          return res.status(400).json({ message: 'Event has reached maximum capacity' });
        }
        regStatus = 'waitlisted';
      }
    } else {
      await Event.findByIdAndUpdate(event._id, { $inc: { registrationCount: 1 } });
    }

    let reg;
    try {
      if (existingReg && existingReg.status === 'cancelled') {
        existingReg.status = regStatus;
        existingReg.skills = skills;
        existingReg.answers = cleanAnswers;
        existingReg.registeredAt = new Date();
        reg = await existingReg.save();
      } else {
        reg = await EventRegistration.create({
          eventId: event._id,
          userId: req.user.id,
          status: regStatus,
          skills,
          answers: cleanAnswers,
        });
      }
    } catch (saveErr) {
      if (regStatus === 'registered') {
        await Event.findByIdAndUpdate(event._id, { $inc: { registrationCount: -1 } });
      }
      throw saveErr;
    }

    await notificationService.sendNotification({
      userId: req.user.id,
      type: 'event_registration_confirmed',
      relatedContentId: event._id,
      message:
        regStatus === 'pending'
          ? `Your registration request for "${event.title}" is pending organizer approval.`
          : regStatus === 'waitlisted'
          ? `"${event.title}" is full — you have been added to the waitlist.`
          : `Registration confirmed for "${event.title}".`,
      actionUrl: `/events/${event._id}`,
    });

    if (req.io) {
      req.io.emit('event:registration-created', { eventId: event._id.toString(), status: regStatus });
      req.io.emit('event_updated', { eventId: event._id.toString() });
    }

    notifyDashboardUpdate(req, req.user.id);
    res.json({ message: 'Registration successful', status: regStatus, registration: reg });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// DELETE /api/events/:id/register
router.delete('/:id/register', authMiddleware, async (req, res) => {
  try {
    const reg = await EventRegistration.findOneAndDelete({ eventId: req.params.id, userId: req.user.id });
    if (!reg) return res.status(404).json({ message: 'Registration not found' });

    if (reg.status === 'registered' || reg.status === 'approved') {
      const nextWaitlisted = await EventRegistration.findOneAndUpdate(
        { eventId: req.params.id, status: 'waitlisted' },
        { status: 'registered' },
        { sort: { registeredAt: 1 }, returnDocument: 'after' }
      );

      if (nextWaitlisted) {
        const event = await Event.findById(req.params.id);
        await notificationService.sendNotification({
          userId: nextWaitlisted.userId,
          type: 'waitlist_confirmed',
          relatedContentId: event._id,
          message: `Good news! A spot opened up for "${event.title}" and you are now officially registered.`,
          actionUrl: `/events/${event._id}`,
        });
        if (req.io) {
          req.io.emit('event:waitlist-promoted', { eventId: req.params.id, userId: nextWaitlisted.userId.toString() });
        }
      } else {
        await Event.findOneAndUpdate(
          { _id: req.params.id, registrationCount: { $gt: 0 } },
          { $inc: { registrationCount: -1 } }
        );
      }
    }

    if (req.io) {
      req.io.emit('event:registration-cancelled', { eventId: req.params.id });
      req.io.emit('event_updated', { eventId: req.params.id });
    }

    notifyDashboardUpdate(req, req.user.id);
    res.json({ message: 'Registration cancelled' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/events/:id/registrations/:regId/review - Organizer approves, rejects, promotes waitlist, or marks no-show
router.post('/:id/registrations/:regId/review', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.regId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    if (!isEventStaff(event, { ...req.user, role: user?.role })) {
      return res.status(403).json({ message: 'Organizer permission required' });
    }

    const { decision, reason = '' } = req.body;
    if (!['approve', 'reject', 'promote', 'mark_no_show'].includes(decision)) {
      return res.status(400).json({ message: 'Invalid decision' });
    }

    const reg = await EventRegistration.findOne({ _id: req.params.regId, eventId: event._id });
    if (!reg) return res.status(404).json({ message: 'Registration not found' });

    const wasConfirmed = ['registered', 'approved', 'attended'].includes(reg.status);

    if (decision === 'approve' || decision === 'promote') {
      if (!wasConfirmed && event.capacity) {
        const reserved = await Event.findOneAndUpdate(
          { _id: event._id, registrationCount: { $lt: event.capacity } },
          { $inc: { registrationCount: 1 } },
          { returnDocument: 'after' }
        );
        if (!reserved) {
          return res.status(409).json({ message: 'Capacity is already full' });
        }
      } else if (!wasConfirmed) {
        await Event.findByIdAndUpdate(event._id, { $inc: { registrationCount: 1 } });
      }
      reg.status = decision === 'approve' ? 'approved' : 'registered';
      reg.reviewedBy = req.user.id;
      reg.reviewedAt = new Date();
      await reg.save();

      await notificationService.sendNotification({
        userId: reg.userId,
        actorId: req.user.id,
        type: decision === 'approve' ? 'event_registration_approved' : 'event_waitlist_promoted',
        relatedContentId: event._id,
        message: decision === 'approve'
          ? `Your registration for "${event.title}" was approved!`
          : `You were promoted from the waitlist into "${event.title}"!`,
        actionUrl: `/events/${event._id}`,
      });
      if (req.io) {
        req.io.emit('event:registration-approved', { eventId: event._id.toString(), userId: reg.userId.toString() });
      }
    } else if (decision === 'reject') {
      reg.status = 'rejected';
      reg.reviewedBy = req.user.id;
      reg.reviewedAt = new Date();
      reg.rejectionReason = String(reason || '').slice(0, 300);
      await reg.save();
      if (wasConfirmed) {
        await Event.findOneAndUpdate(
          { _id: event._id, registrationCount: { $gt: 0 } },
          { $inc: { registrationCount: -1 } }
        );
      }
      await notificationService.sendNotification({
        userId: reg.userId,
        actorId: req.user.id,
        type: 'event_registration_rejected',
        relatedContentId: event._id,
        message: `Your registration for "${event.title}" was not approved.`,
        actionUrl: `/events/${event._id}`,
      });
    } else if (decision === 'mark_no_show') {
      reg.status = 'no_show';
      await reg.save();
    }

    res.json({ message: 'Registration updated', registration: reg });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update registration', error: err.message });
  }
});

// GET /api/events/:id/attendees - Organizer-only roster with filtering + CSV export
router.get('/:id/attendees', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    if (!isEventStaff(event, { ...req.user, role: user?.role })) {
      return res.status(403).json({ message: 'Unauthorized to view attendees' });
    }

    const query = { eventId: event._id };
    if (req.query.status && req.query.status !== 'all') {
      query.status = req.query.status;
    }

    let attendees = await EventRegistration.find(query)
      .populate('userId', 'username full_name email avatar_url university department')
      .sort({ registeredAt: 1 })
      .lean();

    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const needle = req.query.q.trim().toLowerCase();
      attendees = attendees.filter((a) => {
        const hay = `${a.userId?.full_name || ''} ${a.userId?.username || ''} ${a.userId?.email || ''}`.toLowerCase();
        return hay.includes(needle);
      });
    }

    if (req.query.format === 'csv') {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['Name', 'Email', 'Status', 'CheckedIn', 'CheckedInAt', 'RegisteredAt'].join(',');
      const lines = attendees.map((a) =>
        [
          esc(a.userId?.full_name || a.userId?.username || 'Student'),
          esc(a.userId?.email || ''),
          esc(a.status),
          esc(a.checkedIn ? 'Yes' : 'No'),
          esc(a.checkedInAt ? new Date(a.checkedInAt).toISOString() : ''),
          esc(a.registeredAt ? new Date(a.registeredAt).toISOString() : ''),
        ].join(',')
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="event-${event._id}-attendees.csv"`);
      return res.send([header, ...lines].join('\n'));
    }

    res.json(attendees);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ============================================================
// ATTENDANCE & CRYPTOGRAPHIC QR CHECK-IN
// ============================================================

// GET /api/events/:id/ticket-qr - Signed check-in token for authenticated registered attendee
router.get('/:id/ticket-qr', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id).select('+checkInSecret');
    if (!event) return res.status(404).json({ message: 'Event not found' });

    if (!event.checkInSecret) {
      event.checkInSecret = crypto.randomBytes(16).toString('hex');
      await event.save();
    }

    const reg = await EventRegistration.findOne({ eventId: event._id, userId: req.user.id });
    if (!reg || !['registered', 'approved', 'attended'].includes(reg.status)) {
      return res.status(403).json({ message: 'Confirmed registration required to generate check-in ticket' });
    }

    const qrToken = issueEventTicketToken(event, reg);
    res.json({
      qrToken,
      checkedIn: reg.checkedIn,
      checkedInAt: reg.checkedInAt,
      eventTitle: event.title,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to generate ticket', error: err.message });
  }
});

// POST /api/events/:id/checkin - Organizer check-in via signed QR token OR manual registrationId
router.post('/:id/checkin', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id).select('+checkInSecret');
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const staffUser = await User.findById(req.user.id);
    if (!isEventStaff(event, { ...req.user, role: staffUser?.role })) {
      return res.status(403).json({ message: 'Only authorized organizers can check in attendees' });
    }
    if (event.lifecycleStatus === 'cancelled' || event.attendanceEnabled === false) {
      return res.status(400).json({ message: 'Check-in is not enabled for this event' });
    }

    let regId = req.body?.registrationId;
    let method = 'manual';
    if (req.body?.token) {
      const verified = verifyEventTicketToken(event, req.body.token);
      if (!verified.valid) {
        return res.status(400).json({ message: verified.reason });
      }
      regId = verified.registrationId;
      method = 'qr';
    }

    if (!regId || !isValidId(regId)) {
      return res.status(400).json({ message: 'Valid registrationId or signed QR token is required' });
    }

    const reg = await EventRegistration.findById(regId).populate('userId', 'full_name username email');
    if (!reg) return res.status(404).json({ message: 'Registration not found' });
    if (reg.eventId.toString() !== req.params.id) {
      return res.status(400).json({ message: 'Registration does not belong to this event' });
    }
    if (!['registered', 'approved', 'attended'].includes(reg.status)) {
      return res.status(400).json({ message: `Cannot check in a ${reg.status} registration` });
    }
    if (reg.checkedIn) {
      return res.status(409).json({ message: 'Attendee is already checked in', registration: reg });
    }

    const now = new Date();
    reg.checkedIn = true;
    reg.checkedInAt = now;
    reg.status = 'attended';
    await reg.save();

    await EventAttendance.findOneAndUpdate(
      { event_id: event._id, user_id: reg.userId._id || reg.userId },
      { event_id: event._id, user_id: reg.userId._id || reg.userId, checked_in_at: now, method },
      { upsert: true, returnDocument: 'after' }
    );

    await notificationService.sendNotification({
      userId: reg.userId._id || reg.userId,
      actorId: req.user.id,
      type: 'event_attendance_confirmed',
      relatedContentId: event._id,
      message: `Check-in confirmed for "${event.title}".`,
      actionUrl: `/events/${event._id}`,
    });

    if (req.io) {
      req.io.emit('event:attendance-recorded', {
        eventId: event._id.toString(),
        userId: (reg.userId._id || reg.userId).toString(),
      });
    }

    res.json({ message: 'Attendee checked in', registration: reg });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ============================================================
// ANNOUNCEMENTS, FEEDBACK & DISCUSSIONS
// ============================================================

router.post('/:id/announcements', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const user = await User.findById(req.user.id);
    if (!isEventStaff(event, { ...req.user, role: user?.role })) {
      return res.status(403).json({ message: 'Organizer permission required' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
    if (!title || !message) {
      return res.status(400).json({ message: 'Announcement title and message are required' });
    }

    event.announcements = event.announcements || [];
    event.announcements.unshift({ title, message, authorId: req.user.id, createdAt: new Date() });
    await event.save();

    const regs = await EventRegistration.find({
      eventId: event._id,
      status: { $in: ['registered', 'approved', 'waitlisted'] },
    }).lean();
    for (const r of regs) {
      await notificationService.sendNotification({
        userId: r.userId,
        actorId: req.user.id,
        type: 'event_announcement',
        relatedContentId: event._id,
        title: `${event.title}: ${title}`,
        message,
        actionUrl: `/events/${event._id}`,
      });
    }

    if (req.io) {
      req.io.emit('event:announcement-created', { eventId: event._id.toString(), title, message });
    }

    res.status(201).json({ message: 'Announcement published', announcements: event.announcements });
  } catch (err) {
    res.status(500).json({ message: 'Failed to publish announcement', error: err.message });
  }
});

router.get('/:id/feedback', async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const feedback = await EventFeedback.find({ eventId: req.params.id })
      .populate('userId', 'username full_name avatar_url')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const count = await EventFeedback.countDocuments({ eventId: req.params.id });
    res.json({
      feedback,
      feedbacks: feedback,
      totalPages: Math.ceil(count / limit),
      currentPage: Number(page),
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/:id/feedback', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    if (event.lifecycleStatus !== 'completed' && event.status !== 'completed') {
      return res.status(400).json({ message: 'Can only review completed events' });
    }

    const reg = await EventRegistration.findOne({ eventId: event._id, userId: req.user.id });
    if (!reg || !['registered', 'approved', 'attended'].includes(reg.status)) {
      return res.status(403).json({ message: 'Only registered attendees can leave feedback' });
    }

    const existing = await EventFeedback.findOne({ eventId: event._id, userId: req.user.id });
    if (existing) {
      return res.status(400).json({ message: 'You have already submitted feedback for this event' });
    }

    const { rating, reviewText, wouldRecommend } = req.body;
    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Valid rating (1-5) is required' });
    }

    const feedback = new EventFeedback({
      eventId: event._id,
      userId: req.user.id,
      rating,
      reviewText,
      wouldRecommend: wouldRecommend !== undefined ? wouldRecommend : true,
    });
    await feedback.save();

    const allFeedback = await EventFeedback.find({ eventId: event._id });
    event.avgRating = allFeedback.reduce((acc, curr) => acc + curr.rating, 0) / allFeedback.length;
    event.totalFeedbackCount = allFeedback.length;
    await event.save();

    res.status(201).json(feedback);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.put('/:id/feedback/:feedbackId', authMiddleware, async (req, res) => {
  try {
    const feedback = await EventFeedback.findById(req.params.feedbackId);
    if (!feedback) return res.status(404).json({ message: 'Feedback not found' });
    if (feedback.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { rating, reviewText, wouldRecommend } = req.body;
    if (rating) feedback.rating = rating;
    if (reviewText !== undefined) feedback.reviewText = reviewText;
    if (wouldRecommend !== undefined) feedback.wouldRecommend = wouldRecommend;
    await feedback.save();

    const allFeedback = await EventFeedback.find({ eventId: req.params.id });
    const event = await Event.findById(req.params.id);
    if (event) {
      event.avgRating = allFeedback.reduce((acc, curr) => acc + curr.rating, 0) / (allFeedback.length || 1);
      await event.save();
    }

    res.json(feedback);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.delete('/:id/feedback/:feedbackId', authMiddleware, async (req, res) => {
  try {
    const feedback = await EventFeedback.findById(req.params.feedbackId);
    if (!feedback) return res.status(404).json({ message: 'Feedback not found' });

    const user = await User.findById(req.user.id);
    if (feedback.userId.toString() !== req.user.id && (!user || user.role !== 'admin')) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    await EventFeedback.findByIdAndDelete(req.params.feedbackId);
    const allFeedback = await EventFeedback.find({ eventId: req.params.id });
    const event = await Event.findById(req.params.id);
    if (event) {
      event.avgRating = allFeedback.length > 0 ? allFeedback.reduce((acc, curr) => acc + curr.rating, 0) / allFeedback.length : 0;
      event.totalFeedbackCount = allFeedback.length;
      await event.save();
    }

    res.json({ message: 'Feedback deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.get('/:id/discussions', authMiddleware.optionalAuth, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    const allowed = await canUserViewEvent(event, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const discussions = await EventDiscussion.find({ eventId: req.params.id })
      .populate('userId', 'username full_name avatar_url')
      .sort({ createdAt: -1 });
    res.json(discussions);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.post('/:id/discussions', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid event ID' });
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    const allowed = await canUserViewEvent(event, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content) return res.status(400).json({ message: 'Content is required' });

    const newDiscussion = new EventDiscussion({
      eventId: req.params.id,
      userId: req.user.id,
      content,
    });
    await newDiscussion.save();

    const populated = await EventDiscussion.findById(newDiscussion._id)
      .populate('userId', 'username full_name avatar_url');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.delete('/:id/discussions/:discussionId', authMiddleware, async (req, res) => {
  try {
    const discussion = await EventDiscussion.findById(req.params.discussionId);
    if (!discussion) return res.status(404).json({ message: 'Discussion not found' });

    if (discussion.userId.toString() !== req.user.id) {
      const event = await Event.findById(req.params.id);
      const user = await User.findById(req.user.id);
      if (!isEventStaff(event, { ...req.user, role: user?.role })) {
        return res.status(403).json({ message: 'Unauthorized' });
      }
    }

    await EventDiscussion.findByIdAndDelete(req.params.discussionId);
    res.json({ message: 'Discussion deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
