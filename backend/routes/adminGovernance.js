const express = require('express');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { getJobTelemetry } = require('../services/jobTracker');
const { getRuntimeRequestMetrics } = require('../middleware/requestContext');
const connectDB = require('../db');
const logger = require('../utils/logger');

const alertCooldowns = new Map();
const ALERT_COOLDOWN_MS = 15 * 60 * 1000;

function emitAlertWithCooldown(alert) {
  const now = Date.now();
  const lastAt = alertCooldowns.get(alert.id) || 0;
  if (now - lastAt < ALERT_COOLDOWN_MS) return;
  alertCooldowns.set(alert.id, now);
  if (alert.severity === 'SEV-1') {
    logger.error(`[OPERATIONAL ALERT][${alert.severity}] ${alert.title}: ${alert.detail}`, { alertId: alert.id });
  } else {
    logger.warn(`[OPERATIONAL ALERT][${alert.severity}] ${alert.title}: ${alert.detail}`, { alertId: alert.id });
  }
}

const router = express.Router();

const authMiddleware = require('../middleware/auth');
const isNotBanned = require('../middleware/isNotBanned');
const {
  requireGovernanceAccess,
  requirePermission,
  requireAnyPermission,
  loadGovernanceIdentity,
  checkDepartmentScope,
  checkInstitutionScope,
} = require('../middleware/rbac');
const {
  PERMISSION_CATALOG,
  GOVERNANCE_ROLES,
  ADMIN_GOVERNANCE_ROLES,
  resolveGovernanceRole,
  getRoleDefinition,
  normalizePermissionKey,
  getDotPermissions,
  hasPermission,
  isAdminAccessUser,
  canAssignRoleAndPermissions,
} = require('../config/rbac');
const { GovernanceAuditLog, recordAuditLog } = require('../models/GovernanceAuditLog');
const HelpArticle = require('../models/HelpArticle');
const {
  HELP_CATEGORIES,
  VALID_CATEGORY_IDS,
  ensureDefaultHelpArticlesSeeded,
} = require('../models/HelpArticle');
const HelpArticleFeedback = require('../models/HelpArticleFeedback');
const GovernanceReport = require('../models/GovernanceReport');
const InstitutionalConfig = require('../models/InstitutionalConfig');
const Institution = require('../models/Institution');
const InstitutionalInquiry = require('../models/InstitutionalInquiry');
const { computeProductEngagementMetrics } = require('../services/productAnalyticsService');
const PlatformAnnouncement = require('../models/PlatformAnnouncement');

const User = require('../models/User');
const UserSession = require('../models/UserSession');
const AuthEvent = require('../models/AuthEvent');
const Note = require('../models/Note');
const StudyGroup = require('../models/StudyGroup');
const LearningResource = require('../models/LearningResource');
const Community = require('../models/Community');
const CommunityPost = require('../models/CommunityPost');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const EventAttendance = require('../models/EventAttendance');
const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const PlacementDrive = require('../models/PlacementDrive');
const PlacementRegistration = require('../models/PlacementRegistration');
const InterviewExperience = require('../models/InterviewExperience');
const Notification = require('../models/Notification');
const AIProviderConfig = require('../models/AIProviderConfig');
const AIUsageRecord = require('../models/AIUsageRecord');
const SupportTicket = require('../models/SupportTicket');
const ProductFeedback = require('../models/ProductFeedback');
const {
  FEEDBACK_CATEGORIES,
  FEEDBACK_MODULES,
  FEEDBACK_STATUSES,
  FEEDBACK_PRIORITIES,
} = require('../models/ProductFeedback');
const Report = require('../models/Report');
const JobReport = require('../models/JobReport');
const QuizReport = require('../models/QuizReport');
const NewsReport = require('../models/NewsReport');

const notificationService = require('../services/notificationService');
const {
  buildAnnouncementRecipientFilter,
  dispatchAnnouncementDoc,
} = require('../services/announcementDispatchService');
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
      evidenceReferences = [],
      priority = 'medium',
    } = req.body || {};

    if (!targetType || !targetId || !reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'targetType, targetId, and reason are required.' });
    }

    const safeEvidence = [];
    if (Array.isArray(evidenceReferences)) {
      for (const rawRef of evidenceReferences.slice(0, 5)) {
        const refStr = String(rawRef || '').trim();
        if (!refStr) continue;
        if (/^(javascript|data|vbscript):/i.test(refStr)) {
          return res.status(400).json({ message: 'Unsafe evidence protocol rejected.' });
        }
        safeEvidence.push(refStr.slice(0, 400));
      }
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

    const cleanReason = String(reason).trim().slice(0, 400);

    const report = await GovernanceReport.create({
      category,
      targetType,
      targetId: String(targetId).trim().slice(0, 120),
      targetUserId: safeTargetUser,
      targetTitle: String(targetTitle || '').trim().slice(0, 180),
      targetExcerpt: String(targetExcerpt || '').trim().slice(0, 500),
      reporterId: req.user.id,
      reason: cleanReason,
      details: String(details || '').trim().slice(0, 2000),
      evidenceReferences: safeEvidence,
      priority: ['low', 'medium', 'high', 'critical'].includes(priority) ? priority : 'medium',
      status: 'submitted',
      statusHistory: [
        {
          fromStatus: null,
          toStatus: 'submitted',
          action: 'report_submitted',
          reason: cleanReason,
          actorId: req.user.id,
          actorName: 'Reporter (Protected)',
          actorRole: 'reporter',
        },
      ],
    });

    return res.status(201).json({
      _id: report._id,
      status: report.status,
      category: report.category,
      evidenceReferences: report.evidenceReferences,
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

// Safe short-lived response cache keyed by governance identity (role + department + permissions + query)
const DASHBOARD_CACHE_TTL_MS = 25 * 1000;
const dashboardCache = new Map();

function invalidateDashboardCache() {
  dashboardCache.clear();
}

router.use((req, res, next) => {
  if (req.method !== 'GET') {
    res.on('finish', () => {
      if (res.statusCode < 400) invalidateDashboardCache();
    });
  }
  next();
});

function buildDashboardCacheKey(req, prefix) {
  const perms = [...(req.governance?.permissions || [])].sort().join(',');
  const dept = req.governance?.role === 'department_admin' ? req.governance?.user?.department || '' : '*';
  const inst = req.governance?.role === 'college_admin' ? req.governance?.user?.institutionId || 'default' : '*';
  return `${prefix}|role:${req.governance?.role}|inst:${inst}|dept:${dept}|perms:${perms}|q:${JSON.stringify(req.query || {})}`;
}

function getCachedDashboardPayload(req, key) {
  const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
  const testBypass = process.env.NODE_ENV === 'test' && req.query.useCache !== '1';
  if (bypass || testBypass) return null;
  const entry = dashboardCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    dashboardCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCachedDashboardPayload(req, key, payload) {
  const testBypass = process.env.NODE_ENV === 'test' && req.query.useCache !== '1';
  if (testBypass) return;
  if (dashboardCache.size >= 150) {
    const firstKey = dashboardCache.keys().next().value;
    if (firstKey) dashboardCache.delete(firstKey);
  }
  dashboardCache.set(key, { payload, expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS });
}

function buildTimeSeriesWindow(range) {
  const now = new Date();
  if (range === 'all') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const buckets = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
      buckets.push(d.toISOString().slice(0, 7)); // YYYY-MM
    }
    return { since: start, dateFormat: '%Y-%m', bucketUnit: 'month', buckets };
  }
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
  const buckets = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    buckets.push(d.toISOString().slice(0, 10)); // YYYY-MM-DD
  }
  return { since: start, dateFormat: '%Y-%m-%d', bucketUnit: 'day', buckets };
}

function countByDateField(Model, match, field, dateFormat) {
  return Model.aggregate([
    { $match: match },
    { $group: { _id: { $dateToString: { format: dateFormat, date: `$${field}` } }, count: { $sum: 1 } } },
  ]);
}

function toCountMap(rows = []) {
  const map = new Map();
  for (const r of rows) {
    if (r && r._id) map.set(String(r._id), r.count || 0);
  }
  return map;
}

// ---------------------------------------------------------------------------
// 2. GOVERNANCE IDENTITY, OVERVIEW DASHBOARD, PAGINATED ACTIVITY & ANALYTICS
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
    const activityPage = Math.max(1, parseInt(req.query.activityPage, 10) || 1);
    const activityLimit = Math.min(25, Math.max(5, parseInt(req.query.activityLimit, 10) || 8));
    const activityCategory = String(req.query.activityCategory || 'all');

    const cacheKey = buildDashboardCacheKey(req, 'overview');
    const cached = getCachedDashboardPayload(req, cacheKey);
    if (cached) return res.json({ ...cached, cached: true });

    const since = parseRangeSince(range);
    const activeCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const perms = new Set(req.governance.permissions);
    const isSuper = req.governance.role === 'super_admin';
    const allow = (p) => isSuper || perms.has(p);

    const canViewUsers = allow('view_users') || allow('verify_profiles') || allow('manage_users');
    const canViewReports = allow('moderate_reports');
    const canViewApprovals =
      allow('approve_resources') ||
      allow('moderate_content') ||
      allow('manage_events') ||
      allow('publish_opportunities');
    const canViewResources = allow('approve_resources') || allow('moderate_content') || allow('view_analytics');
    const canViewOpportunities =
      allow('publish_opportunities') || allow('manage_placement_drives') || allow('view_analytics');
    const canViewEvents = allow('manage_events') || allow('view_analytics');
    const canViewCommunities = allow('manage_communities') || allow('view_analytics') || allow('view_admin_dashboard');
    const canViewComms = allow('send_announcements') || allow('view_platform_health');
    const canViewAllAudit = allow('view_audit_logs');

    const deptScope =
      req.governance.role === 'department_admin' && req.governance.user?.department
        ? req.governance.user.department
        : null;
    const instScope =
      req.governance.role === 'college_admin' && req.governance.user?.institutionId
        ? req.governance.user.institutionId
        : null;
    const baseUserMatch = {
      deletedAt: null,
      ...(deptScope ? { department: deptScope } : {}),
      ...(instScope ? { institutionId: instScope } : {}),
    };

    const activityFilter = canViewAllAudit ? {} : { actorId: req.governance.userId };
    if (range !== 'all') activityFilter.createdAt = { $gte: since };
    if (activityCategory !== 'all') activityFilter.category = activityCategory;

    const [
      userFacetArr,
      reportsCounts,
      approvalsCounts,
      resourceSubmissionCounts,
      opportunitiesCount,
      upcomingEventsCount,
      communityCounts,
      commsCounts,
      recentActivity,
      activityTotal,
    ] = await Promise.all([
      canViewUsers
        ? User.aggregate([
            { $match: baseUserMatch },
            {
              $facet: {
                total: [{ $count: 'count' }],
                students: [{ $match: { role: { $in: ['user', 'student'] } } }, { $count: 'count' }],
                active: [{ $match: { banned: false, lastActiveAt: { $gte: activeCutoff } } }, { $count: 'count' }],
                suspended: [{ $match: { banned: true } }, { $count: 'count' }],
                verified: [
                  { $match: { $or: [{ isEmailVerified: true }, { institutionVerified: true }] } },
                  { $count: 'count' },
                ],
                newRegistrations: [{ $match: { created_at: { $gte: since } } }, { $count: 'count' }],
                pendingHostVerifs: [{ $match: { host_verification_status: 'pending' } }, { $count: 'count' }],
              },
            },
          ])
        : Promise.resolve(null),
      canViewReports
        ? Promise.all([
            GovernanceReport.countDocuments({
              status: { $in: ['submitted', 'under_review', 'assigned', 'action_required'] },
            }),
            Report.countDocuments({ status: 'pending' }),
            JobReport.countDocuments({ status: 'pending' }),
            QuizReport.countDocuments({ status: 'pending' }),
            NewsReport.countDocuments({ status: 'pending' }),
          ])
        : Promise.resolve(null),
      canViewApprovals
        ? Promise.all([
            Note.countDocuments({ moderationStatus: { $in: ['pending', 'flagged'] } }),
            LearningResource.countDocuments({ status: 'PENDING' }),
            Event.countDocuments({ status: 'pending_approval' }),
            Job.countDocuments({ status: 'under_review' }),
            InterviewExperience.countDocuments({ status: 'pending' }),
          ])
        : Promise.resolve(null),
      canViewResources
        ? Promise.all([
            Note.countDocuments({}),
            LearningResource.countDocuments({}),
            Note.countDocuments({ created_at: { $gte: since } }),
            LearningResource.countDocuments({ createdAt: { $gte: since } }),
          ])
        : Promise.resolve(null),
      canViewOpportunities ? Job.countDocuments({ status: 'published' }) : Promise.resolve(null),
      canViewEvents ? Event.countDocuments({ status: 'approved', startDate: { $gte: new Date() } }) : Promise.resolve(null),
      canViewCommunities
        ? Promise.all([
            Community.countDocuments({}),
            CommunityPost.countDocuments({ createdAt: { $gte: since }, status: 'active' }),
          ])
        : Promise.resolve(null),
      canViewComms
        ? Promise.all([
            Notification.countDocuments({ createdAt: { $gte: since } }),
            Notification.countDocuments({
              createdAt: { $gte: since },
              emailSent: false,
              emailFailureReason: { $exists: true, $ne: null },
            }),
            PlatformAnnouncement.countDocuments({ status: 'sent' }),
          ])
        : Promise.resolve(null),
      GovernanceAuditLog.find(activityFilter)
        .sort({ createdAt: -1 })
        .skip((activityPage - 1) * activityLimit)
        .limit(activityLimit)
        .select('-ipAddress -userAgent')
        .lean(),
      GovernanceAuditLog.countDocuments(activityFilter),
    ]);

    const facet = userFacetArr?.[0];
    const pickCount = (k) => facet?.[k]?.[0]?.count ?? 0;

    const totalUsers = canViewUsers ? pickCount('total') : null;
    const studentsUsers = canViewUsers ? pickCount('students') : null;
    const activeUsers = canViewUsers ? pickCount('active') : null;
    const suspendedUsers = canViewUsers ? pickCount('suspended') : null;
    const verifiedUsers = canViewUsers ? pickCount('verified') : null;
    const newRegistrations = canViewUsers ? pickCount('newRegistrations') : null;
    const pendingHostVerifs = canViewUsers ? pickCount('pendingHostVerifs') : null;
    const inactiveUsers = canViewUsers ? Math.max(0, totalUsers - activeUsers - suspendedUsers) : null;

    const [pendingGovReports, pendingLegacyReports, pendingJobReports, pendingQuizReports, pendingNewsReports] =
      reportsCounts || [null, null, null, null, null];
    const pendingModuleReports = canViewReports
      ? pendingLegacyReports + pendingJobReports + pendingQuizReports + pendingNewsReports
      : null;

    const [pendingNotes, pendingResources, pendingEvents, pendingJobs, pendingExperiences] =
      approvalsCounts || [null, null, null, null, null];

    const [notesTotal, resourcesTotal, notesInRange, resourcesInRange] =
      resourceSubmissionCounts || [null, null, null, null];

    const [totalCommunities, recentPostsCount] = communityCounts || [null, null];
    const [recentNotificationsCount, failedEmailsCount, announcementsCount] = commsCounts || [null, null, null];

    const payload = {
      range,
      generatedAt: new Date().toISOString(),
      cached: false,
      scope: deptScope ? { department: deptScope } : { platformWide: true },
      availability: {
        users: {
          available: canViewUsers,
          scope: deptScope || 'platform',
          reason: canViewUsers ? null : 'Restricted: requires users.view or users.verify permission',
        },
        moderation: {
          available: canViewReports,
          reason: canViewReports ? null : 'Restricted: requires reports.manage permission',
        },
        contentApprovals: {
          available: canViewApprovals,
          reason: canViewApprovals ? null : 'Restricted: requires content moderation or approval permission',
        },
        resources: {
          available: canViewResources,
          reason: canViewResources ? null : 'Restricted: requires content.approve or analytics.view permission',
        },
        opportunities: {
          available: canViewOpportunities,
          reason: canViewOpportunities ? null : 'Restricted: requires opportunities.manage or analytics.view permission',
        },
        events: {
          available: canViewEvents,
          reason: canViewEvents ? null : 'Restricted: requires events.manage or analytics.view permission',
        },
        communities: {
          available: canViewCommunities,
          reason: canViewCommunities ? null : 'Restricted: requires communities.manage or analytics.view permission',
        },
        communications: {
          available: canViewComms,
          reason: canViewComms ? null : 'Restricted: requires announcements.manage or health.view permission',
        },
        auditLogs: {
          available: true,
          scope: canViewAllAudit ? 'platform' : 'self_actions_only',
          reason: canViewAllAudit ? null : 'Showing only your own administrative actions',
        },
      },
      users: {
        total: totalUsers,
        students: studentsUsers,
        active: activeUsers,
        inactive: inactiveUsers,
        suspended: suspendedUsers,
        verified: verifiedUsers,
        newRegistrations,
        pendingHostVerifications: pendingHostVerifs,
      },
      moderation: {
        pendingGovernanceReports: pendingGovReports,
        pendingModuleReports,
        totalPendingReports: canViewReports ? pendingGovReports + pendingModuleReports : null,
      },
      contentApprovals: {
        notes: pendingNotes,
        resources: pendingResources,
        events: pendingEvents,
        opportunities: pendingJobs,
        interviewExperiences: pendingExperiences,
        totalPending: canViewApprovals
          ? pendingNotes + pendingResources + pendingEvents + pendingJobs + pendingExperiences
          : null,
      },
      resourceSubmissions: {
        notesTotal,
        resourcesTotal,
        total: canViewResources ? notesTotal + resourcesTotal : null,
        notesInRange,
        resourcesInRange,
        inRange: canViewResources ? notesInRange + resourcesInRange : null,
      },
      platformActivity: {
        publishedOpportunities: opportunitiesCount,
        upcomingEvents: upcomingEventsCount,
        communitiesCount: totalCommunities,
        recentCommunityPosts: recentPostsCount,
        notificationsSent: recentNotificationsCount,
        notificationEmailFailures: failedEmailsCount,
        announcementsPublished: announcementsCount,
      },
      recentActivity,
      activityPagination: {
        page: activityPage,
        limit: activityLimit,
        total: activityTotal,
        pages: Math.max(1, Math.ceil(activityTotal / activityLimit)),
      },
    };

    setCachedDashboardPayload(req, cacheKey, payload);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load governance overview', error: err.message });
  }
});

router.get('/activity', async (req, res) => {
  try {
    const range = ['7d', '30d', '90d', 'all'].includes(req.query.range) ? req.query.range : '30d';
    const category = String(req.query.category || 'all');
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(25, Math.max(5, parseInt(req.query.limit, 10) || 8));

    const perms = new Set(req.governance.permissions);
    const canViewAllAudit = req.governance.role === 'super_admin' || perms.has('view_audit_logs');
    const filter = canViewAllAudit ? {} : { actorId: req.governance.userId };
    if (range !== 'all') filter.createdAt = { $gte: parseRangeSince(range) };
    if (category !== 'all') filter.category = category;

    const [logs, total] = await Promise.all([
      GovernanceAuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('-ipAddress -userAgent')
        .lean(),
      GovernanceAuditLog.countDocuments(filter),
    ]);

    res.json({
      logs,
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
      scope: canViewAllAudit ? 'platform' : 'self_actions_only',
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load recent administrative activity', error: err.message });
  }
});

router.get('/analytics', requireAnyPermission('view_analytics', 'view_admin_dashboard'), async (req, res) => {
  try {
    const range = ['7d', '30d', '90d', 'all'].includes(req.query.range) ? req.query.range : '30d';
    const cacheKey = buildDashboardCacheKey(req, 'analytics');
    const cached = getCachedDashboardPayload(req, cacheKey);
    if (cached) return res.json({ ...cached, cached: true });

    const { since, dateFormat, bucketUnit, buckets } = buildTimeSeriesWindow(range);
    const activeCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const perms = new Set(req.governance.permissions);
    const isSuper = req.governance.role === 'super_admin';
    const allow = (p) => isSuper || perms.has(p);

    const canViewAnalytics = allow('view_analytics');
    const canViewUsers = allow('view_users') || allow('verify_profiles') || allow('manage_users');
    const canViewRegistrations = canViewUsers || canViewAnalytics;
    const canViewContent = canViewAnalytics || allow('approve_resources') || allow('moderate_content');
    const canViewCommunities = canViewAnalytics || allow('manage_communities');
    const canViewOppEvents = canViewAnalytics || allow('publish_opportunities') || allow('manage_events');

    const deptScope =
      req.governance.role === 'department_admin' && req.governance.user?.department
        ? req.governance.user.department
        : null;
    const instScope =
      req.governance.role === 'college_admin' && req.governance.user?.institutionId
        ? req.governance.user.institutionId
        : null;
    const baseUserMatch = {
      deletedAt: null,
      ...(deptScope ? { department: deptScope } : {}),
      ...(instScope ? { institutionId: instScope } : {}),
    };

    const [
      regBuckets,
      studentRegBuckets,
      userStatusFacet,
      noteBuckets,
      resourceBuckets,
      eventBuckets,
      jobBuckets,
      postBuckets,
      appBuckets,
      commAgg,
      oppEventAgg,
    ] = await Promise.all([
      canViewRegistrations
        ? countByDateField(User, { ...baseUserMatch, created_at: { $gte: since } }, 'created_at', dateFormat)
        : Promise.resolve(null),
      canViewRegistrations
        ? countByDateField(
            User,
            { ...baseUserMatch, role: { $in: ['user', 'student'] }, created_at: { $gte: since } },
            'created_at',
            dateFormat
          )
        : Promise.resolve(null),
      canViewUsers
        ? User.aggregate([
            { $match: baseUserMatch },
            {
              $facet: {
                total: [{ $count: 'count' }],
                active: [{ $match: { banned: false, lastActiveAt: { $gte: activeCutoff } } }, { $count: 'count' }],
                suspended: [{ $match: { banned: true } }, { $count: 'count' }],
                verified: [
                  { $match: { $or: [{ isEmailVerified: true }, { institutionVerified: true }] } },
                  { $count: 'count' },
                ],
              },
            },
          ])
        : Promise.resolve(null),
      canViewContent
        ? countByDateField(Note, { created_at: { $gte: since } }, 'created_at', dateFormat)
        : Promise.resolve(null),
      canViewContent
        ? countByDateField(LearningResource, { createdAt: { $gte: since } }, 'createdAt', dateFormat)
        : Promise.resolve(null),
      canViewContent || canViewOppEvents
        ? countByDateField(Event, { createdAt: { $gte: since } }, 'createdAt', dateFormat)
        : Promise.resolve(null),
      canViewContent || canViewOppEvents
        ? countByDateField(Job, { createdAt: { $gte: since } }, 'createdAt', dateFormat)
        : Promise.resolve(null),
      canViewCommunities
        ? countByDateField(CommunityPost, { createdAt: { $gte: since }, status: 'active' }, 'createdAt', dateFormat)
        : Promise.resolve(null),
      canViewOppEvents
        ? countByDateField(JobApplication, { createdAt: { $gte: since } }, 'createdAt', dateFormat)
        : Promise.resolve(null),
      canViewCommunities
        ? Promise.all([
            Community.aggregate([
              {
                $facet: {
                  total: [{ $count: 'count' }],
                  active: [{ $match: { status: { $ne: 'archived' } } }, { $count: 'count' }],
                  archived: [{ $match: { status: 'archived' } }, { $count: 'count' }],
                  verified: [{ $match: { isVerified: true } }, { $count: 'count' }],
                },
              },
            ]),
            Community.find()
              .sort({ discussionCount: -1, memberCount: -1 })
              .limit(6)
              .select('name category visibility isVerified status memberCount discussionCount')
              .lean(),
            CommunityPost.aggregate([
              { $match: { createdAt: { $gte: since }, status: 'active', communityId: { $ne: null } } },
              { $group: { _id: '$communityId', postsInRange: { $sum: 1 } } },
            ]),
          ])
        : Promise.resolve(null),
      canViewOppEvents
        ? Promise.all([
            Job.aggregate([
              {
                $facet: {
                  published: [{ $match: { status: 'published' } }, { $count: 'count' }],
                  pending: [{ $match: { status: 'under_review' } }, { $count: 'count' }],
                  byType: [
                    { $match: { status: 'published' } },
                    { $group: { _id: { $ifNull: ['$jobType', 'other'] }, count: { $sum: 1 } } },
                    { $sort: { count: -1 } },
                  ],
                },
              },
            ]),
            Event.aggregate([
              {
                $facet: {
                  upcomingApproved: [
                    { $match: { status: 'approved', startDate: { $gte: new Date() } } },
                    { $count: 'count' },
                  ],
                  approvedInRange: [
                    { $match: { status: 'approved', createdAt: { $gte: since } } },
                    { $count: 'count' },
                  ],
                  pending: [{ $match: { status: 'pending_approval' } }, { $count: 'count' }],
                },
              },
            ]),
            JobApplication.countDocuments({ createdAt: { $gte: since } }),
          ])
        : Promise.resolve(null),
    ]);

    const regMap = toCountMap(regBuckets || []);
    const stuMap = toCountMap(studentRegBuckets || []);
    const noteMap = toCountMap(noteBuckets || []);
    const resMap = toCountMap(resourceBuckets || []);
    const eventMap = toCountMap(eventBuckets || []);
    const jobMap = toCountMap(jobBuckets || []);
    const postMap = toCountMap(postBuckets || []);
    const appMap = toCountMap(appBuckets || []);

    const statusFacet = userStatusFacet?.[0];
    const totalAcc = canViewUsers ? (statusFacet?.total?.[0]?.count ?? 0) : null;
    const activeAcc = canViewUsers ? (statusFacet?.active?.[0]?.count ?? 0) : null;
    const suspendedAcc = canViewUsers ? (statusFacet?.suspended?.[0]?.count ?? 0) : null;
    const inactiveAcc = canViewUsers ? Math.max(0, totalAcc - activeAcc - suspendedAcc) : null;
    const verifiedAcc = canViewUsers ? (statusFacet?.verified?.[0]?.count ?? 0) : null;

    let communityActivity = {
      available: false,
      reason: 'Restricted: requires analytics.view or communities.manage permission',
      totalCommunities: null,
      activeCommunities: null,
      archivedCommunities: null,
      verifiedCommunities: null,
      recentPosts: null,
      topCommunities: [],
    };

    if (canViewCommunities && commAgg) {
      const [cFacetArr, topComms, postByComm] = commAgg;
      const cf = cFacetArr?.[0] || {};
      const postByCommMap = new Map(postByComm.map((p) => [String(p._id), p.postsInRange || 0]));
      const totalPostsInRange = buckets.reduce((sum, b) => sum + (postMap.get(b) || 0), 0);
      communityActivity = {
        available: true,
        reason: null,
        totalCommunities: cf.total?.[0]?.count ?? 0,
        activeCommunities: cf.active?.[0]?.count ?? 0,
        archivedCommunities: cf.archived?.[0]?.count ?? 0,
        verifiedCommunities: cf.verified?.[0]?.count ?? 0,
        recentPosts: totalPostsInRange,
        topCommunities: topComms.map((c) => ({
          _id: c._id,
          name: c.name,
          category: c.category,
          visibility: c.visibility,
          isVerified: Boolean(c.isVerified),
          status: c.status || 'active',
          memberCount: c.memberCount || 0,
          discussionCount: c.discussionCount || 0,
          postsInRange: postByCommMap.get(String(c._id)) || 0,
        })),
      };
    }

    let opportunityAndEventActivity = {
      available: false,
      reason: 'Restricted: requires analytics.view, opportunities.manage, or events.manage permission',
      publishedOpportunities: null,
      pendingOpportunities: null,
      applicationsInRange: null,
      upcomingEvents: null,
      approvedEventsInRange: null,
      pendingEvents: null,
      opportunitiesByType: [],
    };

    if (canViewOppEvents && oppEventAgg) {
      const [jobFacetArr, eventFacetArr, applicationsInRange] = oppEventAgg;
      const jf = jobFacetArr?.[0] || {};
      const ef = eventFacetArr?.[0] || {};
      opportunityAndEventActivity = {
        available: true,
        reason: null,
        publishedOpportunities: jf.published?.[0]?.count ?? 0,
        pendingOpportunities: jf.pending?.[0]?.count ?? 0,
        applicationsInRange,
        upcomingEvents: ef.upcomingApproved?.[0]?.count ?? 0,
        approvedEventsInRange: ef.approvedInRange?.[0]?.count ?? 0,
        pendingEvents: ef.pending?.[0]?.count ?? 0,
        opportunitiesByType: (jf.byType || []).map((t) => ({ type: t._id, count: t.count })),
      };
    }

    const payload = {
      range,
      bucketUnit,
      generatedAt: new Date().toISOString(),
      cached: false,
      registrationTrends: {
        available: canViewRegistrations,
        reason: canViewRegistrations ? null : 'Restricted: requires analytics.view or users.view permission',
        scope: deptScope || 'platform',
        series: canViewRegistrations
          ? buckets.map((b) => ({
              date: b,
              registrations: regMap.get(b) || 0,
              students: stuMap.get(b) || 0,
            }))
          : [],
      },
      accountStatusDistribution: {
        available: canViewUsers,
        reason: canViewUsers ? null : 'Restricted: requires users.view permission',
        total: totalAcc,
        verified: verifiedAcc,
        unverified: canViewUsers ? Math.max(0, totalAcc - verifiedAcc) : null,
        segments: canViewUsers
          ? [
              { name: 'Active (30d)', key: 'active', value: activeAcc },
              { name: 'Inactive', key: 'inactive', value: inactiveAcc },
              { name: 'Suspended', key: 'suspended', value: suspendedAcc },
            ]
          : [],
      },
      contentSubmissionTrends: {
        available: canViewContent,
        reason: canViewContent ? null : 'Restricted: requires analytics.view or content moderation permission',
        series: canViewContent
          ? buckets.map((b) => ({
              date: b,
              notes: noteMap.get(b) || 0,
              resources: resMap.get(b) || 0,
              events: eventMap.get(b) || 0,
              opportunities: jobMap.get(b) || 0,
            }))
          : [],
      },
      platformActivityTrends: {
        available: canViewAnalytics || canViewCommunities || canViewOppEvents,
        reason:
          canViewAnalytics || canViewCommunities || canViewOppEvents
            ? null
            : 'Restricted: requires analytics.view permission',
        series:
          canViewAnalytics || canViewCommunities || canViewOppEvents
            ? buckets.map((b) => ({
                date: b,
                posts: canViewCommunities ? postMap.get(b) || 0 : 0,
                applications: canViewOppEvents ? appMap.get(b) || 0 : 0,
                events: canViewOppEvents ? eventMap.get(b) || 0 : 0,
                notes: canViewContent ? noteMap.get(b) || 0 : 0,
              }))
            : [],
      },
      communityActivity,
      opportunityAndEventActivity,
    };

    setCachedDashboardPayload(req, cacheKey, payload);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load governance analytics', error: err.message });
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
    const [
      notifs24h,
      notifFailures24h,
      pendingEmailQueue,
      aiTotal24h,
      aiFailures24h,
      scheduledPendingCount,
      failedAnnouncementsCount,
      auditErrors24h,
      failedEmailReasonsRaw,
    ] = await Promise.all([
      Notification.countDocuments({ createdAt: { $gte: last24h } }),
      Notification.countDocuments({ createdAt: { $gte: last24h }, emailFailureReason: { $exists: true, $ne: null } }),
      Notification.countDocuments({ deliveryChannels: 'email', emailStatus: 'pending' }),
      AIUsageRecord.countDocuments({ createdAt: { $gte: last24h } }),
      AIUsageRecord.countDocuments({ createdAt: { $gte: last24h }, status: { $ne: 'success' } }),
      PlatformAnnouncement.countDocuments({ status: 'scheduled' }),
      PlatformAnnouncement.countDocuments({ status: { $in: ['failed', 'partial_failure'] } }),
      GovernanceAuditLog.countDocuments({ createdAt: { $gte: last24h }, outcome: 'error' }),
      Notification.aggregate([
        { $match: { createdAt: { $gte: last24h }, emailFailureReason: { $exists: true, $nin: [null, ''] } } },
        { $group: { _id: '$emailFailureReason', count: { $sum: 1 }, maxAttempts: { $max: '$emailAttempts' } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
    ]);

    const failedEmailBreakdown = (failedEmailReasonsRaw || []).map((row) => ({
      reason: logger.redactSensitiveText(row._id || 'Unknown error').slice(0, 140),
      count: row.count || 0,
      maxAttempts: row.maxAttempts || 0,
    }));

    const emailErrorRatePct = notifs24h > 0 ? Number(((notifFailures24h / notifs24h) * 100).toFixed(1)) : 0;
    const aiErrorRatePct = aiTotal24h > 0 ? Number(((aiFailures24h / aiTotal24h) * 100).toFixed(1)) : 0;

    const checks = [
      {
        id: 'api',
        name: 'Express API Server',
        status: auditErrors24h > 25 ? 'degraded' : 'healthy',
        mode: 'verified_live',
        detail: `Uptime ${Math.floor(process.uptime())}s (${process.env.NODE_ENV || 'development'}), ${auditErrors24h} admin action errors (24h)`,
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
        status: notifFailures24h > 25 || emailErrorRatePct > 20 ? 'degraded' : 'healthy',
        mode: 'verified_live',
        detail: `${notifs24h} dispatched (24h), ${notifFailures24h} email errors (${emailErrorRatePct}%), ${pendingEmailQueue} queued`,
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
          : platformAiCfg?.validationStatus === 'invalid' || aiErrorRatePct > 50
          ? 'degraded'
          : 'healthy',
        mode: aiConfigured ? (platformAiCfg?.validationStatus === 'valid' ? 'verified_live' : 'last_known') : 'not_configured',
        detail: aiConfigured
          ? `${platformAiCfg?.provider || 'gemini'} (${platformAiCfg?.model || 'gemini-2.5-flash'}), ${aiFailures24h}/${aiTotal24h} errors (${aiErrorRatePct}%)`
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
        status:
          process.env.DISABLE_CRONS === 'true'
            ? 'not_configured'
            : failedAnnouncementsCount > 0
            ? 'degraded'
            : 'healthy',
        mode: 'verified_live',
        detail:
          process.env.DISABLE_CRONS === 'true'
            ? 'Disabled by DISABLE_CRONS=true'
            : `Workers active · ${scheduledPendingCount} scheduled, ${failedAnnouncementsCount} failed announcements`,
      },
    ];

    const runtimeMetrics = getRuntimeRequestMetrics();
    const databaseTelemetry = connectDB.getDatabaseTelemetry ? connectDB.getDatabaseTelemetry() : null;
    const backgroundJobs = getJobTelemetry();

    const activeAlerts = [];
    if (dbStatus !== 'healthy') {
      activeAlerts.push({
        id: 'db_unhealthy',
        severity: 'SEV-1',
        title: 'Primary MongoDB Connectivity Degraded',
        detail: `Database status=${dbStatus} (readyState=${mongoose.connection.readyState})`,
        runbookRef: 'INCIDENT_RESPONSE_RUNBOOK.md#1-database-outage',
      });
    }
    if (runtimeMetrics.serverErrors5xx >= 10) {
      activeAlerts.push({
        id: 'api_5xx_spike',
        severity: 'SEV-1',
        title: 'Elevated Backend 5xx Exception Volume',
        detail: `${runtimeMetrics.serverErrors5xx} server errors recorded in current runtime process`,
        runbookRef: 'INCIDENT_RESPONSE_RUNBOOK.md#7-unexpected-error-spikes',
      });
    }
    if (emailErrorRatePct > 20 && notifFailures24h >= 5) {
      activeAlerts.push({
        id: 'email_failure_rate',
        severity: 'SEV-2',
        title: 'Notification Email Failure Rate Exceeded 20%',
        detail: `${notifFailures24h}/${notifs24h} failures (${emailErrorRatePct}%) over last 24h`,
        runbookRef: 'INCIDENT_RESPONSE_RUNBOOK.md#4-email-provider-failure',
      });
    }
    const problemJobs = backgroundJobs.filter((j) => j.status === 'error' || j.isStuck);
    if (problemJobs.length > 0) {
      activeAlerts.push({
        id: 'background_worker_degraded',
        severity: 'SEV-2',
        title: 'Background Worker Failure or Stall Detected',
        detail: `${problemJobs.map((j) => `${j.name} (${j.isStuck ? 'stuck' : 'error'})`).join(', ')}`,
        runbookRef: 'INCIDENT_RESPONSE_RUNBOOK.md#2-backend-outage',
      });
    }
    if (aiConfigured && aiErrorRatePct > 50 && aiTotal24h >= 5) {
      activeAlerts.push({
        id: 'ai_provider_degraded',
        severity: 'SEV-2',
        title: 'AI Provider Error Rate Elevated',
        detail: `${aiFailures24h}/${aiTotal24h} failures (${aiErrorRatePct}%) in 24h`,
        runbookRef: 'INCIDENT_RESPONSE_RUNBOOK.md#5-ai-provider-outage',
      });
    }

    activeAlerts.forEach(emitAlertWithCooldown);

    res.json({
      checkedAt: new Date().toISOString(),
      overallStatus: checks.some((c) => c.status === 'degraded' || c.status === 'disconnected' || c.status === 'unavailable')
        ? 'degraded'
        : 'healthy',
      errorRates: {
        notificationErrorRatePct24h: emailErrorRatePct,
        aiErrorRatePct24h: aiErrorRatePct,
        adminActionErrors24h: auditErrors24h,
      },
      externalMonitoring: {
        configured: Boolean(process.env.SENTRY_DSN || process.env.PROMETHEUS_ENDPOINT),
        status: process.env.SENTRY_DSN || process.env.PROMETHEUS_ENDPOINT ? 'healthy' : 'not_configured',
        requirements: 'Set SENTRY_DSN or external uptime/Prometheus exporter to stream multi-region latency and APM traces.',
      },
      activeAlerts,
      failedEmailBreakdown,
      runtimeMetrics,
      databaseTelemetry,
      backgroundJobs,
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
    const deptRegex =
      req.governance.role === 'department_admin' && req.governance.user?.department
        ? new RegExp(`^${String(req.governance.user.department).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
        : null;

    if (allow('view_users')) {
      const userFilter = {
        deletedAt: null,
        $or: [{ full_name: rx }, { username: rx }, { email: rx }, { registrationNumber: rx }, { department: rx }],
      };
      if (deptRegex) userFilter.department = deptRegex;
      tasks.users = User.find(userFilter)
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
      const eventFilter = { $or: [{ title: rx }, { eventType: rx }, { venue: rx }] };
      if (deptRegex) eventFilter.department = deptRegex;
      tasks.events = Event.find(eventFilter)
        .limit(6)
        .select('title eventType status startDate venue department')
        .lean();
    }
    if (allow('publish_opportunities') || allow('manage_placement_drives')) {
      tasks.opportunities = Job.find({ $or: [{ title: rx }, { 'company.name': rx }, { location: rx }] })
        .limit(6)
        .select('title company.name jobType status location')
        .lean();
    }
    if (allow('approve_resources') || allow('moderate_content')) {
      const noteFilter = { $or: [{ title: rx }, { subject: rx }, { branch: rx }] };
      if (deptRegex) noteFilter.branch = deptRegex;
      tasks.notes = Note.find(noteFilter)
        .limit(6)
        .select('title subject branch moderationStatus created_at')
        .lean();
      tasks.resources = LearningResource.find({ $or: [{ title: rx }, { technology: rx }, { topic: rx }] })
        .limit(6)
        .select('title technology topic status createdAt')
        .lean();
    }
    if (allow('moderate_reports')) {
      tasks.reports = GovernanceReport.find({ $or: [{ reason: rx }, { targetTitle: rx }, { category: rx }] })
        .limit(6)
        .select('category targetType targetTitle status priority createdAt')
        .lean();
    }
    if (allow('send_announcements')) {
      tasks.announcements = PlatformAnnouncement.find({ $or: [{ title: rx }, { message: rx }, { category: rx }] })
        .limit(6)
        .select('title category priority status sentAt createdAt')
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
    const registeredFromRaw = String(req.query.registeredFrom || '').trim();
    const registeredToRaw = String(req.query.registeredTo || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const andClauses = [{ deletedAt: null }];

    if (q) {
      const rx = buildSafeRegex(q, 'i');
      andClauses.push({
        $or: [
          { full_name: rx },
          { username: rx },
          { email: rx },
          { registrationNumber: rx },
          { governanceRole: rx },
        ],
      });
    }
    if (req.governance.role === 'department_admin') {
      andClauses.push({ department: req.governance.user.department || '__UNASSIGNED_DEPT__' });
    } else if (department && department !== 'all') {
      andClauses.push({ department });
    }
    if (req.governance.role === 'college_admin') {
      if (req.governance.user?.institutionId) {
        andClauses.push({ institutionId: req.governance.user.institutionId });
      } else {
        andClauses.push({ $or: [{ institutionId: null }, { institutionId: { $exists: false } }] });
      }
    } else if (req.query.institutionId && mongoose.Types.ObjectId.isValid(req.query.institutionId)) {
      andClauses.push({ institutionId: req.query.institutionId });
    }
    if (academicYear && academicYear !== 'all') {
      andClauses.push({ academicYear });
    }
    if (status === 'suspended') {
      andClauses.push({ banned: true });
    } else if (status === 'active') {
      andClauses.push({ banned: false });
    }

    if (verification === 'verified') {
      andClauses.push({
        $or: [{ institutionVerified: true }, { isEmailVerified: true }, { is_verified_host: true }],
      });
    } else if (verification === 'pending') {
      andClauses.push({
        $or: [
          { host_verification_status: 'pending' },
          { 'recruiterProfile.verificationStatus': 'pending' },
          { institutionVerified: false, isEmailVerified: false },
        ],
      });
    }

    if (governanceRoleFilter && governanceRoleFilter !== 'all') {
      andClauses.push({ governanceRole: governanceRoleFilter });
    }

    if (registeredFromRaw || registeredToRaw) {
      const createdRange = {};
      if (registeredFromRaw) {
        const fromDate = new Date(registeredFromRaw);
        if (!Number.isNaN(fromDate.getTime())) createdRange.$gte = fromDate;
      }
      if (registeredToRaw) {
        const toDate = new Date(registeredToRaw);
        if (!Number.isNaN(toDate.getTime())) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(registeredToRaw)) {
            toDate.setUTCHours(23, 59, 59, 999);
          }
          createdRange.$lte = toDate;
        }
      }
      if (Object.keys(createdRange).length > 0) {
        andClauses.push({ created_at: createdRange });
      }
    }

    const filter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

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
        'full_name username email role adminRole governanceRole customPermissions department degree graduation_year academicYear batch section registrationNumber university location isEmailVerified institutionVerified institutionVerifiedAt accountVerifiedAt is_verified_host host_verification_status can_host_classrooms banned suspendedAt suspensionReason quizBanned teamHuntBanned community_muted community_suspended lastActiveAt created_at updatedAt'
      )
      .lean();
    if (!target) return res.status(404).json({ message: 'User not found' });
    if (!checkInstitutionScope(req.governance, target.institutionId)) {
      return res.status(403).json({ message: 'Access restricted to your assigned institution.' });
    }
    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Access restricted to your assigned department.' });
    }

    const [auditHistory, recentNotesCount, recentPostsCount, eventsHostedCount, studyGroupsCount, recentNotes] =
      await Promise.all([
        GovernanceAuditLog.find({ targetType: 'user', targetId: String(target._id) })
          .sort({ createdAt: -1 })
          .limit(20)
          .select('-ipAddress -userAgent')
          .lean(),
        Note.countDocuments({ user_id: target._id }),
        CommunityPost.countDocuments({ user_id: target._id }),
        Event.countDocuments({ hostedBy: target._id }),
        StudyGroup.countDocuments({
          memberships: { $elemMatch: { user: target._id, status: 'active' } },
        }),
        Note.find({ user_id: target._id })
          .sort({ created_at: -1 })
          .limit(5)
          .select('title subject moderationStatus created_at')
          .lean(),
      ]);

    res.json({
      user: {
        ...target,
        resolvedGovernanceRole: resolveGovernanceRole(target),
      },
      activitySummary: {
        sharedNotesCount: recentNotesCount,
        communityPostsCount: recentPostsCount,
        eventsHostedCount,
        studyGroupsCount,
        recentNotes,
        lastActiveAt: target.lastActiveAt || null,
      },
      auditHistory,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to inspect user account', error: err.message });
  }
});

router.patch('/users/:id/profile', requirePermission('manage_users'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });
    if (!checkInstitutionScope(req.governance, target.institutionId)) {
      return res.status(403).json({ message: 'College admins can only edit profiles within their assigned institution.' });
    }
    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Department admins can only edit profiles in their own department.' });
    }

    const allowedStringFields = {
      full_name: 120,
      department: 80,
      academicYear: 40,
      batch: 40,
      section: 24,
      registrationNumber: 40,
      degree: 80,
      university: 120,
    };

    const before = {};
    const after = {};
    const b = req.body || {};

    for (const [field, maxLen] of Object.entries(allowedStringFields)) {
      if (b[field] !== undefined) {
        if (typeof b[field] !== 'string') {
          return res.status(400).json({ message: `${field} must be a string.` });
        }
        const cleaned = b[field].trim().slice(0, maxLen);
        if (
          field === 'department' &&
          req.governance.role === 'department_admin' &&
          cleaned !== (req.governance.user.department || '')
        ) {
          return res.status(403).json({ message: 'Department admins cannot transfer accounts out of their department.' });
        }
        before[field] = target[field] || '';
        target[field] = cleaned;
        after[field] = cleaned;
      }
    }

    if (b.graduation_year !== undefined && b.graduation_year !== null && b.graduation_year !== '') {
      const yr = Number(b.graduation_year);
      if (!Number.isInteger(yr) || yr < 1950 || yr > 2100) {
        return res.status(400).json({ message: 'graduation_year must be a valid integer between 1950 and 2100.' });
      }
      before.graduation_year = target.graduation_year || null;
      target.graduation_year = yr;
      after.graduation_year = yr;
    }

    if (Object.keys(after).length === 0) {
      return res.status(400).json({ message: 'No permitted administrative profile fields provided.' });
    }

    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'user_profile_updated',
      category: 'user',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: { before, after },
      req,
    });

    res.json({
      updated: true,
      user: {
        _id: target._id,
        full_name: target.full_name,
        email: target.email,
        department: target.department,
        academicYear: target.academicYear,
        batch: target.batch,
        section: target.section,
        registrationNumber: target.registrationNumber,
        degree: target.degree,
        university: target.university,
        graduation_year: target.graduation_year,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update administrative profile fields', error: err.message });
  }
});

router.post('/users/:id/verify', requirePermission('verify_profiles'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });
    if (!checkInstitutionScope(req.governance, target.institutionId)) {
      return res.status(403).json({ message: 'College admins can only verify students within their assigned institution.' });
    }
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
    if (!checkInstitutionScope(req.governance, target.institutionId)) {
      return res.status(403).json({ message: 'College admins can only manage users within their assigned institution.' });
    }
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
    if (!checkInstitutionScope(req.governance, target.institutionId)) {
      return res.status(403).json({ message: 'College admins can only reactivate users within their assigned institution.' });
    }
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
    if (!checkInstitutionScope(req.governance, target.institutionId)) {
      return res.status(403).json({ message: 'College admins can only modify capabilities within their assigned institution.' });
    }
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

// Account Deletion Request Administration (Phase 9F)
router.get('/deletion-requests', requirePermission('manage_users'), async (req, res) => {
  try {
    const status = String(req.query.status || 'pending');
    const filter = {};
    if (status === 'all') {
      filter.deletionRequestStatus = { $in: ['pending', 'cancelled', 'completed'] };
    } else {
      filter.deletionRequestStatus = status;
    }
    if (req.governance.role === 'department_admin') {
      filter.department = req.governance.user.department || '__none__';
    }

    const requests = await User.find(filter)
      .sort({ deletionRequestedAt: -1 })
      .limit(50)
      .select(
        'full_name username email department academicYear deletionRequestStatus deletionRequestedAt deletionScheduledFor deletionRequestReason deletionProcessedAt deletedAt'
      )
      .lean();

    res.json({ requests, total: requests.length });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load account deletion requests', error: err.message });
  }
});

router.post('/deletion-requests/:userId/process', requirePermission('manage_users'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const { decision, note = '' } = req.body || {};
    if (!['approve_anonymize', 'reject'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be approve_anonymize or reject.' });
    }
    if (String(req.params.userId) === String(req.governance.userId)) {
      return res.status(400).json({ message: 'Administrators cannot process their own deletion request here.' });
    }

    const target = await User.findById(req.params.userId);
    if (!target) return res.status(404).json({ message: 'User not found' });

    if (!checkDepartmentScope(req.governance, target.department)) {
      return res.status(403).json({ message: 'Department admins can only process requests within their own department.' });
    }
    if (target.deletionRequestStatus !== 'pending') {
      return res.status(400).json({ message: 'Only pending deletion requests can be processed.' });
    }

    if (decision === 'approve_anonymize') {
      const now = new Date();
      target.deletedAt = now;
      target.deactivatedAt = null;
      target.deletionRequestStatus = 'completed';
      target.deletionProcessedBy = req.governance.userId;
      target.deletionProcessedAt = now;
      target.username = `DeletedUser_${target._id}`;
      target.full_name = 'Deleted User';
      target.bio = '';
      target.location = '';
      target.avatar_url = null;
      target.email = `${target._id}@deleted.local`;
      target.pendingEmail = null;
      target.authProvider = 'deleted';
      target.password = null;
      target.googleId = null;
      target.githubId = null;
      target.linkedinId = null;
      target.skills = [];
      target.refreshToken = null;
      await target.save();

      await UserSession.updateMany(
        { userId: target._id, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: now } }
      );
      await AuthEvent.create({
        userId: target._id,
        eventType: 'account_deleted',
        ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
        userAgent: req.headers['user-agent'],
        metadata: { processedBy: req.governance.userId, note: String(note || '').slice(0, 300) },
      }).catch(() => {});

      await recordAuditLog({
        actorId: req.governance.userId,
        actorEmail: req.governance.user.email,
        actorRole: req.governance.role,
        action: 'account_deletion_processed',
        category: 'user',
        targetType: 'user',
        targetId: String(target._id),
        targetLabel: `Anonymized ${target.username}`,
        metadata: { note: String(note || '').slice(0, 300) },
        req,
      });
    } else {
      target.deletionRequestStatus = 'cancelled';
      target.deletionScheduledFor = null;
      target.deletionProcessedBy = req.governance.userId;
      target.deletionProcessedAt = new Date();
      await target.save();

      await recordAuditLog({
        actorId: req.governance.userId,
        actorEmail: req.governance.user.email,
        actorRole: req.governance.role,
        action: 'account_deletion_rejected',
        category: 'user',
        targetType: 'user',
        targetId: String(target._id),
        targetLabel: target.email,
        metadata: { note: String(note || '').slice(0, 300) },
        req,
      });
    }

    res.json({ processed: true, decision, userId: String(target._id) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to process account deletion request', error: err.message });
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
    actorPermissions: req.governance.permissions,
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
    const currentRoleRank = getRoleDefinition(currentRole).rank;
    if (req.governance.role !== 'super_admin' && currentRoleRank >= req.governance.rank) {
      await recordAuditLog({
        actorId: req.governance.userId,
        actorEmail: req.governance.user.email,
        actorRole: req.governance.role,
        action: 'role_assignment_blocked',
        category: 'rbac',
        targetType: 'user',
        targetId: String(target._id),
        targetLabel: target.email,
        metadata: { attemptedRole: governanceRole, currentRole, reason: 'Target administrator holds equal or higher authority rank.' },
        outcome: 'denied',
        req,
      });
      return res.status(403).json({ message: 'Cannot modify permissions of an administrator with equal or higher authority.' });
    }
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
    const currentRoleRank = getRoleDefinition(currentRole).rank;
    if (req.governance.role !== 'super_admin' && currentRoleRank >= req.governance.rank) {
      return res.status(403).json({ message: 'Cannot revoke access of an administrator with equal or higher authority.' });
    }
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

function checkContentDomainPermission(user, type) {
  if (!user) return false;
  if (resolveGovernanceRole(user) === 'super_admin') return true;
  if (type === 'note' || type === 'learning_resource') {
    return hasPermission(user, 'approve_resources') || hasPermission(user, 'moderate_content');
  }
  if (type === 'community_post') {
    return hasPermission(user, 'moderate_discussions') || hasPermission(user, 'moderate_content');
  }
  if (type === 'event') {
    return hasPermission(user, 'manage_events') || hasPermission(user, 'moderate_content');
  }
  if (type === 'opportunity') {
    return hasPermission(user, 'publish_opportunities') || hasPermission(user, 'moderate_content');
  }
  if (type === 'interview_experience') {
    return hasPermission(user, 'moderate_content') || hasPermission(user, 'publish_opportunities');
  }
  return false;
}

async function loadSafeTargetPreview(targetType, targetId) {
  try {
    if (!targetType || !targetId) return null;
    if (targetType === 'user' && mongoose.Types.ObjectId.isValid(targetId)) {
      const u = await User.findById(targetId)
        .select('full_name username email department academicYear institutionVerified banned host_verification_status')
        .lean();
      return u ? { kind: 'user', title: u.full_name || u.username || u.email, subtitle: `${u.department || 'Unassigned'} • ${u.banned ? 'Suspended' : 'Active'}`, status: u.banned ? 'suspended' : 'active', department: u.department || '', _id: u._id } : null;
    }
    if (targetType === 'note' && mongoose.Types.ObjectId.isValid(targetId)) {
      const n = await Note.findById(targetId).select('title subject branch moderationStatus moderationNote created_at user_id').populate('user_id', 'full_name department').lean();
      return n ? { kind: 'note', title: n.title, subtitle: n.subject || n.branch || 'Shared Note', status: n.moderationStatus || 'approved', author: n.user_id?.full_name || 'Student', department: n.user_id?.department || '', _id: n._id } : null;
    }
    if (targetType === 'learning_resource' && mongoose.Types.ObjectId.isValid(targetId)) {
      const r = await LearningResource.findById(targetId).select('title technology topic type status createdAt submitter').populate('submitter', 'full_name').lean();
      return r ? { kind: 'learning_resource', title: r.title, subtitle: `${r.technology || ''} • ${r.topic || ''}`, status: String(r.status || 'PENDING').toLowerCase(), author: r.submitter?.full_name || 'Contributor', _id: r._id } : null;
    }
    if (targetType === 'community_post' && mongoose.Types.ObjectId.isValid(targetId)) {
      const p = await CommunityPost.findById(targetId).select('title content postType status createdAt user_id').populate('user_id', 'full_name department').lean();
      return p ? { kind: 'community_post', title: p.title || p.content?.slice(0, 90) || 'Community Post', excerpt: String(p.content || '').slice(0, 240), status: p.status, author: p.user_id?.full_name || 'Student', department: p.user_id?.department || '', _id: p._id } : null;
    }
    if (targetType === 'event' && mongoose.Types.ObjectId.isValid(targetId)) {
      const e = await Event.findById(targetId).select('title eventType status startDate venue department hostName').lean();
      return e ? { kind: 'event', title: e.title, subtitle: `${e.eventType} • ${e.venue || 'Campus'}`, status: e.status, author: e.hostName || 'Organizer', department: e.department || '', _id: e._id } : null;
    }
    if (targetType === 'opportunity' && mongoose.Types.ObjectId.isValid(targetId)) {
      const j = await Job.findById(targetId).select('title company.name jobType location department status').lean();
      return j ? { kind: 'opportunity', title: j.title, subtitle: `${j.company?.name || 'Employer'} • ${j.jobType || ''}`, status: j.status, author: j.company?.name || 'Employer', department: j.department || '', _id: j._id } : null;
    }
    if (targetType === 'interview_experience' && mongoose.Types.ObjectId.isValid(targetId)) {
      const exp = await InterviewExperience.findById(targetId).select('title companyName role status isAnonymous author').populate('author', 'full_name').lean();
      return exp ? { kind: 'interview_experience', title: exp.title, subtitle: `${exp.companyName || ''} • ${exp.role || ''}`, status: exp.status, author: exp.isAnonymous ? 'Anonymous' : exp.author?.full_name || 'Student', _id: exp._id } : null;
    }
  } catch {
    return null;
  }
  return null;
}

router.get('/content', requireAnyPermission('approve_resources', 'moderate_content', 'moderate_discussions', 'manage_events', 'publish_opportunities'), async (req, res) => {
  try {
    const type = String(req.query.type || 'all');
    const status = String(req.query.status || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const rx = q ? buildSafeRegex(q, 'i') : null;

    if (type !== 'all' && !checkContentDomainPermission(req.governance.user, type)) {
      return res.status(403).json({ message: `Permission required to review ${type.replace('_', ' ')} items.` });
    }

    const items = [];

    if ((type === 'all' || type === 'note') && checkContentDomainPermission(req.governance.user, 'note')) {
      const f = {};
      if (status !== 'all') f.moderationStatus = status;
      if (rx) f.$or = [{ title: rx }, { subject: rx }];
      const docs = await Note.find(f).sort({ created_at: -1 }).limit(40).populate('user_id', 'full_name email department').lean();
      docs.forEach((d) => {
        if (!checkDepartmentScope(req.governance, d.user_id?.department)) return;
        items.push({
          _id: d._id,
          contentType: 'note',
          title: d.title,
          subtitle: d.subject || d.branch || 'Shared Note',
          status: d.moderationStatus || 'approved',
          author: d.user_id?.full_name || d.user_id?.email || 'Student',
          createdAt: d.created_at,
          moderationNote: d.moderationNote || '',
        });
      });
    }

    if ((type === 'all' || type === 'learning_resource') && checkContentDomainPermission(req.governance.user, 'learning_resource')) {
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
      const docs = await LearningResource.find(f).sort({ createdAt: -1 }).limit(40).populate('submitter', 'full_name email').lean();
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

    if ((type === 'all' || type === 'community_post') && checkContentDomainPermission(req.governance.user, 'community_post')) {
      const statusMap = {
        pending: 'pending_review',
        approved: 'active',
        removed: 'deleted',
        flagged: 'hidden',
      };
      const f = {};
      if (status !== 'all' && statusMap[status]) f.status = statusMap[status];
      if (rx) f.$or = [{ title: rx }, { content: rx }];
      const docs = await CommunityPost.find(f).sort({ createdAt: -1 }).limit(40).populate('user_id', 'full_name email department').lean();
      docs.forEach((d) => {
        if (!checkDepartmentScope(req.governance, d.user_id?.department)) return;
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
        });
      });
    }

    if ((type === 'all' || type === 'event') && checkContentDomainPermission(req.governance.user, 'event')) {
      const statusMap = { pending: 'pending_approval', approved: 'approved', rejected: 'rejected', removed: 'cancelled' };
      const f = {};
      if (status !== 'all' && statusMap[status]) f.status = statusMap[status];
      if (rx) f.$or = [{ title: rx }, { eventType: rx }];
      const docs = await Event.find(f).sort({ createdAt: -1 }).limit(40).lean();
      docs.forEach((d) => {
        if (!checkDepartmentScope(req.governance, d.department)) return;
        items.push({
          _id: d._id,
          contentType: 'event',
          title: d.title,
          subtitle: d.eventType,
          status: d.status === 'pending_approval' ? 'pending' : d.status === 'cancelled' ? 'removed' : d.status,
          author: d.hostName || 'Organizer',
          createdAt: d.createdAt,
        });
      });
    }

    if ((type === 'all' || type === 'opportunity') && checkContentDomainPermission(req.governance.user, 'opportunity')) {
      const statusMap = { pending: 'under_review', approved: 'published', removed: 'closed', archived: 'paused' };
      const f = {};
      if (status !== 'all' && statusMap[status]) f.status = statusMap[status];
      if (rx) f.$or = [{ title: rx }, { 'company.name': rx }];
      const docs = await Job.find(f).sort({ createdAt: -1 }).limit(40).lean();
      docs.forEach((d) => {
        if (!checkDepartmentScope(req.governance, d.department)) return;
        items.push({
          _id: d._id,
          contentType: 'opportunity',
          title: d.title,
          subtitle: d.company?.name || d.jobType,
          status: d.status === 'published' ? 'approved' : d.status === 'under_review' ? 'pending' : d.status,
          author: d.company?.name || 'Employer',
          createdAt: d.createdAt,
        });
      });
    }

    if ((type === 'all' || type === 'interview_experience') && checkContentDomainPermission(req.governance.user, 'interview_experience')) {
      const f = {};
      if (status !== 'all' && ['pending', 'approved', 'rejected', 'removed'].includes(status)) f.status = status;
      if (rx) f.$or = [{ title: rx }, { companyName: rx }];
      const docs = await InterviewExperience.find(f).sort({ createdAt: -1 }).limit(40).populate('author', 'full_name').lean();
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
    const total = items.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const sliced = items.slice((page - 1) * limit, page * limit);
    res.json({ items: sliced, total, page, pages });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load content queue', error: err.message });
  }
});

router.get(
  '/content/:type/:id',
  requireAnyPermission('approve_resources', 'moderate_content', 'moderate_discussions', 'manage_events', 'publish_opportunities'),
  async (req, res) => {
    try {
      const { type, id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid content ID.' });
      }
      if (!checkContentDomainPermission(req.governance.user, type)) {
        return res.status(403).json({ message: `Permission denied to inspect ${type.replace('_', ' ')} items.` });
      }

      const preview = await loadSafeTargetPreview(type, id);
      if (!preview) return res.status(404).json({ message: 'Content item not found.' });
      if (!checkDepartmentScope(req.governance, preview.department)) {
        return res.status(403).json({ message: 'Content item is outside your assigned department scope.' });
      }

      const [reportsCount, auditHistory] = await Promise.all([
        GovernanceReport.countDocuments({ targetType: type, targetId: String(id) }),
        GovernanceAuditLog.find({ targetId: String(id), category: { $in: ['content', 'report'] } })
          .sort({ createdAt: -1 })
          .limit(20)
          .select('-ipAddress -userAgent')
          .lean(),
      ]);

      res.json({ item: preview, reportsCount, auditHistory });
    } catch (err) {
      res.status(500).json({ message: 'Failed to load content review details', error: err.message });
    }
  }
);

router.post(
  '/content/:type/:id/moderate',
  requireAnyPermission('approve_resources', 'moderate_content', 'moderate_discussions', 'manage_events', 'publish_opportunities'),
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
      if (!checkContentDomainPermission(req.governance.user, type)) {
        return res.status(403).json({ message: `Insufficient permission to moderate ${type.replace('_', ' ')} items.` });
      }

      const existingPreview = await loadSafeTargetPreview(type, id);
      if (!existingPreview) return res.status(404).json({ message: 'Content item not found' });
      if (!checkDepartmentScope(req.governance, existingPreview.department)) {
        return res.status(403).json({ message: 'Cannot moderate content outside your assigned department scope.' });
      }

      let updatedTitle = '';
      let targetAuthorId = null;
      let previousStatus = existingPreview.status || '';
      let nextStatus = '';

      if (type === 'note') {
        const currentNote = await Note.findById(id).select('user_id title moderationStatus').lean();
        if (!currentNote) return res.status(404).json({ message: 'Note not found' });
        if (['approve', 'restore'].includes(action) && String(currentNote.user_id) === req.governance.userId && req.governance.role !== 'super_admin') {
          return res.status(403).json({ message: 'Moderators cannot approve or restore their own submission.' });
        }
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
        updatedTitle = note.title;
        targetAuthorId = note.user_id;
      } else if (type === 'learning_resource') {
        const currentRes = await LearningResource.findById(id).select('submitter status title').lean();
        if (!currentRes) return res.status(404).json({ message: 'Learning resource not found' });
        if (['approve', 'restore'].includes(action) && String(currentRes.submitter) === req.governance.userId && req.governance.role !== 'super_admin') {
          return res.status(403).json({ message: 'Moderators cannot approve or restore their own submission.' });
        }
        const statusMap = { approve: 'ACTIVE', restore: 'ACTIVE', reject: 'REMOVED', flag: 'UNAVAILABLE', remove: 'REMOVED', archive: 'ARCHIVED' };
        nextStatus = statusMap[action];
        const resource = await LearningResource.findByIdAndUpdate(id, { status: nextStatus }, { returnDocument: 'after' });
        updatedTitle = resource.title;
        targetAuthorId = resource.submitter;
      } else if (type === 'community_post') {
        const currentPost = await CommunityPost.findById(id).select('user_id status title').lean();
        if (!currentPost) return res.status(404).json({ message: 'Community post not found' });
        if (['approve', 'restore'].includes(action) && String(currentPost.user_id) === req.governance.userId && req.governance.role !== 'super_admin') {
          return res.status(403).json({ message: 'Moderators cannot approve or restore their own post.' });
        }
        const statusMap = { approve: 'active', restore: 'active', reject: 'hidden', flag: 'hidden', remove: 'deleted', archive: 'hidden' };
        nextStatus = statusMap[action];
        const post = await CommunityPost.findByIdAndUpdate(
          id,
          { status: nextStatus, auto_flag_reason: reason ? String(reason).slice(0, 200) : null },
          { returnDocument: 'after' }
        );
        updatedTitle = post.title || 'Community post';
        targetAuthorId = post.user_id;
      } else if (type === 'event') {
        const currentEv = await Event.findById(id).select('hostedBy status title').lean();
        if (!currentEv) return res.status(404).json({ message: 'Event not found' });
        if (['approve', 'restore'].includes(action) && String(currentEv.hostedBy) === req.governance.userId && req.governance.role !== 'super_admin') {
          return res.status(403).json({ message: 'Moderators cannot approve or restore their own event.' });
        }
        const statusMap = { approve: 'approved', restore: 'approved', reject: 'rejected', flag: 'pending_approval', remove: 'cancelled', archive: 'cancelled' };
        nextStatus = statusMap[action];
        const ev = await Event.findByIdAndUpdate(id, { status: nextStatus }, { returnDocument: 'after' });
        updatedTitle = ev.title;
        targetAuthorId = ev.hostedBy;
      } else if (type === 'opportunity') {
        const currentJob = await Job.findById(id).select('postedBy status title').lean();
        if (!currentJob) return res.status(404).json({ message: 'Opportunity not found' });
        if (['approve', 'restore'].includes(action) && String(currentJob.postedBy) === req.governance.userId && req.governance.role !== 'super_admin') {
          return res.status(403).json({ message: 'Moderators cannot approve or restore their own opportunity.' });
        }
        const statusMap = { approve: 'published', restore: 'published', reject: 'closed', flag: 'under_review', remove: 'closed', archive: 'paused' };
        nextStatus = statusMap[action];
        const job = await Job.findByIdAndUpdate(id, { status: nextStatus }, { returnDocument: 'after' });
        updatedTitle = job.title;
        targetAuthorId = job.postedBy;
      } else if (type === 'interview_experience') {
        const currentExp = await InterviewExperience.findById(id).select('author status title').lean();
        if (!currentExp) return res.status(404).json({ message: 'Interview experience not found' });
        if (['approve', 'restore'].includes(action) && String(currentExp.author) === req.governance.userId && req.governance.role !== 'super_admin') {
          return res.status(403).json({ message: 'Moderators cannot approve or restore their own experience.' });
        }
        const statusMap = { approve: 'approved', restore: 'approved', reject: 'rejected', flag: 'pending', remove: 'removed', archive: 'removed' };
        nextStatus = statusMap[action];
        const exp = await InterviewExperience.findByIdAndUpdate(
          id,
          { status: nextStatus, moderationNotes: String(internalNote || reason).trim() },
          { returnDocument: 'after' }
        );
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
        metadata: { previousStatus, nextStatus, reason, internalNote },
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

      res.json({ moderated: true, contentType: type, id, action, previousStatus, status: nextStatus });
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
    const targetType = String(req.query.targetType || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const sort = ['newest', 'oldest', 'priority'].includes(req.query.sort) ? req.query.sort : 'newest';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const filter = {};
    if (status !== 'all') filter.status = status;
    if (category !== 'all') filter.category = category;
    if (priority !== 'all') filter.priority = priority;
    if (targetType !== 'all') filter.targetType = targetType;
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [{ reason: rx }, { details: rx }, { targetTitle: rx }, { targetId: rx }, { category: rx }];
    }

    const govReports = await GovernanceReport.find(filter)
      .sort({ createdAt: sort === 'oldest' ? 1 : -1 })
      .limit(120)
      .populate('reporterId', 'full_name username department')
      .populate('assignedModeratorId', 'full_name username governanceRole')
      .populate('targetUserId', 'full_name username department')
      .lean();

    const canSeeReporter = ['super_admin', 'platform_admin'].includes(req.governance.role);

    const formatted = [];
    for (const r of govReports) {
      if (r.targetUserId?.department && !checkDepartmentScope(req.governance, r.targetUserId.department)) {
        continue;
      }
      formatted.push({
        ...r,
        source: 'governance',
        reporter: maskReporter(r.reporterId, canSeeReporter),
        reporterId: undefined,
      });
    }

    if ((status === 'all' || status === 'submitted') && category === 'all' && targetType === 'all') {
      const legacyFilter = { status: 'pending' };
      if (q) {
        const rx = buildSafeRegex(q, 'i');
        legacyFilter.$or = [{ reason: rx }, { content_type: rx }];
      }
      const legacy = await Report.find(legacyFilter)
        .sort({ created_at: sort === 'oldest' ? 1 : -1 })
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
          statusHistory: [],
          evidenceReferences: [],
          reporter: maskReporter(lr.reported_by, canSeeReporter),
          createdAt: lr.created_at,
        });
      });
    }

    const priorityWeight = { critical: 4, high: 3, medium: 2, low: 1 };
    formatted.sort((a, b) => {
      if (sort === 'priority') {
        const diff = (priorityWeight[b.priority] || 2) - (priorityWeight[a.priority] || 2);
        if (diff !== 0) return diff;
      }
      const tA = new Date(a.createdAt || 0).getTime();
      const tB = new Date(b.createdAt || 0).getTime();
      return sort === 'oldest' ? tA - tB : tB - tA;
    });

    const total = formatted.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const paged = formatted.slice((page - 1) * limit, page * limit);

    res.json({ reports: paged, total, page, pages });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load moderation queue', error: err.message });
  }
});

router.get('/reports/:id', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid report ID' });
    }
    const canSeeReporter = ['super_admin', 'platform_admin'].includes(req.governance.role);

    const report = await GovernanceReport.findById(req.params.id)
      .populate('reporterId', 'full_name username department')
      .populate('assignedModeratorId', 'full_name username governanceRole')
      .populate('resolvedBy', 'full_name username governanceRole')
      .populate('targetUserId', 'full_name username email department banned')
      .lean();

    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }
    if (report.targetUserId?.department && !checkDepartmentScope(req.governance, report.targetUserId.department)) {
      return res.status(403).json({ message: 'Report is outside your assigned department scope.' });
    }

    const [targetPreview, auditHistory] = await Promise.all([
      loadSafeTargetPreview(report.targetType, report.targetId),
      GovernanceAuditLog.find({ targetId: String(report._id), category: 'report' })
        .sort({ createdAt: -1 })
        .limit(20)
        .select('-ipAddress -userAgent')
        .lean(),
    ]);

    res.json({
      report: {
        ...report,
        reporter: maskReporter(report.reporterId, canSeeReporter),
        reporterId: undefined,
      },
      targetPreview,
      auditHistory,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to inspect report details', error: err.message });
  }
});

router.patch('/reports/:id/lifecycle', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid report ID' });
    }
    const { status, priority, assignedModeratorId, internalNote, resolutionSummary, resolutionAction, escalate } = req.body || {};

    let report = await GovernanceReport.findById(req.params.id);
    if (!report) {
      const legacy = await Report.findById(req.params.id);
      if (!legacy) return res.status(404).json({ message: 'Report not found' });
      legacy.status = status === 'dismissed' ? 'dismissed' : 'reviewed';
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
    let actionLabel = 'report_lifecycle_updated';

    if (escalate === true) {
      report.priority = report.priority === 'critical' ? 'critical' : 'high';
      if (!status && report.status !== 'resolved' && report.status !== 'dismissed') {
        report.status = 'action_required';
      }
      actionLabel = 'report_escalated';
    }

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
    if (resolutionAction !== undefined) {
      report.resolutionAction = String(resolutionAction).trim().slice(0, 120);
    }

    report.statusHistory.push({
      fromStatus: beforeStatus,
      toStatus: report.status,
      action: actionLabel,
      reason: String(resolutionSummary || '').trim().slice(0, 1500),
      internalNote: String(internalNote || '').trim().slice(0, 1500),
      actorId: req.governance.userId,
      actorName: req.governance.user.full_name || req.governance.user.username || 'Moderator',
      actorRole: req.governance.role,
    });

    await report.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: actionLabel,
      category: 'report',
      targetType: report.targetType,
      targetId: String(report._id),
      targetLabel: report.targetTitle || report.reason,
      metadata: { beforeStatus, afterStatus: report.status, priority: report.priority, escalate: Boolean(escalate) },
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

async function getOrCreateInstitutionalConfig(institutionId = null) {
  const validInstId = institutionId && mongoose.Types.ObjectId.isValid(institutionId) ? String(institutionId) : null;
  const configKey = validInstId ? `inst_${validInstId}` : 'default';
  let cfg = await InstitutionalConfig.findOne({ configKey });
  if (!cfg) {
    let defaultName = 'StudentHub Campus Network';
    let defaultCode = 'CAMPUS';
    let defaultDomain = '';
    if (validInstId) {
      const instDoc = await Institution.findById(validInstId).select('name domain').lean();
      if (instDoc) {
        defaultName = instDoc.name;
        defaultCode = instDoc.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() || 'CAMPUS';
        defaultDomain = instDoc.domain || '';
      }
    }
    cfg = await InstitutionalConfig.create({
      configKey,
      institutionId: validInstId,
      institutionName: defaultName,
      shortCode: defaultCode,
      domain: defaultDomain,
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

router.get('/institution', async (req, res) => {
  try {
    const requestedInst = req.query?.institutionId ? String(req.query.institutionId) : null;
    if (requestedInst && !mongoose.Types.ObjectId.isValid(requestedInst)) {
      return res.status(400).json({ message: 'Invalid institutionId' });
    }
    if (requestedInst && !checkInstitutionScope(req.governance, requestedInst)) {
      return res.status(403).json({ message: 'Access restricted to your assigned institution.' });
    }
    const effectiveInst =
      req.governance.role === 'college_admin' && req.governance.user?.institutionId
        ? String(req.governance.user.institutionId)
        : requestedInst;
    const cfg = await getOrCreateInstitutionalConfig(effectiveInst);
    res.json(cfg);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load institutional config', error: err.message });
  }
});

router.put('/institution', requirePermission('manage_institutions'), async (req, res) => {
  try {
    const requestedInst = req.body?.institutionId || req.query?.institutionId || null;
    if (requestedInst && !mongoose.Types.ObjectId.isValid(requestedInst)) {
      return res.status(400).json({ message: 'Invalid institutionId' });
    }
    if (requestedInst && !checkInstitutionScope(req.governance, requestedInst)) {
      return res.status(403).json({ message: 'College admins can only update their assigned institution config.' });
    }
    const effectiveInst =
      req.governance.role === 'college_admin' && req.governance.user?.institutionId
        ? String(req.governance.user.institutionId)
        : requestedInst;
    const cfg = await getOrCreateInstitutionalConfig(effectiveInst);
    const b = req.body || {};

    if (b.institutionName !== undefined) {
      if (typeof b.institutionName !== 'string' || !b.institutionName.trim()) {
        return res.status(400).json({ message: 'Institution name cannot be empty.' });
      }
      cfg.institutionName = b.institutionName.trim().slice(0, 140);
    }
    if (b.shortCode !== undefined) {
      if (typeof b.shortCode !== 'string' || !b.shortCode.trim()) {
        return res.status(400).json({ message: 'Short code cannot be empty.' });
      }
      cfg.shortCode = b.shortCode.trim().toUpperCase().slice(0, 20);
    }
    if (typeof b.domain === 'string') {
      cfg.domain = b.domain.trim().toLowerCase().slice(0, 120);
    }
    if (b.academicSystem !== undefined) {
      if (!['semester', 'trimester', 'quarter'].includes(b.academicSystem)) {
        return res.status(400).json({ message: 'academicSystem must be semester, trimester, or quarter.' });
      }
      cfg.academicSystem = b.academicSystem;
    }
    if (typeof b.currentAcademicYear === 'string') cfg.currentAcademicYear = b.currentAcademicYear.trim().slice(0, 40);
    if (typeof b.currentSemester === 'string') cfg.currentSemester = b.currentSemester.trim().slice(0, 40);

    if (Array.isArray(b.departments)) {
      const seen = new Set();
      const cleanedDepts = [];
      for (const d of b.departments) {
        const code = String(d?.code || '').trim().toUpperCase().slice(0, 24);
        const name = String(d?.name || '').trim().slice(0, 120);
        if (!code || !name) {
          return res.status(400).json({ message: 'Each department requires both code and name.' });
        }
        if (seen.has(code)) continue;
        seen.add(code);
        cleanedDepts.push({
          code,
          name,
          headName: String(d?.headName || '').trim().slice(0, 100),
          headUserId: d?.headUserId && mongoose.Types.ObjectId.isValid(d.headUserId) ? d.headUserId : null,
          active: d?.active !== false,
        });
      }
      cfg.departments = cleanedDepts;
    }

    if (Array.isArray(b.programs)) {
      const seen = new Set();
      const cleanedProgs = [];
      for (const p of b.programs) {
        const code = String(p?.code || '').trim().toUpperCase().slice(0, 24);
        const name = String(p?.name || '').trim().slice(0, 120);
        if (!code || !name) {
          return res.status(400).json({ message: 'Each academic program requires both code and name.' });
        }
        if (seen.has(code)) continue;
        seen.add(code);
        const dur = Number(p?.durationYears);
        cleanedProgs.push({
          code,
          name,
          degreeLevel: String(p?.degreeLevel || 'Undergraduate').trim().slice(0, 60),
          durationYears: Number.isFinite(dur) ? Math.min(8, Math.max(1, Math.round(dur))) : 4,
          departmentCode: String(p?.departmentCode || '').trim().toUpperCase().slice(0, 24),
          active: p?.active !== false,
        });
      }
      cfg.programs = cleanedProgs;
    }

    if (Array.isArray(b.academicYears)) {
      cfg.academicYears = [...new Set(b.academicYears.map((s) => String(s || '').trim().slice(0, 40)).filter(Boolean))];
    }
    if (Array.isArray(b.sections)) {
      cfg.sections = [...new Set(b.sections.map((s) => String(s || '').trim().slice(0, 24)).filter(Boolean))];
    }
    if (Array.isArray(b.semesters)) {
      cfg.semesters = [...new Set(b.semesters.map((s) => String(s || '').trim().slice(0, 40)).filter(Boolean))];
    }
    if (Array.isArray(b.batches)) {
      const cleanedBatches = [];
      for (const bt of b.batches) {
        const label = String(bt?.label || '').trim().slice(0, 40);
        const gradYear = Number(bt?.graduationYear);
        if (!label || !Number.isInteger(gradYear) || gradYear < 1980 || gradYear > 2100) {
          return res.status(400).json({ message: 'Each batch requires a valid label and graduationYear (1980-2100).' });
        }
        cleanedBatches.push({
          label,
          departmentCode: String(bt?.departmentCode || '').trim().toUpperCase().slice(0, 24),
          graduationYear: gradYear,
          active: bt?.active !== false,
        });
      }
      cfg.batches = cleanedBatches;
    }

    if (b.featureFlags && typeof b.featureFlags === 'object') {
      cfg.featureFlags = {
        selfRegistrationEnabled:
          typeof b.featureFlags.selfRegistrationEnabled === 'boolean'
            ? b.featureFlags.selfRegistrationEnabled
            : Boolean(cfg.featureFlags?.selfRegistrationEnabled ?? true),
        requireInstitutionVerification:
          typeof b.featureFlags.requireInstitutionVerification === 'boolean'
            ? b.featureFlags.requireInstitutionVerification
            : Boolean(cfg.featureFlags?.requireInstitutionVerification ?? false),
        requireEventApproval:
          typeof b.featureFlags.requireEventApproval === 'boolean'
            ? b.featureFlags.requireEventApproval
            : Boolean(cfg.featureFlags?.requireEventApproval ?? true),
        requireContentApproval:
          typeof b.featureFlags.requireContentApproval === 'boolean'
            ? b.featureFlags.requireContentApproval
            : Boolean(cfg.featureFlags?.requireContentApproval ?? false),
      };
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
// 11B. EVENT GOVERNANCE & ATTENDANCE OVERSIGHT
// ---------------------------------------------------------------------------

router.get('/events', requirePermission('manage_events'), async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const eventType = String(req.query.eventType || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    const filter = {};
    if (status !== 'all') filter.status = status;
    if (eventType !== 'all') filter.eventType = eventType;
    if (req.governance.role === 'department_admin' && req.governance.user?.department) {
      filter.department = new RegExp(`^${String(req.governance.user.department).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [{ title: rx }, { venue: rx }, { hostName: rx }, { department: rx }];
    }

    const [events, total] = await Promise.all([
      Event.find(filter)
        .populate('hostedBy', 'full_name username email department')
        .populate('coOrganizers', 'full_name username email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Event.countDocuments(filter),
    ]);

    res.json({ events, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load events for governance', error: err.message });
  }
});

router.patch('/events/:id', requirePermission('manage_events'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event ID' });
    }
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    if (req.governance.role === 'department_admin' && event.department && !checkDepartmentScope(req.governance, event.department)) {
      return res.status(403).json({ message: 'Event belongs to another department outside your scope.' });
    }

    const b = req.body || {};
    const previousStatus = event.status;
    let scheduleChanged = false;

    if (typeof b.title === 'string' && b.title.trim()) event.title = b.title.trim().slice(0, 200);
    if (typeof b.description === 'string' && b.description.trim()) event.description = b.description.trim().slice(0, 5000);
    if (typeof b.venue === 'string') {
      if (b.venue.trim() !== event.venue) scheduleChanged = true;
      event.venue = b.venue.trim().slice(0, 300);
    }
    if (['online', 'in_person', 'hybrid'].includes(b.eventMode)) {
      event.eventMode = b.eventMode;
      event.isVirtual = b.eventMode === 'online';
    }
    if (typeof b.department === 'string') event.department = b.department.trim().slice(0, 100) || null;
    if (b.startDate) {
      const sd = new Date(b.startDate);
      if (Number.isNaN(sd.getTime())) return res.status(400).json({ message: 'Invalid startDate' });
      if (sd.getTime() !== new Date(event.startDate).getTime()) scheduleChanged = true;
      event.startDate = sd;
    }
    if (b.endDate) {
      const ed = new Date(b.endDate);
      if (Number.isNaN(ed.getTime()) || ed < event.startDate) {
        return res.status(400).json({ message: 'endDate must be valid and on or after startDate' });
      }
      event.endDate = ed;
    }
    if (typeof b.startTime === 'string' && b.startTime.trim()) event.startTime = b.startTime.trim().slice(0, 20);
    if (typeof b.endTime === 'string' && b.endTime.trim()) event.endTime = b.endTime.trim().slice(0, 20);

    if (b.capacity !== undefined) {
      if (b.capacity === null || b.capacity === '') {
        event.capacity = null;
      } else {
        const cap = Number(b.capacity);
        if (!Number.isFinite(cap) || cap <= 0) {
          return res.status(400).json({ message: 'Capacity must be a positive number' });
        }
        const confirmedCount = await EventRegistration.countDocuments({
          eventId: event._id,
          status: { $in: ['registered', 'approved', 'attended'] },
        });
        if (cap < confirmedCount) {
          return res.status(400).json({
            message: `Capacity (${cap}) cannot be lower than confirmed registrations (${confirmedCount}).`,
          });
        }
        event.capacity = Math.round(cap);
      }
    }

    if (typeof b.registrationRequired === 'boolean') event.registrationRequired = b.registrationRequired;
    if (typeof b.approvalRequired === 'boolean') event.approvalRequired = b.approvalRequired;
    if (typeof b.waitlistEnabled === 'boolean') event.waitlistEnabled = b.waitlistEnabled;
    if (typeof b.attendanceEnabled === 'boolean') event.attendanceEnabled = b.attendanceEnabled;
    if (b.registrationOpenAt !== undefined) event.registrationOpenAt = b.registrationOpenAt ? new Date(b.registrationOpenAt) : null;
    if (b.registrationDeadline !== undefined) event.registrationDeadline = b.registrationDeadline ? new Date(b.registrationDeadline) : null;

    if (Array.isArray(b.coOrganizers)) {
      const validIds = b.coOrganizers.filter((id) => mongoose.Types.ObjectId.isValid(id)).slice(0, 10);
      event.coOrganizers = validIds;
    }

    if (b.status && ['pending_approval', 'approved', 'rejected', 'cancelled'].includes(b.status)) {
      if (b.status === 'rejected' && !String(b.rejectionReason || b.reason || '').trim()) {
        return res.status(400).json({ message: 'Rejection reason is required.' });
      }
      event.status = b.status;
      if (b.status === 'rejected') {
        event.rejectionReason = String(b.rejectionReason || b.reason).trim().slice(0, 500);
      }
      if (b.status === 'approved') {
        event.draft = false;
        if (event.lifecycleStatus === 'draft') event.lifecycleStatus = 'upcoming';
      }
      if (b.status === 'cancelled') {
        event.lifecycleStatus = 'cancelled';
        event.cancelledReason = String(b.reason || 'Cancelled by administrator').trim().slice(0, 500);
      }
    }

    await event.save();

    if (event.status !== previousStatus && event.hostedBy) {
      const notifType = event.status === 'approved' ? 'event_approved' : event.status === 'rejected' ? 'event_rejected' : 'event_updated';
      await notificationService.createNotification({
        userId: event.hostedBy,
        actorId: req.governance.userId,
        type: notifType,
        relatedContentId: event._id,
        message:
          event.status === 'approved'
            ? `Your event "${event.title}" has been approved and published.`
            : event.status === 'rejected'
              ? `Your event "${event.title}" was rejected: ${event.rejectionReason}`
              : `Your event "${event.title}" status updated to ${event.status}.`,
        actionUrl: `/events/${event._id}`,
      });
    }

    if (scheduleChanged || event.status === 'cancelled') {
      const attendees = await EventRegistration.find({
        eventId: event._id,
        status: { $in: ['registered', 'approved', 'waitlisted'] },
      }).select('userId').lean();
      for (const attendee of attendees) {
        notificationService.createNotification({
          userId: attendee.userId,
          actorId: req.governance.userId,
          type: event.status === 'cancelled' ? 'event_cancelled' : 'event_updated',
          relatedContentId: event._id,
          message:
            event.status === 'cancelled'
              ? `"${event.title}" has been cancelled.`
              : `Details for "${event.title}" (date or venue) were updated by administration.`,
          actionUrl: `/events/${event._id}`,
        }).catch(() => {});
      }
    }

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: event.status !== previousStatus ? `event_${event.status}` : 'event_updated',
      category: 'event',
      targetType: 'event',
      targetId: String(event._id),
      targetLabel: event.title,
      metadata: { previousStatus, nextStatus: event.status, capacity: event.capacity },
      req,
    });

    const populated = await Event.findById(event._id)
      .populate('hostedBy', 'full_name username email department')
      .populate('coOrganizers', 'full_name username email')
      .lean();
    res.json({ event: populated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update event governance record', error: err.message });
  }
});

router.get('/events/:id/registrations', requirePermission('manage_events'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event ID' });
    }
    const event = await Event.findById(req.params.id).select('title capacity registrationCount attendanceEnabled department').lean();
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const [registrations, attendanceRecords] = await Promise.all([
      EventRegistration.find({ eventId: event._id })
        .populate('userId', 'full_name username email department academicYear')
        .sort({ registeredAt: 1 })
        .lean(),
      EventAttendance.find({ event_id: event._id }).lean(),
    ]);

    const summary = {
      total: registrations.length,
      confirmed: registrations.filter((r) => ['registered', 'approved', 'attended'].includes(r.status)).length,
      pending: registrations.filter((r) => r.status === 'pending').length,
      waitlisted: registrations.filter((r) => r.status === 'waitlisted').length,
      attended: registrations.filter((r) => r.checkedIn || r.status === 'attended').length,
      noShow: registrations.filter((r) => r.status === 'no_show').length,
      attendanceRecordsCount: attendanceRecords.length,
    };

    res.json({ event, registrations, summary });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load event registrations & attendance', error: err.message });
  }
});

router.post('/events/:id/announcements', requirePermission('manage_events'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event ID' });
    }
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    const title = String(req.body?.title || '').trim().slice(0, 160);
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    if (!title || !message) {
      return res.status(400).json({ message: 'Announcement title and message are required.' });
    }

    event.announcements = event.announcements || [];
    event.announcements.unshift({ title, message, authorId: req.governance.userId, createdAt: new Date() });
    await event.save();

    const regs = await EventRegistration.find({
      eventId: event._id,
      status: { $in: ['registered', 'approved', 'waitlisted', 'attended'] },
    }).select('userId').lean();

    let notifiedCount = 0;
    for (const r of regs) {
      const notif = await notificationService.createNotification({
        userId: r.userId,
        actorId: req.governance.userId,
        type: 'event_announcement',
        relatedContentId: event._id,
        title: `${event.title}: ${title}`,
        message,
        actionUrl: `/events/${event._id}`,
      });
      if (notif) notifiedCount += 1;
    }

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'event_announcement_published',
      category: 'event',
      targetType: 'event',
      targetId: String(event._id),
      targetLabel: event.title,
      metadata: { title, recipientCount: regs.length, notifiedCount },
      req,
    });

    res.status(201).json({ announcements: event.announcements, recipientCount: regs.length, notifiedCount });
  } catch (err) {
    res.status(500).json({ message: 'Failed to publish official event announcement', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 12. ANNOUNCEMENTS & TARGETED COMMUNICATIONS CENTER
// ---------------------------------------------------------------------------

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
    const filter = await buildAnnouncementRecipientFilter(req.body?.targetAudience || {});
    const matchingRecipientsCount = await User.countDocuments(filter);
    // Privacy rule: return count only, never leak user emails/PII during preview
    res.json({
      matchingRecipientsCount,
      maxBatchCap: 5000,
      requiresLargeAudienceConfirmation: matchingRecipientsCount > 50,
    });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Invalid targeting filter' });
  }
});

router.post('/announcements', requirePermission('send_announcements'), announcementLimiter, async (req, res) => {
  try {
    const {
      title,
      message,
      category = 'general',
      priority = 'info',
      actionUrl = '/notifications',
      timezone = 'UTC',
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

    let scheduledDate = null;
    if (mode === 'schedule') {
      scheduledDate = scheduledFor ? new Date(scheduledFor) : null;
      if (!scheduledDate || Number.isNaN(scheduledDate.getTime())) {
        return res.status(400).json({ message: 'A valid scheduledFor date and time is required.' });
      }
      if (scheduledDate.getTime() < Date.now() - 60 * 1000) {
        return res.status(400).json({ message: 'Scheduled delivery time cannot be in the past.' });
      }
    }

    const validCategories = ['general', 'department', 'academic', 'placement', 'event', 'platform_notice'];
    const safeActionUrl = normalizeUrlOrEmpty(actionUrl) || '/notifications';
    const filter = await buildAnnouncementRecipientFilter(targetAudience);
    const matchingUsers = await User.find(filter).select('_id').limit(5000).lean();

    const doc = await PlatformAnnouncement.create({
      title: String(title).trim().slice(0, 180),
      message: String(message).trim().slice(0, 4000),
      category: validCategories.includes(category) ? category : 'general',
      priority: ['info', 'important', 'urgent'].includes(priority) ? priority : 'info',
      actionUrl: safeActionUrl,
      timezone: String(timezone || 'UTC').trim().slice(0, 64) || 'UTC',
      targetAudience,
      status: mode === 'draft' ? 'draft' : mode === 'schedule' ? 'scheduled' : 'sent',
      scheduledFor: scheduledDate,
      sentAt: mode === 'send_now' ? new Date() : null,
      recipientCount: matchingUsers.length,
      createdBy: req.governance.userId,
      sentBy: mode === 'send_now' ? req.governance.userId : null,
    });

    if (mode === 'send_now') {
      await dispatchAnnouncementDoc(doc, matchingUsers, {
        io: req.app.get('io'),
        actorId: req.governance.userId,
      });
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
        category: doc.category,
        priority: doc.priority,
        timezone: doc.timezone,
        recipientCount: doc.recipientCount,
        deliveredCount: doc.deliveredCount,
        skippedPreferenceCount: doc.skippedPreferenceCount,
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
    const filter = await buildAnnouncementRecipientFilter(doc.targetAudience || {});
    const matchingUsers = await User.find(filter).select('_id').limit(5000).lean();
    await dispatchAnnouncementDoc(doc, matchingUsers, {
      io: req.app.get('io'),
      actorId: req.governance.userId,
    });

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'announcement_sent',
      category: 'announcement',
      targetType: 'platform_announcement',
      targetId: String(doc._id),
      targetLabel: doc.title,
      metadata: {
        recipientCount: doc.recipientCount,
        deliveredCount: doc.deliveredCount,
        skippedPreferenceCount: doc.skippedPreferenceCount,
      },
      req,
    });
    res.json({ announcement: doc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to dispatch saved announcement', error: err.message });
  }
});

router.post('/announcements/:id/retry', requirePermission('send_announcements'), announcementLimiter, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    const doc = await PlatformAnnouncement.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Announcement not found' });
    if (!['failed', 'partial_failure', 'sent'].includes(doc.status)) {
      return res.status(400).json({ message: `Retry is only available for dispatched/failed announcements.` });
    }
    const filter = await buildAnnouncementRecipientFilter(doc.targetAudience || {});
    const matchingUsers = await User.find(filter).select('_id').limit(5000).lean();
    await dispatchAnnouncementDoc(doc, matchingUsers, {
      io: req.app.get('io'),
      actorId: req.governance.userId,
      isRetry: true,
    });

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'announcement_retried',
      category: 'announcement',
      targetType: 'platform_announcement',
      targetId: String(doc._id),
      targetLabel: doc.title,
      metadata: { retryCount: doc.retryCount, deliveredCount: doc.deliveredCount, failedCount: doc.failedCount },
      req,
    });
    res.json({ announcement: doc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to retry announcement delivery', error: err.message });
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
    doc.cancelledAt = new Date();
    doc.cancelledBy = req.governance.userId;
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
    const daysParam = req.query.days ? Number(req.query.days) : 7;
    const [platformCfg, telemetry] = await Promise.all([
      AIProviderConfig.findOne({ scope: 'platform', userId: null })
        .select('provider model endpointUrl maskedKey isEnabled dailyLimitPerUser allowUserProvidedKeys validationStatus lastValidatedAt encryptedApiKey updatedAt')
        .lean(),
      getAdminUsageOverview(daysParam),
    ]);

    const resolvedConfig = platformCfg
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
          source: 'database_vault',
        }
      : {
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          hasKey: Boolean(process.env.GEMINI_API_KEY),
          maskedKey: process.env.GEMINI_API_KEY ? 'ENV (Server Key)' : '',
          isEnabled: Boolean(process.env.GEMINI_API_KEY),
          dailyLimitPerUser: 40,
          allowUserProvidedKeys: true,
          validationStatus: process.env.GEMINI_API_KEY ? 'last_known' : 'unvalidated',
          source: process.env.GEMINI_API_KEY ? 'environment' : 'not_configured',
        };

    res.json({
      canManageConfig: hasPermission(req.governance.user, 'manage_ai_config'),
      platformConfig: resolvedConfig,
      providersSummary: [
        {
          id: 'gemini',
          name: 'Google Gemini',
          active: resolvedConfig.provider === 'gemini',
          configured: resolvedConfig.provider === 'gemini' ? resolvedConfig.hasKey : Boolean(process.env.GEMINI_API_KEY),
          model: resolvedConfig.provider === 'gemini' ? resolvedConfig.model : 'gemini-2.5-flash',
          status:
            resolvedConfig.provider === 'gemini'
              ? !resolvedConfig.hasKey
                ? 'not_configured'
                : resolvedConfig.validationStatus === 'invalid'
                  ? 'degraded'
                  : 'healthy'
              : process.env.GEMINI_API_KEY
                ? 'healthy'
                : 'not_configured',
        },
        {
          id: 'openai_compatible',
          name: 'OpenAI-Compatible Gateway',
          active: resolvedConfig.provider === 'openai_compatible',
          configured: resolvedConfig.provider === 'openai_compatible' ? resolvedConfig.hasKey : false,
          model: resolvedConfig.provider === 'openai_compatible' ? resolvedConfig.model : 'gpt-4o-mini',
          status:
            resolvedConfig.provider === 'openai_compatible'
              ? !resolvedConfig.hasKey
                ? 'not_configured'
                : resolvedConfig.validationStatus === 'invalid'
                  ? 'degraded'
                  : 'healthy'
              : 'not_configured',
        },
      ],
      telemetry,
      costNote:
        telemetry?.tokenSummary?.billingNote ||
        'Estimated token telemetry comes from persisted AIUsageRecord entries; provider billing totals require external billing API export.',
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load AI administration overview', error: err.message });
  }
});

router.patch('/ai/config', requirePermission('manage_ai_config'), async (req, res) => {
  try {
    const b = req.body || {};
    let doc = await AIProviderConfig.findOne({ scope: 'platform', userId: null });
    if (!doc) {
      doc = new AIProviderConfig({ scope: 'platform', userId: null });
    }
    const previous = {
      provider: doc.provider,
      model: doc.model,
      isEnabled: doc.isEnabled,
      dailyLimitPerUser: doc.dailyLimitPerUser,
      allowUserProvidedKeys: doc.allowUserProvidedKeys,
    };

    if (['gemini', 'openai_compatible'].includes(b.provider)) doc.provider = b.provider;
    if (typeof b.model === 'string' && b.model.trim()) doc.model = b.model.trim().slice(0, 80);
    if (typeof b.isEnabled === 'boolean') doc.isEnabled = b.isEnabled;
    if (typeof b.allowUserProvidedKeys === 'boolean') doc.allowUserProvidedKeys = b.allowUserProvidedKeys;
    if (b.dailyLimitPerUser !== undefined) {
      const cap = Number(b.dailyLimitPerUser);
      if (!Number.isFinite(cap) || cap < 1 || cap > 500) {
        return res.status(400).json({ message: 'dailyLimitPerUser must be between 1 and 500.' });
      }
      doc.dailyLimitPerUser = Math.round(cap);
    }

    doc.updatedBy = req.governance.userId;
    await doc.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'ai_governance_policy_updated',
      category: 'ai',
      targetType: 'ai_provider_config',
      targetId: String(doc._id),
      targetLabel: `${doc.provider}:${doc.model}`,
      metadata: {
        previous,
        next: {
          provider: doc.provider,
          model: doc.model,
          isEnabled: doc.isEnabled,
          dailyLimitPerUser: doc.dailyLimitPerUser,
          allowUserProvidedKeys: doc.allowUserProvidedKeys,
        },
      },
      req,
    });

    res.json({
      saved: true,
      platformConfig: {
        provider: doc.provider,
        model: doc.model,
        maskedKey: doc.maskedKey,
        hasKey: Boolean(doc.encryptedApiKey),
        isEnabled: doc.isEnabled,
        dailyLimitPerUser: doc.dailyLimitPerUser,
        allowUserProvidedKeys: doc.allowUserProvidedKeys,
        validationStatus: doc.validationStatus,
        lastValidatedAt: doc.lastValidatedAt,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update AI governance policy', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 14. IMMUTABLE AUDIT LOG EXPLORER
// ---------------------------------------------------------------------------

router.get('/audit-logs', requirePermission('view_audit_logs'), async (req, res) => {
  try {
    const category = String(req.query.category || 'all');
    const outcome = String(req.query.outcome || 'all');
    const actor = String(req.query.actor || '').trim().slice(0, 80);
    const action = String(req.query.action || '').trim().slice(0, 80);
    const targetType = String(req.query.targetType || 'all');
    const dateFrom = req.query.dateFrom ? new Date(String(req.query.dateFrom)) : null;
    const dateTo = req.query.dateTo ? new Date(String(req.query.dateTo)) : null;
    const q = String(req.query.q || '').trim().slice(0, 80);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(10, parseInt(req.query.limit, 10) || 25));

    const filter = {};
    if (category !== 'all') filter.category = category;
    if (outcome !== 'all') filter.outcome = outcome;
    if (targetType !== 'all') filter.targetType = targetType;
    if (actor) {
      if (mongoose.Types.ObjectId.isValid(actor)) {
        filter.actorId = actor;
      } else {
        const actorRx = buildSafeRegex(actor, 'i');
        filter.$and = filter.$and || [];
        filter.$and.push({ $or: [{ actorEmail: actorRx }, { actorRole: actorRx }] });
      }
    }
    if (action) {
      filter.action = buildSafeRegex(action, 'i');
    }
    if ((dateFrom && !Number.isNaN(dateFrom.getTime())) || (dateTo && !Number.isNaN(dateTo.getTime()))) {
      filter.createdAt = {};
      if (dateFrom && !Number.isNaN(dateFrom.getTime())) filter.createdAt.$gte = dateFrom;
      if (dateTo && !Number.isNaN(dateTo.getTime())) {
        const end = new Date(dateTo);
        end.setUTCHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$and = filter.$and || [];
      filter.$and.push({ $or: [{ action: rx }, { targetLabel: rx }, { targetId: rx }, { actorEmail: rx }, { actorRole: rx }] });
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

router.get('/audit-logs/:id', requirePermission('view_audit_logs'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid audit log ID' });
    }
    const log = await GovernanceAuditLog.findById(req.params.id)
      .populate('actorId', 'full_name username email governanceRole')
      .lean();
    if (!log) return res.status(404).json({ message: 'Audit record not found' });
    res.json({ log });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load audit log detail', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 15. SUPPORT TICKETS, HELP CENTER & PRODUCT FEEDBACK ADMINISTRATION (PHASE 9)
// ---------------------------------------------------------------------------

const STAFF_SUPPORT_TRANSITIONS = {
  open: ['open', 'in_progress', 'waiting_for_user', 'resolved', 'closed'],
  in_progress: ['open', 'in_progress', 'waiting_for_user', 'resolved', 'closed'],
  waiting_for_user: ['open', 'in_progress', 'waiting_for_user', 'resolved', 'closed'],
  resolved: ['open', 'in_progress', 'resolved', 'closed'],
  closed: ['closed'],
};

router.get('/support-tickets', requirePermission('moderate_reports'), async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const category = String(req.query.category || 'all');
    const priority = String(req.query.priority || 'all');
    const queue = String(req.query.queue || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    const filter = {};
    if (status !== 'all') filter.status = status;
    if (category !== 'all') filter.category = category;
    if (priority !== 'all') filter.priority = priority;
    if (queue === 'mine') filter.assignedTo = req.governance.userId;
    else if (queue === 'unassigned') filter.assignedTo = null;
    else if (queue === 'escalated') filter.escalated = true;

    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [{ ticketNumber: rx }, { subject: rx }, { description: rx }];
    }

    const [tickets, total, staffAgents] = await Promise.all([
      SupportTicket.find(filter)
        .sort({ escalated: -1, lastActivityAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'full_name username email department')
        .populate('assignedTo', 'full_name username governanceRole')
        .populate('escalatedBy', 'full_name username governanceRole')
        .lean(),
      SupportTicket.countDocuments(filter),
      User.find({
        banned: { $ne: true },
        deletedAt: null,
        $or: [
          { governanceRole: { $in: ['support_staff', 'content_moderator', 'community_moderator', 'platform_admin', 'super_admin'] } },
          { role: 'admin' },
          { adminRole: { $in: ['super', 'moderator'] } },
        ],
      })
        .select('full_name username email governanceRole role')
        .limit(50)
        .lean(),
    ]);

    res.json({
      tickets,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      staffAgents,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load support tickets queue', error: err.message });
  }
});

router.get('/support-tickets/:id', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid support ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id)
      .populate('userId', 'full_name username email department')
      .populate('assignedTo', 'full_name username governanceRole')
      .populate('escalatedBy', 'full_name username governanceRole')
      .lean();
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });
    res.json({ ticket });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load support ticket details', error: err.message });
  }
});

router.patch('/support-tickets/:id', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid support ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });

    const {
      status,
      priority,
      assignedTo,
      replyMessage,
      internalNote,
      escalate,
      escalationReason,
      resolutionSummary,
    } = req.body || {};

    const prevStatus = ticket.status;
    const prevAssignedTo = ticket.assignedTo ? String(ticket.assignedTo) : null;

    if (status !== undefined) {
      if (!['open', 'in_progress', 'waiting_for_user', 'resolved', 'closed'].includes(status)) {
        return res.status(400).json({ message: 'Invalid ticket status.' });
      }
      const allowedNext = STAFF_SUPPORT_TRANSITIONS[prevStatus] || [];
      if (!allowedNext.includes(status)) {
        return res.status(400).json({
          message: `Cannot transition support ticket from "${prevStatus}" to "${status}".`,
        });
      }
      ticket.status = status;
      if (status === 'resolved') {
        ticket.resolvedAt = ticket.resolvedAt || new Date();
        ticket.resolvedBy = req.governance.userId;
      }
      if (status === 'closed') {
        ticket.closedAt = ticket.closedAt || new Date();
        ticket.closedBy = req.governance.userId;
      }
    }

    if (priority && ['low', 'medium', 'high', 'urgent'].includes(priority)) {
      ticket.priority = priority;
    }

    if (assignedTo !== undefined) {
      if (!assignedTo) {
        ticket.assignedTo = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(assignedTo)) {
          return res.status(400).json({ message: 'Invalid assignee user ID.' });
        }
        const assignee = await User.findById(assignedTo)
          .select('role adminRole governanceRole customPermissions banned deletedAt')
          .lean();
        if (!assignee || !isAdminAccessUser(assignee) || !hasPermission(assignee, 'moderate_reports')) {
          return res.status(400).json({ message: 'Assignee must be an active authorized support staff or admin account.' });
        }
        ticket.assignedTo = assignee._id;
      }
    }

    if (typeof resolutionSummary === 'string' && resolutionSummary.trim()) {
      ticket.resolutionSummary = resolutionSummary.trim().slice(0, 2000);
    }

    let escalatedNow = false;
    if (escalate === true && !ticket.escalated) {
      ticket.escalated = true;
      ticket.escalatedAt = new Date();
      ticket.escalatedBy = req.governance.userId;
      ticket.escalationReason = String(escalationReason || '').trim().slice(0, 1000);
      if (ticket.priority !== 'urgent') {
        ticket.priority = 'urgent';
      }
      escalatedNow = true;
    }

    const cleanInternalNote = typeof internalNote === 'string' ? internalNote.trim().slice(0, 4000) : '';
    if (cleanInternalNote) {
      ticket.internalNotes.push({
        authorId: req.governance.userId,
        authorName: req.governance.user.full_name || req.governance.user.username || 'Support Staff',
        authorRole: req.governance.role,
        note: cleanInternalNote,
      });
    }

    const cleanReply = typeof replyMessage === 'string' ? replyMessage.trim().slice(0, 4000) : '';
    if (cleanReply) {
      if (ticket.status === 'closed' && status !== 'closed') {
        return res.status(400).json({ message: 'Cannot add a public reply to a closed ticket.' });
      }
      ticket.replies.push({
        authorId: req.governance.userId,
        authorName: req.governance.user.full_name || req.governance.user.username || 'Support Staff',
        authorRole: req.governance.role,
        isStaffReply: true,
        message: cleanReply,
      });
      if (!status && ticket.status === 'open') {
        ticket.status = 'in_progress';
      }
    }

    ticket.lastActivityAt = new Date();
    await ticket.save();

    const auditAction = escalatedNow
      ? 'support_ticket_escalated'
      : ticket.status !== prevStatus && ticket.status === 'resolved'
        ? 'support_ticket_resolved'
        : ticket.status !== prevStatus && ticket.status === 'closed'
          ? 'support_ticket_closed'
          : cleanInternalNote && !cleanReply && ticket.status === prevStatus
            ? 'support_ticket_internal_note'
            : assignedTo !== undefined && String(ticket.assignedTo || '') !== String(prevAssignedTo || '')
              ? 'support_ticket_assigned'
              : 'support_ticket_updated';

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: auditAction,
      category: 'report',
      targetType: 'support_ticket',
      targetId: String(ticket._id),
      targetLabel: `${ticket.ticketNumber}: ${ticket.subject}`,
      metadata: {
        prevStatus,
        nextStatus: ticket.status,
        staffReply: Boolean(cleanReply),
        internalNoteAdded: Boolean(cleanInternalNote),
        escalated: ticket.escalated,
        assignedTo: ticket.assignedTo ? String(ticket.assignedTo) : null,
      },
      req,
    });

    // Notify student ONLY on public reply or status change (never leak internal notes or internal-only assignment)
    const statusChanged = ticket.status !== prevStatus;
    if (ticket.userId && (cleanReply || statusChanged)) {
      const latestReplyId = cleanReply ? ticket.replies[ticket.replies.length - 1]?._id : 'status';
      await notificationService.createNotification({
        userId: ticket.userId,
        actorId: req.governance.userId,
        type: 'support_ticket_updated',
        dedupKey: `support-staff-update:${ticket._id}:${ticket.status}:${latestReplyId}`,
        relatedContentId: ticket._id,
        message: cleanReply
          ? `Support replied on ${ticket.ticketNumber} (${ticket.status.replace(/_/g, ' ')}).`
          : `Support ticket ${ticket.ticketNumber} status updated to ${ticket.status.replace(/_/g, ' ')}.`,
        actionUrl: `/support/${ticket._id}`,
      }).catch(() => {});
    }

    // Notify newly assigned staff agent if assigned by another staff member
    const nextAssignedTo = ticket.assignedTo ? String(ticket.assignedTo) : null;
    if (nextAssignedTo && nextAssignedTo !== prevAssignedTo && nextAssignedTo !== String(req.governance.userId)) {
      await notificationService.createNotification({
        userId: nextAssignedTo,
        actorId: req.governance.userId,
        type: 'support_ticket_updated',
        dedupKey: `support-assigned:${ticket._id}:${nextAssignedTo}`,
        relatedContentId: ticket._id,
        message: `Support ticket ${ticket.ticketNumber} was assigned to you.`,
        actionUrl: '/admin?section=support',
      }).catch(() => {});
    }

    const updated = await SupportTicket.findById(ticket._id)
      .populate('userId', 'full_name username email department')
      .populate('assignedTo', 'full_name username governanceRole')
      .populate('escalatedBy', 'full_name username governanceRole')
      .lean();
    res.json({ ticket: updated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update support ticket', error: err.message });
  }
});

// Help Center Articles Administration
router.get('/help-articles', requirePermission('moderate_reports'), async (_req, res) => {
  try {
    await ensureDefaultHelpArticlesSeeded();
    const articles = await HelpArticle.find({})
      .sort({ displayOrder: 1, updatedAt: -1 })
      .lean();
    const counts = await HelpArticleFeedback.find({
      slug: { $in: articles.map((a) => a.slug) },
    })
      .select('slug helpfulCount notHelpfulCount')
      .lean();
    const countMap = new Map(counts.map((c) => [c.slug, c]));
    res.json({
      articles: articles.map((a) => ({
        ...a,
        helpfulCount: countMap.get(a.slug)?.helpfulCount || 0,
        notHelpfulCount: countMap.get(a.slug)?.notHelpfulCount || 0,
      })),
      categories: HELP_CATEGORIES,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load admin Help Center articles', error: err.message });
  }
});

router.post('/help-articles', requirePermission('moderate_reports'), async (req, res) => {
  try {
    await ensureDefaultHelpArticlesSeeded();
    const b = req.body || {};
    const title = String(b.title || '').trim().slice(0, 180);
    const summary = String(b.summary || '').trim().slice(0, 400);
    const category = VALID_CATEGORY_IDS.includes(b.category) ? b.category : 'technical_issues';
    const catMeta = HELP_CATEGORIES.find((c) => c.id === category);
    const rawSlug = String(b.slug || title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120);

    if (!title || !summary || !rawSlug) {
      return res.status(400).json({ message: 'Title, summary, and valid slug are required.' });
    }
    const existing = await HelpArticle.findOne({ slug: rawSlug }).lean();
    if (existing) {
      return res.status(409).json({ message: `Help article with slug "${rawSlug}" already exists.` });
    }

    const bodyArr = Array.isArray(b.body)
      ? b.body.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 20)
      : String(b.body || '')
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
          .slice(0, 20);

    const status = ['draft', 'published', 'archived'].includes(b.status) ? b.status : 'draft';
    const article = await HelpArticle.create({
      slug: rawSlug,
      category,
      categoryLabel: catMeta ? catMeta.label : 'Technical Issues',
      title,
      summary,
      body: bodyArr,
      faqs: Array.isArray(b.faqs)
        ? b.faqs
            .filter((f) => f && f.q && f.a)
            .map((f) => ({ q: String(f.q).trim().slice(0, 300), a: String(f.a).trim().slice(0, 1500) }))
            .slice(0, 15)
        : [],
      routeHref: normalizeUrlOrEmpty(b.routeHref) || '/dashboard',
      relatedSlugs: Array.isArray(b.relatedSlugs) ? b.relatedSlugs.map(String).slice(0, 6) : [],
      status,
      displayOrder: Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 100,
      createdBy: req.governance.userId,
      updatedBy: req.governance.userId,
    });

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'help_article_created',
      category: 'content',
      targetType: 'help_article',
      targetId: String(article._id),
      targetLabel: `${article.slug} (${article.status})`,
      req,
    });

    res.status(201).json({ article });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create help article', error: err.message });
  }
});

router.patch('/help-articles/:id', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid help article ID' });
    }
    const article = await HelpArticle.findById(req.params.id);
    if (!article) return res.status(404).json({ message: 'Help article not found' });

    const b = req.body || {};
    if (typeof b.title === 'string' && b.title.trim()) article.title = b.title.trim().slice(0, 180);
    if (typeof b.summary === 'string' && b.summary.trim()) article.summary = b.summary.trim().slice(0, 400);
    if (b.category && VALID_CATEGORY_IDS.includes(b.category)) {
      article.category = b.category;
      const catMeta = HELP_CATEGORIES.find((c) => c.id === b.category);
      if (catMeta) article.categoryLabel = catMeta.label;
    }
    if (Array.isArray(b.body)) {
      article.body = b.body.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 20);
    } else if (typeof b.body === 'string') {
      article.body = b.body
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 20);
    }
    if (Array.isArray(b.faqs)) {
      article.faqs = b.faqs
        .filter((f) => f && f.q && f.a)
        .map((f) => ({ q: String(f.q).trim().slice(0, 300), a: String(f.a).trim().slice(0, 1500) }))
        .slice(0, 15);
    }
    if (typeof b.routeHref === 'string') {
      article.routeHref = normalizeUrlOrEmpty(b.routeHref) || '/dashboard';
    }
    if (['draft', 'published', 'archived'].includes(b.status)) {
      article.status = b.status;
    }
    article.updatedBy = req.governance.userId;
    await article.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'help_article_updated',
      category: 'content',
      targetType: 'help_article',
      targetId: String(article._id),
      targetLabel: `${article.slug} (${article.status})`,
      req,
    });

    res.json({ article });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update help article', error: err.message });
  }
});

router.delete('/help-articles/:id', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid help article ID' });
    }
    const article = await HelpArticle.findByIdAndDelete(req.params.id).lean();
    if (!article) return res.status(404).json({ message: 'Help article not found' });

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'help_article_deleted',
      category: 'content',
      targetType: 'help_article',
      targetId: String(article._id),
      targetLabel: article.slug,
      req,
    });

    res.json({ deleted: true, id: article._id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete help article', error: err.message });
  }
});

router.get('/feedback/analytics', requirePermission('moderate_reports'), async (req, res) => {
  try {
    const category = String(req.query.category || 'all');
    const moduleFilter = String(req.query.module || 'all');
    const days = Math.min(365, Math.max(1, parseInt(String(req.query.days || '30'), 10) || 30));
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const matchFilter = { createdAt: { $gte: sinceDate } };
    if (category !== 'all' && FEEDBACK_CATEGORIES.includes(category)) matchFilter.category = category;
    if (moduleFilter !== 'all' && FEEDBACK_MODULES.includes(moduleFilter)) matchFilter.module = moduleFilter;

    const nonDupMatch = { ...matchFilter, status: { $ne: 'duplicate' } };

    const [
      totalSubmissions,
      duplicateCount,
      byCategoryRaw,
      byModuleRaw,
      byStatusRaw,
      byPriorityRaw,
      ratingAgg,
      commonIssuesRaw,
      trendRaw,
    ] = await Promise.all([
      ProductFeedback.countDocuments(matchFilter),
      ProductFeedback.countDocuments({ ...matchFilter, status: 'duplicate' }),
      ProductFeedback.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            uniqueCount: { $sum: { $cond: [{ $ne: ['$status', 'duplicate'] }, 1, 0] } },
          },
        },
        { $sort: { count: -1 } },
      ]),
      ProductFeedback.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: { $ifNull: ['$module', 'other'] },
            count: { $sum: 1 },
            uniqueCount: { $sum: { $cond: [{ $ne: ['$status', 'duplicate'] }, 1, 0] } },
          },
        },
        { $sort: { count: -1 } },
      ]),
      ProductFeedback.aggregate([
        { $match: matchFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      ProductFeedback.aggregate([
        { $match: nonDupMatch },
        { $group: { _id: { $ifNull: ['$priority', 'medium'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      ProductFeedback.aggregate([
        { $match: { ...nonDupMatch, rating: { $ne: null } } },
        { $group: { _id: null, avgRating: { $avg: '$rating' }, ratedCount: { $sum: 1 } } },
      ]),
      ProductFeedback.aggregate([
        { $match: { ...matchFilter, category: { $in: ['bug_report', 'ui_feedback', 'platform_experience'] } } },
        {
          $group: {
            _id: { module: { $ifNull: ['$module', 'other'] }, category: '$category' },
            count: { $sum: 1 },
            uniqueCount: { $sum: { $cond: [{ $ne: ['$status', 'duplicate'] }, 1, 0] } },
            duplicateCount: { $sum: { $cond: [{ $eq: ['$status', 'duplicate'] }, 1, 0] } },
            sampleTitle: { $first: '$title' },
          },
        },
        { $sort: { uniqueCount: -1, count: -1 } },
        { $limit: 8 },
      ]),
      ProductFeedback.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
            uniqueCount: { $sum: { $cond: [{ $ne: ['$status', 'duplicate'] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    res.json({
      windowDays: days,
      totalSubmissions,
      uniqueIssuesCount: Math.max(0, totalSubmissions - duplicateCount),
      duplicateCount,
      averageRating: ratingAgg[0]?.ratedCount ? Number(ratingAgg[0].avgRating.toFixed(2)) : null,
      ratedCount: ratingAgg[0]?.ratedCount || 0,
      byCategory: byCategoryRaw,
      byModule: byModuleRaw,
      byStatus: byStatusRaw,
      byPriority: byPriorityRaw,
      commonIssues: commonIssuesRaw.map((c) => ({
        module: c._id.module,
        category: c._id.category,
        count: c.count,
        uniqueCount: c.uniqueCount,
        duplicateCount: c.duplicateCount,
        sampleTitle: c.sampleTitle,
      })),
      trend: trendRaw.map((t) => ({ date: t._id, count: t.count, uniqueCount: t.uniqueCount })),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to compute feedback analytics', error: err.message });
  }
});

router.get('/feedback', requirePermission('moderate_reports'), async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const category = String(req.query.category || 'all');
    const moduleFilter = String(req.query.module || 'all');
    const priority = String(req.query.priority || 'all');
    const queue = String(req.query.queue || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    const filter = {};
    if (status !== 'all' && status !== '') filter.status = status;
    if (category !== 'all' && category !== '') filter.category = category;
    if (moduleFilter !== 'all' && moduleFilter !== '') filter.module = moduleFilter;
    if (priority !== 'all' && priority !== '') filter.priority = priority;
    if (queue === 'mine') filter.assignedTo = req.governance.userId;
    else if (queue === 'unassigned') filter.assignedTo = null;
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [{ feedbackRef: rx }, { title: rx }, { description: rx }, { pageContext: rx }];
    }

    const [items, total, staffAgents] = await Promise.all([
      ProductFeedback.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'full_name username email department')
        .populate('assignedTo', 'full_name username governanceRole')
        .populate('duplicateOf', 'feedbackRef title status')
        .lean(),
      ProductFeedback.countDocuments(filter),
      User.find({
        banned: { $ne: true },
        deletedAt: null,
        $or: [
          { governanceRole: { $in: ['support_staff', 'content_moderator', 'community_moderator', 'platform_admin', 'super_admin'] } },
          { role: 'admin' },
          { adminRole: { $in: ['super', 'moderator'] } },
        ],
      })
        .select('full_name username email governanceRole role')
        .limit(50)
        .lean(),
    ]);

    res.json({ feedback: items, total, page, pages: Math.max(1, Math.ceil(total / limit)), staffAgents });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load product feedback queue', error: err.message });
  }
});

router.get('/feedback/:id', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid feedback ID' });
    }
    const doc = await ProductFeedback.findById(req.params.id)
      .populate('userId', 'full_name username email department')
      .populate('assignedTo', 'full_name username governanceRole')
      .populate('duplicateOf', 'feedbackRef title status')
      .lean();
    if (!doc) return res.status(404).json({ message: 'Feedback item not found' });
    res.json({ feedback: doc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load product feedback detail', error: err.message });
  }
});

router.patch('/feedback/:id', requirePermission('moderate_reports'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid feedback ID' });
    }
    const {
      status,
      priority,
      module: nextModule,
      assignedTo,
      duplicateOf,
      adminNote,
      publicReply,
      internalNote,
      statusNote,
    } = req.body || {};

    const doc = await ProductFeedback.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Feedback item not found' });

    const prevStatus = doc.status;
    const prevAssignedTo = doc.assignedTo ? String(doc.assignedTo) : null;
    const prevAdminNote = doc.adminNote || '';

    if (status !== undefined) {
      if (!FEEDBACK_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Invalid feedback status.' });
      }
      doc.status = status;
      if (status !== prevStatus) {
        doc.statusHistory.push({
          fromStatus: prevStatus,
          toStatus: status,
          actorId: req.governance.userId,
          actorName: req.governance.user.full_name || req.governance.user.username || 'Admin Staff',
          actorRole: req.governance.role,
          note: String(statusNote || adminNote || '').trim().slice(0, 500),
        });
      }
    }

    if (priority && FEEDBACK_PRIORITIES.includes(priority)) {
      doc.priority = priority;
    }

    if (nextModule && FEEDBACK_MODULES.includes(nextModule)) {
      doc.module = nextModule;
    }

    if (assignedTo !== undefined) {
      if (!assignedTo) {
        doc.assignedTo = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(assignedTo)) {
          return res.status(400).json({ message: 'Invalid assignee user ID.' });
        }
        const assignee = await User.findById(assignedTo)
          .select('role adminRole governanceRole customPermissions banned deletedAt')
          .lean();
        if (!assignee || !isAdminAccessUser(assignee) || !hasPermission(assignee, 'moderate_reports')) {
          return res.status(400).json({ message: 'Assignee must be an active authorized staff or admin user.' });
        }
        doc.assignedTo = assignee._id;
      }
    }

    if (duplicateOf !== undefined) {
      if (!duplicateOf) {
        doc.duplicateOf = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(duplicateOf) || String(duplicateOf) === String(doc._id)) {
          return res.status(400).json({ message: 'Invalid duplicate reference ID.' });
        }
        const parentDoc = await ProductFeedback.findById(duplicateOf).select('_id').lean();
        if (!parentDoc) {
          return res.status(404).json({ message: 'Referenced original feedback item not found.' });
        }
        doc.duplicateOf = parentDoc._id;
        if (!status) {
          doc.status = 'duplicate';
          if (prevStatus !== 'duplicate') {
            doc.statusHistory.push({
              fromStatus: prevStatus,
              toStatus: 'duplicate',
              actorId: req.governance.userId,
              actorName: req.governance.user.full_name || req.governance.user.username || 'Admin Staff',
              actorRole: req.governance.role,
              note: `Linked as duplicate of ${parentDoc._id}`,
            });
          }
        }
      }
    }

    if (typeof adminNote === 'string') {
      doc.adminNote = adminNote.trim().slice(0, 1500);
    }

    const cleanPublicReply = typeof publicReply === 'string' ? publicReply.trim().slice(0, 4000) : '';
    if (cleanPublicReply) {
      doc.followUps.push({
        authorId: req.governance.userId,
        authorName: req.governance.user.full_name || req.governance.user.username || 'Admin Staff',
        authorRole: req.governance.role,
        isAdminResponse: true,
        message: cleanPublicReply,
      });
    }

    const cleanInternalNote = typeof internalNote === 'string' ? internalNote.trim().slice(0, 4000) : '';
    if (cleanInternalNote) {
      doc.internalNotes.push({
        authorId: req.governance.userId,
        authorName: req.governance.user.full_name || req.governance.user.username || 'Admin Staff',
        authorRole: req.governance.role,
        note: cleanInternalNote,
      });
    }

    doc.reviewedBy = req.governance.userId;
    doc.reviewedAt = new Date();
    await doc.save();

    const auditAction =
      doc.status === 'duplicate' && prevStatus !== 'duplicate'
        ? 'product_feedback_marked_duplicate'
        : cleanInternalNote && !cleanPublicReply && doc.status === prevStatus
          ? 'product_feedback_internal_note'
          : assignedTo !== undefined && String(doc.assignedTo || '') !== String(prevAssignedTo || '')
            ? 'product_feedback_assigned'
            : 'product_feedback_reviewed';

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: auditAction,
      category: 'report',
      targetType: 'product_feedback',
      targetId: String(doc._id),
      targetLabel: `${doc.feedbackRef || doc._id}: ${doc.title}`,
      metadata: {
        prevStatus,
        nextStatus: doc.status,
        priority: doc.priority,
        assignedTo: doc.assignedTo ? String(doc.assignedTo) : null,
        duplicateOf: doc.duplicateOf ? String(doc.duplicateOf) : null,
        internalNoteAdded: Boolean(cleanInternalNote),
        publicReplyAdded: Boolean(cleanPublicReply),
      },
      req,
    });

    // Notify student ONLY on public status change, adminNote change, or publicReply (never internalNotes)
    const studentVisibleChange =
      doc.status !== prevStatus || Boolean(cleanPublicReply) || (typeof adminNote === 'string' && doc.adminNote !== prevAdminNote);
    if (doc.userId && studentVisibleChange) {
      await notificationService.createNotification({
        userId: doc.userId,
        actorId: req.governance.userId,
        type: 'product_feedback_updated',
        dedupKey: `feedback-admin-update:${doc._id}:${doc.status}:${Date.now()}`,
        relatedContentId: doc._id,
        message: `Your feedback "${doc.title}" was updated (${doc.status.replace(/_/g, ' ')}).`,
        actionUrl: `/support?tab=feedback&fid=${doc._id}`,
      }).catch(() => {});
    }

    const updated = await ProductFeedback.findById(doc._id)
      .populate('userId', 'full_name username email department')
      .populate('assignedTo', 'full_name username governanceRole')
      .populate('duplicateOf', 'feedbackRef title status')
      .lean();
    res.json({ feedback: updated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update product feedback', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 13. PHASE 11: PRODUCT ENGAGEMENT ANALYTICS, MULTI-COLLEGE & AMBASSADORS
// ---------------------------------------------------------------------------

// GET /api/admin/governance/product-analytics - Real engagement, retention, funnel & pilot expansion evaluation
router.get('/product-analytics', requireAnyPermission('view_analytics', 'view_admin_dashboard'), async (req, res) => {
  try {
    const days = Math.min(180, Math.max(7, parseInt(String(req.query.days || '30'), 10) || 30));
    const requestedInst = req.query?.institutionId ? String(req.query.institutionId) : null;

    if (requestedInst && !mongoose.Types.ObjectId.isValid(requestedInst)) {
      return res.status(400).json({ message: 'Invalid institutionId' });
    }
    if (requestedInst && !checkInstitutionScope(req.governance, requestedInst)) {
      return res.status(403).json({ message: 'Access restricted to your assigned institution.' });
    }

    const effectiveInst =
      req.governance.role === 'college_admin' && req.governance.user?.institutionId
        ? String(req.governance.user.institutionId)
        : requestedInst;

    const metrics = await computeProductEngagementMetrics({ days, institutionId: effectiveInst });
    res.json(metrics);
  } catch (err) {
    res.status(500).json({ message: 'Failed to compute product engagement analytics', error: err.message });
  }
});

// GET /api/admin/governance/institutions - Multi-college list (scoped cleanly for college_admin vs super/platform admin)
router.get('/institutions', requirePermission('manage_institutions'), async (req, res) => {
  try {
    const filter = {};
    if (req.governance.role === 'college_admin') {
      if (req.governance.user?.institutionId) {
        filter._id = req.governance.user.institutionId;
      } else {
        return res.json({ institutions: [], scoped: true });
      }
    }

    const institutions = await Institution.find(filter)
      .sort({ createdAt: -1 })
      .populate('adminUserIds', 'full_name email username governanceRole')
      .lean();

    const instIds = institutions.map((i) => i._id);
    const memberCounts = instIds.length
      ? await User.aggregate([
          { $match: { institutionId: { $in: instIds }, deletedAt: null } },
          { $group: { _id: '$institutionId', usersCount: { $sum: 1 }, verifiedCount: { $sum: { $cond: ['$institutionVerified', 1, 0] } } } },
        ])
      : [];
    const countMap = new Map(memberCounts.map((c) => [String(c._id), c]));

    res.json({
      institutions: institutions.map((inst) => ({
        ...inst,
        actualUsersCount: countMap.get(String(inst._id))?.usersCount || 0,
        actualVerifiedCount: countMap.get(String(inst._id))?.verifiedCount || 0,
      })),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load institutions', error: err.message });
  }
});

// POST /api/admin/governance/institutions - Provision a new Institution tenant (platform/super admin only)
router.post('/institutions', requirePermission('manage_institutions'), async (req, res) => {
  try {
    if (!['super_admin', 'platform_admin'].includes(req.governance.role)) {
      return res.status(403).json({ message: 'Only platform or super administrators can onboard new institutions.' });
    }
    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 140);
    const domain = String(b.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].slice(0, 120);
    const billingContact = String(b.billingContact || '').trim().slice(0, 160);
    const seatLimit = Math.max(10, Math.min(200000, Number(b.seatLimit) || 500));
    const status = ['trial', 'active', 'suspended'].includes(b.status) ? b.status : 'trial';

    if (name.length < 2 || !domain || !billingContact) {
      return res.status(400).json({ message: 'Institution name, official domain, and contact email are required.' });
    }

    const existing = await Institution.findOne({ domain }).select('_id').lean();
    if (existing) {
      return res.status(409).json({ message: `An institution with domain "${domain}" already exists.` });
    }

    const adminUserIds = [];
    if (b.adminEmail && typeof b.adminEmail === 'string') {
      const candidateAdmin = await User.findOne({ email: b.adminEmail.trim().toLowerCase(), deletedAt: null });
      if (candidateAdmin) {
        adminUserIds.push(candidateAdmin._id);
      }
    }

    const inst = await Institution.create({
      name,
      domain,
      seatLimit,
      billingContact,
      status,
      adminUserIds,
    });

    await getOrCreateInstitutionalConfig(inst._id);

    if (adminUserIds.length > 0) {
      await User.updateOne(
        { _id: adminUserIds[0] },
        {
          $set: {
            institutionId: inst._id,
            institutionVerified: true,
            governanceRole: 'college_admin',
            role: 'admin',
          },
        }
      );
    }

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'institution_onboarded',
      category: 'institution',
      targetType: 'institution',
      targetId: String(inst._id),
      targetLabel: `${inst.name} (${inst.domain})`,
      metadata: { seatLimit: inst.seatLimit, status: inst.status, assignedAdmin: adminUserIds.length > 0 },
      req,
    });

    res.status(201).json({ institution: inst });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to onboard institution' });
  }
});

// PATCH /api/admin/governance/institutions/:id - Update institution status/seats or assign verified college admin
router.patch('/institutions/:id', requirePermission('manage_institutions'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid institution ID' });
    }
    if (!checkInstitutionScope(req.governance, req.params.id)) {
      return res.status(403).json({ message: 'Access restricted to your assigned institution.' });
    }

    const inst = await Institution.findById(req.params.id);
    if (!inst) return res.status(404).json({ message: 'Institution not found' });

    const b = req.body || {};
    if (b.name && typeof b.name === 'string') inst.name = b.name.trim().slice(0, 140);
    if (['trial', 'active', 'suspended'].includes(b.status) && ['super_admin', 'platform_admin'].includes(req.governance.role)) {
      inst.status = b.status;
    }
    if (b.seatLimit !== undefined && ['super_admin', 'platform_admin'].includes(req.governance.role)) {
      const limitNum = Number(b.seatLimit);
      if (Number.isFinite(limitNum) && limitNum >= 1) inst.seatLimit = Math.min(200000, Math.round(limitNum));
    }

    await inst.save();
    res.json({ institution: inst });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to update institution' });
  }
});

// GET /api/admin/governance/inquiries - List institutional pilot/onboarding inquiries
router.get('/inquiries', requirePermission('manage_institutions'), async (req, res) => {
  try {
    if (!['super_admin', 'platform_admin'].includes(req.governance.role)) {
      return res.status(403).json({ message: 'Institutional inquiry queue is limited to platform administrators.' });
    }
    const inquiries = await InstitutionalInquiry.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ inquiries });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load institutional inquiries', error: err.message });
  }
});

// PATCH /api/admin/governance/inquiries/:id - Update institutional inquiry review status
router.patch('/inquiries/:id', requirePermission('manage_institutions'), async (req, res) => {
  try {
    if (!['super_admin', 'platform_admin'].includes(req.governance.role)) {
      return res.status(403).json({ message: 'Only platform or super administrators can triage institutional inquiries.' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid inquiry ID' });
    }
    const inquiry = await InstitutionalInquiry.findById(req.params.id);
    if (!inquiry) return res.status(404).json({ message: 'Inquiry not found' });

    const { status, adminNotes } = req.body || {};
    if (['new', 'reviewing', 'onboarding', 'approved', 'declined'].includes(status)) {
      inquiry.status = status;
    }
    if (typeof adminNotes === 'string') {
      inquiry.adminNotes = adminNotes.trim().slice(0, 1000);
    }
    inquiry.reviewedBy = req.governance.userId;
    inquiry.reviewedAt = new Date();
    await inquiry.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'institutional_inquiry_updated',
      category: 'institution',
      targetType: 'institutional_inquiry',
      targetId: String(inquiry._id),
      targetLabel: inquiry.institutionName,
      metadata: { status: inquiry.status },
      req,
    });

    res.json({ inquiry });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to update inquiry' });
  }
});

// GET /api/admin/governance/ambassadors - Review Student Ambassador applications & aggregate attribution counts
router.get('/ambassadors', requireAnyPermission('view_users', 'manage_users'), async (req, res) => {
  try {
    const filter = {
      deletedAt: null,
      ambassadorStatus: { $in: ['pending', 'approved', 'paused'] },
      ...(req.governance.role === 'college_admin' && req.governance.user?.institutionId
        ? { institutionId: req.governance.user.institutionId }
        : {}),
    };
    const applicants = await User.find(filter)
      .sort({ ambassadorAppliedAt: -1 })
      .limit(50)
      .select('full_name username email university department institutionId referralCode ambassadorStatus ambassadorMotivation ambassadorAppliedAt ambassadorApprovedAt')
      .lean();

    const applicantIds = applicants.map((a) => a._id);
    const refCounts = applicantIds.length
      ? await User.aggregate([
          { $match: { referredBy: { $in: applicantIds }, deletedAt: null } },
          {
            $group: {
              _id: '$referredBy',
              totalReferred: { $sum: 1 },
              onboardedReferred: { $sum: { $cond: ['$hasCompletedOnboarding', 1, 0] } },
            },
          },
        ])
      : [];
    const countMap = new Map(refCounts.map((r) => [String(r._id), r]));

    res.json({
      ambassadors: applicants.map((a) => ({
        ...a,
        totalReferred: countMap.get(String(a._id))?.totalReferred || 0,
        onboardedReferred: countMap.get(String(a._id))?.onboardedReferred || 0,
      })),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load ambassadors', error: err.message });
  }
});

// PATCH /api/admin/governance/ambassadors/:id - Approve or pause a Student Ambassador (no elevated admin privileges granted)
router.patch('/ambassadors/:id', requirePermission('manage_users'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const target = await User.findById(req.params.id);
    if (!target || target.deletedAt) return res.status(404).json({ message: 'User not found' });
    if (!checkInstitutionScope(req.governance, target.institutionId)) {
      return res.status(403).json({ message: 'College admins can only manage ambassadors within their assigned institution.' });
    }

    const nextStatus = req.body?.status;
    if (!['approved', 'paused', 'none'].includes(nextStatus)) {
      return res.status(400).json({ message: 'Invalid ambassador status. Expected approved, paused, or none.' });
    }

    target.ambassadorStatus = nextStatus;
    if (nextStatus === 'approved') {
      target.ambassadorApprovedAt = new Date();
      target.ambassadorApprovedBy = req.governance.userId;
    }
    await target.save();

    await recordAuditLog({
      actorId: req.governance.userId,
      actorEmail: req.governance.user.email,
      actorRole: req.governance.role,
      action: 'ambassador_status_updated',
      category: 'user',
      targetType: 'user',
      targetId: String(target._id),
      targetLabel: target.email,
      metadata: { ambassadorStatus: nextStatus },
      req,
    });

    res.json({
      updated: true,
      ambassadorStatus: target.ambassadorStatus,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update ambassador status', error: err.message });
  }
});

module.exports = router;
