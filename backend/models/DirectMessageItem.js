const mongoose = require('mongoose');

const directMessageItemSchema = new mongoose.Schema({
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DirectMessage',
    required: true,
    index: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  content: {
    type: String,
    required: true,
    trim: true,
    maxlength: 4000
  },
  readBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  sentAt: {
    type: Date,
    default: Date.now,
    index: true
  }
}, { timestamps: true });

directMessageItemSchema.index({ conversationId: 1, sentAt: -1 });
directMessageItemSchema.index({ recipient: 1, readBy: 1 });

module.exports = mongoose.model('DirectMessageItem', directMessageItemSchema);
