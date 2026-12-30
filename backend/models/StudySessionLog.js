const mongoose = require('mongoose');

const studySessionLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    goalId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudyGoal', default: null },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    topicName: { type: String, trim: true, maxlength: 140, default: '' },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    durationMinutes: { type: Number, min: 0, max: 720, default: 0 },
    recordSource: {
      type: String,
      enum: ['user_entered', 'auto_recorded'],
      default: 'user_entered',
    },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { timestamps: true }
);

studySessionLogSchema.index({ userId: 1, startedAt: -1 });

module.exports = mongoose.model('StudySessionLog', studySessionLogSchema);
