const mongoose = require('mongoose');

const communityResourceSchema = new mongoose.Schema({
  community: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    required: true,
    index: true
  },
  space: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Space',
    default: null,
    index: true
  },
  sharedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },
  category: {
    type: String,
    trim: true,
    default: 'Guide'
  },
  tags: [{
    type: String,
    trim: true
  }],
  resourceType: {
    type: String,
    enum: ['learning_resource', 'note', 'link', 'file'],
    default: 'link'
  },
  learningResourceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LearningResource',
    default: null
  },
  noteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Note',
    default: null
  },
  externalUrl: {
    type: String,
    default: ''
  },
  fileUrl: {
    type: String,
    default: ''
  },
  isPrivateUpload: {
    type: Boolean,
    default: false
  },
  downloadCount: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['active', 'archived'],
    default: 'active'
  }
}, { timestamps: true });

communityResourceSchema.index({ community: 1, space: 1, status: 1, createdAt: -1 });
communityResourceSchema.index({ tags: 1 });

module.exports = mongoose.model('CommunityResource', communityResourceSchema);
