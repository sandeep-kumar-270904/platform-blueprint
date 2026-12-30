const mongoose = require('mongoose');

const personalReminderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    category: {
      type: String,
      enum: ['assignment', 'exam', 'deadline', 'interview', 'study_session', 'personal', 'event_prep'],
      default: 'personal',
    },
    dueAt: {
      type: Date,
      required: true,
      index: true,
    },
    reminderMinutesBefore: {
      type: Number,
      default: 60,
      min: 0,
      max: 10080,
    },
    reminderAt: {
      type: Date,
      index: true,
    },
    recurrence: {
      type: String,
      enum: ['none', 'daily', 'weekly', 'monthly'],
      default: 'none',
    },
    isCompleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    notifiedAt: {
      type: Date,
      default: null,
    },
    linkedEntity: {
      kind: {
        type: String,
        enum: ['event', 'classroom', 'study_group', 'team', 'subject', 'study_task', 'academic_task', 'learning_goal', null],
        default: null,
      },
      entityId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },
    },
  },
  { timestamps: true }
);

personalReminderSchema.pre('save', function syncReminderAt() {
  if (this.dueAt) {
    const mins = Number(this.reminderMinutesBefore ?? 60);
    this.reminderAt = new Date(new Date(this.dueAt).getTime() - mins * 60000);
  }
});

personalReminderSchema.index({ userId: 1, dueAt: 1 });
personalReminderSchema.index({ isCompleted: 1, notifiedAt: 1, reminderAt: 1 });

module.exports = mongoose.model('PersonalReminder', personalReminderSchema);
