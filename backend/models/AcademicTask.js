const mongoose = require('mongoose');

const subtaskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  completed: { type: Boolean, default: false },
});

const academicTaskSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2500, default: '' },
    taskType: {
      type: String,
      enum: [
        'assignment',
        'lab',
        'lab_work',
        'project',
        'exam',
        'internal_exam',
        'semester_exam',
        'practical_exam',
        'quiz',
        'presentation',
        'reading',
        'revision',
        'submission',
      ],
      default: 'assignment',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'submitted', 'completed'],
      default: 'todo',
    },
    dueAt: { type: Date, default: null, index: true },
    // Explicitly distinguishes student-entered dates from official college records
    sourceLabel: {
      type: String,
      enum: ['student_entered'],
      default: 'student_entered',
    },
    subtasks: [subtaskSchema],
    attachments: [
      {
        docId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument' },
        originalName: { type: String },
        mimeType: { type: String },
        size: { type: Number },
      },
    ],
    reminderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PersonalReminder', default: null },
    completedAt: { type: Date, default: null },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

academicTaskSchema.index({ userId: 1, isArchived: 1, status: 1, dueAt: 1 });
academicTaskSchema.index({ userId: 1, subjectId: 1 });
academicTaskSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('AcademicTask', academicTaskSchema);
