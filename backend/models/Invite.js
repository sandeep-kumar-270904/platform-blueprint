const mongoose = require('mongoose');

const inviteSchema = new mongoose.Schema({
  token: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  type: {
    type: String,
    enum: ['platform_friend', 'study_group', 'community', 'classroom', 'event'],
    required: true,
    default: 'platform_friend'
  },
  inviter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  inviteeEmail: {
    type: String,
    trim: true,
    lowercase: true,
    default: null
  },
  targetUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  studyGroup: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'StudyGroup',
    default: null
  },
  community: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    default: null
  },
  classroom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VirtualClassroom',
    default: null
  },
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    default: null
  },
  role: {
    type: String,
    enum: ['member', 'moderator', 'admin'],
    default: 'member'
  },
  note: {
    type: String,
    trim: true,
    maxlength: 240,
    default: ''
  },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'expired', 'revoked'],
    default: 'pending',
    index: true
  },
  maxUses: {
    type: Number,
    default: 1,
    min: 1,
    max: 100
  },
  uses: {
    type: Number,
    default: 0
  },
  acceptedBy: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    acceptedAt: { type: Date, default: Date.now }
  }],
  expiresAt: {
    type: Date,
    required: true
  },
  revokedAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

inviteSchema.index({ inviter: 1, createdAt: -1 });
inviteSchema.index({ studyGroup: 1, status: 1 });
inviteSchema.index({ targetUser: 1, status: 1 });

module.exports = mongoose.model('Invite', inviteSchema);
