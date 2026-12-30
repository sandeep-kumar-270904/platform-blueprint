const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const UploadedDocument = require('../../models/UploadedDocument');
const AIDocument = require('../../models/AIDocument');
const {
  PRIVATE_UPLOAD_DIR,
  ensureDir,
  sanitizeOriginalFilename,
  validateUploadedFileContent,
  checkUserStorageQuota,
  safeUnlink,
} = require('../../utils/uploadSecurity');

const aiDocsDir = path.join(PRIVATE_UPLOAD_DIR, 'ai_documents');
ensureDir(aiDocsDir);

const MAX_EXTRACTED_CHARS = 80000;

/**
 * Strips obvious personal contact tokens (emails, bearer tokens) before storing/sending document text.
 */
function scrubSensitiveTokens(text) {
  return String(text || '')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[email-redacted]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[key-redacted]');
}

async function extractTextFromDocument(filePath, detectedCategory) {
  if (detectedCategory === 'pdf') {
    let parser;
    try {
      const buffer = fs.readFileSync(filePath);
      parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      const rawText = String(result?.text || '').trim();
      const pageCount = Number(result?.total || result?.pages?.length || 0);

      if (!rawText) {
        return {
          status: 'failed',
          error: 'No selectable text could be extracted from this PDF (it may contain scanned images only).',
          text: '',
          pageCount,
        };
      }

      const cleaned = scrubSensitiveTokens(rawText).slice(0, MAX_EXTRACTED_CHARS);
      return {
        status: 'completed',
        error: '',
        text: cleaned,
        pageCount,
      };
    } catch (err) {
      const name = String(err?.name || '');
      if (name.includes('Password')) {
        return {
          status: 'failed',
          error: 'This PDF is encrypted or password-protected and cannot be read.',
          text: '',
          pageCount: 0,
        };
      }
      return {
        status: 'failed',
        error: 'Unable to parse PDF content cleanly (the PDF may be corrupted or unsupported).',
        text: '',
        pageCount: 0,
      };
    } finally {
      if (parser && typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => {});
      }
    }
  }

  if (detectedCategory === 'text') {
    try {
      const rawText = fs.readFileSync(filePath, 'utf8').trim();
      if (!rawText) {
        return {
          status: 'failed',
          error: 'The uploaded text file is empty.',
          text: '',
          pageCount: 1,
        };
      }
      return {
        status: 'completed',
        error: '',
        text: scrubSensitiveTokens(rawText).slice(0, MAX_EXTRACTED_CHARS),
        pageCount: 1,
      };
    } catch {
      return {
        status: 'failed',
        error: 'Unable to decode uploaded text file.',
        text: '',
        pageCount: 0,
      };
    }
  }

  return {
    status: 'unsupported',
    error: 'Only text-selectable PDF (.pdf), plain text (.txt), and CSV (.csv) documents are supported for AI extraction.',
    text: '',
    pageCount: 0,
  };
}

async function processUploadedAIDocument({ userId, file, subjectId = null }) {
  if (!file) {
    const err = new Error('Document file is required.');
    err.statusCode = 400;
    throw err;
  }

  const quota = await checkUserStorageQuota(userId, file.size || 0);
  if (!quota.allowed) {
    safeUnlink(file.path);
    const err = new Error('Storage quota exceeded.');
    err.statusCode = 413;
    throw err;
  }

  const validation = validateUploadedFileContent(file.path, file.originalname, ['pdf', 'text']);
  if (!validation.valid) {
    safeUnlink(file.path);
    const err = new Error(validation.reason || 'Unsupported file type.');
    err.statusCode = 400;
    throw err;
  }

  const { cleanName } = sanitizeOriginalFilename(file.originalname);
  const uploadedDoc = await UploadedDocument.create({
    ownerId: userId,
    storageKey: file.filename,
    originalName: cleanName,
    mimeType: validation.detected.mime,
    size: file.size || 0,
    visibility: 'private',
    category: 'general',
  });

  const extraction = await extractTextFromDocument(file.path, validation.detected.category);

  const aiDoc = await AIDocument.create({
    userId,
    uploadedDocId: uploadedDoc._id,
    subjectId: subjectId || null,
    originalName: cleanName,
    mimeType: validation.detected.mime,
    size: file.size || 0,
    extractionStatus: extraction.status,
    extractionError: extraction.error,
    extractedText: extraction.text,
    pageCount: extraction.pageCount,
    charCount: extraction.text.length,
  });

  return aiDoc;
}

module.exports = {
  aiDocsDir,
  processUploadedAIDocument,
  extractTextFromDocument,
};
