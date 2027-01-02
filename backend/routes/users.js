const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const { recordProductEvent } = require('../services/productAnalyticsService');
const User = require('../models/User');
const Connection = require('../models/Connection');
const StudyGroup = require('../models/StudyGroup');
const Team = require('../models/Team');
const Review = require('../models/Review');
const CollegeQuestion = require('../models/CollegeQuestion');
const CollegeAnswer = require('../models/CollegeAnswer');
const { getTrendingSkillGaps, getMyTeams, getMyApplications, getUserLeaderboard } = require('../controllers/teamController');
const {
  toIdString,
  getBlockedIdSet,
  isEitherBlocked,
  getConnectionState,
  getEffectivePrivacy,
  formatDiscoverableUser,
  canUsersMessage
} = require('../services/socialPrivacyService');

const DISCOVER_PROJECTION =
  'username full_name avatar_url bio role university department degree graduation_year batch skills nonTechnicalSkills preferredTechnologies careerInterests domainsOfInterest interestTags institutionVerified privacySettings lastActiveAt blocked_users blockedUsers banned deletedAt';

function normalizeTagArray(input, maxItems = 30, maxLen = 60) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of input) {
    const val = String(raw || '').trim().slice(0, maxLen);
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
    if (out.length >= maxItems) break;
  }
  return out;
}

function normalizeSkillObjects(input, maxItems = 30) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const item of input) {
    const skillName = String(typeof item === 'string' ? item : item?.skillName || '').trim().slice(0, 60);
    if (!skillName) continue;
    const key = skillName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const sourceCourses = Array.isArray(item?.sourceCourses) ? item.sourceCourses : undefined;
    out.push(sourceCourses ? { skillName, sourceCourses } : { skillName });
    if (out.length >= maxItems) break;
  }
  return out;
}

function isValidSafeAvatarUrl(val) {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function computeProfileCompletion(user = {}) {
  const hasBasicName = Boolean(String(user.full_name || '').trim().length >= 2);
  const hasUsername = Boolean(String(user.username || '').trim().length >= 3);
  const hasBio = Boolean(String(user.bio || '').trim());
  const hasUniversity = Boolean(String(user.university || '').trim());
  const hasDepartment = Boolean(String(user.department || '').trim());
  const hasAcademicStage = Boolean(String(user.academicYear || '').trim() || user.graduation_year);
  const techSkillsCount = Array.isArray(user.skills) ? user.skills.length : 0;
  const techPrefsCount = Array.isArray(user.preferredTechnologies) ? user.preferredTechnologies.length : 0;
  const hasSkills = techSkillsCount > 0 || techPrefsCount > 0;
  const hasLearningInterests = Boolean(Array.isArray(user.interestTags) && user.interestTags.length > 0);
  const hasLearningPrefs = Boolean(
    user.onboardingPreferences?.learning_style || user.onboardingPreferences?.time_availability
  );
  const hasTargetRole = Boolean(String(user.careerGoal?.targetRole || '').trim());
  const hasCareerInterests = Boolean(
    (Array.isArray(user.careerInterests) && user.careerInterests.length > 0) ||
    (Array.isArray(user.domainsOfInterest) && user.domainsOfInterest.length > 0)
  );
  const hasAvatar = Boolean(String(user.avatar_url || '').trim());

  const sections = [
    {
      id: 'basic',
      label: 'Basic Profile',
      completed: hasBasicName && hasUsername,
      optional: false,
      missingFields: [
        ...(!hasBasicName ? ['Full name'] : []),
        ...(!hasUsername ? ['Username'] : []),
      ],
      href: '/settings#section-basic',
      onboardingStep: 2,
    },
    {
      id: 'academic',
      label: 'Academic Information',
      completed: hasUniversity && hasDepartment && hasAcademicStage,
      optional: false,
      missingFields: [
        ...(!hasUniversity ? ['College / University'] : []),
        ...(!hasDepartment ? ['Department'] : []),
        ...(!hasAcademicStage ? ['Academic year or graduation year'] : []),
      ],
      href: '/settings#section-academic',
      onboardingStep: 3,
    },
    {
      id: 'skills',
      label: 'Skills & Technologies',
      completed: hasSkills,
      optional: false,
      missingFields: !hasSkills ? ['At least one technical skill or technology'] : [],
      href: '/settings#section-skills',
      onboardingStep: 4,
    },
    {
      id: 'career',
      label: 'Career Interests & Goals',
      completed: hasTargetRole || hasCareerInterests,
      optional: false,
      missingFields:
        !hasTargetRole && !hasCareerInterests ? ['Target role, career interest, or domain'] : [],
      href: '/settings#section-career',
      onboardingStep: 6,
    },
    {
      id: 'learning',
      label: 'Learning Style & Interests',
      completed: hasLearningPrefs || hasLearningInterests,
      optional: true,
      missingFields: [
        ...(!hasLearningPrefs ? ['Learning style & weekly time'] : []),
        ...(!hasLearningInterests ? ['Learning interest tags'] : []),
      ],
      href: '/onboarding?step=5',
      onboardingStep: 5,
    },
    {
      id: 'avatar_bio',
      label: 'Profile Photo & Bio',
      completed: hasAvatar && hasBio,
      optional: true,
      missingFields: [
        ...(!hasAvatar ? ['Profile picture'] : []),
        ...(!hasBio ? ['Short bio'] : []),
      ],
      href: '/settings#section-basic',
      onboardingStep: 2,
    },
  ];

  const coreSections = sections.filter((s) => !s.optional);
  const completedCore = coreSections.filter((s) => s.completed).length;
  const percentage = Math.round((completedCore / coreSections.length) * 100);
  const optionalSections = sections.filter((s) => s.optional);
  const completedOptional = optionalSections.filter((s) => s.completed).length;

  return {
    percentage,
    completedCount: completedCore,
    totalCoreCount: coreSections.length,
    optionalCompletedCount: completedOptional,
    optionalTotalCount: optionalSections.length,
    sections,
  };
}

// GET /api/users/discover - Rich Phase 1 People Discovery with filters, mutuals & privacy
router.get('/discover', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const viewerId = req.user?.id || null;
    const {
      q = '',
      search = '',
      department = '',
      year = '',
      college = '',
      skill = '',
      sort = 'suggested',
      page = 1,
      limit = 24
    } = req.query;

    const queryText = String(q || search || '').trim();
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 24, 1), 60);

    let viewer = null;
    let viewerBlocked = new Set();
    let connMap = new Map();
    let myAcceptedIds = [];

    if (viewerId) {
      viewer = await User.findById(viewerId)
        .select('university department skills interestTags blocked_users blockedUsers')
        .lean();
      viewerBlocked = getBlockedIdSet(viewer);

      const conns = await Connection.find({
        $or: [{ userA: viewerId }, { userB: viewerId }],
        status: { $in: ['pending', 'accepted'] }
      }).lean();

      for (const c of conns) {
        const aId = toIdString(c.userA);
        const bId = toIdString(c.userB);
        const peerId = aId === viewerId ? bId : aId;
        const reqBy = toIdString(c.requestedBy || c.userA);
        if (c.status === 'accepted') {
          connMap.set(peerId, { status: 'connected', connectionId: c._id.toString() });
          myAcceptedIds.push(peerId);
        } else if (c.status === 'pending') {
          connMap.set(peerId, {
            status: reqBy === viewerId ? 'pending_sent' : 'pending_received',
            connectionId: c._id.toString()
          });
        }
      }
    }

    const filter = {
      banned: { $ne: true },
      deletedAt: null,
      deactivatedAt: null,
      'privacySettings.profileVisibility': { $ne: 'private' },
      'privacySettings.searchable': { $ne: false }
    };

    if (viewerId) {
      const excluded = [viewerId, ...viewerBlocked].filter((id) => mongoose.Types.ObjectId.isValid(id));
      filter._id = { $nin: excluded };
    }

    if (queryText) {
      const safeRegex = new RegExp(queryText.slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { username: safeRegex },
        { full_name: safeRegex },
        { bio: safeRegex },
        { university: safeRegex },
        { department: safeRegex },
        { 'skills.skillName': safeRegex },
        { nonTechnicalSkills: safeRegex },
        { preferredTechnologies: safeRegex },
        { careerInterests: safeRegex },
        { domainsOfInterest: safeRegex },
        { interestTags: safeRegex }
      ];
    }

    if (department && String(department).trim() && department !== 'all') {
      const deptRegex = new RegExp(String(department).trim().slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.department = deptRegex;
    }

    if (college && String(college).trim() && college !== 'all') {
      const colRegex = new RegExp(String(college).trim().slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.university = colRegex;
    }

    if (year && String(year).trim() && year !== 'all') {
      const parsedYear = Number(year);
      if (!Number.isNaN(parsedYear)) {
        filter.graduation_year = parsedYear;
      }
    }

    if (skill && String(skill).trim()) {
      const skRegex = new RegExp(String(skill).trim().slice(0, 48).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { 'skills.skillName': skRegex },
          { preferredTechnologies: skRegex },
          { nonTechnicalSkills: skRegex },
          { interestTags: skRegex }
        ]
      });
    }

    const candidates = await User.find(filter)
      .select(DISCOVER_PROJECTION)
      .sort(sort === 'recent' ? { created_at: -1 } : { lastActiveAt: -1, created_at: -1 })
      .limit(180)
      .lean();

    // Calculate mutual connections for signed-in viewer
    const mutualCounts = new Map();
    if (viewerId && myAcceptedIds.length > 0) {
      const fof = await Connection.find({
        status: 'accepted',
        $or: [{ userA: { $in: myAcceptedIds } }, { userB: { $in: myAcceptedIds } }]
      }).select('userA userB').lean();
      const mySet = new Set(myAcceptedIds);
      for (const row of fof) {
        const a = toIdString(row.userA);
        const b = toIdString(row.userB);
        if (mySet.has(a) && b !== viewerId) mutualCounts.set(b, (mutualCounts.get(b) || 0) + 1);
        if (mySet.has(b) && a !== viewerId) mutualCounts.set(a, (mutualCounts.get(a) || 0) + 1);
      }
    }

    const onlineUsers = req.app.get('onlineUsers');
    const deptFilter = String(department || '').trim().toLowerCase();
    const yearFilter = year ? Number(year) : null;

    const visibleUsers = [];
    for (const u of candidates) {
      const uid = toIdString(u);
      if (viewerId && getBlockedIdSet(u).has(viewerId)) continue;
      const privacy = getEffectivePrivacy(u);
      // Respect showDepartmentYear if viewer explicitly filtered by dept or year
      if (!privacy.showDepartmentYear && viewerId !== uid) {
        if ((deptFilter && deptFilter !== 'all') || (yearFilter && !Number.isNaN(yearFilter))) {
          continue;
        }
      }
      const connState = connMap.get(uid) || { status: 'none', connectionId: null };
      const formatted = formatDiscoverableUser(u, {
        connectionState: connState,
        mutualConnectionsCount: mutualCounts.get(uid) || 0,
        onlineUsers,
        viewerIsSelf: viewerId === uid
      });
      visibleUsers.push(formatted);
    }

    if (sort === 'suggested' && viewer) {
      const mySkills = new Set(
        (viewer.skills || []).map((s) => (typeof s === 'string' ? s : s?.skillName || '').toLowerCase()).filter(Boolean)
      );
      visibleUsers.sort((a, b) => {
        const scoreA =
          (a.mutualConnectionsCount || 0) * 5 +
          (viewer.university && a.university && viewer.university.toLowerCase() === a.university.toLowerCase() ? 4 : 0) +
          (viewer.department && a.department && viewer.department.toLowerCase() === a.department.toLowerCase() ? 3 : 0) +
          a.skills.filter((s) => mySkills.has(s.toLowerCase())).length * 2 +
          (a.isOnline ? 1 : 0);
        const scoreB =
          (b.mutualConnectionsCount || 0) * 5 +
          (viewer.university && b.university && viewer.university.toLowerCase() === b.university.toLowerCase() ? 4 : 0) +
          (viewer.department && b.department && viewer.department.toLowerCase() === b.department.toLowerCase() ? 3 : 0) +
          b.skills.filter((s) => mySkills.has(s.toLowerCase())).length * 2 +
          (b.isOnline ? 1 : 0);
        return scoreB - scoreA;
      });
    } else if (sort === 'active') {
      visibleUsers.sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return new Date(b.lastActiveAt || 0).getTime() - new Date(a.lastActiveAt || 0).getTime();
      });
    }

    const total = visibleUsers.length;
    const startIdx = (pageNum - 1) * limitNum;
    const paged = visibleUsers.slice(startIdx, startIdx + limitNum);

    // Distinct filter options for UI dropdowns
    const departments = [...new Set(visibleUsers.map((u) => u.department).filter(Boolean))].sort();
    const colleges = [...new Set(visibleUsers.map((u) => u.university).filter(Boolean))].sort();
    const years = [...new Set(visibleUsers.map((u) => u.graduation_year).filter(Boolean))].sort((a, b) => a - b);

    res.json({
      users: paged,
      total,
      page: pageNum,
      totalPages: Math.max(Math.ceil(total / limitNum), 1),
      filters: { departments, colleges, years }
    });
  } catch (err) {
    console.error('Discover users error:', err);
    res.status(500).json({ message: 'Failed to discover students', error: err.message });
  }
});

// GET /api/users/me/privacy
router.get('/me/privacy', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('privacySettings department interestTags skillsProfilePublic').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({
      privacySettings: getEffectivePrivacy(user),
      department: user.department || '',
      interestTags: user.interestTags || [],
      skillsProfilePublic: Boolean(user.skillsProfilePublic)
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load privacy settings', error: err.message });
  }
});

// PUT /api/users/me/privacy
router.put('/me/privacy', authMiddleware, async (req, res) => {
  try {
    const {
      profileVisibility,
      searchable,
      showDepartmentYear,
      showConnections,
      showActivity,
      showOnlineStatus,
      showContactInfo,
      showLearningProgress,
      showSharedResources,
      showCommunityMemberships,
      showSkillsProfile,
      allowProductAnalytics,
      allowMessagesFrom
    } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const current = getEffectivePrivacy(user);
    const nextShowSkills = typeof showSkillsProfile === 'boolean' ? showSkillsProfile : current.showSkillsProfile;
    user.privacySettings = {
      profileVisibility: ['public', 'connections', 'private'].includes(profileVisibility)
        ? profileVisibility
        : current.profileVisibility,
      searchable: typeof searchable === 'boolean' ? searchable : current.searchable,
      showDepartmentYear: typeof showDepartmentYear === 'boolean' ? showDepartmentYear : current.showDepartmentYear,
      showConnections: typeof showConnections === 'boolean' ? showConnections : current.showConnections,
      showActivity: typeof showActivity === 'boolean' ? showActivity : current.showActivity,
      showOnlineStatus: typeof showOnlineStatus === 'boolean' ? showOnlineStatus : current.showOnlineStatus,
      showContactInfo: typeof showContactInfo === 'boolean' ? showContactInfo : current.showContactInfo,
      showLearningProgress: typeof showLearningProgress === 'boolean' ? showLearningProgress : current.showLearningProgress,
      showSharedResources: typeof showSharedResources === 'boolean' ? showSharedResources : current.showSharedResources,
      showCommunityMemberships: typeof showCommunityMemberships === 'boolean' ? showCommunityMemberships : current.showCommunityMemberships,
      showSkillsProfile: nextShowSkills,
      allowProductAnalytics: typeof allowProductAnalytics === 'boolean' ? allowProductAnalytics : current.allowProductAnalytics,
      allowMessagesFrom: ['everyone', 'connections', 'none'].includes(allowMessagesFrom)
        ? allowMessagesFrom
        : current.allowMessagesFrom
    };
    user.skillsProfilePublic = nextShowSkills && user.privacySettings.profileVisibility !== 'private';
    await user.save();

    res.json({
      message: 'Privacy settings updated',
      privacySettings: getEffectivePrivacy(user)
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update privacy settings', error: err.message });
  }
});

// GET /api/users/me/blocked
router.get('/me/blocked', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('blocked_users blockedUsers')
      .lean();
    const blockedIds = Array.from(getBlockedIdSet(user));
    const blockedProfiles = blockedIds.length
      ? await User.find({ _id: { $in: blockedIds } }).select('username full_name avatar_url university').lean()
      : [];
    res.json({ blockedUsers: blockedProfiles });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load blocked users', error: err.message });
  }
});

// GET /api/users/search - Privacy-respecting user lookup
router.get('/search', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || typeof q !== 'string' || !q.trim()) return res.json([]);

    const safeQuery = q.trim().slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchRegex = new RegExp(safeQuery, 'i');
    const users = await User.find({
      banned: { $ne: true },
      deletedAt: null,
      deactivatedAt: null,
      'privacySettings.profileVisibility': { $ne: 'private' },
      'privacySettings.searchable': { $ne: false },
      $or: [
        { username: searchRegex },
        { full_name: searchRegex }
      ]
    }).select('username full_name avatar_url').limit(10).lean();
    
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/users/leaderboard
router.get('/leaderboard', authMiddleware, getUserLeaderboard);

// GET /api/users/me/teams
router.get('/me/teams', authMiddleware, getMyTeams);

// GET /api/users/me/applications
router.get('/me/applications', authMiddleware, getMyApplications);

// GET /api/users/me/skill-gaps/trending
router.get('/me/skill-gaps/trending', authMiddleware, getTrendingSkillGaps);

// PUT /api/users/me
router.put('/me', authMiddleware, async (req, res) => {
  try {
    const {
      full_name,
      username,
      avatar_url,
      bio,
      skills,
      nonTechnicalSkills,
      preferredTechnologies,
      careerInterests,
      domainsOfInterest,
      interestTags,
      locale,
      university,
      department,
      academicYear,
      semester,
      section,
      batch,
      graduation_year,
      degree,
      location,
      careerGoal
    } = req.body;

    const validationErrors = [];
    if (full_name !== undefined) {
      const trimmedName = String(full_name || '').trim();
      if (trimmedName.length > 0 && trimmedName.length < 2) {
        validationErrors.push({ field: 'full_name', message: 'Full name must be at least 2 characters.' });
      }
    }
    if (username !== undefined) {
      const trimmedUser = String(username || '').trim();
      if (trimmedUser && !/^[a-zA-Z0-9_.-]{3,30}$/.test(trimmedUser)) {
        validationErrors.push({
          field: 'username',
          message: 'Username must be 3-30 characters and only contain letters, numbers, dots, hyphens, or underscores.',
        });
      }
    }
    if (graduation_year !== undefined && graduation_year !== '' && graduation_year !== null) {
      const yr = Number(graduation_year);
      if (!Number.isInteger(yr) || yr < 1980 || yr > 2050) {
        validationErrors.push({ field: 'graduation_year', message: 'Graduation year must be between 1980 and 2050.' });
      }
    }
    if (avatar_url !== undefined && !isValidSafeAvatarUrl(avatar_url)) {
      validationErrors.push({ field: 'avatar_url', message: 'Invalid avatar URL protocol.' });
    }
    if (validationErrors.length > 0) {
      return res.status(400).json({ message: validationErrors[0].message, errors: validationErrors });
    }

    // Check if username is taken (if it's changing)
    if (username && String(username).trim()) {
      const cleanUsername = String(username).trim();
      const existing = await User.findOne({ username: cleanUsername, _id: { $ne: req.user.id } });
      if (existing) {
        return res.status(400).json({ message: 'Username is already taken', errors: [{ field: 'username', message: 'Username is already taken' }] });
      }
    }

    const updateFields = {};
    if (full_name !== undefined) updateFields.full_name = String(full_name).trim().slice(0, 120);
    if (username !== undefined && String(username).trim()) updateFields.username = String(username).trim().slice(0, 60);
    if (avatar_url !== undefined) updateFields.avatar_url = String(avatar_url || '').trim().slice(0, 500);
    if (bio !== undefined) updateFields.bio = String(bio).trim().slice(0, 1000);
    if (university !== undefined) updateFields.university = String(university).trim().slice(0, 160);
    if (department !== undefined) updateFields.department = String(department).trim().slice(0, 100);
    if (academicYear !== undefined) updateFields.academicYear = String(academicYear).trim().slice(0, 60);
    if (semester !== undefined) updateFields.semester = String(semester).trim().slice(0, 60);
    if (section !== undefined) updateFields.section = String(section).trim().slice(0, 40);
    if (batch !== undefined) updateFields.batch = String(batch).trim().slice(0, 60);
    if (graduation_year !== undefined) {
      updateFields.graduation_year = graduation_year === '' || graduation_year === null ? null : Number(graduation_year);
    }
    if (degree !== undefined) updateFields.degree = String(degree).trim().slice(0, 100);
    if (location !== undefined) updateFields.location = String(location).trim().slice(0, 120);
    if (careerGoal && typeof careerGoal === 'object') {
      updateFields.careerGoal = {
        ...careerGoal,
        targetRole: String(careerGoal.targetRole || '').trim().slice(0, 120),
        targetSkills: normalizeTagArray(careerGoal.targetSkills, 20, 60),
      };
    }
    if (locale && ['en', 'te'].includes(locale)) updateFields.locale = locale;
    if (Array.isArray(interestTags)) {
      updateFields.interestTags = normalizeTagArray(interestTags, 30, 60);
    }
    if (Array.isArray(nonTechnicalSkills)) {
      updateFields.nonTechnicalSkills = normalizeTagArray(nonTechnicalSkills, 30, 60);
    }
    if (Array.isArray(preferredTechnologies)) {
      updateFields.preferredTechnologies = normalizeTagArray(preferredTechnologies, 30, 60);
    }
    if (Array.isArray(careerInterests)) {
      updateFields.careerInterests = normalizeTagArray(careerInterests, 30, 60);
    }
    if (Array.isArray(domainsOfInterest)) {
      updateFields.domainsOfInterest = normalizeTagArray(domainsOfInterest, 30, 60);
    }
    if (Array.isArray(skills)) {
      updateFields.skills = normalizeSkillObjects(skills, 30);
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updateFields },
      { returnDocument: 'after', runValidators: true }
    ).select('-password -refreshToken');

    res.json({
      message: 'Profile updated successfully',
      user: updatedUser,
      completion: computeProfileCompletion(updatedUser),
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error updating profile', error: error.message });
  }
});

const DEFAULT_DASHBOARD_PREFERENCES = {
  layout: 'balanced',
  widgetVisibility: {
    onboardingPrompt: true,
    statsOverview: true,
    peopleSuggestions: true,
    scheduleCalendar: true,
    recentActivity: true,
    learningSummary: true,
    careerSummary: true,
    aiQuickWidget: true,
    supportUpdates: true,
  },
  widgetOrder: [
    'statsOverview',
    'scheduleCalendar',
    'learningSummary',
    'careerSummary',
    'peopleSuggestions',
    'recentActivity',
  ],
  quickShortcuts: ['learning', 'communities', 'classrooms', 'events', 'opportunities', 'ai'],
  preferredSubjects: [],
  opportunityInterests: [],
  communityInterests: [],
};

// GET /api/users/me/completion - Dynamic profile completion breakdown
router.get('/me/completion', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select(
        'username full_name avatar_url bio location university department degree academicYear semester section batch graduation_year skills nonTechnicalSkills preferredTechnologies careerInterests domainsOfInterest interestTags careerGoal onboardingPreferences institutionVerified'
      )
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    const completion = computeProfileCompletion(user);
    res.json({
      completion,
      completionPct: completion.percentage,
      institutionVerified: Boolean(user.institutionVerified),
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to calculate profile completion', error: error.message });
  }
});

// GET /api/users/me/onboarding - Resume incomplete onboarding + profile completion
router.get('/me/onboarding', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select(
        'username full_name avatar_url bio location university department degree academicYear semester section batch graduation_year skills nonTechnicalSkills preferredTechnologies careerInterests domainsOfInterest interestTags careerGoal hasCompletedOnboarding onboardingProgress onboardingPreferences dashboardPreferences userPreferences institutionVerified'
      )
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });

    const completion = computeProfileCompletion(user);

    res.json({
      hasCompletedOnboarding: Boolean(user.hasCompletedOnboarding),
      onboardingProgress: user.onboardingProgress || {
        currentStep: 0,
        completedSteps: [],
        skippedSteps: [],
        dismissedBanner: false,
      },
      onboardingPreferences: user.onboardingPreferences || {},
      completion,
      completionPct: completion.percentage,
      profile: {
        username: user.username || '',
        full_name: user.full_name || '',
        avatar_url: user.avatar_url || '',
        bio: user.bio || '',
        location: user.location || '',
        university: user.university || '',
        department: user.department || '',
        degree: user.degree || '',
        academicYear: user.academicYear || '',
        semester: user.semester || '',
        section: user.section || '',
        batch: user.batch || '',
        graduation_year: user.graduation_year || '',
        skills: (user.skills || []).map((s) => (typeof s === 'string' ? s : s.skillName)).filter(Boolean),
        nonTechnicalSkills: user.nonTechnicalSkills || [],
        preferredTechnologies: user.preferredTechnologies || [],
        careerInterests: user.careerInterests || [],
        domainsOfInterest: user.domainsOfInterest || [],
        interestTags: user.interestTags || [],
        careerGoal: user.careerGoal || {},
        institutionVerified: Boolean(user.institutionVerified),
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load onboarding state', error: error.message });
  }
});

// PUT /api/users/me/onboarding - Save incremental or final onboarding progress cleanly
router.put('/me/onboarding', authMiddleware, async (req, res) => {
  try {
    const {
      hasCompletedOnboarding,
      onboardingPreferences,
      onboardingProgress,
      profileUpdates,
      dashboardPreferences,
    } = req.body || {};

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const validationErrors = [];
    if (profileUpdates && typeof profileUpdates === 'object') {
      if (profileUpdates.full_name !== undefined) {
        const trimmedName = String(profileUpdates.full_name || '').trim();
        if (trimmedName.length > 0 && trimmedName.length < 2) {
          validationErrors.push({ field: 'full_name', message: 'Full name must be at least 2 characters.' });
        }
      }
      if (profileUpdates.username !== undefined && String(profileUpdates.username || '').trim()) {
        const cleanU = String(profileUpdates.username).trim();
        if (cleanU !== user.username) {
          if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(cleanU)) {
            validationErrors.push({
              field: 'username',
              message: 'Username must be 3-30 characters (letters, numbers, dot, hyphen, underscore).',
            });
          } else {
            const taken = await User.findOne({ username: cleanU, _id: { $ne: user._id } }).lean();
            if (taken) {
              validationErrors.push({ field: 'username', message: 'Username is already taken.' });
            }
          }
        }
      }
      if (profileUpdates.graduation_year !== undefined && profileUpdates.graduation_year !== '' && profileUpdates.graduation_year !== null) {
        const yr = Number(profileUpdates.graduation_year);
        if (!Number.isInteger(yr) || yr < 1980 || yr > 2050) {
          validationErrors.push({ field: 'graduation_year', message: 'Graduation year must be between 1980 and 2050.' });
        }
      }
      if (profileUpdates.avatar_url !== undefined && !isValidSafeAvatarUrl(profileUpdates.avatar_url)) {
        validationErrors.push({ field: 'avatar_url', message: 'Invalid avatar URL protocol.' });
      }
    }
    if (validationErrors.length > 0) {
      return res.status(400).json({ message: validationErrors[0].message, errors: validationErrors });
    }

    if (typeof hasCompletedOnboarding === 'boolean') {
      user.hasCompletedOnboarding = hasCompletedOnboarding;
    }
    if (onboardingPreferences && typeof onboardingPreferences === 'object') {
      user.onboardingPreferences = {
        ...(user.onboardingPreferences || {}),
        ...onboardingPreferences,
      };
    }
    if (onboardingProgress && typeof onboardingProgress === 'object') {
      const prevProg = user.onboardingProgress?.toObject ? user.onboardingProgress.toObject() : (user.onboardingProgress || {});
      user.onboardingProgress = {
        currentStep:
          typeof onboardingProgress.currentStep === 'number'
            ? Math.max(0, Math.min(10, onboardingProgress.currentStep))
            : (prevProg.currentStep || 0),
        completedSteps: Array.isArray(onboardingProgress.completedSteps)
          ? [...new Set(onboardingProgress.completedSteps.map(String))]
          : (prevProg.completedSteps || []),
        skippedSteps: Array.isArray(onboardingProgress.skippedSteps)
          ? [...new Set(onboardingProgress.skippedSteps.map(String))]
          : (prevProg.skippedSteps || []),
        dismissedBanner:
          typeof onboardingProgress.dismissedBanner === 'boolean'
            ? onboardingProgress.dismissedBanner
            : Boolean(prevProg.dismissedBanner),
        lastSavedAt: new Date(),
      };
    }

    // Reuse canonical profile fields (never auto-verify institution)
    if (profileUpdates && typeof profileUpdates === 'object') {
      const allowedTextFields = ['full_name', 'username', 'avatar_url', 'bio', 'location', 'university', 'department', 'degree', 'academicYear', 'semester', 'section', 'batch'];
      for (const f of allowedTextFields) {
        if (typeof profileUpdates[f] === 'string') {
          if (f === 'username' && !profileUpdates[f].trim()) continue;
          user[f] = profileUpdates[f].trim().slice(0, f === 'avatar_url' ? 500 : f === 'bio' ? 1000 : 200);
        }
      }
      if (profileUpdates.graduation_year !== undefined) {
        user.graduation_year = profileUpdates.graduation_year === '' || profileUpdates.graduation_year === null
          ? null
          : Number(profileUpdates.graduation_year);
      }
      if (Array.isArray(profileUpdates.skills)) {
        user.skills = normalizeSkillObjects(profileUpdates.skills, 30);
      }
      if (Array.isArray(profileUpdates.nonTechnicalSkills)) {
        user.nonTechnicalSkills = normalizeTagArray(profileUpdates.nonTechnicalSkills, 30, 60);
      }
      if (Array.isArray(profileUpdates.preferredTechnologies)) {
        user.preferredTechnologies = normalizeTagArray(profileUpdates.preferredTechnologies, 30, 60);
      }
      if (Array.isArray(profileUpdates.careerInterests)) {
        user.careerInterests = normalizeTagArray(profileUpdates.careerInterests, 30, 60);
      }
      if (Array.isArray(profileUpdates.domainsOfInterest)) {
        user.domainsOfInterest = normalizeTagArray(profileUpdates.domainsOfInterest, 30, 60);
      }
      if (Array.isArray(profileUpdates.interestTags)) {
        user.interestTags = normalizeTagArray(profileUpdates.interestTags, 30, 60);
      }
      if (profileUpdates.careerGoal && typeof profileUpdates.careerGoal === 'object') {
        user.careerGoal = {
          ...(user.careerGoal || {}),
          targetRole: String(profileUpdates.careerGoal.targetRole || '').trim().slice(0, 120),
          targetSkills: Array.isArray(profileUpdates.careerGoal.targetSkills)
            ? normalizeTagArray(profileUpdates.careerGoal.targetSkills, 20, 60)
            : (user.careerGoal?.targetSkills || []),
        };
      }
    }

    if (dashboardPreferences && typeof dashboardPreferences === 'object') {
      const prevDash = user.dashboardPreferences?.toObject ? user.dashboardPreferences.toObject() : (user.dashboardPreferences || {});
      user.dashboardPreferences = {
        ...DEFAULT_DASHBOARD_PREFERENCES,
        ...prevDash,
        ...dashboardPreferences,
        widgetVisibility: {
          ...DEFAULT_DASHBOARD_PREFERENCES.widgetVisibility,
          ...(prevDash.widgetVisibility || {}),
          ...(dashboardPreferences.widgetVisibility || {}),
        },
      };
    }

    await user.save();
    if (hasCompletedOnboarding === true) {
      recordProductEvent({
        userId: user._id,
        eventType: 'onboarding_completed',
        module: 'onboarding',
        dedupeKey: `onb_done:${user._id}`,
        metadata: { isPilot: Boolean(user.isPilotParticipant) },
      }).catch(() => {});
    } else if (onboardingProgress?.currentStep) {
      recordProductEvent({
        userId: user._id,
        eventType: 'onboarding_step_completed',
        module: 'onboarding',
        dedupeKey: `onb_step:${user._id}:${onboardingProgress.currentStep}`,
        metadata: { stepId: `step_${onboardingProgress.currentStep}`, isPilot: Boolean(user.isPilotParticipant) },
      }).catch(() => {});
    }
    const safeUser = await User.findById(user._id).select('-password -refreshToken -resetPasswordToken -emailVerificationToken').lean();
    res.json({
      message: 'Onboarding progress saved',
      user: safeUser,
      completion: computeProfileCompletion(safeUser),
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error saving onboarding preferences', error: error.message });
  }
});

// GET /api/users/me/dashboard-preferences
router.get('/me/dashboard-preferences', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('dashboardPreferences').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    const stored = user.dashboardPreferences || {};
    res.json({
      dashboardPreferences: {
        ...DEFAULT_DASHBOARD_PREFERENCES,
        ...stored,
        widgetVisibility: {
          ...DEFAULT_DASHBOARD_PREFERENCES.widgetVisibility,
          ...(stored.widgetVisibility || {}),
        },
      },
      defaults: DEFAULT_DASHBOARD_PREFERENCES,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load dashboard preferences', error: err.message });
  }
});

const ALLOWED_WIDGET_KEYS = Object.keys(DEFAULT_DASHBOARD_PREFERENCES.widgetVisibility);
const ALLOWED_ORDER_KEYS = [...DEFAULT_DASHBOARD_PREFERENCES.widgetOrder];
const ALLOWED_SHORTCUT_KEYS = ['learning', 'communities', 'classrooms', 'events', 'opportunities', 'ai', 'people', 'support'];

// PUT /api/users/me/dashboard-preferences
router.put('/me/dashboard-preferences', authMiddleware, async (req, res) => {
  try {
    const b = req.body || {};
    const prevUser = await User.findById(req.user.id).select('dashboardPreferences').lean();
    if (!prevUser) return res.status(404).json({ message: 'User not found' });

    const prev = prevUser.dashboardPreferences || {};
    const nextVis = {
      ...DEFAULT_DASHBOARD_PREFERENCES.widgetVisibility,
      ...(prev.widgetVisibility || {}),
    };
    if (b.widgetVisibility && typeof b.widgetVisibility === 'object') {
      for (const k of ALLOWED_WIDGET_KEYS) {
        if (typeof b.widgetVisibility[k] === 'boolean') {
          nextVis[k] = b.widgetVisibility[k];
        }
      }
    }

    const nextOrder = Array.isArray(b.widgetOrder)
      ? Array.from(new Set(b.widgetOrder.map(String).filter((k) => ALLOWED_ORDER_KEYS.includes(k))))
      : (prev.widgetOrder || DEFAULT_DASHBOARD_PREFERENCES.widgetOrder);
    for (const k of ALLOWED_ORDER_KEYS) {
      if (!nextOrder.includes(k)) nextOrder.push(k);
    }

    const nextShortcuts = Array.isArray(b.quickShortcuts)
      ? Array.from(new Set(b.quickShortcuts.map(String).filter((k) => ALLOWED_SHORTCUT_KEYS.includes(k)))).slice(0, 8)
      : (prev.quickShortcuts || DEFAULT_DASHBOARD_PREFERENCES.quickShortcuts);

    const nextDashboardPreferences = {
      layout: ['balanced', 'compact', 'focus'].includes(b.layout) ? b.layout : (prev.layout || 'balanced'),
      widgetVisibility: nextVis,
      widgetOrder: nextOrder,
      quickShortcuts: nextShortcuts,
      preferredSubjects: Array.isArray(b.preferredSubjects) ? normalizeTagArray(b.preferredSubjects, 20, 60) : (prev.preferredSubjects || []),
      opportunityInterests: Array.isArray(b.opportunityInterests) ? normalizeTagArray(b.opportunityInterests, 20, 60) : (prev.opportunityInterests || []),
      communityInterests: Array.isArray(b.communityInterests) ? normalizeTagArray(b.communityInterests, 20, 60) : (prev.communityInterests || []),
    };
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { dashboardPreferences: nextDashboardPreferences } },
      { returnDocument: 'after' }
    ).select('dashboardPreferences').lean();
    res.json({ dashboardPreferences: updated.dashboardPreferences });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update dashboard preferences', error: err.message });
  }
});

// POST /api/users/me/dashboard-preferences/reset
router.post('/me/dashboard-preferences/reset', authMiddleware, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { dashboardPreferences: DEFAULT_DASHBOARD_PREFERENCES } },
      { returnDocument: 'after' }
    ).select('dashboardPreferences').lean();
    res.json({ dashboardPreferences: user?.dashboardPreferences || DEFAULT_DASHBOARD_PREFERENCES });
  } catch (err) {
    res.status(500).json({ message: 'Failed to reset dashboard preferences', error: err.message });
  }
});

// GET /api/users/me/preferences
router.get('/me/preferences', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('userPreferences locale').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({
      userPreferences: {
        theme: user.userPreferences?.theme || 'system',
        timezone: user.userPreferences?.timezone || 'UTC',
        dateFormat: user.userPreferences?.dateFormat || 'MMM d, yyyy',
        timeFormat: user.userPreferences?.timeFormat || '12h',
        reducedMotion: user.userPreferences?.reducedMotion || 'system',
        fontSize: user.userPreferences?.fontSize || 'default',
        highContrast: Boolean(user.userPreferences?.highContrast),
      },
      locale: user.locale || 'en',
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load user preferences', error: err.message });
  }
});

// PUT /api/users/me/preferences
router.put('/me/preferences', authMiddleware, async (req, res) => {
  try {
    const b = req.body || {};
    const prev = await User.findById(req.user.id).select('userPreferences locale').lean();
    if (!prev) return res.status(404).json({ message: 'User not found' });

    if (typeof b.timezone === 'string' && b.timezone.trim()) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: b.timezone.trim() });
      } catch {
        return res.status(400).json({ message: 'Invalid timezone identifier.' });
      }
    }

    const nextUserPreferences = {
      theme: ['light', 'dark', 'system'].includes(b.theme) ? b.theme : (prev.userPreferences?.theme || 'system'),
      timezone: typeof b.timezone === 'string' && b.timezone.trim() ? b.timezone.trim().slice(0, 64) : (prev.userPreferences?.timezone || 'UTC'),
      dateFormat: ['MMM d, yyyy', 'dd/MM/yyyy', 'yyyy-MM-dd'].includes(b.dateFormat) ? b.dateFormat : (prev.userPreferences?.dateFormat || 'MMM d, yyyy'),
      timeFormat: ['12h', '24h'].includes(b.timeFormat) ? b.timeFormat : (prev.userPreferences?.timeFormat || '12h'),
      reducedMotion: ['system', 'reduce', 'no-preference'].includes(b.reducedMotion) ? b.reducedMotion : (prev.userPreferences?.reducedMotion || 'system'),
      fontSize: ['default', 'large'].includes(b.fontSize) ? b.fontSize : (prev.userPreferences?.fontSize || 'default'),
      highContrast: typeof b.highContrast === 'boolean' ? b.highContrast : Boolean(prev.userPreferences?.highContrast),
    };
    const updateDoc = { userPreferences: nextUserPreferences };
    if (b.locale === 'en') {
      updateDoc.locale = 'en';
    }
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updateDoc },
      { returnDocument: 'after' }
    ).select('userPreferences locale').lean();
    res.json({ userPreferences: updated.userPreferences, locale: updated.locale });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update preferences', error: err.message });
  }
});

// POST /api/users/me/video-intro
router.post('/me/video-intro', authMiddleware, async (req, res) => {
  try {
    const { videoUrl } = req.body;
    if (!videoUrl) return res.status(400).json({ message: 'videoUrl is required' });
    
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { 
        $set: { 
          videoIntroUrl: videoUrl,
          videoIntroUploadedAt: new Date()
        } 
      },
      { new: true }
    ).select('-password');
    
    res.json({ message: 'Video intro updated', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error updating video intro', error: error.message });
  }
});

// DELETE /api/users/me/video-intro
router.delete('/me/video-intro', authMiddleware, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $unset: { videoIntroUrl: "", videoIntroUploadedAt: "" } },
      { returnDocument: 'after' }
    ).select('-password');
    
    res.json({ message: 'Video intro removed', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error removing video intro', error: error.message });
  }
});

// POST /api/users/me/institution-verify
router.post('/me/institution-verify', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    // Auto-verify if email ends with .edu or .ac.in and is verified
    const email = (user.email || '').toLowerCase();
    if (user.isEmailVerified && (email.endsWith('.edu') || email.endsWith('.ac.in'))) {
      user.institutionVerified = true;
      user.institutionVerifiedAt = new Date();
      await user.save();
      return res.json({ message: 'Automatically verified via institution email.', verified: true, user });
    }
    
    // Submit institution verification proof for administrative review (never blindly self-verify)
    const { documentUrl } = req.body;
    if (documentUrl && typeof documentUrl === 'string' && documentUrl.trim()) {
      user.host_verification_proof = documentUrl.trim().slice(0, 400);
      user.host_verification_status = 'pending';
      await user.save();
      return res.status(202).json({
        message: 'Verification document submitted for administrative review.',
        verified: false,
        pendingReview: true,
        user,
      });
    }
    
    res.status(400).json({ message: 'Could not verify institution. Please provide a document or use a .edu email.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error verifying institution', error: error.message });
  }
});

// DELETE /api/users/me - Account Deletion Cascade
router.delete('/me', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const User = require('../models/User');
    const MentorProfile = require('../models/MentorProfile');
    const MentorBooking = require('../models/MentorBooking');
    const MentorReview = require('../models/MentorReview');
    
    // 1. Mentee-side bookings: Cancel future ones
    const futureMenteeBookings = await MentorBooking.find({ menteeId: userId, scheduledAt: { $gte: new Date() }, status: { $in: ['requested', 'confirmed'] } });
    for (let b of futureMenteeBookings) {
      b.status = 'cancelled';
      b.cancellationReason = 'Account deleted';
      b.cancelledBy = 'system';
      if (b.paymentStatus === 'paid') b.refundStatus = 'full';
      await b.save();
    }
    
    // 2. Reviews written by this user: Anonymize (nullify menteeId) to keep mentor ratings intact
    await MentorReview.updateMany({ menteeId: userId }, { $set: { menteeId: null } });

    // 3. Mentor Profile cleanup (if they are a mentor)
    const mentorProfile = await MentorProfile.findOne({ user_id: userId });
    if (mentorProfile) {
      // Cancel future bookings where this user is the mentor
      const futureMentorBookings = await MentorBooking.find({ mentorId: mentorProfile._id, scheduledAt: { $gte: new Date() }, status: { $in: ['requested', 'confirmed'] } });
      for (let b of futureMentorBookings) {
        b.status = 'cancelled';
        b.cancellationReason = 'Mentor account deleted';
        b.cancelledBy = 'system';
        if (b.paymentStatus === 'paid') b.refundStatus = 'full'; // Assuming we'd trigger real refund async
        await b.save();
      }
      
      // We do NOT delete reviews ABOUT the mentor, or past bookings, for audit/ledger purposes.
      // We just deactivate the profile
      mentorProfile.isActive = false;
      mentorProfile.verificationStatus = 'rejected';
      await mentorProfile.save();
    }
    
    // 4. Cleanup Phase 5-8 Mentors Module models
    const ForumThread = require('../models/ForumThread');
    const QAQuestion = require('../models/QAQuestion');
    const Dispute = require('../models/Dispute');
    const Cohort = require('../models/Cohort');
    const Referral = require('../models/Referral');

    // Anonymize forum threads and Q&A (so community content stays)
    await ForumThread.updateMany({ user_id: userId }, { $set: { user_id: null } });
    await QAQuestion.updateMany({ user_id: userId }, { $set: { user_id: null } });
    
    // Anonymize disputes raised by user
    await Dispute.updateMany({ raisedBy: userId }, { $set: { raisedBy: null } });
    
    // Remove user from any cohorts they joined as a mentee
    await Cohort.updateMany({ menteeIds: userId }, { $pull: { menteeIds: userId } });
    
    // Anonymize referrals where they were the referrer (keep records for tracking)
    await Referral.updateMany({ referrer: userId }, { $set: { referrer: null } });

    // Cleanup Phase 1-5 Team Hunt module models
    const Team = require('../models/Team');
    const TeamApplication = require('../models/TeamApplication');
    const TeamMessage = require('../models/TeamMessage');
    const TeamReview = require('../models/TeamReview');
    const TeamInvite = require('../models/TeamInvite');
    const TeamCallSession = require('../models/TeamCallSession');
    const TeamReport = require('../models/TeamReport');
    
    // Anonymize chat messages so history isn't broken for teams
    await TeamMessage.updateMany({ sender: userId }, { $set: { sender: null, content: '[User Deleted]' } });
    
    // Anonymize reviews given by this user
    await TeamReview.updateMany({ reviewer: userId }, { $set: { reviewer: null } });
    // Keep reviews received by this user for the team's historical rating, just unlinked from user id? 
    // Wait, if user is deleted, their reviews received can also be anonymized or kept. Let's anonymize reviewee.
    await TeamReview.updateMany({ reviewee: userId }, { $set: { reviewee: null } });
    
    // Hard delete pending invites and applications for this user
    await TeamInvite.deleteMany({ $or: [{ invitedUser: userId }, { invitedBy: userId }] });
    await TeamApplication.deleteMany({ applicant: userId });
    
    // For teams created by the user, we can set creator to null or a "Deleted User" id, or leave them. 
    // To not break the app which expects creator.username, we might need a system user, but setting null and handling it in UI is standard.
    await Team.updateMany({ creator: userId }, { $set: { creator: null } });
    
    // Remove user from team members array across all teams
    await Team.updateMany(
      { 'members.user': userId }, 
      { $pull: { members: { user: userId } } }
    );
    
    // Anonymize reports
    await TeamReport.updateMany({ reportedBy: userId }, { $set: { reportedBy: null } });

    // Cleanup Phase 1-6 Skill Swap models
    const SkillOffer = require('../models/SkillOffer');
    const SkillReview = require('../models/SkillReview');
    const SkillExchangeRequest = require('../models/SkillExchangeRequest');
    const SkillSwapReport = require('../models/SkillSwapReport');

    // Deactivate offers and anonymize user ref
    await SkillOffer.updateMany({ user: userId }, { $set: { status: 'paused', user: null } });
    
    // Anonymize reviews
    await SkillReview.updateMany({ reviewer: userId }, { $set: { reviewer: null } });
    await SkillReview.updateMany({ reviewee: userId }, { $set: { reviewee: null } });

    // Remove pending or accepted (but unscheduled) requests
    await SkillExchangeRequest.deleteMany({ 
      $or: [{ fromUser: userId }, { toUser: userId }], 
      status: { $in: ['pending', 'accepted'] } 
    });

    // Anonymize reports
    await SkillSwapReport.updateMany({ reportedBy: userId }, { $set: { reportedBy: null } });

    // 5. Finally delete the User record
    await User.findByIdAndDelete(userId);
    
    res.json({ message: 'Account and associated personal data deleted/anonymized successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error during account deletion', error: err.message });
  }
});

// GET /api/users/me/export - Data Export
router.get('/me/export', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const User = require('../models/User');
    const MentorProfile = require('../models/MentorProfile');
    const MentorBooking = require('../models/MentorBooking');
    const MentorReview = require('../models/MentorReview');
    const RoomRental = require('../models/RoomRental');
    const RoomBooking = require('../models/RoomBooking');
    const RoomRentalAgreement = require('../models/RoomRentalAgreement');
    
    const user = await User.findById(userId)
      .select('-password -refreshToken -resetPasswordToken -resetPasswordExpires -emailVerificationToken -emailChangeToken -twoFactorSecret -otp -otpExpires')
      .lean();
    const mentorProfile = await MentorProfile.findOne({ user_id: userId }).lean();
    const myBookingsAsMentee = await MentorBooking.find({ menteeId: userId }).lean();
    const myReviewsAsMentee = await MentorReview.find({ menteeId: userId }).lean();
    
    let myBookingsAsMentor = [];
    if (mentorProfile) {
      myBookingsAsMentor = await MentorBooking.find({ mentorId: mentorProfile._id }).lean();
    }

    const Review = require('../models/Review');
    const CommunityPost = require('../models/CommunityPost');
    const SalaryEntry = require('../models/SalaryEntry');
    const ApplicationStatus = require('../models/ApplicationStatus');

    const exportData = {
      userData: user,
      mentorProfile,
      bookingsAsMentee: myBookingsAsMentee,
      reviewsGiven: myReviewsAsMentee,
      bookingsAsMentor: myBookingsAsMentor,
      roomRentals: {
        listings: await RoomRental.find({ lister: userId }).lean(),
        bookingsSent: await RoomBooking.find({ renter: userId }).lean(),
        bookingsReceived: await RoomBooking.find({ owner: userId }).lean(),
        agreements: await RoomRentalAgreement.find({ $or: [{ owner: userId }, { renter: userId }] }).lean()
      },
      reviews: await Review.find({ userId }).lean(),
      posts: await CommunityPost.find({ user_id: userId }).lean(),
      salaryEntries: await SalaryEntry.find({ userId }).lean(),
      applicationStatuses: await ApplicationStatus.find({ userId }).lean()
    };

    res.setHeader('Content-disposition', 'attachment; filename=my-data-export.json');
    res.setHeader('Content-type', 'application/json');
    res.send(JSON.stringify(exportData, null, 2));
  } catch (err) {
    res.status(500).json({ message: 'Server error exporting data', error: err.message });
  }
});

// GET /api/users/me/applications - Get user's application statuses
router.get('/me/applications', authMiddleware, async (req, res) => {
  try {
    const ApplicationStatus = require('../models/ApplicationStatus');
    const statuses = await ApplicationStatus.find({ userId: req.user.id })
      .populate('collegeId', 'name logoOrIcon location type')
      .sort({ updatedAt: -1 });
    res.json(statuses);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/users/me/applications/:collegeId - Upsert application status
router.put('/me/applications/:collegeId', authMiddleware, async (req, res) => {
  try {
    const { status, notes } = req.body;
    const ApplicationStatus = require('../models/ApplicationStatus');
    
    const validStatuses = ["interested", "applied", "interviewing", "accepted", "rejected", "enrolled"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const applicationStatus = await ApplicationStatus.findOneAndUpdate(
      { userId: req.user.id, collegeId: req.params.collegeId },
      { $set: { status, notes, updatedAt: Date.now() } },
      { returnDocument: 'after', upsert: true }
    );
    
    res.json(applicationStatus);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/users/me/team-hunt-data-export
router.get('/me/team-hunt-data-export', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const Team = require('../models/Team');
    const TeamApplication = require('../models/TeamApplication');
    const TeamMessage = require('../models/TeamMessage');
    const TeamReview = require('../models/TeamReview');
    const TeamInvite = require('../models/TeamInvite');
    
    const myTeams = await Team.find({ creator: userId }).lean();
    const myApplications = await TeamApplication.find({ applicant: userId }).lean();
    const myReceivedApplications = await TeamApplication.find({ 
      team: { $in: myTeams.map(t => t._id) } 
    }).lean();
    const myMessages = await TeamMessage.find({ sender: userId }).lean();
    const myReviewsGiven = await TeamReview.find({ reviewer: userId }).lean();
    const myReviewsReceived = await TeamReview.find({ reviewee: userId }).lean();
    const myInvites = await TeamInvite.find({ invitedUser: userId }).lean();

    const exportData = {
      teamsCreated: myTeams,
      applicationsMade: myApplications,
      applicationsReceived: myReceivedApplications,
      messagesSent: myMessages,
      reviewsGiven: myReviewsGiven,
      reviewsReceived: myReviewsReceived,
      invitesReceived: myInvites
    };

    res.setHeader('Content-disposition', 'attachment; filename=my-team-hunt-data.json');
    res.setHeader('Content-type', 'application/json');
    res.send(JSON.stringify(exportData, null, 2));
  } catch (err) {
    res.status(500).json({ message: 'Server error exporting team hunt data', error: err.message });
  }
});

// Note: Real follower schema would typically involve a separate Follow model.
// For the UI demonstration purposes, we will mock a successful response.

// POST /api/users/:id/follow
router.post('/:id/follow', authMiddleware, async (req, res) => {
  try {
    // Check if user exists
    const userToFollow = await User.findById(req.params.id);
    if (!userToFollow) return res.status(404).json({ message: 'User not found' });
    
    // In a full DB setup, you'd add this to a 'Follows' collection
    // await Follow.create({ follower_id: req.user.id, following_id: req.params.id });
    
    res.json({ message: 'Followed successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});
// GET /api/users/me/reviews
router.get('/me/reviews', authMiddleware, async (req, res) => {
  try {
    const reviews = await Review.find({ userId: req.user.id })
      .populate('collegeId', 'name location')
      .sort({ createdAt: -1 });
    res.json({ reviews });
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching reviews', error: error.message });
  }
});

// GET /api/users/me/questions
router.get('/me/questions', authMiddleware, async (req, res) => {
  try {
    const questions = await CollegeQuestion.find({ userId: req.user.id })
      .populate('collegeId', 'name location')
      .sort({ createdAt: -1 });
      
    // Count answers for each question
    const questionsWithCount = await Promise.all(questions.map(async (q) => {
      const answersCount = await CollegeAnswer.countDocuments({ questionId: q._id });
      return { ...q.toObject(), answersCount };
    }));
      
    res.json({ questions: questionsWithCount });
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching questions', error: error.message });
  }
});

// GET /api/users/me/answers
router.get('/me/answers', authMiddleware, async (req, res) => {
  try {
    const answers = await CollegeAnswer.find({ userId: req.user.id })
      .populate({
        path: 'questionId',
        select: 'questionText collegeId',
        populate: {
          path: 'collegeId',
          select: 'name location'
        }
      })
      .sort({ createdAt: -1 });
    res.json({ answers });
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching answers', error: error.message });
  }
});

// GET /api/users/me/events/hosting
router.get('/me/events/hosting', authMiddleware, async (req, res) => {
  try {
    const Event = require('../models/Event');
    const events = await Event.find({ hostedBy: req.user.id })
      .sort({ createdAt: -1 });
    res.json({ events });
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching events', error: error.message });
  }
});

// GET /api/users/me/events/registered
router.get('/me/events/registered', authMiddleware, async (req, res) => {
  try {
    const EventRegistration = require('../models/EventRegistration');
    const Event = require('../models/Event');
    
    // Find all registrations for this user
    const registrations = await EventRegistration.find({ userId: req.user.id });
    const eventIds = registrations.map(r => r.eventId);
    
    // Find all the corresponding events
    const events = await Event.find({ _id: { $in: eventIds } });
    
    const now = new Date();
    
    // Group them into upcoming and past
    const upcoming = [];
    const past = [];
    
    // We attach the registration status so the frontend can see if they are waitlisted
    events.forEach(event => {
      const reg = registrations.find(r => r.eventId.toString() === event._id.toString());
      const eventWithRegStatus = { ...event.toObject(), registrationStatus: reg.status, registrationId: reg._id };
      
      if (new Date(event.endDate) >= now) {
        upcoming.push(eventWithRegStatus);
      } else {
        past.push(eventWithRegStatus);
      }
    });
    
    // Sort upcoming (soonest first), past (most recently ended first)
    upcoming.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
    past.sort((a, b) => new Date(b.endDate) - new Date(a.endDate));
    
    res.json({ upcoming, past });
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching registered events', error: error.message });
  }
});

// GET /api/users/:id/events/public
router.get('/:id/events/public', async (req, res) => {
  try {
    const EventRegistration = require('../models/EventRegistration');
    const Event = require('../models/Event');
    
    const registrations = await EventRegistration.find({ userId: req.params.id, status: 'registered' });
    const eventIds = registrations.map(r => r.eventId);
    
    // Only return public events
    const events = await Event.find({ _id: { $in: eventIds }, visibility: 'public' });
    
    const now = new Date();
    const upcoming = [];
    const past = [];
    
    events.forEach(event => {
      if (new Date(event.endDate) >= now) {
        upcoming.push(event);
      } else {
        past.push(event);
      }
    });
    
    res.json({ upcoming, past });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/users/:id/profile
router.get('/:id/profile', authMiddleware.optionalAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const targetUser = await User.findById(req.params.id).select(
      'username full_name email avatar_url university department degree academicYear semester section batch graduation_year bio location learningStreak badges totalQuizPoints skills nonTechnicalSkills preferredTechnologies careerInterests domainsOfInterest careerGoal skillsProfilePublic role interestTags institutionVerified privacySettings lastActiveAt blocked_users blockedUsers banned deletedAt deactivatedAt'
    );
    if (!targetUser || targetUser.deletedAt || targetUser.banned || targetUser.deactivatedAt) {
      return res.status(404).json({ message: 'User not found' });
    }

    const viewerId = req.user?.id || null;
    const isSelf = viewerId === targetUser._id.toString();

    let viewer = null;
    if (viewerId && !isSelf) {
      viewer = await User.findById(viewerId).select('blocked_users blockedUsers banned deletedAt').lean();
      if (isEitherBlocked(viewer, targetUser)) {
        return res.status(403).json({ message: 'This profile is unavailable due to privacy or block settings.' });
      }
    }

    const connState = viewerId && !isSelf
      ? await getConnectionState(viewerId, targetUser._id)
      : { status: isSelf ? 'self' : 'none', connectionId: null };

    const privacy = getEffectivePrivacy(targetUser);
    const isConnected = connState.status === 'connected';
    const onlineUsers = req.app.get('onlineUsers');

    const canViewFull =
      isSelf ||
      privacy.profileVisibility === 'public' ||
      (privacy.profileVisibility === 'connections' && isConnected);

    const messagingPermission = viewer && !isSelf
      ? await canUsersMessage(viewer, targetUser)
      : { allowed: isSelf ? false : privacy.allowMessagesFrom === 'everyone' };

    const baseProfile = {
      _id: targetUser._id,
      username: targetUser.username,
      full_name: targetUser.full_name,
      avatar_url: targetUser.avatar_url,
      role: targetUser.role,
      institutionVerified: targetUser.institutionVerified,
      connectionStatus: connState.status,
      connectionId: connState.connectionId || null,
      canMessage: messagingPermission.allowed,
      messageRestrictedReason: messagingPermission.allowed ? null : messagingPermission.reason,
      isOnline:
        (isSelf || privacy.showOnlineStatus) &&
        Boolean(
          (onlineUsers && typeof onlineUsers.has === 'function' && onlineUsers.has(targetUser._id.toString())) ||
          (targetUser.lastActiveAt && Date.now() - new Date(targetUser.lastActiveAt).getTime() < 5 * 60 * 1000)
        ),
      privacySettings: isSelf ? privacy : {
        profileVisibility: privacy.profileVisibility,
        showDepartmentYear: privacy.showDepartmentYear,
        showConnections: privacy.showConnections,
        showActivity: privacy.showActivity,
        showOnlineStatus: privacy.showOnlineStatus,
        allowMessagesFrom: privacy.allowMessagesFrom
      },
      isRestricted: !canViewFull
    };

    if (!canViewFull) {
      return res.json({
        ...baseProfile,
        bio: privacy.profileVisibility === 'connections' ? (targetUser.bio || '') : '',
        skills: [],
        badges: [],
        studyGroups: [],
        teams: [],
        connections: [],
        connectionsCount: 0,
        recentActivity: []
      });
    }

    const showDeptYear = isSelf || privacy.showDepartmentYear;
    const showConnections = isSelf || privacy.showConnections;
    const showActivity = isSelf || privacy.showActivity;
    const showContactInfo = isSelf || privacy.showContactInfo;
    const showLearningProgress = isSelf || privacy.showLearningProgress;
    const showCommunityMemberships = isSelf || privacy.showCommunityMemberships;
    const showSkillsProfile = isSelf || privacy.showSkillsProfile;

    // Real Study Groups (only public groups OR groups viewer is also in, respecting showCommunityMemberships)
    const targetGroups = showCommunityMemberships
      ? await StudyGroup.find({
          memberships: { $elemMatch: { user: targetUser._id, status: 'active' } }
        })
          .select('name description category privacy member_limit memberships last_activity')
          .limit(12)
          .lean()
      : [];

    const visibleGroups = targetGroups
      .filter((g) => {
        if (isSelf || g.privacy === 'public') return true;
        if (!viewerId) return false;
        return (g.memberships || []).some(
          (m) => toIdString(m.user) === viewerId && m.status === 'active'
        );
      })
      .map((g) => ({
        _id: g._id,
        name: g.name,
        category: g.category,
        privacy: g.privacy,
        member_count: (g.memberships || []).filter((m) => m.status === 'active').length
      }));

    // Real Teams / Projects
    const visibleTeams = await Team.find({
      $or: [{ creator: targetUser._id }, { 'members.user': targetUser._id }],
      status: { $ne: 'archived' }
    })
      .select('title category status teamSize requiredSkills')
      .limit(8)
      .lean();

    // Real Connections list/count (if privacy allows)
    let connectionsCount = 0;
    let connectionsPreview = [];
    if (showConnections) {
      const conns = await Connection.find({
        status: 'accepted',
        $or: [{ userA: targetUser._id }, { userB: targetUser._id }]
      })
        .sort({ respondedAt: -1, updatedAt: -1 })
        .populate('userA', 'username full_name avatar_url university department')
        .populate('userB', 'username full_name avatar_url university department')
        .lean();
      connectionsCount = conns.length;
      connectionsPreview = conns.slice(0, 8).map((c) => {
        const peer = toIdString(c.userA) === targetUser._id.toString() ? c.userB : c.userA;
        return peer
          ? {
              _id: peer._id,
              username: peer.username,
              full_name: peer.full_name || peer.username,
              avatar_url: peer.avatar_url || '',
              university: peer.university || ''
            }
          : null;
      }).filter(Boolean);
    }

    // Recent public activity (non-private milestones only)
    const recentActivity = [];
    if (showActivity) {
      for (const g of visibleGroups.slice(0, 4)) {
        recentActivity.push({
          type: 'study_group',
          title: `Active in ${g.name}`,
          subtitle: `${g.category} study group`,
          href: `/study-groups/${g._id}`,
          timestamp: null
        });
      }
      for (const t of visibleTeams.slice(0, 4)) {
        recentActivity.push({
          type: 'team',
          title: `Collaborating on ${t.title}`,
          subtitle: t.category || 'Team project',
          href: `/team-hunt/${t._id}`,
          timestamp: null
        });
      }
    }

    res.json({
      ...baseProfile,
      email: showContactInfo ? (targetUser.email || '') : undefined,
      university: targetUser.university || '',
      department: showDeptYear ? targetUser.department || '' : '',
      degree: showDeptYear ? targetUser.degree || '' : '',
      academicYear: showDeptYear ? targetUser.academicYear || '' : '',
      semester: showDeptYear ? targetUser.semester || '' : '',
      section: showDeptYear ? targetUser.section || '' : '',
      batch: showDeptYear ? targetUser.batch || '' : '',
      graduation_year: showDeptYear ? targetUser.graduation_year || null : null,
      bio: targetUser.bio || '',
      location: targetUser.location || '',
      learningStreak: showLearningProgress ? targetUser.learningStreak : null,
      badges: showLearningProgress ? (targetUser.badges || []) : [],
      totalQuizPoints: showLearningProgress ? (targetUser.totalQuizPoints || 0) : null,
      skills: showSkillsProfile ? (targetUser.skills || []) : [],
      nonTechnicalSkills: showSkillsProfile ? (targetUser.nonTechnicalSkills || []) : [],
      preferredTechnologies: showSkillsProfile ? (targetUser.preferredTechnologies || []) : [],
      careerInterests: showSkillsProfile ? (targetUser.careerInterests || []) : [],
      domainsOfInterest: showSkillsProfile ? (targetUser.domainsOfInterest || []) : [],
      careerGoal: showSkillsProfile ? (targetUser.careerGoal || {}) : {},
      skillsProfilePublic: targetUser.skillsProfilePublic,
      interestTags: targetUser.interestTags || [],
      studyGroups: visibleGroups,
      teams: visibleTeams,
      connectionsCount,
      connections: connectionsPreview,
      recentActivity
    });
  } catch (error) {
    console.error('Get user profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/users/me/notification-preferences
router.get('/me/notification-preferences', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('notificationPreferences');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user.notificationPreferences || {});
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/users/me/notification-preferences
router.put('/me/notification-preferences', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    for (const key of Object.keys(req.body)) {
      user.notificationPreferences[key] = req.body[key];
    }
    await user.save();
    
    res.json(user.notificationPreferences);
  } catch (error) {
    console.error('Error updating preferences:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/users/me/skills-privacy
router.put('/me/skills-privacy', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    user.skillsProfilePublic = req.body.skillsProfilePublic;
    await user.save();
    
    res.json({ skillsProfilePublic: user.skillsProfilePublic });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/users/:id/skills-profile
router.get('/:id/skills-profile', async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .populate({
        path: 'skills.sourceCourses',
        select: 'title provider thumbnailImage category level'
      })
      .select('full_name avatar_url learningStreak skillsProfilePublic skills gamification_badges is_verified_host');

    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.skillsProfilePublic) return res.status(403).json({ message: 'This profile is private.' });

    // Count total certificates (which equates to completed courses in the skills arrays, deduplicated)
    const courseIds = new Set();
    user.skills.forEach(skill => {
      skill.sourceCourses.forEach(course => {
        if(course._id) courseIds.add(course._id.toString());
      });
    });

    res.json({
      full_name: user.full_name,
      avatar_url: user.avatar_url,
      learningStreak: user.learningStreak,
      skills: user.skills,
      totalCertificates: courseIds.size
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching skills profile' });
  }
});

// GET /api/users/me/courses
router.get('/me/courses', authMiddleware, async (req, res) => {
  try {
    const CourseEnrollment = require('../models/CourseEnrollment');
    const Notification = require('../models/Notification');
    const User = require('../models/User');

    const user = await User.findById(req.user.id)
      .populate({
        path: 'skills.sourceCourses',
        select: 'title provider thumbnailImage category level'
      })
      .select('learningStreak skillsProfilePublic skills');

    const enrollments = await CourseEnrollment.find({ userId: req.user.id })
      .populate('courseId')
      .sort({ updatedAt: -1 });

    const result = {
      enrolled: [],
      in_progress: [],
      completed: [],
      learningStreak: user?.learningStreak || { current: 0, longest: 0, lastActiveDate: null },
      skillsProfilePublic: user?.skillsProfilePublic || false,
      skills: user?.skills || []
    };

    const now = new Date();
    const msPerDay = 1000 * 60 * 60 * 24;

    for (let enrollment of enrollments) {
      // Logic for stalled and 5-day reminders
      if (enrollment.status === 'in_progress') {
        const lastUpdate = enrollment.lastProgressUpdateAt ? new Date(enrollment.lastProgressUpdateAt) : new Date(enrollment.updatedAt);
        const diffDays = Math.floor(Math.abs(now - lastUpdate) / msPerDay);
        
        enrollment = enrollment.toObject();
        enrollment.daysSinceUpdate = diffDays;
        
        if (diffDays >= 30) {
          enrollment.isStalled = true;
        }

        // 5-day gentle reminder logic
        // If it's been exactly 5 days (or 6, to give a buffer), we notify. 
        // We ensure we don't spam by checking if a notification for this course already exists recently.
        if (diffDays === 5 || diffDays === 6) {
          const recentNotification = await Notification.findOne({
            userId: req.user.id,
            type: 'course_reminder',
            relatedContentId: enrollment.courseId._id,
            createdAt: { $gte: new Date(now.getTime() - 3 * msPerDay) } // within last 3 days
          });

          if (!recentNotification) {
            await Notification.create({
              userId: req.user.id,
              type: 'course_reminder',
              relatedContentId: enrollment.courseId._id,
              message: `Pick up where you left off in ${enrollment.courseId.title}. You've got this!`
            });
          }
        }
      } else {
        enrollment = enrollment.toObject();
      }

      if (enrollment.status === 'enrolled') result.enrolled.push(enrollment);
      else if (enrollment.status === 'in_progress') result.in_progress.push(enrollment);
      else if (enrollment.status === 'completed') result.completed.push(enrollment);
    }

    res.json(result);
  } catch (error) {
    console.error('Error fetching user courses:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/users/me/learning-paths
router.get('/me/learning-paths', authMiddleware, async (req, res) => {
  try {
    const LearningPathEnrollment = require('../models/LearningPathEnrollment');
    const CourseEnrollment = require('../models/CourseEnrollment');
    
    const enrollments = await LearningPathEnrollment.find({ userId: req.user.id })
      .populate('pathId')
      .sort({ createdAt: -1 });

    const results = [];

    // Calculate progress for each path
    for (let enrollment of enrollments) {
      if (!enrollment.pathId) continue;
      const path = enrollment.pathId;
      const courseIds = path.courseIds || [];
      
      let completedCount = 0;
      if (courseIds.length > 0) {
        const completedCourses = await CourseEnrollment.countDocuments({
          userId: req.user.id,
          courseId: { $in: courseIds },
          status: 'completed'
        });
        completedCount = completedCourses;
      }

      const progressPercent = courseIds.length > 0 
        ? Math.round((completedCount / courseIds.length) * 100) 
        : 0;

      results.push({
        _id: enrollment._id,
        path: path,
        progressPercent,
        completedCourses: completedCount,
        totalCourses: courseIds.length,
        enrolledAt: enrollment.enrolledAt
      });
    }

    res.json(results);
  } catch (error) {
    console.error('Error fetching user learning paths:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/users/report
router.post('/report', authMiddleware, async (req, res) => {
  try {
    const Report = require('../models/Report');
    const { content_type, content_id, reason, details } = req.body;
    
    // In our simplified Report model, reported_by maps to the user making the report.
    // If the schema requires specific fields for 'details' we can map them, but we'll use 'admin_note' as a placeholder for extra text if needed.
    const report = new Report({
      content_type,
      content_id,
      reported_by: req.user.id,
      reason: reason + (details ? ` - ${details}` : '')
    });
    
    await report.save();

    try {
      const GovernanceReport = require('../models/GovernanceReport');
      const mappedType = ['user', 'note', 'community_post', 'opportunity', 'event'].includes(content_type)
        ? content_type
        : 'user';
      await GovernanceReport.create({
        category: mappedType === 'user' ? 'suspicious_account' : 'policy_violation',
        targetType: mappedType,
        targetId: String(content_id),
        targetUserId: mappedType === 'user' && mongoose.Types.ObjectId.isValid(content_id) ? content_id : null,
        reporterId: req.user.id,
        reason: String(reason || 'Policy violation').trim().slice(0, 400),
        details: details ? String(details).trim().slice(0, 2000) : '',
        status: 'submitted',
        statusHistory: [{ fromStatus: null, toStatus: 'submitted', action: 'report_submitted', reason: String(reason || 'Policy violation').slice(0, 400), actorId: req.user.id, actorName: 'Reporter (Protected)', actorRole: 'reporter' }],
      });
    } catch {
      // Ignore duplicate GovernanceReport mirrors safely
    }

    res.status(201).json({ message: 'Report submitted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error submitting report', error: error.message });
  }
});

// POST /api/users/:id/block - Unified block toggle (syncs blockedUsers & blocked_users cleanly)
router.post('/:id/block', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    if (req.user.id === req.params.id) {
      return res.status(400).json({ message: 'Cannot block yourself' });
    }

    const userToBlock = await User.findById(req.params.id).select('_id');
    if (!userToBlock) return res.status(404).json({ message: 'User not found' });

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const currentBlocked = getBlockedIdSet(user);
    const targetId = req.params.id;
    const isCurrentlyBlocked = currentBlocked.has(targetId);

    if (isCurrentlyBlocked) {
      currentBlocked.delete(targetId);
    } else {
      currentBlocked.add(targetId);
    }

    const syncedList = Array.from(currentBlocked);
    user.blockedUsers = syncedList;
    user.blocked_users = syncedList;
    await user.save();

    res.json({
      message: isCurrentlyBlocked ? 'User unblocked successfully' : 'User blocked successfully',
      blocked: !isCurrentlyBlocked,
      blocked_users: user.blocked_users,
      blockedUsers: user.blockedUsers
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error blocking user', error: error.message });
  }
});

// GET /api/users/me/visibility-analytics
router.get('/me/visibility-analytics', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('careerVisibility recruiterProfile role')
      .populate({
        path: 'careerVisibility.profileViewers.recruiter',
        select: 'full_name recruiterProfile'
      });
      
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    // Format recent viewers masking unverified recruiters
    const recentViewers = (user.careerVisibility?.profileViewers || [])
      .sort((a, b) => b.viewedAt - a.viewedAt)
      .slice(0, 10)
      .map(v => {
        const recruiterData = v.recruiter;
        if (!recruiterData) return { _id: v._id, viewedAt: v.viewedAt, name: 'A recruiter' };
        
        const isVerified = recruiterData.recruiterProfile?.verificationStatus === 'verified';
        if (isVerified) {
          return {
            _id: v._id,
            viewedAt: v.viewedAt,
            name: recruiterData.full_name,
            company: recruiterData.recruiterProfile.companyName
          };
        } else {
          return {
            _id: v._id,
            viewedAt: v.viewedAt,
            name: 'A recruiter'
          };
        }
      });

    res.json({
      profileViewCount: user.careerVisibility?.profileViewCount || 0,
      recentViewers,
      topSearchKeywords: user.careerVisibility?.searchKeywords || []
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/users/me/visibility
router.put('/me/visibility', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    const { 
      openToWork, 
      visibleToRecruiters, 
      visiblePreferredRoles, 
      visiblePreferredLocations, 
      expectedCTC, 
      noticePeriod 
    } = req.body;

    if (!user.careerVisibility) user.careerVisibility = {};

    if (openToWork !== undefined) user.careerVisibility.openToWork = openToWork;
    if (visibleToRecruiters !== undefined) user.careerVisibility.visibleToRecruiters = visibleToRecruiters;
    if (visiblePreferredRoles) user.careerVisibility.visiblePreferredRoles = visiblePreferredRoles;
    if (visiblePreferredLocations) user.careerVisibility.visiblePreferredLocations = visiblePreferredLocations;
    if (expectedCTC) user.careerVisibility.expectedCTC = expectedCTC;
    if (noticePeriod !== undefined) user.careerVisibility.noticePeriod = noticePeriod;
    user.careerVisibility.profileLastUpdatedForVisibility = new Date();
    
    // Sync searchKeywords
    const keywords = new Set();
    if (user.careerVisibility.visiblePreferredRoles) {
      user.careerVisibility.visiblePreferredRoles.forEach(r => keywords.add(r));
    }
    if (user.degree) keywords.add(user.degree);
    if (user.skills) user.skills.forEach(s => keywords.add(s.skillName));
    user.careerVisibility.searchKeywords = Array.from(keywords);
    await user.save();
    res.json({ message: 'Visibility updated successfully', careerVisibility: user.careerVisibility });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/users/me/application-profile
router.put('/me/application-profile', authMiddleware, async (req, res) => {
  try {
    const { resumeUrl, defaultCoverLetter } = req.body;
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.defaultApplicationProfile = {
      ...user.defaultApplicationProfile,
      resumeUrl: resumeUrl !== undefined ? resumeUrl : user.defaultApplicationProfile?.resumeUrl,
      defaultCoverLetter: defaultCoverLetter !== undefined ? defaultCoverLetter : user.defaultApplicationProfile?.defaultCoverLetter
    };

    await user.save();
    res.json({ message: 'Application profile updated', defaultApplicationProfile: user.defaultApplicationProfile });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/users/:id/mute
router.post('/:id/mute', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    const targetId = req.params.id;
    const isMuted = user.muted_users.includes(targetId);
    
    if (isMuted) {
      user.muted_users = user.muted_users.filter(id => id.toString() !== targetId);
    } else {
      user.muted_users.push(targetId);
    }
    
    await user.save();
    res.json({ message: isMuted ? 'User unmuted' : 'User muted', muted_users: user.muted_users });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

const { getUserReviews } = require('../controllers/teamReviewController');
router.get('/:id/reviews', getUserReviews);

const teamBadgeService = require('../services/teamBadgeService');
router.get('/:id/teamhunt-stats', async (req, res) => {
  try {
    const stats = await teamBadgeService.evaluateUserBadges(req.params.id);
    const user = await User.findById(req.params.id).select('gamification_badges');
    res.json({
      stats,
      badges: user?.gamification_badges?.filter(b => ['RELIABLE_TEAMMATE', 'TEAM_BUILDER'].includes(b.badge_id)) || []
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
