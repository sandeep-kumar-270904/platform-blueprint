const mongoose = require('mongoose');

const jobApplicationSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  applyMode: {
    type: String,
    enum: ['in-app', 'external', 'manual'],
    required: true,
    default: 'in-app'
  },
  applicationSource: {
    type: String,
    enum: ['internal', 'external', 'placement_drive', 'alumni_referral', 'manual'],
    default: 'internal'
  },
  manualCompany: { type: String, trim: true, maxlength: 160 },
  manualRole: { type: String, trim: true, maxlength: 180 },
  manualLocation: { type: String, trim: true, maxlength: 140 },
  externalUrl: { type: String, trim: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume' },
  resumeFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument' },
  resumeSnapshot: { type: mongoose.Schema.Types.Mixed },
  coverLetterId: { type: mongoose.Schema.Types.ObjectId, ref: 'CoverLetter' },
  coverLetterSnapshot: { type: mongoose.Schema.Types.Mixed },
  resumeUrl: { type: String },
  coverLetter: { type: String },
  screeningAnswers: [{
    question: { type: String },
    answer: { type: String }
  }],
  attachedDocuments: [{
    docId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument' },
    name: { type: String },
    mimeType: { type: String }
  }],
  studentManaged: { type: Boolean, default: false },
  appliedAt: { type: Date, default: Date.now },
  status: {
    type: String,
    enum: [
      'interested',
      'preparing',
      'applied',
      'under_review',
      'assessment',
      'shortlisted',
      'interview',
      'offered',
      'rejected',
      'hired',
      'withdrawn',
      'accepted',
      'expired'
    ],
    default: 'applied'
  },
  statusHistory: [{
    eventType: { type: String, default: 'status_changed' },
    status: { type: String },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String }
  }],
  nextAction: { type: String, trim: true, maxlength: 300 },
  nextActionDate: { type: Date },
  assessmentDate: { type: Date },
  interviewDate: { type: Date },
  importantDates: [{
    label: { type: String, trim: true },
    date: { type: Date },
    reminderSent: { type: Boolean, default: false }
  }],
  personalNotes: { type: String, trim: true, maxlength: 4000 },
  outcomeDetails: { type: String, trim: true, maxlength: 1000 },
  archived: { type: Boolean, default: false },
  recruiterNotes: { type: String },
  rejectionReason: { type: String },
  rejectionFeedback: { type: String, enum: ['skills_gap', 'experience_level', 'culture_fit', 'other', null] },
  rejectionFeedbackNote: { type: String }
}, { timestamps: true });

// Prevent duplicate applications for the same internal Job (while allowing standalone external tracker rows)
jobApplicationSchema.index(
  { job: 1, applicant: 1 },
  { unique: true, partialFilterExpression: { job: { $exists: true, $type: 'objectId' } } }
);
jobApplicationSchema.index({ applicant: 1, archived: 1, createdAt: -1 });
jobApplicationSchema.index({ job: 1, status: 1 });
jobApplicationSchema.index({ assessmentDate: 1 });
jobApplicationSchema.index({ interviewDate: 1 });

module.exports = mongoose.model('JobApplication', jobApplicationSchema);
