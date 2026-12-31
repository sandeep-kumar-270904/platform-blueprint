const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const JobReport = require('../models/JobReport');
const User = require('../models/User');
const Notification = require('../models/Notification');
const JobAlert = require('../models/JobAlert');
const CompanyFollow = require('../models/CompanyFollow');
const { GovernanceAuditLog, recordAuditLog } = require('../models/GovernanceAuditLog');
const { buildSafeRegex } = require('../utils/regexSafety');
const { createNotification } = require('../services/notificationService');
const { onJobPublished } = require('../services/jobNotifications');

// GET /api/admin/career-opportunities/overview
router.get('/overview', authMiddleware, requirePermission('opportunities.manage'), async (req, res) => {
  try {

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      publishedJobs, draftJobs, closedJobs, underReviewJobs, recentJobs,
      totalApps, appsStatusRaw, recentApps,
      pendingReports, pendingVerifications, bannedUsers,
      totalNotifs, failedEmails,
      totalSavedJobsAgg, totalAlerts, totalFollows,
      visibleCandidates, totalProfileViewsAgg,
      recentEvents
    ] = await Promise.all([
      // Jobs
      Job.countDocuments({ status: 'published' }),
      Job.countDocuments({ status: 'draft' }),
      Job.countDocuments({ status: 'closed' }),
      Job.countDocuments({ status: 'under_review' }),
      Job.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      
      // Applications
      JobApplication.countDocuments(),
      JobApplication.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]),
      JobApplication.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),

      // Moderation
      JobReport.countDocuments({ status: 'pending' }),
      User.countDocuments({ 'recruiterProfile.verificationStatus': 'pending' }),
      User.countDocuments({ banned: true }),

      // Notifications
      Notification.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      Notification.countDocuments({ emailSent: false, emailFailureReason: { $exists: true, $ne: null }, createdAt: { $gte: sevenDaysAgo } }),

      // Engagement
      User.aggregate([
        { $project: { count: { $size: { $ifNull: ["$savedJobs", []] } } } },
        { $group: { _id: null, total: { $sum: "$count" } } }
      ]),
      JobAlert.countDocuments({ active: true }),
      CompanyFollow.countDocuments(),

      // Candidate Visibility
      User.countDocuments({ 'careerVisibility.visibleToRecruiters': true }),
      User.aggregate([
        { $group: { _id: null, total: { $sum: "$careerVisibility.profileViewCount" } } }
      ]),
      
      // Recent Activity (Lightweight Union)
      // We will fetch 5 of each and sort in memory
      Promise.all([
        Job.find().sort({ createdAt: -1 }).limit(5).select('title company createdAt status').lean(),
        JobReport.find().sort({ createdAt: -1 }).limit(5).populate('reportedBy', 'full_name').select('reason status createdAt').lean(),
        User.find({ 'recruiterProfile.verificationStatus': { $exists: true } }).sort({ updatedAt: -1 }).limit(5).select('full_name recruiterProfile updatedAt').lean()
      ])
    ]);

    const appsStatus = appsStatusRaw.reduce((acc, curr) => {
      acc[curr._id] = curr.count;
      return acc;
    }, {});

    const totalSavedJobs = totalSavedJobsAgg[0]?.total || 0;
    const totalProfileViews = totalProfileViewsAgg[0]?.total || 0;

    // Combine recent events
    let activityFeed = [];
    recentEvents[0].forEach(job => activityFeed.push({ type: 'job', action: `Job ${job.title} created`, date: job.createdAt }));
    recentEvents[1].forEach(report => activityFeed.push({ type: 'report', action: `Report filed by ${report.reportedBy?.full_name}: ${report.reason}`, date: report.createdAt }));
    recentEvents[2].forEach(user => activityFeed.push({ type: 'verification', action: `Recruiter ${user.full_name} verification: ${user.recruiterProfile?.verificationStatus}`, date: user.updatedAt }));
    
    activityFeed.sort((a, b) => new Date(b.date) - new Date(a.date));
    activityFeed = activityFeed.slice(0, 15);

    // Campus Insights - reuse the logic or fetch from DB
    // We can just fetch the raw data directly here since it's admin facing
    const topSkillsAgg = await Job.aggregate([
      { $match: { status: 'published' } },
      { $unwind: "$skills" },
      { $group: { _id: "$skills", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]);
    const topCompaniesAgg = await Job.aggregate([
      { $match: { status: 'published' } },
      { $group: { _id: "$company.name", jobCount: { $sum: 1 } } },
      { $sort: { jobCount: -1 } },
      { $limit: 5 }
    ]);

    res.json({
      jobs: { published: publishedJobs, draft: draftJobs, closed: closedJobs, underReview: underReviewJobs, recent: recentJobs },
      applications: { total: totalApps, recent: recentApps, status: appsStatus },
      moderation: { pendingReports, pendingVerifications, bannedUsers },
      notifications: { totalSent: totalNotifs, failedEmails },
      engagement: { savedJobs: totalSavedJobs, jobAlerts: totalAlerts, companyFollows: totalFollows },
      visibility: { visibleCandidates, totalProfileViews },
      activityFeed,
      insights: { topSkills: topSkillsAgg, topCompanies: topCompaniesAgg }
    });
  } catch (err) {
    console.error('Overview Error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/admin/career-opportunities/consistency-check
router.get('/consistency-check', authMiddleware, requirePermission('opportunities.manage'), async (req, res) => {
  try {

    const issues = {
      orphanedApplications: [],
      applicantCountMismatches: [],
      alertsForBannedUsers: [],
      silentEmailFailures: []
    };

    // 1. Orphaned Applications
    const allApps = await JobApplication.find().select('job applicant');
    for (const app of allApps) {
      const jobExists = await Job.exists({ _id: app.job });
      if (!jobExists) {
        issues.orphanedApplications.push(`Application ${app._id} references missing Job ${app.job}`);
      }
    }

    // 2. applicantCount Mismatches
    const jobs = await Job.find().select('title applicantCount');
    for (const job of jobs) {
      const actualCount = await JobApplication.countDocuments({ job: job._id, status: { $ne: 'withdrawn' } });
      if ((job.applicantCount || 0) !== actualCount) {
        issues.applicantCountMismatches.push(`Job ${job._id} ("${job.title}") has applicantCount ${job.applicantCount || 0} but actual is ${actualCount}`);
      }
    }

    // 3. Alerts for banned users
    const alerts = await JobAlert.find({ active: true }).populate('user', 'banned');
    for (const alert of alerts) {
      if (alert.user && alert.user.banned) {
        issues.alertsForBannedUsers.push(`Alert ${alert._id} belongs to banned user ${alert.user._id}`);
      }
    }

    // 4. Silent email failures (channel includes email but not sent, and no failure reason)
    const silentFailures = await Notification.find({
      channel: { $in: ['email', 'both'] },
      emailSent: false,
      emailFailureReason: { $exists: false }
    }).select('_id type createdAt');
    
    silentFailures.forEach(f => {
      issues.silentEmailFailures.push(`Notification ${f._id} of type ${f.type} failed silently (no emailSent and no failureReason)`);
    });

    res.json(issues);
  } catch (err) {
    console.error('Consistency Check Error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

const OPPORTUNITY_ALLOWED_STATUSES = [
  'draft',
  'pending_review',
  'under_review',
  'approved',
  'published',
  'rejected',
  'paused',
  'closed',
  'archived',
];

function isValidSafeHttpUrl(val) {
  if (!val || typeof val !== 'string') return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// GET /api/admin/career-opportunities/jobs - Paginated opportunity review & management queue
router.get('/jobs', authMiddleware, requirePermission('opportunities.manage'), async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const q = String(req.query.q || '').trim().slice(0, 80);
    const sourceType = String(req.query.sourceType || 'all');
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    const filter = {};
    if (status === 'pending') {
      filter.status = { $in: ['pending_review', 'under_review'] };
    } else if (status !== 'all') {
      filter.status = status;
    }
    if (sourceType !== 'all') {
      filter.sourceType = sourceType;
    }
    if (q) {
      const rx = buildSafeRegex(q, 'i');
      filter.$or = [{ title: rx }, { 'company.name': rx }, { location: rx }, { department: rx }];
    }

    const [jobs, total] = await Promise.all([
      Job.find(filter)
        .populate('postedBy', 'full_name username email department')
        .populate('lastReviewedBy', 'full_name username governanceRole')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Job.countDocuments(filter),
    ]);

    res.json({ jobs, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load opportunities queue', error: err.message });
  }
});

// POST /api/admin/career-opportunities/jobs - Admin creates or directly publishes an opportunity
router.post('/jobs', authMiddleware, requirePermission('opportunities.manage'), async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.title?.trim() || !b.companyName?.trim() || !b.description?.trim()) {
      return res.status(400).json({ message: 'Title, companyName, and description are required.' });
    }
    const targetStatus = ['draft', 'approved', 'published'].includes(b.status) ? b.status : 'published';
    const actorName = req.governance?.user?.full_name || req.governance?.user?.username || 'Placement Admin';
    const actorRole = req.governance?.role || 'placement_admin';
    const verificationLevel = b.verificationLevel || 'verified_organization';

    const job = await Job.create({
      title: String(b.title).trim().slice(0, 180),
      company: {
        name: String(b.companyName).trim().slice(0, 160),
        website: isValidSafeHttpUrl(b.companyWebsite) ? String(b.companyWebsite).trim() : '',
        verified: verificationLevel === 'verified_organization' || verificationLevel === 'official_source_linked',
      },
      location: String(b.location || 'On Campus').trim().slice(0, 140),
      workMode: ['remote', 'hybrid', 'onsite'].includes(b.workMode) ? b.workMode : 'onsite',
      jobType: b.jobType || 'campus-placement',
      department: String(b.department || '').trim(),
      description: String(b.description).trim(),
      applicationDeadline: b.applicationDeadline ? new Date(b.applicationDeadline) : undefined,
      eligibility: {
        departments: Array.isArray(b.eligibleDepartments) ? b.eligibleDepartments.filter(Boolean) : [],
        academicYears: Array.isArray(b.eligibleAcademicYears) ? b.eligibleAcademicYears.filter(Boolean) : [],
        minCgpa: b.minCgpa !== undefined && b.minCgpa !== '' && b.minCgpa !== null ? Number(b.minCgpa) : undefined,
        maxBacklogs: b.maxBacklogs !== undefined && b.maxBacklogs !== '' && b.maxBacklogs !== null ? Number(b.maxBacklogs) : undefined,
        notes: String(b.eligibilityNotes || '').trim(),
      },
      verification: {
        level: verificationLevel,
        verifiedBy: req.user.id,
        verifiedAt: new Date(),
        officialSourceUrl: isValidSafeHttpUrl(b.officialSourceUrl) ? String(b.officialSourceUrl).trim() : '',
        lastVerifiedAt: new Date(),
      },
      sourceType: b.sourceType || 'placement_cell',
      postedBy: req.user.id,
      status: targetStatus,
      lastReviewedBy: req.user.id,
      lastReviewedAt: new Date(),
      publicationHistory: [
        {
          fromStatus: '',
          toStatus: targetStatus,
          action: targetStatus === 'published' ? 'published_by_admin' : `created_${targetStatus}`,
          reason: 'Created via Placement & Opportunity Administration',
          actorId: req.user.id,
          actorName,
          actorRole,
        },
      ],
    });

    await recordAuditLog({
      actorId: req.governance?.userId || req.user.id,
      actorEmail: req.governance?.user?.email || '',
      actorRole,
      action: `opportunity_${targetStatus}`,
      category: 'placement',
      targetType: 'opportunity',
      targetId: String(job._id),
      targetLabel: `${job.title} (${job.company.name})`,
      metadata: { status: targetStatus, verificationLevel },
      req,
    });

    if (targetStatus === 'published') {
      onJobPublished(job).catch(() => {});
    }

    res.status(201).json({ job });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create opportunity', error: err.message });
  }
});

// PATCH /api/admin/career-opportunities/jobs/:id - Review, approve, publish, reject, archive, or edit eligibility/verification
router.patch('/jobs/:id', authMiddleware, requirePermission('opportunities.manage'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    const b = req.body || {};
    const previousStatus = job.status;
    const actorName = req.governance?.user?.full_name || req.governance?.user?.username || 'Administrator';
    const actorRole = req.governance?.role || 'placement_admin';

    if (typeof b.title === 'string' && b.title.trim()) job.title = b.title.trim().slice(0, 180);
    if (typeof b.description === 'string' && b.description.trim()) job.description = b.description.trim();
    if (typeof b.location === 'string' && b.location.trim()) job.location = b.location.trim().slice(0, 140);
    if (['remote', 'hybrid', 'onsite'].includes(b.workMode)) job.workMode = b.workMode;
    if (typeof b.department === 'string') job.department = b.department.trim();
    if (b.applicationDeadline !== undefined) {
      job.applicationDeadline = b.applicationDeadline ? new Date(b.applicationDeadline) : undefined;
    }

    if (b.eligibility && typeof b.eligibility === 'object') {
      job.eligibility = {
        departments: Array.isArray(b.eligibility.departments)
          ? b.eligibility.departments.map((s) => String(s).trim()).filter(Boolean)
          : job.eligibility?.departments || [],
        academicYears: Array.isArray(b.eligibility.academicYears)
          ? b.eligibility.academicYears.map((s) => String(s).trim()).filter(Boolean)
          : job.eligibility?.academicYears || [],
        minCgpa:
          b.eligibility.minCgpa === null || b.eligibility.minCgpa === ''
            ? undefined
            : b.eligibility.minCgpa !== undefined
              ? Number(b.eligibility.minCgpa)
              : job.eligibility?.minCgpa,
        maxBacklogs:
          b.eligibility.maxBacklogs === null || b.eligibility.maxBacklogs === ''
            ? undefined
            : b.eligibility.maxBacklogs !== undefined
              ? Number(b.eligibility.maxBacklogs)
              : job.eligibility?.maxBacklogs,
        notes:
          b.eligibility.notes !== undefined
            ? String(b.eligibility.notes).trim()
            : job.eligibility?.notes || '',
      };
    }

    if (b.verification && typeof b.verification === 'object') {
      const level = b.verification.level || job.verification?.level || 'awaiting_verification';
      job.verification = {
        level,
        verifiedBy: req.user.id,
        verifiedAt: new Date(),
        lastVerifiedAt: new Date(),
        officialSourceUrl:
          b.verification.officialSourceUrl !== undefined
            ? isValidSafeHttpUrl(b.verification.officialSourceUrl)
              ? String(b.verification.officialSourceUrl).trim()
              : ''
            : job.verification?.officialSourceUrl || '',
      };
      if (job.company) {
        job.company.verified = level === 'verified_organization' || level === 'official_source_linked';
      }
    }

    let statusChanged = false;
    if (b.status && OPPORTUNITY_ALLOWED_STATUSES.includes(b.status)) {
      if (b.status === 'rejected' && !String(b.reason || '').trim()) {
        return res.status(400).json({ message: 'Rejection reason is required when rejecting an opportunity.' });
      }
      if (b.status !== previousStatus) {
        statusChanged = true;
        job.status = b.status;
        if (b.status === 'rejected') {
          job.rejectionReason = String(b.reason || '').trim().slice(0, 600);
        }
        job.lastReviewedBy = req.user.id;
        job.lastReviewedAt = new Date();
        job.publicationHistory = job.publicationHistory || [];
        job.publicationHistory.push({
          fromStatus: previousStatus,
          toStatus: b.status,
          action: b.action || `status_${b.status}`,
          reason: String(b.reason || '').trim().slice(0, 500),
          actorId: req.user.id,
          actorName,
          actorRole,
        });
      }
    } else if (b.eligibility || b.verification || b.title || b.applicationDeadline) {
      job.publicationHistory = job.publicationHistory || [];
      job.publicationHistory.push({
        fromStatus: previousStatus,
        toStatus: job.status,
        action: 'metadata_edited',
        reason: String(b.reason || 'Administrative configuration update').trim().slice(0, 500),
        actorId: req.user.id,
        actorName,
        actorRole,
      });
    }

    await job.save();

    await recordAuditLog({
      actorId: req.governance?.userId || req.user.id,
      actorEmail: req.governance?.user?.email || '',
      actorRole,
      action: statusChanged ? `opportunity_${job.status}` : 'opportunity_updated',
      category: 'placement',
      targetType: 'opportunity',
      targetId: String(job._id),
      targetLabel: `${job.title} (${job.company?.name || 'Employer'})`,
      metadata: { previousStatus, nextStatus: job.status, reason: b.reason || '' },
      req,
    });

    if (statusChanged && job.postedBy && String(job.postedBy) !== String(req.user.id)) {
      createNotification({
        userId: job.postedBy,
        actorId: req.user.id,
        type: 'opportunity_status_updated',
        relatedJob: job._id,
        message: `Opportunity "${job.title}" status updated to ${job.status.replace('_', ' ')}.${job.status === 'rejected' && job.rejectionReason ? ` Reason: ${job.rejectionReason}` : ''}`,
        actionUrl: '/opportunities',
      }).catch(() => {});
    }

    if (statusChanged && job.status === 'published' && previousStatus !== 'published') {
      onJobPublished(job).catch(() => {});
    }

    const updated = await Job.findById(job._id)
      .populate('postedBy', 'full_name username email department')
      .populate('lastReviewedBy', 'full_name username governanceRole')
      .lean();

    res.json({ job: updated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update opportunity', error: err.message });
  }
});

// GET /api/admin/career-opportunities/jobs/:id/history - Publication & review audit trail
router.get('/jobs/:id/history', authMiddleware, requirePermission('opportunities.manage'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const [job, auditLogs] = await Promise.all([
      Job.findById(req.params.id).select('title company status publicationHistory lastReviewedAt').lean(),
      GovernanceAuditLog.find({ targetType: 'opportunity', targetId: String(req.params.id) })
        .sort({ createdAt: -1 })
        .limit(20)
        .select('-ipAddress -userAgent')
        .lean(),
    ]);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });
    res.json({ job, auditLogs });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load opportunity history', error: err.message });
  }
});

module.exports = router;
