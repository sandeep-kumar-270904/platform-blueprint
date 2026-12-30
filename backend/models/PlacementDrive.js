const mongoose = require('mongoose');

const recruitmentRoundSchema = new mongoose.Schema({
  roundNumber: { type: Number, required: true, min: 1 },
  name: { type: String, required: true, trim: true },
  stageType: {
    type: String,
    enum: [
      'registration',
      'resume_screening',
      'aptitude_test',
      'technical_assessment',
      'coding_round',
      'group_discussion',
      'technical_interview',
      'hr_interview',
      'final_selection'
    ],
    required: true
  },
  description: { type: String, trim: true, default: '' },
  scheduledAt: { type: Date },
  locationOrLink: { type: String, trim: true, default: '' },
  status: {
    type: String,
    enum: ['upcoming', 'active', 'completed'],
    default: 'upcoming'
  }
});

const driveAnnouncementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now }
});

const placementDriveSchema = new mongoose.Schema({
  company: { type: String, required: true, trim: true, maxlength: 160 },
  companyLogoUrl: { type: String, trim: true, default: '' },
  role: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, required: true, trim: true },
  eligibleDepartments: [{ type: String, trim: true }],
  eligibleAcademicYears: [{ type: String, trim: true }],
  minCgpa: { type: Number, min: 0, max: 10, default: null },
  maxBacklogs: { type: Number, min: 0, default: null },
  otherConditions: { type: String, trim: true, default: '' },
  compensation: {
    min: { type: Number, min: 0 },
    max: { type: Number, min: 0 },
    currency: { type: String, default: 'INR' },
    display: { type: String, trim: true, default: '' },
    verified: { type: Boolean, default: false }
  },
  location: { type: String, trim: true, default: 'On Campus' },
  workMode: { type: String, enum: ['onsite', 'hybrid', 'remote'], default: 'onsite' },
  applicationDeadline: { type: Date, required: true },
  requiredDocuments: [{ type: String, trim: true }],
  rounds: [recruitmentRoundSchema],
  announcements: [driveAnnouncementSchema],
  status: {
    type: String,
    enum: ['draft', 'open', 'in_progress', 'completed', 'closed'],
    default: 'open'
  },
  organizerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  communityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', default: null },
  registrationCount: { type: Number, default: 0, min: 0 }
}, { timestamps: true });

placementDriveSchema.index({ status: 1, applicationDeadline: 1 });
placementDriveSchema.index({ company: 'text', role: 'text', description: 'text' });

module.exports = mongoose.model('PlacementDrive', placementDriveSchema);
