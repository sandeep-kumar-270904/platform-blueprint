const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const AcademicTask = require('../models/AcademicTask');
const PersonalReminder = require('../models/PersonalReminder');
const UploadedDocument = require('../models/UploadedDocument');
const {
  PRIVATE_UPLOAD_DIR,
  ensureDir,
  sanitizeOriginalFilename,
  buildSafeStorageFilename,
  validateUploadedFileContent,
  checkUserStorageQuota,
  safeUnlink,
} = require('../utils/uploadSecurity');

const taskUploadDir = path.join(PRIVATE_UPLOAD_DIR, 'academic_tasks');
ensureDir(taskUploadDir);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, taskUploadDir),
    filename: (req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname)),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

async function syncAcademicTaskReminder(userId, task) {
  if (!task.dueAt) {
    if (task.reminderId) {
      await PersonalReminder.deleteOne({ _id: task.reminderId, userId }).catch(() => {});
      task.reminderId = null;
    }
    return;
  }

  const isDone = task.status === 'completed' || task.status === 'submitted';
  const category = String(task.taskType || '').includes('exam') ? 'exam' : 'assignment';
  const payload = {
    userId,
    title: task.title,
    description: task.description ? task.description.slice(0, 300) : 'Student-entered academic deadline',
    category,
    dueAt: new Date(task.dueAt),
    isCompleted: isDone,
    completedAt: isDone ? new Date() : null,
    linkedEntity: { kind: 'academic_task', entityId: task._id },
  };

  if (task.reminderId) {
    await PersonalReminder.findOneAndUpdate({ _id: task.reminderId, userId }, { $set: payload }).catch(() => {});
  } else {
    const rem = await PersonalReminder.create(payload);
    task.reminderId = rem._id;
  }
}

// GET /api/academic-tasks - List student's assignments, exams, lab work & projects
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { status = 'all', taskType = 'all', subjectId = '', view = 'all', archived = 'false' } = req.query;
    const filter = {
      userId: req.user.id,
      isArchived: archived === 'true',
    };
    if (status && status !== 'all') filter.status = String(status);
    if (taskType && taskType !== 'all') filter.taskType = String(taskType);
    if (subjectId && mongoose.Types.ObjectId.isValid(String(subjectId))) filter.subjectId = String(subjectId);

    const now = new Date();
    if (view === 'overdue') {
      filter.dueAt = { $lt: now };
      filter.status = { $in: ['todo', 'in_progress'] };
    } else if (view === 'upcoming') {
      filter.dueAt = { $gte: now };
      filter.status = { $in: ['todo', 'in_progress'] };
    } else if (view === 'completed') {
      filter.status = { $in: ['submitted', 'completed'] };
    }

    const tasks = await AcademicTask.find(filter)
      .populate('subjectId', 'name code semester accentColor')
      .sort({ dueAt: 1, priority: -1, createdAt: -1 })
      .lean();

    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load academic tasks', error: err.message });
  }
});

// POST /api/academic-tasks - Create academic task/assignment/exam (explicitly student_entered sourceLabel)
router.post('/', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Task title is required.' });

    const task = new AcademicTask({
      userId: req.user.id,
      subjectId: mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null,
      title,
      description: String(body.description || '').trim(),
      taskType: body.taskType || 'assignment',
      priority: ['low', 'medium', 'high', 'urgent'].includes(body.priority) ? body.priority : 'medium',
      status: ['todo', 'in_progress', 'submitted', 'completed'].includes(body.status) ? body.status : 'todo',
      dueAt: body.dueAt ? new Date(body.dueAt) : null,
      sourceLabel: 'student_entered',
      subtasks: Array.isArray(body.subtasks)
        ? body.subtasks.filter((s) => s?.title?.trim()).map((s) => ({ title: String(s.title).trim(), completed: Boolean(s.completed) }))
        : [],
    });

    await syncAcademicTaskReminder(req.user.id, task);
    await task.save();
    await task.populate('subjectId', 'name code semester accentColor');

    res.status(201).json({ task });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create academic task', error: err.message });
  }
});

// PATCH /api/academic-tasks/:id - Update status, subtasks, deadline, or details
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const task = await AcademicTask.findOne({ _id: req.params.id, userId: req.user.id });
    if (!task) return res.status(404).json({ message: 'Academic task not found' });

    const body = req.body || {};
    for (const f of ['title', 'description', 'taskType', 'priority', 'status']) {
      if (body[f] !== undefined) task[f] = body[f];
    }
    if (body.subjectId !== undefined) {
      task.subjectId = mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null;
    }
    if (body.dueAt !== undefined) {
      task.dueAt = body.dueAt ? new Date(body.dueAt) : null;
    }
    if (Array.isArray(body.subtasks)) {
      task.subtasks = body.subtasks.filter((s) => s?.title?.trim()).map((s) => ({
        title: String(s.title).trim(),
        completed: Boolean(s.completed),
      }));
    }
    if (typeof body.isArchived === 'boolean') task.isArchived = body.isArchived;

    if (task.status === 'completed' || task.status === 'submitted') {
      if (!task.completedAt) task.completedAt = new Date();
    } else {
      task.completedAt = null;
    }

    await syncAcademicTaskReminder(req.user.id, task);
    await task.save();
    await task.populate('subjectId', 'name code semester accentColor');

    res.json({ task });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update academic task', error: err.message });
  }
});

// POST /api/academic-tasks/:id/attachments - Upload supporting material privately
router.post('/:id/attachments', authMiddleware, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message });
    if (!req.file) return res.status(400).json({ message: 'File required' });

    try {
      const task = await AcademicTask.findOne({ _id: req.params.id, userId: req.user.id });
      if (!task) {
        safeUnlink(req.file.path);
        return res.status(404).json({ message: 'Academic task not found' });
      }
      const quota = await checkUserStorageQuota(req.user.id, req.file.size || 0);
      if (!quota.allowed) {
        safeUnlink(req.file.path);
        return res.status(413).json({ message: 'Storage quota exceeded' });
      }

      const check = validateUploadedFileContent(req.file.path, req.file.originalname, ['image', 'pdf', 'doc']);
      if (!check.valid) {
        safeUnlink(req.file.path);
        return res.status(400).json({ message: check.reason });
      }

      const { cleanName } = sanitizeOriginalFilename(req.file.originalname);
      const doc = await UploadedDocument.create({
        ownerId: req.user.id,
        storageKey: req.file.filename,
        originalName: cleanName,
        mimeType: check.detected.mime,
        size: req.file.size,
        visibility: 'private',
        category: 'general',
      });

      task.attachments.push({
        docId: doc._id,
        originalName: cleanName,
        mimeType: check.detected.mime,
        size: req.file.size,
      });
      await task.save();
      res.status(201).json({ task, attachment: doc });
    } catch (e) {
      safeUnlink(req.file.path);
      res.status(500).json({ message: 'Upload failed', error: e.message });
    }
  });
});

// GET /api/academic-tasks/:id/attachments/:docId/download
router.get('/:id/attachments/:docId/download', authMiddleware, async (req, res) => {
  try {
    const task = await AcademicTask.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!task) return res.status(403).json({ message: 'Forbidden or not found' });
    const doc = await UploadedDocument.findOne({ _id: req.params.docId, ownerId: req.user.id }).lean();
    if (!doc) return res.status(404).json({ message: 'Attachment not found' });

    const diskPath = path.resolve(taskUploadDir, path.basename(doc.storageKey));
    if (!diskPath.startsWith(taskUploadDir) || !fs.existsSync(diskPath)) {
      return res.status(404).json({ message: 'File missing' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(diskPath, doc.originalName);
  } catch (err) {
    res.status(500).json({ message: 'Download failed', error: err.message });
  }
});

// DELETE /api/academic-tasks/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const task = await AcademicTask.findOne({ _id: req.params.id, userId: req.user.id });
    if (!task) return res.status(404).json({ message: 'Academic task not found' });
    if (task.reminderId) {
      await PersonalReminder.deleteOne({ _id: task.reminderId, userId: req.user.id }).catch(() => {});
    }
    await AcademicTask.deleteOne({ _id: task._id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete academic task', error: err.message });
  }
});

module.exports = router;
