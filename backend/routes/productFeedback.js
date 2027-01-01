const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const router = express.Router();

const authMiddleware = require('../middleware/auth');
const { loadGovernanceIdentity } = require('../middleware/rbac');
const { hasPermission } = require('../config/rbac');
const ProductFeedback = require('../models/ProductFeedback');
const {
  FEEDBACK_CATEGORIES,
  FEEDBACK_MODULES,
} = require('../models/ProductFeedback');
const UploadedDocument = require('../models/UploadedDocument');
const notificationService = require('../services/notificationService');
const {
  PRIVATE_UPLOAD_DIR,
  ensureDir,
  sanitizeOriginalFilename,
  buildSafeStorageFilename,
  validateUploadedFileContent,
  checkUserStorageQuota,
  safeUnlink,
} = require('../utils/uploadSecurity');

const feedbackUploadDir = path.join(PRIVATE_UPLOAD_DIR, 'product_feedback');
ensureDir(feedbackUploadDir);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, feedbackUploadDir),
    filename: (_req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname)),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: { message: 'Too many feedback submissions in a short time. Please wait before submitting again.' },
});

function isSafeHttpOrRelativeUrl(val) {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed.slice(0, 500);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeFeedbackForStudent(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete obj.internalNotes;
  delete obj.assignedTo;
  delete obj.reviewedBy;
  if (Array.isArray(obj.followUps)) {
    obj.followUps = [...obj.followUps].sort(
      (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );
  }
  return obj;
}

async function resolveFeedbackAttachments(rawList, legacyUrl, userId) {
  const out = [];
  if (Array.isArray(rawList) && rawList.length > 0) {
    for (const item of rawList.slice(0, 5)) {
      if (!item || typeof item !== 'object') continue;
      if (item.docId) {
        if (!mongoose.Types.ObjectId.isValid(item.docId)) {
          return { errorStatus: 400, errorMessage: 'Invalid attachment document ID.' };
        }
        const doc = await UploadedDocument.findOne({ _id: item.docId, ownerId: userId }).lean();
        if (!doc) {
          return { errorStatus: 403, errorMessage: 'Attachment ownership verification failed.' };
        }
        out.push({
          docId: doc._id,
          label: String(item.label || doc.originalName || 'Attachment').trim().slice(0, 140),
          url: `/api/product-feedback/attachments/${doc._id}/download`,
          mimeType: doc.mimeType || '',
          size: doc.size || 0,
        });
      } else {
        const url = isSafeHttpOrRelativeUrl(item.url);
        if (url) {
          out.push({
            docId: null,
            label: String(item.label || 'Reference Link').trim().slice(0, 140),
            url,
            mimeType: '',
            size: 0,
          });
        }
      }
    }
  }
  const safeLegacy = isSafeHttpOrRelativeUrl(legacyUrl);
  if (safeLegacy && out.length === 0) {
    out.push({ docId: null, label: 'Reference Link', url: safeLegacy, mimeType: '', size: 0 });
  }
  return { attachments: out, safeLegacy };
}

// POST /api/product-feedback/attachments - Upload validated evidence attachment privately
router.post('/attachments', authMiddleware, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message });
    if (!req.file) return res.status(400).json({ message: 'Attachment file is required.' });

    try {
      const quota = await checkUserStorageQuota(req.user.id, req.file.size || 0);
      if (!quota.allowed) {
        safeUnlink(req.file.path);
        return res.status(413).json({ message: 'Storage quota exceeded.' });
      }

      const check = validateUploadedFileContent(req.file.path, req.file.originalname, [
        'image',
        'pdf',
        'doc',
        'text',
      ]);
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

      res.status(201).json({
        attachment: {
          docId: doc._id,
          label: cleanName,
          url: `/api/product-feedback/attachments/${doc._id}/download`,
          mimeType: doc.mimeType,
          size: doc.size,
        },
      });
    } catch (e) {
      safeUnlink(req.file.path);
      res.status(500).json({ message: 'Attachment upload failed', error: e.message });
    }
  });
});

// GET /api/product-feedback/attachments/:docId/download - Owner or authorized admin only
router.get('/attachments/:docId/download', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.docId)) {
      return res.status(400).json({ message: 'Invalid attachment ID.' });
    }
    const doc = await UploadedDocument.findById(req.params.docId).lean();
    if (!doc) return res.status(404).json({ message: 'Attachment not found.' });

    let allowed = String(doc.ownerId) === String(req.user.id);
    if (!allowed) {
      const linked = await ProductFeedback.findOne({ 'attachments.docId': doc._id })
        .select('userId')
        .lean();
      if (linked && String(linked.userId) === String(req.user.id)) {
        allowed = true;
      } else if (linked) {
        const gov = await loadGovernanceIdentity(req);
        if (gov && gov.isAdmin && hasPermission(gov.user, 'moderate_reports')) {
          allowed = true;
        }
      }
    }

    if (!allowed) {
      return res.status(403).json({ message: 'Unauthorized to access this feedback attachment.' });
    }

    const diskPath = path.resolve(feedbackUploadDir, path.basename(doc.storageKey));
    if (!diskPath.startsWith(feedbackUploadDir + path.sep) || !fs.existsSync(diskPath)) {
      return res.status(404).json({ message: 'Attachment file missing.' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(diskPath, doc.originalName);
  } catch (err) {
    res.status(500).json({ message: 'Failed to download attachment', error: err.message });
  }
});

// POST /api/product-feedback - Submit private student feedback
router.post('/', authMiddleware, feedbackLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    if (body.userId && String(body.userId) !== String(req.user.id)) {
      return res.status(403).json({
        message: 'Cannot submit product feedback on behalf of another user without authorization.',
      });
    }

    const {
      category = 'general_suggestion',
      module = 'other',
      title,
      description,
      rating = null,
      pageContext = '',
      attachmentUrl = '',
      attachments = [],
    } = body;

    if (!FEEDBACK_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Invalid feedback category.' });
    }
    const cleanTitle = String(title || '').trim().slice(0, 180);
    const cleanDesc = String(description || '').trim().slice(0, 4000);
    if (cleanTitle.length < 4 || cleanDesc.length < 10) {
      return res.status(400).json({
        message: 'Feedback title (4+ characters) and description (10+ characters) are required.',
      });
    }

    const resolvedModule = FEEDBACK_MODULES.includes(module) ? module : 'other';

    let safeRating = null;
    if (rating !== null && rating !== undefined && rating !== '') {
      const r = Number(rating);
      if (!Number.isFinite(r) || r < 1 || r > 5) {
        return res.status(400).json({ message: 'Rating must be between 1 and 5.' });
      }
      safeRating = Math.round(r);
    }

    const resolvedAtt = await resolveFeedbackAttachments(attachments, attachmentUrl, req.user.id);
    if (resolvedAtt.errorStatus) {
      return res.status(resolvedAtt.errorStatus).json({ message: resolvedAtt.errorMessage });
    }

    const feedbackRef = `FB-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const doc = await ProductFeedback.create({
      feedbackRef,
      userId: req.user.id,
      category,
      module: resolvedModule,
      title: cleanTitle,
      description: cleanDesc,
      rating: safeRating,
      pageContext: String(pageContext || '').trim().slice(0, 200),
      attachmentUrl: resolvedAtt.safeLegacy || resolvedAtt.attachments[0]?.url || '',
      attachments: resolvedAtt.attachments,
      status: 'new',
      statusHistory: [
        {
          fromStatus: '',
          toStatus: 'new',
          actorId: req.user.id,
          actorName: req.user.full_name || req.user.username || 'Student',
          actorRole: 'student',
          note: 'Feedback submitted',
        },
      ],
    });

    await notificationService.createNotification({
      userId: req.user.id,
      type: 'product_feedback_submitted',
      dedupKey: `feedback-created:${doc._id}`,
      relatedContentId: doc._id,
      message: `Feedback ${doc.feedbackRef} received: "${doc.title}".`,
      actionUrl: `/support?tab=feedback&fid=${doc._id}`,
    }).catch(() => {});

    res.status(201).json({ feedback: sanitizeFeedbackForStudent(doc) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit feedback', error: err.message });
  }
});

// GET /api/product-feedback/mine - Private feedback history (owner only)
router.get('/mine', authMiddleware, async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const category = String(req.query.category || 'all');
    const moduleFilter = String(req.query.module || 'all');
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(String(req.query.limit || '15'), 10) || 15));

    const filter = { userId: req.user.id };
    if (status !== 'all') filter.status = status;
    if (category !== 'all') filter.category = category;
    if (moduleFilter !== 'all') filter.module = moduleFilter;

    const [items, total] = await Promise.all([
      ProductFeedback.find(filter)
        .select('-internalNotes -assignedTo -reviewedBy')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ProductFeedback.countDocuments(filter),
    ]);

    res.json({
      feedback: items.map(sanitizeFeedbackForStudent),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load your feedback history', error: err.message });
  }
});

// GET /api/product-feedback/:id - Owner-only detailed feedback view (internalNotes never exposed)
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid feedback ID.' });
    }
    const doc = await ProductFeedback.findById(req.params.id)
      .select('-internalNotes -assignedTo -reviewedBy')
      .lean();
    if (!doc) return res.status(404).json({ message: 'Feedback submission not found.' });
    if (String(doc.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to access another user’s feedback.' });
    }
    res.json({ feedback: sanitizeFeedbackForStudent(doc) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load feedback detail', error: err.message });
  }
});

// POST /api/product-feedback/:id/followups - Owner adds follow-up context to open feedback
router.post('/:id/followups', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid feedback ID.' });
    }
    const doc = await ProductFeedback.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Feedback submission not found.' });
    if (String(doc.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to update another user’s feedback.' });
    }
    if (['completed', 'declined', 'duplicate'].includes(doc.status)) {
      return res.status(400).json({ message: `Cannot add follow-up to ${doc.status} feedback.` });
    }

    const message = String(req.body?.message || '').trim().slice(0, 4000);
    if (!message) {
      return res.status(400).json({ message: 'Follow-up message is required.' });
    }

    doc.followUps.push({
      authorId: req.user.id,
      authorName: req.user.full_name || req.user.username || 'Student',
      authorRole: 'student',
      isAdminResponse: false,
      message,
    });
    await doc.save();

    const latestFollowUp = doc.followUps[doc.followUps.length - 1];
    if (doc.assignedTo && String(doc.assignedTo) !== String(req.user.id)) {
      await notificationService.createNotification({
        userId: doc.assignedTo,
        actorId: req.user.id,
        type: 'product_feedback_updated',
        dedupKey: `feedback-followup:${doc._id}:${latestFollowUp?._id || Date.now()}`,
        relatedContentId: doc._id,
        message: `Follow-up added to assigned feedback ${doc.feedbackRef || doc.title}.`,
        actionUrl: '/admin?section=support',
      }).catch(() => {});
    }

    res.status(201).json({ feedback: sanitizeFeedbackForStudent(doc) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add feedback follow-up', error: err.message });
  }
});

module.exports = router;
