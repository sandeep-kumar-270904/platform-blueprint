const mongoose = require('mongoose');

const studyGroupSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    unique: true
  },
  description: {
    type: String,
    required: true
  },
  category: {
    type: String, // Focus Area
    required: true
  },
  privacy: {
    type: String,
    enum: ['public', 'private'],
    default: 'public'
  },
  membership_policy: {
    type: String,
    enum: ['open', 'approval', 'invite_only'],
    default: 'open'
  },
  image_url: {
    type: String,
    default: ''
  },
  member_limit: {
    type: Number,
    default: 50
  },
  owner_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  memberships: [
    {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      role: {
        type: String,
        enum: ['owner', 'admin', 'member'],
        default: 'member'
      },
      status: {
        type: String,
        enum: ['active', 'pending'],
        default: 'active'
      },
      last_viewed: {
        type: Date,
        default: Date.now
      },
      joinedAt: {
        type: Date,
        default: Date.now
      }
    }
  ],
  resources: [
    {
      title: { type: String, required: true },
      url: { type: String, required: true },
      added_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      created_at: { type: Date, default: Date.now }
    }
  ],
  last_activity: {
    type: Date,
    default: Date.now
  },
  isFlagged: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

studyGroupSchema.index({ 'memberships.user': 1, 'memberships.status': 1 });
studyGroupSchema.index({ last_activity: -1 });

module.exports = mongoose.model('StudyGroup', studyGroupSchema);
