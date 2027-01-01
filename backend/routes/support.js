const express = require('express');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const crypto = require('crypto');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const router = express.Router();

const authMiddleware = require('../middleware/auth');
const { loadGovernanceIdentity } = require('../middleware/rbac');
const { hasPermission } = require('../config/rbac');
const SupportTicket = require('../models/SupportTicket');
const HelpArticle = require('../models/HelpArticle');
const {
  HELP_CATEGORIES,
  DEFAULT_HELP_ARTICLES,
  ensureDefaultHelpArticlesSeeded,
} = require('../models/HelpArticle');
const HelpArticleFeedback = require('../models/HelpArticleFeedback');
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

const supportUploadDir = path.join(PRIVATE_UPLOAD_DIR, 'support_tickets');
ensureDir(supportUploadDir);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, supportUploadDir),
    filename: (_req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname)),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const ticketLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: 'Too many support requests submitted recently. Please wait before opening another ticket.' },
});

const MAX_REOPEN_COUNT = 3;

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

function sanitizeTicketForStudent(ticketDoc) {
  if (!ticketDoc) return null;
  const obj = typeof ticketDoc.toObject === 'function' ? ticketDoc.toObject() : { ...ticketDoc };
  delete obj.internalNotes;
  delete obj.escalatedBy;
  delete obj.escalationReason;
  delete obj.resolvedBy;
  delete obj.closedBy;
  if (Array.isArray(obj.replies)) {
    obj.replies = [...obj.replies].sort(
      (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );
  }
  return obj;
}

async function resolveTicketAttachments(rawList, userId) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { attachments: [] };
  }
  const items = rawList.slice(0, 5);
  const out = [];
  for (const item of items) {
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
        url: `/api/support/attachments/${doc._id}/download`,
        mimeType: doc.mimeType || '',
        size: doc.size || 0,
      });
    } else {
      const url = isSafeHttpOrRelativeUrl(item.url);
      if (url) {
        out.push({
          docId: null,
          label: String(item.label || 'Attachment').trim().slice(0, 140),
          url,
          mimeType: '',
          size: 0,
        });
      }
    }
  }
  return { attachments: out };
}

// GET /api/support/help-articles - Public searchable Help Center catalog (published only)
router.get('/help-articles', async (req, res) => {
  try {
    await ensureDefaultHelpArticlesSeeded();

    const q = String(req.query.q || '').trim().slice(0, 100);
    const category = String(req.query.category || 'all').trim();

    const filter = { status: 'published' };
    if (category && category !== 'all') {
      filter.category = category;
    }
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [
        { title: rx },
        { summary: rx },
        { categoryLabel: rx },
        { body: rx },
        { 'faqs.q': rx },
        { 'faqs.a': rx },
      ];
    }

    const articles = await HelpArticle.find(filter)
      .sort({ displayOrder: 1, updatedAt: -1 })
      .lean();

    const counts = await HelpArticleFeedback.find({
      slug: { $in: articles.map((a) => a.slug) },
    })
      .select('slug helpfulCount notHelpfulCount')
      .lean();
    const countMap = new Map(counts.map((c) => [c.slug, c]));

    const enriched = articles.map((a) => {
      const stats = countMap.get(a.slug);
      return {
        ...a,
        helpfulCount: stats?.helpfulCount || 0,
        notHelpfulCount: stats?.notHelpfulCount || 0,
      };
    });

    res.json({ articles: enriched, categories: HELP_CATEGORIES });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load Help Center articles', error: err.message });
  }
});

// GET /api/support/help-articles/:slug - Single published Help Article detail (drafts never exposed)
router.get('/help-articles/:slug', async (req, res) => {
  try {
    await ensureDefaultHelpArticlesSeeded();

    const slug = String(req.params.slug || '').trim().toLowerCase();
    const article = await HelpArticle.findOne({ slug, status: 'published' }).lean();
    if (!article) {
      return res.status(404).json({ message: 'Help article not found' });
    }

    const [stats, relatedArticles] = await Promise.all([
      HelpArticleFeedback.findOne({ slug: article.slug }).select('helpfulCount notHelpfulCount').lean(),
      Array.isArray(article.relatedSlugs) && article.relatedSlugs.length > 0
        ? HelpArticle.find({
            slug: { $in: article.relatedSlugs },
            status: 'published',
          })
            .select('slug title summary category categoryLabel')
            .lean()
        : [],
    ]);

    res.json({
      article: {
        ...article,
        helpfulCount: stats?.helpfulCount || 0,
        notHelpfulCount: stats?.notHelpfulCount || 0,
      },
      relatedArticles,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load Help Center article', error: err.message });
  }
});

// POST /api/support/help-articles/:slug/feedback - Record helpful / not helpful feedback on published article
router.post('/help-articles/:slug/feedback', authMiddleware.optionalAuth, async (req, res) => {
  try {
    await ensureDefaultHelpArticlesSeeded();

    const slug = String(req.params.slug || '').trim().toLowerCase();
    const article = await HelpArticle.findOne({ slug, status: 'published' }).lean();
    if (!article) return res.status(404).json({ message: 'Help article not found' });

    const helpful = Boolean(req.body?.helpful);
    let doc = await HelpArticleFeedback.findOne({ slug: article.slug });
    if (!doc) {
      doc = new HelpArticleFeedback({ slug: article.slug });
    }

    if (req.user?.id) {
      const existingVote = doc.votes.find((v) => String(v.userId) === String(req.user.id));
      if (existingVote) {
        if (existingVote.helpful !== helpful) {
          if (existingVote.helpful) {
            doc.helpfulCount = Math.max(0, doc.helpfulCount - 1);
            doc.notHelpfulCount += 1;
          } else {
            doc.notHelpfulCount = Math.max(0, doc.notHelpfulCount - 1);
            doc.helpfulCount += 1;
          }
          existingVote.helpful = helpful;
        }
      } else {
        doc.votes.push({ userId: req.user.id, helpful });
        if (helpful) doc.helpfulCount += 1;
        else doc.notHelpfulCount += 1;
      }
    } else {
      if (helpful) doc.helpfulCount += 1;
      else doc.notHelpfulCount += 1;
    }

    await doc.save();
    res.json({
      slug: doc.slug,
      helpfulCount: doc.helpfulCount,
      notHelpfulCount: doc.notHelpfulCount,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to record article feedback', error: err.message });
  }
});

// POST /api/support/attachments - Securely upload evidence file for support tickets/replies
router.post('/attachments', authMiddleware, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message });
    if (!req.file) return res.status(400).json({ message: 'Evidence file is required.' });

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
          url: `/api/support/attachments/${doc._id}/download`,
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

// GET /api/support/attachments/:docId/download - Securely download ticket evidence (owner or authorized support staff only)
router.get('/attachments/:docId/download', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.docId)) {
      return res.status(400).json({ message: 'Invalid attachment ID.' });
    }
    const doc = await UploadedDocument.findById(req.params.docId).lean();
    if (!doc) return res.status(404).json({ message: 'Attachment not found.' });

    let allowed = String(doc.ownerId) === String(req.user.id);
    if (!allowed) {
      const linkedTicket = await SupportTicket.findOne({
        $or: [{ 'attachments.docId': doc._id }, { 'replies.attachments.docId': doc._id }],
      })
        .select('userId assignedTo')
        .lean();

      if (linkedTicket && String(linkedTicket.userId) === String(req.user.id)) {
        allowed = true;
      } else if (linkedTicket) {
        const gov = await loadGovernanceIdentity(req);
        if (gov && gov.isAdmin && hasPermission(gov.user, 'moderate_reports')) {
          allowed = true;
        }
      }
    }

    if (!allowed) {
      return res.status(403).json({ message: 'Unauthorized to access this support attachment.' });
    }

    const diskPath = path.resolve(supportUploadDir, path.basename(doc.storageKey));
    if (!diskPath.startsWith(supportUploadDir + path.sep) || !fs.existsSync(diskPath)) {
      return res.status(404).json({ message: 'Attachment file missing.' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(diskPath, doc.originalName);
  } catch (err) {
    res.status(500).json({ message: 'Failed to download attachment', error: err.message });
  }
});

// POST /api/support/tickets - Student creates a support ticket
router.post('/tickets', authMiddleware, ticketLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    if (body.userId && String(body.userId) !== String(req.user.id)) {
      return res.status(403).json({
        message: 'Cannot submit support tickets on behalf of another user without authorization.',
      });
    }

    const { subject, category = 'other', description, priority = 'medium', attachments = [] } = body;
    const cleanSubject = String(subject || '').trim().slice(0, 180);
    const cleanDesc = String(description || '').trim().slice(0, 5000);

    if (cleanSubject.length < 4 || cleanDesc.length < 10) {
      return res.status(400).json({
        message: 'Please provide a clear subject (at least 4 characters) and description (at least 10 characters).',
      });
    }

    const validCategories = [
      'account_profile',
      'learning_workspace',
      'communities',
      'virtual_classrooms',
      'events_calendar',
      'opportunities_placements',
      'ai_assistant',
      'privacy_security',
      'technical_issue',
      'other',
    ];
    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const resolvedCategory = validCategories.includes(category) ? category : 'other';
    const resolvedPriority = validPriorities.includes(priority) ? priority : 'medium';

    // Duplicate guard: reject identical active subject/category from same student within 10 minutes
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const normalizedSubject = cleanSubject.toLowerCase();
    const recentActive = await SupportTicket.find({
      userId: req.user.id,
      category: resolvedCategory,
      status: { $in: ['open', 'in_progress', 'waiting_for_user'] },
      createdAt: { $gte: tenMinutesAgo },
    })
      .select('ticketNumber subject')
      .lean();
    const dup = recentActive.find((t) => String(t.subject || '').trim().toLowerCase() === normalizedSubject);
    if (dup) {
      return res.status(409).json({
        message: `A similar active support ticket (${dup.ticketNumber}) was already submitted recently.`,
        existingTicketNumber: dup.ticketNumber,
        existingTicketId: dup._id,
      });
    }

    const resolvedAtt = await resolveTicketAttachments(attachments, req.user.id);
    if (resolvedAtt.errorStatus) {
      return res.status(resolvedAtt.errorStatus).json({ message: resolvedAtt.errorMessage });
    }

    const ticketNumber = `SH-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const ticket = await SupportTicket.create({
      ticketNumber,
      userId: req.user.id,
      subject: cleanSubject,
      category: resolvedCategory,
      description: cleanDesc,
      priority: resolvedPriority,
      status: 'open',
      attachments: resolvedAtt.attachments,
      lastActivityAt: new Date(),
    });

    await notificationService.createNotification({
      userId: req.user.id,
      type: 'support_ticket_created',
      dedupKey: `support-created:${ticket._id}`,
      relatedContentId: ticket._id,
      message: `Support ticket ${ticket.ticketNumber} opened: "${ticket.subject}".`,
      actionUrl: `/support/${ticket._id}`,
    });

    res.status(201).json({ ticket: sanitizeTicketForStudent(ticket) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create support ticket', error: err.message });
  }
});

// GET /api/support/tickets/mine - Student views strictly their own support tickets (internalNotes stripped)
router.get('/tickets/mine', authMiddleware, async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(String(req.query.limit || '15'), 10) || 15));

    const filter = { userId: req.user.id };
    if (status !== 'all') filter.status = status;

    const [tickets, total] = await Promise.all([
      SupportTicket.find(filter)
        .select('-internalNotes -escalatedBy -escalationReason -resolvedBy -closedBy')
        .sort({ lastActivityAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('assignedTo', 'full_name username governanceRole')
        .lean(),
      SupportTicket.countDocuments(filter),
    ]);

    res.json({
      tickets: tickets.map(sanitizeTicketForStudent),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch your support tickets', error: err.message });
  }
});

// GET /api/support/tickets/:id - Owner only (internalNotes stripped)
router.get('/tickets/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id)
      .select('-internalNotes -escalatedBy -escalationReason -resolvedBy -closedBy')
      .populate('assignedTo', 'full_name username governanceRole')
      .lean();
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });
    if (String(ticket.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to access another user’s support ticket.' });
    }
    res.json({ ticket: sanitizeTicketForStudent(ticket) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load support ticket', error: err.message });
  }
});

// POST /api/support/tickets/:id/replies - Ticket owner adds a reply (with optional evidence)
router.post('/tickets/:id/replies', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });
    if (String(ticket.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to reply to this ticket.' });
    }
    if (ticket.status === 'closed') {
      return res.status(400).json({ message: 'Closed tickets cannot receive new replies.' });
    }

    const message = String(req.body?.message || '').trim().slice(0, 4000);
    if (!message) return res.status(400).json({ message: 'Reply message is required.' });

    const resolvedAtt = await resolveTicketAttachments(req.body?.attachments, req.user.id);
    if (resolvedAtt.errorStatus) {
      return res.status(resolvedAtt.errorStatus).json({ message: resolvedAtt.errorMessage });
    }

    ticket.replies.push({
      authorId: req.user.id,
      authorName: req.user.full_name || req.user.username || 'Student',
      authorRole: 'student',
      isStaffReply: false,
      message,
      attachments: resolvedAtt.attachments,
    });
    if (ticket.status === 'waiting_for_user') {
      ticket.status = 'open';
    }
    ticket.lastActivityAt = new Date();
    await ticket.save();
    await ticket.populate('assignedTo', 'full_name username governanceRole');

    const latestReply = ticket.replies[ticket.replies.length - 1];
    if (ticket.assignedTo?._id && String(ticket.assignedTo._id) !== String(req.user.id)) {
      await notificationService.createNotification({
        userId: ticket.assignedTo._id,
        actorId: req.user.id,
        type: 'support_ticket_updated',
        dedupKey: `support-student-reply:${ticket._id}:${latestReply?._id || Date.now()}`,
        relatedContentId: ticket._id,
        message: `Student replied on assigned ticket ${ticket.ticketNumber}: "${ticket.subject}".`,
        actionUrl: '/admin?section=support',
      }).catch(() => {});
    }

    res.status(201).json({ ticket: sanitizeTicketForStudent(ticket) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add ticket reply', error: err.message });
  }
});

// POST /api/support/tickets/:id/reopen - Ticket owner reopens an eligible resolved ticket
router.post('/tickets/:id/reopen', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });
    if (String(ticket.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to reopen this ticket.' });
    }
    if (ticket.status !== 'resolved') {
      return res.status(400).json({
        message: ticket.status === 'closed'
          ? 'Closed tickets cannot be reopened. Please open a new follow-up ticket.'
          : 'Only resolved tickets can be reopened.',
      });
    }
    if ((ticket.reopenedCount || 0) >= MAX_REOPEN_COUNT) {
      return res.status(400).json({
        message: `Maximum reopen limit (${MAX_REOPEN_COUNT}) reached for this ticket. Please submit a new follow-up ticket.`,
      });
    }

    const reason = String(req.body?.reason || '').trim().slice(0, 1000);
    ticket.status = 'open';
    ticket.reopenedCount = (ticket.reopenedCount || 0) + 1;
    ticket.lastActivityAt = new Date();
    if (reason) {
      ticket.replies.push({
        authorId: req.user.id,
        authorName: req.user.full_name || req.user.username || 'Student',
        authorRole: 'student',
        isStaffReply: false,
        message: `[Reopened] ${reason}`,
      });
    }
    await ticket.save();
    await ticket.populate('assignedTo', 'full_name username governanceRole');

    if (ticket.assignedTo?._id && String(ticket.assignedTo._id) !== String(req.user.id)) {
      await notificationService.createNotification({
        userId: ticket.assignedTo._id,
        actorId: req.user.id,
        type: 'support_ticket_updated',
        dedupKey: `support-reopen:${ticket._id}:v${ticket.reopenedCount}`,
        relatedContentId: ticket._id,
        message: `Ticket ${ticket.ticketNumber} was reopened by the student.`,
        actionUrl: '/admin?section=support',
      }).catch(() => {});
    }

    res.json({ ticket: sanitizeTicketForStudent(ticket) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to reopen ticket', error: err.message });
  }
});

module.exports = router;
module.exports.HELP_ARTICLES = DEFAULT_HELP_ARTICLES;
