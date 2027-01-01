const mongoose = require('mongoose');

const feedbackAttachmentSchema = new mongoose.Schema(
  {
    docId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument', default: null },
    label: { type: String, trim: true, maxlength: 140 },
    url: { type: String, trim: true, maxlength: 500 },
    mimeType: { type: String, trim: true, maxlength: 120, default: '' },
    size: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const feedbackFollowUpSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, trim: true, default: 'StudentHub User' },
    authorRole: { type: String, trim: true, default: 'student' },
    isAdminResponse: { type: Boolean, default: false },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const feedbackInternalNoteSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, trim: true, default: 'Admin Staff' },
    authorRole: { type: String, trim: true, default: 'support_staff' },
    note: { type: String, required: true, trim: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const feedbackStatusHistorySchema = new mongoose.Schema(
  {
    fromStatus: { type: String, trim: true, default: '' },
    toStatus: { type: String, required: true, trim: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, trim: true, default: 'System' },
    actorRole: { type: String, trim: true, default: 'system' },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const FEEDBACK_CATEGORIES = [
  'feature_request',
  'ui_feedback',
  'bug_report',
  'general_suggestion',
  'platform_experience',
];

const FEEDBACK_MODULES = [
  'dashboard',
  'learning_workspace',
  'communities',
  'virtual_classrooms',
  'events_calendar',
  'opportunities_placements',
  'ai_assistant',
  'people_messaging',
  'profile_settings',
  'help_support',
  'other',
];

const FEEDBACK_STATUSES = [
  'submitted',
  'new',
  'under_review',
  'planned',
  'in_progress',
  'completed',
  'declined',
  'duplicate',
];

const FEEDBACK_PRIORITIES = ['low', 'medium', 'high', 'critical'];

const productFeedbackSchema = new mongoose.Schema(
  {
    feedbackRef: { type: String, trim: true, unique: true, sparse: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: {
      type: String,
      enum: FEEDBACK_CATEGORIES,
      required: true,
      index: true,
    },
    module: {
      type: String,
      enum: FEEDBACK_MODULES,
      default: 'other',
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    rating: { type: Number, min: 1, max: 5, default: null },
    pageContext: { type: String, trim: true, maxlength: 200, default: '' },
    attachmentUrl: { type: String, trim: true, maxlength: 500, default: '' },
    attachments: [feedbackAttachmentSchema],
    priority: {
      type: String,
      enum: FEEDBACK_PRIORITIES,
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: FEEDBACK_STATUSES,
      default: 'new',
      index: true,
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    duplicateOf: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductFeedback', default: null },
    adminNote: { type: String, trim: true, maxlength: 1500, default: '' },
    followUps: [feedbackFollowUpSchema],
    internalNotes: [feedbackInternalNoteSchema],
    statusHistory: [feedbackStatusHistorySchema],
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

productFeedbackSchema.index({ userId: 1, createdAt: -1 });
productFeedbackSchema.index({ status: 1, category: 1, module: 1, createdAt: -1 });

module.exports = mongoose.model('ProductFeedback', productFeedbackSchema);
module.exports.FEEDBACK_CATEGORIES = FEEDBACK_CATEGORIES;
module.exports.FEEDBACK_MODULES = FEEDBACK_MODULES;
module.exports.FEEDBACK_STATUSES = FEEDBACK_STATUSES;
module.exports.FEEDBACK_PRIORITIES = FEEDBACK_PRIORITIES;
