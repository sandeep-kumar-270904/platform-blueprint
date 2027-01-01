const mongoose = require('mongoose');

const AuthEventSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  eventType: { 
    type: String, 
    enum: [
      'login_success',
      'login_failed',
      'logout',
      'password_changed',
      'email_change_requested',
      'email_changed',
      'session_revoked',
      'sessions_revoked_all',
      'account_deactivated',
      'account_reactivated',
      'account_deletion_requested',
      'account_deletion_cancelled',
      'account_deleted',
      'account_linked',
      'oauth_unlinked',
      'data_exported'
    ],
    required: true
  },
  ipAddress: { type: String },
  userAgent: { type: String },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now, index: true }
});

module.exports = mongoose.model('AuthEvent', AuthEventSchema);
