const mongoose = require('mongoose');
const { processScheduledAnnouncements } = require('../services/announcementDispatchService');
const { registerJob, trackJobRun } = require('../services/jobTracker');

let announcementTimer = null;

/**
 * Periodically polls due scheduled announcements (every 60s) and dispatches them reliably.
 */
function startAnnouncementCron(io = null) {
  if (announcementTimer) return;
  if (process.env.NODE_ENV === 'test') return;

  registerJob('scheduled_announcements', 'every 1m');
  announcementTimer = setInterval(() => {
    if (mongoose.connection.readyState !== 1) return;
    trackJobRun('scheduled_announcements', () => processScheduledAnnouncements(io), 'every 1m').catch((err) => {
      console.error('[AnnouncementCron] Scheduled announcement dispatch error:', err.message);
    });
  }, 60 * 1000);

  if (typeof announcementTimer.unref === 'function') {
    announcementTimer.unref();
  }
}

function stopAnnouncementCron() {
  if (announcementTimer) {
    clearInterval(announcementTimer);
    announcementTimer = null;
  }
}

module.exports = {
  startAnnouncementCron,
  stopAnnouncementCron,
  processScheduledAnnouncements,
};
