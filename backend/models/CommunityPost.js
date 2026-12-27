const mongoose = require('mongoose');

const communityPostSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  collegeId: { type: mongoose.Schema.Types.ObjectId, ref: 'College', default: null },
  communityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', default: null },
  spaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Space', default: null },
  parentPostId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost', default: null },
  request_id: { type: String, sparse: true, index: true },
  title: { type: String, trim: true, maxlength: 200, default: '' },
  content: { type: String, required: true },
  postType: {
    type: String,
    enum: ['discussion', 'question', 'announcement', 'resource', 'showcase', 'poll'],
    default: 'discussion'
  },
  attachments: [{
    name: String,
    url: String,
    fileType: String,
    isPrivate: { type: Boolean, default: false }
  }],
  image_url: { type: String, default: null }, // Legacy
  image_urls: [{ type: String }],
  tags: [{ type: String }],
  privacy: { type: String, enum: ['public', 'followers', 'club'], default: 'public' },
  club_id: { type: String, default: null },
  template: { type: String, enum: ['standard', 'achievement', 'event', 'question'], default: 'standard' },
  template_data: { type: mongoose.Schema.Types.Mixed },
  is_pinned: { type: Boolean, default: false },
  status: { type: String, enum: ['active', 'pending_review', 'hidden', 'deleted'], default: 'active' },
  auto_flag_reason: { type: String, default: null },
  view_count: { type: Number, default: 0 },
  like_count: { type: Number, default: 0 },
  comment_count: { type: Number, default: 0 },
  edited_at: { type: Date, default: null },
  mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  provider_reference: { type: mongoose.Schema.Types.ObjectId, ref: 'RepairProvider', default: null },
  link_preview: {
    title: String,
    description: String,
    image: String,
    siteName: String,
    url: String
  },
  poll: {
    options: [{
      text: String,
      votes: { type: Number, default: 0 }
    }]
  },
  category: { type: String, enum: ["question", "experience", "discussion", "opportunity", "poll", "campus_update", "announcement", "resource", "showcase"], default: "discussion" },
  reactions: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    emoji: { type: String, enum: ['like', 'helpful', 'celebrate', 'insightful'], default: 'like' }
  }],
  acceptedAnswerId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityComment', default: null },
  isAnswered: { type: Boolean, default: false },
  isLocked: { type: Boolean, default: false },
  linkedTeamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  linkedStudyGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudyGroup', default: null },
  linkedResourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningResource', default: null },
  pollOptions: [{
    text: String,
    voteCount: { type: Number, default: 0 }
  }],
  pollVoters: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    optionIndex: Number
  }],
  isAnonymous: { type: Boolean, default: false },
  isOfficial: { type: Boolean, default: false }
}, { timestamps: true });

communityPostSchema.index({ collegeId: 1 });
communityPostSchema.index({ parentPostId: 1 });
communityPostSchema.index({ communityId: 1, spaceId: 1, createdAt: -1 });
communityPostSchema.index({ communityId: 1, postType: 1, isAnswered: 1 });

module.exports = mongoose.model('CommunityPost', communityPostSchema);
