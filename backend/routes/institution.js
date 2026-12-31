const express = require('express');
const router = express.Router();
const InstitutionalConfig = require('../models/InstitutionalConfig');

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

module.exports = router;
module.exports.getOrCreateInstitutionalConfig = getOrCreateInstitutionalConfig;
