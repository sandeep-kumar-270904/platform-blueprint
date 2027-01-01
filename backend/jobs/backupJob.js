const User = require('../models/User');
const { trackJobRun } = require('../services/jobTracker');

const runBackupJob = async () => {
  try {
    await trackJobRun('user_resume_backup', async () => {
      const now = new Date();
      const usersDue = await User.find({
        'resumeBackupSettings.interval': { $in: ['monthly', 'quarterly'] }
      }).select('_id resumeBackupSettings');

      for (const user of usersDue) {
        let isDue = false;
        if (!user.resumeBackupSettings.lastBackupAt) {
          isDue = true;
        } else {
          const msSinceLast = now - user.resumeBackupSettings.lastBackupAt;
          const thirtyDays = 30 * 24 * 60 * 60 * 1000;
          const ninetyDays = 90 * 24 * 60 * 60 * 1000;

          if (user.resumeBackupSettings.interval === 'monthly' && msSinceLast >= thirtyDays) {
            isDue = true;
          } else if (user.resumeBackupSettings.interval === 'quarterly' && msSinceLast >= ninetyDays) {
            isDue = true;
          }
        }

        if (isDue) {
          console.log(`[BackupJob] Recorded scheduled backup checkpoint for user ${user._id}`);
          user.resumeBackupSettings.lastBackupAt = now;
          await user.save();
        }
      }
    }, 'daily');
  } catch (error) {
    console.error('[BackupJob] Error running automated backups:', error?.message || error);
  }
};

module.exports = runBackupJob;
