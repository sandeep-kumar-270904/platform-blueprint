/**
 * Read-only data integrity and background queue auditor (Phase 9).
 * Never performs automatic destructive mutations or deletions.
 */
const defaultModels = () => ({
  StripeEvent: require('../models/StripeEvent'),
  Notification: require('../models/Notification'),
  Event: require('../models/Event'),
  MentorBooking: require('../models/MentorBooking'),
  User: require('../models/User')
});

async function runDataIntegrityAudit(modelsOverride = null) {
  const { StripeEvent, Notification, Event, MentorBooking, User } = modelsOverride || defaultModels();
  const staleThreshold = new Date(Date.now() - 15 * 60 * 1000);

  const [
    failedStripeEvents,
    failedEmailNotifications,
    stuckEmailLocks,
    negativeCapacityEvents,
    expiredPendingBookings,
    totalUsers
  ] = await Promise.all([
    StripeEvent.countDocuments({ status: 'failed' }),
    Notification.countDocuments({ deliveryChannels: 'email', emailStatus: 'failed' }),
    Notification.countDocuments({
      deliveryChannels: 'email',
      emailStatus: 'processing',
      emailLockedUntil: { $lt: new Date() }
    }),
    Event.countDocuments({ registrationCount: { $lt: 0 } }),
    MentorBooking.countDocuments({
      paymentStatus: 'pending',
      paymentExpiresAt: { $ne: null, $lt: staleThreshold }
    }),
    User.countDocuments({ deletedAt: null })
  ]);

  const findings = {
    failedStripeEvents,
    failedEmailNotifications,
    stuckEmailLocks,
    negativeCapacityEvents,
    expiredPendingBookings
  };
  const anomalyCount = Object.values(findings).reduce((sum, n) => sum + Number(n || 0), 0);

  return {
    auditedAt: new Date().toISOString(),
    healthy: anomalyCount === 0,
    anomalyCount,
    totalActiveUsers: totalUsers,
    findings
  };
}

if (require.main === module) {
  const connectDB = require('../db');
  connectDB()
    .then(() => runDataIntegrityAudit())
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error('Data integrity audit failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runDataIntegrityAudit };
