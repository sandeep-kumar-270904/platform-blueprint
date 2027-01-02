const mongoose = require('mongoose');

const PRODUCT_EVENT_TYPES = [
  'registration_completed',
  'onboarding_step_completed',
  'onboarding_completed',
  'daily_active',
  'note_viewed',
  'note_created',
  'community_post_created',
  'classroom_joined',
  'event_registered',
  'opportunity_viewed',
  'opportunity_applied',
  'notification_clicked',
  'ai_assistant_used',
  'referral_link_shared',
  'referral_attributed',
  'pilot_joined',
  'feedback_submitted',
];

const PRODUCT_MODULES = [
  'auth',
  'onboarding',
  'dashboard',
  'notes',
  'learning_workspace',
  'communities',
  'study_groups',
  'virtual_classrooms',
  'events',
  'opportunities',
  'notifications',
  'ai_assistant',
  'referrals',
  'support_feedback',
  'institutions',
];

const productEventSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    institutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', default: null, index: true },
    eventType: {
      type: String,
      enum: PRODUCT_EVENT_TYPES,
      required: true,
      index: true,
    },
    module: {
      type: String,
      enum: PRODUCT_MODULES,
      required: true,
      index: true,
    },
    dateBucket: {
      type: String,
      required: true,
      index: true,
    },
    // Deterministic dedupe key prevents refresh/double-click double-counting
    dedupeKey: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      maxlength: 180,
    },
    metadata: {
      stepId: { type: String, trim: true, maxlength: 60 },
      isPilot: { type: Boolean, default: false },
      source: { type: String, trim: true, maxlength: 60 },
    },
  },
  { timestamps: true }
);

productEventSchema.index({ eventType: 1, createdAt: -1 });
productEventSchema.index({ module: 1, createdAt: -1 });
productEventSchema.index({ institutionId: 1, createdAt: -1 });
productEventSchema.index({ userId: 1, dateBucket: 1 });

module.exports = mongoose.model('ProductEvent', productEventSchema);
module.exports.PRODUCT_EVENT_TYPES = PRODUCT_EVENT_TYPES;
module.exports.PRODUCT_MODULES = PRODUCT_MODULES;
