const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const StudyGoal = require('../models/StudyGoal');
const StudySessionLog = require('../models/StudySessionLog');
const PersonalReminder = require('../models/PersonalReminder');
const notificationService = require('../services/notificationService');

async function syncTaskReminder(userId, task, goalTitle) {
  const targetDate = task.dueAt || task.scheduledDate;
  if (!targetDate) {
    if (task.reminderId) {
      await PersonalReminder.deleteOne({ _id: task.reminderId, userId }).catch(() => {});
      task.reminderId = null;
    }
    return;
  }

  const reminderPayload = {
    userId,
    title: `Study Task: ${task.title}`,
    description: goalTitle ? `Goal: ${goalTitle}` : '',
    category: 'study_session',
    dueAt: new Date(targetDate),
    isCompleted: task.status === 'completed',
    completedAt: task.status === 'completed' ? new Date() : null,
    linkedEntity: { kind: 'study_task', entityId: task._id },
  };

  if (task.reminderId) {
    await PersonalReminder.findOneAndUpdate(
      { _id: task.reminderId, userId },
      { $set: reminderPayload }
    ).catch(() => {});
  } else {
    const rem = await PersonalReminder.create(reminderPayload);
    task.reminderId = rem._id;
  }
}

// GET /api/study-planner - List study goals & flattened contextual tasks (today, week, upcoming, completed)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { view = 'all', subjectId = '', goalId = '' } = req.query;
    const goalFilter = { userId: req.user.id, status: { $ne: 'archived' } };
    if (subjectId && mongoose.Types.ObjectId.isValid(String(subjectId))) {
      goalFilter.subjectId = String(subjectId);
    }
    if (goalId && mongoose.Types.ObjectId.isValid(String(goalId))) {
      goalFilter._id = String(goalId);
    }

    const goals = await StudyGoal.find(goalFilter)
      .populate('subjectId', 'name code accentColor')
      .sort({ targetDate: 1, updatedAt: -1 })
      .lean();

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1);
    const endOfWeek = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);

    const allTasks = [];
    for (const g of goals) {
      const total = (g.tasks || []).length;
      const completed = (g.tasks || []).filter((t) => t.status === 'completed').length;
      g.progressSummary = {
        totalTasks: total,
        completedTasks: completed,
        calculatedPercent: total > 0 ? Math.round((completed / total) * 100) : 0,
      };

      for (const t of g.tasks || []) {
        const refDate = t.scheduledDate || t.dueAt || g.targetDate;
        const entry = {
          ...t,
          goalId: g._id,
          goalTitle: g.title,
          planPeriod: g.planPeriod,
          subject: g.subjectId || null,
          effectiveDate: refDate || null,
        };

        if (view === 'completed' && t.status !== 'completed') continue;
        if (view === 'today') {
          if (t.status === 'completed') continue;
          if (!refDate || new Date(refDate) < startOfToday || new Date(refDate) > endOfToday) continue;
        }
        if (view === 'week') {
          if (t.status === 'completed') continue;
          if (!refDate || new Date(refDate) < startOfToday || new Date(refDate) > endOfWeek) continue;
        }
        if (view === 'upcoming') {
          if (t.status === 'completed') continue;
          if (!refDate || new Date(refDate) < startOfToday) continue;
        }
        allTasks.push(entry);
      }
    }

    allTasks.sort((a, b) => new Date(a.effectiveDate || 8640000000000000) - new Date(b.effectiveDate || 8640000000000000));

    res.json({ goals, tasks: allTasks });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load study planner', error: err.message });
  }
});

// POST /api/study-planner/goals - Create a study plan / learning goal
router.post('/goals', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Learning goal title is required.' });

    const goal = new StudyGoal({
      userId: req.user.id,
      title,
      description: String(body.description || '').trim(),
      subjectId: mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null,
      planPeriod: ['daily', 'weekly', 'custom'].includes(body.planPeriod) ? body.planPeriod : 'weekly',
      priority: ['low', 'medium', 'high'].includes(body.priority) ? body.priority : 'medium',
      targetDate: body.targetDate ? new Date(body.targetDate) : null,
      tasks: [],
    });

    if (Array.isArray(body.tasks)) {
      for (const t of body.tasks) {
        if (!t || !String(t.title || '').trim()) continue;
        goal.tasks.push({
          title: String(t.title).trim(),
          subjectId: goal.subjectId,
          topicTitle: String(t.topicTitle || '').trim(),
          priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : goal.priority,
          status: ['pending', 'in_progress', 'completed'].includes(t.status) ? t.status : 'pending',
          scheduledDate: t.scheduledDate ? new Date(t.scheduledDate) : goal.targetDate,
          dueAt: t.dueAt ? new Date(t.dueAt) : null,
          estimatedMinutes: t.estimatedMinutes ? Number(t.estimatedMinutes) : null,
        });
      }
    }

    for (const task of goal.tasks) {
      await syncTaskReminder(req.user.id, task, goal.title);
    }
    await goal.save();
    await goal.populate('subjectId', 'name code accentColor');

    res.status(201).json({ goal });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create study goal', error: err.message });
  }
});

// PATCH /api/study-planner/goals/:goalId
router.patch('/goals/:goalId', authMiddleware, async (req, res) => {
  try {
    const goal = await StudyGoal.findOne({ _id: req.params.goalId, userId: req.user.id });
    if (!goal) return res.status(404).json({ message: 'Learning goal not found' });

    const body = req.body || {};
    for (const key of ['title', 'description', 'planPeriod', 'priority', 'status']) {
      if (body[key] !== undefined) goal[key] = body[key];
    }
    if (body.targetDate !== undefined) goal.targetDate = body.targetDate ? new Date(body.targetDate) : null;
    if (body.subjectId !== undefined) goal.subjectId = mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null;
    if (goal.status === 'completed' && !goal.completedAt) goal.completedAt = new Date();

    await goal.save();
    res.json({ goal });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update learning goal', error: err.message });
  }
});

// POST /api/study-planner/goals/:goalId/tasks - Add task with duplicate prevention + calendar reminder sync
router.post('/goals/:goalId/tasks', authMiddleware, async (req, res) => {
  try {
    const goal = await StudyGoal.findOne({ _id: req.params.goalId, userId: req.user.id });
    if (!goal) return res.status(404).json({ message: 'Learning goal not found' });

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Study task title is required.' });

    const duplicate = goal.tasks.some(
      (t) => t.status !== 'completed' && t.title.toLowerCase() === title.toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({ message: 'An active study task with this title already exists in this goal.' });
    }

    const newTask = {
      title,
      subjectId: mongoose.Types.ObjectId.isValid(req.body?.subjectId) ? req.body.subjectId : goal.subjectId,
      topicTitle: String(req.body?.topicTitle || '').trim(),
      priority: ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : 'medium',
      status: 'pending',
      scheduledDate: req.body?.scheduledDate ? new Date(req.body.scheduledDate) : new Date(),
      dueAt: req.body?.dueAt ? new Date(req.body.dueAt) : null,
      estimatedMinutes: req.body?.estimatedMinutes ? Number(req.body.estimatedMinutes) : null,
    };

    goal.tasks.push(newTask);
    const addedTask = goal.tasks[goal.tasks.length - 1];
    await syncTaskReminder(req.user.id, addedTask, goal.title);
    await goal.save();
    await goal.populate('subjectId', 'name code accentColor');

    res.status(201).json({ goal, task: addedTask });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add study task', error: err.message });
  }
});

// PATCH /api/study-planner/goals/:goalId/tasks/:taskId - Update, complete, or reschedule study task
router.patch('/goals/:goalId/tasks/:taskId', authMiddleware, async (req, res) => {
  try {
    const goal = await StudyGoal.findOne({ _id: req.params.goalId, userId: req.user.id });
    if (!goal) return res.status(404).json({ message: 'Learning goal not found' });

    const task = goal.tasks.id(req.params.taskId);
    if (!task) return res.status(404).json({ message: 'Study task not found' });

    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim()) task.title = body.title.trim();
    if (typeof body.topicTitle === 'string') task.topicTitle = body.topicTitle.trim();
    if (['low', 'medium', 'high'].includes(body.priority)) task.priority = body.priority;
    if (body.scheduledDate !== undefined) task.scheduledDate = body.scheduledDate ? new Date(body.scheduledDate) : null;
    if (body.dueAt !== undefined) task.dueAt = body.dueAt ? new Date(body.dueAt) : null;
    if (['pending', 'in_progress', 'completed'].includes(body.status)) {
      const wasCompleted = task.status === 'completed';
      task.status = body.status;
      task.completedAt = body.status === 'completed' ? new Date() : null;
      if (!wasCompleted && body.status === 'completed') {
        const allDone = goal.tasks.every((t) => t.status === 'completed');
        if (allDone && goal.status === 'active') {
          goal.status = 'completed';
          goal.completedAt = new Date();
          notificationService.sendNotification({
            userId: req.user.id,
            type: 'learning_goal_updated',
            relatedContentId: goal._id,
            title: 'Learning Goal Completed',
            message: `All study tasks completed for "${goal.title}".`,
            actionUrl: '/learning/planner',
          }).catch(() => {});
        }
      }
    }

    await syncTaskReminder(req.user.id, task, goal.title);
    await goal.save();
    res.json({ goal, task });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update study task', error: err.message });
  }
});

// DELETE /api/study-planner/goals/:goalId
router.delete('/goals/:goalId', authMiddleware, async (req, res) => {
  try {
    const goal = await StudyGoal.findOne({ _id: req.params.goalId, userId: req.user.id });
    if (!goal) return res.status(404).json({ message: 'Learning goal not found' });

    const reminderIds = goal.tasks.map((t) => t.reminderId).filter(Boolean);
    if (reminderIds.length > 0) {
      await PersonalReminder.deleteMany({ _id: { $in: reminderIds }, userId: req.user.id }).catch(() => {});
    }
    await StudyGoal.deleteOne({ _id: goal._id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete goal', error: err.message });
  }
});

// GET /api/study-planner/sessions - List student study session logs
router.get('/sessions', authMiddleware, async (req, res) => {
  try {
    const sessions = await StudySessionLog.find({ userId: req.user.id })
      .populate('subjectId', 'name code accentColor')
      .populate('goalId', 'title')
      .sort({ startedAt: -1 })
      .limit(40)
      .lean();
    res.json({ sessions });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load study sessions', error: err.message });
  }
});

// POST /api/study-planner/sessions - Record a user-entered or timer-recorded study session
router.post('/sessions', authMiddleware, async (req, res) => {
  try {
    const { title, subjectId, goalId, topicName = '', durationMinutes = 25, recordSource = 'user_entered', notes = '' } = req.body || {};
    if (!title?.trim()) return res.status(400).json({ message: 'Session title is required' });

    const safeMinutes = Math.min(720, Math.max(1, Number(durationMinutes) || 25));
    const startedAt = req.body?.startedAt ? new Date(req.body.startedAt) : new Date(Date.now() - safeMinutes * 60000);
    const endedAt = new Date(startedAt.getTime() + safeMinutes * 60000);

    const session = await StudySessionLog.create({
      userId: req.user.id,
      subjectId: mongoose.Types.ObjectId.isValid(subjectId) ? subjectId : null,
      goalId: mongoose.Types.ObjectId.isValid(goalId) ? goalId : null,
      title: title.trim(),
      topicName: String(topicName).trim(),
      startedAt,
      endedAt,
      durationMinutes: safeMinutes,
      recordSource: recordSource === 'auto_recorded' ? 'auto_recorded' : 'user_entered',
      notes: String(notes).trim(),
    });

    await session.populate('subjectId', 'name code accentColor');
    res.status(201).json({ session });
  } catch (err) {
    res.status(500).json({ message: 'Failed to record study session', error: err.message });
  }
});

module.exports = router;
