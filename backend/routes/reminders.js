const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const PersonalReminder = require('../models/PersonalReminder');

const ALLOWED_CATEGORIES = ['assignment', 'exam', 'deadline', 'interview', 'study_session', 'personal', 'event_prep'];
const ALLOWED_RECURRENCE = ['none', 'daily', 'weekly', 'monthly'];

// GET /api/reminders - List authenticated user's personal reminders (strictly private)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const query = { userId: req.user.id };
    if (req.query.status === 'pending') query.isCompleted = false;
    if (req.query.status === 'completed') query.isCompleted = true;
    if (req.query.category && ALLOWED_CATEGORIES.includes(req.query.category)) {
      query.category = req.query.category;
    }
    if (req.query.start || req.query.end) {
      query.dueAt = {};
      if (req.query.start && !Number.isNaN(new Date(req.query.start).getTime())) {
        query.dueAt.$gte = new Date(req.query.start);
      }
      if (req.query.end && !Number.isNaN(new Date(req.query.end).getTime())) {
        query.dueAt.$lte = new Date(req.query.end);
      }
      if (Object.keys(query.dueAt).length === 0) delete query.dueAt;
    }

    const reminders = await PersonalReminder.find(query).sort({ isCompleted: 1, dueAt: 1 }).limit(150).lean();
    res.json({ reminders });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load reminders', error: err.message });
  }
});

// POST /api/reminders - Create a private reminder
router.post('/', authMiddleware, async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 160) {
      return res.status(400).json({ message: 'Reminder title (1-160 chars) is required' });
    }
    const dueAt = new Date(req.body.dueAt);
    if (Number.isNaN(dueAt.getTime())) {
      return res.status(400).json({ message: 'Valid dueAt date/time is required' });
    }

    const category = ALLOWED_CATEGORIES.includes(req.body.category) ? req.body.category : 'personal';
    const recurrence = ALLOWED_RECURRENCE.includes(req.body.recurrence) ? req.body.recurrence : 'none';
    const reminderMinutesBefore = Math.min(10080, Math.max(0, Number(req.body.reminderMinutesBefore ?? 60)));

    let linkedEntity = { kind: null, entityId: null };
    if (
      req.body.linkedEntity &&
      ['event', 'classroom', 'study_group', 'team'].includes(req.body.linkedEntity.kind) &&
      mongoose.Types.ObjectId.isValid(req.body.linkedEntity.entityId)
    ) {
      linkedEntity = {
        kind: req.body.linkedEntity.kind,
        entityId: req.body.linkedEntity.entityId,
      };
    }

    const reminder = new PersonalReminder({
      userId: req.user.id,
      title,
      description: typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 1000) : '',
      category,
      dueAt,
      reminderMinutesBefore,
      recurrence,
      linkedEntity,
    });
    await reminder.save();

    res.status(201).json({ reminder });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create reminder', error: err.message });
  }
});

// PATCH /api/reminders/:id - Edit or toggle completion status (owner only)
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid reminder ID' });
    }
    const reminder = await PersonalReminder.findById(req.params.id);
    if (!reminder) return res.status(404).json({ message: 'Reminder not found' });
    if (reminder.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (typeof req.body.title === 'string') {
      const t = req.body.title.trim();
      if (!t || t.length > 160) return res.status(400).json({ message: 'Valid title required' });
      reminder.title = t;
    }
    if (typeof req.body.description === 'string') {
      reminder.description = req.body.description.trim().slice(0, 1000);
    }
    if (req.body.category && ALLOWED_CATEGORIES.includes(req.body.category)) {
      reminder.category = req.body.category;
    }
    if (req.body.recurrence && ALLOWED_RECURRENCE.includes(req.body.recurrence)) {
      reminder.recurrence = req.body.recurrence;
    }
    if (req.body.dueAt) {
      const d = new Date(req.body.dueAt);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ message: 'Invalid dueAt date' });
      reminder.dueAt = d;
      reminder.notifiedAt = null;
    }
    if (req.body.reminderMinutesBefore !== undefined) {
      reminder.reminderMinutesBefore = Math.min(10080, Math.max(0, Number(req.body.reminderMinutesBefore)));
      reminder.notifiedAt = null;
    }
    if (typeof req.body.isCompleted === 'boolean') {
      reminder.isCompleted = req.body.isCompleted;
      reminder.completedAt = req.body.isCompleted ? new Date() : null;
    }

    await reminder.save();
    res.json({ reminder });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update reminder', error: err.message });
  }
});

// DELETE /api/reminders/:id - Delete private reminder (owner only)
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid reminder ID' });
    }
    const reminder = await PersonalReminder.findById(req.params.id);
    if (!reminder) return res.status(404).json({ message: 'Reminder not found' });
    if (reminder.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await PersonalReminder.deleteOne({ _id: reminder._id });
    res.json({ message: 'Reminder deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete reminder', error: err.message });
  }
});

module.exports = router;
