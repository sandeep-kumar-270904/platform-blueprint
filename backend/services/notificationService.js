const Notification = require('../models/Notification');
const UserReminderPreference = require('../models/UserReminderPreference');
const NotificationPreference = require('../models/NotificationPreference');
const User = require('../models/User');
const webpush = require('web-push');

if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    'mailto:support@antigravity.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
}

let _io = null;

function isWithinQuietHours(quietHours, fallbackTimezone = 'UTC', now = new Date()) {
  if (!quietHours || !quietHours.enabled || !quietHours.start_time || !quietHours.end_time) {
    return false;
  }
  const tz = String(quietHours.timezone || fallbackTimezone || 'UTC').trim() || 'UTC';
  let hh = now.getUTCHours();
  let mm = now.getUTCMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tz,
    }).formatToParts(now);
    const hPart = parts.find((p) => p.type === 'hour')?.value;
    const mPart = parts.find((p) => p.type === 'minute')?.value;
    if (hPart !== undefined && mPart !== undefined) {
      hh = parseInt(hPart, 10) % 24;
      mm = parseInt(mPart, 10);
    }
  } catch {
    hh = now.getUTCHours();
    mm = now.getUTCMinutes();
  }

  const startParts = String(quietHours.start_time).split(':');
  const endParts = String(quietHours.end_time).split(':');
  const startMins = parseInt(startParts[0], 10) * 60 + parseInt(startParts[1] || '0', 10);
  const endMins = parseInt(endParts[0], 10) * 60 + parseInt(endParts[1] || '0', 10);
  if (Number.isNaN(startMins) || Number.isNaN(endMins)) return false;

  const currentMins = hh * 60 + mm;
  if (startMins < endMins) {
    return currentMins >= startMins && currentMins <= endMins;
  }
  return currentMins >= startMins || currentMins <= endMins;
}

const init = (io) => {
  _io = io;
};

const sendNotification = async (data) => {
  try {
    const { userId, type, relatedContentId, actorId } = data;
    
    let isQuietHours = false;
    
    // Check muted posts
    const user = await User.findById(userId);
    if (user && user.muted_posts && relatedContentId && user.muted_posts.includes(relatedContentId)) {
      return null;
    }

    let actorName = 'Someone';
    if (actorId) {
       const actor = await User.findById(actorId).lean();
       if (actor) {
         actorName = actor.full_name || actor.username || 'Someone';
       }
    }
    
    // Fetch preferences
    const pref = await NotificationPreference.findOne({ user_id: userId });
    
    if (pref) {
      if (pref.channels?.in_app === false && !data.importantSecurityAlert) {
        return null;
      }
      const typeMap = {
        'community_post_liked': 'community_like',
        'community_post_commented': 'community_comment',
        'community_mention': 'community_mention',
        'community_follow': 'community_follow',
        'community_post': 'community_post',
        'weekly_digest': 'weekly_digest'
      };

      const placementTypeMap = {
        'placement_mock_reminder': 'mock_reminders',
        'placement_streak_alert': 'streak_alerts',
        'placement_new_content': 'new_content',
        'placement_booking_status': 'booking_status',
        'placement_feedback_prompt': 'feedback_prompts',
        'placement_milestone': 'milestones'
      };

      const teamHuntTypeMap = {
        'team_application': 'team_applications',
        'team_application_accepted': 'team_applications',
        'team_application_rejected': 'team_applications',
        'team_completed': 'team_reviews',
        'team_disbanded': 'team_updates',
        'team_member_removed': 'team_updates',
        'team_invite': 'team_invites'
      };

      const mappedField = typeMap[type];
      if (mappedField && pref.toggles && pref.toggles[mappedField] === false) {
        return null; 
      }
      
      const placementMapped = placementTypeMap[type];
      if (placementMapped && pref.toggles?.placement && pref.toggles.placement[placementMapped] === false) {
        return null;
      }

      const teamHuntMapped = teamHuntTypeMap[type];
      if (teamHuntMapped && pref.toggles?.teamHunt && pref.toggles.teamHunt[teamHuntMapped] === false) {
        return null;
      }

      const phase1TypeMap = {
        'connection_request': 'connection_requests',
        'new_connection_request': 'connection_requests',
        'connection_accepted': 'connection_accepted',
        'direct_message': 'direct_messages',
        'study_group_invite': 'group_invites',
        'group_join_request': 'group_updates',
        'group_request_approved': 'group_updates',
        'group_request_denied': 'group_updates',
        'group_role_updated': 'group_updates',
        'group_member_joined': 'group_updates',
        'invitation_accepted': 'invitation_accepted'
      };
      const phase1Mapped = phase1TypeMap[type];
      if (phase1Mapped && pref.toggles?.phase1 && pref.toggles.phase1[phase1Mapped] === false) {
        return null;
      }

      const phase2TypeMap = {
        'community_invite': 'community_invites',
        'community_join_request': 'join_decisions',
        'community_join_approved': 'join_decisions',
        'community_join_rejected': 'join_decisions',
        'community_announcement': 'announcements',
        'community_question_answered': 'qa_answers',
        'community_reply': 'replies',
        'community_moderation_action': 'moderation_updates',
        'community_role_updated': 'moderation_updates'
      };
      const phase2Mapped = phase2TypeMap[type];
      if (phase2Mapped && pref.toggles?.phase2 && pref.toggles.phase2[phase2Mapped] === false) {
        return null;
      }

      const phase3TypeMap = {
        'classroom_invite': 'classroom_invites',
        'classroom_reminder': 'session_reminders',
        'classroom_admission_request': 'admission_updates',
        'classroom_admitted': 'admission_updates',
        'classroom_rejected': 'admission_updates',
        'study_room_invite': 'study_room_invites',
        'classroom_rescheduled': 'session_updates',
        'classroom_cancelled': 'session_updates',
        'classroom_ended': 'session_updates',
        'study_room_started': 'session_updates'
      };
      const phase3Mapped = phase3TypeMap[type];
      if (phase3Mapped && pref.toggles?.phase3 && pref.toggles.phase3[phase3Mapped] === false) {
        return null;
      }

      const phase4TypeMap = {
        'event_invite': 'event_invites',
        'event_registration_confirmed': 'registration_updates',
        'event_registration_approved': 'registration_updates',
        'event_registration_rejected': 'registration_updates',
        'event_waitlist_promoted': 'registration_updates',
        'waitlist_confirmed': 'registration_updates',
        'event_reminder': 'event_reminders',
        'event_postponed': 'event_announcements',
        'event_rescheduled': 'event_announcements',
        'event_cancelled': 'event_announcements',
        'event_updated': 'event_announcements',
        'event_announcement': 'event_announcements',
        'event_attendance_confirmed': 'registration_updates',
        'personal_reminder_due': 'personal_reminders'
      };
      const phase4Mapped = phase4TypeMap[type];
      if (phase4Mapped && pref.toggles?.phase4 && pref.toggles.phase4[phase4Mapped] === false) {
        return null;
      }

      const phase5TypeMap = {
        'job_alert_match': 'new_opportunity',
        'company_new_job': 'new_opportunity',
        'opportunity_deadline_reminder': 'opportunity_deadline',
        'placement_drive_announcement': 'placement_drive',
        'placement_drive_registered': 'placement_drive',
        'placement_round_updated': 'application_update',
        'application_status_updated': 'application_update',
        'opportunity_application_received': 'application_update',
        'career_assessment_reminder': 'assessment_reminder',
        'career_interview_reminder': 'interview_reminder',
        'referral_request_response': 'mentorship_referral',
        'alumni_connection_request': 'mentorship_referral',
        'alumni_connection_response': 'mentorship_referral',
        'preparation_reminder': 'preparation_reminder'
      };
      const phase5Mapped = phase5TypeMap[type];
      if (phase5Mapped && pref.toggles?.phase5 && pref.toggles.phase5[phase5Mapped] === false) {
        return null;
      }

      const phase6TypeMap = {
        'academic_deadline_reminder': 'academic_deadlines',
        'study_plan_reminder': 'study_reminders',
        'learning_goal_updated': 'learning_goals',
        'note_shared_with_group': 'shared_notes',
        'workspace_resource_shared': 'group_activity'
      };
      const phase6Mapped = phase6TypeMap[type];
      if (phase6Mapped && pref.toggles?.phase6 && pref.toggles.phase6[phase6Mapped] === false) {
        return null;
      }

      // Phase 8 administrative announcement, moderation & support preferences
      if (type === 'platform_announcement') {
        if (pref.toggles?.phase8?.official_announcements === false) {
          return null;
        }
        const categoryMap = {
          general: 'general_announcements',
          department: 'department_announcements',
          academic: 'academic_announcements',
          placement: 'placement_announcements',
          event: 'event_announcements',
          platform_notice: 'platform_notices'
        };
        const catKey = categoryMap[data.metadata?.announcementCategory || 'general'] || 'general_announcements';
        if (pref.toggles?.phase8 && pref.toggles.phase8[catKey] === false) {
          return null;
        }
      }
      if (
        (type === 'support_ticket_created' ||
          type === 'support_ticket_updated' ||
          type === 'product_feedback_submitted' ||
          type === 'product_feedback_updated') &&
        pref.toggles?.phase8?.support_ticket_updates === false
      ) {
        return null;
      }
      if (type && type.startsWith('moderation_') && pref.toggles?.phase8?.moderation_updates === false) {
        return null;
      }

      // Phase 7 AI notifications strictly honor opt-in toggles (no unsolicited AI notifications)
      const phase7TypeMap = {
        'ai_study_reminder': { key: 'ai_study_reminders', defaultEnabled: false },
        'ai_document_analysis': { key: 'ai_document_analysis', defaultEnabled: true },
        'ai_goal_suggestion': { key: 'ai_goal_suggestions', defaultEnabled: false }
      };
      const phase7Rule = phase7TypeMap[type];
      if (phase7Rule) {
        const val = pref.toggles?.phase7?.[phase7Rule.key];
        const effective = typeof val === 'boolean' ? val : phase7Rule.defaultEnabled;
        if (!effective) {
          return null;
        }
      }
      
      // --- Connections Hub Email Preferences & Queuing ---
      const alumniEmailTypeMap = {
        'alumni_connection_request': 'connection_requests',
        'alumni_connection_response': 'connection_responses',
        'booking_requested': 'session_reminders',
        'booking_confirmed': 'session_reminders',
        'session_reminder': 'session_reminders',
        'booking_cancelled': 'session_reminders',
        'question_answered': 'qa_responses',
        'mentor_application_status': 'mentorship_updates'
      };
      const alumniPrefKey = alumniEmailTypeMap[type];
      if (alumniPrefKey) {
         // Default to true except qa_responses which is default false
         const defaultVal = alumniPrefKey === 'qa_responses' ? false : true;
         const isEnabled = pref.toggles?.alumniConnections?.[alumniPrefKey] ?? defaultVal;
         
         if (isEnabled && pref.channels?.email !== false) {
           data.deliveryChannels = data.deliveryChannels || ['in_app'];
           if (!data.deliveryChannels.includes('email')) {
             data.deliveryChannels.push('email');
           }
           data.emailSent = false;
           data.emailStatus = 'pending';
         }
      }

      // Enforce global email channel & frequency preferences cleanly (unless critical security alert)
      if (!data.importantSecurityAlert) {
        if (pref.channels?.email === false && Array.isArray(data.deliveryChannels)) {
          data.deliveryChannels = data.deliveryChannels.filter((c) => c !== 'email');
          if (data.emailStatus === 'pending') data.emailStatus = 'skipped';
        }
        if (pref.frequency === 'daily_digest') {
          data.metadata = { ...(data.metadata || {}), deliveryCadence: 'daily_digest' };
        }
      }

      if (!data.importantSecurityAlert && pref.quiet_hours?.enabled) {
        isQuietHours = isWithinQuietHours(pref.quiet_hours, user?.userPreferences?.timezone || 'UTC');
        if (isQuietHours) {
          data.metadata = { ...(data.metadata || {}), suppressedDuringQuietHours: true };
        }
      }
    }

    // Grouping logic for community likes and comments
    if (relatedContentId && (type === 'community_post_liked' || type === 'community_post_commented')) {
      const existing = await Notification.findOne({
        userId,
        type,
        relatedContentId,
        isRead: false
      });
      
      const newActor = actorId ? { userId: actorId, name: actorName } : null;

      if (existing) {
        if (newActor && !existing.actors.some(a => a.userId && a.userId.toString() === newActor.userId.toString())) {
           existing.actors.push(newActor);
        }
        existing.engagementCount = (existing.engagementCount || 1) + 1;
        const verb = type === 'community_post_liked' ? 'reacted to' : 'commented on';
        const firstName = existing.actors[0]?.name || 'Someone';
        const othersCount = existing.engagementCount - 1;
        
        existing.message = othersCount > 0 
          ? `${firstName} and ${othersCount} others ${verb} your post.` 
          : `${firstName} ${verb} your post.`;
          
        existing.updatedAt = new Date();
        await existing.save();
        
        if (!isQuietHours && _io) {
          _io.to(`user:${userId}`).emit('notification:new', existing);
        }
        return existing;
      }
      
      if (newActor) {
        data.actors = [newActor];
        data.engagementCount = 1;
        const verb = type === 'community_post_liked' ? 'reacted to' : 'commented on';
        data.message = `${actorName} ${verb} your post.`;
      }
    }

    // Phase 8: Roommate Connection Preferences and Digest Rollup
    if (type.startsWith('roommate_connection_')) {
      const roommateMap = {
        'roommate_connection_request': 'new_requests',
        'roommate_connection_accepted': 'accepted',
        'roommate_connection_declined': 'declined',
        'roommate_connection_disconnected': 'disconnected'
      };
      const prefKey = roommateMap[type];
      const roommatePref = user?.notificationPreferences?.roommateConnections?.[prefKey] || 'instant';

      if (roommatePref === 'off') {
        return null;
      } else if (roommatePref === 'digest') {
        const today = new Date();
        today.setHours(0,0,0,0);
        
        let existingDigest = await Notification.findOne({
          userId,
          type: 'roommate_digest',
          isRead: false,
          createdAt: { $gte: today }
        });

        if (existingDigest) {
          const meta = existingDigest.metadata || { new_requests: 0, accepted: 0, declined: 0, disconnected: 0 };
          meta[prefKey] = (meta[prefKey] || 0) + 1;
          existingDigest.metadata = meta;
          
          let parts = [];
          if (meta.new_requests > 0) parts.push(`${meta.new_requests} new request${meta.new_requests > 1 ? 's' : ''}`);
          if (meta.accepted > 0) parts.push(`${meta.accepted} accepted connection${meta.accepted > 1 ? 's' : ''}`);
          if (meta.declined > 0) parts.push(`${meta.declined} declined connection${meta.declined > 1 ? 's' : ''}`);
          if (meta.disconnected > 0) parts.push(`${meta.disconnected} disconnected connection${meta.disconnected > 1 ? 's' : ''}`);
          
          existingDigest.message = `You have ${parts.join(', ')} today.`;
          existingDigest.updatedAt = new Date();
          await existingDigest.save();
          
          return existingDigest;
        } else {
          // Change data to be a digest notification
          data.type = 'roommate_digest';
          data.message = `You have 1 ${prefKey.replace('_', ' ')} today.`;
          data.title = 'Roommate Activity Digest';
          data.metadata = { new_requests: 0, accepted: 0, declined: 0, disconnected: 0 };
          data.metadata[prefKey] = 1;
        }
      }
    }

    data.message = data.message || data.body || 'New Notification';

    // Deduplicate rapid repeated notifications (e.g., DM bursts or strict one-time announcement delivery)
    if (data.dedupKey) {
      if (data.strictDedup) {
        const existingStrict = await Notification.exists({
          userId,
          dedupKey: data.dedupKey
        });
        if (existingStrict) {
          return null;
        }
      }
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
      const existingDedup = await Notification.findOne({
        userId,
        dedupKey: data.dedupKey,
        isRead: false,
        updatedAt: { $gte: fifteenMinutesAgo }
      });
      if (existingDedup) {
        existingDedup.message = data.message;
        if (data.actionUrl) existingDedup.actionUrl = data.actionUrl;
        if (data.metadata) existingDedup.metadata = { ...(existingDedup.metadata || {}), ...data.metadata };
        existingDedup.engagementCount = (existingDedup.engagementCount || 1) + 1;
        await existingDedup.save();
        if (!isQuietHours && _io) {
          _io.to(`user:${userId}`).emit('notification:new', existingDedup);
          _io.to(`user:${userId}`).emit('notification:created', existingDedup);
        }
        return existingDedup;
      }
    }

    // --- Phase 7 & 5: Locale-Aware Team Hunt and Skill Swap Notification Templates ---
    if (user && user.locale && type && (type.startsWith('team_') || type.startsWith('skill_swap_'))) {
      const loc = user.locale;
      const titles = {
        'en': {
          'skill_swap_request': 'New Skill Swap Request',
          'skill_swap_accepted': 'Skill Swap Accepted',
          'skill_swap_declined': 'Skill Swap Update',
          'skill_swap_scheduled': 'Session Scheduled',
          'skill_swap_completed': 'Session Completed',
          'skill_swap_cancelled': 'Session Cancelled',
          'skill_swap_review_received': 'New Review Received',
          'skill_swap_badge': 'New Badge Earned!'
        },
        'es': {
          'team_application': 'Nueva Solicitud de Equipo',
          'team_application_accepted': '¡Solicitud Aceptada!',
          'team_application_rejected': 'Actualización de Solicitud',
          'team_completed': '¡Proyecto Completado!',
          'team_disbanded': 'Equipo Disuelto',
          'team_member_removed': 'Eliminado del Equipo',
          'skill_swap_request': 'Nueva Solicitud de Intercambio',
          'skill_swap_accepted': 'Intercambio Aceptado',
          'skill_swap_declined': 'Actualización de Intercambio',
          'skill_swap_scheduled': 'Sesión Programada',
          'skill_swap_completed': 'Sesión Completada',
          'skill_swap_cancelled': 'Sesión Cancelada',
          'skill_swap_review_received': 'Nueva Reseña Recibida',
          'skill_swap_badge': '¡Nueva Insignia Obtenida!'
        },
        'ar': {
          'team_application': 'طلب انضمام جديد للفريق',
          'team_application_accepted': 'تم قبول الطلب!',
          'team_application_rejected': 'تحديث حالة الطلب',
          'team_completed': 'اكتمل المشروع!',
          'team_disbanded': 'تم حل الفريق',
          'team_member_removed': 'تمت إزالتك من الفريق',
          'skill_swap_request': 'طلب تبادل مهارات جديد',
          'skill_swap_accepted': 'تم قبول التبادل',
          'skill_swap_declined': 'تحديث حالة التبادل',
          'skill_swap_scheduled': 'تمت جدولة الجلسة',
          'skill_swap_completed': 'اكتملت الجلسة',
          'skill_swap_cancelled': 'تم إلغاء الجلسة',
          'skill_swap_review_received': 'تلقيت تقييم جديد',
          'skill_swap_badge': 'حصلت على شارة جديدة!'
        }
      };
      if (titles[loc] && titles[loc][type]) {
        data.title = titles[loc][type];
      }
    }
    // --------------------------------------------------------------

    const created = await Notification.create(data);
    
    if (!isQuietHours && _io) {
      _io.to(`user:${userId}`).emit('notification:new', created);
      _io.to(`user:${userId}`).emit('notification:created', created);
    }
    
    if (!isQuietHours && user && user.webPushSubscriptions && user.webPushSubscriptions.length > 0) {
      let title = created.title || 'StudentHub Notification';
      if (type && type.startsWith('team_')) title = created.title || 'Team Hunt';
      else if (type && type.startsWith('community_')) title = created.title || 'Community Feed';
      else if (type && type.startsWith('placement_')) title = created.title || 'Placement Prep';
      else if (type && type.startsWith('skill_swap_')) title = created.title || 'Skill Swap';
      else if (type && type.startsWith('event_')) title = created.title || 'Events';
      
      let url = '/';
      const t = type || '';
      if (t.startsWith('team_')) {
        url = created.relatedContentId ? `/team-hunt/${created.relatedContentId}` : '/team-hunt/dashboard';
      } else if (t.startsWith('skill_swap_')) {
        url = '/skill-swap';
      } else if (t.startsWith('event_') || t === 'waitlist_confirmed') {
        url = created.relatedContentId ? `/events/${created.relatedContentId}` : '/events';
      } else if (t.startsWith('community_')) {
        url = created.actionUrl || '/communities';
      } else if (t.startsWith('placement_') || t === 'placement_referral') {
        url = '/placement-dashboard';
      } else if (t.startsWith('roommate_')) {
        url = '/roommates';
      } else if (t.startsWith('booking_') || t.startsWith('mentor_') || t === 'session_reminder') {
        url = '/mentors';
      } else if (t.startsWith('study_group_') || t.startsWith('group_')) {
        url = created.relatedContentId ? `/study-groups/${created.relatedContentId}` : '/study-groups';
      } else if (t === 'connection_request' || t === 'new_connection_request') {
        url = '/people?tab=requests';
      } else if (t === 'connection_accepted' || t === 'connection_declined') {
        url = '/people?tab=connections';
      } else if (t === 'invitation_accepted') {
        url = '/people?tab=invitations';
      } else if (t === 'direct_message') {
        url = '/messages';
      } else if (t.startsWith('alumni_')) {
        url = '/alumni-connections';
      } else if (t.startsWith('college_')) {
        url = created.relatedContentId ? `/colleges/${created.relatedContentId}` : '/colleges';
      } else if (t.startsWith('room_rental') || t.startsWith('room_agreement')) {
        url = '/room-rentals';
      } else if (t === 'quiz_assigned' || t === 'quiz_completed') {
        url = '/quizzes';
      } else if (t.startsWith('classroom_') || t === 'virtual_class' || t === 'course' || t === 'course_enrolled') {
        url = created.relatedContentId ? `/classrooms/${created.relatedContentId}` : '/classrooms';
      } else if (created.relatedContentId) {
        // Fallback for any unknown features that relied on the old behavior
        url = `/classrooms/${created.relatedContentId}`;
      }

      const payload = JSON.stringify({
        title,
        body: created.message || created.body || 'New Notification',
        url
      });
      for (const sub of user.webPushSubscriptions) {
        try {
          await webpush.sendNotification(sub, payload);
        } catch (err) {
          console.error('Web push error:', err.statusCode || err.message);
          if (err.statusCode === 410 || err.statusCode === 404) {
            await User.updateOne(
              { _id: user._id },
              { $pull: { webPushSubscriptions: { endpoint: sub.endpoint } } }
            ).catch(() => {});
          }
        }
      }
    }
    
    return created;
  } catch (err) {
    console.error('Notification creation failed:', err);
    // Fail silently so as not to break core business flows like submitting an application
    return null;
  }
};

const getIo = () => _io;

const notifyUser = async (userId, payload = {}) => {
  return sendNotification({ userId, ...payload });
};

exports.init = init;
exports.getIo = getIo;
exports.sendNotification = sendNotification;
exports.createNotification = sendNotification;
exports.notifyUser = notifyUser;
