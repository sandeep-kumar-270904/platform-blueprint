const { processScheduledAnnouncements } = require('../services/announcementDispatchService');

let announcementTimer = null;

/**
 * Periodically polls due scheduled announcements (every 60s) and dispatches them reliably.
 */
function startAnnouncementCron(io = null) {
  if (announcementTimer) return;
  if (process.env.NODE_ENV === 'test') return;

  announcementTimer = setInterval(() => {
    processScheduledAnnouncements(io).catch((err) => {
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
