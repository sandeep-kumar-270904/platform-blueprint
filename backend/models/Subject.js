const mongoose = require('mongoose');

const subjectTopicSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  chapter: { type: String, trim: true, maxlength: 120, default: '' },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed'],
    default: 'pending',
  },
  order: { type: Number, default: 0 },
  completedAt: { type: Date, default: null },
});

const subjectSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    code: { type: String, trim: true, maxlength: 40, default: '' },
    semester: { type: String, trim: true, maxlength: 60, default: '' },
    courseType: {
      type: String,
      enum: ['academic', 'personal', 'independent'],
      default: 'academic',
    },
    instructor: { type: String, trim: true, maxlength: 120, default: '' },
    credits: { type: Number, min: 0, max: 30, default: null },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    accentColor: { type: String, trim: true, default: '#2563eb' },
    topics: [subjectTopicSchema],
    studyGroupIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'StudyGroup' }],
    manualProgressOverride: { type: Number, min: 0, max: 100, default: null },
    isArchived: { type: Boolean, default: false, index: true },
    archivedAt: { type: Date, default: null },
    lastAccessedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

subjectSchema.index({ userId: 1, isArchived: 1, updatedAt: -1 });
subjectSchema.index({ userId: 1, semester: 1 });
subjectSchema.index({ name: 'text', code: 'text', description: 'text' });

module.exports = mongoose.model('Subject', subjectSchema);
