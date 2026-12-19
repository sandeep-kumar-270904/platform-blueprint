const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const UploadedDocument = require('../models/UploadedDocument');

const PUBLIC_UPLOAD_DIR = path.resolve(__dirname, '../uploads');
const PRIVATE_UPLOAD_DIR = path.resolve(__dirname, '../private_uploads');

const DEFAULT_USER_QUOTA_BYTES = 100 * 1024 * 1024; // 100MB per user

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function sanitizeOriginalFilename(originalname) {
  const base = path.basename(String(originalname || 'file')).replace(/[\x00-\x1f\x7f]/g, '');
  const ext = path.extname(base).toLowerCase().replace(/[^.a-z0-9]/g, '');
  const stem = path
    .basename(base, path.extname(base))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60) || 'file';
  return { stem, ext, cleanName: `${stem}${ext}` };
}

function buildSafeStorageFilename(originalname) {
  const { ext } = sanitizeOriginalFilename(originalname);
  return `${Date.now()}-${crypto.randomUUID()}${ext}`;
}

function detectFileTypeFromMagicBytes(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead === 0) return null;

    // JPEG: FF D8 FF
    if (bytesRead >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { ext: '.jpg', mime: 'image/jpeg', category: 'image' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
    ) {
      return { ext: '.png', mime: 'image/png', category: 'image' };
    }
    // GIF: GIF8
    if (bytesRead >= 4 && buf.slice(0, 4).toString('ascii') === 'GIF8') {
      return { ext: '.gif', mime: 'image/gif', category: 'image' };
    }
    // WEBP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { ext: '.webp', mime: 'image/webp', category: 'image' };
    }
    // PDF: %PDF-
    if (bytesRead >= 5 && buf.slice(0, 5).toString('ascii') === '%PDF-') {
      return { ext: '.pdf', mime: 'application/pdf', category: 'pdf' };
    }
    // WebM: 1A 45 DF A3
    if (bytesRead >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      return { ext: '.webm', mime: 'video/webm', category: 'video' };
    }
    // MP4 / MOV: ....ftyp
    if (bytesRead >= 8 && buf.slice(4, 8).toString('ascii') === 'ftyp') {
      return { ext: '.mp4', mime: 'video/mp4', category: 'video' };
    }
    // DOCX (ZIP container PK\x03\x04)
    if (bytesRead >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
      return {
        ext: '.docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        category: 'doc'
      };
    }
    // Legacy DOC (OLE2 D0 CF 11 E0)
    if (bytesRead >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) {
      return { ext: '.doc', mime: 'application/msword', category: 'doc' };
    }

    // Plain text / CSV: ensure no NUL bytes
    let hasNull = false;
    for (let i = 0; i < bytesRead; i++) {
      if (buf[i] === 0x00) {
        hasNull = true;
        break;
      }
    }
    if (!hasNull) {
      return { ext: '.txt', mime: 'text/plain', category: 'text' };
    }

    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function validateUploadedFileContent(filePath, originalname, allowedCategories) {
  const { ext } = sanitizeOriginalFilename(originalname);
  const detected = detectFileTypeFromMagicBytes(filePath);
  if (!detected) {
    return { valid: false, reason: 'Unrecognized or unsupported file content' };
  }
  if (!allowedCategories.includes(detected.category)) {
    return { valid: false, reason: `File content (${detected.mime}) is not allowed for this upload type` };
  }

  // Ensure declared extension matches detected category
  const extByCategory = {
    image: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
    pdf: ['.pdf'],
    video: ['.mp4', '.webm', '.mov'],
    doc: ['.doc', '.docx'],
    text: ['.txt', '.csv']
  };
  const validExts = extByCategory[detected.category] || [];
  if (!validExts.includes(ext)) {
    return { valid: false, reason: 'File extension does not match actual file content' };
  }

  return { valid: true, detected };
}

async function checkUserStorageQuota(userId, incomingBytes, maxQuotaBytes = DEFAULT_USER_QUOTA_BYTES) {
  if (!userId) return { allowed: false, usedBytes: 0 };
  const result = await UploadedDocument.aggregate([
    { $match: { ownerId: new (require('mongoose').Types.ObjectId)(userId) } },
    { $group: { _id: null, totalBytes: { $sum: '$size' } } }
  ]);
  const usedBytes = result[0]?.totalBytes || 0;
  return {
    allowed: usedBytes + incomingBytes <= maxQuotaBytes,
    usedBytes,
    maxQuotaBytes
  };
}

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup failures
  }
}

module.exports = {
  PUBLIC_UPLOAD_DIR,
  PRIVATE_UPLOAD_DIR,
  DEFAULT_USER_QUOTA_BYTES,
  ensureDir,
  sanitizeOriginalFilename,
  buildSafeStorageFilename,
  detectFileTypeFromMagicBytes,
  validateUploadedFileContent,
  checkUserStorageQuota,
  safeUnlink
};
