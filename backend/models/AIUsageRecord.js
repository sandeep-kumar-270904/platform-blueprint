const mongoose = require('mongoose');

const aiUsageRecordSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: ['gemini', 'openai_compatible', 'none'], default: 'gemini' },
    model: { type: String, default: 'gemini-2.5-flash' },
    feature: { type: String, required: true, index: true },
    keySource: { type: String, enum: ['env', 'platform_config', 'user_credential', 'none'], default: 'env' },
    status: { type: String, enum: ['success', 'failed', 'unavailable', 'rate_limited'], required: true },
    tokenSource: { type: String, enum: ['provider_reported', 'estimated', 'none'], default: 'estimated' },
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    errorCode: { type: String, default: '' },
  },
  { timestamps: true }
);

aiUsageRecordSchema.index({ userId: 1, createdAt: -1 });
aiUsageRecordSchema.index({ feature: 1, createdAt: -1 });

module.exports = mongoose.model('AIUsageRecord', aiUsageRecordSchema);
