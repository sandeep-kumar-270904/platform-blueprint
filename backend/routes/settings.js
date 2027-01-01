const express = require('express');
const router = express.Router();
const User = require('../models/User');
const NotificationPreference = require('../models/NotificationPreference');
const CommunityPost = require('../models/CommunityPost');
const CommunityComment = require('../models/CommunityComment');
const CommunityLike = require('../models/CommunityLike');
const RepairRequest = require('../models/RepairRequest');
const RepairProvider = require('../models/RepairProvider');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const emailService = require('../services/emailService');
const AuthEvent = require('../models/AuthEvent');
const UserSession = require('../models/UserSession');
const { recordAuditLog } = require('../models/GovernanceAuditLog');
const auth = require('../middleware/auth');
const { getJwtRefreshSecret } = require('../config/secrets');

const DEFAULT_NOTIFICATION_CHANNELS = { in_app: true, email: true };

router.post('/request-email-change', auth, async (req, res) => {
  try {
    const { newEmail, currentPassword } = req.body || {};
    const cleanEmail = String(newEmail || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (cleanEmail === String(user.email || '').toLowerCase()) {
      return res.status(400).json({ message: 'New email matches your current email address' });
    }

    const existingOwner = await User.findOne({ email: cleanEmail, _id: { $ne: user._id } }).lean();
    if (existingOwner) {
      return res.status(409).json({ message: 'This email address is already in use' });
    }

    if (user.authProvider === 'local' || user.password) {
      if (!currentPassword) return res.status(400).json({ message: 'Current password is required' });
      const isMatch = await bcrypt.compare(String(currentPassword), user.password || '');
      if (!isMatch) return res.status(400).json({ message: 'Incorrect current password' });
    }

    const emailChangeToken = crypto.randomBytes(32).toString('hex');
    user.pendingEmail = cleanEmail;
    user.emailChangeToken = emailChangeToken;
    await user.save();

    await AuthEvent.create({
      userId: user._id,
      eventType: 'email_change_requested',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    }).catch(() => {});

    await emailService.sendEmailChangeConfirmation(cleanEmail, user.email, emailChangeToken);

    res.json({ message: 'Confirmation email sent to new address' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/confirm-email-change', async (req, res) => {
  try {
    const { token } = req.body || {};
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ message: 'Invalid or expired token' });
    }
    const user = await User.findOne({ emailChangeToken: token });
    if (!user || !user.pendingEmail) return res.status(400).json({ message: 'Invalid or expired token' });

    user.email = user.pendingEmail;
    user.pendingEmail = null;
    user.emailChangeToken = null;
    await user.save();

    await AuthEvent.create({
      userId: user._id,
      eventType: 'email_changed',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    }).catch(() => {});

    res.json({ message: 'Email successfully updated' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/change-password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const pwStr = String(newPassword || '');
    if (pwStr.length < 8 || !/[A-Za-z]/.test(pwStr) || !/[0-9]/.test(pwStr)) {
      return res.status(400).json({
        message: 'New password must be at least 8 characters and include both letters and numbers',
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.authProvider === 'local' || user.password) {
      if (!currentPassword) return res.status(400).json({ message: 'Current password is required' });
      const isMatch = await bcrypt.compare(String(currentPassword), user.password || '');
      if (!isMatch) return res.status(400).json({ message: 'Incorrect current password' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(pwStr, salt);

    if (user.authProvider !== 'local') {
      user.authProvider = 'local';
    }

    const currentSid = req.user.sessionId || null;
    const newRefreshToken = jwt.sign(
      { id: user._id, ...(currentSid ? { sid: currentSid } : {}) },
      getJwtRefreshSecret(),
      { expiresIn: '30d' }
    );
    user.refreshToken = newRefreshToken;

    await user.save();

    // Revoke all other tracked device sessions so password compromise closes existing sessions
    const otherSessionFilter = currentSid
      ? { userId: user._id, isRevoked: false, sessionId: { $ne: currentSid } }
      : { userId: user._id, isRevoked: false };
    await UserSession.updateMany(otherSessionFilter, {
      $set: { isRevoked: true, revokedAt: new Date() },
    }).catch(() => {});

    if (currentSid) {
      const tokenHash = crypto.createHash('sha256').update(String(newRefreshToken)).digest('hex');
      await UserSession.updateOne(
        { sessionId: currentSid, userId: user._id },
        { $set: { tokenHash, lastUsedAt: new Date() } }
      ).catch(() => {});
    }

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });

    await AuthEvent.create({
      userId: user._id,
      eventType: 'password_changed',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata: { revokedOtherSessions: true },
    });

    // Send confirmation email
    emailService.sendPasswordChangedEmail(user.email).catch(console.error);

    res.json({ message: 'Password successfully updated' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

const RoomRental = require('../models/RoomRental');
const RoomBooking = require('../models/RoomBooking');
const RoomRentalAgreement = require('../models/RoomRentalAgreement');

router.post('/request-data-export', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    const posts = await CommunityPost.find({ user_id: req.user.id });
    const comments = await CommunityComment.find({ user_id: req.user.id });
    const likes = await CommunityLike.find({ user_id: req.user.id });
    
    // Repair & Maintenance Data
    const repairRequests = await RepairRequest.find({ userId: req.user.id }).lean();
    const userDoc = await User.findById(req.user.id).lean();
    const savedProviderIds = userDoc.savedRepairProviders || [];
    const savedProviders = await RepairProvider.find({ _id: { $in: savedProviderIds } }, 'name category').lean();

    const exportData = {
      profile: {
        username: user.username,
        email: user.email,
        joinedAt: user.createdAt
      },
      communityActivity: {
        posts,
        comments,
        likes
      },
      repairAndMaintenance: {
        repairRequests,
        savedProviders
      },
      roomRentals: {
        listings: await RoomRental.find({ lister: req.user.id }).lean(),
        bookingsSent: await RoomBooking.find({ renter: req.user.id }).lean(),
        bookingsReceived: await RoomBooking.find({ owner: req.user.id }).lean(),
        agreements: await RoomRentalAgreement.find({ $or: [{ owner: req.user.id }, { renter: req.user.id }] }).lean()
      }
    };
    
    res.setHeader('Deprecation', 'true');
    res.setHeader('Link', '</api/users/me/export>; rel="successor-version"');
    res.setHeader('Content-disposition', 'attachment; filename=my-activity.json');
    res.setHeader('Content-type', 'application/json');
    return res.status(200).send(JSON.stringify(exportData, null, 2));
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/delete-account', auth, async (req, res) => {
  try {
    const { email, currentPassword } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (!email || String(email).trim().toLowerCase() !== String(user.email || '').toLowerCase()) {
      return res.status(400).json({ message: 'Confirmation email does not match' });
    }

    if (user.authProvider === 'local' && user.password) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required to delete your account' });
      }
      const isMatch = await bcrypt.compare(String(currentPassword), user.password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Incorrect current password' });
      }
    }

    // Soft delete & anonymize: preserve shared content integrity ("Deleted User") while removing PII
    user.deletedAt = new Date();
    user.deactivatedAt = null;
    user.deletionRequestStatus = 'completed';
    user.deletionProcessedAt = user.deletedAt;
    user.username = `DeletedUser_${user._id}`;
    user.full_name = 'Deleted User';
    user.bio = '';
    user.location = '';
    user.avatar_url = null;
    user.email = `${user._id}@deleted.local`;
    user.pendingEmail = null;
    user.authProvider = 'deleted';
    user.password = null;
    user.googleId = null;
    user.githubId = null;
    user.linkedinId = null;
    user.skills = [];
    user.refreshToken = null;
    await user.save();

    await UserSession.updateMany(
      { userId: user._id, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date() } }
    );

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');

    await AuthEvent.create({
      userId: user._id,
      eventType: 'account_deleted',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    });

    await recordAuditLog({
      actorId: user._id,
      actorEmail: `${user._id}@deleted.local`,
      actorRole: user.role || 'student',
      action: 'account_self_deleted',
      category: 'user',
      targetType: 'user',
      targetId: String(user._id),
      targetLabel: 'Self-service account anonymization',
      req,
    }).catch(() => {});

    res.json({ message: 'Account scheduled for permanent deletion and personal data anonymized.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/settings/account-lifecycle - Current deactivation & deletion request status
router.get('/account-lifecycle', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select(
        'deactivatedAt deactivationReason deletedAt deletionRequestStatus deletionRequestedAt deletionScheduledFor deletionRequestReason'
      )
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });

    const accountStatus = user.deletedAt
      ? 'deleted'
      : user.deletionRequestStatus === 'pending'
        ? 'deletion_requested'
        : user.deactivatedAt
          ? 'deactivated'
          : 'active';

    res.json({
      accountStatus,
      deactivatedAt: user.deactivatedAt || null,
      deactivationReason: user.deactivationReason || '',
      deletionRequestStatus: user.deletionRequestStatus || 'none',
      deletionRequestedAt: user.deletionRequestedAt || null,
      deletionScheduledFor: user.deletionScheduledFor || null,
      deletionRequestReason: user.deletionRequestReason || '',
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load account lifecycle status', error: err.message });
  }
});

// POST /api/settings/deletion-request - Request permanent deletion with 14-day cancellation period
router.post('/deletion-request', auth, async (req, res) => {
  try {
    const { email, currentPassword, reason = '' } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.deletionRequestStatus === 'pending') {
      return res.status(409).json({ message: 'An account deletion request is already pending.' });
    }
    if (!email || String(email).trim().toLowerCase() !== String(user.email || '').toLowerCase()) {
      return res.status(400).json({ message: 'Confirmation email does not match.' });
    }
    if (user.authProvider === 'local' && user.password) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required for re-authentication.' });
      }
      const isMatch = await bcrypt.compare(String(currentPassword), user.password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Incorrect current password.' });
      }
    }

    const now = new Date();
    const scheduledFor = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    user.deletionRequestStatus = 'pending';
    user.deletionRequestedAt = now;
    user.deletionScheduledFor = scheduledFor;
    user.deletionRequestReason = String(reason || '').trim().slice(0, 500);
    await user.save();

    await AuthEvent.create({
      userId: user._id,
      eventType: 'account_deletion_requested',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata: { scheduledFor },
    }).catch(() => {});

    await recordAuditLog({
      actorId: user._id,
      actorEmail: user.email,
      actorRole: user.role || 'student',
      action: 'account_deletion_requested',
      category: 'user',
      targetType: 'user',
      targetId: String(user._id),
      targetLabel: user.email,
      metadata: { scheduledFor },
      req,
    }).catch(() => {});

    res.status(201).json({
      message: 'Account deletion scheduled. You can cancel within the 14-day recovery window.',
      deletionRequestStatus: user.deletionRequestStatus,
      deletionRequestedAt: user.deletionRequestedAt,
      deletionScheduledFor: user.deletionScheduledFor,
      deletionRequestReason: user.deletionRequestReason,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit account deletion request', error: err.message });
  }
});

// POST /api/settings/deletion-request/cancel - Cancel pending deletion request during grace period
router.post('/deletion-request/cancel', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.deletionRequestStatus !== 'pending') {
      return res.status(400).json({ message: 'No pending deletion request to cancel.' });
    }

    user.deletionRequestStatus = 'cancelled';
    user.deletionScheduledFor = null;
    await user.save();

    await AuthEvent.create({
      userId: user._id,
      eventType: 'account_deletion_cancelled',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    }).catch(() => {});

    await recordAuditLog({
      actorId: user._id,
      actorEmail: user.email,
      actorRole: user.role || 'student',
      action: 'account_deletion_cancelled',
      category: 'user',
      targetType: 'user',
      targetId: String(user._id),
      targetLabel: user.email,
      req,
    }).catch(() => {});

    res.json({
      message: 'Scheduled account deletion request cancelled.',
      deletionRequestStatus: user.deletionRequestStatus,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to cancel deletion request', error: err.message });
  }
});

// POST /api/settings/deactivate-account - Temporarily deactivate account safely
router.post('/deactivate-account', auth, async (req, res) => {
  try {
    const { currentPassword, confirmText, reason = '' } = req.body || {};
    if (String(confirmText || '').trim().toUpperCase() !== 'DEACTIVATE') {
      return res.status(400).json({ message: 'Type DEACTIVATE to confirm temporary account deactivation.' });
    }
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.authProvider === 'local' && user.password) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required for re-authentication.' });
      }
      const isMatch = await bcrypt.compare(String(currentPassword), user.password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Incorrect current password.' });
      }
    }

    user.deactivatedAt = new Date();
    user.deactivationReason = String(reason || '').trim().slice(0, 300);
    user.refreshToken = null;
    await user.save();

    await UserSession.updateMany(
      { userId: user._id, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date() } }
    );

    await AuthEvent.create({
      userId: user._id,
      eventType: 'account_deactivated',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata: { reason: user.deactivationReason },
    });

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');
    res.json({
      message: 'Account deactivated. You can reactivate anytime by signing back in.',
      deactivatedAt: user.deactivatedAt,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to deactivate account', error: err.message });
  }
});

// GET /api/settings/security-overview - Real sessions, login activity & provider connections
router.get('/security-overview', auth, async (req, res) => {
  try {
    const [user, sessions, events] = await Promise.all([
      User.findById(req.user.id)
        .select('email password isEmailVerified authProvider googleId githubId linkedinId knownDevices deactivatedAt deletedAt')
        .lean(),
      UserSession.find({ userId: req.user.id, isRevoked: false, expiresAt: { $gt: new Date() } })
        .sort({ lastUsedAt: -1 })
        .select('sessionId deviceOs deviceBrowser region ipAddress lastUsedAt createdAt')
        .lean(),
      AuthEvent.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .limit(15)
        .select('eventType ipAddress userAgent metadata createdAt')
        .lean(),
    ]);

    if (!user) return res.status(404).json({ message: 'User not found' });

    const currentSid = req.user.sessionId || null;
    const maskedSessions = sessions.map((s) => ({
      sessionId: s.sessionId,
      deviceOs: s.deviceOs || 'Unknown OS',
      deviceBrowser: s.deviceBrowser || 'Browser',
      region: s.region || 'Unknown',
      lastUsedAt: s.lastUsedAt || s.createdAt,
      createdAt: s.createdAt,
      isCurrent: Boolean(currentSid && s.sessionId === currentSid),
    }));

    res.json({
      email: user.email,
      isEmailVerified: Boolean(user.isEmailVerified),
      authProvider: user.authProvider || 'local',
      hasPassword: Boolean(user.password),
      connectedProviders: {
        google: Boolean(user.googleId),
        github: Boolean(user.githubId),
        linkedin: Boolean(user.linkedinId),
      },
      accountStatus: user.deletedAt ? 'scheduled_deletion' : user.deactivatedAt ? 'deactivated' : 'active',
      deactivatedAt: user.deactivatedAt || null,
      sessions: maskedSessions,
      recentActivity: events,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load account security overview', error: err.message });
  }
});

// POST /api/settings/providers/:provider/unlink - Disconnect OAuth provider safely without account lockout
router.post('/providers/:provider/unlink', auth, async (req, res) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    const providerMap = { google: 'googleId', github: 'githubId', linkedin: 'linkedinId' };
    const idField = providerMap[provider];
    if (!idField) {
      return res.status(400).json({ message: 'Unsupported authentication provider' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (!user[idField]) {
      return res.status(400).json({ message: `${provider} is not currently linked to your account` });
    }

    const otherLinkedCount = Object.entries(providerMap)
      .filter(([key, field]) => key !== provider && Boolean(user[field]))
      .length;
    const hasLocalPassword = Boolean(user.password);

    if (!hasLocalPassword && otherLinkedCount === 0) {
      return res.status(400).json({
        message: 'Cannot disconnect your only sign-in method. Set a password or connect another provider first.',
      });
    }

    if (hasLocalPassword) {
      const { currentPassword } = req.body || {};
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required to disconnect an authentication provider' });
      }
      const isMatch = await bcrypt.compare(String(currentPassword), user.password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Incorrect current password' });
      }
    }

    user[idField] = undefined;
    if (user.authProvider === provider) {
      if (hasLocalPassword) {
        user.authProvider = 'local';
      } else {
        const nextProvider = Object.entries(providerMap).find(([key, field]) => key !== provider && Boolean(user[field]));
        user.authProvider = nextProvider ? nextProvider[0] : 'local';
      }
    }
    await user.save();

    await AuthEvent.create({
      userId: user._id,
      eventType: 'oauth_unlinked',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata: { provider },
    }).catch(() => {});

    res.json({
      message: `${provider} disconnected from your account`,
      connectedProviders: {
        google: Boolean(user.googleId),
        github: Boolean(user.githubId),
        linkedin: Boolean(user.linkedinId),
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to disconnect provider', error: err.message });
  }
});

// POST /api/settings/sessions/:sessionId/revoke
router.post('/sessions/:sessionId/revoke', auth, async (req, res) => {
  try {
    const sess = await UserSession.findOne({ sessionId: req.params.sessionId, userId: req.user.id });
    if (!sess) return res.status(404).json({ message: 'Session not found' });
    sess.isRevoked = true;
    sess.revokedAt = new Date();
    await sess.save();

    await AuthEvent.create({
      userId: req.user.id,
      eventType: 'session_revoked',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata: { targetSessionId: sess.sessionId },
    });

    res.json({ revoked: true, sessionId: sess.sessionId });
  } catch (err) {
    res.status(500).json({ message: 'Failed to revoke session', error: err.message });
  }
});

// POST /api/settings/sessions/revoke-others
router.post('/sessions/revoke-others', auth, async (req, res) => {
  try {
    const currentSid = req.user.sessionId || null;
    const filter = currentSid
      ? { userId: req.user.id, isRevoked: false, sessionId: { $ne: currentSid } }
      : { userId: req.user.id, isRevoked: false };

    const result = await UserSession.updateMany(filter, {
      $set: { isRevoked: true, revokedAt: new Date() },
    });

    await AuthEvent.create({
      userId: req.user.id,
      eventType: 'sessions_revoked_all',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata: { count: result.modifiedCount || 0 },
    });

    res.json({ revokedCount: result.modifiedCount || 0 });
  } catch (err) {
    res.status(500).json({ message: 'Failed to revoke other sessions', error: err.message });
  }
});

// GET /api/settings/notifications
router.get('/notifications', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    let pref = await NotificationPreference.findOne({ user_id: req.user.id }).lean();
    if (!pref) {
      pref = {
        toggles: {
          community_like: true, community_comment: true, community_mention: true, community_follow: true, community_post: true, weekly_digest: true
        },
        channels: DEFAULT_NOTIFICATION_CHANNELS,
        frequency: 'instant',
        quiet_hours: { enabled: false, start_time: '22:00', end_time: '08:00' }
      };
    }
    
    res.json({ 
      preferences: {
        ...user.notificationPreferences,
        toggles: pref.toggles,
        channels: pref.channels || DEFAULT_NOTIFICATION_CHANNELS,
        frequency: pref.frequency || 'instant',
        quiet_hours: pref.quiet_hours
      } 
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/settings/notifications
router.put('/notifications', auth, async (req, res) => {
  try {
    const preferences = (req.body && req.body.preferences) ? req.body.preferences : (req.body || {});
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    // Deep merge for job_board (existing)
    if (preferences && preferences.job_board) {
      if (!user.notificationPreferences) {
        user.notificationPreferences = { job_board: {} };
      }
      if (!user.notificationPreferences.job_board) {
        user.notificationPreferences.job_board = {};
      }
      user.notificationPreferences.job_board = {
        ...user.notificationPreferences.job_board,
        ...preferences.job_board
      };
    }
    
    // Merge other module fields dynamically
    const additionalFields = [
      'liveSessionReminders', 'liveSessionResults', 'quizModeration', 'leaderboardActivity',
      'mentorUpdates', 'subscriptions', 'communityForums', 'cohorts', 'learningPaths',
      'scholarships', 'roommateConnections', 'community'
    ];
    for (const field of additionalFields) {
      if (preferences && preferences[field]) {
        if (!user.notificationPreferences) user.notificationPreferences = {};
        if (!user.notificationPreferences[field]) user.notificationPreferences[field] = {};
        user.notificationPreferences[field] = {
          ...user.notificationPreferences[field],
          ...preferences[field]
        };
      }
    }
    await user.save();

    // Update NotificationPreference
    if (preferences.toggles || preferences.quiet_hours || preferences.channels || preferences.frequency) {
      let pref = await NotificationPreference.findOne({ user_id: req.user.id });
      if (!pref) {
        pref = new NotificationPreference({ user_id: req.user.id });
      }
      if (preferences.channels) {
        pref.channels = {
          in_app: preferences.channels.in_app !== undefined ? Boolean(preferences.channels.in_app) : (pref.channels?.in_app ?? true),
          email: preferences.channels.email !== undefined ? Boolean(preferences.channels.email) : (pref.channels?.email ?? true),
        };
      }
      if (['instant', 'daily_digest'].includes(preferences.frequency)) {
        pref.frequency = preferences.frequency;
      }
      if (preferences.toggles) {
        const currentToggles = pref.toggles?.toObject ? pref.toggles.toObject() : (pref.toggles || {});
        pref.toggles = {
          ...currentToggles,
          ...preferences.toggles,
          placement: preferences.toggles.placement
            ? { ...(currentToggles.placement || {}), ...preferences.toggles.placement }
            : currentToggles.placement,
          alumniConnections: preferences.toggles.alumniConnections
            ? { ...(currentToggles.alumniConnections || {}), ...preferences.toggles.alumniConnections }
            : currentToggles.alumniConnections,
          phase1: preferences.toggles.phase1
            ? { ...(currentToggles.phase1 || {}), ...preferences.toggles.phase1 }
            : currentToggles.phase1,
          phase2: preferences.toggles.phase2
            ? { ...(currentToggles.phase2 || {}), ...preferences.toggles.phase2 }
            : currentToggles.phase2,
          phase3: preferences.toggles.phase3
            ? { ...(currentToggles.phase3 || {}), ...preferences.toggles.phase3 }
            : currentToggles.phase3,
          phase4: preferences.toggles.phase4
            ? { ...(currentToggles.phase4 || {}), ...preferences.toggles.phase4 }
            : currentToggles.phase4,
          phase5: preferences.toggles.phase5
            ? { ...(currentToggles.phase5 || {}), ...preferences.toggles.phase5 }
            : currentToggles.phase5,
          phase6: preferences.toggles.phase6
            ? { ...(currentToggles.phase6 || {}), ...preferences.toggles.phase6 }
            : currentToggles.phase6,
          phase7: preferences.toggles.phase7
            ? { ...(currentToggles.phase7 || {}), ...preferences.toggles.phase7 }
            : currentToggles.phase7,
          phase8: preferences.toggles.phase8
            ? { ...(currentToggles.phase8 || {}), ...preferences.toggles.phase8 }
            : currentToggles.phase8
        };
      }
      if (preferences.quiet_hours) {
        const qh = preferences.quiet_hours;
        const startStr = qh.start_time || qh.start || pref.quiet_hours?.start_time || '22:00';
        const endStr = qh.end_time || qh.end || pref.quiet_hours?.end_time || '08:00';
        const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
        if (!timeRegex.test(String(startStr)) || !timeRegex.test(String(endStr))) {
          return res.status(400).json({ message: 'Quiet hours must use valid 24-hour HH:mm times.' });
        }
        let tz = String(qh.timezone || pref.quiet_hours?.timezone || user.userPreferences?.timezone || 'UTC').trim() || 'UTC';
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: tz });
        } catch {
          return res.status(400).json({ message: 'Invalid quiet hours timezone identifier.' });
        }
        pref.quiet_hours = {
          enabled: qh.enabled !== undefined ? Boolean(qh.enabled) : Boolean(pref.quiet_hours?.enabled),
          start_time: String(startStr),
          end_time: String(endStr),
          timezone: tz,
        };
      }
      await pref.save();
    }

    const updatedPref = await NotificationPreference.findOne({ user_id: req.user.id }).lean();
    res.json({
      message: 'Preferences updated',
      toggles: updatedPref?.toggles,
      channels: updatedPref?.channels || DEFAULT_NOTIFICATION_CHANNELS,
      frequency: updatedPref?.frequency || 'instant',
      quiet_hours: updatedPref?.quiet_hours
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
