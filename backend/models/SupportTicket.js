const mongoose = require('mongoose');

const attachmentSubSchema = new mongoose.Schema(
  {
    docId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument', default: null },
    label: { type: String, trim: true, maxlength: 140 },
    url: { type: String, trim: true, maxlength: 500 },
    mimeType: { type: String, trim: true, maxlength: 120, default: '' },
    size: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const supportReplySchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, trim: true, default: 'StudentHub User' },
    authorRole: { type: String, trim: true, default: 'student' },
    isStaffReply: { type: Boolean, default: false },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    attachments: [attachmentSubSchema],
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const internalNoteSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, trim: true, default: 'Support Staff' },
    authorRole: { type: String, trim: true, default: 'support_staff' },
    note: { type: String, required: true, trim: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 180 },
    category: {
      type: String,
      enum: [
        'account_profile',
        'learning_workspace',
        'communities',
        'virtual_classrooms',
        'events_calendar',
        'opportunities_placements',
        'ai_assistant',
        'privacy_security',
        'technical_issue',
        'other',
      ],
      default: 'other',
      index: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'waiting_for_user', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    escalated: { type: Boolean, default: false, index: true },
    escalatedAt: { type: Date, default: null },
    escalatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    escalationReason: { type: String, trim: true, maxlength: 1000, default: '' },
    resolutionSummary: { type: String, trim: true, maxlength: 2000, default: '' },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    attachments: [attachmentSubSchema],
    replies: [supportReplySchema],
    internalNotes: [internalNoteSchema],
    reopenedCount: { type: Number, default: 0, min: 0 },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

supportTicketSchema.index({ userId: 1, createdAt: -1 });
supportTicketSchema.index({ status: 1, priority: -1, lastActivityAt: -1 });
supportTicketSchema.index({ assignedTo: 1, status: 1, lastActivityAt: -1 });

module.exports = mongoose.model('SupportTicket', supportTicketSchema);
