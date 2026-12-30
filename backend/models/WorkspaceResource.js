const mongoose = require('mongoose');

const workspaceResourceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sourceKind: {
      type: String,
      enum: ['learning_resource', 'community_resource', 'personal_link', 'uploaded_doc'],
      default: 'personal_link',
    },
    learningResourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningResource', default: null },
    communityResourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityResource', default: null },
    uploadedDocId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument', default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 1500, default: '' },
    url: { type: String, trim: true, maxlength: 1000, default: '' },
    resourceType: {
      type: String,
      enum: ['pdf', 'notes', 'presentation', 'video', 'documentation', 'website', 'practice'],
      default: 'website',
    },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    topicName: { type: String, trim: true, maxlength: 140, default: '' },
    semester: { type: String, trim: true, maxlength: 60, default: '' },
    difficulty: {
      type: String,
      enum: ['Beginner', 'Intermediate', 'Advanced', 'Unspecified'],
      default: 'Unspecified',
    },
    contributorName: { type: String, trim: true, maxlength: 120, default: '' },
    sourceLabel: { type: String, trim: true, maxlength: 120, default: 'Personal Library' },
    collectionName: { type: String, trim: true, maxlength: 120, default: 'General' },
    tags: [{ type: String, trim: true, maxlength: 40 }],
    isBookmarked: { type: Boolean, default: true },
    lastViewedAt: { type: Date, default: null },
    viewCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

workspaceResourceSchema.index({ userId: 1, isBookmarked: 1, updatedAt: -1 });
workspaceResourceSchema.index({ userId: 1, subjectId: 1 });
workspaceResourceSchema.index({ userId: 1, collectionName: 1 });
workspaceResourceSchema.index({ title: 'text', description: 'text', topicName: 'text', tags: 'text' });

module.exports = mongoose.model('WorkspaceResource', workspaceResourceSchema);
