const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const WorkspaceNote = require('../models/WorkspaceNote');
const StudyGroup = require('../models/StudyGroup');
const UploadedDocument = require('../models/UploadedDocument');
const notificationService = require('../services/notificationService');
const { buildSafeRegex } = require('../utils/regexSafety');
const {
  PRIVATE_UPLOAD_DIR,
  ensureDir,
  sanitizeOriginalFilename,
  buildSafeStorageFilename,
  validateUploadedFileContent,
  checkUserStorageQuota,
  safeUnlink,
} = require('../utils/uploadSecurity');

const notesUploadDir = path.join(PRIVATE_UPLOAD_DIR, 'workspace_notes');
ensureDir(notesUploadDir);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, notesUploadDir),
  filename: (req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname)),
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const { ext } = sanitizeOriginalFilename(file.originalname);
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.docx', '.txt'];
    if (allowed.includes(ext)) return cb(null, true);
    cb(new Error('Unsupported attachment type'));
  },
});

function sanitizeNoteHtml(raw) {
  let clean = String(raw || '');
  // Strip executable or active elements & inline event handlers
  clean = clean.replace(/<\s*(script|style|iframe|object|embed|form|meta|base)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '');
  clean = clean.replace(/<\s*(script|style|iframe|object|embed|form|meta|base)[^>]*\/?>/gi, '');
  clean = clean.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  clean = clean.replace(/\s(href|src|action)\s*=\s*(['"])\s*(javascript|data|vbscript):[^'"]*\2/gi, '');
  return clean.trim();
}

function extractPlainText(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isActiveGroupMember(group, userId) {
  if (!group) return false;
  if (String(group.owner_id) === String(userId)) return true;
  return (group.memberships || []).some(
    (m) => String(m.user) === String(userId) && m.status === 'active'
  );
}

async function canReadWorkspaceNote(note, userId) {
  if (!note) return false;
  if (String(note.ownerId) === String(userId)) return true;
  const groupIds = (note.sharedWithGroups || []).map((g) => g.groupId).filter(Boolean);
  if (groupIds.length === 0) return false;
  const sharedGroup = await StudyGroup.exists({
    _id: { $in: groupIds },
    $or: [
      { owner_id: userId },
      { memberships: { $elemMatch: { user: userId, status: 'active' } } },
    ],
  });
  return Boolean(sharedGroup);
}

// GET /api/workspace-notes - List current user's personal knowledge notes
router.get('/', authMiddleware, async (req, res) => {
  try {
    const {
      search = '',
      folder = '',
      collectionName = '',
      tag = '',
      subjectId = '',
      pinned = '',
      bookmarked = '',
      archived = 'false',
    } = req.query;

    const filter = {
      ownerId: req.user.id,
      isArchived: archived === 'true',
    };

    if (folder && folder !== 'all') filter.folder = String(folder).trim();
    if (collectionName && collectionName !== 'all') filter.collectionName = String(collectionName).trim();
    if (tag && tag !== 'all') filter.tags = String(tag).trim();
    if (subjectId && mongoose.Types.ObjectId.isValid(String(subjectId))) filter.subjectId = String(subjectId);
    if (pinned === 'true') filter.isPinned = true;
    if (bookmarked === 'true') filter.isBookmarked = true;

    if (search && String(search).trim()) {
      const rx = buildSafeRegex(String(search).trim().slice(0, 80), 'i');
      filter.$or = [
        { title: { $regex: rx } },
        { plainText: { $regex: rx } },
        { tags: { $regex: rx } },
        { folder: { $regex: rx } },
      ];
    }

    const [notes, allOwned] = await Promise.all([
      WorkspaceNote.find(filter)
        .populate('subjectId', 'name code accentColor')
        .populate('linkedResourceId', 'title resourceType')
        .populate('linkedGoalId', 'title')
        .sort({ isPinned: -1, lastEditedAt: -1 })
        .limit(120)
        .lean(),
      WorkspaceNote.find({ ownerId: req.user.id, isArchived: false })
        .select('folder collectionName tags')
        .lean(),
    ]);

    const folders = [...new Set(allOwned.map((n) => n.folder).filter(Boolean))].sort();
    const collections = [...new Set(allOwned.map((n) => n.collectionName).filter(Boolean))].sort();
    const tags = [...new Set(allOwned.flatMap((n) => n.tags || []).filter(Boolean))].sort();

    res.json({
      notes,
      taxonomy: { folders, collections, tags },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load notes', error: err.message });
  }
});

// POST /api/workspace-notes - Create a private workspace note
router.post('/', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 220) : 'Untitled Note';
    const content = sanitizeNoteHtml(body.content || '');
    const plainText = extractPlainText(content);

    const note = await WorkspaceNote.create({
      ownerId: req.user.id,
      title,
      content,
      plainText,
      folder: String(body.folder || 'General').trim() || 'General',
      collectionName: String(body.collectionName || '').trim(),
      tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : [],
      subjectId: mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null,
      topicId: mongoose.Types.ObjectId.isValid(body.topicId) ? body.topicId : null,
      linkedResourceId: mongoose.Types.ObjectId.isValid(body.linkedResourceId) ? body.linkedResourceId : null,
      linkedGoalId: mongoose.Types.ObjectId.isValid(body.linkedGoalId) ? body.linkedGoalId : null,
      isPinned: Boolean(body.isPinned),
      isBookmarked: Boolean(body.isBookmarked),
      revision: 1,
      lastEditedAt: new Date(),
      lastOpenedAt: new Date(),
    });

    await note.populate('subjectId', 'name code accentColor');
    res.status(201).json({ note });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create note', error: err.message });
  }
});

// GET /api/workspace-notes/:id - Read note (private to owner unless shared to user's StudyGroup)
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid note ID' });
    }
    const note = await WorkspaceNote.findById(req.params.id)
      .populate('subjectId', 'name code accentColor')
      .populate('linkedResourceId', 'title url resourceType')
      .populate('linkedGoalId', 'title')
      .populate('sharedWithGroups.groupId', 'name category');
    if (!note) return res.status(404).json({ message: 'Note not found' });

    const allowed = await canReadWorkspaceNote(note, req.user.id);
    if (!allowed) {
      return res.status(403).json({ message: 'Forbidden: this personal note is private' });
    }

    if (String(note.ownerId) === req.user.id) {
      note.lastOpenedAt = new Date();
      await note.save();
    }

    res.json({ note });
  } catch (err) {
    res.status(500).json({ message: 'Failed to read note', error: err.message });
  }
});

// PUT /api/workspace-notes/:id - Edit / reliable autosave with revision conflict guard
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid note ID' });
    }
    const note = await WorkspaceNote.findById(req.params.id);
    if (!note) return res.status(404).json({ message: 'Note not found' });
    if (String(note.ownerId) !== req.user.id) {
      return res.status(403).json({ message: 'Only the note owner can edit this note' });
    }

    const body = req.body || {};
    if (
      body.expectedRevision !== undefined &&
      Number(body.expectedRevision) < note.revision &&
      !body.forceOverwrite
    ) {
      return res.status(409).json({
        message: 'A newer revision of this note exists on the server.',
        latestNote: note,
      });
    }

    let changed = false;
    if (body.title !== undefined) {
      const nextTitle = String(body.title).trim().slice(0, 220) || 'Untitled Note';
      if (nextTitle !== note.title) {
        note.title = nextTitle;
        changed = true;
      }
    }
    if (body.content !== undefined) {
      const nextContent = sanitizeNoteHtml(body.content);
      if (nextContent !== note.content) {
        note.content = nextContent;
        note.plainText = extractPlainText(nextContent);
        changed = true;
      }
    }
    if (body.folder !== undefined && String(body.folder).trim() !== note.folder) {
      note.folder = String(body.folder).trim() || 'General';
      changed = true;
    }
    if (body.collectionName !== undefined) {
      const col = String(body.collectionName || '').trim();
      if (col !== note.collectionName) {
        note.collectionName = col;
        changed = true;
      }
    }
    if (Array.isArray(body.tags)) {
      note.tags = body.tags.map((t) => String(t).trim()).filter(Boolean);
      changed = true;
    }
    if (body.subjectId !== undefined) {
      note.subjectId = mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null;
      changed = true;
    }
    if (body.topicId !== undefined) {
      note.topicId = mongoose.Types.ObjectId.isValid(body.topicId) ? body.topicId : null;
      changed = true;
    }
    if (body.linkedResourceId !== undefined) {
      note.linkedResourceId = mongoose.Types.ObjectId.isValid(body.linkedResourceId) ? body.linkedResourceId : null;
      changed = true;
    }
    if (body.linkedGoalId !== undefined) {
      note.linkedGoalId = mongoose.Types.ObjectId.isValid(body.linkedGoalId) ? body.linkedGoalId : null;
      changed = true;
    }
    if (typeof body.isPinned === 'boolean' && body.isPinned !== note.isPinned) {
      note.isPinned = body.isPinned;
      changed = true;
    }
    if (typeof body.isBookmarked === 'boolean' && body.isBookmarked !== note.isBookmarked) {
      note.isBookmarked = body.isBookmarked;
      changed = true;
    }

    if (!changed) {
      await note.populate('subjectId', 'name code accentColor');
      return res.json({ note, saved: false, unchanged: true });
    }

    note.revision = (note.revision || 1) + 1;
    note.lastEditedAt = new Date();
    await note.save();
    await note.populate('subjectId', 'name code accentColor');

    res.json({ note, saved: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to save note', error: err.message });
  }
});

// PATCH /api/workspace-notes/:id/archive & /restore
router.patch('/:id/archive', authMiddleware, async (req, res) => {
  try {
    const note = await WorkspaceNote.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user.id },
      { $set: { isArchived: true, archivedAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!note) return res.status(404).json({ message: 'Note not found' });
    res.json({ note });
  } catch (err) {
    res.status(500).json({ message: 'Failed to archive note', error: err.message });
  }
});

router.patch('/:id/restore', authMiddleware, async (req, res) => {
  try {
    const note = await WorkspaceNote.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user.id },
      { $set: { isArchived: false, archivedAt: null } },
      { returnDocument: 'after' }
    );
    if (!note) return res.status(404).json({ message: 'Note not found' });
    res.json({ note });
  } catch (err) {
    res.status(500).json({ message: 'Failed to restore note', error: err.message });
  }
});

// POST /api/workspace-notes/:id/attachments - Attach file privately to note
router.post('/:id/attachments', authMiddleware, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message });
    if (!req.file) return res.status(400).json({ message: 'Attachment file is required' });

    try {
      const note = await WorkspaceNote.findOne({ _id: req.params.id, ownerId: req.user.id });
      if (!note) {
        safeUnlink(req.file.path);
        return res.status(404).json({ message: 'Note not found' });
      }

      const quota = await checkUserStorageQuota(req.user.id, req.file.size || 0);
      if (!quota.allowed) {
        safeUnlink(req.file.path);
        return res.status(413).json({ message: 'Storage quota exceeded' });
      }

      const validation = validateUploadedFileContent(req.file.path, req.file.originalname, ['image', 'pdf', 'doc']);
      if (!validation.valid) {
        safeUnlink(req.file.path);
        return res.status(400).json({ message: validation.reason });
      }

      const { cleanName } = sanitizeOriginalFilename(req.file.originalname);
      const doc = await UploadedDocument.create({
        ownerId: req.user.id,
        storageKey: req.file.filename,
        originalName: cleanName,
        mimeType: validation.detected.mime,
        size: req.file.size,
        visibility: 'private',
        category: 'general',
      });

      note.attachments.push({
        docId: doc._id,
        originalName: cleanName,
        mimeType: validation.detected.mime,
        size: req.file.size,
      });
      await note.save();

      res.status(201).json({ note, attachment: doc });
    } catch (e) {
      safeUnlink(req.file.path);
      res.status(500).json({ message: 'Failed to attach file', error: e.message });
    }
  });
});

// GET /api/workspace-notes/:id/attachments/:docId/download
router.get('/:id/attachments/:docId/download', authMiddleware, async (req, res) => {
  try {
    const note = await WorkspaceNote.findById(req.params.id).lean();
    if (!note) return res.status(404).json({ message: 'Note not found' });
    const allowed = await canReadWorkspaceNote(note, req.user.id);
    if (!allowed) return res.status(403).json({ message: 'Forbidden' });

    const doc = await UploadedDocument.findById(req.params.docId).lean();
    if (!doc) return res.status(404).json({ message: 'Attachment not found' });

    const diskPath = path.resolve(notesUploadDir, path.basename(doc.storageKey));
    if (!diskPath.startsWith(notesUploadDir) || !fs.existsSync(diskPath)) {
      return res.status(404).json({ message: 'File missing' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(diskPath, doc.originalName);
  } catch (err) {
    res.status(500).json({ message: 'Failed to download attachment', error: err.message });
  }
});

// POST /api/workspace-notes/:id/share - Share private note explicitly with an authorized Study Group
router.post('/:id/share', authMiddleware, async (req, res) => {
  try {
    const { studyGroupId } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(studyGroupId)) {
      return res.status(400).json({ message: 'Valid studyGroupId is required' });
    }
    const [note, group] = await Promise.all([
      WorkspaceNote.findOne({ _id: req.params.id, ownerId: req.user.id }),
      StudyGroup.findById(studyGroupId),
    ]);
    if (!note) return res.status(404).json({ message: 'Note not found or unauthorized' });
    if (!group) return res.status(404).json({ message: 'Study group not found' });
    if (!isActiveGroupMember(group, req.user.id)) {
      return res.status(403).json({ message: 'You must be an active member of this study group to share notes there.' });
    }

    const alreadyShared = note.sharedWithGroups.some((g) => String(g.groupId) === String(group._id));
    if (!alreadyShared) {
      note.sharedWithGroups.push({
        groupId: group._id,
        sharedBy: req.user.id,
        sharedAt: new Date(),
      });
      await note.save();

      const memberIds = (group.memberships || [])
        .filter((m) => m.status === 'active' && String(m.user) !== req.user.id)
        .map((m) => m.user);

      for (const mId of memberIds.slice(0, 25)) {
        notificationService.sendNotification({
          userId: mId,
          type: 'note_shared_with_group',
          relatedContentId: note._id,
          actorId: req.user.id,
          dedupKey: `note_share_${note._id}_${group._id}_${mId}`,
          title: 'Note Shared in Study Group',
          message: `A note "${note.title}" was shared with ${group.name}.`,
          actionUrl: `/study-groups/${group._id}`,
        }).catch(() => {});
      }
    }

    await note.populate('sharedWithGroups.groupId', 'name category');
    res.json({ note });
  } catch (err) {
    res.status(500).json({ message: 'Failed to share note', error: err.message });
  }
});

// DELETE /api/workspace-notes/:id/share/:groupId - Revoke sharing
router.delete('/:id/share/:groupId', authMiddleware, async (req, res) => {
  try {
    const note = await WorkspaceNote.findOne({ _id: req.params.id, ownerId: req.user.id });
    if (!note) return res.status(404).json({ message: 'Note not found' });

    note.sharedWithGroups = note.sharedWithGroups.filter(
      (g) => String(g.groupId) !== req.params.groupId
    );
    await note.save();
    res.json({ note });
  } catch (err) {
    res.status(500).json({ message: 'Failed to revoke share', error: err.message });
  }
});

// DELETE /api/workspace-notes/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const deleted = await WorkspaceNote.findOneAndDelete({ _id: req.params.id, ownerId: req.user.id });
    if (!deleted) return res.status(404).json({ message: 'Note not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete note', error: err.message });
  }
});

module.exports = router;
