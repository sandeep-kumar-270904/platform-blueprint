const mongoose = require('mongoose');

const institutionalInquirySchema = new mongoose.Schema(
  {
    institutionName: { type: String, required: true, trim: true, maxlength: 160 },
    contactName: { type: String, required: true, trim: true, maxlength: 120 },
    contactEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    roleTitle: { type: String, trim: true, maxlength: 100, default: 'Faculty / Coordinator' },
    domain: { type: String, trim: true, lowercase: true, maxlength: 120, default: '' },
    estimatedStudents: { type: Number, min: 1, max: 500000, default: null },
    pilotInterest: { type: Boolean, default: true },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ['new', 'reviewing', 'onboarding', 'approved', 'declined'],
      default: 'new',
      index: true,
    },
    provisionedInstitutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', default: null },
    adminNotes: { type: String, trim: true, maxlength: 1000, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

institutionalInquirySchema.index({ status: 1, createdAt: -1 });
institutionalInquirySchema.index({ contactEmail: 1, createdAt: -1 });

module.exports = mongoose.model('InstitutionalInquiry', institutionalInquirySchema);
