const mongoose = require('mongoose');

const NoteSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true
  },
  subject: {
    type: String,
    required: true
  },
  description: {
    type: String
  },
  branch: {
    type: String
  },
  semester: {
    type: Number
  },
  category: {
    type: String
  },
  university: {
    type: String
  },
  year: {
    type: Number
  },
  tags: {
    type: [String]
  },
  content_url: {
    type: String,
    required: false
  },
  markdown_content: {
    type: String
  },
  learning_resource: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LearningResource'
  },
  file_type: {
    type: String,
    default: 'pdf'
  },
  views: {
    type: Number,
    default: 0
  },
  downloads: {
    type: Number,
    default: 0
  },
  rating: {
    type: Number,
    default: 0
  },
  rating_count: {
    type: Number,
    default: 0
  },
  comment_count: {
    type: Number,
    default: 0
  },
  moderationStatus: {
    type: String,
    enum: ['approved', 'pending', 'rejected', 'flagged', 'removed', 'archived'],
    default: 'approved',
    index: true
  },
  moderationNote: {
    type: String,
    trim: true,
    default: ''
  },
  moderatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  moderatedAt: {
    type: Date,
    default: null
  },
  archivedAt: {
    type: Date,
    default: null
  },
  created_at: {
    type: Date,
    default: Date.now
  }
});

NoteSchema.index({ user_id: 1, created_at: -1 });
NoteSchema.index({ moderationStatus: 1, created_at: -1 });
NoteSchema.index({ created_at: -1 });

module.exports = mongoose.model('Note', NoteSchema);
