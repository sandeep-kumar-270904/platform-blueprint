const express = require('express');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const router = express.Router();

const authMiddleware = require('../middleware/auth');
const isNotBanned = require('../middleware/isNotBanned');
const {
  requireGovernanceAccess,
  requirePermission,
  requireAnyPermission,
  loadGovernanceIdentity,
  checkDepartmentScope,
} = require('../middleware/rbac');
const {
  PERMISSION_CATALOG,
  GOVERNANCE_ROLES,
  ADMIN_GOVERNANCE_ROLES,
  resolveGovernanceRole,
  normalizePermissionKey,
  getDotPermissions,
  hasPermission,
  canAssignRoleAndPermissions,
} = require('../config/rbac');
const { GovernanceAuditLog, recordAuditLog } = require('../models/GovernanceAuditLog');
const GovernanceReport = require('../models/GovernanceReport');
const InstitutionalConfig = require('../models/InstitutionalConfig');
const PlatformAnnouncement = require('../models/PlatformAnnouncement');

const User = require('../models/User');
const Note = require('../models/Note');
const LearningResource = require('../models/LearningResource');
const Community = require('../models/Community');
const CommunityPost = require('../models/CommunityPost');
const Event = require('../models/Event');
const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const PlacementDrive = require('../models/PlacementDrive');
const PlacementRegistration = require('../models/PlacementRegistration');
const InterviewExperience = require('../models/InterviewExperience');
const Notification = require('../models/Notification');
const AIProviderConfig = require('../models/AIProviderConfig');
const AIUsageRecord = require('../models/AIUsageRecord');
const Report = require('../models/Report');
const JobReport = require('../models/JobReport');
const QuizReport = require('../models/QuizReport');
const NewsReport = require('../models/NewsReport');

const notificationService = require('../services/notificationService');
const { getAdminUsageOverview } = require('../services/ai/aiUsageService');
const { buildSafeRegex } = require('../utils/regexSafety');
const rateLimit = require('express-rate-limit');

const reportSubmitLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 12 });
const announcementLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

function parseRangeSince(range) {
  const now = Date.now();
  if (range === '7d') return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (range === '90d') return new Date(now - 90 * 24 * 60 * 60 * 1000);
  if (range === 'all') return new Date(0);
  return new Date(now - 30 * 24 * 60 * 60 * 1000);
}

function normalizeUrlOrEmpty(val) {
  const str = String(val || '').trim();
  if (!str) return '';
  if (str.startsWith('/')) return str.slice(0, 240);
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 240);
    }
  } catch {
    return '';
  }
  return '';
}

function maskReporter(reporter, canRevealIdentity) {
  if (!reporter) return { label: 'Registered Student' };
  if (canRevealIdentity) {
    return {
      _id: reporter._id,
      label: reporter.full_name || reporter.username || 'Student',
      username: reporter.username || '',
      department: reporter.department || '',
    };
  }
  const tag = String(reporter._id || '').slice(-4).toUpperCase() || 'ANON';
  return { label: `Verified Reporter #${tag}` };
}

// ---------------------------------------------------------------------------
// 1. STUDENT REPORT SUBMISSION (ANY AUTHENTICATED, NON-BANNED USER)
// ---------------------------------------------------------------------------

router.post('/reports', authMiddleware, isNotBanned, reportSubmitLimiter, async (req, res) => {
  try {
    const {
      category = 'policy_violation',
      targetType,
      targetId,
      targetUserId = null,
      targetTitle = '',
      targetExcerpt = '',
      reason,
      details = '',
      priority = 'medium',
    } = req.body || {};

    if (!targetType || !targetId || !reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'targetType, targetId, and reason are required.' });
    }

    const existing = await GovernanceReport.findOne({
      reporterId: req.user.id,
      targetType,
      targetId: String(targetId).trim(),
      status: { $in: ['submitted', 'under_review', 'assigned', 'action_required'] },
    }).lean();

    if (existing) {
      return res.status(429).json({
        message: 'You already have an open report for this item. Our moderation team is reviewing it.',
      });
    }

    const safeTargetUser =
      targetUserId && mongoose.Types.ObjectId.isValid(targetUserId) ? targetUserId : null;

    if (safeTargetUser && String(safeTargetUser) === String(req.user.id)) {
      return res.status(400).json({ message: 'You cannot report your own account.' });
    }

    const report = await GovernanceReport.create({
      category,
      targetType,
      targetId: String(targetId).trim().slice(0, 120),
      targetUserId: safeTargetUser,
      targetTitle: String(targetTitle || '').trim().slice(0, 180),
      targetExcerpt: String(targetExcerpt || '').trim().slice(0, 500),
      reporterId: req.user.id,
      reason: String(reason).trim().slice(0, 400),
      details: String(details || '').trim().slice(0, 2000),
      priority: ['low', 'medium', 'high', 'critical'].includes(priority) ? priority : 'medium',
      status: 'submitted',
    });

    return res.status(201).json({
      _id: report._id,
      status: report.status,
      category: report.category,
      createdAt: report.createdAt,
      message: 'Report submitted safely. Reporter identity is protected.',
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(429).json({ message: 'Duplicate open report detected for this target.' });
    }
    return res.status(400).json({ message: err.message || 'Could not submit report.' });
  }
});

// All endpoints below require authenticated administrative governance access
router.use(authMiddleware, requireGovernanceAccess());

// ---------------------------------------------------------------------------
// 2. GOVERNANCE IDENTITY & OVERVIEW DASHBOARD
// ---------------------------------------------------------------------------

router.get('/me', async (req, res) => {
  const gov = await loadGovernanceIdentity(req);
  if (!gov) return res.status(403).json({ message: 'Administrative access required' });
  return res.json({
    userId: gov.userId,
    governanceRole: gov.role,
    governanceLabel: gov.label,
    rank: gov.rank,
    permissions: gov.permissions,
    dotPermissions: gov.dotPermissions,
    department: gov.user.department || '',
  });
});

router.get('/overview', async (req, res) => {
  try {
    const range = ['7d', '30d', '90d', 'all'].includes(req.query.range) ? req.query.range : '30d';
    const since = parseRangeSince(range);
    const activeCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const perms = new Set(req.governance.permissions);
    const isSuper = req.governance.role === 'super_admin';
    const allow = (p) => isSuper || perms.has(p);

    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      verifiedUsers,
      newRegistrations,
      pendingHostVerifs,
      pendingGovReports,
      pendingLegacyReports,
      pendingJobReports,
      pendingQuizReports,
      pendingNewsReports,
      pendingNotes,
      pendingResources,
      pendingEvents,
      pendingJobs,
      pendingExperiences,
      publishedOpportunities,
      upcomingEvents,
      totalCommunities,
      recentPostsCount,
      recentNotificationsCount,
      failedEmailsCount,
      announcementsCount,
      recentActivity,
    ] = await Promise.all([
      User.countDocuments({ deletedAt: null }),
      User.countDocuments({ deletedAt: null, banned: false, lastActiveAt: { $gte: activeCutoff } }),
      User.countDocuments({ deletedAt: null, banned: true }),
      User.countDocuments({ deletedAt: null, $or: [{ isEmailVerified: true }, { institutionVerified: true }] }),
      User.countDocuments({ deletedAt: null, created_at: { $gte: since } }),
      User.countDocuments({ deletedAt: null, host_verification_status: 'pending' }),
      GovernanceReport.countDocuments({ status: { $in: ['submitted', 'under_review', 'assigned', 'action_required'] } }),
      Report.countDocuments({ status: 'pending' }),
      JobReport.countDocuments({ status: 'pending' }),
      QuizReport.countDocuments({ status: 'pending' }),
      NewsReport.countDocuments({ status: 'pending' }),
      Note.countDocuments({ moderationStatus: { $in: ['pending', 'flagged'] } }),
      LearningResource.countDocuments({ status: 'PENDING' }),
      Event.countDocuments({ status: 'pending_approval' }),
      Job.countDocuments({ status: 'under_review' }),
      InterviewExperience.countDocuments({ status: 'pending' }),
      Job.countDocuments({ status: 'published' }),
      Event.countDocuments({ status: 'approved', startDate: { $gte: new Date() } }),
      Community.countDocuments({}),
      CommunityPost.countDocuments({ createdAt: { $gte: since }, status: 'active' }),
      Notification.countDocuments({ createdAt: { $gte: since } }),
      Notification.countDocuments({
        createdAt: { $gte: since },
        emailSent: false,
        emailFailureReason: { $exists: true, $ne: null },
      }),
      PlatformAnnouncement.countDocuments({ status: 'sent' }),
      allow('view_audit_logs')
        ? GovernanceAuditLog.find().sort({ createdAt: -1 }).limit(12).select('-ipAddress -userAgent').lean()
        : GovernanceAuditLog.find({ actorId: req.governance.userId })
            .sort({ createdAt: -1 })
            .limit(8)
            .select('-ipAddress -userAgent')
            .lean(),
    ]);

    const inactiveUsers = Math.max(0, totalUsers - activeUsers - suspendedUsers);

    res.json({
      range,
      generatedAt: new Date().toISOString(),
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: inactiveUsers,
        suspended: suspendedUsers,
        verified: verifiedUsers,
        newRegistrations,
        pendingHostVerifications: pendingHostVerifs,
      },
      moderation: {
        pendingGovernanceReports: pendingGovReports,
        pendingModuleReports: pendingLegacyReports + pendingJobReports + pendingQuizReports + pendingNewsReports,
        totalPendingReports:
          pendingGovReports + pendingLegacyReports + pendingJobReports + pendingQuizReports + pendingNewsReports,
      },
      contentApprovals: {
        notes: pendingNotes,
        resources: pendingResources,
        events: pendingEvents,
        opportunities: pendingJobs,
        interviewExperiences: pendingExperiences,
        totalPending: pendingNotes + pendingResources + pendingEvents + pendingJobs + pendingExperiences,
      },
      platformActivity: {
        publishedOpportunities,
        upcomingEvents,
        communitiesCount: totalCommunities,
        recentCommunityPosts: recentPostsCount,
        notificationsSent: recentNotificationsCount,
        notificationEmailFailures: failedEmailsCount,
        announcementsPublished: announcementsCount,
      },
      recentActivity,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load governance overview', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 3. OPERATIONAL HEALTH & MONITORING (TRUTHFUL STATUS DISTINCTION)
// ---------------------------------------------------------------------------

router.get('/health', requireAnyPermission('view_platform_health', 'view_admin_dashboard'), async (req, res) => {
  try {
    const startMs = Date.now();
    let dbStatus = 'disconnected';
    let dbLatencyMs = null;

    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      try {
        await mongoose.connection.db.admin().ping();
        dbStatus = 'healthy';
        dbLatencyMs = Date.now() - startMs;
      } catch {
        dbStatus = 'degraded';
      }
    }

    const uploadsDir = path.join(__dirname, '../uploads');
    let storageStatus = 'unavailable';
    try {
      fs.accessSync(uploadsDir, fs.constants.R_OK | fs.constants.W_OK);
      storageStatus = 'healthy';
    } catch {
      storageStatus = 'degraded';
    }

    const ioInstance = req.app.get('io');
    const socketClients =
      ioInstance && ioInstance.engine && typeof ioInstance.engine.clientsCount === 'number'
        ? ioInstance.engine.clientsCount
        : null;

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    const platformAiCfg = await AIProviderConfig.findOne({ scope: 'platform', userId: null })
      .select('provider model isEnabled validationStatus lastValidatedAt encryptedApiKey')
      .lean();
    const envAiConfigured = Boolean(process.env.GEMINI_API_KEY);
    const aiConfigured = Boolean((platformAiCfg && platformAiCfg.encryptedApiKey) || envAiConfigured);

    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [notifs24h, notifFailures24h, aiFailures24h] = await Promise.all([
      Notification.countDocuments({ createdAt: { $gte: last24h } }),
      Notification.countDocuments({ createdAt: { $gte: last24h }, emailFailureReason: { $exists: true, $ne: null } }),
      AIUsageRecord.countDocuments({ createdAt: { $gte: last24h }, status: { $ne: 'success' } }),
    ]);

    const checks = [
      {
        id: 'api',
        name: 'Express API Server',
        status: 'healthy',
        mode: 'verified_live',
        detail: `Uptime ${Math.floor(process.uptime())}s (${process.env.NODE_ENV || 'development'})`,
      },
      {
        id: 'database',
        name: 'MongoDB Primary Store',
        status: dbStatus,
        mode: 'verified_live',
        detail: dbLatencyMs !== null ? `Connected (ping ${dbLatencyMs}ms)` : `ReadyState=${mongoose.connection.readyState}`,
      },
      {
        id: 'realtime',
        name: 'Socket.IO Real-Time Bus',
        status: socketClients !== null ? 'healthy' : 'unavailable',
        mode: socketClients !== null ? 'verified_live' : 'unavailable',
        detail: socketClients !== null ? `${socketClients} active socket connections` : 'Socket runtime telemetry unavailable',
      },
      {
        id: 'notifications',
        name: 'Notification Delivery Pipeline',
        status: notifFailures24h > 25 ? 'degraded' : 'healthy',
        mode: 'verified_live',
        detail: `${notifs24h} dispatched (24h), ${notifFailures24h} email errors`,
      },
      {
        id: 'email_smtp',
        name: 'SMTP Outbound Email',
        status: smtpConfigured ? 'healthy' : 'not_configured',
        mode: smtpConfigured ? 'last_known' : 'not_configured',
        detail: smtpConfigured ? `Configured (${process.env.SMTP_HOST})` : 'SMTP credentials not configured (mock/log mode)',
      },
      {
        id: 'ai_provider',
        name: 'AI Assistant Provider',
        status: !aiConfigured
          ? 'not_configured'
          : platformAiCfg?.validationStatus === 'invalid'
          ? 'degraded'
          : 'healthy',
        mode: aiConfigured ? (platformAiCfg?.validationStatus === 'valid' ? 'verified_live' : 'last_known') : 'not_configured',
        detail: aiConfigured
          ? `${platformAiCfg?.provider || 'gemini'} (${platformAiCfg?.model || 'gemini-2.5-flash'}), ${aiFailures24h} errors (24h)`
          : 'No platform or environment AI key configured',
      },
      {
        id: 'storage',
        name: 'Document & Media Storage',
        status: storageStatus,
        mode: 'verified_live',
        detail: storageStatus === 'healthy' ? 'Upload directory writable' : 'Upload directory not writable',
      },
      {
        id: 'workers',
        name: 'Scheduled Background Workers',
        status: process.env.DISABLE_CRONS === 'true' ? 'not_configured' : 'healthy',
        mode: 'last_known',
        detail: process.env.DISABLE_CRONS === 'true' ? 'Disabled by DISABLE_CRONS=true' : 'Classroom, email retry & review fraud cron jobs registered',
      },
    ];

    res.json({
      checkedAt: new Date().toISOString(),
      overallStatus: checks.some((c) => c.status === 'degraded' || c.status === 'disconnected')
        ? 'degraded'
        : 'healthy',
      checks,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to inspect platform health', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 4. GLOBAL PERMISSION-AWARE ADMIN SEARCH
// ---------------------------------------------------------------------------

router.get('/search', requirePermission('global_admin_search'), async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) {
      return res.json({ query: q, results: {} });
    }
    const rx = buildSafeRegex(q, 'i');
    const isSuper = req.governance.role === 'super_admin';
    const perms = new Set(req.governance.permissions);
    const allow = (p) => isSuper || perms.has(p);

    const tasks = {};
    if (allow('view_users')) {
      tasks.users = User.find({
        deletedAt: null,
        $or: [{ full_name: rx }, { username: rx }, { email: rx }, { registrationNumber: rx }, { department: rx }],
      })
        .limit(6)
        .select('full_name username email department governanceRole role banned institutionVerified')
        .lean();
    }
    if (allow('manage_communities')) {
      tasks.communities = Community.find({ $or: [{ name: rx }, { category: rx }, { department: rx }] })
        .limit(6)
        .select('name slug category visibility isVerified memberCount')
        .lean();
    }
    if (allow('manage_events')) {
      tasks.events = Event.find({ $or: [{ title: rx }, { eventType: rx }, { venue: rx }] })
        .limit(6)
        .select('title eventType status startDate venue')
        .lean();
    }
    if (allow('publish_opportunities') || allow('manage_placement_drives')) {
      tasks.opportunities = Job.find({ $or: [{ title: rx }, { 'company.name': rx }, { location: rx }] })
        .limit(6)
        .select('title company.name jobType status location')
        .lean();
    }
    if (allow('approve_resources') || allow('moderate_content')) {
      tasks.notes = Note.find({ $or: [{ title: rx }, { subject: rx }, { branch: rx }] })
        .limit(6)
        .select('title subject moderationStatus created_at')
        .lean();
    }
    if (allow('moderate_reports')) {
      tasks.reports = GovernanceReport.find({ $or: [{ reason: rx }, { targetTitle: rx }, { category: rx }] })
        .limit(6)
        .select('category targetType targetTitle status priority createdAt')
        .lean();
    }
    if (allow('send_announcements')) {
      tasks.announcements = PlatformAnnouncement.find({ $or: [{ title: rx }, { message: rx }] })
        .limit(6)
        .select('title priority status sentAt createdAt')
        .lean();
    }

    const keys = Object.keys(tasks);
    const resolved = await Promise.all(keys.map((k) => tasks[k]));
    const results = {};
    keys.forEach((k, idx) => {
      results[k] = resolved[idx];
    });

    res.json({ query: q, results });
  } catch (err) {
    res.status(500).json({ message: 'Admin search failed', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 5. USER MANAGEMENT & CAPABILITY GOVERNANCE
// ---------------------------------------------------------------------------

router.get('/users', requirePermission('view_users'), async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    const department = String(req.query.department || '').trim();
    const academicYear = String(req.query.academicYear || '').trim();
    const status = String(req.query.status || 'all').trim();
    const verification = String(req.query.verification || 'all').trim();
    const governanceRoleFilter = String(req.query.governanceRole || 'all').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(5, parseInt(req.query.limit, 10) || 20));

    const filter = { deletedAt: null };
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [
        { full_name: rx },
        { username: rx },
        { email: rx },
        { registrationNumber: rx },
        { governanceRole: rx },
      ];
    }
    if (req.governance.role === 'department_admin') {
      filter.department = req.governance.user.department || '__UNASSIGNED_DEPT__';
    } else if (department && department !== 'all') {
      filter.department = department;
    }
    if (academicYear && academicYear !== 'all') filter.academicYear = academicYear;
    if (status === 'suspended') filter.banned = true;
    else if (status === 'active') filter.banned = false;

    if (verification === 'verified') {
      filter.$or = filter.$or
        ? filter.$or
        : [{ institutionVerified: true }, { isEmailVerified: true }, { is_verified_host: true }];
      if (filter.$or && q) {
        filter.$and = [
          { $or: filter.$or },
          { $or: [{ institutionVerified: true }, { isEmailVerified: true }, { is_verified_host: true }] },
        ];
        delete filter.$or;
      }
    } else if (verification === 'pending') {
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { host_verification_status: 'pending' },
            { 'recruiterProfile.verificationStatus': 'pending' },
            { institutionVerified: false, isEmailVerified: false },
          ],
        },
      ];
    }

    if (governanceRoleFilter && governanceRoleFilter !== 'all') {
      filter.governanceRole = governanceRoleFilter;
    }

    const [rawUsers, total] = await Promise.all([
      User.find(filter)
        .sort({ created_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select(
          'full_name username email role adminRole governanceRole customPermissions department academicYear batch section registrationNumber isEmailVerified institutionVerified is_verified_host host_verification_status can_host_classrooms banned suspendedAt suspensionReason quizBanned teamHuntBanned community_muted community_suspended lastActiveAt created_at'
        )
        .lean(),
      User.countDocuments(filter),
    ]);

    const users = rawUsers.map((u) => ({
      ...u,
      resolvedGovernanceRole: resolveGovernanceRole(u),
    }));

    res.json({ users, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load user directory', error: err.message });
  }
});

router.get('/users/:id', requirePermission('view_users'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id)
      .select(
        'full_name username email role adminRole governanceRole customPermissions department degree graduation_year academicYear batch section registrationNumber university location isEmailVerified institutionVerified accountVerifiedAt is_verified_host host_verification_status can_host_classrooms banned suspendedAt suspensionReason quizBanned teamHuntBanned community_muted community_suspended lastActiveAt created_at updatedAt'
      )
      .lean();
    if (!target) return res.status(404).json({ message: 'User not found' });
    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Access restricted to your assigned department.' });
    }

    const [auditHistory, recentNotesCount, recentPostsCount] = await Promise.all([
      GovernanceAuditLog.find({ targetType: 'user', targetId: String(target._id) })
        .sort({ createdAt: -1 })
        .limit(15)
        .select('-ipAddress -userAgent')
        .lean(),
      Note.countDocuments({ user_id: target._id }),
      CommunityPost.countDocuments({ user_id: target._id }),
    ]);

    res.json({
      user: {
        ...target,
        resolvedGovernanceRole: resolveGovernanceRole(target),
      },
      activitySummary: {
        sharedNotesCount: recentNotesCount,
        communityPostsCount: recentPostsCount,
        lastActiveAt: target.lastActiveAt || null,
      },
      auditHistory,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to inspect user account', error: err.message });
  }
});

router.post('/users/:id/verify', requirePermission('verify_profiles'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });
    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Department admins can only verify students in their own department.' });
    }

    target.institutionVerified = true;
    target.institutionVerifiedAt = new Date();
    target.accountVerifiedAt = new Date();
    target.accountVerifiedBy = req.governance.userId;
    if (req.body?.verifyHost) {
      target.is_verified_host = true;
      target.host_verification_status = 'verified';
    }
    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'user_verified',
      category: 'user',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: { verifyHost: Boolean(req.body?.verifyHost), note: req.body?.note || '' },
      req,
    });

    await notificationService.createNotification({
      userId: target._id,
      type: 'account_verified',
      message: 'Your StudentHub academic account has been verified by an administrator.',
      actionUrl: '/profile',
    });

    res.json({ verified: true, userId: target._id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to verify user', error: err.message });
  }
});

router.post('/users/:id/suspend', requirePermission('manage_users'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ message: 'A clear suspension reason is required.' });
    }
    if (String(req.params.id) === req.governance.userId) {
      return res.status(400).json({ message: 'You cannot suspend your own account.' });
    }

    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });
    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Department admins can only manage users in their own department.' });
    }

    const targetRole = resolveGovernanceRole(target);
    if (targetRole === 'super_admin' && req.governance.role !== 'super_admin') {
      return res.status(403).json({ message: 'Cannot suspend a Super Admin account.' });
    }

    target.banned = true;
    target.bannedAt = new Date();
    target.banReason = reason;
    target.suspendedAt = new Date();
    target.suspendedBy = req.governance.userId;
    target.suspensionReason = reason;
    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'user_suspended',
      category: 'user',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: { reason, targetRole },
      req,
    });

    await notificationService.createNotification({
      userId: target._id,
      type: 'account_suspended',
      message: `Your account has been suspended by governance: ${reason}`,
      actionUrl: '/settings/account',
    });

    res.json({ suspended: true, userId: target._id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to suspend account', error: err.message });
  }
});

router.post('/users/:id/reactivate', requirePermission('manage_users'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });
    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Department admins can only reactivate users in their own department.' });
    }

    target.banned = false;
    target.banReason = undefined;
    target.suspendedAt = null;
    target.suspensionReason = '';
    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'user_reactivated',
      category: 'user',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: { note: String(req.body?.note || '').slice(0, 300) },
      req,
    });

    await notificationService.createNotification({
      userId: target._id,
      type: 'account_reactivated',
      message: 'Your StudentHub account access has been restored.',
      actionUrl: '/dashboard',
    });

    res.json({ reactivated: true, userId: target._id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to reactivate account', error: err.message });
  }
});

router.patch('/users/:id/capabilities', requirePermission('manage_users'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });
    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Department admins can only modify capabilities in their own department.' });
    }

    const allowedFlags = ['can_host_classrooms', 'quizBanned', 'teamHuntBanned', 'community_muted', 'community_suspended'];
    const before = {};
    const after = {};
    for (const key of allowedFlags) {
      if (typeof req.body?.[key] === 'boolean') {
        before[key] = Boolean(target[key]);
        target[key] = req.body[key];
        after[key] = Boolean(target[key]);
      }
    }
    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'user_capabilities_updated',
      category: 'user',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: { before, after },
      req,
    });

    res.json({ updated: true, capabilities: after });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update capabilities', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 6. ROLES & PERMISSION MATRIX (ANTI-ESCALATION ENFORCED)
// ---------------------------------------------------------------------------

router.get('/rbac/matrix', async (req, res) => {
  res.json({
    permissions: PERMISSION_CATALOG,
    roles: GOVERNANCE_ROLES,
    actorRole: req.governance.role,
    actorRank: req.governance.rank,
  });
});

router.patch('/users/:id/role', requirePermission('assign_roles'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const { governanceRole, customPermissions = [], department } = req.body || {};

    const check = canAssignRoleAndPermissions(req.governance.user, governanceRole, customPermissions, req.params.id);
    if (!check.allowed) {
      await recordAuditLog({
        actorId: req.governance.userId,
        actorEmail: req.governance.user.email,
        actorRole: req.governance.role,
        action: 'role_assignment_blocked',
        category: 'rbac',
        targetType: 'user',
        targetId: String(req.params.id),
        metadata: { attemptedRole: governanceRole, reason: check.reason },
        outcome: 'denied',
        req,
      });
      return res.status(403).json({ message: check.reason });
    }

    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });

    const currentRole = resolveGovernanceRole(target);
    if (currentRole === 'super_admin' && governanceRole !== 'super_admin') {
      const superAdminsCount = await User.countDocuments({
        deletedAt: null,
        banned: false,
        $or: [{ governanceRole: 'super_admin' }, { role: 'admin', adminRole: 'super' }],
      });
      if (superAdminsCount <= 1) {
        return res.status(400).json({ message: 'Cannot downgrade the last remaining Super Admin.' });
      }
    }

    const before = {
      governanceRole: currentRole,
      role: target.role,
      adminRole: target.adminRole,
      customPermissions: target.customPermissions || [],
    };

    target.governanceRole = governanceRole;
    target.customPermissions = Array.isArray(customPermissions)
      ? [...new Set(customPermissions.map(normalizePermissionKey).filter(Boolean))]
      : [];
    if (typeof department === 'string') {
      target.department = department.trim();
    }

    if (governanceRole === 'student') {
      if (target.role === 'admin') target.role = 'student';
      target.adminRole = null;
      target.refreshToken = null;
    } else {
      target.role = 'admin';
      if (governanceRole === 'super_admin') target.adminRole = 'super';
      else if (governanceRole === 'content_moderator' || governanceRole === 'community_moderator') {
        target.adminRole = 'moderator';
      } else {
        target.adminRole = null;
      }
    }

    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'role_assigned',
      category: 'rbac',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: {
        before,
        after: {
          governanceRole: target.governanceRole,
          role: target.role,
          adminRole: target.adminRole,
          customPermissions: target.customPermissions,
        },
      },
      req,
    });

    res.json({
      userId: target._id,
      governanceRole: target.governanceRole,
      customPermissions: target.customPermissions,
      dotPermissions: getDotPermissions(target),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to assign governance role', error: err.message });
  }
});

// Explicit Admin Access Revocation (immediately invalidates admin access & refresh tokens)
router.post('/users/:id/revoke-access', requirePermission('roles.manage'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });

    const currentRole = resolveGovernanceRole(target);
    if (currentRole === 'super_admin') {
      const superAdminsCount = await User.countDocuments({
        deletedAt: null,
        banned: false,
        $or: [{ governanceRole: 'super_admin' }, { role: 'admin', adminRole: 'super' }],
      });
      if (superAdminsCount <= 1) {
        return res.status(400).json({ message: 'Cannot revoke the last remaining Super Admin.' });
      }
    }

    target.governanceRole = 'student';
    if (target.role === 'admin') target.role = 'student';
    target.adminRole = null;
    target.customPermissions = [];
    target.refreshToken = null;
    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'admin_access_revoked',
      category: 'rbac',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: { revokedRole: currentRole, reason: String(req.body?.reason || '').slice(0, 300) },
      req,
    });

    res.json({ revoked: true, userId: target._id, governanceRole: 'student' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to revoke admin access', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 7. CONTENT MANAGEMENT & APPROVAL WORKFLOWS
// ---------------------------------------------------------------------------

router.get('/content', requireAnyPermission('approve_resources', 'moderate_content', 'manage_events', 'publish_opportunities'), async (req, res) => {
  try {
    const type = String(req.query.type || 'all');
    const status = String(req.query.status || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const rx = q ? buildSafeRegex(q, 'i') : null;

    const items = [];

    if (type === 'all' || type === 'note') {
      const f = {};
      if (status !== 'all') f.moderationStatus = status;
      if (rx) f.$or = [{ title: rx }, { subject: rx }];
      const docs = await Note.find(f).sort({ created_at: -1 }).limit(25).populate('user_id', 'full_name email').lean();
      docs.forEach((d) =>
        items.push({
          _id: d._id,
          contentType: 'note',
          title: d.title,
          subtitle: d.subject || d.branch || 'Shared Note',
          status: d.moderationStatus || 'approved',
          author: d.user_id?.full_name || d.user_id?.email || 'Student',
          createdAt: d.created_at,
          moderationNote: d.moderationNote || '',
        })
      );
    }

    if (type === 'all' || type === 'learning_resource') {
      const statusMap = {
        pending: 'PENDING',
        approved: 'ACTIVE',
        removed: 'REMOVED',
        archived: 'ARCHIVED',
        flagged: 'UNAVAILABLE',
      };
      const f = {};
      if (status !== 'all' && statusMap[status]) f.status = statusMap[status];
      if (rx) f.$or = [{ title: rx }, { technology: rx }, { topic: rx }];
      const docs = await LearningResource.find(f).sort({ createdAt: -1 }).limit(25).populate('submitter', 'full_name email').lean();
      docs.forEach((d) =>
        items.push({
          _id: d._id,
          contentType: 'learning_resource',
          title: d.title,
          subtitle: `${d.technology || ''} • ${d.topic || ''}`.trim(),
          status: d.status === 'ACTIVE' ? 'approved' : String(d.status || 'PENDING').toLowerCase(),
          author: d.submitter?.full_name || d.submitter?.email || 'Contributor',
          createdAt: d.createdAt,
        })
      );
    }

    if (type === 'all' || type === 'community_post') {
      const statusMap = {
        pending: 'pending_review',
        approved: 'active',
        removed: 'deleted',
        flagged: 'hidden',
      };
      const f = {};
      if (status !== 'all' && statusMap[status]) f.status = statusMap[status];
      if (rx) f.$or = [{ title: rx }, { content: rx }];
      const docs = await CommunityPost.find(f).sort({ createdAt: -1 }).limit(25).populate('user_id', 'full_name email').lean();
      docs.forEach((d) =>
        items.push({
          _id: d._id,
          contentType: 'community_post',
          title: d.title || d.content?.slice(0, 80) || 'Community Post',
          subtitle: d.postType || 'discussion',
          status:
            d.status === 'active'
              ? 'approved'
              : d.status === 'pending_review'
              ? 'pending'
              : d.status === 'hidden'
              ? 'flagged'
              : d.status === 'deleted'
              ? 'removed'
              : d.status,
          author: d.user_id?.full_name || 'Student',
          createdAt: d.createdAt,
        })
      );
    }

    if (type === 'all' || type === 'event') {
      const statusMap = { pending: 'pending_approval', approved: 'approved', rejected: 'rejected', removed: 'cancelled' };
      const f = {};
      if (status !== 'all' && statusMap[status]) f.status = statusMap[status];
      if (rx) f.$or = [{ title: rx }, { eventType: rx }];
      const docs = await Event.find(f).sort({ createdAt: -1 }).limit(25).lean();
      docs.forEach((d) =>
        items.push({
          _id: d._id,
          contentType: 'event',
          title: d.title,
          subtitle: d.eventType,
          status: d.status === 'pending_approval' ? 'pending' : d.status === 'cancelled' ? 'removed' : d.status,
          author: d.hostName || 'Organizer',
          createdAt: d.createdAt,
        })
      );
    }

    if (type === 'all' || type === 'opportunity') {
      const statusMap = { pending: 'under_review', approved: 'published', removed: 'closed', archived: 'paused' };
      const f = {};
      if (status !== 'all' && statusMap[status]) f.status = statusMap[status];
      if (rx) f.$or = [{ title: rx }, { 'company.name': rx }];
      const docs = await Job.find(f).sort({ createdAt: -1 }).limit(25).lean();
      docs.forEach((d) =>
        items.push({
          _id: d._id,
          contentType: 'opportunity',
          title: d.title,
          subtitle: d.company?.name || d.jobType,
          status: d.status === 'published' ? 'approved' : d.status === 'under_review' ? 'pending' : d.status,
          author: d.company?.name || 'Employer',
          createdAt: d.createdAt,
        })
      );
    }

    if (type === 'all' || type === 'interview_experience') {
      const f = {};
      if (status !== 'all' && ['pending', 'approved', 'rejected', 'removed'].includes(status)) f.status = status;
      if (rx) f.$or = [{ title: rx }, { companyName: rx }];
      const docs = await InterviewExperience.find(f).sort({ createdAt: -1 }).limit(25).populate('author', 'full_name').lean();
      docs.forEach((d) =>
        items.push({
          _id: d._id,
          contentType: 'interview_experience',
          title: d.title,
          subtitle: `${d.companyName || ''} • ${d.role || ''}`.trim(),
          status: d.status,
          author: d.isAnonymous ? 'Anonymous' : d.author?.full_name || 'Student',
          createdAt: d.createdAt,
          moderationNote: d.moderationNotes || '',
        })
      );
    }

    items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ items: items.slice(0, 60) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load content queue', error: err.message });
  }
});

router.post(
  '/content/:type/:id/moderate',
  requireAnyPermission('approve_resources', 'moderate_content', 'manage_events', 'publish_opportunities'),
  async (req, res) => {
    try {
      const { type, id } = req.params;
      const { action, reason = '', internalNote = '' } = req.body || {};
      if (!['approve', 'reject', 'flag', 'remove', 'archive', 'restore'].includes(action)) {
        return res.status(400).json({ message: 'Invalid moderation action.' });
      }
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid content ID.' });
      }

      // Check domain permission
      if (type === 'event' && !hasPermission(req.governance.user, 'manage_events') && !hasPermission(req.governance.user, 'moderate_content')) {
        return res.status(403).json({ message: 'Permission manage_events or moderate_content required.' });
      }
      if (type === 'opportunity' && !hasPermission(req.governance.user, 'publish_opportunities') && !hasPermission(req.governance.user, 'moderate_content')) {
        return res.status(403).json({ message: 'Permission publish_opportunities or moderate_content required.' });
      }

      let updatedTitle = '';
      let targetAuthorId = null;
      let nextStatus = '';

      if (type === 'note') {
        const statusMap = {
          approve: 'approved',
          restore: 'approved',
          reject: 'rejected',
          flag: 'flagged',
          remove: 'removed',
          archive: 'archived',
        };
        nextStatus = statusMap[action];
        const note = await Note.findByIdAndUpdate(
          id,
          {
            moderationStatus: nextStatus,
            moderationNote: String(internalNote || reason).trim(),
            moderatedBy: req.governance.userId,
            moderatedAt: new Date(),
            ...(action === 'archive' ? { archivedAt: new Date() } : {}),
          },
          { returnDocument: 'after' }
        );
        if (!note) return res.status(404).json({ message: 'Note not found' });
        updatedTitle = note.title;
        targetAuthorId = note.user_id;
      } else if (type === 'learning_resource') {
        const statusMap = { approve: 'ACTIVE', restore: 'ACTIVE', reject: 'REMOVED', flag: 'UNAVAILABLE', remove: 'REMOVED', archive: 'ARCHIVED' };
        nextStatus = statusMap[action];
        const resource = await LearningResource.findByIdAndUpdate(id, { status: nextStatus }, { returnDocument: 'after' });
        if (!resource) return res.status(404).json({ message: 'Learning resource not found' });
        updatedTitle = resource.title;
        targetAuthorId = resource.submitter;
      } else if (type === 'community_post') {
        const statusMap = { approve: 'active', restore: 'active', reject: 'hidden', flag: 'hidden', remove: 'deleted', archive: 'hidden' };
        nextStatus = statusMap[action];
        const post = await CommunityPost.findByIdAndUpdate(
          id,
          { status: nextStatus, auto_flag_reason: reason ? String(reason).slice(0, 200) : null },
          { returnDocument: 'after' }
        );
        if (!post) return res.status(404).json({ message: 'Community post not found' });
        updatedTitle = post.title || 'Community post';
        targetAuthorId = post.user_id;
      } else if (type === 'event') {
        const statusMap = { approve: 'approved', restore: 'approved', reject: 'rejected', flag: 'pending_approval', remove: 'cancelled', archive: 'cancelled' };
        nextStatus = statusMap[action];
        const ev = await Event.findByIdAndUpdate(id, { status: nextStatus }, { returnDocument: 'after' });
        if (!ev) return res.status(404).json({ message: 'Event not found' });
        updatedTitle = ev.title;
        targetAuthorId = ev.hostedBy;
      } else if (type === 'opportunity') {
        const statusMap = { approve: 'published', restore: 'published', reject: 'closed', flag: 'under_review', remove: 'closed', archive: 'paused' };
        nextStatus = statusMap[action];
        const job = await Job.findByIdAndUpdate(id, { status: nextStatus }, { returnDocument: 'after' });
        if (!job) return res.status(404).json({ message: 'Opportunity not found' });
        updatedTitle = job.title;
        targetAuthorId = job.postedBy;
      } else if (type === 'interview_experience') {
        const statusMap = { approve: 'approved', restore: 'approved', reject: 'rejected', flag: 'pending', remove: 'removed', archive: 'removed' };
        nextStatus = statusMap[action];
        const exp = await InterviewExperience.findByIdAndUpdate(
          id,
          { status: nextStatus, moderationNotes: String(internalNote || reason).trim() },
          { returnDocument: 'after' }
        );
        if (!exp) return res.status(404).json({ message: 'Interview experience not found' });
        updatedTitle = exp.title;
        targetAuthorId = exp.author;
      } else {
        return res.status(400).json({ message: `Unsupported content type: ${type}` });
      }

      await recordAuditLog({
        actorId: req.governance.userId,
        actorEmail: req.governance.user.email,
        actorRole: req.governance.role,
        action: `content_${action}`,
        category: 'content',
        targetType: type,
        targetId: String(id),
        targetLabel: updatedTitle,
        metadata: { nextStatus, reason, internalNote },
        req,
      });

      if (targetAuthorId && String(targetAuthorId) !== req.governance.userId) {
        await notificationService.createNotification({
          userId: targetAuthorId,
          type: 'content_moderated',
          relatedContentId: id,
          message: `Your ${type.replace('_', ' ')} "${updatedTitle}" status was updated to ${nextStatus}.${reason ? ` Reason: ${reason}` : ''}`,
        });
      }

      res.json({ moderated: true, contentType: type, id, action, status: nextStatus });
    } catch (err) {
      res.status(500).json({ message: 'Content moderation failed', error: err.message });
    }
  }
);

// ---------------------------------------------------------------------------
// 8. REPORTS & MODERATION LIFECYCLE CENTER
// ---------------------------------------------------------------------------

router.get('/reports/moderators', requirePermission('moderate_reports'), async (_req, res) => {
  try {
    const mods = await User.find({
      deletedAt: null,
      banned: false,
      $or: [
        { governanceRole: { $in: ['super_admin', 'platform_admin', 'content_moderator', 'community_moderator', 'support_staff'] } },
        { role: 'admin' },
      ],
    })
      .select('full_name username email governanceRole role')
      .limit(50)
      .lean();
    res.json({
      moderators: mods.map((m) => ({
        _id: m._id,
        name: m.full_name || m.username || m.email,
        governanceRole: resolveGovernanceRole(m),
      })),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load moderators', error: err.message });
  }
});

router.get('/reports', requirePermission('moderate_reports'), async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const category = String(req.query.category || 'all');
    const priority = String(req.query.priority || 'all');

    const filter = {};
    if (status !== 'all') filter.status = status;
    if (category !== 'all') filter.category = category;
    if (priority !== 'all') filter.priority = priority;

    const govReports = await GovernanceReport.find(filter)
      .sort({ createdAt: -1 })
      .limit(80)
      .populate('reporterId', 'full_name username department')
      .populate('assignedModeratorId', 'full_name username governanceRole')
      .lean();

    const canSeeReporter = ['super_admin', 'platform_admin'].includes(req.governance.role);

    const formatted = govReports.map((r) => ({
      ...r,
      source: 'governance',
      reporter: maskReporter(r.reporterId, canSeeReporter),
      reporterId: undefined, // Never leak raw reporter ID object in default list response
    }));

    // Include open legacy reports when viewing open/all so nothing is orphaned
    if (status === 'all' || status === 'submitted') {
      const legacy = await Report.find({ status: 'pending' })
        .sort({ created_at: -1 })
        .limit(20)
        .populate('reported_by', 'full_name username department')
        .lean();
      legacy.forEach((lr) => {
        formatted.push({
          _id: lr._id,
          source: 'legacy',
          category: 'policy_violation',
          targetType: lr.content_type,
          targetId: String(lr.content_id),
          targetTitle: lr.content_type,
          reason: lr.reason,
          details: lr.notes || '',
          priority: 'medium',
          status: 'submitted',
          reporter: maskReporter(lr.reported_by, canSeeReporter),
          createdAt: lr.created_at,
        });
      });
    }

    res.json({ reports: formatted });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load moderation queue', error: err.message });
  }
});

router.patch('/reports/:id/lifecycle', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid report ID' });
    }
    const { status, priority, assignedModeratorId, internalNote, resolutionSummary } = req.body || {};

    let report = await GovernanceReport.findById(req.params.id);
    if (!report) {
      // Allow closing a legacy Report cleanly through the same endpoint
      const legacy = await Report.findById(req.params.id);
      if (!legacy) return res.status(404).json({ message: 'Report not found' });
      legacy.status = 'reviewed';
      legacy.admin_note = String(resolutionSummary || internalNote || 'Reviewed via Governance Center').slice(0, 500);
      await legacy.save();

      await recordAuditLog({
        actorId: req.governance.userId,
        actorEmail: req.governance.user.email,
        actorRole: req.governance.role,
        action: 'legacy_report_resolved',
        category: 'report',
        targetType: legacy.content_type,
        targetId: String(legacy._id),
        metadata: { status: legacy.status },
        req,
      });
      return res.json({ updated: true, report: legacy });
    }

    const beforeStatus = report.status;

    if (status && ['submitted', 'under_review', 'assigned', 'action_required', 'resolved', 'dismissed'].includes(status)) {
      report.status = status;
      if (status === 'resolved' || status === 'dismissed') {
        report.resolvedAt = new Date();
        report.resolvedBy = req.governance.userId;
      }
    }
    if (priority && ['low', 'medium', 'high', 'critical'].includes(priority)) {
      report.priority = priority;
    }
    if (assignedModeratorId !== undefined) {
      if (assignedModeratorId && mongoose.Types.ObjectId.isValid(assignedModeratorId)) {
        report.assignedModeratorId = assignedModeratorId;
        if (!status && report.status === 'submitted') report.status = 'assigned';
      } else if (assignedModeratorId === null || assignedModeratorId === '') {
        report.assignedModeratorId = null;
      }
    }
    if (internalNote && String(internalNote).trim()) {
      report.internalNotes.push({
        authorId: req.governance.userId,
        authorName: req.governance.user.full_name || req.governance.user.username || 'Moderator',
        note: String(internalNote).trim().slice(0, 1500),
      });
    }
    if (resolutionSummary !== undefined) {
      report.resolutionSummary = String(resolutionSummary).trim().slice(0, 1500);
    }

    await report.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'report_lifecycle_updated',
      category: 'report',
      targetType: report.targetType,
      targetId: String(report._id),
      targetLabel: report.targetTitle || report.reason,
      metadata: { beforeStatus, afterStatus: report.status, priority: report.priority },
      req,
    });

    if ((report.status === 'resolved' || report.status === 'dismissed') && report.reporterId) {
      await notificationService.createNotification({
        userId: report.reporterId,
        type: 'report_lifecycle_updated',
        relatedContentId: report._id,
        message: `Your submitted safety report has been marked as ${report.status}.`,
      });
    }

    res.json({ updated: true, report });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update report lifecycle', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 9. INSTITUTIONAL & DEPARTMENT CONFIGURATION (NO HARDCODED COLLEGE)
// ---------------------------------------------------------------------------

async function getOrCreateInstitutionalConfig() {
  let cfg = await InstitutionalConfig.findOne({ configKey: 'default' });
  if (!cfg) {
    cfg = await InstitutionalConfig.create({
      configKey: 'default',
      institutionName: 'StudentHub Campus Network',
      shortCode: 'CAMPUS',
      departments: [
        { code: 'CSE', name: 'Computer Science & Engineering', active: true },
        { code: 'ECE', name: 'Electronics & Communication Engineering', active: true },
        { code: 'MECH', name: 'Mechanical Engineering', active: true },
      ],
      programs: [
        { code: 'BTECH', name: 'Bachelor of Technology', degreeLevel: 'Undergraduate', durationYears: 4, departmentCode: 'CSE' },
      ],
      batches: [{ label: 'Class of 2027', departmentCode: 'CSE', graduationYear: 2027, active: true }],
    });
  }
  return cfg;
}

router.get('/institution', async (_req, res) => {
  try {
    const cfg = await getOrCreateInstitutionalConfig();
    res.json(cfg);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load institutional config', error: err.message });
  }
});

router.put('/institution', requirePermission('manage_institutions'), async (req, res) => {
  try {
    const cfg = await getOrCreateInstitutionalConfig();
    const b = req.body || {};

    if (typeof b.institutionName === 'string' && b.institutionName.trim()) {
      cfg.institutionName = b.institutionName.trim().slice(0, 140);
    }
    if (typeof b.shortCode === 'string' && b.shortCode.trim()) {
      cfg.shortCode = b.shortCode.trim().toUpperCase().slice(0, 20);
    }
    if (typeof b.domain === 'string') {
      cfg.domain = b.domain.trim().toLowerCase().slice(0, 120);
    }
    if (['semester', 'trimester', 'quarter'].includes(b.academicSystem)) {
      cfg.academicSystem = b.academicSystem;
    }
    if (typeof b.currentAcademicYear === 'string') cfg.currentAcademicYear = b.currentAcademicYear.trim().slice(0, 40);
    if (typeof b.currentSemester === 'string') cfg.currentSemester = b.currentSemester.trim().slice(0, 40);
    if (Array.isArray(b.departments)) cfg.departments = b.departments;
    if (Array.isArray(b.programs)) cfg.programs = b.programs;
    if (Array.isArray(b.academicYears)) cfg.academicYears = b.academicYears.map(String);
    if (Array.isArray(b.sections)) cfg.sections = b.sections.map(String);
    if (Array.isArray(b.semesters)) cfg.semesters = b.semesters.map(String);
    if (Array.isArray(b.batches)) cfg.batches = b.batches;
    if (b.featureFlags && typeof b.featureFlags === 'object') {
      cfg.featureFlags = { ...cfg.featureFlags, ...b.featureFlags };
    }
    cfg.updatedBy = req.governance.userId;
    await cfg.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'institutional_config_updated',
      category: 'institution',
      targetType: 'institutional_config',
      targetId: String(cfg._id),
      targetLabel: cfg.institutionName,
      metadata: {
        departmentsCount: cfg.departments.length,
        programsCount: cfg.programs.length,
        batchesCount: cfg.batches.length,
      },
      req,
    });

    res.json(cfg);
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to update institutional config' });
  }
});

// ---------------------------------------------------------------------------
// 10. CONFIDENTIAL PLACEMENT GOVERNANCE SUMMARY (RESTRICTED)
// ---------------------------------------------------------------------------

router.get(
  '/placement/summary',
  requireAnyPermission('manage_placement_drives', 'view_placement_applications'),
  async (_req, res) => {
    try {
      const [activeDrives, totalDrives, registrationsCount, totalApplications, pendingCompanies] = await Promise.all([
        PlacementDrive.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
        PlacementDrive.countDocuments({}),
        PlacementRegistration.countDocuments({}),
        JobApplication.countDocuments({}),
        User.countDocuments({ 'recruiterProfile.verificationStatus': 'pending' }),
      ]);

      const recentDrives = await PlacementDrive.find()
        .sort({ createdAt: -1 })
        .limit(8)
        .select('company role status applicationDeadline applicantCount createdAt')
        .lean();

      res.json({
        activeDrives,
        totalDrives,
        registrationsCount,
        totalApplications,
        pendingEmployerVerifications: pendingCompanies,
        recentDrives,
      });
    } catch (err) {
      res.status(500).json({ message: 'Failed to load placement governance summary', error: err.message });
    }
  }
);

// ---------------------------------------------------------------------------
// 11. COMMUNITY VERIFICATION & GOVERNANCE ACTIONS
// ---------------------------------------------------------------------------

router.get('/communities', requirePermission('manage_communities'), async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    const filter = {};
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [{ name: rx }, { category: rx }, { department: rx }];
    }
    const communities = await Community.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .select('name slug category department visibility isVerified status memberCount createdAt')
      .lean();
    res.json({ communities });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load communities', error: err.message });
  }
});

router.post('/communities/:id/governance', requirePermission('manage_communities'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid community ID' });
    }
    const { action, reason = '' } = req.body || {};
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ message: 'Community not found' });

    if (action === 'verify') community.isVerified = true;
    else if (action === 'unverify') community.isVerified = false;
    else if (action === 'archive') community.status = 'archived';
    else if (action === 'restore') community.status = 'active';
    else return res.status(400).json({ message: 'Unsupported community governance action' });

    await community.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: `community_${action}`,
      category: 'community',
      targetType: 'community',
      targetId: String(community._id),
      targetLabel: community.name,
      metadata: { reason },
      req,
    });

    res.json({ updated: true, community });
  } catch (err) {
    res.status(500).json({ message: 'Community governance update failed', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 12. ANNOUNCEMENTS & TARGETED COMMUNICATIONS CENTER
// ---------------------------------------------------------------------------

function buildAnnouncementRecipientFilter(targetAudience = {}) {
  const filter = { deletedAt: null, banned: false };
  const roles = Array.isArray(targetAudience.roles) ? targetAudience.roles.filter(Boolean) : [];
  const departments = Array.isArray(targetAudience.departments) ? targetAudience.departments.filter(Boolean) : [];
  const academicYears = Array.isArray(targetAudience.academicYears) ? targetAudience.academicYears.filter(Boolean) : [];
  const batches = Array.isArray(targetAudience.batches) ? targetAudience.batches.filter(Boolean) : [];

  if (roles.length > 0) {
    filter.$or = [{ role: { $in: roles } }, { governanceRole: { $in: roles } }];
  }
  if (departments.length > 0) filter.department = { $in: departments };
  if (academicYears.length > 0) filter.academicYear = { $in: academicYears };
  if (batches.length > 0) filter.batch = { $in: batches };

  return filter;
}

router.get('/announcements', requirePermission('send_announcements'), async (_req, res) => {
  try {
    const list = await PlatformAnnouncement.find()
      .sort({ createdAt: -1 })
      .limit(40)
      .populate('createdBy', 'full_name username governanceRole')
      .lean();
    res.json({ announcements: list });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load announcements', error: err.message });
  }
});

router.post('/announcements/preview', requirePermission('send_announcements'), async (req, res) => {
  try {
    const filter = buildAnnouncementRecipientFilter(req.body?.targetAudience || {});
    const matchingRecipientsCount = await User.countDocuments(filter);
    // Privacy rule: return count only, never leak user emails/PII during preview
    res.json({ matchingRecipientsCount, maxBatchCap: 5000 });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Invalid targeting filter' });
  }
});

async function dispatchAnnouncementDoc(doc, matchingUsers, req, actorId) {
  let delivered = 0;
  let failed = 0;
  const prefix = doc.priority === 'urgent' ? '[URGENT] ' : doc.priority === 'important' ? '[Announcement] ' : '';
  const io = req.app.get('io');

  if (matchingUsers.length > 0) {
    await Promise.all(
      matchingUsers.map(async (recipient) => {
        try {
          const notif = await notificationService.createNotification({
            userId: recipient._id,
            type: 'platform_announcement',
            relatedContentId: doc._id,
            message: `${prefix}${doc.title}: ${doc.message.slice(0, 220)}`,
            actionUrl: doc.actionUrl || '/notifications',
            metadata: { announcementId: String(doc._id), priority: doc.priority },
          });
          delivered += 1;
          if (io && notif) {
            io.to(String(recipient._id)).emit('notification:new', {
              type: 'platform_announcement',
              title: doc.title,
              message: doc.message,
            });
          }
        } catch {
          failed += 1;
        }
      })
    );
  }

  doc.status = 'sent';
  doc.sentAt = new Date();
  doc.sentBy = actorId;
  doc.recipientCount = matchingUsers.length;
  doc.deliveredCount = delivered;
  doc.failedCount = failed;
  await doc.save();
}

router.post('/announcements', requirePermission('send_announcements'), announcementLimiter, async (req, res) => {
  try {
    const {
      title,
      message,
      priority = 'info',
      actionUrl = '/notifications',
      targetAudience = {},
      mode = 'send_now', // 'draft' | 'schedule' | 'send_now'
      scheduledFor = null,
      confirmed = false,
    } = req.body || {};

    if (!title || !String(title).trim() || !message || !String(message).trim()) {
      return res.status(400).json({ message: 'Announcement title and message are required.' });
    }
    if (mode === 'send_now' && confirmed !== true) {
      return res.status(400).json({ message: 'Explicit confirmation is required before broadcasting an announcement.' });
    }

    const safeActionUrl = normalizeUrlOrEmpty(actionUrl) || '/notifications';
    const filter = buildAnnouncementRecipientFilter(targetAudience);
    const matchingUsers = await User.find(filter).select('_id').limit(5000).lean();

    const doc = await PlatformAnnouncement.create({
      title: String(title).trim().slice(0, 180),
      message: String(message).trim().slice(0, 4000),
      priority: ['info', 'important', 'urgent'].includes(priority) ? priority : 'info',
      actionUrl: safeActionUrl,
      targetAudience,
      status: mode === 'draft' ? 'draft' : mode === 'schedule' ? 'scheduled' : 'sent',
      scheduledFor: mode === 'schedule' && scheduledFor ? new Date(scheduledFor) : null,
      sentAt: mode === 'send_now' ? new Date() : null,
      recipientCount: matchingUsers.length,
      createdBy: req.governance.userId,
      sentBy: mode === 'send_now' ? req.governance.userId : null,
    });

    if (mode === 'send_now') {
      await dispatchAnnouncementDoc(doc, matchingUsers, req, req.governance.userId);
    }

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: mode === 'send_now' ? 'announcement_sent' : `announcement_${mode}`,
      category: 'announcement',
      targetType: 'platform_announcement',
      targetId: String(doc._id),
      targetLabel: doc.title,
      metadata: {
        mode,
        priority: doc.priority,
        recipientCount: doc.recipientCount,
        deliveredCount: doc.deliveredCount,
      },
      req,
    });

    res.status(201).json({ announcement: doc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create announcement', error: err.message });
  }
});

router.post('/announcements/:id/send', requirePermission('send_announcements'), announcementLimiter, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ message: 'Explicit confirmation is required before broadcasting an announcement.' });
    }
    const doc = await PlatformAnnouncement.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Announcement not found' });
    if (doc.status === 'sent' || doc.status === 'cancelled') {
      return res.status(400).json({ message: `Cannot send announcement in '${doc.status}' status.` });
    }
    const filter = buildAnnouncementRecipientFilter(doc.targetAudience || {});
    const matchingUsers = await User.find(filter).select('_id').limit(5000).lean();
    await dispatchAnnouncementDoc(doc, matchingUsers, req, req.governance.userId);

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'announcement_sent',
      category: 'announcement',
      targetType: 'platform_announcement',
      targetId: String(doc._id),
      targetLabel: doc.title,
      metadata: { recipientCount: doc.recipientCount, deliveredCount: doc.deliveredCount },
      req,
    });
    res.json({ announcement: doc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to dispatch saved announcement', error: err.message });
  }
});

router.patch('/announcements/:id/cancel', requirePermission('send_announcements'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    const doc = await PlatformAnnouncement.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Announcement not found' });
    if (doc.status === 'sent') {
      return res.status(400).json({ message: 'Already dispatched announcements cannot be cancelled.' });
    }
    doc.status = 'cancelled';
    await doc.save();
    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'announcement_cancelled',
      category: 'announcement',
      targetType: 'platform_announcement',
      targetId: String(doc._id),
      targetLabel: doc.title,
      req,
    });
    res.json({ announcement: doc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to cancel announcement', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 13. AI ADMINISTRATION OVERSIGHT (MASKED KEYS ONLY)
// ---------------------------------------------------------------------------

router.get('/ai/overview', requirePermission('view_ai_admin'), async (req, res) => {
  try {
    const [platformCfg, telemetry] = await Promise.all([
      AIProviderConfig.findOne({ scope: 'platform', userId: null })
        .select('provider model endpointUrl maskedKey isEnabled dailyLimitPerUser allowUserProvidedKeys validationStatus lastValidatedAt encryptedApiKey updatedAt')
        .lean(),
      getAdminUsageOverview(),
    ]);

    res.json({
      canManageConfig: hasPermission(req.governance.user, 'manage_ai_config'),
      platformConfig: platformCfg
        ? {
            provider: platformCfg.provider,
            model: platformCfg.model,
            endpointUrl: platformCfg.endpointUrl,
            maskedKey: platformCfg.maskedKey,
            hasKey: Boolean(platformCfg.encryptedApiKey),
            isEnabled: platformCfg.isEnabled,
            dailyLimitPerUser: platformCfg.dailyLimitPerUser,
            allowUserProvidedKeys: platformCfg.allowUserProvidedKeys,
            validationStatus: platformCfg.validationStatus,
            lastValidatedAt: platformCfg.lastValidatedAt,
            updatedAt: platformCfg.updatedAt,
          }
        : {
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            hasKey: Boolean(process.env.GEMINI_API_KEY),
            maskedKey: process.env.GEMINI_API_KEY ? 'ENV (Server Key)' : '',
            isEnabled: Boolean(process.env.GEMINI_API_KEY),
            validationStatus: process.env.GEMINI_API_KEY ? 'last_known' : 'unvalidated',
          },
      telemetry,
      costNote:
        'Estimated token telemetry comes from persisted AIUsageRecord entries; provider billing totals require external billing API export.',
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load AI administration overview', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 14. IMMUTABLE AUDIT LOG EXPLORER
// ---------------------------------------------------------------------------

router.get('/audit-logs', requirePermission('view_audit_logs'), async (req, res) => {
  try {
    const category = String(req.query.category || 'all');
    const outcome = String(req.query.outcome || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(10, parseInt(req.query.limit, 10) || 25));

    const filter = {};
    if (category !== 'all') filter.category = category;
    if (outcome !== 'all') filter.outcome = outcome;
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [{ action: rx }, { targetLabel: rx }, { actorEmail: rx }, { actorRole: rx }];
    }

    const [logs, total] = await Promise.all([
      GovernanceAuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('actorId', 'full_name username email')
        .lean(),
      GovernanceAuditLog.countDocuments(filter),
    ]);

    res.json({ logs, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load governance audit logs', error: err.message });
  }
});

module.exports = router;
