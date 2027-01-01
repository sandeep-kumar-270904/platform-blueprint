const mongoose = require('mongoose');
const RepairSlotHold = require('../models/RepairSlotHold');
const RepairRequest = require('../models/RepairRequest');
const notificationService = require('../services/notificationService');
const { registerJob, trackJobRun } = require('../services/jobTracker');

let slotWorkerTimer = null;

const runSlotExpirationCheck = async () => {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await trackJobRun('slot_expiration', async () => {
      const now = new Date();
      // Find expired holds that are still 'held'
      const expiredHolds = await RepairSlotHold.find({
        status: 'held',
        expiresAt: { $lt: now }
      });

      if (expiredHolds.length === 0) return;

      for (const hold of expiredHolds) {
        // Release the hold
        hold.status = 'released';
        await hold.save();

        // Update the request to remove slot guarantee
        if (hold.requestId) {
          const req = await RepairRequest.findById(hold.requestId);
          if (req && req.status === 'pending') {
            await notificationService.createNotification({
              userId: req.userId,
              message: `Your held slot for request on ${hold.date} has expired. Your request is still pending but the slot is no longer guaranteed.`,
              type: 'repair_slot_expired',
              relatedContentId: req._id,
              actionUrl: `/dashboard/repair-requests`
            });
          }
        }
      }

      console.log(`[Slot Worker] Expired ${expiredHolds.length} slot holds.`);
    }, 'every 1m');
  } catch (err) {
    console.error('[Slot Worker] Error running slot expiration check:', err?.message || err);
  }
};

const startSlotExpirationWorker = () => {
  if (slotWorkerTimer) return;
  registerJob('slot_expiration', 'every 1m');
  slotWorkerTimer = setInterval(runSlotExpirationCheck, 60 * 1000);
  if (typeof slotWorkerTimer.unref === 'function') {
    slotWorkerTimer.unref();
  }
  console.log('[Slot Worker] Started slot expiration background worker.');
};

module.exports = { startSlotExpirationWorker, runSlotExpirationCheck };
