const mongoose = require('mongoose');

const communityModerationActionSchema = new mongoose.Schema({
  community: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    required: true,
    index: true
  },
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  targetType: {
    type: String,
    enum: ['post', 'comment', 'member', 'space', 'resource', 'report'],
    required: true
  },
  targetId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  reportId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Report',
    default: null
  },
  action: {
    type: String,
    enum: [
      'warn',
      'hide_post',
      'restore_post',
      'lock_post',
      'unlock_post',
      'pin_post',
      'unpin_post',
      'remove_comment',
      'remove_member',
      'ban_member',
      'unban_member',
      'resolve_report',
      'dismiss_report',
      'remove_resource'
    ],
    required: true
  },
  reason: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  },
  notes: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  }
}, { timestamps: true });

communityModerationActionSchema.index({ community: 1, createdAt: -1 });

module.exports = mongoose.model('CommunityModerationAction', communityModerationActionSchema);
