const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const Subject = require('../models/Subject');
const WorkspaceNote = require('../models/WorkspaceNote');
const WorkspaceResource = require('../models/WorkspaceResource');
const StudyGoal = require('../models/StudyGoal');
const AcademicTask = require('../models/AcademicTask');
const StudyGroup = require('../models/StudyGroup');
const { buildSafeRegex } = require('../utils/regexSafety');

function formatSubjectWithProgress(sub) {
  const topics = Array.isArray(sub.topics) ? sub.topics : [];
  const completedCount = topics.filter((t) => t.status === 'completed').length;
  const inProgressCount = topics.filter((t) => t.status === 'in_progress').length;
  const pendingCount = topics.filter((t) => t.status === 'pending').length;
  const calculatedPercent = topics.length > 0 ? Math.round((completedCount / topics.length) * 100) : 0;

  return {
    ...sub,
    progressSummary: {
      totalTopics: topics.length,
      completedTopics: completedCount,
      inProgressTopics: inProgressCount,
      pendingTopics: pendingCount,
      calculatedPercent,
      manualProgressOverride: typeof sub.manualProgressOverride === 'number' ? sub.manualProgressOverride : null,
      progressSource: typeof sub.manualProgressOverride === 'number' ? 'user_entered' : 'calculated',
    },
  };
}

// GET /api/subjects - List authenticated user's subjects/courses
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { archived = 'false', semester = '', courseType = '', search = '' } = req.query;
    const filter = {
      userId: req.user.id,
      isArchived: archived === 'true',
    };

    if (semester && semester !== 'all') filter.semester = String(semester).trim();
    if (courseType && courseType !== 'all') filter.courseType = String(courseType).trim();
    if (search && String(search).trim()) {
      const rx = buildSafeRegex(String(search).trim().slice(0, 80), 'i');
      filter.$or = [{ name: { $regex: rx } }, { code: { $regex: rx } }, { description: { $regex: rx } }];
    }

    const docs = await Subject.find(filter)
      .populate('studyGroupIds', 'name category privacy')
      .sort({ lastAccessedAt: -1, updatedAt: -1 })
      .lean();

    const semesters = [...new Set(docs.map((d) => d.semester).filter(Boolean))].sort();
    res.json({
      subjects: docs.map(formatSubjectWithProgress),
      semesters,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load subjects', error: err.message });
  }
});

// POST /api/subjects - Create a subject or personal course
router.post('/', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return res.status(400).json({ message: 'Subject name is required.' });

    const topics = Array.isArray(body.topics)
      ? body.topics
          .filter((t) => t && String(t.title || '').trim())
          .map((t, idx) => ({
            title: String(t.title).trim(),
            chapter: String(t.chapter || '').trim(),
            description: String(t.description || '').trim(),
            status: ['pending', 'in_progress', 'completed'].includes(t.status) ? t.status : 'pending',
            order: typeof t.order === 'number' ? t.order : idx + 1,
            completedAt: t.status === 'completed' ? new Date() : null,
          }))
      : [];

    const validGroupIds = Array.isArray(body.studyGroupIds)
      ? body.studyGroupIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];

    const created = await Subject.create({
      userId: req.user.id,
      name,
      code: String(body.code || '').trim(),
      semester: String(body.semester || '').trim(),
      courseType: ['academic', 'personal', 'independent'].includes(body.courseType) ? body.courseType : 'academic',
      instructor: String(body.instructor || '').trim(),
      credits: body.credits !== undefined && body.credits !== '' && body.credits !== null ? Number(body.credits) : null,
      description: String(body.description || '').trim(),
      accentColor: String(body.accentColor || '#2563eb').trim(),
      topics,
      studyGroupIds: validGroupIds,
    });

    res.status(201).json({ subject: formatSubjectWithProgress(created.toObject()) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create subject', error: err.message });
  }
});

// GET /api/subjects/:id - Subject detail with linked notes, resources, goals, tasks & groups
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid subject ID' });
    }
    const sub = await Subject.findById(req.params.id)
      .populate('studyGroupIds', 'name category description privacy');
    if (!sub) return res.status(404).json({ message: 'Subject not found' });
    if (String(sub.userId) !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized access to private subject' });
    }

    sub.lastAccessedAt = new Date();
    await sub.save();

    const [notes, resources, goals, tasks, suggestedGroups] = await Promise.all([
      WorkspaceNote.find({ ownerId: req.user.id, subjectId: sub._id, isArchived: false })
        .sort({ isPinned: -1, lastEditedAt: -1 })
        .select('title folder tags topicId isPinned isBookmarked lastEditedAt revision')
        .lean(),
      WorkspaceResource.find({ userId: req.user.id, subjectId: sub._id })
        .populate('learningResourceId', 'title thumbnailUrl duration youtubeId')
        .sort({ updatedAt: -1 })
        .lean(),
      StudyGoal.find({ userId: req.user.id, subjectId: sub._id, status: { $ne: 'archived' } })
        .sort({ targetDate: 1 })
        .lean(),
      AcademicTask.find({ userId: req.user.id, subjectId: sub._id, isArchived: false })
        .sort({ dueAt: 1 })
        .lean(),
      StudyGroup.find({
        $or: [
          { memberships: { $elemMatch: { user: req.user.id, status: 'active' } } },
          ...(sub.name ? [{ category: buildSafeRegex(sub.name.slice(0, 40), 'i') }] : []),
        ],
      })
        .select('name category privacy')
        .limit(6)
        .lean(),
    ]);

    res.json({
      subject: formatSubjectWithProgress(sub.toObject()),
      notes,
      resources,
      goals,
      tasks,
      suggestedGroups,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load subject workspace', error: err.message });
  }
});

// PUT /api/subjects/:id - Update subject details, manual progress override, or archive state
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid subject ID' });
    }
    const sub = await Subject.findById(req.params.id);
    if (!sub) return res.status(404).json({ message: 'Subject not found' });
    if (String(sub.userId) !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    const body = req.body || {};
    for (const key of ['name', 'code', 'semester', 'courseType', 'instructor', 'description', 'accentColor']) {
      if (body[key] !== undefined) sub[key] = body[key];
    }
    if (body.credits !== undefined) {
      sub.credits = body.credits === '' || body.credits === null ? null : Number(body.credits);
    }
    if (body.manualProgressOverride !== undefined) {
      sub.manualProgressOverride =
        body.manualProgressOverride === '' || body.manualProgressOverride === null
          ? null
          : Math.min(100, Math.max(0, Number(body.manualProgressOverride)));
    }
    if (Array.isArray(body.studyGroupIds)) {
      sub.studyGroupIds = body.studyGroupIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    }
    if (typeof body.isArchived === 'boolean') {
      sub.isArchived = body.isArchived;
      sub.archivedAt = body.isArchived ? new Date() : null;
    }

    await sub.save();
    await sub.populate('studyGroupIds', 'name category privacy');
    res.json({ subject: formatSubjectWithProgress(sub.toObject()) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update subject', error: err.message });
  }
});

// POST /api/subjects/:id/topics - Add a topic or chapter
router.post('/:id/topics', authMiddleware, async (req, res) => {
  try {
    const sub = await Subject.findOne({ _id: req.params.id, userId: req.user.id });
    if (!sub) return res.status(404).json({ message: 'Subject not found' });

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Topic title is required.' });

    sub.topics.push({
      title,
      chapter: String(req.body?.chapter || '').trim(),
      description: String(req.body?.description || '').trim(),
      status: ['pending', 'in_progress', 'completed'].includes(req.body?.status) ? req.body.status : 'pending',
      order: sub.topics.length + 1,
      completedAt: req.body?.status === 'completed' ? new Date() : null,
    });
    await sub.save();
    res.status(201).json({ subject: formatSubjectWithProgress(sub.toObject()) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add topic', error: err.message });
  }
});

// PATCH /api/subjects/:id/topics/:topicId - Update topic status or details
router.patch('/:id/topics/:topicId', authMiddleware, async (req, res) => {
  try {
    const sub = await Subject.findOne({ _id: req.params.id, userId: req.user.id });
    if (!sub) return res.status(404).json({ message: 'Subject not found' });

    const topic = sub.topics.id(req.params.topicId);
    if (!topic) return res.status(404).json({ message: 'Topic not found' });

    if (typeof req.body?.title === 'string' && req.body.title.trim()) topic.title = req.body.title.trim();
    if (typeof req.body?.chapter === 'string') topic.chapter = req.body.chapter.trim();
    if (typeof req.body?.description === 'string') topic.description = req.body.description.trim();
    if (['pending', 'in_progress', 'completed'].includes(req.body?.status)) {
      topic.status = req.body.status;
      topic.completedAt = req.body.status === 'completed' ? new Date() : null;
    }

    await sub.save();
    res.json({ subject: formatSubjectWithProgress(sub.toObject()) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update topic', error: err.message });
  }
});

// DELETE /api/subjects/:id/topics/:topicId
router.delete('/:id/topics/:topicId', authMiddleware, async (req, res) => {
  try {
    const sub = await Subject.findOne({ _id: req.params.id, userId: req.user.id });
    if (!sub) return res.status(404).json({ message: 'Subject not found' });

    sub.topics.pull({ _id: req.params.topicId });
    await sub.save();
    res.json({ subject: formatSubjectWithProgress(sub.toObject()) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to remove topic', error: err.message });
  }
});

// DELETE /api/subjects/:id - Archive (default) or permanently delete
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const sub = await Subject.findOne({ _id: req.params.id, userId: req.user.id });
    if (!sub) return res.status(404).json({ message: 'Subject not found' });

    if (req.query.mode === 'permanent') {
      await Subject.deleteOne({ _id: sub._id });
      return res.json({ deleted: true });
    }
    sub.isArchived = true;
    sub.archivedAt = new Date();
    await sub.save();
    res.json({ archived: true, subject: formatSubjectWithProgress(sub.toObject()) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to archive subject', error: err.message });
  }
});

module.exports = router;
