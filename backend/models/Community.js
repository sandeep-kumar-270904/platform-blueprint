const mongoose = require('mongoose');

const communitySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
    unique: true
  },
  slug: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    unique: true,
    index: true
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1500
  },
  category: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  subject: {
    type: String,
    trim: true,
    default: ''
  },
  department: {
    type: String,
    trim: true,
    default: ''
  },
  tags: [{
    type: String,
    trim: true
  }],
  coverImage: {
    type: String,
    default: ''
  },
  icon: {
    type: String,
    default: 'sparkles'
  },
  guidelines: {
    type: String,
    trim: true,
    maxlength: 3000,
    default: 'Be respectful, share constructive knowledge, and keep discussions relevant to the space topic.'
  },
  visibility: {
    type: String,
    enum: ['public', 'private', 'unlisted'],
    default: 'public',
    index: true
  },
  membershipPolicy: {
    type: String,
    enum: ['open', 'approval', 'invite_only'],
    default: 'open'
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  permissionsConfig: {
    moderatorsCanManageSpaces: { type: Boolean, default: false },
    moderatorsCanApproveMembers: { type: Boolean, default: true }
  },
  linkedStudyGroups: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'StudyGroup'
  }],
  memberCount: {
    type: Number,
    default: 1
  },
  spaceCount: {
    type: Number,
    default: 0
  },
  discussionCount: {
    type: Number,
    default: 0
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['active', 'archived'],
    default: 'active',
    index: true
  },
  lastActivityAt: {
    type: Date,
    default: Date.now,
    index: true
  }
}, { timestamps: true });

communitySchema.index({ visibility: 1, category: 1, lastActivityAt: -1 });
communitySchema.index({ tags: 1 });

module.exports = mongoose.model('Community', communitySchema);
