const mongoose = require('mongoose');

const aiDocumentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    uploadedDocId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    extractionStatus: {
      type: String,
      enum: ['completed', 'failed', 'unsupported'],
      required: true,
    },
    extractionError: { type: String, default: '' },
    extractedText: { type: String, default: '' },
    pageCount: { type: Number, default: 0 },
    charCount: { type: Number, default: 0 },
    lastAnalyzedAt: { type: Date, default: null },
    lastSummary: { type: String, default: '' },
    keyConcepts: [{ type: String }],
  },
  { timestamps: true }
);

aiDocumentSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('AIDocument', aiDocumentSchema);
