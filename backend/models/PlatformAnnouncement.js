const mongoose = require('mongoose');

const platformAnnouncementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    category: {
      type: String,
      enum: ['general', 'department', 'academic', 'placement', 'event', 'platform_notice'],
      default: 'general',
      index: true,
    },
    priority: {
      type: String,
      enum: ['info', 'important', 'urgent'],
      default: 'info',
    },
    actionUrl: { type: String, trim: true, default: '' },
    timezone: { type: String, trim: true, maxlength: 64, default: 'UTC' },
    targetAudience: {
      roles: { type: [String], default: [] },
      departments: { type: [String], default: [] },
      academicYears: { type: [String], default: [] },
      batches: { type: [String], default: [] },
      eligibleGroup: {
        type: String,
        enum: ['all', 'verified_students', 'host_verified', 'active_last_30d', 'placement_registered'],
        default: 'all',
      },
    },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'sent', 'partial_failure', 'failed', 'cancelled'],
      default: 'draft',
      index: true,
    },
    isDispatching: { type: Boolean, default: false },
    scheduledFor: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    recipientCount: { type: Number, default: 0, min: 0 },
    deliveredCount: { type: Number, default: 0, min: 0 },
    skippedPreferenceCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    retryCount: { type: Number, default: 0, min: 0 },
    lastDispatchError: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

platformAnnouncementSchema.index({ status: 1, createdAt: -1 });
platformAnnouncementSchema.index({ status: 1, scheduledFor: 1 });

module.exports = mongoose.model('PlatformAnnouncement', platformAnnouncementSchema);
