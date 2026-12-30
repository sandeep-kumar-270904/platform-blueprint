const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const Subject = require('../models/Subject');
const WorkspaceNote = require('../models/WorkspaceNote');
const WorkspaceResource = require('../models/WorkspaceResource');
const StudyGoal = require('../models/StudyGoal');
const AcademicTask = require('../models/AcademicTask');
const StudySessionLog = require('../models/StudySessionLog');
const StudyGroup = require('../models/StudyGroup');
const GroupSession = require('../models/GroupSession');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const { buildSafeRegex } = require('../utils/regexSafety');

async function buildLearningWorkspaceOverview(userId) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1);

  const [
    subjectsRaw,
    recentNotes,
    savedResources,
    recentResources,
    goalsRaw,
    pendingTasks,
    myStudyGroups,
    myClassroomRegs,
    recentSessions,
  ] = await Promise.all([
    Subject.find({ userId, isArchived: false }).sort({ lastAccessedAt: -1 }).limit(12).lean(),
    WorkspaceNote.find({ ownerId: userId, isArchived: false })
      .populate('subjectId', 'name code accentColor')
      .sort({ isPinned: -1, lastOpenedAt: -1, lastEditedAt: -1 })
      .limit(6)
      .select('title folder tags subjectId isPinned isBookmarked lastEditedAt lastOpenedAt revision')
      .lean(),
    WorkspaceResource.find({ userId, isBookmarked: true })
      .populate('subjectId', 'name code accentColor')
      .sort({ updatedAt: -1 })
      .limit(6)
      .lean(),
    WorkspaceResource.find({ userId, lastViewedAt: { $ne: null } })
      .populate('subjectId', 'name code')
      .sort({ lastViewedAt: -1 })
      .limit(5)
      .lean(),
    StudyGoal.find({ userId, status: { $in: ['active', 'paused'] } })
      .populate('subjectId', 'name code accentColor')
      .sort({ targetDate: 1 })
      .limit(8)
      .lean(),
    AcademicTask.find({ userId, isArchived: false, status: { $in: ['todo', 'in_progress'] } })
      .populate('subjectId', 'name code accentColor')
      .sort({ dueAt: 1, priority: -1 })
      .limit(8)
      .lean(),
    StudyGroup.find({ memberships: { $elemMatch: { user: userId, status: 'active' } } })
      .select('name category description memberships last_activity')
      .sort({ last_activity: -1 })
      .limit(6)
      .lean(),
    ClassroomParticipant.find({ user_id: userId, status: { $in: ['registered', 'attending'] } })
      .select('classroom_id')
      .lean(),
    StudySessionLog.find({ userId }).sort({ startedAt: -1 }).limit(6).populate('subjectId', 'name').lean(),
  ]);

  const subjects = subjectsRaw.map((s) => {
    const topics = s.topics || [];
    const completed = topics.filter((t) => t.status === 'completed').length;
    const calculatedPercent = topics.length > 0 ? Math.round((completed / topics.length) * 100) : 0;
    return {
      ...s,
      progressSummary: {
        totalTopics: topics.length,
        completedTopics: completed,
        calculatedPercent,
        manualProgressOverride: typeof s.manualProgressOverride === 'number' ? s.manualProgressOverride : null,
        progressSource: typeof s.manualProgressOverride === 'number' ? 'user_entered' : 'calculated',
      },
    };
  });

  const todayStudyTasks = [];
  const activeGoals = goalsRaw.map((g) => {
    const tasks = g.tasks || [];
    const completedCount = tasks.filter((t) => t.status === 'completed').length;
    for (const t of tasks) {
      if (t.status === 'completed') continue;
      const d = t.scheduledDate || t.dueAt;
      if (!d || (new Date(d) >= startOfToday && new Date(d) <= endOfToday)) {
        todayStudyTasks.push({
          ...t,
          goalId: g._id,
          goalTitle: g.title,
          subject: g.subjectId || null,
        });
      }
    }
    return {
      ...g,
      progressSummary: {
        totalTasks: tasks.length,
        completedTasks: completedCount,
        calculatedPercent: tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0,
      },
    };
  });

  const groupIds = myStudyGroups.map((g) => g._id);
  const classIds = myClassroomRegs.map((c) => c.classroom_id);
  const subjectKeywords = subjects.map((s) => s.name).filter(Boolean).slice(0, 5);

  const [upcomingGroupSessions, upcomingClassrooms, recommendedGroups] = await Promise.all([
    groupIds.length
      ? GroupSession.find({ group_id: { $in: groupIds }, status: { $in: ['scheduled', 'active'] }, scheduled_at: { $gte: startOfToday } })
          .populate('group_id', 'name')
          .sort({ scheduled_at: 1 })
          .limit(4)
          .lean()
      : Promise.resolve([]),
    classIds.length
      ? VirtualClassroom.find({ _id: { $in: classIds }, status: { $in: ['scheduled', 'live'] }, scheduled_at: { $gte: startOfToday } })
          .sort({ scheduled_at: 1 })
          .limit(4)
          .select('title subject scheduled_at status sessionCategory')
          .lean()
      : Promise.resolve([]),
    StudyGroup.find({
      privacy: 'public',
      memberships: { $not: { $elemMatch: { user: userId } } },
      ...(subjectKeywords.length
        ? {
            $or: subjectKeywords.map((kw) => ({
              $or: [
                { name: { $regex: buildSafeRegex(kw.slice(0, 40), 'i') } },
                { category: { $regex: buildSafeRegex(kw.slice(0, 40), 'i') } },
              ],
            })),
          }
        : {}),
    })
      .select('name category description memberships')
      .limit(4)
      .lean(),
  ]);

  const upcomingAcademicDeadlines = pendingTasks
    .filter((t) => t.dueAt)
    .slice(0, 5);

  return {
    continueLearning: {
      recentSubject: subjects[0] || null,
      recentNote: recentNotes[0] || null,
      recentResource: recentResources[0] || null,
    },
    subjects,
    recentNotes,
    savedResources,
    recentResources,
    todayStudyTasks: todayStudyTasks.slice(0, 6),
    activeGoals,
    pendingAssignments: pendingTasks,
    upcomingAcademicDeadlines,
    upcomingStudySessions: [
      ...upcomingGroupSessions.map((gs) => ({
        _id: gs._id,
        kind: 'study_group_session',
        title: gs.title,
        subtitle: gs.group_id?.name || 'Study Group',
        scheduledAt: gs.scheduled_at,
        href: `/study-groups/${gs.group_id?._id || gs.group_id}`,
      })),
      ...upcomingClassrooms.map((cls) => ({
        _id: cls._id,
        kind: 'virtual_classroom',
        title: cls.title,
        subtitle: cls.subject || 'Virtual Classroom',
        scheduledAt: cls.scheduled_at,
        href: cls.status === 'live' ? `/classroom/${cls._id}` : `/class-preview/${cls._id}`,
      })),
    ].sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    recommendedStudyGroups: recommendedGroups,
    myStudyGroups,
    recentSessions,
  };
}

// GET /api/learning-workspace/overview
router.get('/overview', authMiddleware, async (req, res) => {
  try {
    const overview = await buildLearningWorkspaceOverview(req.user.id);
    res.json(overview);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load learning workspace', error: err.message });
  }
});

// GET /api/learning-workspace/progress - Honest progress & analytics distinguishing calculated vs auto-recorded vs user-entered
router.get('/progress', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const [subjects, goals, tasks, resources, sessions] = await Promise.all([
      Subject.find({ userId, isArchived: false }).lean(),
      StudyGoal.find({ userId, status: { $ne: 'archived' } }).lean(),
      AcademicTask.find({ userId, isArchived: false }).lean(),
      WorkspaceResource.find({ userId }).lean(),
      StudySessionLog.find({ userId }).sort({ startedAt: -1 }).limit(30).populate('subjectId', 'name').lean(),
    ]);

    const subjectBreakdown = subjects.map((s) => {
      const topics = s.topics || [];
      const completedTopics = topics.filter((t) => t.status === 'completed').length;
      const pendingTopics = topics.filter((t) => t.status !== 'completed').length;
      const calculatedPercent = topics.length > 0 ? Math.round((completedTopics / topics.length) * 100) : 0;
      const userEnteredMinutes = sessions
        .filter((sess) => String(sess.subjectId?._id || sess.subjectId) === String(s._id) && sess.recordSource === 'user_entered')
        .reduce((acc, sess) => acc + (sess.durationMinutes || 0), 0);

      return {
        subjectId: s._id,
        name: s.name,
        code: s.code,
        totalTopics: topics.length,
        completedTopics,
        pendingTopics,
        calculatedPercent,
        manualProgressOverride: typeof s.manualProgressOverride === 'number' ? s.manualProgressOverride : null,
        loggedMinutesUserEntered: userEnteredMinutes,
      };
    });

    const allStudyTasks = goals.flatMap((g) => g.tasks || []);
    const completedStudyTasks = allStudyTasks.filter((t) => t.status === 'completed').length;
    const completedAcademicTasks = tasks.filter((t) => t.status === 'completed' || t.status === 'submitted').length;
    const totalResourceViews = resources.reduce((sum, r) => sum + (r.viewCount || 0), 0);
    const totalUserEnteredMinutes = sessions
      .filter((s) => s.recordSource === 'user_entered')
      .reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
    const totalAutoRecordedMinutes = sessions
      .filter((s) => s.recordSource === 'auto_recorded')
      .reduce((sum, s) => sum + (s.durationMinutes || 0), 0);

    res.json({
      calculatedProgress: {
        subjectsCount: subjects.length,
        totalTopics: subjectBreakdown.reduce((s, b) => s + b.totalTopics, 0),
        completedTopics: subjectBreakdown.reduce((s, b) => s + b.completedTopics, 0),
        pendingTopics: subjectBreakdown.reduce((s, b) => s + b.pendingTopics, 0),
        totalStudyTasks: allStudyTasks.length,
        completedStudyTasks,
        activeGoalsCount: goals.filter((g) => g.status === 'active').length,
        completedGoalsCount: goals.filter((g) => g.status === 'completed').length,
        totalAcademicTasks: tasks.length,
        completedAcademicTasks,
      },
      autoRecordedActivity: {
        resourcesSavedCount: resources.length,
        totalResourceViews,
        autoRecordedStudyMinutes: totalAutoRecordedMinutes,
      },
      userEnteredProgress: {
        manualOverrideSubjectsCount: subjectBreakdown.filter((b) => b.manualProgressOverride !== null).length,
        userLoggedSessionCount: sessions.filter((s) => s.recordSource === 'user_entered').length,
        userLoggedStudyMinutes: totalUserEnteredMinutes,
      },
      subjectBreakdown,
      sessionHistory: sessions,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load learning progress analytics', error: err.message });
  }
});

module.exports = {
  router,
  buildLearningWorkspaceOverview,
};
