const mongoose = require('mongoose');

const agendaItemSchema = new mongoose.Schema({
  time: String,
  endTime: String,
  title: String,
  description: String,
  speakerName: String,
  locationOrLink: String,
});

const speakerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  role: { type: String, trim: true, maxlength: 160, default: '' },
  bio: { type: String, trim: true, maxlength: 600, default: '' },
  avatarUrl: { type: String, default: '' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
});

const registrationQuestionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  label: { type: String, required: true, trim: true, maxlength: 200 },
  required: { type: Boolean, default: false },
});

const announcementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
});

const resourceLinkSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  url: { type: String, required: true, trim: true, maxlength: 500 },
});

const eventSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  eventType: {
    type: String,
    enum: [
      'hackathon',
      'competition',
      'workshop',
      'seminar',
      'conference',
      'tech_event',
      'webinar',
      'career_event',
      'coding_contest',
      'college_activity',
      'cultural_activity',
      'placement_prep',
      'networking',
      'study_session',
      'community_meetup',
      'team_meeting',
      'other',
      'community_content',
    ],
    required: true,
  },
  bannerImage: { type: String, default: null },

  isExternalContent: { type: Boolean, default: false },

  startDate: { type: Date, required: function() { return !this.isExternalContent; } },
  endDate: { type: Date, required: function() { return !this.isExternalContent; } },
  startTime: { type: String, required: function() { return !this.isExternalContent; } },
  endTime: { type: String, required: function() { return !this.isExternalContent; } },

  eventMode: {
    type: String,
    enum: ['online', 'in_person', 'hybrid'],
    default: function() { return this.isVirtual ? 'online' : 'in_person'; },
  },
  isVirtual: { type: Boolean, default: false },
  venue: { type: String, required: false, default: '' },
  venueInstructions: { type: String, trim: true, maxlength: 500, default: '' },
  meetingUrl: { type: String, trim: true, default: null },
  classroomId: { type: mongoose.Schema.Types.ObjectId, ref: 'VirtualClassroom', default: null },

  visibility: {
    type: String,
    enum: ['public', 'community', 'group', 'invite_only', 'college'],
    default: 'public',
    index: true,
  },
  department: { type: String, trim: true, maxlength: 100, default: null },

  hostCollegeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'College',
    required: false,
    default: null,
  },
  communityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    default: null,
    index: true,
  },
  spaceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Space',
    default: null,
  },
  studyGroupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'StudyGroup',
    default: null,
    index: true,
  },
  teamId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    default: null,
    index: true,
  },

  hostedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  coOrganizers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  moderators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  hostName: { type: String, required: true },

  status: {
    type: String,
    enum: ['pending_approval', 'approved', 'rejected', 'cancelled'],
    default: 'pending_approval',
  },

  lifecycleStatus: {
    type: String,
    enum: ['draft', 'upcoming', 'live', 'completed', 'archived', 'cancelled', 'postponed', 'rescheduled'],
    default: 'upcoming',
  },
  cancelledReason: { type: String, trim: true, maxlength: 500, default: null },
  postponedTo: { type: Date, default: null },

  registrationRequired: { type: Boolean, default: true },
  registrationOpenAt: { type: Date, default: null },
  registrationDeadline: { type: Date, default: null },
  capacity: { type: Number, default: null },
  approvalRequired: { type: Boolean, default: false },
  waitlistEnabled: { type: Boolean, default: true },
  registrationQuestions: [registrationQuestionSchema],
  cancellationPolicy: { type: String, trim: true, maxlength: 500, default: '' },
  attendanceRequired: { type: Boolean, default: false },
  attendanceEnabled: { type: Boolean, default: true },
  checkInSecret: { type: String, default: null, select: false },
  checkInWindowMinutes: { type: Number, default: 120, min: 15, max: 1440 },
  externalRegistrationLink: { type: String, default: null },

  teamSize: {
    min: { type: Number, default: 1 },
    max: { type: Number, default: 1 },
  },
  prizes: [{ type: String }],
  agenda: [agendaItemSchema],
  speakers: [speakerSchema],
  requirements: { type: String, trim: true, maxlength: 1500, default: '' },
  relatedResources: [resourceLinkSchema],
  announcements: [announcementSchema],
  rulesDocument: { type: String, default: null },

  tags: [{ type: String }],
  rejectionReason: { type: String, default: null },

  reminded24h: { type: Boolean, default: false },
  reminded1h: { type: Boolean, default: false },

  avgRating: { type: Number, default: 0 },
  totalFeedbackCount: { type: Number, default: 0 },

  timezone: { type: String, default: 'UTC' },
  draft: { type: Boolean, default: false },

  registrationCount: { type: Number, default: 0 },

  source: {
    provider: {
      type: String,
      enum: ['INTERNAL', 'EXTERNAL_API', 'COLLEGE_FEED', 'ORGANIZER_FEED', 'PARTNER', 'DEV_COMMUNITY'],
      default: 'INTERNAL',
    },
    externalEventId: { type: String, default: null },
    externalUrl: { type: String, default: null },
    importedAt: { type: Date, default: null },
    lastSyncedAt: { type: Date, default: null },
    syncStatus: { type: String, default: 'HEALTHY' },
  },
}, { timestamps: true });

eventSchema.index({ startDate: 1, status: 1 });
eventSchema.index({ hostedBy: 1 });
eventSchema.index({ status: 1, lifecycleStatus: 1, startDate: 1, endDate: 1 });
eventSchema.index({ 'source.provider': 1, 'source.externalEventId': 1 });
eventSchema.index({ title: 'text', tags: 'text' });

module.exports = mongoose.model('Event', eventSchema);
