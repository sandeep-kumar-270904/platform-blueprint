const mongoose = require('mongoose');

const spaceSchema = new mongoose.Schema({
  community: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  slug: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  description: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  },
  type: {
    type: String,
    enum: ['general', 'announcements', 'qa', 'resources', 'showcase', 'events'],
    default: 'general'
  },
  order: {
    type: Number,
    default: 0
  },
  visibility: {
    type: String,
    enum: ['all_members', 'roles', 'explicit'],
    default: 'all_members'
  },
  allowedRoles: [{
    type: String,
    enum: ['owner', 'admin', 'moderator', 'member']
  }],
  allowedMembers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  postingPermission: {
    type: String,
    enum: ['all_members', 'staff_only'],
    default: 'all_members'
  },
  isPinned: {
    type: Boolean,
    default: false
  },
  isDefault: {
    type: Boolean,
    default: false
  },
  isArchived: {
    type: Boolean,
    default: false,
    index: true
  },
  archivedAt: {
    type: Date,
    default: null
  },
  postCount: {
    type: Number,
    default: 0
  },
  lastPostAt: {
    type: Date,
    default: Date.now
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, { timestamps: true });

spaceSchema.index({ community: 1, slug: 1 }, { unique: true });
spaceSchema.index({ community: 1, isArchived: 1, order: 1 });

module.exports = mongoose.model('Space', spaceSchema);
