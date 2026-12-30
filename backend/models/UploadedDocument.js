const mongoose = require('mongoose');

const uploadedDocumentSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  storageKey: {
    type: String,
    required: true,
    unique: true
  },
  originalName: {
    type: String,
    required: true
  },
  mimeType: {
    type: String,
    required: true
  },
  size: {
    type: Number,
    required: true,
    min: 0
  },
  visibility: {
    type: String,
    enum: ['public', 'private'],
    default: 'public',
    index: true
  },
  category: {
    type: String,
    enum: ['general', 'evidence', 'identity', 'verification', 'scholarship', 'resume'],
    default: 'general'
  },
  versionLabel: {
    type: String,
    trim: true,
    maxlength: 120,
    default: 'General Resume'
  },
  isPreferred: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

module.exports = mongoose.model('UploadedDocument', uploadedDocumentSchema);
