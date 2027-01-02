const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const InstitutionalConfig = require('../models/InstitutionalConfig');
const InstitutionalInquiry = require('../models/InstitutionalInquiry');
const Institution = require('../models/Institution');

const inquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: { message: 'Too many institutional inquiries submitted recently. Please wait before trying again.' },
});

async function getOrCreateInstitutionalConfig() {
  let cfg = await InstitutionalConfig.findOne({ configKey: 'default' }).lean();
  if (!cfg) {
    const created = await InstitutionalConfig.create({
      configKey: 'default',
      departments: [
        { code: 'CSE', name: 'Computer Science & Engineering', active: true },
        { code: 'ECE', name: 'Electronics & Communication Engineering', active: true },
        { code: 'IT', name: 'Information Technology', active: true },
      ],
      programs: [
        {
          code: 'BTECH',
          name: 'Bachelor of Technology',
          degreeLevel: 'Undergraduate',
          durationYears: 4,
          departmentCode: 'CSE',
          active: true,
        },
      ],
      batches: [{ label: '2023-2027', departmentCode: 'CSE', graduationYear: 2027, active: true }],
    });
    cfg = created.toObject();
  }
  return cfg;
}

// Public non-sensitive institutional structure endpoint so campus options are never hardcoded
router.get('/config', async (_req, res) => {
  try {
    const cfg = await getOrCreateInstitutionalConfig();
    return res.json({
      institutionName: cfg.institutionName,
      shortCode: cfg.shortCode,
      academicSystem: cfg.academicSystem,
      currentAcademicYear: cfg.currentAcademicYear,
      currentSemester: cfg.currentSemester,
      departments: (cfg.departments || []).filter((d) => d.active !== false),
      programs: (cfg.programs || []).filter((p) => p.active !== false),
      academicYears: cfg.academicYears || [],
      sections: cfg.sections || [],
      semesters: cfg.semesters || [],
      batches: (cfg.batches || []).filter((b) => b.active !== false),
      featureFlags: cfg.featureFlags || {},
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load institutional structure', error: err.message });
  }
});

// Public institutional pilot & onboarding inquiry submission (Phase 11A / 11E)
router.post('/inquiries', inquiryLimiter, async (req, res) => {
  try {
    const b = req.body || {};
    const institutionName = String(b.institutionName || '').trim().slice(0, 160);
    const contactName = String(b.contactName || '').trim().slice(0, 120);
    const contactEmail = String(b.contactEmail || '').trim().toLowerCase().slice(0, 160);
    const roleTitle = String(b.roleTitle || 'Faculty / Coordinator').trim().slice(0, 100);
    const domain = String(b.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].slice(0, 120);
    const message = String(b.message || '').trim().slice(0, 2000);
    const estimatedStudentsRaw = b.estimatedStudents !== undefined && b.estimatedStudents !== '' ? Number(b.estimatedStudents) : null;

    if (institutionName.length < 2 || contactName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || message.length < 10) {
      return res.status(400).json({
        message: 'Institution name, contact name, valid contact email, and inquiry details (at least 10 characters) are required.',
      });
    }

    const estimatedStudents =
      estimatedStudentsRaw !== null && Number.isFinite(estimatedStudentsRaw) && estimatedStudentsRaw >= 1
        ? Math.min(500000, Math.round(estimatedStudentsRaw))
        : null;

    const inquiry = await InstitutionalInquiry.create({
      institutionName,
      contactName,
      contactEmail,
      roleTitle,
      domain,
      estimatedStudents,
      pilotInterest: b.pilotInterest !== false,
      message,
      status: 'new',
    });

    return res.status(201).json({
      message: 'Institutional inquiry received. A platform administrator will review and follow up.',
      inquiry: {
        _id: inquiry._id,
        institutionName: inquiry.institutionName,
        status: inquiry.status,
        createdAt: inquiry.createdAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to submit institutional inquiry', error: err.message });
  }
});

// Public directory of active onboarded institutions (non-sensitive summary only)
router.get('/directory', async (_req, res) => {
  try {
    const institutions = await Institution.find({ status: { $in: ['active', 'trial'] } })
      .select('name domain status createdAt')
      .sort({ name: 1 })
      .limit(50)
      .lean();
    return res.json({ institutions });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load institutions', error: err.message });
  }
});

module.exports = router;
module.exports.getOrCreateInstitutionalConfig = getOrCreateInstitutionalConfig;
