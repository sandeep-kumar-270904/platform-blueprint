const mongoose = require('mongoose');

const prepTaskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  completed: { type: Boolean, default: false },
  completedAt: { type: Date },
  dueDate: { type: Date },
  resourceLink: { type: String, trim: true, default: '' },
  notes: { type: String, trim: true, maxlength: 1000, default: '' }
});

const preparationPlanSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  category: {
    type: String,
    required: true,
    trim: true,
    default: 'DSA'
  },
  description: { type: String, trim: true, maxlength: 1200, default: '' },
  studyGoal: { type: String, trim: true, maxlength: 500, default: '' },
  targetDate: { type: Date },
  notes: { type: String, trim: true, maxlength: 4000, default: '' },
  practiceLinks: [{
    label: { type: String, trim: true },
    url: { type: String, trim: true },
    moduleType: { type: String, trim: true, default: 'custom' }
  }],
  tasks: [prepTaskSchema],
  savedResourceIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PlacementResource' }],
  linkedStudyGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudyGroup', default: null },
  linkedCommunityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', default: null },
  linkedClassroomId: { type: mongoose.Schema.Types.ObjectId, ref: 'VirtualClassroom', default: null },
  status: {
    type: String,
    enum: ['active', 'completed', 'archived'],
    default: 'active'
  }
}, { timestamps: true });

preparationPlanSchema.index({ userId: 1, status: 1, updatedAt: -1 });
preparationPlanSchema.index({ category: 1 });

module.exports = mongoose.model('PreparationPlan', preparationPlanSchema);
