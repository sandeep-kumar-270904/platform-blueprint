const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const calendarService = require('../services/calendarService');
const CalendarConnection = require('../models/CalendarConnection');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const GroupSession = require('../models/GroupSession');
const PersonalReminder = require('../models/PersonalReminder');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/secrets');
const { getUserScopedContextIds, combineDateAndTime } = require('../services/eventAccessService');

// GET /api/calendar/entries - Unified calendar aggregator across Events, Classrooms, Study Rooms, Study Groups, Team Meetings & Personal Reminders
router.get('/entries', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const defaultEnd = new Date(now.getFullYear(), now.getMonth() + 3, 0, 23, 59, 59);

    const startRange = req.query.start && !Number.isNaN(new Date(req.query.start).getTime())
      ? new Date(req.query.start)
      : defaultStart;
    const endRange = req.query.end && !Number.isNaN(new Date(req.query.end).getTime())
      ? new Date(req.query.end)
      : defaultEnd;

    const sourceFilter = typeof req.query.sources === 'string' && req.query.sources.trim()
      ? new Set(req.query.sources.split(',').map((s) => s.trim()))
      : null;
    const categoryFilter = typeof req.query.category === 'string' && req.query.category !== 'all'
      ? req.query.category.trim().toLowerCase()
      : null;
    const scopeFilter = typeof req.query.scope === 'string' ? req.query.scope : 'all'; // all | mine | group
    const searchQ = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const ctx = await getUserScopedContextIds(userId);
    const regMap = new Map();
    const myRegs = await EventRegistration.find({
      userId,
      status: { $nin: ['cancelled', 'rejected'] },
    }).select('eventId status checkedIn').lean();
    for (const r of myRegs) regMap.set(r.eventId.toString(), r);

    const [classParticipations] = await Promise.all([
      ClassroomParticipant.find({
        user_id: userId,
        status: { $in: ['registered', 'attending', 'waitlisted', 'waiting_admission'] },
      }).select('classroom_id status').lean(),
    ]);
    const myClassIds = classParticipations.map((c) => c.classroom_id);
    const classPartMap = new Map(classParticipations.map((c) => [c.classroom_id.toString(), c.status]));

    const eventVisibilityOr = [
      { hostedBy: userId },
      { coOrganizers: userId },
      ...(ctx.registeredEventIds.length ? [{ _id: { $in: ctx.registeredEventIds } }] : []),
      ...(scopeFilter !== 'mine' ? [{ visibility: 'public', status: 'approved', draft: { $ne: true } }] : []),
      ...(ctx.communityIds.length ? [{ communityId: { $in: ctx.communityIds }, status: 'approved', draft: { $ne: true } }] : []),
      ...(ctx.groupIds.length ? [{ studyGroupId: { $in: ctx.groupIds }, status: 'approved', draft: { $ne: true } }] : []),
      ...(ctx.teamIds.length ? [{ teamId: { $in: ctx.teamIds }, status: 'approved', draft: { $ne: true } }] : []),
    ];

    const classroomOr = [
      { host_id: userId },
      { co_hosts: userId },
      ...(myClassIds.length ? [{ _id: { $in: myClassIds } }] : []),
      ...(ctx.communityIds.length ? [{ communityId: { $in: ctx.communityIds } }] : []),
      ...(ctx.groupIds.length ? [{ studyGroupId: { $in: ctx.groupIds } }] : []),
      ...(ctx.teamIds.length ? [{ teamId: { $in: ctx.teamIds } }] : []),
    ];

    const [events, classrooms, groupSessions, reminders] = await Promise.all([
      Event.find({
        lifecycleStatus: { $nin: ['archived'] },
        status: { $ne: 'rejected' },
        startDate: { $lte: endRange },
        endDate: { $gte: startRange },
        $or: eventVisibilityOr,
      })
        .populate('communityId', 'name slug')
        .populate('studyGroupId', 'name')
        .populate('teamId', 'title')
        .lean(),
      VirtualClassroom.find({
        status: { $nin: ['cancelled', 'draft'] },
        scheduled_at: { $gte: startRange, $lte: endRange },
        $or: classroomOr,
      })
        .populate('communityId', 'name slug')
        .populate('studyGroupId', 'name')
        .populate('teamId', 'title')
        .lean(),
      ctx.groupIds.length
        ? GroupSession.find({
            group_id: { $in: ctx.groupIds },
            status: 'active',
            scheduled_at: { $gte: startRange, $lte: endRange },
          })
            .populate('group_id', 'name')
            .lean()
        : Promise.resolve([]),
      scopeFilter === 'group'
        ? Promise.resolve([])
        : PersonalReminder.find({
            userId,
            dueAt: { $gte: startRange, $lte: endRange },
          }).lean(),
    ]);

    const entries = [];

    for (const evt of events) {
      const reg = regMap.get(evt._id.toString());
      const isCreator = String(evt.hostedBy) === userId || (evt.coOrganizers || []).some((id) => String(id) === userId);
      const isTeam = Boolean(evt.teamId || evt.eventType === 'team_meeting');
      const isCommunity = Boolean(evt.communityId);
      const sourceType = isTeam ? 'team' : isCommunity ? 'community' : 'event';
      const startAt = combineDateAndTime(evt.startDate, evt.startTime) || evt.startDate;
      const endAt = combineDateAndTime(evt.endDate, evt.endTime) || evt.endDate;

      entries.push({
        id: `event_${evt._id}`,
        sourceId: evt._id.toString(),
        sourceType,
        title: evt.title,
        description: evt.description?.slice(0, 180) || '',
        category: evt.eventType || 'event',
        startAt,
        endAt,
        timezone: evt.timezone || 'UTC',
        location: evt.eventMode === 'online' || evt.isVirtual ? 'Online' : evt.venue || 'Campus',
        eventMode: evt.eventMode || (evt.isVirtual ? 'online' : 'in_person'),
        status: evt.lifecycleStatus === 'cancelled' ? 'cancelled' : evt.lifecycleStatus || evt.status,
        href: `/events/${evt._id}`,
        parentLabel: evt.communityId?.name || evt.studyGroupId?.name || evt.teamId?.title || evt.hostName || null,
        isPersonalParticipation: Boolean(reg || isCreator),
        registrationStatus: reg?.status || (isCreator ? 'organizer' : null),
      });
    }

    for (const cls of classrooms) {
      const isHost = String(cls.host_id) === userId || (cls.co_hosts || []).some((id) => String(id) === userId);
      const pStatus = classPartMap.get(cls._id.toString());
      const sourceType =
        cls.teamId || cls.sessionCategory === 'team_meeting'
          ? 'team'
          : cls.sessionCategory === 'study_room'
          ? 'study_room'
          : cls.sessionCategory === 'group_session'
          ? 'study_group'
          : 'classroom';
      const startAt = new Date(cls.scheduled_at);
      const endAt = new Date(startAt.getTime() + (Number(cls.duration_minutes) || 60) * 60000);

      entries.push({
        id: `classroom_${cls._id}`,
        sourceId: cls._id.toString(),
        sourceType,
        title: cls.title,
        description: cls.description?.slice(0, 180) || '',
        category: cls.studyRoomType || cls.subject || sourceType,
        startAt,
        endAt,
        timezone: cls.timezone || 'UTC',
        location: 'Live Session Room',
        eventMode: 'online',
        status: cls.status,
        href: cls.status === 'live' ? `/classroom/${cls._id}` : `/class-preview/${cls._id}`,
        parentLabel: cls.communityId?.name || cls.studyGroupId?.name || cls.teamId?.title || cls.subject || null,
        isPersonalParticipation: Boolean(isHost || pStatus),
        registrationStatus: pStatus || (isHost ? 'host' : null),
      });
    }

    for (const gs of groupSessions) {
      const startAt = new Date(gs.scheduled_at);
      const endAt = new Date(startAt.getTime() + (Number(gs.duration_minutes) || 60) * 60000);
      entries.push({
        id: `groupsession_${gs._id}`,
        sourceId: gs._id.toString(),
        sourceType: 'study_group',
        title: gs.title,
        description: gs.description || '',
        category: gs.format || 'study_session',
        startAt,
        endAt,
        timezone: 'UTC',
        location: 'Study Group Session',
        eventMode: 'online',
        status: gs.status,
        href: `/study-groups/${gs.group_id?._id || gs.group_id}`,
        parentLabel: gs.group_id?.name || 'Study Group',
        isPersonalParticipation: true,
        registrationStatus: 'member',
      });
    }

    for (const rem of reminders) {
      entries.push({
        id: `reminder_${rem._id}`,
        sourceId: rem._id.toString(),
        sourceType: 'reminder',
        title: rem.title,
        description: rem.description || '',
        category: rem.category || 'personal',
        startAt: rem.dueAt,
        endAt: rem.dueAt,
        timezone: 'UTC',
        location: 'Personal Reminder',
        eventMode: 'personal',
        status: rem.isCompleted ? 'completed' : 'pending',
        isCompleted: Boolean(rem.isCompleted),
        href: rem.linkedEntity?.kind === 'event' && rem.linkedEntity?.entityId
          ? `/events/${rem.linkedEntity.entityId}`
          : `/calendar`,
        parentLabel: 'Private Reminder',
        isPersonalParticipation: true,
        registrationStatus: rem.isCompleted ? 'completed' : 'pending',
      });
    }

    const filtered = entries.filter((entry) => {
      if (sourceFilter && !sourceFilter.has(entry.sourceType)) return false;
      if (categoryFilter && String(entry.category || '').toLowerCase() !== categoryFilter) return false;
      if (scopeFilter === 'mine' && !entry.isPersonalParticipation) return false;
      if (scopeFilter === 'group' && !['community', 'study_group', 'team'].includes(entry.sourceType)) return false;
      if (searchQ) {
        const hay = `${entry.title} ${entry.description} ${entry.parentLabel || ''} ${entry.category}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

    res.json({
      entries: filtered,
      counts: {
        total: filtered.length,
        event: filtered.filter((e) => e.sourceType === 'event' || e.sourceType === 'community').length,
        classroom: filtered.filter((e) => e.sourceType === 'classroom' || e.sourceType === 'study_room').length,
        study_group: filtered.filter((e) => e.sourceType === 'study_group').length,
        team: filtered.filter((e) => e.sourceType === 'team').length,
        reminder: filtered.filter((e) => e.sourceType === 'reminder').length,
      },
    });
  } catch (err) {
    console.error('Unified calendar entries error:', err);
    res.status(500).json({ message: 'Failed to load calendar entries', error: err.message });
  }
});

// GET /api/calendar/export.ics - Export user's personal calendar entries as ICS
router.get('/export.ics', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const myRegs = await EventRegistration.find({
      userId,
      status: { $in: ['registered', 'approved', 'attended'] },
    }).select('eventId').lean();
    const evtIds = myRegs.map((r) => r.eventId);
    const [events, reminders] = await Promise.all([
      Event.find({
        status: 'approved',
        lifecycleStatus: { $ne: 'cancelled' },
        $or: [{ hostedBy: userId }, { _id: { $in: evtIds } }],
      }).limit(100).lean(),
      PersonalReminder.find({ userId, isCompleted: false }).limit(100).lean(),
    ]);

    const fmtIcsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const escIcs = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//StudentHub//Campus Calendar//EN',
      'CALSCALE:GREGORIAN',
    ];

    for (const evt of events) {
      const start = combineDateAndTime(evt.startDate, evt.startTime) || evt.startDate;
      const end = combineDateAndTime(evt.endDate, evt.endTime) || evt.endDate;
      lines.push(
        'BEGIN:VEVENT',
        `UID:event-${evt._id}@studenthub`,
        `DTSTAMP:${fmtIcsDate(new Date())}`,
        `DTSTART:${fmtIcsDate(start)}`,
        `DTEND:${fmtIcsDate(end)}`,
        `SUMMARY:${escIcs(evt.title)}`,
        `DESCRIPTION:${escIcs(evt.description?.slice(0, 300) || '')}`,
        `LOCATION:${escIcs(evt.isVirtual ? 'Online' : evt.venue || 'Campus')}`,
        'END:VEVENT'
      );
    }

    for (const rem of reminders) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:reminder-${rem._id}@studenthub`,
        `DTSTAMP:${fmtIcsDate(new Date())}`,
        `DTSTART:${fmtIcsDate(rem.dueAt)}`,
        `DTEND:${fmtIcsDate(new Date(new Date(rem.dueAt).getTime() + 1800000))}`,
        `SUMMARY:${escIcs(`[Reminder] ${rem.title}`)}`,
        `DESCRIPTION:${escIcs(rem.description || '')}`,
        'END:VEVENT'
      );
    }

    lines.push('END:VCALENDAR');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="studenthub-calendar.ics"');
    res.send(lines.join('\r\n'));
  } catch (err) {
    res.status(500).json({ message: 'Failed to export calendar', error: err.message });
  }
});

// Initiates OAuth Flow
router.get('/auth/google', authMiddleware, (req, res) => {
  try {
    const state = jwt.sign({ id: req.user.id, purpose: 'google_calendar_oauth' }, getJwtSecret(), { expiresIn: '10m' });
    const url = calendarService.getAuthUrl();
    return res.redirect(`${url}&state=${state}`);
  } catch (err) {
    return res.status(err.statusCode || 503).json({
      message: err.message || 'Google Calendar integration is unavailable.',
      unavailable: true
    });
  }
});

// OAuth Callback
router.get('/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');

  if (error || !state || !code) {
    return res.redirect(`${frontendUrl}/dashboard?calendar=error`);
  }

  try {
    const decoded = jwt.verify(state, getJwtSecret());
    if (!decoded || decoded.purpose !== 'google_calendar_oauth' || !decoded.id) {
      return res.redirect(`${frontendUrl}/dashboard?calendar=error`);
    }
    await calendarService.handleCallback(code, decoded.id);
    return res.redirect(`${frontendUrl}/dashboard?calendar=success`);
  } catch (err) {
    console.error('Calendar auth error:', err.message);
    return res.redirect(`${frontendUrl}/dashboard?calendar=error`);
  }
});

// Get connection status
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const conn = await CalendarConnection.findOne({ user_id: req.user.id });
    if (!conn) {
      return res.json({ connected: false });
    }
    res.json({ 
      connected: true, 
      status: conn.syncStatus, 
      accountId: conn.accountId,
      lastSyncAt: conn.lastSyncAt
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Disconnect
router.post('/disconnect', authMiddleware, async (req, res) => {
  try {
    await CalendarConnection.findOneAndDelete({ user_id: req.user.id });
    res.json({ message: 'Calendar disconnected' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
