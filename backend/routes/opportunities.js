const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const isNotBanned = require('../middleware/isNotBanned');
const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const JobReport = require('../models/JobReport');
const User = require('../models/User');
const CareerProfile = require('../models/CareerProfile');
const AlumniProfile = require('../models/AlumniProfile');
const CommunityMembership = require('../models/CommunityMembership');
const Resume = require('../models/Resume');
const UploadedDocument = require('../models/UploadedDocument');
const { evaluateOpportunityEligibility } = require('../services/opportunityEligibilityService');
const { onJobPublished } = require('../services/jobNotifications');
const { createNotification } = require('../services/notificationService');
const { buildSafeRegex } = require('../utils/regexSafety');
const { syncItem } = require('../services/placementSearchService');

function isValidSafeHttpUrl(val) {
  if (!val || typeof val !== 'string') return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function resolvePublisherAuth(userId, organizerCommunityId) {
  const user = await User.findById(userId).select('role recruiterProfile adminRole').lean();
  if (!user) return { allowed: false, reason: 'User not found' };

  if (user.role === 'admin' || user.adminRole === 'super' || user.adminRole === 'moderator') {
    return {
      allowed: true,
      sourceType: 'admin',
      verificationLevel: 'verified_organization',
      companyVerified: true,
      user
    };
  }

  if (user.role === 'recruiter') {
    if (user.recruiterProfile?.verificationStatus === 'verified') {
      return {
        allowed: true,
        sourceType: 'recruiter',
        verificationLevel: 'verified_organization',
        companyVerified: true,
        user
      };
    }
    return {
      allowed: false,
      reason: 'Recruiter account verification is required before publishing opportunities.'
    };
  }

  // Verified alumni sharing an opportunity
  const verifiedAlumni = await AlumniProfile.findOne({
    userId,
    verificationStatus: 'verified'
  }).lean();
  if (verifiedAlumni) {
    return {
      allowed: true,
      sourceType: 'alumni',
      verificationLevel: 'organizer_provided',
      companyVerified: false,
      user
    };
  }

  // Authorized community organizer posting for their community
  if (organizerCommunityId && mongoose.Types.ObjectId.isValid(organizerCommunityId)) {
    const mem = await CommunityMembership.findOne({
      community: organizerCommunityId,
      user: userId,
      status: 'active',
      role: { $in: ['owner', 'admin', 'moderator'] }
    }).lean();
    if (mem) {
      return {
        allowed: true,
        sourceType: 'community_organizer',
        verificationLevel: 'organizer_provided',
        companyVerified: false,
        user
      };
    }
  }

  return {
    allowed: false,
    reason: 'Only verified recruiters, placement/platform administrators, verified alumni, or community organizers can publish opportunities.'
  };
}

function buildEffectiveStatus(job) {
  if (job.status === 'published' && job.applicationDeadline && new Date(job.applicationDeadline) < new Date()) {
    return 'expired';
  }
  return job.status;
}

// GET /api/opportunities/metadata - Filter metadata for UI dropdowns
router.get('/metadata', async (req, res) => {
  try {
    const [departments, locations, jobTypes] = await Promise.all([
      Job.distinct('department', { status: 'published', department: { $nin: ['', null] } }),
      Job.distinct('location', { status: 'published', location: { $nin: ['', null] } }),
      Job.distinct('jobType', { status: 'published' })
    ]);
    res.json({
      departments: departments.sort(),
      locations: locations.sort(),
      jobTypes
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load opportunity metadata', error: err.message });
  }
});

// GET /api/opportunities/saved - Authenticated user's saved opportunities
router.get('/saved', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('savedJobs').lean();
    const savedIds = user?.savedJobs || [];
    if (savedIds.length === 0) return res.json({ jobs: [], opportunities: [] });

    const docs = await Job.find({ _id: { $in: savedIds } })
      .populate('postedBy', 'full_name username avatar_url recruiterProfile')
      .sort({ createdAt: -1 })
      .lean();

    const mapped = docs.map((j) => ({ ...j, status: buildEffectiveStatus(j), isSaved: true }));
    res.json({ jobs: mapped, opportunities: mapped });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load saved opportunities', error: err.message });
  }
});

// GET /api/opportunities/my-posted - Opportunities published/drafted by current publisher
router.get('/my-posted', authMiddleware, async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { postedBy: req.user.id };
    const docs = await Job.find(filter).sort({ updatedAt: -1 }).lean();
    const mapped = docs.map((j) => ({ ...j, status: buildEffectiveStatus(j) }));
    res.json({ jobs: mapped, opportunities: mapped });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load posted opportunities', error: err.message });
  }
});

// GET /api/opportunities/recommended - Personalized opportunity recommendations with honest eligibility
router.get('/recommended', authMiddleware, async (req, res) => {
  try {
    const [user, careerProfile] = await Promise.all([
      User.findById(req.user.id).select('department graduation_year skills verifiedSkills careerGoal savedJobs').lean(),
      CareerProfile.findOne({ userId: req.user.id }).lean()
    ]);

    const now = new Date();
    const activeJobs = await Job.find({
      status: 'published',
      $or: [
        { applicationDeadline: { $exists: false } },
        { applicationDeadline: null },
        { applicationDeadline: { $gte: now } }
      ]
    })
      .populate('postedBy', 'full_name username avatar_url recruiterProfile')
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();

    const savedSet = new Set((user?.savedJobs || []).map((id) => String(id)));
    const myApps = await JobApplication.find({ applicant: req.user.id }).select('job status').lean();
    const appMap = new Map(myApps.filter((a) => a.job).map((a) => [String(a.job), a.status]));

    const evaluated = activeJobs.map((job) => {
      const eligibility = evaluateOpportunityEligibility(job, user, careerProfile);
      return {
        ...job,
        eligibility,
        isSaved: savedSet.has(String(job._id)),
        myApplicationStatus: appMap.get(String(job._id)) || null
      };
    });

    // Never automatically hide opportunities solely due to incomplete profile
    const recommended = evaluated
      .filter((item) => item.eligibility.state !== 'not_eligible')
      .sort((a, b) => b.eligibility.matchScore - a.eligibility.matchScore)
      .slice(0, 20);

    res.json({ jobs: recommended, opportunities: recommended, total: recommended.length });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load recommended opportunities', error: err.message });
  }
});

// GET /api/opportunities - Discovery with multi-faceted filters, sorting & pagination
router.get('/', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const {
      search = '',
      location = '',
      workMode = '',
      jobType = '',
      opportunityType = '',
      experienceLevel = '',
      department = '',
      minSalary = '',
      maxSalary = '',
      deadlineBefore = '',
      eligibleOnly = '',
      sort = 'latest',
      page = '1',
      limit = '12'
    } = req.query;

    const now = new Date();
    const query = {
      status: 'published',
      $or: [
        { applicationDeadline: { $exists: false } },
        { applicationDeadline: null },
        { applicationDeadline: { $gte: now } }
      ]
    };

    const andClauses = [];

    if (search && String(search).trim()) {
      const safe = buildSafeRegex(String(search).trim().slice(0, 80), 'i');
      andClauses.push({
        $or: [
          { title: { $regex: safe } },
          { 'company.name': { $regex: safe } },
          { description: { $regex: safe } },
          { skills: { $regex: safe } },
          { location: { $regex: safe } }
        ]
      });
    }

    if (location && String(location).trim()) {
      const locRx = buildSafeRegex(String(location).trim().slice(0, 60), 'i');
      andClauses.push({ location: { $regex: locRx } });
    }

    const effectiveType = String(opportunityType || jobType || '').trim();
    if (effectiveType && effectiveType !== 'all') {
      andClauses.push({ jobType: effectiveType });
    }

    if (workMode && workMode !== 'all') {
      andClauses.push({ workMode: String(workMode).trim() });
    }

    if (experienceLevel && experienceLevel !== 'all') {
      andClauses.push({ experienceLevel: String(experienceLevel).trim() });
    }

    if (department && department !== 'all') {
      const deptRx = buildSafeRegex(String(department).trim().slice(0, 60), 'i');
      andClauses.push({
        $or: [
          { department: { $regex: deptRx } },
          { 'eligibility.departments': { $regex: deptRx } }
        ]
      });
    }

    if (minSalary && !Number.isNaN(Number(minSalary))) {
      andClauses.push({
        $or: [
          { 'salary.max': { $gte: Number(minSalary) } },
          { 'salary.min': { $gte: Number(minSalary) } }
        ]
      });
    }

    if (maxSalary && !Number.isNaN(Number(maxSalary))) {
      andClauses.push({ 'salary.min': { $lte: Number(maxSalary) } });
    }

    if (deadlineBefore) {
      const d = new Date(String(deadlineBefore));
      if (!Number.isNaN(d.getTime())) {
        andClauses.push({ applicationDeadline: { $lte: d, $gte: now } });
      }
    }

    if (andClauses.length > 0) {
      query.$and = andClauses;
    }

    let sortObj = { createdAt: -1 };
    if (sort === 'deadline') {
      sortObj = { applicationDeadline: 1, createdAt: -1 };
    }

    const pageNum = Math.max(parseInt(String(page), 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(String(limit), 10) || 12, 1), 50);
    const requiresComputedScan = Boolean(req.user?.id && (eligibleOnly === 'true' || sort === 'relevance'));

    let rawJobs = [];
    let dbTotalCount = null;
    if (requiresComputedScan) {
      rawJobs = await Job.find(query)
        .populate('postedBy', 'full_name username avatar_url recruiterProfile')
        .sort(sortObj)
        .limit(500)
        .lean();
    } else {
      const [pagedRows, totalDocs] = await Promise.all([
        Job.find(query)
          .populate('postedBy', 'full_name username avatar_url recruiterProfile')
          .sort(sortObj)
          .skip((pageNum - 1) * limitNum)
          .limit(limitNum)
          .lean(),
        Job.countDocuments(query)
      ]);
      rawJobs = pagedRows;
      dbTotalCount = totalDocs;
    }

    let user = null;
    let careerProfile = null;
    let savedSet = new Set();
    let appMap = new Map();

    if (req.user?.id) {
      const [u, cp, apps] = await Promise.all([
        User.findById(req.user.id).select('department graduation_year skills verifiedSkills careerGoal savedJobs').lean(),
        CareerProfile.findOne({ userId: req.user.id }).lean(),
        JobApplication.find({ applicant: req.user.id }).select('job status').lean()
      ]);
      user = u;
      careerProfile = cp;
      savedSet = new Set((u?.savedJobs || []).map((id) => String(id)));
      appMap = new Map(apps.filter((a) => a.job).map((a) => [String(a.job), a.status]));
    }

    let enriched = rawJobs.map((job) => {
      const eligibility = user ? evaluateOpportunityEligibility(job, user, careerProfile) : null;
      return {
        ...job,
        status: buildEffectiveStatus(job),
        eligibility,
        isSaved: savedSet.has(String(job._id)),
        myApplicationStatus: appMap.get(String(job._id)) || null
      };
    });

    if (eligibleOnly === 'true' && user) {
      enriched = enriched.filter((j) => j.eligibility?.state === 'appears_eligible' || j.eligibility?.state === 'possibly_eligible');
    }

    if (sort === 'relevance' && user) {
      enriched.sort((a, b) => (b.eligibility?.matchScore || 0) - (a.eligibility?.matchScore || 0));
    }

    const total = requiresComputedScan ? enriched.length : dbTotalCount;
    const totalPages = Math.max(Math.ceil(total / limitNum), 1);
    const paged = requiresComputedScan
      ? enriched.slice((pageNum - 1) * limitNum, pageNum * limitNum)
      : enriched;

    res.json({
      jobs: paged,
      opportunities: paged,
      total,
      page: pageNum,
      totalPages
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load opportunities', error: err.message });
  }
});

// GET /api/opportunities/:id/eligibility - Detailed eligibility & skill gap analysis
router.get('/:id/eligibility', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const [job, user, careerProfile] = await Promise.all([
      Job.findById(req.params.id).lean(),
      User.findById(req.user.id).select('department graduation_year skills verifiedSkills careerGoal').lean(),
      CareerProfile.findOne({ userId: req.user.id }).lean()
    ]);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    const eligibility = evaluateOpportunityEligibility(job, user, careerProfile);
    res.json({ opportunityId: job._id, eligibility });
  } catch (err) {
    res.status(500).json({ message: 'Failed to evaluate eligibility', error: err.message });
  }
});

// GET /api/opportunities/:id - Detailed opportunity view + verification + Q&A + similar roles
router.get('/:id', authMiddleware.optionalAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }

    const job = await Job.findById(req.params.id)
      .populate('postedBy', 'full_name username avatar_url recruiterProfile')
      .populate('questions.user', 'full_name username avatar_url')
      .populate('questions.answeredBy', 'full_name username')
      .lean();

    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    const isOwnerOrAdmin =
      req.user?.id && (String(job.postedBy?._id || job.postedBy) === req.user.id || req.user.role === 'admin');
    if (job.status === 'draft' && !isOwnerOrAdmin) {
      return res.status(404).json({ message: 'Opportunity not found' });
    }

    let eligibility = null;
    let isSaved = false;
    let myApplication = null;

    if (req.user?.id) {
      const [user, careerProfile, app] = await Promise.all([
        User.findById(req.user.id).select('department graduation_year skills verifiedSkills careerGoal savedJobs').lean(),
        CareerProfile.findOne({ userId: req.user.id }).lean(),
        JobApplication.findOne({ job: job._id, applicant: req.user.id }).lean()
      ]);
      eligibility = evaluateOpportunityEligibility(job, user, careerProfile);
      isSaved = Boolean((user?.savedJobs || []).some((id) => String(id) === String(job._id)));
      myApplication = app;
    }

    const similarOpportunities = await Job.find({
      _id: { $ne: job._id },
      status: 'published',
      $or: [
        { jobType: job.jobType },
        ...(job.skills?.length ? [{ skills: { $in: job.skills.slice(0, 5) } }] : [])
      ]
    })
      .sort({ createdAt: -1 })
      .limit(4)
      .select('title company location workMode jobType applicationDeadline verification')
      .lean();

    res.json({
      opportunity: {
        ...job,
        status: buildEffectiveStatus(job)
      },
      eligibility,
      isSaved,
      myApplication,
      similarOpportunities
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load opportunity details', error: err.message });
  }
});

// POST /api/opportunities - Create opportunity (draft or published) with strict role verification
router.post('/', authMiddleware, isNotBanned, async (req, res) => {
  try {
    const {
      title,
      company,
      location,
      workMode,
      jobType,
      experienceLevel,
      department,
      salary,
      description,
      companyOverview,
      responsibilities,
      qualifications,
      requiredSkills,
      preferredSkills,
      skills,
      requiredDocuments,
      selectionProcess,
      benefits,
      openings,
      applyMode,
      externalUrl,
      applicationInstructions,
      screeningQuestions,
      eligibility,
      officialSourceUrl,
      organizerCommunityId,
      applicationDeadline,
      status
    } = req.body;

    const authCheck = await resolvePublisherAuth(req.user.id, organizerCommunityId);
    if (!authCheck.allowed) {
      return res.status(403).json({ message: authCheck.reason });
    }

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Role title is required' });
    }
    if (!company?.name || !String(company.name).trim()) {
      return res.status(400).json({ message: 'Company or organization name is required' });
    }
    if (!description || !String(description).trim()) {
      return res.status(400).json({ message: 'Role description is required' });
    }

    if (externalUrl && !isValidSafeHttpUrl(externalUrl)) {
      return res.status(400).json({ message: 'External application link must use http:// or https://' });
    }
    if (company?.website && !isValidSafeHttpUrl(company.website)) {
      return res.status(400).json({ message: 'Company website must use http:// or https://' });
    }
    if (officialSourceUrl && !isValidSafeHttpUrl(officialSourceUrl)) {
      return res.status(400).json({ message: 'Official source URL must use http:// or https://' });
    }

    if ((applyMode === 'external' || applyMode === 'both') && !externalUrl) {
      return res.status(400).json({ message: 'Official external application link is required for external apply mode.' });
    }

    const desiredStatus = ['draft', 'published'].includes(status) ? status : 'published';
    const hasOfficialSource = Boolean(officialSourceUrl && isValidSafeHttpUrl(officialSourceUrl));
    const computedVerificationLevel = authCheck.companyVerified
      ? 'verified_organization'
      : hasOfficialSource
        ? 'official_source_linked'
        : authCheck.verificationLevel;

    const job = await Job.create({
      title: String(title).trim(),
      company: {
        name: String(company.name).trim(),
        logoUrl: company.logoUrl && isValidSafeHttpUrl(company.logoUrl) ? company.logoUrl.trim() : '',
        website: company.website ? company.website.trim() : '',
        industry: company.industry ? String(company.industry).trim() : '',
        verified: Boolean(authCheck.companyVerified)
      },
      location: location ? String(location).trim() : 'Remote',
      workMode: ['remote', 'hybrid', 'onsite'].includes(workMode) ? workMode : 'remote',
      jobType: jobType || 'internship',
      experienceLevel: experienceLevel || 'entry',
      department: department ? String(department).trim() : '',
      salary: salary ? {
        min: typeof salary.min === 'number' ? salary.min : undefined,
        max: typeof salary.max === 'number' ? salary.max : undefined,
        currency: salary.currency || 'INR',
        period: salary.period || 'yearly',
        negotiable: Boolean(salary.negotiable),
        verified: Boolean(authCheck.companyVerified && salary.verified)
      } : undefined,
      description: String(description).trim(),
      companyOverview: companyOverview ? String(companyOverview).trim() : '',
      responsibilities: Array.isArray(responsibilities) ? responsibilities.filter(Boolean) : [],
      qualifications: Array.isArray(qualifications) ? qualifications.filter(Boolean) : [],
      requiredSkills: Array.isArray(requiredSkills) ? requiredSkills.filter(Boolean) : [],
      preferredSkills: Array.isArray(preferredSkills) ? preferredSkills.filter(Boolean) : [],
      skills: Array.isArray(skills) ? skills.filter(Boolean) : [],
      requiredDocuments: Array.isArray(requiredDocuments) ? requiredDocuments.filter(Boolean) : [],
      selectionProcess: Array.isArray(selectionProcess) ? selectionProcess.filter(Boolean) : [],
      benefits: Array.isArray(benefits) ? benefits.filter(Boolean) : [],
      openings: openings ? Math.max(1, Number(openings)) : 1,
      applyMode: ['in-app', 'external', 'both'].includes(applyMode) ? applyMode : 'in-app',
      externalUrl: externalUrl ? externalUrl.trim() : undefined,
      applicationInstructions: applicationInstructions ? String(applicationInstructions).trim() : '',
      screeningQuestions: Array.isArray(screeningQuestions) ? screeningQuestions : [],
      eligibility: eligibility ? {
        departments: Array.isArray(eligibility.departments) ? eligibility.departments.filter(Boolean) : [],
        academicYears: Array.isArray(eligibility.academicYears) ? eligibility.academicYears.filter(Boolean) : [],
        minCgpa: typeof eligibility.minCgpa === 'number' ? eligibility.minCgpa : undefined,
        maxBacklogs: typeof eligibility.maxBacklogs === 'number' ? eligibility.maxBacklogs : undefined,
        notes: eligibility.notes ? String(eligibility.notes).trim() : ''
      } : undefined,
      verification: {
        level: computedVerificationLevel,
        verifiedBy: authCheck.companyVerified ? req.user.id : undefined,
        verifiedAt: authCheck.companyVerified ? new Date() : undefined,
        officialSourceUrl: hasOfficialSource ? officialSourceUrl.trim() : undefined,
        lastVerifiedAt: authCheck.companyVerified ? new Date() : undefined
      },
      sourceType: authCheck.sourceType,
      organizerCommunityId: organizerCommunityId && mongoose.Types.ObjectId.isValid(organizerCommunityId)
        ? organizerCommunityId
        : undefined,
      postedBy: req.user.id,
      applicationDeadline: applicationDeadline ? new Date(applicationDeadline) : undefined,
      status: desiredStatus
    });

    if (job.status === 'published') {
      onJobPublished(job);
      syncItem({
        itemType: 'Job',
        referenceId: job._id,
        title: `${job.title} at ${job.company.name}`,
        description: job.description.slice(0, 240),
        matchTags: job.skills || [],
        companyTags: [job.company.name],
        visibility: 'Public',
        url: `/opportunities/${job._id}`
      }).catch(() => {});
    }

    res.status(201).json({ opportunity: job, job });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create opportunity', error: err.message });
  }
});

// PUT /api/opportunities/:id - Edit opportunity (owner or admin only)
router.put('/:id', authMiddleware, isNotBanned, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    const isOwner = String(job.postedBy) === req.user.id;
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to edit this opportunity' });
    }

    const body = req.body || {};
    if (body.externalUrl && !isValidSafeHttpUrl(body.externalUrl)) {
      return res.status(400).json({ message: 'External application link must use http:// or https://' });
    }
    if (body.officialSourceUrl && !isValidSafeHttpUrl(body.officialSourceUrl)) {
      return res.status(400).json({ message: 'Official source URL must use http:// or https://' });
    }

    const updatableScalar = [
      'title', 'location', 'workMode', 'jobType', 'experienceLevel', 'department',
      'description', 'companyOverview', 'responsibilities', 'qualifications',
      'requiredSkills', 'preferredSkills', 'skills', 'requiredDocuments',
      'selectionProcess', 'benefits', 'applyMode', 'externalUrl', 'applicationInstructions',
      'screeningQuestions', 'eligibility'
    ];

    for (const key of updatableScalar) {
      if (body[key] !== undefined) {
        job[key] = body[key];
      }
    }

    if (body.company?.name) {
      job.company.name = String(body.company.name).trim();
      if (body.company.website && isValidSafeHttpUrl(body.company.website)) {
        job.company.website = body.company.website.trim();
      }
      if (body.company.industry !== undefined) {
        job.company.industry = String(body.company.industry).trim();
      }
    }

    if (body.salary) {
      job.salary = {
        ...(job.salary?.toObject ? job.salary.toObject() : job.salary || {}),
        min: body.salary.min,
        max: body.salary.max,
        currency: body.salary.currency || job.salary?.currency || 'INR',
        period: body.salary.period || job.salary?.period || 'yearly',
        negotiable: Boolean(body.salary.negotiable),
        verified: isAdmin ? Boolean(body.salary.verified) : Boolean(job.salary?.verified)
      };
    }

    if (body.openings !== undefined) {
      job.openings = Math.max(1, Number(body.openings) || 1);
    }
    if (body.applicationDeadline !== undefined) {
      job.applicationDeadline = body.applicationDeadline ? new Date(body.applicationDeadline) : undefined;
    }
    if (body.officialSourceUrl !== undefined) {
      job.verification = {
        ...(job.verification?.toObject ? job.verification.toObject() : job.verification || {}),
        officialSourceUrl: body.officialSourceUrl ? String(body.officialSourceUrl).trim() : undefined
      };
    }
    if (body.status && ['draft', 'published', 'paused', 'closed', 'expired'].includes(body.status)) {
      const wasPublished = job.status === 'published';
      job.status = body.status;
      if (!wasPublished && job.status === 'published') {
        onJobPublished(job);
      }
    }

    await job.save();
    res.json({ opportunity: job, job });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update opportunity', error: err.message });
  }
});

// PATCH /api/opportunities/:id/status - Lifecycle transition (publish, pause, close, expire)
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const { status } = req.body;
    const allowed = ['draft', 'published', 'paused', 'closed', 'expired'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: `Invalid status. Allowed: ${allowed.join(', ')}` });
    }

    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    if (String(job.postedBy) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized to change opportunity status' });
    }

    const wasPublished = job.status === 'published';
    job.status = status;
    await job.save();

    if (!wasPublished && status === 'published') {
      onJobPublished(job);
    }

    res.json({ opportunity: job });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update status', error: err.message });
  }
});

// PATCH /api/opportunities/:id/verify - Admin verification status update
router.patch('/:id/verify', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin privileges required for verification' });
    }
    const { level, officialSourceUrl, verifySalary } = req.body;
    const allowedLevels = [
      'verified_organization',
      'official_source_linked',
      'organizer_provided',
      'awaiting_verification',
      'under_review'
    ];
    if (!allowedLevels.includes(level)) {
      return res.status(400).json({ message: 'Invalid verification level' });
    }
    if (officialSourceUrl && !isValidSafeHttpUrl(officialSourceUrl)) {
      return res.status(400).json({ message: 'Official source URL must use http:// or https://' });
    }

    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    job.verification = {
      ...(job.verification?.toObject ? job.verification.toObject() : job.verification || {}),
      level,
      verifiedBy: req.user.id,
      verifiedAt: new Date(),
      lastVerifiedAt: new Date(),
      officialSourceUrl: officialSourceUrl || job.verification?.officialSourceUrl
    };
    job.company.verified = level === 'verified_organization';
    if (typeof verifySalary === 'boolean' && job.salary) {
      job.salary.verified = verifySalary;
    }

    await job.save();
    res.json({ opportunity: job });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update verification', error: err.message });
  }
});

// POST /api/opportunities/:id/save
router.post('/:id/save', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const jobExists = await Job.exists({ _id: req.params.id });
    if (!jobExists) return res.status(404).json({ message: 'Opportunity not found' });

    await User.findByIdAndUpdate(req.user.id, {
      $addToSet: { savedJobs: req.params.id }
    });
    res.json({ saved: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to save opportunity', error: err.message });
  }
});

// DELETE /api/opportunities/:id/save
router.delete('/:id/save', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    await User.findByIdAndUpdate(req.user.id, {
      $pull: { savedJobs: req.params.id }
    });
    res.json({ saved: false });
  } catch (err) {
    res.status(500).json({ message: 'Failed to remove saved opportunity', error: err.message });
  }
});

// POST /api/opportunities/:id/apply - Apply internally or record an external application
router.post('/:id/apply', authMiddleware, isNotBanned, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    if (job.status !== 'published') {
      return res.status(400).json({ message: `Applications are not currently open (${job.status}).` });
    }
    if (job.applicationDeadline && new Date(job.applicationDeadline) < new Date()) {
      return res.status(400).json({ message: 'Application deadline for this opportunity has passed.' });
    }

    const existing = await JobApplication.findOne({ job: job._id, applicant: req.user.id });
    if (existing) {
      return res.status(409).json({ message: 'You have already applied or tracked this opportunity.', application: existing });
    }

    const {
      applyMode,
      resumeId,
      resumeFileId,
      coverLetter,
      screeningAnswers,
      personalNotes
    } = req.body || {};

    const chosenMode = applyMode === 'external'
      ? 'external'
      : job.applyMode === 'external'
        ? 'external'
        : 'in-app';

    let verifiedResumeId;
    let verifiedResumeSnapshot;
    if (resumeId && mongoose.Types.ObjectId.isValid(resumeId)) {
      const resumeDoc = await Resume.findOne({ _id: resumeId, user_id: req.user.id }).lean();
      if (!resumeDoc) {
        return res.status(403).json({ message: 'Selected resume does not belong to you.' });
      }
      verifiedResumeId = resumeDoc._id;
      verifiedResumeSnapshot = { title: resumeDoc.title, updatedAt: resumeDoc.updated_at || resumeDoc.updatedAt };
    }

    let verifiedFileId;
    if (resumeFileId && mongoose.Types.ObjectId.isValid(resumeFileId)) {
      const fileDoc = await UploadedDocument.findOne({
        _id: resumeFileId,
        ownerId: req.user.id,
        category: 'resume'
      }).lean();
      if (!fileDoc) {
        return res.status(403).json({ message: 'Selected resume file does not belong to you.' });
      }
      verifiedFileId = fileDoc._id;
    }

    const application = await JobApplication.create({
      job: job._id,
      applicant: req.user.id,
      applyMode: chosenMode,
      applicationSource: chosenMode === 'external' ? 'external' : job.sourceType === 'alumni' ? 'alumni_referral' : 'internal',
      externalUrl: chosenMode === 'external' ? job.externalUrl : undefined,
      resumeId: verifiedResumeId,
      resumeFileId: verifiedFileId,
      resumeSnapshot: verifiedResumeSnapshot,
      coverLetter: coverLetter ? String(coverLetter).trim() : undefined,
      screeningAnswers: Array.isArray(screeningAnswers) ? screeningAnswers : [],
      studentManaged: chosenMode === 'external',
      personalNotes: personalNotes ? String(personalNotes).trim() : undefined,
      appliedAt: new Date(),
      status: 'applied',
      statusHistory: [{
        eventType: 'application_submitted',
        status: 'applied',
        changedAt: new Date(),
        changedBy: req.user.id,
        note: chosenMode === 'external'
          ? 'Student logged external application (external statuses require manual updates)'
          : 'Application submitted via StudentHub'
      }]
    });

    await Job.findByIdAndUpdate(job._id, { $inc: { applicantCount: 1 } });

    if (job.postedBy && chosenMode === 'in-app' && String(job.postedBy) !== req.user.id) {
      createNotification({
        userId: job.postedBy,
        type: 'opportunity_application_received',
        message: `New application received for ${job.title} (${job.company?.name || 'Opportunity'}).`,
        actionUrl: `/opportunities/${job._id}`,
        relatedJob: job._id
      }).catch(() => {});
    }

    res.status(201).json({ application });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Duplicate application prevented.' });
    }
    res.status(500).json({ message: 'Failed to submit application', error: err.message });
  }
});

// GET /api/opportunities/:id/applicants - Publisher or Admin reviews applicants for their opportunity
router.get('/:id/applicants', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const job = await Job.findById(req.params.id).lean();
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    if (String(job.postedBy) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the opportunity publisher or admin can review applicants' });
    }

    const apps = await JobApplication.find({ job: job._id })
      .populate('applicant', 'full_name username email avatar_url department graduation_year')
      .populate('resumeId', 'title')
      .populate('resumeFileId', 'originalName versionLabel mimeType size')
      .sort({ createdAt: -1 })
      .lean();

    // Respect student personalNotes privacy: never expose private student personalNotes to recruiters
    const safeApps = apps.map((app) => {
      const copy = { ...app };
      if (String(app.applicant?._id || app.applicant) !== req.user.id) {
        delete copy.personalNotes;
      }
      return copy;
    });

    res.json({ applicants: safeApps });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch applicants', error: err.message });
  }
});

// PATCH /api/opportunities/:id/applicants/:appId - Publisher or Admin updates applicant status
router.patch('/:id/applicants/:appId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id) || !mongoose.Types.ObjectId.isValid(req.params.appId)) {
      return res.status(400).json({ message: 'Invalid ID' });
    }
    const job = await Job.findById(req.params.id).lean();
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });
    if (String(job.postedBy) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the publisher or admin can update applicant stage' });
    }

    const { status, note, assessmentDate, interviewDate } = req.body || {};
    const allowed = ['under_review', 'assessment', 'shortlisted', 'interview', 'offered', 'rejected', 'hired'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: `Invalid stage update. Allowed: ${allowed.join(', ')}` });
    }

    const app = await JobApplication.findOne({ _id: req.params.appId, job: job._id });
    if (!app) return res.status(404).json({ message: 'Application not found' });

    app.status = status;
    if (assessmentDate) app.assessmentDate = new Date(assessmentDate);
    if (interviewDate) app.interviewDate = new Date(interviewDate);
    app.statusHistory.push({
      eventType: 'status_changed',
      status,
      changedAt: new Date(),
      changedBy: req.user.id,
      note: note ? String(note).trim() : `Stage updated to ${status.replace('_', ' ')}`
    });
    await app.save();

    createNotification({
      userId: app.applicant,
      type: 'application_status_updated',
      message: `Your application for ${job.title} (${job.company?.name || 'Opportunity'}) moved to ${status.replace('_', ' ')}.`,
      actionUrl: `/opportunities/applications`,
      relatedJob: job._id
    }).catch(() => {});

    res.json({ application: app });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update applicant status', error: err.message });
  }
});

// POST /api/opportunities/:id/questions - Ask a question on an opportunity
router.post('/:id/questions', authMiddleware, isNotBanned, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 1000) {
      return res.status(400).json({ message: 'Question (1-1000 chars) is required' });
    }
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    job.questions.push({ user: req.user.id, question, createdAt: new Date() });
    await job.save();
    await job.populate('questions.user', 'full_name username avatar_url');
    res.status(201).json({ questions: job.questions });
  } catch (err) {
    res.status(500).json({ message: 'Failed to post question', error: err.message });
  }
});

// POST /api/opportunities/:id/questions/:qid/answer - Answer a question (publisher/admin)
router.post('/:id/questions/:qid/answer', authMiddleware, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });
    if (String(job.postedBy) !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the publisher or admin can answer' });
    }
    const q = job.questions.id(req.params.qid);
    if (!q) return res.status(404).json({ message: 'Question not found' });

    const answer = typeof req.body?.answer === 'string' ? req.body.answer.trim() : '';
    if (!answer) return res.status(400).json({ message: 'Answer text is required' });

    q.answer = answer;
    q.answeredBy = req.user.id;
    q.answeredAt = new Date();
    await job.save();
    res.json({ questions: job.questions });
  } catch (err) {
    res.status(500).json({ message: 'Failed to answer question', error: err.message });
  }
});

// POST /api/opportunities/:id/report - Report misleading/inaccurate listing
router.post('/:id/report', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }
    const { reason, details } = req.body || {};
    const validReasons = ['spam', 'fraud_scam', 'misleading', 'discriminatory', 'other'];
    const safeReason = validReasons.includes(reason) ? reason : 'misleading';

    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Opportunity not found' });

    const report = await JobReport.create({
      targetType: 'job',
      targetId: job._id,
      targetModel: 'Job',
      reportedBy: req.user.id,
      reason: safeReason,
      details: details ? String(details).trim().slice(0, 1000) : ''
    });

    try {
      const GovernanceReport = require('../models/GovernanceReport');
      await GovernanceReport.create({
        category: 'misleading_opportunity',
        targetType: 'opportunity',
        targetId: String(job._id),
        targetUserId: job.postedBy || null,
        targetTitle: job.title,
        reporterId: req.user.id,
        reason: `Opportunity flagged (${safeReason})`,
        details: details ? String(details).trim().slice(0, 1000) : '',
        priority: safeReason === 'fraud_scam' ? 'high' : 'medium',
        status: 'submitted',
        statusHistory: [{ fromStatus: null, toStatus: 'submitted', action: 'report_submitted', reason: safeReason, actorId: req.user.id, actorName: 'Reporter (Protected)', actorRole: 'reporter' }],
      });
    } catch {
      // Ignore duplicate GovernanceReport mirrors safely
    }

    const pendingCount = await JobReport.countDocuments({ targetId: job._id, status: 'pending' });
    if (pendingCount >= 2 && job.verification?.level !== 'under_review') {
      job.verification = {
        ...(job.verification?.toObject ? job.verification.toObject() : job.verification || {}),
        level: 'under_review'
      };
      await job.save();
    }

    res.status(201).json({ report, message: 'Report submitted for moderation review' });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'You have already reported this opportunity' });
    }
    res.status(500).json({ message: 'Failed to submit report', error: err.message });
  }
});

module.exports = router;
