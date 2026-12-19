const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const rateLimit = require('express-rate-limit');
const authMiddleware = require('../middleware/auth');
const resumeController = require('../controllers/resumeController');
const ResumeChecklistProgress = require('../models/ResumeChecklistProgress');
const { PRIVATE_UPLOAD_DIR, ensureDir, sanitizeOriginalFilename, buildSafeStorageFilename } = require('../utils/uploadSecurity');

const resumeUploadDir = path.join(PRIVATE_UPLOAD_DIR, 'resumes');
ensureDir(resumeUploadDir);

// Multer config storing parsed resumes in private storage with strict filter & limits
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, resumeUploadDir),
    filename: (req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname))
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const { ext } = sanitizeOriginalFilename(file.originalname);
    const allowedExts = ['.pdf', '.txt', '.docx'];
    if (
      allowedExts.includes(ext) &&
      (file.mimetype === 'application/pdf' ||
        file.mimetype === 'text/plain' ||
        file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    ) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, TXT, DOCX allowed.'));
    }
  }
});

// Rate limiter for shared links to prevent brute-forcing passwords
const shareLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 attempts per `window`
  message: { message: 'Too many requests, please try again later.' }
});

// Public routes (must be BEFORE authMiddleware)
router.post('/shared/:linkId', shareLinkLimiter, resumeController.getSharedResume);
router.post('/shared/:linkId/export', shareLinkLimiter, resumeController.trackPublicExport);
router.get('/shared/:linkId/qr', resumeController.getSharedResumeQR);

// All other resume routes require authentication
router.use(authMiddleware);

router.get('/insights', resumeController.getInsights);
router.get('/', resumeController.getResumes);

// Resume Checklist Progress
router.get('/checklist', async (req, res) => {
  try {
    let progress = await ResumeChecklistProgress.findOne({ user_id: req.user.id });
    if (!progress) {
      progress = new ResumeChecklistProgress({ user_id: req.user.id, checkedItems: [] });
      await progress.save();
    }
    res.json(progress);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/checklist/toggle', async (req, res) => {
  try {
    const { itemId } = req.body;
    let progress = await ResumeChecklistProgress.findOne({ user_id: req.user.id });
    if (!progress) {
      progress = new ResumeChecklistProgress({ user_id: req.user.id, checkedItems: [] });
    }

    const hasItem = progress.checkedItems.includes(itemId);
    if (hasItem) {
      progress.checkedItems = progress.checkedItems.filter(i => i !== itemId);
    } else {
      progress.checkedItems.push(itemId);
    }

    await progress.save();
    res.json(progress);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Phase 8 Routes
router.get('/discovery', resumeController.getDiscoveryFeed);
router.post('/trigger-health-nudges', resumeController.triggerHealthNudges);
router.post('/:id/discovery-view', resumeController.trackDiscoveryView);
router.get('/:id/completeness', resumeController.getCompleteness);
router.post('/:id/translate', resumeController.translateResume);

// Phase 16: Backup
router.post('/backup/settings', resumeController.updateBackupSettings);
router.get('/backup/download', resumeController.downloadFullBackup);

router.post('/', resumeController.createResume);
router.post('/import/file', upload.single('file'), resumeController.importFromFile);
router.get('/:id', resumeController.getResumeById);
router.put('/:id', resumeController.updateResume);
router.delete('/:id', resumeController.deleteResume);
router.post('/:id/duplicate', resumeController.duplicateResume);
router.post('/:id/tailor', resumeController.tailorResume);
router.post('/:id/linkedin-export', resumeController.exportLinkedIn);
router.post('/:id/default', resumeController.setDefaultResume);
router.post('/:id/score', resumeController.scoreResume);
router.post('/:id/share', resumeController.toggleSharing);
router.post('/:id/export', resumeController.trackExport);
router.get('/:id/export/:format', resumeController.exportFormat);
router.get('/:id/versions', resumeController.getVersions);
router.post('/:id/versions/:vid/restore', resumeController.restoreVersion);


router.post('/:id/edit-propose', resumeController.proposeResumeEdit);


// Phase 10
router.get('/insights/benchmark', authMiddleware, resumeController.getIndustryBenchmark);
router.put('/:id/archive', authMiddleware, resumeController.archiveResume);
router.put('/:id/restore', authMiddleware, resumeController.unarchiveResume);

router.post('/:id/narrative', authMiddleware, resumeController.generateNarrative);


// POST /api/resumes/:id/panic-rebuild
router.post('/:id/panic-rebuild', authMiddleware, resumeController.panicRebuild);

// Phase 16: Anonymization
router.post('/:id/export/anonymous', authMiddleware, resumeController.exportAnonymousVariant);

module.exports = router;
