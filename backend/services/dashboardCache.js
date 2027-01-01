const NodeCache = require('node-cache');
const dashboardCache = new NodeCache({ stdTTL: 30, checkperiod: 45 });

const notifyDashboardUpdate = (req, userId) => {
  if (!userId) return;
  const uid = userId.toString();
  dashboardCache.del(`dashboard_summary_${uid}`);
  if (req && req.io) {
    req.io.to(`user_${uid}`).emit('dashboard-stats-updated');
  }
};

module.exports = {
  dashboardCache,
  notifyDashboardUpdate
};
