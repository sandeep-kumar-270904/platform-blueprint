const mongoose = require('mongoose');

const internalNoteSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, trim: true, default: '' },
    note: { type: String, required: true, trim: true, maxlength: 1500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const statusHistorySchema = new mongoose.Schema(
  {
    fromStatus: { type: String, trim: true, default: null },
    toStatus: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true },
    reason: { type: String, trim: true, maxlength: 1500, default: '' },
    internalNote: { type: String, trim: true, maxlength: 1500, default: '' },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, trim: true, default: '' },
    actorRole: { type: String, trim: true, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const governanceReportSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: [
        'inappropriate_content',
        'inappropriate_post',
        'harassment',
        'spam',
        'misleading_opportunity',
        'suspicious_account',
        'abusive_behavior',
        'abusive_message',
        'inappropriate_resource',
        'community_misuse',
        'policy_violation',
      ],
      default: 'policy_violation',
      index: true,
    },
    targetType: {
      type: String,
      enum: [
        'user',
        'note',
        'learning_resource',
        'community',
        'community_post',
        'community_comment',
        'study_group',
        'team',
        'classroom',
        'event',
        'opportunity',
        'interview_experience',
        'message',
      ],
      required: true,
      index: true,
    },
    targetId: { type: String, required: true, trim: true, index: true },
    targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    targetTitle: { type: String, trim: true, default: '' },
    targetExcerpt: { type: String, trim: true, default: '' },

    reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 400 },
    details: { type: String, trim: true, maxlength: 2000, default: '' },
    evidenceReferences: {
      type: [{ type: String, trim: true, maxlength: 400 }],
      default: [],
    },

    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'assigned', 'action_required', 'resolved', 'dismissed'],
      default: 'submitted',
      index: true,
    },
    assignedModeratorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    internalNotes: [internalNoteSchema],
    statusHistory: [statusHistorySchema],
    resolutionSummary: { type: String, trim: true, maxlength: 1500, default: '' },
    resolutionAction: { type: String, trim: true, default: '' },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

governanceReportSchema.index({ status: 1, priority: -1, createdAt: -1 });
governanceReportSchema.index({ category: 1, status: 1, createdAt: -1 });
// Prevent unlimited duplicate active reports from the same user for the same target
governanceReportSchema.index(
  { reporterId: 1, targetType: 1, targetId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['submitted', 'under_review', 'assigned', 'action_required'] },
    },
  }
);

module.exports = mongoose.model('GovernanceReport', governanceReportSchema);
