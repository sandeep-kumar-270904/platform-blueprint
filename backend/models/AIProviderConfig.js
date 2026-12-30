const mongoose = require('mongoose');

const aiProviderConfigSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: ['platform', 'user'],
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    provider: {
      type: String,
      enum: ['gemini', 'openai_compatible'],
      default: 'gemini',
    },
    model: {
      type: String,
      default: 'gemini-2.5-flash',
      trim: true,
    },
    endpointUrl: {
      type: String,
      default: '',
      trim: true,
    },
    encryptedApiKey: {
      type: String,
      default: '',
    },
    maskedKey: {
      type: String,
      default: '',
    },
    isEnabled: {
      type: Boolean,
      default: true,
    },
    dailyLimitPerUser: {
      type: Number,
      default: 40,
      min: 1,
      max: 500,
    },
    allowUserProvidedKeys: {
      type: Boolean,
      default: true,
    },
    lastValidatedAt: {
      type: Date,
      default: null,
    },
    validationStatus: {
      type: String,
      enum: ['unvalidated', 'valid', 'invalid'],
      default: 'unvalidated',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

aiProviderConfigSchema.index({ scope: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('AIProviderConfig', aiProviderConfigSchema);
