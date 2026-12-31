const Notification = require('../models/Notification');
const NotificationPreference = require('../models/NotificationPreference');
const PlacementRegistration = require('../models/PlacementRegistration');
const PlatformAnnouncement = require('../models/PlatformAnnouncement');
const User = require('../models/User');
const notificationService = require('./notificationService');

const CATEGORY_TO_PHASE8_KEY = {
  general: 'general_announcements',
  department: 'department_announcements',
  academic: 'academic_announcements',
  placement: 'placement_announcements',
  event: 'event_announcements',
  platform_notice: 'platform_notices',
};

/**
 * Builds a deterministic Mongoose filter for targeted announcement delivery.
 * Supports roles, departments, academicYears, batches, and eligible user groups.
 */
async function buildAnnouncementRecipientFilter(targetAudience = {}) {
  const filter = { deletedAt: null, banned: false };
  const roles = Array.isArray(targetAudience.roles) ? targetAudience.roles.filter(Boolean) : [];
  const departments = Array.isArray(targetAudience.departments) ? targetAudience.departments.filter(Boolean) : [];
  const academicYears = Array.isArray(targetAudience.academicYears) ? targetAudience.academicYears.filter(Boolean) : [];
  const batches = Array.isArray(targetAudience.batches) ? targetAudience.batches.filter(Boolean) : [];
  const eligibleGroup = String(targetAudience.eligibleGroup || 'all');

  if (roles.length > 0) {
    filter.$or = [{ role: { $in: roles } }, { governanceRole: { $in: roles } }];
  }
  if (departments.length > 0) filter.department = { $in: departments };
  if (academicYears.length > 0) filter.academicYear = { $in: academicYears };
  if (batches.length > 0) filter.batch = { $in: batches };

  if (eligibleGroup === 'verified_students') {
    filter.institutionVerified = true;
  } else if (eligibleGroup === 'host_verified') {
    filter.is_verified_host = true;
  } else if (eligibleGroup === 'active_last_30d') {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    filter.updatedAt = { $gte: thirtyDaysAgo };
  } else if (eligibleGroup === 'placement_registered') {
    const studentIds = await PlacementRegistration.distinct('studentId', { status: { $ne: 'withdrawn' } });
    filter._id = { $in: studentIds };
  }

  return filter;
}

/**
 * Dispatches an announcement document with preference respect, strict per-user
 * deduplication, and accurate delivery/skip/failure accounting.
 */
async function dispatchAnnouncementDoc(doc, matchingUsers, { io = null, actorId = null, isRetry = false } = {}) {
  const dedupKey = `announcement_${String(doc._id)}`;
  const category = doc.category || 'general';
  const prefKey = CATEGORY_TO_PHASE8_KEY[category] || 'general_announcements';
  const prefix = doc.priority === 'urgent' ? '[URGENT] ' : doc.priority === 'important' ? '[Announcement] ' : '';

  const recipientIds = matchingUsers.map((u) => u._id);

  // Batch lookup existing notifications & user preferences to prevent duplicate delivery
  const [existingNotifs, optedOutPrefs] = recipientIds.length > 0
    ? await Promise.all([
        Notification.find({ userId: { $in: recipientIds }, dedupKey }).select('userId').lean(),
        NotificationPreference.find({
          user_id: { $in: recipientIds },
          [`toggles.phase8.${prefKey}`]: false,
        }).select('user_id').lean(),
      ])
    : [[], []];

  const alreadyDeliveredSet = new Set(existingNotifs.map((n) => String(n.userId)));
  const optedOutSet = new Set(optedOutPrefs.map((p) => String(p.user_id)));

  let delivered = alreadyDeliveredSet.size;
  let skippedPreference = 0;
  let failed = 0;
  let lastError = '';

  for (const recipient of matchingUsers) {
    const uid = String(recipient._id);
    if (alreadyDeliveredSet.has(uid)) {
      continue;
    }
    if (optedOutSet.has(uid)) {
      skippedPreference += 1;
      continue;
    }
    try {
      const notif = await notificationService.createNotification({
        userId: recipient._id,
        type: 'platform_announcement',
        relatedContentId: doc._id,
        dedupKey,
        strictDedup: true,
        title: doc.title,
        message: `${prefix}${doc.title}: ${doc.message.slice(0, 220)}`,
        actionUrl: doc.actionUrl || '/notifications',
        metadata: {
          announcementId: String(doc._id),
          announcementCategory: category,
          priority: doc.priority,
        },
      });
      if (notif) {
        delivered += 1;
        if (io) {
          io.to(uid).emit('notification:new', {
            type: 'platform_announcement',
            title: doc.title,
            message: doc.message,
            category,
          });
        }
      } else {
        skippedPreference += 1;
      }
    } catch (err) {
      failed += 1;
      lastError = err?.message || 'Notification creation failed';
    }
  }

  doc.recipientCount = matchingUsers.length;
  doc.deliveredCount = delivered;
  doc.skippedPreferenceCount = skippedPreference;
  doc.failedCount = failed;
  doc.lastDispatchError = lastError;
  doc.isDispatching = false;
  if (isRetry) {
    doc.retryCount = (doc.retryCount || 0) + 1;
  }

  if (failed > 0 && delivered === 0 && skippedPreference === 0 && matchingUsers.length > 0) {
    doc.status = 'failed';
  } else if (failed > 0) {
    doc.status = 'partial_failure';
    doc.sentAt = doc.sentAt || new Date();
  } else {
    doc.status = 'sent';
    doc.sentAt = doc.sentAt || new Date();
  }

  if (actorId) {
    doc.sentBy = actorId;
  }
  await doc.save();
  return doc;
}

/**
 * Finds due scheduled announcements and dispatches them safely with atomic locking
 * so concurrent cron runs or retries cannot double-send.
 */
async function processScheduledAnnouncements(io = null) {
  const now = new Date();
  const processed = [];

  while (true) {
    const claimed = await PlatformAnnouncement.findOneAndUpdate(
      {
        status: 'scheduled',
        isDispatching: { $ne: true },
        scheduledFor: { $lte: now },
      },
      { $set: { isDispatching: true } },
      { returnDocument: 'after', sort: { scheduledFor: 1 } }
    );

    if (!claimed) break;

    try {
      const filter = await buildAnnouncementRecipientFilter(claimed.targetAudience || {});
      const matchingUsers = await User.find(filter).select('_id').limit(5000).lean();
      await dispatchAnnouncementDoc(claimed, matchingUsers, {
        io,
        actorId: claimed.createdBy,
      });
      processed.push(claimed);
    } catch (err) {
      claimed.isDispatching = false;
      claimed.status = 'failed';
      claimed.lastDispatchError = err?.message || 'Scheduled dispatch failed';
      await claimed.save();
      processed.push(claimed);
    }
  }

  return processed;
}

module.exports = {
  CATEGORY_TO_PHASE8_KEY,
  buildAnnouncementRecipientFilter,
  dispatchAnnouncementDoc,
  processScheduledAnnouncements,
};
