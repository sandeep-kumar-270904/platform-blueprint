const mongoose = require('mongoose');

const proposedActionSchema = new mongoose.Schema({
  actionType: {
    type: String,
    enum: [
      'create_study_task',
      'save_workspace_note',
      'create_flashcards',
      'add_learning_goal',
      'add_academic_task',
      'add_calendar_reminder',
      'draft_application_note',
    ],
    required: true,
  },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  payload: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: {
    type: String,
    enum: ['pending_confirmation', 'confirmed', 'dismissed', 'failed'],
    default: 'pending_confirmation',
  },
  executedAt: { type: Date, default: null },
  resultRef: { type: mongoose.Schema.Types.Mixed, default: null },
  errorMessage: { type: String, default: '' },
});

const aiMessageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'assistant'],
    required: true,
  },
  content: { type: String, required: true },
  isAIGenerated: { type: Boolean, default: false },
  toolId: { type: String, default: null },
  structuredOutput: { type: mongoose.Schema.Types.Mixed, default: null },
  proposedActions: [proposedActionSchema],
  contextSummary: { type: String, default: '' },
  providerInfo: {
    provider: { type: String, default: '' },
    model: { type: String, default: '' },
    tokenSource: { type: String, enum: ['provider_reported', 'estimated', 'none'], default: 'none' },
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
  },
  createdAt: { type: Date, default: Date.now },
});

const aiConversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 180, default: 'New Study Assistant Chat' },
    contextModule: {
      type: String,
      enum: ['general', 'learning', 'resources', 'opportunities', 'events', 'classroom', 'community', 'documents'],
      default: 'general',
    },
    contextRef: {
      entityKind: { type: String, default: '' },
      entityId: { type: String, default: '' },
      label: { type: String, default: '' },
    },
    allowContext: { type: Boolean, default: false },
    messages: [aiMessageSchema],
    isArchived: { type: Boolean, default: false, index: true },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

aiConversationSchema.index({ userId: 1, isArchived: 1, lastMessageAt: -1 });
aiConversationSchema.index({ title: 'text' });

module.exports = mongoose.model('AIConversation', aiConversationSchema);
