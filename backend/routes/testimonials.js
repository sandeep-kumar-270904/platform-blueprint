const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const router = express.Router();
const auth = require('../middleware/auth');
const Testimonial = require('../models/Testimonial');
const Resume = require('../models/Resume');
const emailService = require('../services/emailService');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_RE = /^[a-f0-9]{16,128}$/i;

// GET /api/testimonials/my — Authenticated owner's testimonial requests & submissions
router.get('/my', auth, async (req, res) => {
  try {
    const items = await Testimonial.find({ userId: req.user.id })
      .select('-token')
      .sort({ createdAt: -1 })
      .lean();
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load testimonials', error: err.message });
  }
});

// POST /api/testimonials/request — Send testimonial request link to a client/collaborator
router.post('/request', auth, async (req, res) => {
  try {
    const clientEmail = String(req.body?.clientEmail || '').trim().toLowerCase();
    const projectContext = String(req.body?.projectContext || '').trim().slice(0, 500);
    const rawResumeId = req.body?.resumeId ? String(req.body.resumeId).trim() : null;

    if (!EMAIL_RE.test(clientEmail)) {
      return res.status(400).json({ message: 'Valid clientEmail is required' });
    }

    let resumeObjectId = null;
    if (rawResumeId) {
      if (!mongoose.Types.ObjectId.isValid(rawResumeId)) {
        return res.status(400).json({ message: 'Invalid resumeId' });
      }
      const resume = await Resume.findById(rawResumeId).select('user_id').lean();
      if (!resume) {
        return res.status(404).json({ message: 'Resume not found' });
      }
      if (String(resume.user_id) !== String(req.user.id)) {
        return res.status(403).json({ message: 'Access denied for target resume' });
      }
      resumeObjectId = resume._id;
    }

    const token = crypto.randomBytes(24).toString('hex');
    const created = await Testimonial.create({
      userId: req.user.id,
      resumeId: resumeObjectId,
      clientEmail,
      projectContext,
      token
    });

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:8080';
    const inviteLink = `${frontendUrl.replace(/\/+$/, '')}/public/testimonial/${token}`;

    if (typeof emailService?.sendEmail === 'function') {
      const safeContext = typeof emailService.escapeHTML === 'function'
        ? emailService.escapeHTML(projectContext)
        : projectContext;
      const htmlBody = `<p>You were invited to leave a brief testimonial${safeContext ? ` for <strong>${safeContext}</strong>` : ''} on StudentHub.</p><p><a href="${inviteLink}">Submit Testimonial</a></p>`;
      emailService
        .sendEmail(clientEmail, 'Testimonial request on StudentHub', htmlBody)
        .catch(() => {});
    }

    res.status(201).json({
      _id: created._id,
      userId: created.userId,
      resumeId: created.resumeId,
      clientEmail: created.clientEmail,
      projectContext: created.projectContext,
      status: created.status,
      expiresAt: created.expiresAt,
      createdAt: created.createdAt
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create testimonial request', error: err.message });
  }
});

// PUT /api/testimonials/:id/review — Owner approves or rejects a submitted testimonial
router.put('/:id/review', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid testimonial ID' });
    }
    const action = String(req.body?.action || '').trim().toLowerCase();
    if (action !== 'approve' && action !== 'reject') {
      return res.status(400).json({ message: "action must be 'approve' or 'reject'" });
    }

    const testimonial = await Testimonial.findById(req.params.id);
    if (!testimonial) {
      return res.status(404).json({ message: 'Testimonial not found' });
    }
    if (String(testimonial.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    if (testimonial.status === 'pending') {
      return res.status(400).json({ message: 'Cannot review a testimonial before it is submitted' });
    }

    testimonial.status = action === 'approve' ? 'approved' : 'rejected';
    testimonial.reviewedAt = new Date();
    await testimonial.save();

    const safe = testimonial.toObject();
    delete safe.token;
    res.json(safe);
  } catch (err) {
    res.status(500).json({ message: 'Failed to review testimonial', error: err.message });
  }
});

// GET /api/testimonials/public/:token — Validate public invite token
router.get('/public/:token', async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!TOKEN_RE.test(token)) {
      return res.status(404).json({ message: 'Invalid or expired request link.' });
    }

    const testimonial = await Testimonial.findOne({ token }).select('projectContext status expiresAt').lean();
    if (!testimonial || (testimonial.expiresAt && new Date(testimonial.expiresAt) <= new Date())) {
      return res.status(404).json({ message: 'Invalid or expired request link.' });
    }
    if (testimonial.status !== 'pending') {
      return res.status(409).json({ message: 'This testimonial has already been submitted.' });
    }

    res.json({
      projectContext: testimonial.projectContext,
      status: testimonial.status
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to validate testimonial link', error: err.message });
  }
});

// POST /api/testimonials/public/:token — Submit client testimonial once via token
router.post('/public/:token', async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const clientName = String(req.body?.clientName || '').trim().slice(0, 120);
    const quote = String(req.body?.quote || '').trim().slice(0, 2000);

    if (!TOKEN_RE.test(token)) {
      return res.status(404).json({ message: 'Invalid or expired request link.' });
    }
    if (!clientName || !quote) {
      return res.status(400).json({ message: 'clientName and quote are required' });
    }

    const updated = await Testimonial.findOneAndUpdate(
      {
        token,
        status: 'pending',
        expiresAt: { $gt: new Date() }
      },
      {
        $set: {
          clientName,
          quote,
          status: 'submitted',
          submittedAt: new Date()
        }
      },
      { returnDocument: 'after' }
    ).select('clientName projectContext status submittedAt');

    if (!updated) {
      const existing = await Testimonial.findOne({ token }).select('status expiresAt').lean();
      if (existing && existing.status !== 'pending') {
        return res.status(409).json({ message: 'This testimonial has already been submitted.' });
      }
      return res.status(404).json({ message: 'Invalid or expired request link.' });
    }

    res.status(200).json({
      message: 'Testimonial submitted successfully',
      testimonial: updated
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit testimonial', error: err.message });
  }
});

module.exports = router;
