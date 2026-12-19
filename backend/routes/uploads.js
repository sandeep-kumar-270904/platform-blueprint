const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const isNotBanned = require('../middleware/isNotBanned');
const UploadedDocument = require('../models/UploadedDocument');
const {
  PUBLIC_UPLOAD_DIR,
  PRIVATE_UPLOAD_DIR,
  ensureDir,
  sanitizeOriginalFilename,
  buildSafeStorageFilename,
  validateUploadedFileContent,
  checkUserStorageQuota,
  safeUnlink
} = require('../utils/uploadSecurity');

const processedUploads = new Map();

const privateEvidenceDir = path.join(PRIVATE_UPLOAD_DIR, 'evidence');
ensureDir(PUBLIC_UPLOAD_DIR);
ensureDir(privateEvidenceDir);

const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { message: 'Too many upload requests. Please try again later.' }
});

const publicStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, PUBLIC_UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname))
});

const privateStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, privateEvidenceDir),
  filename: (req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname))
});

const generalFileFilter = (req, file, cb) => {
  const allowedExts = /\.(jpeg|jpg|png|gif|webp|pdf|mp4|webm|mov)$/i;
  const allowedMimes = /^(image\/(jpeg|jpg|png|gif|webp)|application\/pdf|video\/(mp4|webm|quicktime))$/i;
  const { ext } = sanitizeOriginalFilename(file.originalname);

  if (allowedExts.test(ext) && allowedMimes.test(file.mimetype)) {
    return cb(null, true);
  }
  cb(new Error('Invalid file type. Allowed: JPEG, PNG, GIF, WEBP, PDF, MP4, WEBM, MOV.'));
};

const evidenceFileFilter = (req, file, cb) => {
  const allowedExts = /\.(jpeg|jpg|png|webp|pdf)$/i;
  const allowedMimes = /^(image\/(jpeg|jpg|png|webp)|application\/pdf)$/i;
  const { ext } = sanitizeOriginalFilename(file.originalname);

  if (allowedExts.test(ext) && allowedMimes.test(file.mimetype)) {
    return cb(null, true);
  }
  cb(new Error('Invalid evidence file type. Only JPEG, PNG, WEBP, and PDF are allowed.'));
};

const upload = multer({
  storage: publicStorage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max for public media
  fileFilter: generalFileFilter
});

const uploadEvidence = multer({
  storage: privateStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max for evidence/identity docs
  fileFilter: evidenceFileFilter
});

// POST /api/uploads/multiple - Authenticated public media upload (up to 4 files)
router.post('/multiple', auth, isNotBanned, uploadRateLimiter, (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'];
  const cacheKey = idempotencyKey ? `${req.user.id}:${idempotencyKey}` : null;
  if (cacheKey && processedUploads.has(cacheKey)) {
    return res.status(200).json(processedUploads.get(cacheKey));
  }

  upload.array('files', 4)(req, res, async function (err) {
    if (err) {
      return res.status(400).json({ message: 'Validation Failed', errors: [{ field: 'files', message: err.message }] });
    }

    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ message: 'No files uploaded' });
      }

      const incomingTotal = req.files.reduce((sum, f) => sum + (f.size || 0), 0);
      const quota = await checkUserStorageQuota(req.user.id, incomingTotal);
      if (!quota.allowed) {
        req.files.forEach((f) => safeUnlink(f.path));
        return res.status(413).json({ message: 'User storage quota exceeded' });
      }

      const uploadedFiles = [];
      for (const file of req.files) {
        const validation = validateUploadedFileContent(file.path, file.originalname, ['image', 'pdf', 'video']);
        if (!validation.valid) {
          req.files.forEach((f) => safeUnlink(f.path));
          return res.status(400).json({ message: validation.reason });
        }

        let finalUrl = '';
        let storedFilename = file.filename;
        let finalSize = file.size;
        let finalMime = validation.detected.mime;

        if (validation.detected.category === 'image') {
          const optimizedFilename = `optimized-${path.basename(file.filename, path.extname(file.filename))}.jpg`;
          const resizedPath = path.join(PUBLIC_UPLOAD_DIR, optimizedFilename);
          await sharp(file.path)
            .resize({ width: 1200, withoutEnlargement: true })
            .jpeg({ quality: 80 })
            .toFile(resizedPath);

          safeUnlink(file.path);
          storedFilename = optimizedFilename;
          finalSize = fs.statSync(resizedPath).size;
          finalMime = 'image/jpeg';
          finalUrl = `/uploads/${optimizedFilename}`;
        } else {
          finalUrl = `/uploads/${file.filename}`;
        }

        const { cleanName } = sanitizeOriginalFilename(file.originalname);
        await UploadedDocument.create({
          ownerId: req.user.id,
          storageKey: storedFilename,
          originalName: cleanName,
          mimeType: finalMime,
          size: finalSize,
          visibility: 'public',
          category: 'general'
        });

        uploadedFiles.push({
          url: finalUrl,
          metadata: {
            filename: cleanName,
            mimetype: finalMime,
            size: finalSize
          }
        });
      }

      const responsePayload = {
        message: 'Files uploaded successfully',
        files: uploadedFiles
      };

      if (cacheKey) {
        processedUploads.set(cacheKey, responsePayload);
        if (processedUploads.size > 1000) {
          const firstKey = processedUploads.keys().next().value;
          processedUploads.delete(firstKey);
        }
      }

      res.status(200).json(responsePayload);
    } catch (error) {
      if (req.files) req.files.forEach((f) => safeUnlink(f.path));
      res.status(500).json({ message: 'Server error during upload' });
    }
  });
});

// POST /api/uploads - Authenticated single public media upload
router.post('/', auth, isNotBanned, uploadRateLimiter, (req, res) => {
  upload.single('file')(req, res, async function (err) {
    if (err) {
      return res.status(400).json({ message: 'Validation Failed', errors: [{ field: 'file', message: err.message }] });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const quota = await checkUserStorageQuota(req.user.id, req.file.size || 0);
      if (!quota.allowed) {
        safeUnlink(req.file.path);
        return res.status(413).json({ message: 'User storage quota exceeded' });
      }

      const validation = validateUploadedFileContent(req.file.path, req.file.originalname, ['image', 'pdf', 'video']);
      if (!validation.valid) {
        safeUnlink(req.file.path);
        return res.status(400).json({ message: validation.reason });
      }

      const { cleanName } = sanitizeOriginalFilename(req.file.originalname);
      await UploadedDocument.create({
        ownerId: req.user.id,
        storageKey: req.file.filename,
        originalName: cleanName,
        mimeType: validation.detected.mime,
        size: req.file.size,
        visibility: 'public',
        category: 'general'
      });

      const publicUrl = `/uploads/${req.file.filename}`;
      res.status(200).json({
        message: 'File uploaded successfully',
        url: publicUrl,
        metadata: {
          filename: cleanName,
          mimetype: validation.detected.mime,
          size: req.file.size
        }
      });
    } catch (error) {
      safeUnlink(req.file?.path);
      res.status(500).json({ message: 'Server error during upload' });
    }
  });
});

// POST /api/uploads/evidence - Authenticated private identity/verification/evidence upload
router.post('/evidence', auth, isNotBanned, uploadRateLimiter, (req, res) => {
  uploadEvidence.single('file')(req, res, async function (err) {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Validation Failed', errors: [{ field: 'file', message: 'Evidence file cannot exceed 5MB' }] });
      }
      return res.status(400).json({ message: 'Validation Failed', errors: [{ field: 'file', message: err.message }] });
    } else if (err) {
      return res.status(400).json({ message: 'Validation Failed', errors: [{ field: 'file', message: err.message }] });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const quota = await checkUserStorageQuota(req.user.id, req.file.size || 0);
      if (!quota.allowed) {
        safeUnlink(req.file.path);
        return res.status(413).json({ message: 'User storage quota exceeded' });
      }

      const validation = validateUploadedFileContent(req.file.path, req.file.originalname, ['image', 'pdf']);
      if (!validation.valid) {
        safeUnlink(req.file.path);
        return res.status(400).json({ message: validation.reason });
      }

      const { cleanName } = sanitizeOriginalFilename(req.file.originalname);
      const storageKey = `evidence/${req.file.filename}`;
      const doc = await UploadedDocument.create({
        ownerId: req.user.id,
        storageKey,
        originalName: cleanName,
        mimeType: validation.detected.mime,
        size: req.file.size,
        visibility: 'private',
        category: 'evidence'
      });

      const protectedUrl = `/api/uploads/private/${doc._id}`;
      res.status(200).json({
        message: 'Evidence uploaded successfully',
        url: protectedUrl,
        fileId: doc._id,
        metadata: {
          filename: cleanName,
          mimetype: validation.detected.mime,
          size: req.file.size
        }
      });
    } catch (error) {
      safeUnlink(req.file?.path);
      res.status(500).json({ message: 'Server error during upload' });
    }
  });
});

// GET /api/uploads/private/:id - Authorized retrieval of private evidence/verification files
router.get('/private/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid document identifier' });
    }

    const doc = await UploadedDocument.findById(id);
    if (!doc || doc.visibility !== 'private') {
      return res.status(404).json({ message: 'Document not found' });
    }

    const isOwner = doc.ownerId.toString() === req.user.id;
    const isPrivileged =
      req.user.role === 'admin' ||
      req.user.adminRole === 'super' ||
      req.user.adminRole === 'moderator';

    if (!isOwner && !isPrivileged) {
      return res.status(403).json({ message: 'Not authorized to access this document' });
    }

    const resolvedPath = path.resolve(PRIVATE_UPLOAD_DIR, doc.storageKey);
    if (!resolvedPath.startsWith(PRIVATE_UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      return res.status(404).json({ message: 'Document file not found' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${doc.originalName.replace(/"/g, '')}"`);
    return res.sendFile(resolvedPath);
  } catch (error) {
    return res.status(500).json({ message: 'Server error retrieving document' });
  }
});

module.exports = router;
