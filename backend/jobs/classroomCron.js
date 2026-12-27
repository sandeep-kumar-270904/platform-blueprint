const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const notificationService = require('../services/notificationService');

let cronStarted = false;

// Cron job checking upcoming classes every 60 seconds
const startCron = () => {
  if (cronStarted) return;
  cronStarted = true;
  console.log('Classroom reminder cron started.');
  setInterval(async () => {
    try {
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
          }

          console.log(`[Cron] Sent ${participants.length} reminders for class ${classroom._id}`);
          await ClassroomParticipant.updateMany(
            { classroom_id: classroom._id, reminders_opt_in: true },
            { $set: { reminders_opt_in: false } }
          );
        }
      }
    } catch (err) {
      console.error('[Cron] Error in classroom reminder job', err);
    }
  }, 60000);
};

module.exports = { startCron };
