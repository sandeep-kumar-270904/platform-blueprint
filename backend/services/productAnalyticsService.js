const mongoose = require('mongoose');
const ProductEvent = require('../models/ProductEvent');
const User = require('../models/User');
const Note = require('../models/Note');
const CommunityPost = require('../models/CommunityPost');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const EventRegistration = require('../models/EventRegistration');
const JobApplication = require('../models/JobApplication');
const StudyGoal = require('../models/StudyGoal');
const ProductFeedback = require('../models/ProductFeedback');
const SupportTicket = require('../models/SupportTicket');
const Invite = require('../models/Invite');
const { PRODUCT_EVENT_TYPES, PRODUCT_MODULES } = require('../models/ProductEvent');

function toDateBucket(date = new Date()) {
  return new Date(date).toISOString().slice(0, 10);
}

/**
 * Records a privacy-conscious, deduplicated product telemetry event.
 * Honors User.privacySettings.allowProductAnalytics === false strictly.
 * Never stores raw message content, emails, or client IP addresses.
 */
async function recordProductEvent({
  userId,
  eventType,
  module,
  targetId = null,
  dedupeKey = null,
  institutionId = null,
  metadata = {},
} = {}) {
  try {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return { recorded: false, reason: 'invalid_user' };
    }
    if (!PRODUCT_EVENT_TYPES.includes(eventType) || !PRODUCT_MODULES.includes(module)) {
      return { recorded: false, reason: 'invalid_event_definition' };
    }

    const user = await User.findById(userId)
      .select('privacySettings.allowProductAnalytics institutionId isPilotParticipant deletedAt banned')
      .lean();
    if (!user || user.deletedAt || user.banned) {
      return { recorded: false, reason: 'inactive_user' };
    }
    if (user.privacySettings?.allowProductAnalytics === false) {
      return { recorded: false, reason: 'opted_out' };
    }

    const bucket = toDateBucket();
    const resolvedDedupe =
      typeof dedupeKey === 'string' && dedupeKey.trim()
        ? dedupeKey.trim().slice(0, 180)
        : targetId
          ? `${userId}:${eventType}:${String(targetId).slice(0, 64)}:${bucket}`
          : `${userId}:${eventType}:${bucket}`;

    const existing = await ProductEvent.findOne({ dedupeKey: resolvedDedupe }).select('_id').lean();
    if (existing) {
      return { recorded: false, reason: 'deduplicated' };
    }

    const doc = await ProductEvent.create({
      userId,
      institutionId: institutionId || user.institutionId || null,
      eventType,
      module,
      dateBucket: bucket,
      dedupeKey: resolvedDedupe,
      metadata: {
        ...(metadata?.stepId ? { stepId: String(metadata.stepId).slice(0, 60) } : {}),
        isPilot: Boolean(metadata?.isPilot || user.isPilotParticipant),
        ...(metadata?.source ? { source: String(metadata.source).slice(0, 60) } : {}),
      },
    });

    return { recorded: true, eventId: doc._id, dateBucket: bucket };
  } catch (err) {
    // Duplicate dedupeKey is expected when refreshes or double clicks occur
    if (err?.code === 11000) {
      return { recorded: false, reason: 'deduplicated' };
    }
    return { recorded: false, reason: 'error' };
  }
}

const ONBOARDING_STAGE_ORDER = [
  { id: 'welcome', label: 'Stage 1: Welcome' },
  { id: 'basic_profile', label: 'Stage 2: Basic Profile' },
  { id: 'academic', label: 'Stage 3: Academic Info' },
  { id: 'skills', label: 'Stage 4: Skills & Interests' },
  { id: 'learning_prefs', label: 'Stage 5: Learning Preferences' },
  { id: 'career', label: 'Stage 6: Career Interests' },
  { id: 'platform_tour', label: 'Stage 7: Platform Tour' },
];

async function computeProductEngagementMetrics({ days = 30, institutionId = null } = {}) {
  const safeDays = Math.min(180, Math.max(7, Number(days) || 30));
  const now = new Date();
  const sinceWindow = new Date(now.getTime() - safeDays * 86400000);
  const since7d = new Date(now.getTime() - 7 * 86400000);
  const since30d = new Date(now.getTime() - 30 * 86400000);

  const userScope = { deletedAt: null, banned: { $ne: true } };
  const eventScope = {};
  if (institutionId && mongoose.Types.ObjectId.isValid(institutionId)) {
    userScope.institutionId = new mongoose.Types.ObjectId(institutionId);
    eventScope.institutionId = new mongoose.Types.ObjectId(institutionId);
  }

  const scopedUsers = await User.find(userScope)
    .select(
      '_id created_at lastActiveAt hasCompletedOnboarding onboardingProgress isPilotParticipant pilotCohort referredBy ambassadorStatus institutionId'
    )
    .lean();

  const scopedUserIds = scopedUsers.map((u) => u._id);
  const totalRegistered = scopedUsers.length;
  const completedOnboarding = scopedUsers.filter((u) => Boolean(u.hasCompletedOnboarding)).length;
  const pilotParticipants = scopedUsers.filter((u) => Boolean(u.isPilotParticipant)).length;

  // Onboarding step completion / drop-off funnel grounded in real User.onboardingProgress
  const stageFunnel = ONBOARDING_STAGE_ORDER.map((stage, idx) => {
    const reached = scopedUsers.filter(
      (u) =>
        Boolean(u.hasCompletedOnboarding) ||
        (u.onboardingProgress?.completedSteps || []).includes(stage.id) ||
        (u.onboardingProgress?.skippedSteps || []).includes(stage.id) ||
        Number(u.onboardingProgress?.currentStep || 0) >= idx + 1
    ).length;
    const completedCount = scopedUsers.filter(
      (u) =>
        Boolean(u.hasCompletedOnboarding) ||
        (u.onboardingProgress?.completedSteps || []).includes(stage.id)
    ).length;
    return {
      stepId: stage.id,
      label: stage.label,
      reachedCount: reached,
      completedCount,
      completionPct: totalRegistered > 0 ? Math.round((completedCount / totalRegistered) * 100) : null,
    };
  });

  // WAU & MAU from deduplicated ProductEvent OR User.lastActiveAt (whichever real record proves activity)
  const [wauEventUsers, mauEventUsers] = await Promise.all([
    ProductEvent.distinct('userId', {
      ...eventScope,
      ...(scopedUserIds.length ? { userId: { $in: scopedUserIds } } : { userId: null }),
      createdAt: { $gte: since7d },
    }),
    ProductEvent.distinct('userId', {
      ...eventScope,
      ...(scopedUserIds.length ? { userId: { $in: scopedUserIds } } : { userId: null }),
      createdAt: { $gte: since30d },
    }),
  ]);

  const wauSet = new Set(wauEventUsers.map(String));
  const mauSet = new Set(mauEventUsers.map(String));
  for (const u of scopedUsers) {
    if (u.lastActiveAt) {
      const ts = new Date(u.lastActiveAt).getTime();
      if (ts >= since7d.getTime()) wauSet.add(String(u._id));
      if (ts >= since30d.getTime()) mauSet.add(String(u._id));
    }
  }
  const wau = wauSet.size;
  const mau = mauSet.size;
  const stickinessPct = mau > 0 ? Math.round((wau / mau) * 100) : null;

  // Real Day-7 cohort retention: users created between 7 and 37 days ago who showed activity >= 6 days after registration
  const cohortStart = new Date(now.getTime() - 37 * 86400000);
  const cohortEnd = new Date(now.getTime() - 7 * 86400000);
  const cohortUsers = scopedUsers.filter((u) => {
    const c = u.created_at ? new Date(u.created_at).getTime() : 0;
    return c >= cohortStart.getTime() && c <= cohortEnd.getTime();
  });

  let retainedDay7Count = 0;
  if (cohortUsers.length > 0) {
    const cohortIds = cohortUsers.map((u) => u._id);
    const laterEvents = await ProductEvent.aggregate([
      { $match: { userId: { $in: cohortIds } } },
      { $group: { _id: '$userId', latestEventAt: { $max: '$createdAt' } } },
    ]);
    const latestEventMap = new Map(laterEvents.map((e) => [String(e._id), new Date(e.latestEventAt).getTime()]));

    for (const u of cohortUsers) {
      const regMs = new Date(u.created_at).getTime();
      const lastActMs = Math.max(
        u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : 0,
        latestEventMap.get(String(u._id)) || 0
      );
      if (lastActMs - regMs >= 6 * 86400000) {
        retainedDay7Count += 1;
      }
    }
  }
  const day7RetentionPct =
    cohortUsers.length > 0 ? Math.round((retainedDay7Count / cohortUsers.length) * 100) : null;

  // Real module adoption across window (events + domain artifacts by scoped users)
  const scopedFilterBy = (field) =>
    institutionId ? { [field]: { $in: scopedUserIds } } : {};

  const [
    eventCountsByModule,
    notesInWindow,
    postsInWindow,
    classroomJoinsInWindow,
    eventRegsInWindow,
    appsInWindow,
    studyGoalsInWindow,
    feedbackInWindow,
    openTicketsCount,
    openBugsCount,
    referralsAttributedCount,
    pendingAmbassadorsCount,
    approvedAmbassadorsCount,
    platformInvitesSent,
  ] = await Promise.all([
    ProductEvent.aggregate([
      {
        $match: {
          ...eventScope,
          createdAt: { $gte: sinceWindow },
          ...(institutionId ? { userId: { $in: scopedUserIds } } : {}),
        },
      },
      {
        $group: {
          _id: '$module',
          eventsCount: { $sum: 1 },
          uniqueUsers: { $addToSet: '$userId' },
        },
      },
    ]),
    Note.countDocuments({ ...scopedFilterBy('user_id'), created_at: { $gte: sinceWindow } }),
    CommunityPost.countDocuments({ ...scopedFilterBy('user_id'), createdAt: { $gte: sinceWindow } }),
    ClassroomParticipant.countDocuments({ ...scopedFilterBy('user_id'), createdAt: { $gte: sinceWindow } }),
    EventRegistration.countDocuments({ ...scopedFilterBy('userId'), createdAt: { $gte: sinceWindow } }),
    JobApplication.countDocuments({ ...scopedFilterBy('userId'), createdAt: { $gte: sinceWindow } }),
    StudyGoal.countDocuments({ ...scopedFilterBy('userId'), createdAt: { $gte: sinceWindow } }),
    ProductFeedback.countDocuments({ ...scopedFilterBy('userId'), createdAt: { $gte: sinceWindow } }),
    SupportTicket.countDocuments({ ...scopedFilterBy('userId'), status: { $in: ['open', 'in_progress', 'waiting_for_user'] } }),
    ProductFeedback.countDocuments({
      ...scopedFilterBy('userId'),
      category: 'bug_report',
      status: { $in: ['new', 'submitted', 'under_review', 'in_progress'] },
    }),
    User.countDocuments({ ...userScope, referredBy: { $ne: null } }),
    User.countDocuments({ ...userScope, ambassadorStatus: 'pending' }),
    User.countDocuments({ ...userScope, ambassadorStatus: 'approved' }),
    Invite.countDocuments({ ...(institutionId ? { inviter: { $in: scopedUserIds } } : {}), type: { $in: ['platform_friend', 'community', 'study_group'] }, createdAt: { $gte: sinceWindow } }),
  ]);

  const evMap = new Map(
    eventCountsByModule.map((r) => [
      r._id,
      { eventsCount: r.eventsCount, uniqueUsers: Array.isArray(r.uniqueUsers) ? r.uniqueUsers.length : 0 },
    ])
  );

  const moduleBreakdown = [
    { module: 'notes', label: 'Notes Hub', recordsCreated: notesInWindow, trackedEvents: evMap.get('notes')?.eventsCount || 0, uniqueUsers: evMap.get('notes')?.uniqueUsers || 0 },
    { module: 'communities', label: 'Communities & Spaces', recordsCreated: postsInWindow, trackedEvents: evMap.get('communities')?.eventsCount || 0, uniqueUsers: evMap.get('communities')?.uniqueUsers || 0 },
    { module: 'virtual_classrooms', label: 'Virtual Classrooms', recordsCreated: classroomJoinsInWindow, trackedEvents: evMap.get('virtual_classrooms')?.eventsCount || 0, uniqueUsers: evMap.get('virtual_classrooms')?.uniqueUsers || 0 },
    { module: 'events', label: 'Events & Calendar', recordsCreated: eventRegsInWindow, trackedEvents: evMap.get('events')?.eventsCount || 0, uniqueUsers: evMap.get('events')?.uniqueUsers || 0 },
    { module: 'opportunities', label: 'Opportunities & Placements', recordsCreated: appsInWindow, trackedEvents: evMap.get('opportunities')?.eventsCount || 0, uniqueUsers: evMap.get('opportunities')?.uniqueUsers || 0 },
    { module: 'learning_workspace', label: 'Learning Workspace & Planner', recordsCreated: studyGoalsInWindow, trackedEvents: evMap.get('learning_workspace')?.eventsCount || 0, uniqueUsers: evMap.get('learning_workspace')?.uniqueUsers || 0 },
    { module: 'ai_assistant', label: 'AI Assistant', recordsCreated: evMap.get('ai_assistant')?.eventsCount || 0, trackedEvents: evMap.get('ai_assistant')?.eventsCount || 0, uniqueUsers: evMap.get('ai_assistant')?.uniqueUsers || 0 },
    { module: 'support_feedback', label: 'Feedback & Support', recordsCreated: feedbackInWindow, trackedEvents: evMap.get('support_feedback')?.eventsCount || 0, uniqueUsers: evMap.get('support_feedback')?.uniqueUsers || 0 },
  ].map((m) => ({
    ...m,
    totalSignal: m.recordsCreated + m.trackedEvents,
    isUnderused: m.recordsCreated + m.trackedEvents === 0,
  }));

  const underusedModules = moduleBreakdown.filter((m) => m.isUnderused).map((m) => m.module);

  // Pilot Expansion Decision Evaluation based strictly on actual observed signals
  let expansionRecommendation = 'continue_pilot';
  let expansionReason = 'Controlled pilot cohort is active; continue collecting weekly engagement and usability feedback before multi-college expansion.';
  if (totalRegistered < 15 || cohortUsers.length === 0) {
    expansionRecommendation = 'continue_pilot';
    expansionReason =
      'Insufficient real student cohort volume (need >= 15 active students and >= 7-day retention cohort data) to justify broad rollout.';
  } else if (openBugsCount >= 5 || (day7RetentionPct !== null && day7RetentionPct < 20)) {
    expansionRecommendation = 'improve_before_expansion';
    expansionReason = `Observed ${openBugsCount} unresolved bug report(s) and ${day7RetentionPct ?? 0}% Day-7 retention; prioritize usability/bug fixes before onboarding additional campuses.`;
  } else if (
    totalRegistered >= 50 &&
    (day7RetentionPct === null || day7RetentionPct >= 30) &&
    openBugsCount <= 2
  ) {
    expansionRecommendation = 'proceed_with_rollout';
    expansionReason = `Healthy cohort adoption (${totalRegistered} users, ${wau} WAU, ${day7RetentionPct ?? 'N/A'}% Day-7 retention, <=2 open bugs) supports phased institutional expansion.`;
  }

  return {
    windowDays: safeDays,
    scope: institutionId ? { institutionId: String(institutionId) } : { platformWide: true },
    measurementNote:
      'All counts reflect actual persisted database records and consented telemetry (opted-out accounts omitted from ProductEvent logging). Unavailable metrics are reported as null rather than estimated.',
    engagement: {
      totalRegistered,
      pilotParticipants,
      completedOnboarding,
      onboardingCompletionPct:
        totalRegistered > 0 ? Math.round((completedOnboarding / totalRegistered) * 100) : null,
      wau,
      mau,
      stickinessPct,
      day7CohortSize: cohortUsers.length,
      day7RetentionPct,
    },
    onboardingFunnel: stageFunnel,
    moduleBreakdown,
    underusedModules,
    growth: {
      referralsAttributedCount,
      pendingAmbassadorsCount,
      approvedAmbassadorsCount,
      platformInvitesSent,
    },
    pilotHealth: {
      feedbackInWindow,
      openTicketsCount,
      openBugReportsCount: openBugsCount,
      expansionRecommendation,
      expansionReason,
    },
  };
}

module.exports = {
  recordProductEvent,
  computeProductEngagementMetrics,
  ONBOARDING_STAGE_ORDER,
};
