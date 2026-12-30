const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const isNotBanned = require('../middleware/isNotBanned');
const UploadedDocument = require('../models/UploadedDocument');
const CareerProfile = require('../models/CareerProfile');
const JobApplication = require('../models/JobApplication');
const PlacementRegistration = require('../models/PlacementRegistration');
const Job = require('../models/Job');
const {
  PRIVATE_UPLOAD_DIR,
  ensureDir,
  sanitizeOriginalFilename,
  buildSafeStorageFilename,
  validateUploadedFileContent,
  checkUserStorageQuota,
  safeUnlink
} = require('../utils/uploadSecurity');

const resumeFilesDir = path.join(PRIVATE_UPLOAD_DIR, 'resumes');
ensureDir(resumeFilesDir);

const resumeUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: { message: 'Too many resume uploads. Please wait a few minutes.' }
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, resumeFilesDir),
  filename: (req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname))
});

const fileFilter = (req, file, cb) => {
  const { ext } = sanitizeOriginalFilename(file.originalname);
  const allowedExts = ['.pdf', '.docx'];
  const allowedMimes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];
  if (allowedExts.includes(ext) && allowedMimes.includes(file.mimetype)) {
    return cb(null, true);
  }
  cb(new Error('Invalid resume file type. Only PDF and DOCX files are permitted.'));
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter
});

function formatPublicDoc(doc) {
  return {
    _id: doc._id,
    originalName: doc.originalName,
    versionLabel: doc.versionLabel || 'General Resume',
    isPreferred: Boolean(doc.isPreferred),
    mimeType: doc.mimeType,
    size: doc.size,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt
  };
}

// GET /api/resumes/files - List current user's private resume files
router.get('/', authMiddleware, async (req, res) => {
  try {
    const docs = await UploadedDocument.find({ ownerId: req.user.id, category: 'resume' })
      .sort({ isPreferred: -1, updatedAt: -1 })
      .lean();
    res.json({ files: docs.map(formatPublicDoc) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to list resume files', error: err.message });
  }
});

// POST /api/resumes/files - Upload a private resume file (PDF/DOCX)
router.post('/', authMiddleware, isNotBanned, resumeUploadLimiter, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Resume upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a PDF or DOCX resume file.' });
    }

    try {
      const quota = await checkUserStorageQuota(req.user.id, req.file.size || 0);
      if (!quota.allowed) {
        safeUnlink(req.file.path);
        return res.status(413).json({ message: 'Storage quota exceeded' });
      }

      const check = validateUploadedFileContent(req.file.path, req.file.originalname, ['pdf', 'doc']);
      if (!check.valid) {
        safeUnlink(req.file.path);
        return res.status(400).json({ message: check.reason });
      }

      const { cleanName } = sanitizeOriginalFilename(req.file.originalname);
      const versionLabel = typeof req.body?.versionLabel === 'string' && req.body.versionLabel.trim()
        ? req.body.versionLabel.trim().slice(0, 120)
        : 'General Resume';
      const setPreferred = req.body?.isPreferred === 'true' || req.body?.isPreferred === true;

      if (setPreferred) {
        await UploadedDocument.updateMany(
          { ownerId: req.user.id, category: 'resume', isPreferred: true },
          { $set: { isPreferred: false } }
        );
      }

      const existingCount = await UploadedDocument.countDocuments({ ownerId: req.user.id, category: 'resume' });
      const isPreferred = setPreferred || existingCount === 0;

      const doc = await UploadedDocument.create({
        ownerId: req.user.id,
        storageKey: req.file.filename,
        originalName: cleanName,
        mimeType: check.detected.mime,
        size: req.file.size,
        visibility: 'private',
        category: 'resume',
        versionLabel,
        isPreferred
      });

      if (isPreferred) {
        await CareerProfile.findOneAndUpdate(
          { userId: req.user.id },
          { $set: { preferredResumeFileId: doc._id } },
          { upsert: true }
        );
      }

      res.status(201).json({ file: formatPublicDoc(doc) });
    } catch (e) {
      safeUnlink(req.file.path);
      res.status(500).json({ message: 'Failed to save resume file', error: e.message });
    }
  });
});

// PUT /api/resumes/files/:fileId/replace - Replace underlying file for a resume version
router.put('/:fileId/replace', authMiddleware, isNotBanned, (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.fileId)) {
    return res.status(400).json({ message: 'Invalid file ID' });
  }
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message });
    if (!req.file) return res.status(400).json({ message: 'Replacement file required' });

    try {
      const existing = await UploadedDocument.findOne({
        _id: req.params.fileId,
        ownerId: req.user.id,
        category: 'resume'
      });
      if (!existing) {
        safeUnlink(req.file.path);
        return res.status(404).json({ message: 'Resume file not found' });
      }

      const check = validateUploadedFileContent(req.file.path, req.file.originalname, ['pdf', 'doc']);
      if (!check.valid) {
        safeUnlink(req.file.path);
        return res.status(400).json({ message: check.reason });
      }

      const oldPath = path.join(resumeFilesDir, existing.storageKey);
      safeUnlink(oldPath);

      const { cleanName } = sanitizeOriginalFilename(req.file.originalname);
      existing.storageKey = req.file.filename;
      existing.originalName = cleanName;
      existing.mimeType = check.detected.mime;
      existing.size = req.file.size;
      if (typeof req.body?.versionLabel === 'string' && req.body.versionLabel.trim()) {
        existing.versionLabel = req.body.versionLabel.trim().slice(0, 120);
      }
      await existing.save();

      res.json({ file: formatPublicDoc(existing) });
    } catch (e) {
      safeUnlink(req.file.path);
      res.status(500).json({ message: 'Failed to replace resume file', error: e.message });
    }
  });
});

// PATCH /api/resumes/files/:fileId/preferred - Mark preferred resume file
router.patch('/:fileId/preferred', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.fileId)) {
      return res.status(400).json({ message: 'Invalid file ID' });
    }
    const target = await UploadedDocument.findOne({
      _id: req.params.fileId,
      ownerId: req.user.id,
      category: 'resume'
    });
    if (!target) return res.status(404).json({ message: 'Resume file not found' });

    await UploadedDocument.updateMany(
      { ownerId: req.user.id, category: 'resume' },
      { $set: { isPreferred: false } }
    );
    target.isPreferred = true;
    await target.save();

    await CareerProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { preferredResumeFileId: target._id } },
      { upsert: true }
    );

    res.json({ file: formatPublicDoc(target) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update preferred resume', error: err.message });
  }
});

// GET /api/resumes/files/:fileId/download - Strict private download authorization check
router.get('/:fileId/download', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.fileId)) {
      return res.status(400).json({ message: 'Invalid file ID' });
    }
    const doc = await UploadedDocument.findOne({
      _id: req.params.fileId,
      category: 'resume'
    }).lean();

    if (!doc) {
      return res.status(404).json({ message: 'Resume file not found or has been deleted' });
    }

    const isOwner = String(doc.ownerId) === req.user.id;
    const isAdmin = req.user.role === 'admin';
    let authorizedRecruiter = false;

    if (!isOwner && !isAdmin) {
      // Check if requester is publisher of an opportunity this student applied to with this resume,
      // OR organizer of a placement drive the student registered for with this resume,
      // OR student explicitly granted verified recruiter download access.
      const [appliedJobs, placementRegs, careerProfile] = await Promise.all([
        JobApplication.find({ applicant: doc.ownerId, resumeFileId: doc._id }).select('job').lean(),
        PlacementRegistration.find({ studentId: doc.ownerId, resumeFileId: doc._id }).select('driveId').lean(),
        CareerProfile.findOne({ userId: doc.ownerId }).select('visibility recruiterAccess preferredResumeFileId').lean()
      ]);

      if (appliedJobs.length > 0) {
        const jobIds = appliedJobs.map((a) => a.job).filter(Boolean);
        if (jobIds.length > 0) {
          const ownsOpportunity = await Job.exists({ _id: { $in: jobIds }, postedBy: req.user.id });
          if (ownsOpportunity) authorizedRecruiter = true;
        }
      }
      if (!authorizedRecruiter && placementRegs.length > 0) {
        const PlacementDrive = require('../models/PlacementDrive');
        const ownsDrive = await PlacementDrive.exists({
          _id: { $in: placementRegs.map((r) => r.driveId) },
          organizerId: req.user.id
        });
        if (ownsDrive) authorizedRecruiter = true;
      }
      if (!authorizedRecruiter && careerProfile && String(careerProfile.preferredResumeFileId) === String(doc._id)) {
        const User = require('../models/User');
        const viewer = await User.findById(req.user.id).select('role recruiterProfile').lean();
        const isVerifiedRecruiter =
          viewer?.role === 'recruiter' && viewer?.recruiterProfile?.verificationStatus === 'verified';
        if (
          isVerifiedRecruiter &&
          ['verified_recruiters', 'campus_placement'].includes(careerProfile.visibility) &&
          careerProfile.recruiterAccess?.allowResumeDownload
        ) {
          authorizedRecruiter = true;
        }
      }
    }

    if (!isOwner && !isAdmin && !authorizedRecruiter) {
      return res.status(403).json({ message: 'Forbidden: you do not have permission to access this private resume' });
    }

    const diskPath = path.resolve(resumeFilesDir, path.basename(doc.storageKey));
    if (!diskPath.startsWith(resumeFilesDir) || !fs.existsSync(diskPath)) {
      return res.status(404).json({ message: 'Resume file is no longer available on storage' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.download(diskPath, doc.originalName);
  } catch (err) {
    res.status(500).json({ message: 'Failed to download resume file', error: err.message });
  }
});

// DELETE /api/resumes/files/:fileId - Immediately unlink file & invalidate stale links
router.delete('/:fileId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.fileId)) {
      return res.status(400).json({ message: 'Invalid file ID' });
    }
    const doc = await UploadedDocument.findOne({
      _id: req.params.fileId,
      ownerId: req.user.id,
      category: 'resume'
    });
    if (!doc) return res.status(404).json({ message: 'Resume file not found' });

    const diskPath = path.resolve(resumeFilesDir, path.basename(doc.storageKey));
    safeUnlink(diskPath);
    await UploadedDocument.deleteOne({ _id: doc._id });

    await CareerProfile.updateOne(
      { userId: req.user.id, preferredResumeFileId: doc._id },
      { $set: { preferredResumeFileId: null } }
    );

    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete resume file', error: err.message });
  }
});

module.exports = router;
