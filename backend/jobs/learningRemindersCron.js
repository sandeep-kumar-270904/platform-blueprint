const AcademicTask = require('../models/AcademicTask');
const StudyGoal = require('../models/StudyGoal');
const notificationService = require('../services/notificationService');

let started = false;

/**
 * Periodically dispatches deduplicated alerts for:
 * 1. Upcoming academic assignments & exams within 24 hours
 * 2. Scheduled study plan tasks due today / within 4 hours
 * Respects NotificationPreference.toggles.phase6.
 */
function startLearningRemindersCron() {
  if (started) return;
  started = true;

  const runCheck = async () => {
    try {
      const now = new Date();
      const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const in4Hours = new Date(now.getTime() + 4 * 60 * 60 * 1000);

      // 1. Academic deadlines within 24h
      const upcomingAcademic = await AcademicTask.find({
        isArchived: false,
        status: { $in: ['todo', 'in_progress'] },
        dueAt: { $gte: now, $lte: in24Hours },
      })
        .select('userId title taskType dueAt')
        .lean();

      for (const task of upcomingAcademic) {
        const dayKey = new Date(task.dueAt).toISOString().slice(0, 10);
        await notificationService.sendNotification({
          userId: task.userId,
          type: 'academic_deadline_reminder',
          relatedContentId: task._id,
          dedupKey: `acad_dl_${task._id}_${dayKey}`,
          title: 'Upcoming Academic Deadline',
          message: `Reminder: "${task.title}" (${String(task.taskType).replace('_', ' ')}) is due within 24 hours.`,
          actionUrl: '/learning/tasks',
        }).catch(() => {});
      }

      // 2. Active study plan tasks due/scheduled within 4 hours
      const goals = await StudyGoal.find({
        status: 'active',
        'tasks.status': { $in: ['pending', 'in_progress'] },
      })
        .select('userId title tasks')
        .lean();

      for (const g of goals) {
        for (const t of g.tasks || []) {
          if (t.status === 'completed') continue;
          const target = t.dueAt || t.scheduledDate;
          if (!target || new Date(target) < now || new Date(target) > in4Hours) continue;
          const dayKey = new Date(target).toISOString().slice(0, 13);
          await notificationService.sendNotification({
            userId: g.userId,
            type: 'study_plan_reminder',
            relatedContentId: t._id,
            dedupKey: `study_task_${t._id}_${dayKey}`,
            title: 'Scheduled Study Session',
            message: `Study plan reminder: "${t.title}" (${g.title}).`,
            actionUrl: '/learning/planner',
          }).catch(() => {});
        }
      }
    } catch (err) {
      console.error('[LearningRemindersCron] Error:', err?.message || err);
    }
  };

  setInterval(runCheck, 15 * 60 * 1000);
}

module.exports = { startLearningRemindersCron };
