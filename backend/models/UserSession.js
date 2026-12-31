const mongoose = require('mongoose');

const userSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sessionId: { type: String, required: true, unique: true, index: true },
    tokenHash: { type: String, required: true, index: true },
    deviceOs: { type: String, default: 'Unknown OS', trim: true, maxlength: 80 },
    deviceBrowser: { type: String, default: 'Browser', trim: true, maxlength: 80 },
    region: { type: String, default: 'Unknown', trim: true, maxlength: 80 },
    ipAddress: { type: String, default: '', trim: true, maxlength: 64 },
    userAgent: { type: String, default: '', trim: true, maxlength: 240 },
    isRevoked: { type: Boolean, default: false, index: true },
    revokedAt: { type: Date, default: null },
    lastUsedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
userSessionSchema.index({ userId: 1, isRevoked: 1, lastUsedAt: -1 });

module.exports = mongoose.model('UserSession', userSessionSchema);
