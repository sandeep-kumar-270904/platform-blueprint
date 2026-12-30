const mongoose = require('mongoose');

const studyTaskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
  topicTitle: { type: String, trim: true, maxlength: 140, default: '' },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium',
  },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed'],
    default: 'pending',
  },
  scheduledDate: { type: Date, default: null },
  dueAt: { type: Date, default: null },
  estimatedMinutes: { type: Number, min: 0, max: 600, default: null },
  completedAt: { type: Date, default: null },
  reminderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PersonalReminder', default: null },
});

const studyGoalSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, trim: true, maxlength: 1500, default: '' },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    planPeriod: {
      type: String,
      enum: ['daily', 'weekly', 'custom'],
      default: 'weekly',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    targetDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['active', 'completed', 'paused', 'archived'],
      default: 'active',
    },
    completedAt: { type: Date, default: null },
    tasks: [studyTaskSchema],
  },
  { timestamps: true }
);

studyGoalSchema.index({ userId: 1, status: 1, targetDate: 1 });
studyGoalSchema.index({ userId: 1, subjectId: 1 });
studyGoalSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('StudyGoal', studyGoalSchema);
