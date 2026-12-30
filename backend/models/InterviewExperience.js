const mongoose = require('mongoose');

const interviewExperienceSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyPrep', default: null },
  companyName: { type: String, trim: true, default: '' },
  role: { type: String, trim: true, default: '' },
  recruitmentType: {
    type: String,
    enum: ['internship', 'full-time', 'campus-placement', 'off-campus', 'fellowship'],
    default: 'full-time'
  },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, trim: true },
  outcome: {
    type: String,
    enum: ['Offered', 'Rejected', 'Waitlisted', 'In Progress', 'Shared Advice'],
    required: true
  },
  rounds: [{
    roundName: { type: String, required: true },
    details: { type: String, required: true }
  }],
  topicsCovered: [{ type: String, trim: true }],
  questionsAsked: [{ type: String, trim: true }],
  prepResources: [{ type: String, trim: true }],
  advice: { type: String, trim: true, default: '' },
  summary: { type: String, trim: true, default: '' },
  isAnonymous: { type: Boolean, default: false },
  userSubmittedLabel: { type: Boolean, default: true },
  reportCount: { type: Number, default: 0 },
  reportedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  moderationNotes: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'removed'], default: 'pending' }
}, { timestamps: true });

interviewExperienceSchema.index({ status: 1, createdAt: -1 });
interviewExperienceSchema.index({ companyName: 'text', role: 'text', title: 'text', summary: 'text' });

module.exports = mongoose.model('InterviewExperience', interviewExperienceSchema);
