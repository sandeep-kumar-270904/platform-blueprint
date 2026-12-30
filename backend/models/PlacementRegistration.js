const mongoose = require('mongoose');

const roundStatusSchema = new mongoose.Schema({
  roundNumber: { type: Number, required: true },
  roundName: { type: String, trim: true },
  status: {
    type: String,
    enum: ['pending', 'shortlisted', 'cleared', 'rejected', 'absent'],
    default: 'pending'
  },
  feedback: { type: String, trim: true, default: '' },
  discloseToStudent: { type: Boolean, default: true },
  updatedAt: { type: Date, default: Date.now },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
});

const placementRegistrationSchema = new mongoose.Schema({
  driveId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlacementDrive', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
  resumeFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument', default: null },
  answers: [{
    question: { type: String },
    answer: { type: String }
  }],
  currentRoundNumber: { type: Number, default: 1 },
  status: {
    type: String,
    enum: ['registered', 'shortlisted', 'in_round', 'selected', 'not_selected', 'withdrawn'],
    default: 'registered'
  },
  roundStatuses: [roundStatusSchema],
  adminNotes: { type: String, default: '' },
  disclosedOutcome: { type: String, default: '' }
}, { timestamps: true });

placementRegistrationSchema.index({ driveId: 1, studentId: 1 }, { unique: true });
placementRegistrationSchema.index({ studentId: 1, createdAt: -1 });
placementRegistrationSchema.index({ driveId: 1, status: 1 });

module.exports = mongoose.model('PlacementRegistration', placementRegistrationSchema);
