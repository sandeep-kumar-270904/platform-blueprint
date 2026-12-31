const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const ProductFeedback = require('../models/ProductFeedback');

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

// POST /api/product-feedback - Submit private student feedback
router.post('/', authMiddleware, feedbackLimiter, async (req, res) => {
  try {
    const {
      category = 'general_suggestion',
      title,
      description,
      rating = null,
      pageContext = '',
      attachmentUrl = '',
    } = req.body || {};

    const validCategories = ['feature_request', 'ui_feedback', 'bug_report', 'general_suggestion'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ message: 'Invalid feedback category.' });
    }
    if (!title || !String(title).trim() || !description || !String(description).trim()) {
      return res.status(400).json({ message: 'Feedback title and description are required.' });
    }

    let safeRating = null;
    if (rating !== null && rating !== undefined && rating !== '') {
      const r = Number(rating);
      if (!Number.isFinite(r) || r < 1 || r > 5) {
        return res.status(400).json({ message: 'Rating must be between 1 and 5.' });
      }
      safeRating = Math.round(r);
    }

    const doc = await ProductFeedback.create({
      userId: req.user.id,
      category,
      title: String(title).trim().slice(0, 180),
      description: String(description).trim().slice(0, 4000),
      rating: safeRating,
      pageContext: String(pageContext || '').trim().slice(0, 200),
      attachmentUrl: isSafeHttpOrRelativeUrl(attachmentUrl),
      status: 'submitted',
    });

    res.status(201).json({ feedback: doc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit feedback', error: err.message });
  }
});

// GET /api/product-feedback/mine - Private feedback history (owner only)
router.get('/mine', authMiddleware, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(String(req.query.limit || '15'), 10) || 15));

    const [items, total] = await Promise.all([
      ProductFeedback.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ProductFeedback.countDocuments({ userId: req.user.id }),
    ]);

    res.json({ feedback: items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load your feedback history', error: err.message });
  }
});

module.exports = router;
