const mongoose = require('mongoose');

const NotificationPreferenceSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  toggles: {
    community_like: { type: Boolean, default: true },
    community_comment: { type: Boolean, default: true },
    community_mention: { type: Boolean, default: true },
    community_follow: { type: Boolean, default: true },
    community_post: { type: Boolean, default: true },
    weekly_digest: { type: Boolean, default: true },
    marketing: { type: Boolean, default: false },
    quiz_updates: { type: Boolean, default: true },
    gamification: { type: Boolean, default: true },
    placement: {
      mock_reminders: { type: Boolean, default: true },
      streak_alerts: { type: Boolean, default: true },
      new_content: { type: Boolean, default: true },
      booking_status: { type: Boolean, default: true },
      feedback_prompts: { type: Boolean, default: true },
      milestones: { type: Boolean, default: true }
    },
    alumniConnections: {
      connection_requests: { type: Boolean, default: true },
      connection_responses: { type: Boolean, default: true },
      session_reminders: { type: Boolean, default: true },
      qa_responses: { type: Boolean, default: false },
      mentorship_updates: { type: Boolean, default: true }
    },
    phase1: {
      connection_requests: { type: Boolean, default: true },
      connection_accepted: { type: Boolean, default: true },
      direct_messages: { type: Boolean, default: true },
      group_invites: { type: Boolean, default: true },
      group_updates: { type: Boolean, default: true },
      invitation_accepted: { type: Boolean, default: true }
    },
    phase2: {
      community_invites: { type: Boolean, default: true },
      join_decisions: { type: Boolean, default: true },
      announcements: { type: Boolean, default: true },
      mentions: { type: Boolean, default: true },
      replies: { type: Boolean, default: true },
      qa_answers: { type: Boolean, default: true },
      moderation_updates: { type: Boolean, default: true }
    },
    phase3: {
      classroom_invites: { type: Boolean, default: true },
      session_reminders: { type: Boolean, default: true },
      admission_updates: { type: Boolean, default: true },
      study_room_invites: { type: Boolean, default: true },
      session_updates: { type: Boolean, default: true }
    },
    phase4: {
      event_invites: { type: Boolean, default: true },
      registration_updates: { type: Boolean, default: true },
      event_reminders: { type: Boolean, default: true },
      event_announcements: { type: Boolean, default: true },
      personal_reminders: { type: Boolean, default: true }
    },
    phase5: {
      new_opportunity: { type: Boolean, default: true },
      opportunity_deadline: { type: Boolean, default: true },
      placement_drive: { type: Boolean, default: true },
      application_update: { type: Boolean, default: true },
      assessment_reminder: { type: Boolean, default: true },
      interview_reminder: { type: Boolean, default: true },
      mentorship_referral: { type: Boolean, default: true },
      preparation_reminder: { type: Boolean, default: true }
    },
    phase6: {
      academic_deadlines: { type: Boolean, default: true },
      study_reminders: { type: Boolean, default: true },
      learning_goals: { type: Boolean, default: true },
      shared_notes: { type: Boolean, default: true },
      group_activity: { type: Boolean, default: true }
    },
    phase7: {
      ai_study_reminders: { type: Boolean, default: false },
      ai_document_analysis: { type: Boolean, default: true },
      ai_goal_suggestions: { type: Boolean, default: false }
    },
    phase8: {
      official_announcements: { type: Boolean, default: true },
      moderation_updates: { type: Boolean, default: true },
      support_ticket_updates: { type: Boolean, default: true },
      general_announcements: { type: Boolean, default: true },
      department_announcements: { type: Boolean, default: true },
      academic_announcements: { type: Boolean, default: true },
      placement_announcements: { type: Boolean, default: true },
      event_announcements: { type: Boolean, default: true },
      platform_notices: { type: Boolean, default: true }
    }
  },
  
  // Phase 12: Calendar & Reminder Sync + Channel & Frequency Rules
  channels: {
    in_app: { type: Boolean, default: true },
    email: { type: Boolean, default: true }
  },
  frequency: {
    type: String,
    enum: ['instant', 'daily_digest'],
    default: 'instant'
  },
  daily_digest: {
    enabled: { type: Boolean, default: true },
    delivery_time: { type: String, default: '08:00' }
  },
  eventReminders: [{
    eventType: { type: String, enum: ['mock_interview', 'oa_simulation', 'gd_session', 'weekly_challenge', 'prep_milestone', 'referral_followup'] },
    leadTimeMinutes: { type: Number, default: 1440 }, // Default 24 hours
    enabled: { type: Boolean, default: true }
  }],

  quiet_hours: {
    enabled: { type: Boolean, default: false },
    start_time: { type: String, default: '22:00' }, // HH:mm format
    end_time: { type: String, default: '08:00' }, // HH:mm format
    timezone: { type: String, default: 'UTC' }
  }
}, { timestamps: true });

module.exports = mongoose.model('NotificationPreference', NotificationPreferenceSchema);
