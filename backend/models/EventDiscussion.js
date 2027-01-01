const mongoose = require('mongoose');

const EventDiscussionSchema = new mongoose.Schema({
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

EventDiscussionSchema.index({ eventId: 1, createdAt: -1 });

module.exports = mongoose.model('EventDiscussion', EventDiscussionSchema);
