const mongoose = require('mongoose');

const supportReplySchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, trim: true, default: 'StudentHub User' },
    authorRole: { type: String, trim: true, default: 'student' },
    isStaffReply: { type: Boolean, default: false },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    attachments: [
      {
        label: { type: String, trim: true, maxlength: 140 },
        url: { type: String, trim: true, maxlength: 500 },
      },
    ],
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
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    attachments: [
      {
        label: { type: String, trim: true, maxlength: 140 },
        url: { type: String, trim: true, maxlength: 500 },
      },
    ],
    replies: [supportReplySchema],
    reopenedCount: { type: Number, default: 0, min: 0 },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

supportTicketSchema.index({ userId: 1, createdAt: -1 });
supportTicketSchema.index({ status: 1, priority: -1, lastActivityAt: -1 });

module.exports = mongoose.model('SupportTicket', supportTicketSchema);
