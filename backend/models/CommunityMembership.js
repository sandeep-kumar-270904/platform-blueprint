const mongoose = require('mongoose');

const communityMembershipSchema = new mongoose.Schema({
  community: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    required: true,
    index: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  role: {
    type: String,
    enum: ['owner', 'admin', 'moderator', 'member'],
    default: 'member'
  },
  status: {
    type: String,
    enum: ['active', 'pending', 'rejected', 'banned'],
    default: 'active',
    index: true
  },
  requestNote: {
    type: String,
    trim: true,
    maxlength: 300,
    default: ''
  },
  requestedAt: {
    type: Date,
    default: null
  },
  joinedAt: {
    type: Date,
    default: Date.now
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  bannedReason: {
    type: String,
    default: null
  },
  warnings: [{
    reason: String,
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    issuedAt: { type: Date, default: Date.now }
  }],
  spaceLastVisited: {
    type: Map,
    of: Date,
    default: {}
  }
}, { timestamps: true });

communityMembershipSchema.index({ community: 1, user: 1 }, { unique: true });
communityMembershipSchema.index({ user: 1, status: 1 });
communityMembershipSchema.index({ community: 1, status: 1, role: 1 });

module.exports = mongoose.model('CommunityMembership', communityMembershipSchema);
