const mongoose = require('mongoose');

const helpArticleFeedbackSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    helpfulCount: { type: Number, default: 0, min: 0 },
    notHelpfulCount: { type: Number, default: 0, min: 0 },
    votes: [
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        helpful: { type: Boolean, required: true },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('HelpArticleFeedback', helpArticleFeedbackSchema);
