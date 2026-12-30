const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const JobApplication = require('../models/JobApplication');
const Job = require('../models/Job');
const Resume = require('../models/Resume');
const UploadedDocument = require('../models/UploadedDocument');
const PersonalReminder = require('../models/PersonalReminder');

function isValidHttpUrl(val) {
  if (!val) return true;
  try {
    const u = new URL(String(val).trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const ALL_STATUSES = [
  'interested',
  'preparing',
  'applied',
  'under_review',
  'assessment',
  'shortlisted',
  'interview',
  'offered',
  'rejected',
  'hired',
  'withdrawn',
  'accepted',
  'expired'
];

// GET /api/applications - List current student's tracked applications
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { status, archived = 'false', source } = req.query;
    const filter = {
      applicant: req.user.id,
      archived: archived === 'true'
    };
    if (status && status !== 'all') {
      filter.status = String(status);
    }
    if (source && source !== 'all') {
      filter.applicationSource = String(source);
    }

    const applications = await JobApplication.find(filter)
      .populate('job', 'title company location workMode jobType applyMode externalUrl applicationDeadline status verification')
      .populate('resumeId', 'title')
      .populate('resumeFileId', 'originalName versionLabel mimeType size')
      .sort({ updatedAt: -1 })
      .lean();

    res.json({ applications });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load applications', error: err.message });
  }
});

// POST /api/applications - Manually track an external/student-managed application
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      jobId,
      manualCompany,
      manualRole,
      manualLocation,
      externalUrl,
      status = 'interested',
      applicationSource = 'external',
      resumeId,
      resumeFileId,
      nextAction,
      nextActionDate,
      assessmentDate,
      interviewDate,
      personalNotes
    } = req.body || {};

    if (!ALL_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid application status' });
    }
    if (externalUrl && !isValidHttpUrl(externalUrl)) {
      return res.status(400).json({ message: 'External URL must use http:// or https://' });
    }

    let linkedJob = null;
    if (jobId) {
      if (!mongoose.Types.ObjectId.isValid(jobId)) {
        return res.status(400).json({ message: 'Invalid opportunity ID' });
      }
      linkedJob = await Job.findById(jobId).lean();
      if (!linkedJob) return res.status(404).json({ message: 'Referenced opportunity not found' });

      const dup = await JobApplication.exists({ job: linkedJob._id, applicant: req.user.id });
      if (dup) return res.status(409).json({ message: 'Application record already exists for this opportunity.' });
    } else if (!manualCompany?.trim() || !manualRole?.trim()) {
      return res.status(400).json({ message: 'Company and role are required for manual application tracking.' });
    }

    let verifiedResumeId;
    let verifiedResumeSnapshot;
    if (resumeId && mongoose.Types.ObjectId.isValid(resumeId)) {
      const r = await Resume.findOne({ _id: resumeId, user_id: req.user.id }).lean();
      if (!r) return res.status(403).json({ message: 'Selected resume does not belong to you.' });
      verifiedResumeId = r._id;
      verifiedResumeSnapshot = { title: r.title };
    }

    let verifiedFileId;
    if (resumeFileId && mongoose.Types.ObjectId.isValid(resumeFileId)) {
      const f = await UploadedDocument.findOne({ _id: resumeFileId, ownerId: req.user.id, category: 'resume' }).lean();
      if (!f) return res.status(403).json({ message: 'Selected resume file does not belong to you.' });
      verifiedFileId = f._id;
    }

    const app = await JobApplication.create({
      job: linkedJob?._id,
      applicant: req.user.id,
      applyMode: linkedJob ? (linkedJob.applyMode === 'external' ? 'external' : 'in-app') : 'manual',
      applicationSource: linkedJob ? applicationSource : 'external',
      manualCompany: manualCompany ? String(manualCompany).trim() : undefined,
      manualRole: manualRole ? String(manualRole).trim() : undefined,
      manualLocation: manualLocation ? String(manualLocation).trim() : undefined,
      externalUrl: externalUrl ? String(externalUrl).trim() : linkedJob?.externalUrl,
      resumeId: verifiedResumeId,
      resumeFileId: verifiedFileId,
      resumeSnapshot: verifiedResumeSnapshot,
      studentManaged: true,
      appliedAt: status === 'applied' ? new Date() : undefined,
      status,
      nextAction: nextAction ? String(nextAction).trim() : undefined,
      nextActionDate: nextActionDate ? new Date(nextActionDate) : undefined,
      assessmentDate: assessmentDate ? new Date(assessmentDate) : undefined,
      interviewDate: interviewDate ? new Date(interviewDate) : undefined,
      personalNotes: personalNotes ? String(personalNotes).trim() : undefined,
      statusHistory: [{
        eventType: status === 'applied' ? 'application_submitted' : 'status_changed',
        status,
        changedAt: new Date(),
        changedBy: req.user.id,
        note: `Application tracker created (${status})`
      }]
    });

    const roleLabel = linkedJob?.title || app.manualRole || 'Application';
    const companyLabel = linkedJob?.company?.name || app.manualCompany || 'Company';

    if (assessmentDate) {
      await PersonalReminder.create({
        userId: req.user.id,
        title: `Assessment: ${roleLabel} at ${companyLabel}`,
        category: 'other',
        dueAt: new Date(assessmentDate),
        notes: 'Scheduled career assessment'
      }).catch(() => {});
    }
    if (interviewDate) {
      await PersonalReminder.create({
        userId: req.user.id,
        title: `Interview: ${roleLabel} at ${companyLabel}`,
        category: 'other',
        dueAt: new Date(interviewDate),
        notes: 'Scheduled interview'
      }).catch(() => {});
    }

    const populated = await JobApplication.findById(app._id)
      .populate('job', 'title company location workMode jobType applyMode externalUrl applicationDeadline')
      .populate('resumeId', 'title')
      .populate('resumeFileId', 'originalName versionLabel mimeType size')
      .lean();

    res.status(201).json({ application: populated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create application entry', error: err.message });
  }
});

// GET /api/applications/:id - Single application & full chronological timeline (owner only)
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid application ID' });
    }
    const app = await JobApplication.findById(req.params.id)
      .populate('job', 'title company location workMode jobType applyMode externalUrl applicationDeadline status verification')
      .populate('resumeId', 'title')
      .populate('resumeFileId', 'originalName versionLabel mimeType size')
      .lean();

    if (!app) return res.status(404).json({ message: 'Application not found' });
    if (String(app.applicant) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Unauthorized access to private application record' });
    }

    res.json({ application: app });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load application', error: err.message });
  }
});

// PATCH /api/applications/:id - Update tracker notes, dates, status, resume, archive
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid application ID' });
    }
    const app = await JobApplication.findById(req.params.id);
    if (!app) return res.status(404).json({ message: 'Application not found' });

    if (String(app.applicant) !== req.user.id) {
      return res.status(403).json({ message: 'Only the application owner can modify this tracker record' });
    }

    const body = req.body || {};

    if (body.status !== undefined && body.status !== app.status) {
      if (!ALL_STATUSES.includes(body.status)) {
        return res.status(400).json({ message: 'Invalid application status' });
      }
      // On recruiter-managed internal applications, students may only withdraw (not fabricate shortlist/offer)
      if (!app.studentManaged && app.applyMode === 'in-app' && body.status !== 'withdrawn') {
        return res.status(403).json({
          message: 'Internal application selection stages are controlled by the opportunity organizer; you may withdraw or add personal notes/dates.'
        });
      }
      app.status = body.status;
      if (body.status === 'applied' && !app.appliedAt) {
        app.appliedAt = new Date();
      }
      app.statusHistory.push({
        eventType: body.status === 'offered' ? 'offer_received' : 'status_changed',
        status: body.status,
        changedAt: new Date(),
        changedBy: req.user.id,
        note: body.timelineNote ? String(body.timelineNote).trim() : `Status changed to ${body.status.replace('_', ' ')}`
      });
    }

    if (body.resumeId !== undefined) {
      if (body.resumeId) {
        const r = await Resume.findOne({ _id: body.resumeId, user_id: req.user.id }).lean();
        if (!r) return res.status(403).json({ message: 'Resume not owned by user' });
        app.resumeId = r._id;
        app.resumeSnapshot = { title: r.title };
      } else {
        app.resumeId = undefined;
      }
    }

    if (body.resumeFileId !== undefined) {
      if (body.resumeFileId) {
        const f = await UploadedDocument.findOne({ _id: body.resumeFileId, ownerId: req.user.id, category: 'resume' }).lean();
        if (!f) return res.status(403).json({ message: 'Resume file not owned by user' });
        app.resumeFileId = f._id;
      } else {
        app.resumeFileId = undefined;
      }
    }

    if (body.nextAction !== undefined) app.nextAction = String(body.nextAction).trim();
    if (body.nextActionDate !== undefined) app.nextActionDate = body.nextActionDate ? new Date(body.nextActionDate) : undefined;
    if (body.personalNotes !== undefined) app.personalNotes = String(body.personalNotes).trim();
    if (body.outcomeDetails !== undefined) app.outcomeDetails = String(body.outcomeDetails).trim();
    if (typeof body.archived === 'boolean') app.archived = body.archived;

    if (body.assessmentDate !== undefined) {
      app.assessmentDate = body.assessmentDate ? new Date(body.assessmentDate) : undefined;
      if (app.assessmentDate) {
        app.statusHistory.push({
          eventType: 'assessment_scheduled',
          status: app.status,
          changedAt: new Date(),
          changedBy: req.user.id,
          note: `Assessment scheduled for ${app.assessmentDate.toISOString().slice(0, 10)}`
        });
      }
    }
    if (body.interviewDate !== undefined) {
      app.interviewDate = body.interviewDate ? new Date(body.interviewDate) : undefined;
      if (app.interviewDate) {
        app.statusHistory.push({
          eventType: 'interview_scheduled',
          status: app.status,
          changedAt: new Date(),
          changedBy: req.user.id,
          note: `Interview scheduled for ${app.interviewDate.toISOString().slice(0, 10)}`
        });
      }
    }

    await app.save();

    const populated = await JobApplication.findById(app._id)
      .populate('job', 'title company location workMode jobType applyMode externalUrl applicationDeadline status')
      .populate('resumeId', 'title')
      .populate('resumeFileId', 'originalName versionLabel mimeType size')
      .lean();

    res.json({ application: populated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update application', error: err.message });
  }
});

// POST /api/applications/:id/timeline - Append chronological milestone
router.post('/:id/timeline', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid application ID' });
    }
    const app = await JobApplication.findById(req.params.id);
    if (!app) return res.status(404).json({ message: 'Application not found' });
    if (String(app.applicant) !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    const { eventType = 'milestone', note, date } = req.body || {};
    if (!note || !String(note).trim()) {
      return res.status(400).json({ message: 'Timeline note is required' });
    }

    app.statusHistory.push({
      eventType: String(eventType),
      status: app.status,
      changedAt: date ? new Date(date) : new Date(),
      changedBy: req.user.id,
      note: String(note).trim()
    });
    await app.save();
    res.status(201).json({ statusHistory: app.statusHistory });
  } catch (err) {
    res.status(500).json({ message: 'Failed to append timeline entry', error: err.message });
  }
});

// DELETE /api/applications/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid application ID' });
    }
    const app = await JobApplication.findById(req.params.id);
    if (!app) return res.status(404).json({ message: 'Application not found' });
    if (String(app.applicant) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Unauthorized' });
    }
    await JobApplication.deleteOne({ _id: app._id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete application', error: err.message });
  }
});

module.exports = router;
