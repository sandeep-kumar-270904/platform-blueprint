const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const PreparationPlan = require('../models/PreparationPlan');
const PlacementResource = require('../models/PlacementResource');
const StudyGroup = require('../models/StudyGroup');
const Community = require('../models/Community');
const VirtualClassroom = require('../models/VirtualClassroom');

const DEFAULT_CATEGORIES = [
  'DSA',
  'Programming Fundamentals',
  'Java',
  'SQL and DBMS',
  'Operating Systems',
  'Computer Networks',
  'OOP',
  'Web Development',
  'System Design Fundamentals',
  'Aptitude',
  'Logical Reasoning',
  'Verbal Ability',
  'Technical Interviews',
  'HR Interviews',
  'Resume Preparation'
];

// GET /api/preparation-plans/categories - Configurable preparation categories + integrated practice hubs
router.get('/categories', authMiddleware, async (req, res) => {
  try {
    const customCategories = await PreparationPlan.distinct('category', { userId: req.user.id });
    const categories = Array.from(new Set([...DEFAULT_CATEGORIES, ...customCategories.filter(Boolean)]));

    const [resources, studyGroups, communities, classrooms] = await Promise.all([
      PlacementResource.find({ isPublic: true }).sort({ createdAt: -1 }).limit(12).select('title category fileUrl description').lean(),
      StudyGroup.find({ memberships: { $elemMatch: { user: req.user.id, status: 'active' } } }).limit(8).select('name category').lean(),
      Community.find({ visibility: 'public' }).sort({ memberCount: -1 }).limit(8).select('name slug category').lean(),
      VirtualClassroom.find({ status: { $in: ['scheduled', 'live'] } }).sort({ scheduled_at: 1 }).limit(6).select('title subject scheduled_at status').lean()
    ]);

    res.json({
      categories,
      integrations: {
        resources,
        studyGroups,
        communities,
        classrooms
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load preparation catalog', error: err.message });
  }
});

// GET /api/preparation-plans - List user's preparation plans
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { category, status } = req.query;
    const filter = { userId: req.user.id };
    if (category && category !== 'all') filter.category = String(category);
    if (status && status !== 'all') filter.status = String(status);

    const plans = await PreparationPlan.find(filter)
      .populate('linkedStudyGroupId', 'name')
      .populate('linkedCommunityId', 'name slug')
      .populate('linkedClassroomId', 'title')
      .sort({ updatedAt: -1 })
      .lean();

    res.json({ plans });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load preparation plans', error: err.message });
  }
});

// POST /api/preparation-plans - Create a preparation plan
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      title,
      category = 'DSA',
      description = '',
      studyGoal = '',
      targetDate,
      notes = '',
      practiceLinks = [],
      tasks = [],
      linkedStudyGroupId,
      linkedCommunityId,
      linkedClassroomId
    } = req.body || {};

    if (!title?.trim()) {
      return res.status(400).json({ message: 'Preparation plan title is required.' });
    }

    const plan = await PreparationPlan.create({
      userId: req.user.id,
      title: String(title).trim(),
      category: String(category || 'DSA').trim(),
      description: String(description || '').trim(),
      studyGoal: String(studyGoal || '').trim(),
      targetDate: targetDate ? new Date(targetDate) : undefined,
      notes: String(notes || '').trim(),
      practiceLinks: Array.isArray(practiceLinks) ? practiceLinks : [],
      tasks: Array.isArray(tasks)
        ? tasks.filter((t) => t?.title?.trim()).map((t) => ({
            title: String(t.title).trim(),
            completed: Boolean(t.completed),
            dueDate: t.dueDate ? new Date(t.dueDate) : undefined,
            resourceLink: t.resourceLink || '',
            notes: t.notes || ''
          }))
        : [],
      linkedStudyGroupId: mongoose.Types.ObjectId.isValid(linkedStudyGroupId) ? linkedStudyGroupId : null,
      linkedCommunityId: mongoose.Types.ObjectId.isValid(linkedCommunityId) ? linkedCommunityId : null,
      linkedClassroomId: mongoose.Types.ObjectId.isValid(linkedClassroomId) ? linkedClassroomId : null
    });

    res.status(201).json({ plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create preparation plan', error: err.message });
  }
});

// PATCH /api/preparation-plans/:id - Update plan, notes, study goal, or status
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid plan ID' });
    }
    const plan = await PreparationPlan.findOne({ _id: req.params.id, userId: req.user.id });
    if (!plan) return res.status(404).json({ message: 'Preparation plan not found' });

    const body = req.body || {};
    for (const f of ['title', 'category', 'description', 'studyGoal', 'notes', 'status']) {
      if (body[f] !== undefined) plan[f] = body[f];
    }
    if (body.targetDate !== undefined) plan.targetDate = body.targetDate ? new Date(body.targetDate) : undefined;
    if (Array.isArray(body.tasks)) plan.tasks = body.tasks;
    if (Array.isArray(body.practiceLinks)) plan.practiceLinks = body.practiceLinks;
    if (Array.isArray(body.savedResourceIds)) plan.savedResourceIds = body.savedResourceIds;

    await plan.save();
    res.json({ plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update preparation plan', error: err.message });
  }
});

// PATCH /api/preparation-plans/:id/tasks/:taskId/toggle - Toggle checklist task
router.patch('/:id/tasks/:taskId/toggle', authMiddleware, async (req, res) => {
  try {
    const plan = await PreparationPlan.findOne({ _id: req.params.id, userId: req.user.id });
    if (!plan) return res.status(404).json({ message: 'Preparation plan not found' });

    const task = plan.tasks.id(req.params.taskId);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date() : undefined;
    await plan.save();

    res.json({ plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed to toggle task', error: err.message });
  }
});

// POST /api/preparation-plans/:id/tasks - Add task to plan
router.post('/:id/tasks', authMiddleware, async (req, res) => {
  try {
    const plan = await PreparationPlan.findOne({ _id: req.params.id, userId: req.user.id });
    if (!plan) return res.status(404).json({ message: 'Preparation plan not found' });

    const { title, dueDate, resourceLink, notes } = req.body || {};
    if (!title?.trim()) return res.status(400).json({ message: 'Task title is required' });

    plan.tasks.push({
      title: String(title).trim(),
      completed: false,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      resourceLink: resourceLink || '',
      notes: notes || ''
    });
    await plan.save();
    res.status(201).json({ plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add task', error: err.message });
  }
});

// DELETE /api/preparation-plans/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const deleted = await PreparationPlan.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!deleted) return res.status(404).json({ message: 'Preparation plan not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete preparation plan', error: err.message });
  }
});

module.exports = router;
