const mongoose = require('mongoose');

const workspaceNoteSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 220, default: 'Untitled Note' },
    // Structured safe block/HTML content sanitized before storage & rendering
    content: { type: String, default: '', maxlength: 100000 },
    plainText: { type: String, default: '', maxlength: 100000 },
    folder: { type: String, trim: true, maxlength: 120, default: 'General' },
    collectionName: { type: String, trim: true, maxlength: 120, default: '' },
    tags: [{ type: String, trim: true, maxlength: 40 }],
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    topicId: { type: mongoose.Schema.Types.ObjectId, default: null },
    linkedResourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkspaceResource', default: null },
    linkedGoalId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudyGoal', default: null },
    isPinned: { type: Boolean, default: false },
    isBookmarked: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false, index: true },
    archivedAt: { type: Date, default: null },
    attachments: [
      {
        docId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument' },
        originalName: { type: String },
        mimeType: { type: String },
        size: { type: Number },
      },
    ],
    revision: { type: Number, default: 1, min: 1 },
    lastEditedAt: { type: Date, default: Date.now },
    lastOpenedAt: { type: Date, default: Date.now },
    sharedWithGroups: [
      {
        groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudyGroup', required: true },
        sharedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        sharedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

workspaceNoteSchema.index({ ownerId: 1, isArchived: 1, isPinned: -1, lastEditedAt: -1 });
workspaceNoteSchema.index({ ownerId: 1, subjectId: 1 });
workspaceNoteSchema.index({ ownerId: 1, folder: 1 });
workspaceNoteSchema.index({ 'sharedWithGroups.groupId': 1 });
workspaceNoteSchema.index({ title: 'text', plainText: 'text', tags: 'text', folder: 'text' });

module.exports = mongoose.model('WorkspaceNote', workspaceNoteSchema);
