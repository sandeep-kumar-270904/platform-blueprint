const mongoose = require('mongoose');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const User = require('../models/User');
const NotificationPreference = require('../models/NotificationPreference');
const notificationService = require('../services/notificationService');
const emailService = require('../services/emailService');
const { registerJob, trackJobRun } = require('../services/jobTracker');

let cronStarted = false;
let classroomTimer = null;

// Cron job checking upcoming classes every 60 seconds
const startCron = () => {
  if (cronStarted) return;
  cronStarted = true;
  registerJob('classroom_reminders', 'every 1m');
  console.log('Classroom reminder cron started.');
  classroomTimer = setInterval(async () => {
    if (mongoose.connection.readyState !== 1) return;
    try {
      await trackJobRun('classroom_reminders', async () => {
        const now = new Date();
        // Look for classes starting between 14 and 16 minutes from now
        const in14Mins = new Date(now.getTime() + 14 * 60000);
        const in16Mins = new Date(now.getTime() + 16 * 60000);

        const upcomingClasses = await VirtualClassroom.find({
          scheduled_at: { $gte: in14Mins, $lte: in16Mins },
          status: { $nin: ['cancelled', 'completed', 'draft'] }
        }).lean();

        for (const classroom of upcomingClasses) {
          const participants = await ClassroomParticipant.find({
            classroom_id: classroom._id,
            reminders_opt_in: true,
            status: { $in: ['registered', 'waitlisted', 'attending'] }
          }).lean();

          if (participants.length > 0) {
            const userIds = participants.map((p) => p.user_id);
            const [users, prefs] = await Promise.all([
              User.find({ _id: { $in: userIds } }).select('email').lean(),
              NotificationPreference.find({ user_id: { $in: userIds } }).select('user_id toggles.phase3').lean()
            ]);
            const emailByUser = new Map(users.map((u) => [String(u._id), u.email]));
            const prefByUser = new Map(prefs.map((pr) => [String(pr.user_id), pr]));

            for (const p of participants) {
              await notificationService.sendNotification({
                userId: p.user_id,
                type: 'classroom_reminder',
                relatedLiveSession: classroom._id,
                relatedContentId: classroom._id,
                dedupKey: `cls_rem_15m:${classroom._id}:${p.user_id}`,
                title: 'Classroom Starting Soon',
                message: `Reminder: "${classroom.title}" starts in 15 minutes!`,
                actionUrl: `/class-preview/${classroom._id}`
              });

              const recipientEmail = emailByUser.get(String(p.user_id));
              const pref = prefByUser.get(String(p.user_id));
              if (recipientEmail && pref?.toggles?.phase3?.session_reminders !== false) {
                emailService
                  .sendClassroomReminderEmail(recipientEmail, {
                    title: classroom.title,
                    isStudyRoom: classroom.sessionCategory === 'study_room',
                    scheduledAt: classroom.scheduled_at,
                    classroomId: classroom._id.toString()
                  })
                  .catch((err) => console.error('Classroom reminder email failed:', err?.message || err));
              }
            }

            console.log(`[Cron] Sent ${participants.length} reminders for class ${classroom._id}`);
            await ClassroomParticipant.updateMany(
              { classroom_id: classroom._id, reminders_opt_in: true },
              { $set: { reminders_opt_in: false } }
            );
          }
        }
      }, 'every 1m');
    } catch (err) {
      console.error('[Cron] Error in classroom reminder job', err?.message || err);
    }
  }, 60000);
  if (typeof classroomTimer.unref === 'function') {
    classroomTimer.unref();
  }
};

module.exports = { startCron };
