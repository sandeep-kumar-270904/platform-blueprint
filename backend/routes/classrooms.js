const express = require('express');
const router = express.Router();
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const { notifyDashboardUpdate } = require('../services/dashboardCache');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const ClassroomCollection = require('../models/ClassroomCollection');
const ClassroomMessage = require('../models/ClassroomMessage');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { actionRateLimiter } = require('../middleware/rateLimiter'); // ensure user is logged in

// GET /api/classrooms - Fetch classrooms with pagination

// GET /api/classrooms/dashboard-sync - Efficient dashboard sync
router.get('/dashboard-sync', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const now = new Date();

    // Find classrooms hosted by user
    const hosted = await VirtualClassroom.find({ host_id: userId }).lean();
    
    // Find participations
    const participations = await ClassroomParticipant.find({ user_id: userId }).populate('classroom_id').lean();
    
    let liveClasses = [];
    let upcomingClasses = [];
    let waitlisted = [];
    let recentRecordings = [];
    let hostActions = 0;

    // Process hosted
    for (const c of hosted) {
      if (c.status === 'live' || (new Date(c.scheduled_at) <= now && c.status !== 'completed' && c.status !== 'cancelled')) {
        liveClasses.push({ ...c, role: 'host' });
      } else if (new Date(c.scheduled_at) > now && c.status !== 'cancelled') {
        upcomingClasses.push({ ...c, role: 'host' });
        if (c.room_settings?.is_locked) {
          hostActions += await ClassroomParticipant.countDocuments({ classroom_id: c._id, status: 'waitlisted' });
        }
      }
    }

    // Process participant
    for (const p of participations) {
      if (!p.classroom_id) continue;
      const c = p.classroom_id;
      
      if (p.status === 'waitlisted') {
        const ahead = await ClassroomParticipant.countDocuments({
          classroom_id: c._id,
          status: 'waitlisted',
          createdAt: { $lt: p.createdAt }
        });
        waitlisted.push({ ...c, waitlistPos: ahead + 1 });
      } else if (c.status === 'completed' && c.recording_url) {
        recentRecordings.push(c);
      } else if (c.status === 'live' || (new Date(c.scheduled_at) <= now && c.status !== 'completed' && c.status !== 'cancelled')) {
        liveClasses.push({ ...c, role: 'participant' });
      } else if (new Date(c.scheduled_at) > now && c.status !== 'cancelled') {
        upcomingClasses.push({ ...c, role: 'participant' });
      }
    }

    // Sort appropriately
    upcomingClasses.sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
    recentRecordings.sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime());

    res.json({
      liveClasses,
      upcomingClasses: upcomingClasses.slice(0, 3),
      waitlisted: waitlisted.slice(0, 2),
      recentRecordings: recentRecordings.slice(0, 2),
      hostActions,
      stats: {
        attended: participations.filter(p => p.status === 'attending' || p.status === 'left').length,
        hosted: hosted.length,
        badges: hosted.some(h => h.is_featured) ? 1 : 0
      }
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;

    let accessFilter;
    if (req.user) {
      const joinedRows = await ClassroomParticipant.find({
        user_id: req.user.id,
        status: { $in: ['registered', 'attending', 'waitlisted'] }
      }).select('classroom_id').lean();
      const joinedIds = joinedRows.map(r => r.classroom_id);
      accessFilter = {
        $or: [
          { visibility: 'public', status: { $ne: 'draft' } },
          { host_id: req.user.id },
          { co_hosts: req.user.id },
          { _id: { $in: joinedIds } }
        ]
      };
    } else {
      accessFilter = { visibility: 'public', status: { $ne: 'draft' } };
    }

    const andConditions = [accessFilter];
    if (req.query.q) {
      const escaped = escapeRegexInput(String(req.query.q).slice(0, 100));
      const regex = new RegExp(escaped, 'i');
      andConditions.push({ $or: [{ title: regex }, { subject: regex }, { description: regex }] });
    }
    if (req.query.subject && req.query.subject !== 'All') {
      andConditions.push({ subject: String(req.query.subject).slice(0, 100) });
    }

    const query = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

    const classrooms = await VirtualClassroom.find(query)
      .sort({ is_featured: -1, scheduled_at: 1 })
      .skip(skip)
      .limit(limit)
      .populate('host_id', 'first_name last_name full_name avatar is_verified_host');

    const safeList = classrooms.map(c => sanitizeClassroomForClient(c, Boolean(req.user && isPrivilegedHost(c, req.user))));
    res.json(safeList);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/host - Fetch classrooms hosted by the user
router.get('/host', authMiddleware, async (req, res) => {
  try {
    const classrooms = await VirtualClassroom.find({ host_id: req.user.id }).sort({ scheduled_at: 1 });
    res.json(classrooms.map(c => sanitizeClassroomForClient(c, true)));
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/host/analytics - Fetch analytics for host
router.get('/host/analytics', authMiddleware, async (req, res) => {
  try {
    const hostedClasses = await VirtualClassroom.find({ host_id: req.user.id });
    
    if (!hostedClasses || hostedClasses.length === 0) {
      return res.json({ totalSessions: 0 });
    }

    const classIds = hostedClasses.map(c => c._id);
    const participants = await ClassroomParticipant.find({ classroom_id: { $in: classIds } }).lean();
    const participantsByClass = new Map();
    for (const p of participants) {
      const k = p.classroom_id.toString();
      if (!participantsByClass.has(k)) participantsByClass.set(k, []);
      participantsByClass.get(k).push(p);
    }

    let totalAttendees = 0;
    let totalRatedSum = 0;
    let totalRatedCount = 0;
    let durationSum = 0;

    const classMetrics = hostedClasses.map(c => {
      const list = participantsByClass.get(c._id.toString()) || [];
      const activeOrPast = list.filter(p => p.status !== 'waitlisted');
      const attended = list.filter(p => p.status === 'attending' || p.joined_live_at != null).length;
      const waitlistSize = list.filter(p => p.status === 'waitlisted').length;
      const ratings = list.filter(p => typeof p.rating === 'number');
      const ratingSum = ratings.reduce((s, p) => s + p.rating, 0);
      const averageRating = ratings.length > 0 ? Number((ratingSum / ratings.length).toFixed(1)) : 0;
      totalAttendees += attended;
      totalRatedSum += ratingSum;
      totalRatedCount += ratings.length;
      durationSum += Number(c.duration_minutes || 60);

      return {
        id: c._id,
        title: c.title,
        scheduled_at: c.scheduled_at,
        totalJoins: activeOrPast.length,
        capacity: c.max_participants || 50,
        waitlistSize,
        completionRate: activeOrPast.length > 0 ? Math.round((attended / activeOrPast.length) * 100) : 0,
        averageRating
      };
    });

    res.json({
      totalSessions: hostedClasses.length,
      totalAttendees,
      avgRating: totalRatedCount > 0 ? (totalRatedSum / totalRatedCount).toFixed(1) : '0.0',
      avgDuration: hostedClasses.length > 0 ? Math.round(durationSum / hostedClasses.length) : 0,
      totalEarnings: 0,
      classMetrics
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/templates - Fetch classroom templates for host
router.get('/templates', authMiddleware, async (req, res) => {
  try {
    const VirtualClassroomTemplate = require('../models/VirtualClassroomTemplate');
    const templates = await VirtualClassroomTemplate.find({
      $or: [
        { host_id: req.user.id },
        { is_global: true }
      ]
    }).sort({ created_at: -1 });
    res.json(templates);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/templates - Create a free classroom template
router.post('/templates', authMiddleware, async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 200) {
      return res.status(400).json({ message: 'Valid template title is required' });
    }
    const VirtualClassroomTemplate = require('../models/VirtualClassroomTemplate');
    const newTemplate = new VirtualClassroomTemplate({
      host_id: req.user.id,
      title,
      subject: typeof req.body.subject === 'string' ? req.body.subject.trim().slice(0, 100) : undefined,
      description: typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 2000) : undefined,
      duration_minutes: Math.min(480, Math.max(5, Number(req.body.duration_minutes) || 60)),
      max_participants: Math.min(500, Math.max(1, Number(req.body.max_participants) || 50)),
      visibility: ['public', 'unlisted', 'invite-only'].includes(req.body.visibility) ? req.body.visibility : 'public',
      type: ['interactive', 'webinar'].includes(req.body.type) ? req.body.type : 'interactive',
      is_paid: false,
      price: 0,
      is_global: false
    });
    const savedTemplate = await newTemplate.save();
    res.status(201).json(savedTemplate);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/bulk - Create multiple free sessions (Verified Host only)
router.post('/bulk', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || (!user.is_verified_host && user.role !== 'admin')) {
      return res.status(403).json({ message: 'Host verification required to bulk schedule classrooms.' });
    }
    if (user.can_host_classrooms === false) {
      return res.status(403).json({ message: 'Host privileges are currently suspended.' });
    }
    if (!Array.isArray(req.body.sessions) || req.body.sessions.length === 0 || req.body.sessions.length > 20) {
      return res.status(400).json({ message: 'Provide between 1 and 20 sessions' });
    }

    const crypto = require('crypto');
    const sessions = [];
    for (const s of req.body.sessions) {
      const title = typeof s?.title === 'string' ? s.title.trim() : '';
      const dt = new Date(s?.scheduled_at);
      if (!title || Number.isNaN(dt.getTime())) {
        return res.status(400).json({ message: 'Each session requires a valid title and scheduled_at' });
      }
      sessions.push({
        host_id: req.user.id,
        title: title.slice(0, 200),
        subject: typeof s.subject === 'string' ? s.subject.trim().slice(0, 100) : null,
        description: typeof s.description === 'string' ? s.description.trim().slice(0, 2000) : '',
        scheduled_at: dt,
        duration_minutes: Math.min(480, Math.max(5, Number(s.duration_minutes) || 60)),
        max_participants: Math.min(500, Math.max(1, Number(s.max_participants) || 50)),
        visibility: ['public', 'unlisted', 'invite-only'].includes(s.visibility) ? s.visibility : 'public',
        type: ['interactive', 'webinar'].includes(s.type) ? s.type : 'interactive',
        status: 'scheduled',
        is_paid: false,
        price: 0,
        join_code: crypto.randomBytes(4).toString('hex').toUpperCase()
      });
    }

    const savedSessions = await VirtualClassroom.insertMany(sessions);
    res.status(201).json(savedSessions);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/my-participation - Fetch user's RSVPs
router.get('/my-participation', authMiddleware, async (req, res) => {
  try {
    const participations = await ClassroomParticipant.find({ user_id: req.user.id });
    res.json(participations);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});


// GET /api/classrooms/history - Fetch user's completed classes history
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const myParticipations = await ClassroomParticipant.find({ user_id: req.user.id });
    const myClassIds = myParticipations.map(p => p.classroom_id);
    
    // Find those classes that are completed
    const historyClasses = await VirtualClassroom.find({ 
      _id: { $in: myClassIds },
      status: 'completed'
    }).sort({ scheduled_at: -1 });
    
    // Map with participation details
    const result = historyClasses.map(c => {
      const p = myParticipations.find(part => part.classroom_id.toString() === c._id.toString());
      return {
        classroom: c,
        participation: p
      };
    });
    
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/collections - Fetch collections
router.get('/collections', async (req, res) => {
  try {
    const collections = await ClassroomCollection.find({ is_active: true }).populate('items.classroom_id');
    res.json(collections);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});


// POST /api/classrooms/check-conflict - Check schedule overlap
router.post('/check-conflict', authMiddleware, async (req, res) => {
  try {
    const { scheduled_at, duration_minutes, role } = req.body;
    if (!scheduled_at || !duration_minutes) return res.status(400).json({ message: 'Missing time details' });

    const newStart = new Date(scheduled_at).getTime();
    const newEnd = newStart + (duration_minutes * 60000);

    let conflict = false;
    let conflictClass = null;

    if (role === 'host') {
      // Check if user is hosting another class at this time
      const hosted = await VirtualClassroom.find({ host_id: req.user.id, status: { $in: ['scheduled', 'live'] } });
      for (const c of hosted) {
        const cStart = new Date(c.scheduled_at).getTime();
        const cEnd = cStart + (c.duration_minutes * 60000);
        if (newStart < cEnd && newEnd > cStart) {
          conflict = true;
          conflictClass = c;
          break;
        }
      }
    } else {
      // Check if user is attending another class at this time
      const participations = await ClassroomParticipant.find({ user_id: req.user.id, status: { $in: ['registered', 'attending'] } }).populate('classroom_id');
      for (const p of participations) {
        if (!p.classroom_id || p.classroom_id.status === 'completed' || p.classroom_id.status === 'cancelled') continue;
        const c = p.classroom_id;
        const cStart = new Date(c.scheduled_at).getTime();
        const cEnd = cStart + ((c.duration_minutes || 60) * 60000);
        if (newStart < cEnd && newEnd > cStart) {
          conflict = true;
          conflictClass = c;
          break;
        }
      }
    }

    res.json({ conflict, conflicting_class: conflictClass ? conflictClass.title : null });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms - Create a new free classroom (or recurring series)
router.post('/', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || (!user.is_verified_host && user.role !== 'admin')) {
      return res.status(403).json({ message: 'Host verification required to create classrooms.' });
    }
    if (user.can_host_classrooms === false) {
      return res.status(403).json({ message: 'Host privileges are currently suspended.' });
    }

    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 200) {
      return res.status(400).json({ message: 'Valid classroom title (1-200 chars) is required' });
    }

    const baseDate = new Date(req.body.scheduled_at);
    if (Number.isNaN(baseDate.getTime())) {
      return res.status(400).json({ message: 'Valid scheduled_at date is required' });
    }

    const duration = Math.min(480, Math.max(5, Number(req.body.duration_minutes) || 60));
    const maxParticipants = Math.min(500, Math.max(1, Number(req.body.max_participants) || 50));
    const visibility = ['public', 'unlisted', 'invite-only'].includes(req.body.visibility) ? req.body.visibility : 'public';
    const type = ['interactive', 'webinar'].includes(req.body.type) ? req.body.type : 'interactive';
    const status = req.body.status === 'draft' ? 'draft' : 'scheduled';
    const externalVideoUrl = req.body.external_video_url ? String(req.body.external_video_url).trim() : null;
    if (externalVideoUrl && !isSafeHttpUrl(externalVideoUrl)) {
      return res.status(400).json({ message: 'Invalid external video URL protocol' });
    }

    let coHosts = [];
    if (Array.isArray(req.body.co_host_emails) && req.body.co_host_emails.length > 0) {
      const emails = req.body.co_host_emails.slice(0, 10).map(e => String(e).trim().toLowerCase()).filter(Boolean);
      const coUsers = await User.find({ email: { $in: emails } }).select('_id');
      coHosts = coUsers.map(u => u._id);
    }

    const tags = Array.isArray(req.body.tags)
      ? req.body.tags.slice(0, 15).map(t => String(t).trim()).filter(Boolean)
      : [];

    const prerequisiteClasses = Array.isArray(req.body.prerequisite_classes)
      ? req.body.prerequisite_classes.filter(id => isValidId(id))
      : [];

    const isSeries = Boolean(req.body.is_series);
    const seriesCount = isSeries ? Math.min(10, Math.max(2, Number(req.body.series_count) || 2)) : 1;
    const intervalDays = req.body.series_frequency === 'daily' ? 1 : 7;
    const parentSeriesId = isSeries ? require('crypto').randomBytes(8).toString('hex') : null;

    const created = [];
    for (let i = 0; i < seriesCount; i++) {
      const sessionDate = new Date(baseDate.getTime() + i * intervalDays * 86400000);
      const join_code = require('crypto').randomBytes(4).toString('hex').toUpperCase();
      const cls = new VirtualClassroom({
        host_id: req.user.id,
        co_hosts: coHosts,
        title: seriesCount > 1 ? `${title} (${i + 1}/${seriesCount})` : title,
        subject: typeof req.body.subject === 'string' ? req.body.subject.trim().slice(0, 100) : null,
        description: typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 2000) : '',
        scheduled_at: sessionDate,
        duration_minutes: duration,
        max_participants: maxParticipants,
        visibility,
        type,
        status,
        language: typeof req.body.language === 'string' ? req.body.language.trim().slice(0, 50) : 'English',
        tags,
        prerequisite_classes: prerequisiteClasses,
        external_video_url: externalVideoUrl,
        is_paid: false,
        price: 0,
        join_code,
        parent_series_id: parentSeriesId,
        series_index: i + 1,
        series_total: seriesCount
      });
      await cls.save();
      created.push(cls);
    }

    res.status(201).json(seriesCount > 1 ? { ...created[0].toObject(), created_series: created } : created[0]);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/join - Free RSVP/Join a classroom
router.post('/:id/join', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    if (classroom.status === 'cancelled' || classroom.status === 'completed' || classroom.status === 'draft') {
      return res.status(400).json({ message: `Cannot join a ${classroom.status} classroom` });
    }

    const isPrivileged = isPrivilegedHost(classroom, req.user);
    if (classroom.room_settings?.is_locked && !isPrivileged) {
      return res.status(403).json({ message: 'This classroom is currently locked by the host' });
    }

    let participant = await ClassroomParticipant.findOne({ classroom_id: classroom._id, user_id: req.user.id });

    if (classroom.visibility === 'invite-only' && !isPrivileged && !participant) {
      const providedCode = String(req.body?.join_code || req.query?.join_code || '').trim().toUpperCase();
      if (!providedCode || providedCode !== String(classroom.join_code || '').trim().toUpperCase()) {
        return res.status(403).json({ message: 'Valid invite code required for private classrooms' });
      }
    }

    if (participant) {
      if (participant.status === 'left') {
        const nextStatus = classroom.participant_count >= classroom.max_participants ? 'waitlisted' : 'registered';
        participant.status = nextStatus;
        await participant.save();
        if (nextStatus === 'registered') {
          classroom.participant_count += 1;
          await classroom.save();
        }
        notifyDashboardUpdate(req, req.user.id);
        return res.json({ message: nextStatus === 'waitlisted' ? 'Added to waitlist' : 'Re-joined successfully', status: nextStatus });
      }
      return res.status(400).json({ message: 'Already joined' });
    }

    const status = classroom.participant_count >= classroom.max_participants ? 'waitlisted' : 'registered';

    participant = new ClassroomParticipant({
      classroom_id: classroom._id,
      user_id: req.user.id,
      status,
      role: classroom.host_id.toString() === req.user.id ? 'host' : 'participant'
    });

    await participant.save();

    if (status === 'registered') {
      classroom.participant_count += 1;
      await classroom.save();
    }

    // Optional free full-series enrollment
    if (req.query.join_series === 'true' && classroom.parent_series_id) {
      const siblings = await VirtualClassroom.find({
        parent_series_id: classroom.parent_series_id,
        _id: { $ne: classroom._id },
        status: { $in: ['scheduled', 'live'] },
        visibility: classroom.visibility
      });
      for (const sib of siblings) {
        if (sib.room_settings?.is_locked && !isPrivileged) continue;
        const existingSib = await ClassroomParticipant.findOne({ classroom_id: sib._id, user_id: req.user.id });
        if (!existingSib) {
          const sibStatus = sib.participant_count >= sib.max_participants ? 'waitlisted' : 'registered';
          await ClassroomParticipant.create({
            classroom_id: sib._id,
            user_id: req.user.id,
            status: sibStatus,
            role: sib.host_id.toString() === req.user.id ? 'host' : 'participant'
          });
          if (sibStatus === 'registered') {
            sib.participant_count += 1;
            await sib.save();
          }
        }
      }
    }

    notifyDashboardUpdate(req, req.user.id);
    res.json({ message: status === 'waitlisted' ? 'Added to waitlist' : 'Joined successfully', status });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/leave - Leave a classroom
router.post('/:id/leave', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const participant = await ClassroomParticipant.findOne({ classroom_id: req.params.id, user_id: req.user.id });
    if (!participant || participant.status === 'left') return res.status(400).json({ message: 'Not joined' });

    const wasRegistered = participant.status === 'registered' || participant.status === 'attending';

    participant.status = 'left';
    await participant.save();

    // Decrement count if they were registered (not waitlisted)
    if (wasRegistered) {
      const classroom = await VirtualClassroom.findById(req.params.id);
      if (classroom && classroom.participant_count > 0) {
        classroom.participant_count -= 1;
        
        // Waitlist promotion logic
        const nextInLine = await ClassroomParticipant.findOne({ classroom_id: classroom._id, status: 'waitlisted' }).sort({ createdAt: 1 });
        if (nextInLine) {
          nextInLine.status = 'registered';
          await nextInLine.save();
          classroom.participant_count += 1;
        }

        await classroom.save();
      }
    }

    notifyDashboardUpdate(req, req.user.id);
    res.json({ message: 'Left successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/classrooms/:id - Delete a classroom
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    if (classroom.host_id.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    await classroom.deleteOne();
    await ClassroomParticipant.deleteMany({ classroom_id: req.params.id });
    await ClassroomMessage.deleteMany({ classroom_id: req.params.id });
    const ClassroomPoll = require('../models/ClassroomPoll');
    await ClassroomPoll.deleteMany({ classroom_id: req.params.id });

    res.json({ message: 'Classroom deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/messages - Get chat messages (authenticated + access checked)
router.get('/:id/messages', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized access to classroom chat' });

    const messages = await ClassroomMessage.find({ classroom_id: req.params.id }).sort({ createdAt: 1 });

    // Enrich with profiles
    const userIds = [...new Set(messages.map(m => m.user_id))];
    const users = await User.find({ _id: { $in: userIds } }).select('username full_name avatar_url');
    const userMap = users.reduce((acc, u) => { acc[u._id] = u; return acc; }, {});

    const enriched = messages.map(m => {
      const mObj = m.toObject();
      mObj.created_at = mObj.createdAt || mObj.created_at;
      mObj.profile = userMap[m.user_id];
      return mObj;
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/messages - Send chat message
router.post('/:id/messages', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    const isPriv = isPrivilegedHost(classroom, req.user);
    if (!isPriv) {
      const participant = await ClassroomParticipant.findOne({
        classroom_id: classroom._id,
        user_id: req.user.id,
        status: { $in: ['registered', 'attending'] }
      });
      if (!participant) return res.status(403).json({ message: 'Join the classroom to send messages' });
      const settings = classroom.room_settings || {};
      if (settings.chat_enabled === false || settings.allow_chat === false || settings.chat_mode === 'disabled') {
        return res.status(403).json({ message: 'Chat is disabled by the host' });
      }
    }

    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    if (!content || content.length > 2000) {
      return res.status(400).json({ message: 'Message content (1-2000 chars) is required' });
    }

    const sender = await User.findById(req.user.id).select('full_name username avatar_url');
    const senderName = sender?.full_name || sender?.username || 'Member';

    const newMessage = new ClassroomMessage({
      classroom_id: req.params.id,
      user_id: req.user.id,
      sender_name: senderName,
      content,
      parent_id: isValidId(req.body.parent_id) ? req.body.parent_id : null
    });
    const savedMessage = await newMessage.save();
    const payload = {
      ...savedMessage.toObject(),
      created_at: savedMessage.createdAt,
      profile: { username: sender?.username, full_name: sender?.full_name, avatar_url: sender?.avatar_url }
    };

    if (req.io) req.io.to(`classroom_${req.params.id}`).emit('new_message', payload);

    res.status(201).json(payload);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/messages/:messageId/reactions - Toggle reaction to message
router.post('/:id/messages/:messageId/reactions', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.messageId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const emoji = typeof req.body.emoji === 'string' ? req.body.emoji.trim() : '';
    if (!emoji || emoji.length > 16) return res.status(400).json({ message: 'Invalid emoji' });

    const message = await ClassroomMessage.findById(req.params.messageId);
    if (!message || message.classroom_id.toString() !== req.params.id) {
      return res.status(404).json({ message: 'Message not found' });
    }

    const existingIdx = (message.reactions || []).findIndex(
      (r) => r.user_id?.toString() === req.user.id && r.emoji === emoji
    );
    let action = 'added';
    if (existingIdx >= 0) {
      message.reactions.splice(existingIdx, 1);
      action = 'removed';
    } else {
      message.reactions.push({ emoji, user_id: req.user.id });
    }
    await message.save();

    if (req.io) {
      req.io.to(`classroom_${req.params.id}`).emit('message_reaction', {
        message_id: req.params.messageId,
        user_id: req.user.id,
        emoji,
        action
      });
    }

    res.json({ message: `Reaction ${action}`, reactions: message.reactions });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/classrooms/:id/messages/:messageId - Delete a message
router.delete('/:id/messages/:messageId', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.messageId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const message = await ClassroomMessage.findById(req.params.messageId);
    if (!message || message.classroom_id.toString() !== req.params.id) {
      return res.status(404).json({ message: 'Message not found' });
    }

    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    if (message.user_id.toString() !== req.user.id && !isPrivilegedHost(classroom, req.user)) {
      return res.status(403).json({ message: 'Not authorized to delete' });
    }

    await message.deleteOne();

    if (req.io) req.io.to(`classroom_${req.params.id}`).emit('message_deleted', req.params.messageId);

    res.json({ message: 'Message deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/settings - Update settings (Host/Co-Host only)
router.post('/:id/settings', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const incoming = req.body?.settings && typeof req.body.settings === 'object' ? req.body.settings : {};
    const current = classroom.room_settings?.toObject ? classroom.room_settings.toObject() : (classroom.room_settings || {});
    const updated = { ...current };
    if (typeof incoming.mute_all === 'boolean') updated.mute_all = incoming.mute_all;
    if (typeof incoming.is_locked === 'boolean') updated.is_locked = incoming.is_locked;
    if (typeof incoming.allow_chat === 'boolean') updated.allow_chat = incoming.allow_chat;
    if (typeof incoming.chat_enabled === 'boolean') updated.chat_enabled = incoming.chat_enabled;
    if (typeof incoming.require_hand_raise === 'boolean') updated.require_hand_raise = incoming.require_hand_raise;
    if (['everyone', 'hosts_only', 'disabled'].includes(incoming.chat_mode)) {
      updated.chat_mode = incoming.chat_mode;
      updated.chat_enabled = incoming.chat_mode !== 'disabled';
      updated.allow_chat = incoming.chat_mode !== 'disabled';
    }

    classroom.room_settings = updated;
    await classroom.save();

    if (req.io) req.io.to(`classroom_${req.params.id}`).emit('settings_updated', classroom.room_settings);

    res.json(classroom.room_settings);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});


// GET /api/classrooms/paths - Fetch learning paths
router.get('/paths', async (req, res) => {
  try {
    const ClassroomLearningPath = require('../models/ClassroomLearningPath');
    const paths = await ClassroomLearningPath.find().populate('classes', 'title subject scheduled_at status rating_avg host_id is_paid price');
    res.json(paths);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/paths/:id - Fetch single learning path
router.get('/paths/:id', async (req, res) => {
  try {
    const ClassroomLearningPath = require('../models/ClassroomLearningPath');
    const path = await ClassroomLearningPath.findById(req.params.id).populate('classes', 'title subject scheduled_at status rating_avg host_id is_paid price');
    if (!path) return res.status(404).json({ message: 'Not found' });
    res.json(path);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/polls - List polls for classroom
router.get('/:id/polls', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const ClassroomPoll = require('../models/ClassroomPoll');
    const pollDocs = await ClassroomPoll.find({ classroom_id: classroom._id }).sort({ createdAt: -1 }).lean();

    const votes = {};
    const myVotes = {};
    const polls = pollDocs.map((p) => {
      const pid = p._id.toString();
      const pollVotes = [];
      if (Array.isArray(p.votes_by_user) && p.votes_by_user.length > 0) {
        p.votes_by_user.forEach((v) => {
          pollVotes.push({ option_index: v.option_index });
          if (v.user_id?.toString() === req.user.id) {
            myVotes[pid] = v.option_index;
          }
        });
      } else if (Array.isArray(p.options)) {
        p.options.forEach((opt, idx) => {
          for (let i = 0; i < (opt.votes || 0); i++) {
            pollVotes.push({ option_index: idx });
          }
        });
      }
      votes[pid] = pollVotes;
      return {
        id: pid,
        question: p.question,
        options: (p.options || []).map((o) => o.text),
        status: p.is_active ? 'open' : 'closed',
        created_at: p.createdAt
      };
    });

    res.json({ polls, votes, myVotes });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/polls - Create poll (Host/Co-Host only)
router.post('/:id/polls', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Only hosts can create polls' });

    const question = typeof req.body.question === 'string' ? req.body.question.trim() : '';
    const rawOptions = Array.isArray(req.body.options) ? req.body.options.map(o => String(o).trim()).filter(Boolean) : [];
    if (!question || question.length > 300 || rawOptions.length < 2 || rawOptions.length > 10) {
      return res.status(400).json({ message: 'Valid poll question and 2-10 options required' });
    }

    const ClassroomPoll = require('../models/ClassroomPoll');
    const poll = await ClassroomPoll.create({
      classroom_id: classroom._id,
      question,
      options: rawOptions.map((text, idx) => ({ id: String(idx), text, votes: 0 })),
      is_active: true
    });

    res.status(201).json(poll);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/polls/:pollId/vote - Vote on a poll
router.post('/:id/polls/:pollId/vote', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.pollId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const ClassroomPoll = require('../models/ClassroomPoll');
    const poll = await ClassroomPoll.findById(req.params.pollId);
    if (!poll || poll.classroom_id.toString() !== req.params.id) {
      return res.status(404).json({ message: 'Poll not found' });
    }
    if (!poll.is_active) return res.status(400).json({ message: 'Poll is closed' });

    if (poll.voted_users.some(u => u.toString() === req.user.id)) {
      return res.status(400).json({ message: 'Already voted' });
    }

    let optIdx = typeof req.body.option_index === 'number' ? req.body.option_index : Number(req.body.optionId);
    if (!Number.isInteger(optIdx) || optIdx < 0 || optIdx >= poll.options.length) {
      return res.status(400).json({ message: 'Invalid poll option' });
    }

    poll.options[optIdx].votes += 1;
    poll.voted_users.push(req.user.id);
    poll.votes_by_user.push({ user_id: req.user.id, option_index: optIdx });
    await poll.save();

    res.json({ message: 'Vote recorded' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/polls/:pollId/close - Close a poll (Host/Co-Host only)
router.post('/:id/polls/:pollId/close', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.pollId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const ClassroomPoll = require('../models/ClassroomPoll');
    const poll = await ClassroomPoll.findById(req.params.pollId);
    if (!poll || poll.classroom_id.toString() !== req.params.id) {
      return res.status(404).json({ message: 'Poll not found' });
    }
    poll.is_active = false;
    await poll.save();
    res.json({ message: 'Poll closed' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/qa - List classroom Q&A
router.get('/:id/qa', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id).populate('qa_questions.user_id', 'full_name username');
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const votes = {};
    const myVotes = {};
    const questions = (classroom.qa_questions || []).map((q) => {
      const qid = q._id.toString();
      votes[qid] = Array.isArray(q.upvotes) ? q.upvotes.length : 0;
      if (Array.isArray(q.upvotes) && q.upvotes.some(u => u.toString() === req.user.id)) {
        myVotes[qid] = true;
      }
      return {
        id: qid,
        question: q.question,
        is_answered: Boolean(q.is_answered),
        created_at: q.created_at,
        user: q.user_id ? { full_name: q.user_id.full_name, username: q.user_id.username } : null
      };
    });

    res.json({ questions, votes, myVotes });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/qa - Ask question
router.post('/:id/qa', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Join classroom to ask questions' });

    const question = typeof req.body.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 500) {
      return res.status(400).json({ message: 'Question (1-500 chars) is required' });
    }

    classroom.qa_questions = classroom.qa_questions || [];
    classroom.qa_questions.push({ user_id: req.user.id, question, upvotes: [req.user.id], is_answered: false });
    await classroom.save();
    res.status(201).json({ message: 'Question added' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/qa/:qaId/vote - Upvote question
router.post('/:id/qa/:qaId/vote', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.qaId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const qaItem = classroom.qa_questions.id(req.params.qaId);
    if (!qaItem) return res.status(404).json({ message: 'Question not found' });
    if (!qaItem.upvotes.some(u => u.toString() === req.user.id)) {
      qaItem.upvotes.push(req.user.id);
      await classroom.save();
    }
    res.json({ upvotes: qaItem.upvotes.length });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/qa/:qaId/answer - Mark question answered (Host/Co-Host only)
router.post('/:id/qa/:qaId/answer', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.qaId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const qaItem = classroom.qa_questions.id(req.params.qaId);
    if (!qaItem) return res.status(404).json({ message: 'Question not found' });
    qaItem.is_answered = true;
    await classroom.save();
    res.json({ message: 'Question marked answered' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/resources - List classroom resources
router.get('/:id/resources', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const list = (classroom.materials || []).map((m, idx) => ({
      id: m._id ? m._id.toString() : String(idx),
      title: m.title,
      url: m.url,
      type: m.type || 'link',
      uploaded_at: m.uploaded_at
    }));
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/resources - Add resource link (Host/Co-Host only)
router.post('/:id/resources', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Only hosts can attach classroom resources' });

    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const url = typeof req.body.url === 'string' ? req.body.url.trim() : '';
    const type = ['link', 'gdrive', 'lms'].includes(req.body.type) ? req.body.type : 'link';
    if (!title || title.length > 200 || !isSafeHttpUrl(url)) {
      return res.status(400).json({ message: 'Valid title and http(s) URL required' });
    }

    classroom.materials = classroom.materials || [];
    classroom.materials.push({ title, url, type });
    await classroom.save();
    res.status(201).json(classroom.materials);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/report - Report safety/conduct issue
router.post('/:id/report', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });

    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason || reason.length > 1000) {
      return res.status(400).json({ message: 'Valid report description (1-1000 chars) is required' });
    }

    const Report = require('../models/Report');
    await Report.create({
      content_type: 'classroom',
      content_id: classroom._id,
      reported_by: req.user.id,
      reason,
      status: 'pending'
    });

    res.status(201).json({ message: 'Report submitted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/recap - Get classroom post-session recap & real analytics
router.get('/:id/recap', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized access to classroom recap' });

    const participant = await ClassroomParticipant.findOne({ classroom_id: classroom._id, user_id: req.user.id });
    const feedbackSubmitted = Boolean(participant && participant.rating != null);

    let analytics = null;
    if (isPrivilegedHost(classroom, req.user)) {
      const participants = await ClassroomParticipant.find({ classroom_id: classroom._id }).lean();
      const totalRSVP = participants.filter(p => p.status !== 'waitlisted').length;
      const attendees = participants.filter(p => p.status === 'attending' || p.joined_live_at != null);
      const totalChatMessages = await ClassroomMessage.countDocuments({ classroom_id: classroom._id });
      const activeDurations = attendees.map(p => Number(p.attendance_minutes || classroom.duration_minutes || 0));
      const avgTime = activeDurations.length > 0
        ? Math.round(activeDurations.reduce((a, b) => a + b, 0) / activeDurations.length)
        : 0;

      analytics = {
        uniqueAttendees: attendees.length,
        peakConcurrent: attendees.length,
        actualAttendance: attendees.length,
        totalRSVP,
        avgSessionTime: avgTime,
        avgDuration: avgTime,
        totalChatMessages
      };
    }

    res.json({
      classroom: sanitizeClassroomForClient(classroom, isPrivilegedHost(classroom, req.user) || Boolean(participant)),
      feedbackSubmitted,
      analytics
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/feedback - List participant feedback (Host/Co-Host only)
router.get('/:id/feedback', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const rated = await ClassroomParticipant.find({
      classroom_id: classroom._id,
      rating: { $ne: null }
    }).populate('user_id', 'full_name username');

    const formatted = rated.map((p) => ({
      _id: p._id,
      rating: p.rating,
      feedback: p.feedback,
      host_response: p.host_response,
      host_responded_at: p.host_responded_at,
      user_id: p.user_id ? { name: p.user_id.full_name || p.user_id.username || 'Student' } : { name: 'Anonymous' }
    }));

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/feedback - Submit rating & feedback from recap
router.post('/:id/feedback', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const participant = await ClassroomParticipant.findOne({ classroom_id: req.params.id, user_id: req.user.id });
    if (!participant) return res.status(403).json({ message: 'Only joined participants can submit feedback' });

    const rating = Number(req.body.rating);
    const feedback = typeof req.body.comment === 'string'
      ? req.body.comment.trim().slice(0, 1000)
      : (typeof req.body.feedback === 'string' ? req.body.feedback.trim().slice(0, 1000) : null);

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5' });
    }

    participant.rating = rating;
    participant.feedback = feedback;
    await participant.save();

    const classroom = await VirtualClassroom.findById(req.params.id);
    if (classroom) {
      const allRatings = await ClassroomParticipant.find({ classroom_id: classroom._id, rating: { $ne: null } });
      const sum = allRatings.reduce((acc, p) => acc + p.rating, 0);
      classroom.rating_count = allRatings.length;
      classroom.rating_avg = allRatings.length > 0 ? sum / allRatings.length : 0;
      await classroom.save();
    }

    res.json({ message: 'Feedback submitted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/certificate - Generate free attendance certificate payload
router.get('/:id/certificate', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id).populate('host_id', 'full_name username');
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    const isHost = isPrivilegedHost(classroom, req.user);
    const participant = await ClassroomParticipant.findOne({ classroom_id: classroom._id, user_id: req.user.id });
    if (!isHost && (!participant || (!participant.joined_live_at && participant.status !== 'attending' && participant.status !== 'left'))) {
      return res.status(403).json({ message: 'Attendance required to claim certificate' });
    }

    const user = await User.findById(req.user.id).select('full_name username');
    res.json({
      certificate_id: `SH-${classroom._id.toString().slice(-6).toUpperCase()}-${req.user.id.slice(-4).toUpperCase()}`,
      course_title: classroom.title,
      student_name: user?.full_name || user?.username || 'Student',
      host_name: classroom.host_id?.full_name || classroom.host_id?.username || 'Instructor',
      issued_at: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id - Get single classroom details (visibility & join-code protected)
router.get('/:id', authMiddleware.optionalAuth, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id)
      .populate('host_id', 'first_name last_name full_name username avatar is_verified_host');
    if (!classroom) return res.status(404).json({ message: 'Not found' });

    const isMemberOrHost = await canUserAccessClassroom(classroom, req.user, req.query.join_code);
    if (classroom.visibility === 'invite-only' && !isMemberOrHost) {
      return res.status(403).json({ message: 'This is an invite-only classroom. Sign in or enter a valid invite code.' });
    }

    const exposeCode = Boolean(req.user) && (
      isPrivilegedHost(classroom, req.user) ||
      Boolean(await ClassroomParticipant.exists({ classroom_id: classroom._id, user_id: req.user.id, status: { $in: ['registered', 'attending'] } }))
    );

    res.json(sanitizeClassroomForClient(classroom, exposeCode));
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});



// POST /api/classrooms/:id/group-enroll - Enroll existing registered cohort members (Host only)
router.post('/:id/group-enroll', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const { group_name, emails } = req.body;
    if (!group_name || typeof group_name !== 'string' || !Array.isArray(emails) || emails.length === 0 || emails.length > 100) {
      return res.status(400).json({ message: 'Invalid payload' });
    }

    const normalizedEmails = [...new Set(emails.map(e => String(e).trim().toLowerCase()).filter(Boolean))];
    const existingUsers = await User.find({ email: { $in: normalizedEmails } }).select('_id email');
    const userByEmail = new Map(existingUsers.map(u => [u.email.toLowerCase(), u._id]));

    let enrolledCount = 0;
    const notFoundEmails = [];

    for (const email of normalizedEmails) {
      const uId = userByEmail.get(email);
      if (!uId) {
        notFoundEmails.push(email);
        continue;
      }

      const existing = await ClassroomParticipant.findOne({ classroom_id: classroom._id, user_id: uId });
      if (!existing) {
        const status = classroom.participant_count >= classroom.max_participants ? 'waitlisted' : 'registered';
        await ClassroomParticipant.create({
          classroom_id: classroom._id,
          user_id: uId,
          status,
          group_name: group_name.trim().slice(0, 100)
        });
        if (status === 'registered') {
          classroom.participant_count += 1;
        }
        enrolledCount += 1;
      }
    }

    if (enrolledCount > 0) await classroom.save();

    res.json({ message: 'Group enrollment processed', enrolledCount, notFoundEmails });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/export-roster - Export class roster as CSV (Host only)
router.get('/:id/export-roster', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const participants = await ClassroomParticipant.find({ classroom_id: classroom._id })
      .populate('user_id', 'full_name username email');

    const safeCsvCell = (val) => {
      const s = String(val ?? '').replace(/"/g, '""');
      const neutralized = /^[=+\-@]/.test(s) ? `'${s}` : s;
      return `"${neutralized}"`;
    };

    let csv = "User ID,Name,Email,Status,Group Name,Joined At,Attendance Minutes,Rating\n";
    for (const p of participants) {
      const u = p.user_id;
      csv += [
        safeCsvCell(u?._id || p.user_id),
        safeCsvCell(u?.full_name || u?.username || 'Member'),
        safeCsvCell(u?.email || ''),
        safeCsvCell(p.status),
        safeCsvCell(p.group_name || 'Individual'),
        safeCsvCell(p.createdAt ? new Date(p.createdAt).toISOString() : ''),
        safeCsvCell(p.attendance_minutes || 0),
        safeCsvCell(p.rating ?? '')
      ].join(',') + "\n";
    }

    res.header('Content-Type', 'text/csv');
    res.attachment(`${classroom.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_roster.csv`);
    return res.send(csv);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/public/:id - Public preview endpoint (no join_code, rejects invite-only)
router.get('/public/:id', async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id)
      .populate('host_id', 'first_name last_name full_name username avatar is_verified_host');
    if (!classroom || classroom.status === 'draft') {
      return res.status(404).json({ message: 'Classroom not found' });
    }
    if (classroom.visibility === 'invite-only') {
      return res.status(403).json({ message: 'This classroom is invite-only' });
    }
    res.json(sanitizeClassroomForClient(classroom, false));
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/bulk-message - Send an announcement to all participants (Host/Co-Host only)
router.post('/:id/bulk-message', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const message = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
    if (!message) return res.status(400).json({ message: 'Message required' });

    const announcement = { message, created_at: new Date() };
    classroom.announcements.push(announcement);
    await classroom.save();

    if (req.io) req.io.to(`classroom_${classroom._id}`).emit('new_announcement', announcement);

    const participants = await ClassroomParticipant.find({
      classroom_id: classroom._id,
      status: { $in: ['registered', 'attending'] }
    }).select('user_id');

    if (participants.length > 0) {
      const Notification = require('../models/Notification');
      await Notification.insertMany(
        participants.map((p) => ({
          userId: p.user_id,
          type: 'classroom_announcement',
          message: `${classroom.title}: ${message}`,
          relatedLiveSession: classroom._id
        }))
      );
    }

    res.json(classroom);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/ai-summary - Generate or save classroom summary grounded in real session data
router.post('/:id/ai-summary', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    if (typeof req.body.ai_summary === 'string' && req.body.ai_summary.trim()) {
      classroom.ai_summary = req.body.ai_summary.trim().slice(0, 5000);
      classroom.ai_action_items = Array.isArray(req.body.ai_action_items)
        ? req.body.ai_action_items.slice(0, 20).map(String)
        : [];
      await classroom.save();
      return res.json(classroom);
    }

    const recentMessages = await ClassroomMessage.find({ classroom_id: classroom._id })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();
    const qaList = classroom.qa_questions || [];
    const announcements = classroom.announcements || [];
    const contextLines = [
      `Title: ${classroom.title}`,
      classroom.subject ? `Subject: ${classroom.subject}` : '',
      classroom.description ? `Description: ${classroom.description}` : '',
      classroom.transcript_text ? `Transcript:\n${classroom.transcript_text}` : '',
      announcements.length ? `Announcements:\n${announcements.map(a => `- ${a.message}`).join('\n')}` : '',
      qaList.length ? `Q&A:\n${qaList.map(q => `- ${q.question} (${q.is_answered ? 'answered' : 'open'})`).join('\n')}` : '',
      recentMessages.length ? `Chat Highlights:\n${recentMessages.slice(0, 15).map(m => `- ${m.sender_name}: ${m.content}`).join('\n')}` : ''
    ].filter(Boolean).join('\n\n');

    let summary = '';
    let actionItems = [];

    if (process.env.GEMINI_API_KEY) {
      try {
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
        const prompt = `Summarize this StudentHub virtual classroom session in 3-5 concise sentences and list 2-4 concrete next-step action items as JSON { "summary": string, "actionItems": string[] } using ONLY the facts below:\n\n${contextLines}`;
        const result = await model.generateContent(prompt);
        const rawText = result?.response?.text?.() || '';
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.summary === 'string') summary = parsed.summary.trim();
          if (Array.isArray(parsed.actionItems)) actionItems = parsed.actionItems.map(String).slice(0, 6);
        }
      } catch {
        // Fall through to deterministic grounded summary below
      }
    }

    if (!summary) {
      const statsParts = [];
      if (classroom.subject) statsParts.push(`Subject: ${classroom.subject}.`);
      if (classroom.description) statsParts.push(classroom.description);
      if (recentMessages.length) statsParts.push(`${recentMessages.length} classroom chat messages were recorded.`);
      if (qaList.length) statsParts.push(`${qaList.length} Q&A question(s) were submitted.`);
      summary = `Session "${classroom.title}" recap: ${statsParts.join(' ') || 'Session completed.'}`;
      actionItems = [
        ...(classroom.materials?.length ? [`Review ${classroom.materials.length} shared session material(s).`] : []),
        ...(qaList.filter(q => !q.is_answered).slice(0, 3).map(q => `Follow up on open Q&A: "${q.question}"`)),
        ...(classroom.recording_url ? ['Watch the session recording in Class Resources.'] : [])
      ];
    }

    classroom.ai_summary = summary;
    classroom.ai_action_items = actionItems;
    await classroom.save();
    res.json(classroom);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/ai-assistant - Live classroom AI assistant grounded in session context
router.post('/:id/ai-assistant', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const question = typeof req.body.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 1000) {
      return res.status(400).json({ message: 'Valid question (1-1000 chars) is required' });
    }

    const recentMessages = await ClassroomMessage.find({ classroom_id: classroom._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    const qaList = classroom.qa_questions || [];
    const materials = classroom.materials || [];

    if (process.env.GEMINI_API_KEY) {
      try {
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
        const context = [
          `Classroom: ${classroom.title} (${classroom.subject || 'General'})`,
          classroom.description ? `Description: ${classroom.description}` : '',
          materials.length ? `Resources: ${materials.map(m => m.title).join(', ')}` : '',
          qaList.length ? `Q&A: ${qaList.map(q => q.question).join(' | ')}` : '',
          recentMessages.length ? `Recent Chat: ${recentMessages.slice(0, 10).map(m => `${m.sender_name}: ${m.content}`).join(' | ')}` : ''
        ].filter(Boolean).join('\n');
        const result = await model.generateContent(`You are a concise, helpful study assistant inside a live StudentHub classroom.\nContext:\n${context}\n\nStudent Question: ${question}`);
        const answer = result?.response?.text?.()?.trim();
        if (answer) return res.json({ answer, source: 'gemini' });
      } catch {
        // Fall back to grounded context response below
      }
    }

    const contextSummary = [
      `In "${classroom.title}"${classroom.subject ? ` (${classroom.subject})` : ''}:`,
      classroom.description ? `Overview — ${classroom.description}` : null,
      materials.length ? `Shared resources: ${materials.map(m => m.title).join(', ')}.` : 'No resources uploaded yet.',
      qaList.length ? `${qaList.length} Q&A question(s) posted (${qaList.filter(q => q.is_answered).length} answered).` : null
    ].filter(Boolean).join(' ');

    res.json({
      answer: `${contextSummary} Note: Configure GEMINI_API_KEY on the backend to enable live generative Q&A answers for "${question}".`,
      source: 'context'
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/translate-transcript - Access-controlled transcript translation
router.post('/:id/translate-transcript', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    const allowed = await canUserAccessClassroom(classroom, req.user);
    if (!allowed) return res.status(403).json({ message: 'Unauthorized' });

    const lang = typeof req.body.lang === 'string' ? req.body.lang.trim().toLowerCase().slice(0, 16) : '';
    if (!lang) return res.status(400).json({ message: 'Language required' });
    if (!classroom.transcript_text || !classroom.transcript_text.trim()) {
      return res.status(400).json({ message: 'No session transcript available to translate' });
    }

    const existing = classroom.translated_transcripts?.get?.(lang);
    if (existing) {
      return res.json({ transcript: existing });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ message: 'Transcript translation service is not configured (GEMINI_API_KEY missing).' });
    }

    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const result = await model.generateContent(
      `Translate the following classroom transcript accurately into language code "${lang}". Preserve timestamps if present and output only the translated text:\n\n${classroom.transcript_text.slice(0, 12000)}`
    );
    const translated = result?.response?.text?.()?.trim();
    if (!translated) {
      return res.status(502).json({ message: 'Translation provider returned empty output' });
    }

    classroom.translated_transcripts.set(lang, translated);
    await classroom.save();

    res.json({ transcript: translated });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/save-template - Save class as free template
router.post('/:id/save-template', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const VirtualClassroomTemplate = require('../models/VirtualClassroomTemplate');
    const newTemplate = new VirtualClassroomTemplate({
      host_id: req.user.id,
      title: classroom.title + " (Template)",
      subject: classroom.subject,
      description: classroom.description,
      duration_minutes: classroom.duration_minutes,
      max_participants: classroom.max_participants,
      visibility: classroom.visibility,
      type: classroom.type,
      is_paid: false,
      price: 0,
      is_global: false
    });
    const saved = await newTemplate.save();
    res.json(saved);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/classrooms/:id - Edit a classroom (Host/Co-Host only, strict allowlist)
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const { title, subject, description, scheduled_at, duration_minutes, max_participants, visibility, type, language, tags, external_video_url, status } = req.body;
    if (typeof title === 'string' && title.trim()) classroom.title = title.trim().slice(0, 200);
    if (typeof subject === 'string') classroom.subject = subject.trim().slice(0, 100);
    if (typeof description === 'string') classroom.description = description.trim().slice(0, 2000);
    if (scheduled_at) {
      const dt = new Date(scheduled_at);
      if (Number.isNaN(dt.getTime())) return res.status(400).json({ message: 'Invalid scheduled_at date' });
      classroom.scheduled_at = dt;
    }
    if (duration_minutes !== undefined) classroom.duration_minutes = Math.min(480, Math.max(5, Number(duration_minutes) || 60));
    if (max_participants !== undefined) classroom.max_participants = Math.min(500, Math.max(1, Number(max_participants) || 50));
    if (['public', 'unlisted', 'invite-only'].includes(visibility)) classroom.visibility = visibility;
    if (['interactive', 'webinar'].includes(type)) classroom.type = type;
    if (typeof language === 'string') classroom.language = language.trim().slice(0, 50);
    if (Array.isArray(tags)) classroom.tags = tags.slice(0, 15).map(t => String(t).trim()).filter(Boolean);
    if (external_video_url !== undefined) {
      const cleanUrl = external_video_url ? String(external_video_url).trim() : null;
      if (cleanUrl && !isSafeHttpUrl(cleanUrl)) return res.status(400).json({ message: 'Invalid external URL' });
      classroom.external_video_url = cleanUrl;
    }
    if (['draft', 'scheduled', 'live', 'completed', 'cancelled'].includes(status)) classroom.status = status;

    classroom.is_paid = false;
    classroom.price = 0;

    await classroom.save();
    res.json(classroom);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/classrooms/:id/cancel - Cancel a classroom (Host only)
router.patch('/:id/cancel', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (classroom.host_id.toString() !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ message: 'Not authorized' });

    classroom.status = 'cancelled';
    await classroom.save();
    res.json(classroom);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/classrooms/:id/recording - Add recording URL (Host/Co-Host only)
router.patch('/:id/recording', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (!isPrivilegedHost(classroom, req.user)) return res.status(403).json({ message: 'Not authorized' });

    const recUrl = typeof req.body.recording_url === 'string' ? req.body.recording_url.trim() : '';
    if (!isSafeHttpUrl(recUrl)) {
      return res.status(400).json({ message: 'Valid http(s) recording URL is required' });
    }

    classroom.recording_url = recUrl;
    await classroom.save();
    res.json(classroom);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/classrooms/:id/reminders - Toggle reminders (Participant only)
router.patch('/:id/reminders', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const participant = await ClassroomParticipant.findOne({ classroom_id: req.params.id, user_id: req.user.id });
    if (!participant || participant.status === 'left') return res.status(400).json({ message: 'Not joined' });

    participant.reminders_opt_in = !participant.reminders_opt_in;
    await participant.save();
    res.json({ message: 'Reminders updated', reminders_opt_in: participant.reminders_opt_in });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/rating - Submit rating (Participant only)
router.post('/:id/rating', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const participant = await ClassroomParticipant.findOne({ classroom_id: req.params.id, user_id: req.user.id });
    if (!participant) return res.status(400).json({ message: 'Not joined' });

    const rating = Number(req.body.rating);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5' });
    }
    const feedback = typeof req.body.feedback === 'string' ? req.body.feedback.trim().slice(0, 1000) : null;

    const isNewRating = participant.rating == null;
    participant.rating = rating;
    participant.feedback = feedback;
    if (typeof req.body.technical_issue === 'boolean') {
      participant.technical_issue = req.body.technical_issue;
    }
    if (typeof req.body.technical_issue_details === 'string') {
      participant.technical_issue_details = req.body.technical_issue_details.trim().slice(0, 500);
    }
    await participant.save();

    try {
      const { awardBadge } = require('../utils/gamification');
      await awardBadge(req.user.id, 'first_feedback_left', 'Feedback Provider');
    } catch {}

    const classroom = await VirtualClassroom.findById(req.params.id);
    if (classroom) {
      if (isNewRating) {
        const total = classroom.rating_avg * classroom.rating_count;
        classroom.rating_count += 1;
        classroom.rating_avg = (total + rating) / classroom.rating_count;
      } else {
        const allRatings = await ClassroomParticipant.find({ classroom_id: classroom._id, rating: { $ne: null } });
        const sum = allRatings.reduce((acc, p) => acc + p.rating, 0);
        classroom.rating_count = allRatings.length;
        classroom.rating_avg = allRatings.length > 0 ? sum / allRatings.length : 0;
      }
      await classroom.save();
    }

    res.json({ message: 'Rating submitted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/materials - Add material
router.post('/:id/materials', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (classroom.host_id.toString() !== req.user.id && (!classroom.co_hosts || !classroom.co_hosts.some(id => id.toString() === req.user.id))) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const { title, url, type } = req.body;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return res.status(400).json({ message: 'Invalid URL protocol' });
    } catch (e) {
      return res.status(400).json({ message: 'Invalid URL' });
    }
    classroom.materials = classroom.materials || [];
    classroom.materials.push({ title, url, type });
    await classroom.save();
    if (req.io) req.io.to(`classroom_${classroom._id}`).emit('materials_updated', classroom.materials);
    res.json(classroom.materials);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/announcements - Add announcement
router.post('/:id/announcements', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    if (classroom.host_id.toString() !== req.user.id && (!classroom.co_hosts || !classroom.co_hosts.some(id => id.toString() === req.user.id))) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const { message } = req.body;
    classroom.announcements = classroom.announcements || [];
    classroom.announcements.push({ message, created_at: new Date() });
    await classroom.save();
    
    if (req.io) req.io.to(`classroom_${classroom._id}`).emit('new_announcement', { message, created_at: new Date() });
    
    const participants = await ClassroomParticipant.find({ classroom_id: classroom._id, status: { $in: ['registered', 'attending'] } });
    const notifications = participants.map(p => ({
      userId: p.user_id,
      type: 'classroom_announcement',
      message: `New announcement in ${classroom.title}: ${message}`,
      relatedLiveSession: classroom._id
    }));
    if (notifications.length > 0) {
      const Notification = require('../models/Notification');
      await Notification.insertMany(notifications);
    }
    
    res.json(classroom.announcements);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/attend - Mark attendance
router.post('/:id/attend', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    const participant = await ClassroomParticipant.findOne({ classroom_id: req.params.id, user_id: req.user.id });
    if (!participant) return res.status(400).json({ message: 'Not joined' });
    if (!participant.joined_live_at) {
      participant.joined_live_at = new Date();
      participant.status = 'attending';
      await participant.save();
    }
    res.json(participant);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/classrooms/:id/my-data - Scrub user data
router.delete('/:id/my-data', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const participant = await ClassroomParticipant.findOne({ classroom_id: req.params.id, user_id: req.user.id });
    if (!participant) return res.status(404).json({ message: 'Participant not found' });

    participant.feedback = null;
    participant.technical_issue = false;
    participant.technical_issue_details = null;
    await participant.save();

    await ClassroomMessage.deleteMany({ classroom_id: req.params.id, user_id: req.user.id });

    const AuditLog = require('../models/AuditLog');
    await AuditLog.create({
      actor_id: req.user.id,
      action: 'classroom_data_scrubbed',
      entity_type: 'VirtualClassroom',
      entity_id: req.params.id
    });

    res.json({ message: 'Your personal data for this class has been scrubbed.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});


// POST /api/classrooms/verify-host - Request Host Verification
router.post('/verify-host', authMiddleware, actionRateLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.host_verification_status === 'verified') {
      return res.status(400).json({ message: 'Already verified' });
    }

    if (user.host_verification_status === 'pending') {
      return res.status(400).json({ message: 'Verification already pending' });
    }

    const proof = typeof req.body.proof === 'string' ? req.body.proof.trim() : '';
    if (!proof || !isSafeHttpUrl(proof)) {
      return res.status(400).json({ message: 'A valid https:// or http:// proof link is required' });
    }

    user.host_verification_proof = proof;
    user.host_verification_status = 'pending';
    user.is_verified_host = false;
    await user.save();

    res.json({ message: 'Host verification request submitted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/feature - Admin feature class
router.post('/:id/feature', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid classroom ID' });
    const user = await User.findById(req.user.id);
    if (!user || (user.role !== 'admin' && user.adminRole !== 'super')) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    classroom.is_featured = !classroom.is_featured;
    await classroom.save();

    res.json({ message: 'Classroom feature status updated', is_featured: classroom.is_featured });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});


// GET /api/classrooms/:id/study-partners - Find cross-class matching
router.get('/:id/study-partners', authMiddleware, async (req, res) => {
  try {
    // 1. Get all participants in current class
    const currentClassParticipants = await ClassroomParticipant.find({ 
      classroom_id: req.params.id, 
      status: { $in: ['registered', 'attending'] },
      user_id: { $ne: req.user.id } // Exclude self
    });
    
    if (currentClassParticipants.length === 0) {
      return res.json([]); // No partners found
    }
    
    const candidateIds = currentClassParticipants.map(p => p.user_id);
    
    // 2. Find how many OTHER classes the current user and candidates have shared
    // Get current user's classes
    const myParticipations = await ClassroomParticipant.find({ user_id: req.user.id });
    const myClassIds = myParticipations.map(p => p.classroom_id.toString()).filter(id => id !== req.params.id);
    
    // Get candidates' classes in the intersection
    const candidateParticipations = await ClassroomParticipant.find({
      user_id: { $in: candidateIds },
      classroom_id: { $in: myClassIds }
    });
    
    // Calculate overlap count
    const overlapMap = {};
    candidateIds.forEach(id => overlapMap[id.toString()] = 0);
    
    // Get current classroom details for prerequisites
    const VirtualClassroom = require('../models/VirtualClassroom');
    const currentClass = await VirtualClassroom.findById(req.params.id);
    const prereqs = (currentClass.prerequisite_classes || []).map(id => id.toString());
    
    // Check if candidates share prerequisites or learning paths
    const ClassroomLearningPath = require('../models/ClassroomLearningPath');
    const paths = await ClassroomLearningPath.find({ classes: req.params.id });
    const pathIds = paths.map(p => p._id.toString());
    
    // Weight calculation
    // +1 for any shared past class
    // +3 for shared prerequisite class
    // +2 for being in the same learning path (assumed if they took a past class that is also in the same path)
    
    for (const p of candidateParticipations) {
      const uId = p.user_id.toString();
      const cId = p.classroom_id.toString();
      
      let weight = 1; // Base overlap
      if (prereqs.includes(cId)) {
        weight += 3; // Shared prerequisite
      }
      
      // Check if shared class belongs to same learning path
      const sharedClassPaths = await ClassroomLearningPath.find({ classes: cId });
      const sharedPathIds = sharedClassPaths.map(p => p._id.toString());
      const sharesPath = sharedPathIds.some(sp => pathIds.includes(sp));
      if (sharesPath) {
        weight += 2; // Progressing in same learning path
      }
      
      overlapMap[uId] += weight;
    }
    
    // Convert to array and sort
    const matches = Object.keys(overlapMap)
      .map(userId => ({ userId, overlap: overlapMap[userId] }))
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, 5); // Top 5
      
    // Populate user info
    const User = require('../models/User');
    const populatedMatches = await Promise.all(matches.map(async m => {
      const user = await User.findById(m.userId).select('full_name email skills bio avatar_url');
      return { ...m, user };
    }));
    
    res.json(populatedMatches);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/classrooms/:id/alternatives - Get similar active classes
router.get('/:id/alternatives', authMiddleware, async (req, res) => {
  try {
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });
    
    const alternatives = await VirtualClassroom.find({
      _id: { $ne: classroom._id },
      subject: classroom.subject,
      status: 'scheduled',
      visibility: 'public',
      $expr: { $lt: ['$participant_count', '$max_participants'] }
    }).limit(3).populate('host_id', 'first_name last_name avatar is_verified_host');
    
    res.json(alternatives);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/classrooms/:id/feedback/:participantId/respond - Host responds to feedback
router.post('/:id/feedback/:participantId/respond', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.participantId)) {
      return res.status(400).json({ message: 'Invalid identifier' });
    }
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });

    if (!isPrivilegedHost(classroom, req.user)) {
      return res.status(403).json({ message: 'Only host can respond to feedback' });
    }

    const participant = await ClassroomParticipant.findById(req.params.participantId);
    if (!participant || participant.classroom_id.toString() !== req.params.id) {
      return res.status(404).json({ message: 'Participant not found' });
    }

    const responseText = typeof req.body.response === 'string' ? req.body.response.trim().slice(0, 1000) : '';
    if (!responseText) return res.status(400).json({ message: 'Response text is required' });

    participant.host_response = responseText;
    participant.host_responded_at = new Date();
    await participant.save();

    res.json({ message: 'Response added', participant });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Shared security & sanitation helpers (function declarations are hoisted)
function escapeRegexInput(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isValidId(id) {
  const mongoose = require('mongoose');
  return Boolean(id) && mongoose.Types.ObjectId.isValid(String(id));
}

function isSafeHttpUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isPrivilegedHost(classroom, user) {
  if (!classroom || !user) return false;
  const uid = String(user.id || '');
  const hostId = classroom.host_id?._id ? classroom.host_id._id.toString() : classroom.host_id?.toString();
  const isCoHost = Array.isArray(classroom.co_hosts) && classroom.co_hosts.some(id => id.toString() === uid);
  return hostId === uid || isCoHost || user.role === 'admin';
}

async function canUserAccessClassroom(classroom, user, suppliedJoinCode) {
  if (!classroom) return false;
  if (user && isPrivilegedHost(classroom, user)) return true;
  if (user) {
    const enrolled = await ClassroomParticipant.exists({
      classroom_id: classroom._id,
      user_id: user.id,
      status: { $in: ['registered', 'attending'] }
    });
    if (enrolled) return true;
  }
  if (classroom.visibility === 'public' || classroom.visibility === 'unlisted') return true;
  if (classroom.visibility === 'invite-only' && suppliedJoinCode) {
    return String(suppliedJoinCode).trim().toUpperCase() === String(classroom.join_code || '').trim().toUpperCase();
  }
  return false;
}

function sanitizeClassroomForClient(classroom, exposeJoinCode = false) {
  const obj = typeof classroom.toObject === 'function' ? classroom.toObject() : { ...classroom };
  obj.is_paid = false;
  obj.price = 0;
  delete obj.discount_codes;
  if (!exposeJoinCode && obj.visibility === 'invite-only') {
    delete obj.join_code;
  }
  return obj;
}

module.exports = router;
