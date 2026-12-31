const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const isNotBanned = require('../middleware/isNotBanned');
const PlacementDrive = require('../models/PlacementDrive');
const PlacementRegistration = require('../models/PlacementRegistration');
const CareerProfile = require('../models/CareerProfile');
const User = require('../models/User');
const Resume = require('../models/Resume');
const UploadedDocument = require('../models/UploadedDocument');
const { evaluateOpportunityEligibility } = require('../services/opportunityEligibilityService');
const { createNotification } = require('../services/notificationService');
const { buildSafeRegex } = require('../utils/regexSafety');
const { hasPermission, resolveGovernanceRole } = require('../config/rbac');
const { recordAuditLog } = require('../models/GovernanceAuditLog');

function canManageDrives(user) {
  return Boolean(user && !user.banned && hasPermission(user, 'manage_placement_drives'));
}

function isPlacementAdmin(user) {
  return Boolean(
    user &&
    !user.banned &&
    (hasPermission(user, 'manage_placement_drives') || hasPermission(user, 'view_placement_applications'))
  );
}

// GET /api/placement-drives - List placement drives with per-student eligibility evaluation
router.get('/', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const { search = '', status = 'active' } = req.query;
    const filter = {};
    if (status === 'all' && isPlacementAdmin(req.user)) {
      // Admin sees all including drafts
    } else if (status === 'closed') {
      filter.status = { $in: ['completed', 'closed'] };
    } else {
      filter.status = { $in: ['open', 'in_progress'] };
    }

    if (search && String(search).trim()) {
      const rx = buildSafeRegex(String(search).trim().slice(0, 80), 'i');
      filter.$or = [{ company: { $regex: rx } }, { role: { $regex: rx } }, { description: { $regex: rx } }];
    }

    const drives = await PlacementDrive.find(filter)
      .sort({ applicationDeadline: 1, createdAt: -1 })
      .lean();

    let user = null;
    let careerProfile = null;
    let regMap = new Map();

    if (req.user?.id) {
      const [u, cp, regs] = await Promise.all([
        User.findById(req.user.id).select('department graduation_year skills verifiedSkills careerGoal').lean(),
        CareerProfile.findOne({ userId: req.user.id }).lean(),
        PlacementRegistration.find({ studentId: req.user.id }).lean()
      ]);
      user = u;
      careerProfile = cp;
      regMap = new Map(regs.map((r) => [String(r.driveId), r]));
    }

    const enriched = drives.map((d) => {
      const myReg = regMap.get(String(d._id));
      const sanitizedReg = myReg
        ? {
            _id: myReg._id,
            status: myReg.status,
            currentRoundNumber: myReg.currentRoundNumber,
            roundStatuses: (myReg.roundStatuses || []).filter((rs) => rs.discloseToStudent !== false),
            disclosedOutcome: myReg.disclosedOutcome,
            createdAt: myReg.createdAt
          }
        : null;
      return {
        ...d,
        eligibility: user ? evaluateOpportunityEligibility(d, user, careerProfile) : null,
        myRegistration: sanitizedReg
      };
    });

    res.json({ drives: enriched });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load placement drives', error: err.message });
  }
});

// GET /api/placement-drives/:id - Drive detail (never leaks other students' selections!)
router.get('/:id', authMiddleware.optionalAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid drive ID' });
    }
    const drive = await PlacementDrive.findById(req.params.id).lean();
    if (!drive) return res.status(404).json({ message: 'Placement drive not found' });

    if (drive.status === 'draft' && !isPlacementAdmin(req.user) && String(drive.organizerId) !== req.user?.id) {
      return res.status(404).json({ message: 'Placement drive not found' });
    }

    let eligibility = null;
    let myRegistration = null;

    if (req.user?.id) {
      const [user, cp, reg] = await Promise.all([
        User.findById(req.user.id).select('department graduation_year skills verifiedSkills careerGoal').lean(),
        CareerProfile.findOne({ userId: req.user.id }).lean(),
        PlacementRegistration.findOne({ driveId: drive._id, studentId: req.user.id }).lean()
      ]);
      eligibility = evaluateOpportunityEligibility(drive, user, cp);
      if (reg) {
        myRegistration = {
          _id: reg._id,
          driveId: reg.driveId,
          status: reg.status,
          currentRoundNumber: reg.currentRoundNumber,
          roundStatuses: (reg.roundStatuses || []).filter((rs) => rs.discloseToStudent !== false),
          disclosedOutcome: reg.disclosedOutcome,
          resumeId: reg.resumeId,
          resumeFileId: reg.resumeFileId,
          createdAt: reg.createdAt
        };
      }
    }

    res.json({ drive, eligibility, myRegistration });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load placement drive', error: err.message });
  }
});

// POST /api/placement-drives - Placement Admin creates drive
router.post('/', authMiddleware, async (req, res) => {
  try {
    if (!canManageDrives(req.user)) {
      return res.status(403).json({ message: 'Only authorized placement administrators can create placement drives.' });
    }

    const body = req.body || {};
    if (!body.company?.trim() || !body.role?.trim() || !body.description?.trim() || !body.applicationDeadline) {
      return res.status(400).json({ message: 'Company, role, description, and application deadline are required.' });
    }

    const drive = await PlacementDrive.create({
      company: String(body.company).trim(),
      companyLogoUrl: body.companyLogoUrl || '',
      role: String(body.role).trim(),
      description: String(body.description).trim(),
      eligibleDepartments: Array.isArray(body.eligibleDepartments) ? body.eligibleDepartments.filter(Boolean) : [],
      eligibleAcademicYears: Array.isArray(body.eligibleAcademicYears) ? body.eligibleAcademicYears.filter(Boolean) : [],
      minCgpa: body.minCgpa !== undefined && body.minCgpa !== '' && body.minCgpa !== null ? Number(body.minCgpa) : null,
      maxBacklogs: body.maxBacklogs !== undefined && body.maxBacklogs !== '' && body.maxBacklogs !== null ? Number(body.maxBacklogs) : null,
      otherConditions: body.otherConditions ? String(body.otherConditions).trim() : '',
      compensation: body.compensation || { display: '', verified: true },
      location: body.location || 'On Campus',
      workMode: ['onsite', 'hybrid', 'remote'].includes(body.workMode) ? body.workMode : 'onsite',
      applicationDeadline: new Date(body.applicationDeadline),
      requiredDocuments: Array.isArray(body.requiredDocuments) ? body.requiredDocuments.filter(Boolean) : [],
      rounds: Array.isArray(body.rounds) && body.rounds.length > 0
        ? body.rounds.map((r, idx) => ({
            roundNumber: idx + 1,
            name: String(r.name || `Round ${idx + 1}`).trim(),
            stageType: r.stageType || 'registration',
            description: r.description || '',
            scheduledAt: r.scheduledAt ? new Date(r.scheduledAt) : undefined,
            locationOrLink: r.locationOrLink || '',
            status: r.status || 'upcoming'
          }))
        : [{ roundNumber: 1, name: 'Registration & Eligibility Screening', stageType: 'registration', status: 'active' }],
      status: ['draft', 'open', 'in_progress', 'completed', 'closed'].includes(body.status) ? body.status : 'open',
      organizerId: req.user.id
    });

    recordAuditLog({
      actorId: req.user.id,
      actorEmail: req.user.email || '',
      actorRole: resolveGovernanceRole(req.user),
      action: 'placement_drive_created',
      category: 'placement',
      targetType: 'placement_drive',
      targetId: String(drive._id),
      targetLabel: `${drive.company} — ${drive.role}`,
      req
    }).catch(() => {});

    res.status(201).json({ drive });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create placement drive', error: err.message });
  }
});

// PUT /api/placement-drives/:id - Placement Admin updates drive
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    if (!canManageDrives(req.user)) {
      return res.status(403).json({ message: 'Placement drive management permission required.' });
    }
    const drive = await PlacementDrive.findById(req.params.id);
    if (!drive) return res.status(404).json({ message: 'Placement drive not found' });

    const body = req.body || {};
    const fields = [
      'company', 'role', 'description', 'eligibleDepartments', 'eligibleAcademicYears',
      'minCgpa', 'maxBacklogs', 'otherConditions', 'compensation', 'location',
      'workMode', 'requiredDocuments', 'rounds', 'status'
    ];
    for (const f of fields) {
      if (body[f] !== undefined) drive[f] = body[f];
    }
    if (body.applicationDeadline) drive.applicationDeadline = new Date(body.applicationDeadline);

    await drive.save();
    recordAuditLog({
      actorId: req.user.id,
      actorEmail: req.user.email || '',
      actorRole: resolveGovernanceRole(req.user),
      action: 'placement_drive_updated',
      category: 'placement',
      targetType: 'placement_drive',
      targetId: String(drive._id),
      targetLabel: `${drive.company} — ${drive.role}`,
      req
    }).catch(() => {});
    res.json({ drive });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update placement drive', error: err.message });
  }
});

// PATCH /api/placement-drives/:id/rounds - Update recruitment round schedule & notify registrants
router.patch('/:id/rounds', authMiddleware, async (req, res) => {
  try {
    if (!canManageDrives(req.user)) {
      return res.status(403).json({ message: 'Placement drive management permission required.' });
    }
    const drive = await PlacementDrive.findById(req.params.id);
    if (!drive) return res.status(404).json({ message: 'Placement drive not found' });

    const { rounds, notifyStudents = false } = req.body || {};
    if (!Array.isArray(rounds) || rounds.length === 0) {
      return res.status(400).json({ message: 'At least one recruitment round is required.' });
    }

    drive.rounds = rounds.map((r, idx) => ({
      roundNumber: Number(r.roundNumber) || idx + 1,
      name: String(r.name || `Round ${idx + 1}`).trim(),
      stageType: r.stageType || 'registration',
      description: String(r.description || '').trim(),
      scheduledAt: r.scheduledAt ? new Date(r.scheduledAt) : undefined,
      locationOrLink: String(r.locationOrLink || '').trim(),
      status: ['upcoming', 'active', 'completed'].includes(r.status) ? r.status : 'upcoming'
    }));
    await drive.save();

    if (notifyStudents) {
      const regs = await PlacementRegistration.find({
        driveId: drive._id,
        status: { $ne: 'withdrawn' }
      }).select('studentId').lean();
      await Promise.all(
        regs.map((r) =>
          createNotification({
            userId: r.studentId,
            type: 'placement_drive_announcement',
            message: `[${drive.company} - ${drive.role}] Recruitment schedule & rounds updated.`,
            actionUrl: `/placement/drives/${drive._id}`
          }).catch(() => {})
        )
      );
    }

    recordAuditLog({
      actorId: req.user.id,
      actorEmail: req.user.email || '',
      actorRole: resolveGovernanceRole(req.user),
      action: 'placement_rounds_updated',
      category: 'placement',
      targetType: 'placement_drive',
      targetId: String(drive._id),
      targetLabel: `${drive.company} — ${drive.role}`,
      metadata: { roundCount: drive.rounds.length, notifyStudents: Boolean(notifyStudents) },
      req
    }).catch(() => {});

    res.json({ drive });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update placement rounds', error: err.message });
  }
});

// POST /api/placement-drives/:id/announcements - Publish drive announcement to registered students
router.post('/:id/announcements', authMiddleware, async (req, res) => {
  try {
    if (!canManageDrives(req.user)) {
      return res.status(403).json({ message: 'Placement administrator permission required.' });
    }
    const { title, message } = req.body || {};
    if (!title?.trim() || !message?.trim()) {
      return res.status(400).json({ message: 'Announcement title and message are required' });
    }
    const drive = await PlacementDrive.findById(req.params.id);
    if (!drive) return res.status(404).json({ message: 'Placement drive not found' });

    drive.announcements.unshift({
      title: String(title).trim(),
      message: String(message).trim(),
      createdBy: req.user.id,
      createdAt: new Date()
    });
    await drive.save();

    const regs = await PlacementRegistration.find({
      driveId: drive._id,
      status: { $ne: 'withdrawn' }
    }).select('studentId').lean();

    await Promise.all(
      regs.map((r) =>
        createNotification({
          userId: r.userId || r.studentId,
          type: 'placement_drive_announcement',
          message: `[${drive.company} - ${drive.role}] ${title.trim()}`,
          actionUrl: `/placement/drives/${drive._id}`
        }).catch(() => {})
      )
    );

    res.status(201).json({ announcements: drive.announcements });
  } catch (err) {
    res.status(500).json({ message: 'Failed to publish announcement', error: err.message });
  }
});

// POST /api/placement-drives/:id/register - Student registers enforcing eligibility & deadline
router.post('/:id/register', authMiddleware, isNotBanned, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid drive ID' });
    }
    const drive = await PlacementDrive.findById(req.params.id);
    if (!drive) return res.status(404).json({ message: 'Placement drive not found' });

    if (!['open', 'in_progress'].includes(drive.status)) {
      return res.status(400).json({ message: `Registrations are closed for this drive (${drive.status}).` });
    }
    if (drive.applicationDeadline && new Date(drive.applicationDeadline) < new Date()) {
      return res.status(400).json({ message: 'Drive registration deadline has passed.' });
    }

    const existing = await PlacementRegistration.findOne({ driveId: drive._id, studentId: req.user.id });
    if (existing) {
      return res.status(409).json({ message: 'You are already registered for this drive.' });
    }

    const [user, cp] = await Promise.all([
      User.findById(req.user.id).select('department graduation_year skills verifiedSkills careerGoal').lean(),
      CareerProfile.findOne({ userId: req.user.id }).lean()
    ]);

    const eligibility = evaluateOpportunityEligibility(drive, user, cp);
    if (eligibility.state === 'not_eligible') {
      return res.status(403).json({
        message: 'You do not meet the stated eligibility requirements for this placement drive.',
        eligibility
      });
    }

    const hasStrictAcademicReq =
      (drive.eligibleDepartments?.length || 0) > 0 ||
      (drive.eligibleAcademicYears?.length || 0) > 0 ||
      typeof drive.minCgpa === 'number' ||
      typeof drive.maxBacklogs === 'number';

    if (hasStrictAcademicReq && eligibility.missingProfileFields.length > 0) {
      return res.status(400).json({
        message: `Complete your Career Profile before registering (${eligibility.missingProfileFields.join(', ')}) so eligibility can be verified.`,
        eligibility
      });
    }

    const { resumeId, resumeFileId, answers } = req.body || {};
    let verifiedResumeId = null;
    if (resumeId && mongoose.Types.ObjectId.isValid(resumeId)) {
      const ownsResume = await Resume.exists({ _id: resumeId, user_id: req.user.id });
      if (!ownsResume) return res.status(403).json({ message: 'Selected resume does not belong to you.' });
      verifiedResumeId = resumeId;
    }

    let verifiedFileId = null;
    if (resumeFileId && mongoose.Types.ObjectId.isValid(resumeFileId)) {
      const ownsFile = await UploadedDocument.exists({ _id: resumeFileId, ownerId: req.user.id, category: 'resume' });
      if (!ownsFile) return res.status(403).json({ message: 'Selected resume file does not belong to you.' });
      verifiedFileId = resumeFileId;
    }

    const initialRounds = (drive.rounds || []).map((r) => ({
      roundNumber: r.roundNumber,
      roundName: r.name,
      status: r.roundNumber === 1 ? 'shortlisted' : 'pending',
      discloseToStudent: true,
      updatedAt: new Date()
    }));

    const registration = await PlacementRegistration.create({
      driveId: drive._id,
      studentId: req.user.id,
      resumeId: verifiedResumeId,
      resumeFileId: verifiedFileId,
      answers: Array.isArray(answers) ? answers : [],
      currentRoundNumber: 1,
      status: 'registered',
      roundStatuses: initialRounds
    });

    await PlacementDrive.findByIdAndUpdate(drive._id, { $inc: { registrationCount: 1 } });

    createNotification({
      userId: req.user.id,
      type: 'placement_drive_registered',
      message: `Registered for ${drive.company} (${drive.role}) placement drive.`,
      actionUrl: `/placement/drives/${drive._id}`
    }).catch(() => {});

    res.status(201).json({ registration });
  } catch (err) {
    res.status(500).json({ message: 'Failed to register for placement drive', error: err.message });
  }
});

// GET /api/placement-drives/:id/my-status - Student views strictly their own registration status
router.get('/:id/my-status', authMiddleware, async (req, res) => {
  try {
    const reg = await PlacementRegistration.findOne({
      driveId: req.params.id,
      studentId: req.user.id
    }).lean();
    if (!reg) return res.status(404).json({ message: 'Not registered in this placement drive' });

    res.json({
      registration: {
        _id: reg._id,
        driveId: reg.driveId,
        status: reg.status,
        currentRoundNumber: reg.currentRoundNumber,
        roundStatuses: (reg.roundStatuses || []).filter((rs) => rs.discloseToStudent !== false),
        disclosedOutcome: reg.disclosedOutcome,
        createdAt: reg.createdAt
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch registration status', error: err.message });
  }
});

// GET /api/placement-drives/:id/registrations - Placement Admin views all applicants
router.get('/:id/registrations', authMiddleware, async (req, res) => {
  try {
    if (!isPlacementAdmin(req.user)) {
      return res.status(403).json({ message: 'Placement administrator permission required.' });
    }
    const regs = await PlacementRegistration.find({ driveId: req.params.id })
      .populate('studentId', 'full_name username email university department graduation_year')
      .populate('resumeId', 'title')
      .populate('resumeFileId', 'originalName versionLabel mimeType size')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ registrations: regs });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch registrations', error: err.message });
  }
});

// PATCH /api/placement-drives/:id/registrations/:regId - Admin updates student round progression & outcome
router.patch('/:id/registrations/:regId', authMiddleware, async (req, res) => {
  try {
    if (!canManageDrives(req.user)) {
      return res.status(403).json({ message: 'Placement drive management permission required.' });
    }

    const reg = await PlacementRegistration.findOne({ _id: req.params.regId, driveId: req.params.id });
    if (!reg) return res.status(404).json({ message: 'Registration not found' });

    const { status, currentRoundNumber, roundNumber, roundStatus, feedback, discloseToStudent, disclosedOutcome } = req.body || {};

    if (status && ['registered', 'shortlisted', 'in_round', 'selected', 'not_selected', 'withdrawn'].includes(status)) {
      reg.status = status;
    }
    if (typeof currentRoundNumber === 'number') {
      reg.currentRoundNumber = currentRoundNumber;
    }
    if (typeof disclosedOutcome === 'string') {
      reg.disclosedOutcome = disclosedOutcome.trim();
    }

    if (roundNumber !== undefined && roundStatus) {
      const idx = reg.roundStatuses.findIndex((rs) => rs.roundNumber === Number(roundNumber));
      const updateEntry = {
        roundNumber: Number(roundNumber),
        roundName: `Round ${roundNumber}`,
        status: roundStatus,
        feedback: feedback ? String(feedback).trim() : '',
        discloseToStudent: discloseToStudent !== false,
        updatedAt: new Date(),
        updatedBy: req.user.id
      };
      if (idx >= 0) {
        updateEntry.roundName = reg.roundStatuses[idx].roundName || updateEntry.roundName;
        reg.roundStatuses[idx] = updateEntry;
      } else {
        reg.roundStatuses.push(updateEntry);
      }
    }

    await reg.save();

    createNotification({
      userId: reg.studentId,
      type: 'placement_round_updated',
      message: `Your placement drive status was updated to ${reg.status.replace('_', ' ')}.`,
      actionUrl: `/placement/drives/${req.params.id}`
    }).catch(() => {});

    res.json({ registration: reg });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update registration stage', error: err.message });
  }
});

// GET /api/placement-drives/:id/export - Authorized admin CSV export
router.get('/:id/export', authMiddleware, async (req, res) => {
  try {
    if (!isPlacementAdmin(req.user)) {
      return res.status(403).json({ message: 'Placement administrator permission required to export reports.' });
    }
    const drive = await PlacementDrive.findById(req.params.id).lean();
    if (!drive) return res.status(404).json({ message: 'Placement drive not found' });

    const regs = await PlacementRegistration.find({ driveId: drive._id })
      .populate('studentId', 'full_name email department graduation_year')
      .lean();

    const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = ['Student Name,Email,Department,Year,Current Round,Status,Disclosed Outcome,Registered At'];
    for (const r of regs) {
      rows.push([
        csvEscape(r.studentId?.full_name || 'Student'),
        csvEscape(r.studentId?.email || ''),
        csvEscape(r.studentId?.department || ''),
        csvEscape(r.studentId?.graduation_year || ''),
        csvEscape(r.currentRoundNumber),
        csvEscape(r.status),
        csvEscape(r.disclosedOutcome || ''),
        csvEscape(r.createdAt ? new Date(r.createdAt).toISOString() : '')
      ].join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="placement_drive_${drive._id}.csv"`);
    res.send(rows.join('\n'));
  } catch (err) {
    res.status(500).json({ message: 'Failed to export report', error: err.message });
  }
});

module.exports = router;
