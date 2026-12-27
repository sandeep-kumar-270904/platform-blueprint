const mongoose = require('mongoose');

const classroomSchema = new mongoose.Schema({
  host_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  co_hosts: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  title: {
    type: String,
    required: true
  },
  subject: {
    type: String,
    default: null
  },
  description: {
    type: String,
    default: ""
  },
  scheduled_at: {
    type: Date,
    required: true
  },
  duration_minutes: {
    type: Number,
    default: 60
  },
  max_participants: {
    type: Number,
    default: 50
  },
  participant_count: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['draft', 'scheduled', 'live', 'completed', 'cancelled'],
    default: 'scheduled'
  },
  join_code: {
    type: String,
    required: true,
    unique: true
  },
  visibility: {
    type: String,
    enum: ['public', 'unlisted', 'invite-only'],
    default: 'public'
  },
  type: {
    type: String,
    enum: ['interactive', 'webinar'],
    default: 'interactive'
  },
  sessionCategory: {
    type: String,
    enum: ['classroom', 'study_room', 'community_session', 'group_session', 'team_meeting'],
    default: 'classroom',
    index: true
  },
  studyRoomType: {
    type: String,
    enum: ['silent', 'group', 'discussion', 'subject', 'exam_prep', null],
    default: null
  },
  transportMode: {
    type: String,
    enum: ['webrtc', 'jitsi'],
    default: 'webrtc'
  },
  timezone: {
    type: String,
    default: 'UTC'
  },
  waitingRoomEnabled: {
    type: Boolean,
    default: false
  },
  isInstant: {
    type: Boolean,
    default: false
  },
  endedAt: {
    type: Date,
    default: null
  },
  is_featured: {
    type: Boolean,
    default: false
  },
  is_paid: {
    type: Boolean,
    default: false
  },
  price: {
    type: Number,
    default: 0
  },
  room_settings: {
    mute_all: { type: Boolean, default: false },
    is_locked: { type: Boolean, default: false },
    allow_chat: { type: Boolean, default: true },
    chat_enabled: { type: Boolean, default: true },
    allow_mic: { type: Boolean, default: true },
    allow_camera: { type: Boolean, default: true },
    allow_screen_share: { type: Boolean, default: true },
    allow_whiteboard: { type: Boolean, default: true },
    allow_reactions: { type: Boolean, default: true },
    require_hand_raise: { type: Boolean, default: false },
    chat_mode: { type: String, enum: ['everyone', 'hosts_only', 'disabled'], default: 'everyone' }
  },
  sharedNotes: {
    type: String,
    default: ''
  },
  sharedTimer: {
    durationSeconds: { type: Number, default: 1500 },
    remainingSeconds: { type: Number, default: 1500 },
    isRunning: { type: Boolean, default: false },
    startedAt: { type: Date, default: null },
    label: { type: String, default: 'Focus Sprint' }
  },
  whiteboardStrokes: [{
    id: String,
    userId: String,
    tool: { type: String, enum: ['pen', 'rect', 'circle', 'line', 'text', 'eraser'], default: 'pen' },
    color: { type: String, default: '#0f172a' },
    width: { type: Number, default: 2 },
    points: [{ x: Number, y: Number }],
    text: String,
    x1: Number,
    y1: Number,
    x2: Number,
    y2: Number,
    createdAt: { type: Date, default: Date.now }
  }],
  whiteboardVersion: {
    type: Number,
    default: 0
  },
  recording_url: {
    type: String,
    default: null
  },
  external_video_url: {
    type: String,
    default: null
  },
  transcript_text: {
    type: String,
    default: null
  },
  translated_transcripts: {
    type: Map,
    of: String,
    default: {}
  },
  ai_summary: {
    type: String,
    default: null
  },
  ai_action_items: [{
    type: String
  }],
  rating_avg: {
    type: Number,
    default: 0
  },
  rating_count: {
    type: Number,
    default: 0
  },
  parent_series_id: {
    type: String,
    default: null
  },
  series_index: {
    type: Number,
    default: 1
  },
  series_total: {
    type: Number,
    default: 1
  },
  tags: [{
    type: String
  }],
  language: {
    type: String,
    default: 'English'
  },
  prerequisite_classes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VirtualClassroom'
  }],
  materials: [{
    title: String,
    url: String,
    type: { type: String, enum: ['link', 'gdrive', 'lms'], default: 'link' },
    uploaded_at: { type: Date, default: Date.now }
  }],
  announcements: [{
    message: String,
    created_at: { type: Date, default: Date.now }
  }],
  qa_questions: [{
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    question: { type: String, required: true },
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    is_answered: { type: Boolean, default: false },
    created_at: { type: Date, default: Date.now }
  }],
  communityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    default: null,
    index: true
  },
  spaceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Space',
    default: null
  },
  studyGroupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'StudyGroup',
    default: null,
    index: true
  },
  teamId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    default: null,
    index: true
  },
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    default: null
  }
}, { timestamps: true });

classroomSchema.index({ sessionCategory: 1, status: 1, scheduled_at: 1 });

module.exports = mongoose.model('VirtualClassroom', classroomSchema);
