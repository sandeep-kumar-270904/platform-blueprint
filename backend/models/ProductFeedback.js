const mongoose = require('mongoose');

const productFeedbackSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: {
      type: String,
      enum: ['feature_request', 'ui_feedback', 'bug_report', 'general_suggestion'],
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    rating: { type: Number, min: 1, max: 5, default: null },
    pageContext: { type: String, trim: true, maxlength: 200, default: '' },
    attachmentUrl: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'planned', 'completed', 'declined'],
      default: 'submitted',
      index: true,
    },
    adminNote: { type: String, trim: true, maxlength: 1500, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

productFeedbackSchema.index({ userId: 1, createdAt: -1 });
productFeedbackSchema.index({ status: 1, category: 1, createdAt: -1 });

module.exports = mongoose.model('ProductFeedback', productFeedbackSchema);
