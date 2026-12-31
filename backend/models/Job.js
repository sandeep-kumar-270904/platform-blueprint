const mongoose = require('mongoose');

const jobQuestionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  question: { type: String, required: true, trim: true, maxlength: 1000 },
  answer: { type: String, trim: true, maxlength: 2000 },
  answeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  answeredAt: { type: Date }
});

const jobSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  company: {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    logoUrl: { type: String, trim: true },
    website: { type: String, trim: true },
    industry: { type: String, trim: true },
    verified: { type: Boolean, default: false }
  },
  location: { type: String, default: 'Remote', trim: true, maxlength: 140 },
  workMode: {
    type: String,
    enum: ['remote', 'hybrid', 'onsite'],
    default: 'remote'
  },
  jobType: {
    type: String,
    enum: [
      'internship',
      'full-time',
      'part-time',
      'contract',
      'graduate-trainee',
      'campus-placement',
      'off-campus-placement',
      'research',
      'fellowship',
      'apprenticeship'
    ],
    default: 'internship'
  },
  experienceLevel: {
    type: String,
    enum: ['fresher', 'internship', 'entry', 'intermediate', 'mid', 'senior', 'director'],
    default: 'entry'
  },
  department: { type: String, trim: true, default: '' },
  salary: {
    min: { type: Number, min: 0 },
    max: { type: Number, min: 0 },
    currency: { type: String, default: 'INR', trim: true },
    period: { type: String, enum: ['monthly', 'yearly', 'hourly', 'stipend', 'total'], default: 'yearly' },
    negotiable: { type: Boolean, default: false },
    verified: { type: Boolean, default: false }
  },
  description: { type: String, required: true, trim: true },
  companyOverview: { type: String, trim: true, default: '' },
  responsibilities: [{ type: String, trim: true }],
  qualifications: [{ type: String, trim: true }],
  requiredSkills: [{ type: String, trim: true }],
  preferredSkills: [{ type: String, trim: true }],
  skills: [{ type: String, trim: true }],
  requiredDocuments: [{ type: String, trim: true }],
  selectionProcess: [{ type: String, trim: true }],
  benefits: [{ type: String, trim: true }],
  openings: { type: Number, min: 1, default: 1 },
  applyMode: {
    type: String,
    enum: ['in-app', 'external', 'both'],
    default: 'in-app'
  },
  externalUrl: { type: String, trim: true },
  applicationInstructions: { type: String, trim: true },
  screeningQuestions: [{
    question: { type: String, trim: true },
    required: { type: Boolean, default: false }
  }],
  eligibility: {
    departments: [{ type: String, trim: true }],
    academicYears: [{ type: String, trim: true }],
    minCgpa: { type: Number, min: 0, max: 10 },
    maxBacklogs: { type: Number, min: 0 },
    notes: { type: String, trim: true }
  },
  verification: {
    level: {
      type: String,
      enum: [
        'verified_organization',
        'official_source_linked',
        'organizer_provided',
        'awaiting_verification',
        'under_review'
      ],
      default: 'awaiting_verification'
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    officialSourceUrl: { type: String, trim: true },
    lastVerifiedAt: { type: Date }
  },
  sourceType: {
    type: String,
    enum: ['recruiter', 'admin', 'placement_cell', 'alumni', 'community_organizer'],
    default: 'recruiter'
  },
  organizerCommunityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Community' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  applicationDeadline: { type: Date },
  status: {
    type: String,
    enum: ['draft', 'pending_review', 'under_review', 'approved', 'published', 'rejected', 'paused', 'closed', 'expired', 'archived'],
    default: 'published'
  },
  rejectionReason: { type: String, trim: true, default: '' },
  lastReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  lastReviewedAt: { type: Date, default: null },
  publicationHistory: [{
    fromStatus: { type: String, trim: true, default: '' },
    toStatus: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true },
    reason: { type: String, trim: true, default: '' },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, trim: true, default: '' },
    actorRole: { type: String, trim: true, default: '' },
    createdAt: { type: Date, default: Date.now }
  }],
  applicantCount: { type: Number, default: 0, min: 0 },
  questions: [jobQuestionSchema]
}, { timestamps: true });

jobSchema.pre('save', function syncSkillsUnion() {
  const combined = new Set([
    ...(this.skills || []),
    ...(this.requiredSkills || []),
    ...(this.preferredSkills || [])
  ].filter(Boolean));
  this.skills = Array.from(combined);
});

jobSchema.index({ status: 1, createdAt: -1 });
jobSchema.index({ jobType: 1, workMode: 1, status: 1 });
jobSchema.index({ applicationDeadline: 1 });
jobSchema.index({ postedBy: 1, status: 1 });
jobSchema.index({ skills: 1 });
jobSchema.index({ title: 'text', 'company.name': 'text', description: 'text', skills: 'text', location: 'text' });

module.exports = mongoose.model('Job', jobSchema);
