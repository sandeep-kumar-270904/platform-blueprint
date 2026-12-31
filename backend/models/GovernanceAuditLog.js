const mongoose = require('mongoose');

const SENSITIVE_KEY_PATTERN = /(password|pass|token|secret|apikey|api_key|encryptedapikey|authorization|cookie|jwt|otp|pin|creditcard|cvv)/i;

function sanitizeAuditMetadata(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 4) return '[TRUNCATED]';

  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeAuditMetadata(val, depth + 1);
      }
    }
    return out;
  }

  if (typeof value === 'string' && value.length > 800) {
    return value.slice(0, 800) + '…';
  }
  return value;
}

const governanceAuditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorEmail: { type: String, trim: true, default: '' },
    actorRole: { type: String, trim: true, default: 'unknown', index: true },
    action: { type: String, required: true, trim: true, index: true },
    category: {
      type: String,
      enum: [
        'user',
        'rbac',
        'content',
        'report',
        'institution',
        'placement',
        'event',
        'community',
        'announcement',
        'ai',
        'system',
      ],
      default: 'system',
      index: true,
    },
    targetType: { type: String, trim: true, default: '' },
    targetId: { type: String, trim: true, default: '', index: true },
    targetLabel: { type: String, trim: true, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    outcome: {
      type: String,
      enum: ['success', 'denied', 'error'],
      default: 'success',
      index: true,
    },
    ipAddress: { type: String, trim: true, default: '' },
    userAgent: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

governanceAuditLogSchema.index({ createdAt: -1 });
governanceAuditLogSchema.index({ category: 1, createdAt: -1 });
governanceAuditLogSchema.index({ actorId: 1, createdAt: -1 });

// Protect audit records from client/API/model mutation or deletion
const IMMUTABLE_OPS = [
  'findOneAndUpdate',
  'updateOne',
  'updateMany',
  'replaceOne',
  'findOneAndReplace',
  'findOneAndDelete',
  'deleteOne',
  'deleteMany',
];
for (const op of IMMUTABLE_OPS) {
  governanceAuditLogSchema.pre(op, function () {
    throw new Error('GovernanceAuditLog records are immutable');
  });
}

const GovernanceAuditLog = mongoose.model('GovernanceAuditLog', governanceAuditLogSchema);

async function recordAuditLog({
  actorId,
  actorEmail = '',
  actorRole = 'unknown',
  action,
  category = 'system',
  targetType = '',
  targetId = '',
  targetLabel = '',
  metadata = {},
  outcome = 'success',
  req = null,
}) {
  if (!actorId || !action) return null;
  try {
    const rawIp = req?.ip || req?.headers?.['x-forwarded-for'] || '';
    const ipAddress = String(Array.isArray(rawIp) ? rawIp[0] : rawIp).slice(0, 64);
    const userAgent = String(req?.headers?.['user-agent'] || '').slice(0, 220);

    return await GovernanceAuditLog.create({
      actorId,
      actorEmail: String(actorEmail || '').slice(0, 140),
      actorRole: String(actorRole || 'unknown').slice(0, 60),
      action: String(action).slice(0, 120),
      category,
      targetType: String(targetType || '').slice(0, 80),
      targetId: String(targetId || '').slice(0, 120),
      targetLabel: String(targetLabel || '').slice(0, 180),
      metadata: sanitizeAuditMetadata(metadata),
      outcome,
      ipAddress,
      userAgent,
    });
  } catch (err) {
    console.error('Governance audit logging failed:', err.message);
    return null;
  }
}

module.exports = GovernanceAuditLog;
module.exports.GovernanceAuditLog = GovernanceAuditLog;
module.exports.recordAuditLog = recordAuditLog;
module.exports.sanitizeAuditMetadata = sanitizeAuditMetadata;
