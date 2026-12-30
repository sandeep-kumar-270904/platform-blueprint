const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const PlacementDrive = require('../models/PlacementDrive');
const User = require('../models/User');
const notificationService = require('../services/notificationService');

let started = false;

/**
 * Periodically dispatches deduplicated reminders for:
 * 1. Saved opportunity deadlines within 24 hours
 * 2. Tracked assessments and interviews within 24 hours
 * 3. Active placement drive registration deadlines within 24 hours
 */
function startCareerRemindersCron() {
  if (started) return;
  started = true;

  const runCheck = async () => {
    try {
      const now = new Date();
      const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      // 1. Tracked assessments & interviews within 24h
      const upcomingApps = await JobApplication.find({
        archived: false,
        status: { $nin: ['rejected', 'withdrawn', 'expired', 'hired'] },
        $or: [
          { assessmentDate: { $gte: now, $lte: in24Hours } },
          { interviewDate: { $gte: now, $lte: in24Hours } }
        ]
      })
        .populate('job', 'title company')
        .lean();

      for (const app of upcomingApps) {
        const company = app.job?.company?.name || app.manualCompany || 'Company';
        const role = app.job?.title || app.manualRole || 'Role';
        if (app.assessmentDate && new Date(app.assessmentDate) >= now && new Date(app.assessmentDate) <= in24Hours) {
          const dayKey = new Date(app.assessmentDate).toISOString().slice(0, 10);
          await notificationService.sendNotification({
            userId: app.applicant,
            type: 'career_assessment_reminder',
            relatedContentId: app._id,
            dedupKey: `career_assess_${app._id}_${dayKey}`,
            title: 'Upcoming Assessment Reminder',
            message: `Assessment for ${role} at ${company} is scheduled within 24 hours.`,
            actionUrl: '/opportunities/applications'
          }).catch(() => {});
        }
        if (app.interviewDate && new Date(app.interviewDate) >= now && new Date(app.interviewDate) <= in24Hours) {
          const dayKey = new Date(app.interviewDate).toISOString().slice(0, 10);
          await notificationService.sendNotification({
            userId: app.applicant,
            type: 'career_interview_reminder',
            relatedContentId: app._id,
            dedupKey: `career_interview_${app._id}_${dayKey}`,
            title: 'Upcoming Interview Reminder',
            message: `Interview for ${role} at ${company} is scheduled within 24 hours.`,
            actionUrl: '/opportunities/applications'
          }).catch(() => {});
        }
      }

      // 2. Saved opportunity deadlines within 24h
      const closingJobs = await Job.find({
        status: 'published',
        applicationDeadline: { $gte: now, $lte: in24Hours }
      }).select('title company applicationDeadline').lean();

      if (closingJobs.length > 0) {
        const closingIds = closingJobs.map((j) => j._id);
        const savers = await User.find({ savedJobs: { $in: closingIds } }).select('_id savedJobs').lean();
        const closingMap = new Map(closingJobs.map((j) => [String(j._id), j]));

        for (const u of savers) {
          for (const jid of u.savedJobs || []) {
            const job = closingMap.get(String(jid));
            if (!job) continue;
            await notificationService.sendNotification({
              userId: u._id,
              type: 'opportunity_deadline_reminder',
              relatedContentId: job._id,
              dedupKey: `opp_deadline_${job._id}_${u._id}`,
              title: 'Opportunity Deadline Approaching',
              message: `Application deadline for ${job.title} at ${job.company?.name || 'Company'} is within 24 hours.`,
              actionUrl: `/opportunities/${job._id}`
            }).catch(() => {});
          }
        }
      }

      // 3. Auto-expire published jobs past deadline
      await Job.updateMany(
        { status: 'published', applicationDeadline: { $lt: now } },
        { $set: { status: 'expired' } }
      ).catch(() => {});

      await PlacementDrive.updateMany(
        { status: 'open', applicationDeadline: { $lt: now } },
        { $set: { status: 'in_progress' } }
      ).catch(() => {});
    } catch (err) {
      console.error('[CareerRemindersCron] Error:', err?.message || err);
    }
  };

  setInterval(runCheck, 15 * 60 * 1000);
}

module.exports = { startCareerRemindersCron };
