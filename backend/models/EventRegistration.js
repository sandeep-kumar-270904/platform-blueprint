const mongoose = require('mongoose');

const eventRegistrationSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: {
    type: String,
    enum: ['pending', 'approved', 'registered', 'waitlisted', 'rejected', 'cancelled', 'attended', 'no_show'],
    default: 'registered',
  },
  teamId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    default: null,
  },
  teamName: { type: String, default: null },
  teamMembers: [{ type: String }],
  lookingForTeammates: { type: Boolean, default: false },
  skills: { type: String, default: '' },
  answers: [
    {
      questionId: String,
      label: String,
      answer: String,
    },
  ],
  checkedIn: { type: Boolean, default: false },
  checkedInAt: { type: Date, default: null },
  checkInCode: { type: String, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  rejectionReason: { type: String, default: null },
  registeredAt: { type: Date, default: Date.now },
}, { timestamps: true });

eventRegistrationSchema.index({ eventId: 1, userId: 1 }, { unique: true });
eventRegistrationSchema.index({ userId: 1 });
eventRegistrationSchema.index({ eventId: 1, status: 1 });

module.exports = mongoose.model('EventRegistration', eventRegistrationSchema);
