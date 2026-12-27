const mongoose = require('mongoose');

const testimonialSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
      index: true
    },
    clientEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254
    },
    projectContext: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500
    },
    clientName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120
    },
    quote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000
    },
    token: {
      type: String,
      required: true,
      unique: true
    },
    status: {
      type: String,
      enum: ['pending', 'submitted', 'approved', 'rejected'],
      default: 'pending'
    },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }
  },
  { timestamps: true }
);

testimonialSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Testimonial', testimonialSchema);
