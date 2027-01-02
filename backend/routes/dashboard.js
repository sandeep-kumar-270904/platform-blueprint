const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const Note = require('../models/Note');
const Idea = require('../models/Idea');
const Team = require('../models/Team');
const TeamMember = require('../models/TeamMember');
const TeamApplication = require('../models/TeamApplication');
const StudyGroup = require('../models/StudyGroup');
const Notification = require('../models/Notification');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const PlacementOnboarding = require('../models/PlacementOnboarding');
const User = require('../models/User');
const DSAProgress = require('../models/DSAProgress');
const DSAProblem = require('../models/DSAProblem');
const InterviewPrepProgress = require('../models/InterviewPrepProgress');
const TargetCompany = require('../models/TargetCompany');
const MentorBooking = require('../models/MentorBooking');
const PlacementProfile = require('../models/PlacementProfile');
const UserActivity = require('../models/UserActivity');
const OAAttempt = require('../models/OAAttempt');
const GDLiveSession = require('../models/GDLiveSession');
const CreatorContent = require('../models/CreatorContent');
const QuizAttempt = require('../models/QuizAttempt');
const RoommateConnection = require('../models/RoommateConnection');
const RoommateProfile = require('../models/RoommateProfile');
const EventRSVP = require('../models/EventRegistration');
const EventRegistration = EventRSVP;
const Connection = require('../models/Connection');
const DirectMessage = require('../models/DirectMessage');
const DirectMessageItem = require('../models/DirectMessageItem');
const Invite = require('../models/Invite');
const GroupSession = require('../models/GroupSession');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const Space = require('../models/Space');
const CommunityPost = require('../models/CommunityPost');
const Event = require('../models/Event');
const PersonalReminder = require('../models/PersonalReminder');
const { getUserScopedContextIds } = require('../services/eventAccessService');
const { toIdString, getBlockedIdSet, formatDiscoverableUser } = require('../services/socialPrivacyService');
const { canAccessSpace } = require('../services/communityPermissionService');
const { dashboardCache, notifyDashboardUpdate } = require('../services/dashboardCache');



const getTargetUserId = async (req) => {
  if (req.query.userId) {
    if (req.user && req.user.role === 'admin') {
      return req.query.userId;
    }
    // Alternatively fallback to db check if req.user.role isn't fresh
    const User = require('../models/User');
    const user = await User.findById(req.user.id);
    if (user && user.role === 'admin') {
      return req.query.userId;
    }
  }
  return req.user.id;
};

const PROGRESS_WEIGHTS = {
  dsaTarget: 50, dsaWeight: 0.40,
  prepTargetScore: 100, prepWeight: 0.30,
  mockTarget: 2, mockWeight: 0.30
};

// GET /api/dashboard/summary
router.get('/summary', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    const cacheKey = `dashboard_summary_${userId}`;
    const cachedData = dashboardCache.get(cacheKey);

    if (cachedData) {
      return res.json(cachedData);
    }

    // Parallel fetch with graceful degradation (selective field projections + lean reads)
    const results = await Promise.allSettled([
      Note.find({ user_id: userId }).select('views downloads').lean(), // 0: Notes
      Idea.countDocuments({ user_id: userId }), // 1: Ideas
      StudyGroup.countDocuments({ memberships: { $elemMatch: { user: userId, status: 'active' } } }), // 2: Teams
      Notification.countDocuments({ userId: userId, isRead: false }), // 3: Notifications
      QuizAttempt.find({ user: userId, status: 'completed' }).select('percentageScore').lean(), // 4: Quizzes
      ClassroomParticipant.countDocuments({ user_id: userId, status: { $in: ['attending', 'registered', 'waitlisted'] } }), // 5: Classrooms
      EventRSVP.countDocuments({ userId: userId }), // 6: Events
      UserActivity.find({ user_id: userId }).select('date').sort({ date: 1 }).lean() // 7: Streak/Activity
    ]);

    // Extract results safely
    const notesData = results[0].status === 'fulfilled' ? results[0].value : null;
    const ideasCount = results[1].status === 'fulfilled' ? results[1].value : null;
    const teamsCount = results[2].status === 'fulfilled' ? results[2].value : null;
    const notificationsCount = results[3].status === 'fulfilled' ? results[3].value : null;
    const quizAttempts = results[4].status === 'fulfilled' ? results[4].value : null;
    const classroomsCount = results[5].status === 'fulfilled' ? results[5].value : null;
    const eventsCount = results[6].status === 'fulfilled' ? results[6].value : null;
    const activities = results[7].status === 'fulfilled' ? results[7].value : null;

    // Derived Stats
    let notesViews = 0;
    let notesDownloads = 0;
    let notesCount = null;
    if (notesData) {
      notesCount = notesData.length;
      notesViews = notesData.reduce((sum, n) => sum + (n.views || 0), 0);
      notesDownloads = notesData.reduce((sum, n) => sum + (n.downloads || 0), 0);
    }

    let avgQuizScore = null;
    let totalQuizzes = null;
    if (quizAttempts) {
      totalQuizzes = quizAttempts.length;
      avgQuizScore = totalQuizzes > 0 
        ? Math.round(quizAttempts.reduce((acc, q) => acc + (q.percentageScore || 0), 0) / totalQuizzes) 
        : 0;
    }

    // Compute Streak
    let currentStreak = 0;
    if (activities && activities.length > 0) {
      // Simplistic streak logic (ignoring timezone complexity for dashboard summary)
      const uniqueDays = Array.from(new Set(activities.map(a => new Date(a.date).toDateString()))).map(d => new Date(d));
      uniqueDays.sort((a, b) => a - b);
      if (uniqueDays.length > 0) {
        let tempStreak = 1;
        for (let i = 1; i < uniqueDays.length; i++) {
          const diffDays = Math.round((uniqueDays[i] - uniqueDays[i - 1]) / (1000 * 60 * 60 * 24));
          if (diffDays === 1) tempStreak++;
          else tempStreak = 1;
        }
        const lastDay = uniqueDays[uniqueDays.length - 1];
        const today = new Date(new Date().toDateString());
        const diffToday = Math.round((today - lastDay) / (1000 * 60 * 60 * 24));
        if (diffToday <= 1) currentStreak = tempStreak;
      }
    }

    // Compute Dynamic Achievements
    const earnedAchievements = [];
    if (ideasCount !== null && ideasCount >= 3) earnedAchievements.push({ id: 'innovator', title: 'Innovator', progress: `${ideasCount}/3 ideas` });
    else if (ideasCount !== null) earnedAchievements.push({ id: 'innovator', title: 'Innovator', progress: `${ideasCount}/3 ideas`, locked: true });

    if (teamsCount !== null && teamsCount >= 2) earnedAchievements.push({ id: 'team_player', title: 'Team Player', progress: `${teamsCount}/2 teams` });
    else if (teamsCount !== null) earnedAchievements.push({ id: 'team_player', title: 'Team Player', progress: `${teamsCount}/2 teams`, locked: true });

    if (notesCount !== null && notesCount >= 5) earnedAchievements.push({ id: 'knowledge_sharer', title: 'Knowledge Sharer', progress: `${notesCount}/5 notes` });
    else if (notesCount !== null) earnedAchievements.push({ id: 'knowledge_sharer', title: 'Knowledge Sharer', progress: `${notesCount}/5 notes`, locked: true });

    const payload = {
      stats: {
        notesCount,
        notesViews,
        notesDownloads,
        ideasCount,
        teamsCount,
        notificationsCount,
        totalQuizzes,
        avgQuizScore,
        classroomsCount,
        eventsCount,
        currentStreak
      },
      achievements: earnedAchievements
    };

    dashboardCache.set(cacheKey, payload);
    res.json(payload);
  } catch (error) {
    console.error('Dashboard Summary Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/stats (Legacy fallback)
router.get('/stats', authMiddleware, (req, res) => {
  res.redirect(301, '/api/dashboard/summary');
});

// GET /api/dashboard/creators-summary
router.get('/creators-summary', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    const user = await User.findById(userId).select('creatorFollowers').lean();
    const allWork = await CreatorContent.find({ userId, status: { $ne: 'removed' } }).select('status views likes').lean();
    
    const totalPiecesPublished = allWork.filter(c => c.status === 'published').length;
    const totalViews = allWork.reduce((sum, c) => sum + (c.views || 0), 0);
    const totalLikes = allWork.reduce((sum, c) => sum + (c.likes || 0), 0);
    const followerCount = user?.creatorFollowers?.length || 0;

    const recentActivity = await Notification.find({
      userId,
      type: { $in: ['creator_publish', 'creator_comment', 'creator_like', 'creator_reply'] }
    }).sort({ createdAt: -1 }).limit(5);

    res.json({
      totalPiecesPublished,
      totalViews,
      totalLikes,
      followerCount,
      recentActivity
    });
  } catch (err) {
    res.status(500).json({ message: 'Error fetching creators summary', error: err.message });
  }
});

// GET /api/dashboard/roommate-summary
router.get('/roommate-summary', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    
    const profile = await RoommateProfile.findOne({ user: userId });
    
    if (!profile) {
      return res.json({ status: 'no_profile' });
    }
    
    // Calculate completeness score (matches frontend logic)
    let completenessScore = 0;
    const baseFields = [
      profile.bio,
      profile.budgetRange?.min,
      profile.moveInDate,
      profile.lifestyle_preferences?.cleanliness,
      profile.lifestyle_preferences?.sleepSchedule
    ];
    completenessScore += Math.round((baseFields.filter(Boolean).length / 5) * 50);

    if (profile.profilePhoto) completenessScore += 15;
    if (profile.galleryPhotos && profile.galleryPhotos.length > 0) completenessScore += 15;

    const prefFields = [
      profile.lifestyle_preferences?.smoking,
      profile.lifestyle_preferences?.pets
    ];
    completenessScore += Math.round((prefFields.filter(Boolean).length / 2) * 10);

    const advFields = [
      profile.lifestyle_preferences?.guestPolicy,
      profile.lifestyle_preferences?.cookingHabits,
      profile.lifestyle_preferences?.sharedSpaceExpectations
    ];
    completenessScore += Math.round((advFields.filter(Boolean).length / 3) * 10);

    // Count pending requests received by the user
    const pendingRequests = await RoommateConnection.countDocuments({
      recipient: userId,
      status: 'Pending'
    });
    
    // Count active connections
    const activeConnections = await RoommateConnection.countDocuments({
      $or: [{ requester: userId }, { recipient: userId }],
      status: 'Accepted'
    });
    
    res.json({
      status: profile.status === 'paused' ? 'paused' : (profile.visibility === 'hidden' ? 'hidden' : 'active'),
      completenessScore,
      pendingRequests,
      activeConnections
    });
  } catch (err) {
    console.error('Error fetching roommate summary:', err);
    res.status(500).json({ message: 'Error fetching roommate summary', error: err.message });
  }
});

// GET /api/dashboard/host
router.get('/host', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    
    const sessions = await VirtualClassroom.find({ host_id: userId }).sort({ scheduled_at: 1 });
    // Assume templates are empty for now as it's a mock
    const templates = [];
    
    res.json({ sessions, templates });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/analytics
router.get('/analytics', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    
    // Notes Analytics
    const notes = await Note.find({ user_id: userId })
      .select('title views downloads rating study_time_minutes last_viewed_at')
      .sort({ views: -1 });

    // Quizzes Analytics
    const quizAttempts = await QuizAttempt.find({ user: userId, status: 'completed' });
    const totalQuizzes = quizAttempts.length;
    const averageQuizScore = totalQuizzes > 0 
      ? Math.round(quizAttempts.reduce((acc, q) => acc + (q.percentageScore || 0), 0) / totalQuizzes) 
      : 0;

    // Collaboration Analytics (Study Groups)
    const activeStudyGroups = await StudyGroup.countDocuments({
      memberships: { $elemMatch: { user: userId, status: 'active' } }
    });

    // Connections Analytics (Roommates)
    const roommateConnections = await RoommateConnection.countDocuments({
      $or: [{ requester: userId }, { recipient: userId }],
      status: 'Accepted'
    });

    // Engagement Analytics (Virtual Classrooms)
    const sessionsHosted = await VirtualClassroom.countDocuments({ host_id: userId });
    const sessionsAttended = await ClassroomParticipant.countDocuments({
      user_id: userId,
      status: { $in: ['attending', 'registered', 'waitlisted'] }
    });

    res.json({
      notes,
      learning: {
        totalQuizzes,
        averageQuizScore
      },
      collaboration: {
        activeStudyGroups,
        roommateConnections
      },
      engagement: {
        sessionsHosted,
        sessionsAttended
      }
    });
  } catch (error) {
    console.error('Analytics Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

const JoinRequest = require('../models/JoinRequest');

// GET /api/dashboard/join-requests
router.get('/join-requests', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    // Get all ideas owned by the user
    const userIdeas = await Idea.find({ user_id: userId });
    const ideaIds = userIdeas.map(i => i._id);
    
    // Find all pending join requests for these ideas
    const requests = await JoinRequest.find({ idea_id: { $in: ideaIds }, status: 'pending' }).sort({ created_at: -1 });
    
    // Enrich with idea title and applicant name
    const applicantIds = [...new Set(requests.map(r => r.user_id))];
    const applicants = await User.find({ _id: { $in: applicantIds } }).select('username');
    const applicantMap = applicants.reduce((acc, u) => { acc[u._id] = u; return acc; }, {});
    
    const ideaMap = userIdeas.reduce((acc, i) => { acc[i._id] = i; return acc; }, {});
    
    const enriched = requests.map(r => {
      const rObj = r.toObject();
      rObj.id = r._id;
      rObj.idea_title = ideaMap[r.idea_id]?.title || 'Unknown Idea';
      rObj.applicant_name = applicantMap[r.user_id]?.username || 'Unknown User';
      return rObj;
    });
    
    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/dashboard/join-requests/:id/accept
router.post('/join-requests/:id/accept', authMiddleware, async (req, res) => {
  try {
    const request = await JoinRequest.findByIdAndUpdate(req.params.id, { status: 'accepted' }, { returnDocument: 'after' });
    if (!request) return res.status(404).json({ message: 'Request not found' });
    
    // In a real app we would add the user to the team here
    // const TeamMember = require('../models/TeamMember');
    // await new TeamMember({ team_id: request.team_id || request.idea_id, user_id: request.user_id, role: request.requested_role }).save();
    
    res.json({ message: 'Accepted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/dashboard/join-requests/:id/reject
router.post('/join-requests/:id/reject', authMiddleware, async (req, res) => {
  try {
    const request = await JoinRequest.findByIdAndUpdate(req.params.id, { status: 'rejected' }, { returnDocument: 'after' });
    if (!request) return res.status(404).json({ message: 'Request not found' });
    res.json({ message: 'Rejected successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/my-ideas
router.get('/my-ideas', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    const ideas = await Idea.find({ user_id: userId }).sort({ created_at: -1 });
    res.json(ideas);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/my-collaborations
router.get('/my-collaborations', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    const [memberships, createdTeams, acceptedApps, sharedIdeas] = await Promise.all([
      TeamMember.find({ user_id: userId }).populate('team_id').lean(),
      Team.find({ creator: userId }).lean(),
      TeamApplication.find({ applicant: userId, status: 'accepted' }).populate('team').lean(),
      Idea.find({ 'collaborators.user': userId }).lean()
    ]);

    const byKey = new Map();

    for (const m of memberships) {
      if (!m.team_id) continue;
      const t = m.team_id;
      const idStr = t._id.toString();
      if (!byKey.has(idStr)) {
        byKey.set(idStr, {
          team_id: idStr,
          role: m.role || 'member',
          team_name: t.title || t.name || 'Untitled Team',
          idea_title: t.description ? null : null,
          idea_category: t.category || null
        });
      }
    }

    for (const t of createdTeams) {
      const idStr = t._id.toString();
      if (!byKey.has(idStr)) {
        byKey.set(idStr, {
          team_id: idStr,
          role: 'founder',
          team_name: t.title || t.name || 'Untitled Team',
          idea_title: null,
          idea_category: t.category || null
        });
      }
    }

    for (const app of acceptedApps) {
      if (!app.team) continue;
      const t = app.team;
      const idStr = t._id.toString();
      if (!byKey.has(idStr)) {
        byKey.set(idStr, {
          team_id: idStr,
          role: app.role || 'member',
          team_name: t.title || t.name || 'Untitled Team',
          idea_title: null,
          idea_category: t.category || null
        });
      }
    }

    for (const idea of sharedIdeas) {
      const collab = (idea.collaborators || []).find((c) => c.user?.toString() === userId.toString());
      const idStr = `idea-${idea._id.toString()}`;
      if (!byKey.has(idStr)) {
        byKey.set(idStr, {
          team_id: idStr,
          role: collab?.role || 'collaborator',
          team_name: idea.title || 'Innovation Idea',
          idea_title: idea.title || null,
          idea_category: idea.category || null
        });
      }
    }

    res.json(Array.from(byKey.values()));
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/upcoming-sessions
router.get('/upcoming-sessions', authMiddleware, async (req, res) => {
  try {
    const participations = await ClassroomParticipant.find({ user_id: await getTargetUserId(req), status: { $in: ['registered', 'attending', 'waitlisted'] } }).select('classroom_id');
    const classIds = participations.map(p => p.classroom_id);
    const sessions = await VirtualClassroom.find({ 
      $or: [{ host_id: await getTargetUserId(req) }, { _id: { $in: classIds } }],
      status: 'scheduled'
    }).sort({ scheduled_at: 1 }).limit(5);
    const sessionsFormatted = sessions.map(s => ({
      id: s._id,
      title: s.title,
      scheduled_at: s.scheduled_at,
      host_id: s.host_id,
      subject: s.subject
    }));
    res.json({ sessions: sessionsFormatted, recommendations: [] });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/live-activity
router.get('/live-activity', authMiddleware, async (req, res) => {
  try {
    res.json([]);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/notifications
router.get('/notifications', authMiddleware, async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: await getTargetUserId(req) }).sort({ createdAt: -1 }).limit(10);
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/dashboard/profile
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(await getTargetUserId(req)).select(
      'username full_name avatar_url bio videoIntroUrl institutionVerified badges quizStreak totalQuizPoints'
    );
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    // Calculate sessions hosted / attended
    const sessions_hosted = await VirtualClassroom.countDocuments({ host_id: await getTargetUserId(req) });
    const sessions_attended = await ClassroomParticipant.countDocuments({ user_id: await getTargetUserId(req), status: { $in: ['attending', 'registered', 'waitlisted'] } });

    res.json({
      username: user.username,
      full_name: user.full_name,
      avatar_url: user.avatar_url,
      bio: user.bio,
      videoIntroUrl: user.videoIntroUrl,
      institutionVerified: user.institutionVerified,
      sessions_hosted,
      sessions_attended,
      badges: user.badges || [],
      quizStreak: user.quizStreak || 0,
      totalQuizPoints: user.totalQuizPoints || 0
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/dashboard/placement-summary
router.get('/placement-summary', authMiddleware, async (req, res) => {
  try {
    const userId = await getTargetUserId(req);
    
    // Check for any sign of activity or onboarding
    const onboarding = await PlacementOnboarding.findOne({ user: userId });
    const dsaProgress = await DSAProgress.findOne({ user_id: userId });
    const mocksCompleted = await MentorBooking.countDocuments({ menteeId: userId, status: 'completed' });
    const hasAnyActivity = !!dsaProgress || mocksCompleted > 0;
    
    const isOnboarded = (onboarding && onboarding.has_completed) || hasAnyActivity;

    if (!isOnboarded) {
      return res.json({ 
        version: "1.0", 
        data: { status: 'not_started' } 
      });
    }

    // 2. Readiness & Stats (Simplified logic from progress.js)
    const dsaSolved = dsaProgress ? dsaProgress.solved_problems.length : 0;
    
    let targetCompanyDoc = await TargetCompany.findOne({ user_id: userId }).populate('company_ids');
    let targetCompanies = targetCompanyDoc ? targetCompanyDoc.company_ids.filter(c => c != null) : [];
    
    let interviewPrepStats = { companiesTargeted: targetCompanies.length, targetReadiness: 0, itemsReviewed: 0 };
    if (targetCompanies.length > 0) {
      const prepProgress = await InterviewPrepProgress.find({ user_id: userId });
      const userSolvedIds = new Set(dsaProgress ? dsaProgress.solved_problems.map(p => p._id?.toString() || p.toString()) : []);
      const targetCompanyNames = targetCompanies.map(c => c.name);
      const targetDSAProblems = await DSAProblem.find({ companies: { $in: targetCompanyNames } });
      
      let totalItems = 0;
      let totalReviewed = 0;
      for (const comp of targetCompanies) {
        let compTotal = (comp.techQuestions?.length || 0) + (comp.hrTips?.length || 0); // Handle tech_questions or techQuestions depending on schema
        let compReviewed = 0;
        const p = prepProgress.find(prog => prog.company_id.toString() === comp._id.toString());
        if (p) compReviewed += (p.reviewed_tech?.length || 0) + (p.reviewed_hr?.length || 0);
        
        const compDSA = targetDSAProblems.filter(prob => prob.companies.includes(comp.name));
        compTotal += compDSA.length;
        compReviewed += compDSA.filter(prob => userSolvedIds.has(prob._id.toString())).length;
        
        totalItems += compTotal;
        totalReviewed += compReviewed;
      }
      interviewPrepStats.targetReadiness = totalItems > 0 ? Math.round((totalReviewed / totalItems) * 100) : 0;
    }


    const dsaScore = Math.min(dsaSolved / PROGRESS_WEIGHTS.dsaTarget, 1) * (PROGRESS_WEIGHTS.dsaWeight * 100);
    const prepScore = (interviewPrepStats.targetReadiness / PROGRESS_WEIGHTS.prepTargetScore) * (PROGRESS_WEIGHTS.prepWeight * 100);
    const mockScore = Math.min(mocksCompleted / PROGRESS_WEIGHTS.mockTarget, 1) * (PROGRESS_WEIGHTS.mockWeight * 100);
    const overallReadiness = Math.round(dsaScore + prepScore + mockScore);

    // 3. Streak History
    const activities = await UserActivity.find({ user_id: userId }).sort({ date: 1 });
    const history = activities.map(a => a.date);

    // 4. Next Upcoming Event
    const now = new Date();
    let nextEvent = null;

    const nextMock = await MentorBooking.findOne({ menteeId: userId, status: 'confirmed', scheduledAt: { $gte: now } }).sort({ scheduledAt: 1 }).populate('mentorId');
    const nextOA = await OAAttempt.findOne({ user: userId, status: 'Planned', scheduledFor: { $gte: now } }).sort({ scheduledFor: 1 });
    const nextGD = await GDLiveSession.findOne({ 'rsvps.user': userId, 'rsvps.status': 'Attending', status: 'Scheduled', scheduledTime: { $gte: now } }).sort({ scheduledTime: 1 });

    const candidates = [];
    if (nextMock) candidates.push({ title: 'Mock Interview', time: nextMock.scheduledAt, type: 'mock' });
    if (nextOA) candidates.push({ title: 'OA Simulation', time: nextOA.scheduledFor, type: 'oa' });
    if (nextGD) candidates.push({ title: 'GD Practice Session', time: nextGD.scheduledTime, type: 'gd' });

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.time - b.time);
      nextEvent = candidates[0];
    }

    // 5. Gamification
    const profile = await PlacementProfile.findOne({ user_id: userId });
    let gamification = null;
    if (profile) {
      const recentBadge = profile.earnedBadges && profile.earnedBadges.length > 0 
        ? profile.earnedBadges.sort((a, b) => b.earnedAt - a.earnedAt)[0] 
        : null;
      gamification = {
        levelTitle: profile.levelTitle,
        recentBadge: recentBadge ? recentBadge.badgeId : null
      };
    }

    res.json({
      version: "1.0",
      data: {
        status: 'active',
        onboarded: true,
        readinessScore: overallReadiness,
        stats: {
          dsaSolved,
          companiesReviewed: targetCompanies.length,
          mocksCompleted
        },
        nextEvent,
        gamification,
        history
      }
    });
  } catch (error) {
    console.error('Placement Summary Error:', error);
    // Even if it fails, return a structured error so the frontend can degrade gracefully
    res.status(500).json({ 
      version: "1.0", 
      error: 'Temporarily unavailable',
      message: 'Failed to aggregate placement data'
    });
  }
});

// GET /api/dashboard/social-overview - Real Phase 1 People, Connections, Messages, Invites & Study Groups summary
router.get('/social-overview', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const mongoose = require('mongoose');
    const onlineUsers = req.app.get('onlineUsers');

    const me = await User.findById(userId)
      .select('university department skills interestTags blocked_users blockedUsers')
      .lean();
    const myBlocked = getBlockedIdSet(me);

    const [allConns, receivedInvites, sentInvites, myGroups, convs] = await Promise.all([
      Connection.find({
        $or: [{ userA: userId }, { userB: userId }],
        status: { $in: ['pending', 'accepted'] }
      })
        .sort({ updatedAt: -1 })
        .populate('userA userB requestedBy recipient', 'username full_name avatar_url university department graduation_year privacySettings lastActiveAt blocked_users blockedUsers')
        .lean(),
      Invite.find({ targetUser: userId, status: 'pending', expiresAt: { $gt: new Date() } })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('inviter', 'username full_name avatar_url')
        .populate('studyGroup', 'name category')
        .lean(),
      Invite.find({ inviter: userId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('studyGroup', 'name')
        .lean(),
      StudyGroup.find({ memberships: { $elemMatch: { user: userId, status: 'active' } } })
        .sort({ last_activity: -1 })
        .limit(4)
        .select('name description category privacy membership_policy member_limit memberships last_activity owner_id')
        .lean(),
      DirectMessage.find({ participants: userId })
        .sort({ 'lastMessage.sentAt': -1, updated_at: -1 })
        .limit(5)
        .populate('participants', 'username full_name avatar_url privacySettings lastActiveAt blocked_users blockedUsers')
        .lean()
    ]);

    const acceptedConnections = [];
    const incomingRequests = [];
    const outgoingRequests = [];
    const excludedIds = new Set([userId, ...myBlocked]);

    for (const c of allConns) {
      const aId = toIdString(c.userA);
      const peer = aId === userId ? c.userB : c.userA;
      if (!peer) continue;
      const peerId = toIdString(peer);
      excludedIds.add(peerId);
      if (myBlocked.has(peerId) || getBlockedIdSet(peer).has(userId)) continue;

      if (c.status === 'accepted') {
        acceptedConnections.push({
          _id: c._id.toString(),
          connectedAt: c.respondedAt || c.updatedAt,
          user: formatDiscoverableUser(peer, { connectionState: { status: 'connected', connectionId: c._id.toString() }, onlineUsers })
        });
      } else {
        const reqBy = toIdString(c.requestedBy || c.userA);
        const item = {
          _id: c._id.toString(),
          createdAt: c.createdAt,
          note: c.note || '',
          user: formatDiscoverableUser(peer, {
            connectionState: { status: reqBy === userId ? 'pending_sent' : 'pending_received', connectionId: c._id.toString() },
            onlineUsers
          })
        };
        if (reqBy === userId) outgoingRequests.push(item);
        else incomingRequests.push(item);
      }
    }

    // Real suggested students (top 4)
    const candidates = await User.find({
      _id: { $nin: Array.from(excludedIds) },
      banned: { $ne: true },
      deletedAt: null,
      deactivatedAt: null,
      'privacySettings.profileVisibility': { $ne: 'private' },
      'privacySettings.searchable': { $ne: false }
    })
      .select('username full_name avatar_url university department graduation_year skills interestTags privacySettings lastActiveAt blocked_users blockedUsers')
      .sort({ lastActiveAt: -1 })
      .limit(24)
      .lean();

    const suggestions = [];
    for (const cand of candidates) {
      if (getBlockedIdSet(cand).has(userId)) continue;
      const reason =
        me?.university && cand.university && me.university.toLowerCase() === cand.university.toLowerCase()
          ? 'Same college'
          : me?.department && cand.department && me.department.toLowerCase() === cand.department.toLowerCase()
          ? 'Same department'
          : 'Suggested peer';
      suggestions.push({
        ...formatDiscoverableUser(cand, { connectionState: { status: 'none' }, onlineUsers }),
        suggestionReason: reason
      });
      if (suggestions.length >= 4) break;
    }

    // Unread counts & recent conversations (respecting participants only)
    const convIds = convs.map((c) => c._id);
    const unreadRows = convIds.length
      ? await DirectMessageItem.aggregate([
          {
            $match: {
              conversationId: { $in: convIds },
              sender: { $ne: new mongoose.Types.ObjectId(userId) },
              readBy: { $ne: new mongoose.Types.ObjectId(userId) }
            }
          },
          { $group: { _id: '$conversationId', count: { $sum: 1 } } }
        ])
      : [];
    const unreadMap = new Map(unreadRows.map((r) => [r._id.toString(), r.count]));
    let totalUnreadMessages = 0;

    const recentConversations = convs.map((conv) => {
      const other = (conv.participants || []).find((p) => toIdString(p) !== userId);
      const unread = unreadMap.get(conv._id.toString()) || 0;
      totalUnreadMessages += unread;
      const last = conv.lastMessage?.sentAt
        ? conv.lastMessage
        : Array.isArray(conv.messages) && conv.messages.length > 0
        ? conv.messages[conv.messages.length - 1]
        : null;
      return {
        _id: conv._id,
        unreadCount: unread,
        otherUser: other
          ? {
              _id: toIdString(other),
              username: other.username,
              full_name: other.full_name || other.username,
              avatar_url: other.avatar_url || ''
            }
          : null,
        lastMessage: last ? { content: last.content, sentAt: last.sentAt } : null
      };
    });

    // Upcoming group sessions for user's study groups
    const groupIds = myGroups.map((g) => g._id);
    const upcomingSessions = groupIds.length
      ? await GroupSession.find({
          group_id: { $in: groupIds },
          status: 'scheduled',
          scheduled_at: { $gte: new Date() }
        })
          .sort({ scheduled_at: 1 })
          .limit(3)
          .populate('group_id', 'name')
          .lean()
      : [];

    const formattedGroups = myGroups.map((g) => {
      const myMem = (g.memberships || []).find((m) => toIdString(m.user) === userId);
      return {
        _id: g._id,
        name: g.name,
        category: g.category,
        privacy: g.privacy,
        member_count: (g.memberships || []).filter((m) => m.status === 'active').length,
        member_limit: g.member_limit,
        myRole: toIdString(g.owner_id) === userId ? 'owner' : myMem?.role || 'member',
        last_activity: g.last_activity
      };
    });

    // Phase 2 Communities Dashboard Aggregation
    const [myCommMemberships, communityInvites] = await Promise.all([
      CommunityMembership.find({ user: userId, status: { $in: ['active', 'pending'] } })
        .populate('community', 'name slug description category visibility memberCount spaceCount discussionCount lastActivityAt coverImage icon owner')
        .sort({ updatedAt: -1 })
        .lean(),
      Invite.find({
        type: 'community',
        targetUser: userId,
        status: 'pending',
        expiresAt: { $gt: new Date() }
      })
        .populate('community', 'name slug category')
        .populate('inviter', 'username full_name')
        .limit(4)
        .lean()
    ]);

    const activeCommMems = myCommMemsSafe(myCommMemberships);
    function myCommMemsSafe(list) {
      return (list || []).filter((m) => m.status === 'active' && m.community);
    }

    const joinedCommIds = activeCommMems.map((m) => m.community._id);
    const activeCommMemMap = new Map(activeCommMems.map((m) => [toIdString(m.community._id), m]));

    const commSpaces = joinedCommIds.length
      ? await Space.find({ community: { $in: joinedCommIds }, isArchived: false }).lean()
      : [];

    const accessibleSpaces = commSpaces.filter((sp) => {
      const mem = activeCommMemMap.get(toIdString(sp.community));
      return canAccessSpace(sp, mem?.community, mem, userId);
    });

    const myCommunities = activeCommMems.slice(0, 5).map((m) => {
      const cid = toIdString(m.community._id);
      const spList = accessibleSpaces.filter((s) => toIdString(s.community) === cid);
      const visitMap = m.spaceLastVisited || {};
      const unreadSpacesCount = spList.filter((sp) => {
        const lastVisit = visitMap[sp._id.toString()];
        return sp.postCount > 0 && (!lastVisit || new Date(sp.lastPostAt) > new Date(lastVisit));
      }).length;
      return {
        ...m.community,
        myRole: toIdString(m.community.owner) === userId ? 'owner' : m.role,
        unreadSpacesCount
      };
    });

    const staffCommIds = activeCommMems
      .filter((m) => ['owner', 'admin', 'moderator'].includes(m.role) || toIdString(m.community.owner) === userId)
      .map((m) => m.community._id);

    const [
      recommendedCommunities,
      recentCommDiscussions,
      unansweredCommQuestions,
      pendingJoinRequestsCount,
      upcomingCommEvents,
      upcomingCommClassrooms
    ] = await Promise.all([
      Community.find({
        _id: { $nin: joinedCommIds },
        visibility: 'public'
      })
        .sort({ memberCount: -1, lastActivityAt: -1 })
        .limit(4)
        .select('name slug description category visibility membershipPolicy memberCount spaceCount lastActivityAt coverImage icon tags')
        .lean(),
      accessibleSpaces.length
        ? CommunityPost.find({
            communityId: { $in: joinedCommIds },
            spaceId: { $in: accessibleSpaces.map((s) => s._id) },
            status: 'active'
          })
            .sort({ createdAt: -1 })
            .limit(4)
            .populate('user_id', 'username full_name avatar_url')
            .populate('communityId', 'name slug')
            .populate('spaceId', 'name')
            .lean()
        : Promise.resolve([]),
      accessibleSpaces.length
        ? CommunityPost.find({
            communityId: { $in: joinedCommIds },
            spaceId: { $in: accessibleSpaces.map((s) => s._id) },
            postType: 'question',
            isAnswered: { $ne: true },
            status: 'active'
          })
            .sort({ createdAt: -1 })
            .limit(3)
            .populate('communityId', 'name slug')
            .populate('spaceId', 'name')
            .lean()
        : Promise.resolve([]),
      staffCommIds.length
        ? CommunityMembership.countDocuments({ community: { $in: staffCommIds }, status: 'pending' })
        : Promise.resolve(0),
      joinedCommIds.length
        ? Event.find({ communityId: { $in: joinedCommIds }, status: 'approved', endDate: { $gte: new Date() } })
            .sort({ startDate: 1 })
            .limit(3)
            .populate('communityId', 'name slug')
            .select('title startDate startTime eventType communityId')
            .lean()
        : Promise.resolve([]),
      joinedCommIds.length
        ? VirtualClassroom.find({ communityId: { $in: joinedCommIds }, status: { $in: ['scheduled', 'live'] } })
            .sort({ scheduled_at: 1 })
            .limit(3)
            .populate('communityId', 'name slug')
            .select('title subject scheduled_at status communityId')
            .lean()
        : Promise.resolve([])
    ]);

    // Phase 3: Learning & Live Collaboration overview (strictly visibility-scoped)
    const [myClassParticipations, myTeamsForRooms, pendingClassroomInvites] = await Promise.all([
      ClassroomParticipant.find({
        user_id: userId,
        status: { $in: ['registered', 'attending', 'waiting_admission'] }
      })
        .select('classroom_id status joined_at')
        .lean(),
      TeamMember.find({ user_id: userId, status: { $in: ['active', 'accepted', null] } })
        .select('team_id')
        .lean(),
      Invite.find({
        type: 'classroom',
        targetUser: userId,
        status: 'pending',
        expiresAt: { $gt: new Date() }
      })
        .populate('inviter', 'username full_name avatar_url')
        .populate('classroom', 'title subject scheduled_at status sessionCategory studyRoomType')
        .limit(4)
        .lean()
    ]);

    const enrolledClassIds = myClassParticipations.map((p) => p.classroom_id);
    const myTeamIds = myTeamsForRooms.map((t) => t.team_id).filter(Boolean);
    const scopedAccessOr = [
      { visibility: 'public' },
      { host_id: userId },
      { co_hosts: userId },
      ...(enrolledClassIds.length ? [{ _id: { $in: enrolledClassIds } }] : []),
      ...(joinedCommIds.length ? [{ communityId: { $in: joinedCommIds } }] : []),
      ...(groupIds.length ? [{ studyGroupId: { $in: groupIds } }] : []),
      ...(myTeamIds.length ? [{ teamId: { $in: myTeamIds } }] : [])
    ];

    const [liveNowRaw, upcomingClassesRaw, myStudyRoomsRaw, recentLearningRaw] = await Promise.all([
      VirtualClassroom.find({ status: 'live', $or: scopedAccessOr })
        .sort({ scheduled_at: -1 })
        .limit(4)
        .populate('host_id', 'username full_name avatar_url')
        .populate('communityId', 'name slug')
        .populate('studyGroupId', 'name')
        .select('title subject scheduled_at duration_minutes status sessionCategory studyRoomType current_participants max_participants host_id communityId studyGroupId transportMode')
        .lean(),
      VirtualClassroom.find({
        status: 'scheduled',
        sessionCategory: { $ne: 'study_room' },
        scheduled_at: { $gte: new Date(Date.now() - 3600000) },
        $or: scopedAccessOr
      })
        .sort({ scheduled_at: 1 })
        .limit(4)
        .populate('host_id', 'username full_name avatar_url')
        .populate('communityId', 'name slug')
        .select('title subject scheduled_at duration_minutes status sessionCategory current_participants max_participants host_id communityId transportMode')
        .lean(),
      VirtualClassroom.find({
        sessionCategory: 'study_room',
        status: { $in: ['live', 'scheduled'] },
        $or: scopedAccessOr
      })
        .sort({ status: 1, created_at: -1 })
        .limit(4)
        .populate('host_id', 'username full_name avatar_url')
        .select('title subject scheduled_at status sessionCategory studyRoomType current_participants max_participants host_id sharedTimer')
        .lean(),
      VirtualClassroom.find({
        status: 'completed',
        $or: [{ host_id: userId }, { co_hosts: userId }, ...(enrolledClassIds.length ? [{ _id: { $in: enrolledClassIds } }] : [])]
      })
        .sort({ endedAt: -1, updatedAt: -1 })
        .limit(4)
        .populate('host_id', 'username full_name avatar_url')
        .select('title subject scheduled_at endedAt status sessionCategory sharedNotes')
        .lean()
    ]);

    // Phase 4: Events, Unified Upcoming & Personal Reminders overview
    const evtCtx = await getUserScopedContextIds(userId);
    const nowTime = new Date();
    const eventScopeOr = [
      { visibility: { $in: ['public', 'college', null] } },
      { visibility: { $exists: false } },
      { hostedBy: userId },
      { coOrganizers: userId },
      ...(evtCtx.communityIds.length ? [{ communityId: { $in: evtCtx.communityIds } }] : []),
      ...(evtCtx.groupIds.length ? [{ studyGroupId: { $in: evtCtx.groupIds } }] : []),
    ];

    const [
      registeredEvtRows,
      createdEventsRaw,
      recommendedEventsRaw,
      eventInvitesRaw,
      pendingRemindersRaw,
    ] = await Promise.all([
      EventRegistration.find({ userId, status: { $in: ['registered', 'approved', 'pending', 'waitlisted'] } })
        .populate({
          path: 'eventId',
          populate: [{ path: 'communityId', select: 'name slug' }],
        })
        .lean(),
      Event.find({ $or: [{ hostedBy: userId }, { coOrganizers: userId }] })
        .sort({ startDate: 1 })
        .limit(4)
        .select('title eventType startDate startTime venue isVirtual status lifecycleStatus registrationCount capacity')
        .lean(),
      Event.find({
        status: 'approved',
        draft: { $ne: true },
        lifecycleStatus: { $in: ['upcoming', 'live', 'rescheduled'] },
        endDate: { $gte: nowTime },
        _id: { $nin: evtCtx.registeredEventIds },
        $or: eventScopeOr,
      })
        .sort({ registrationCount: -1, startDate: 1 })
        .limit(4)
        .populate('communityId', 'name slug')
        .select('title eventType eventMode isVirtual venue startDate startTime registrationCount capacity communityId hostName')
        .lean(),
      Invite.find({
        type: 'event',
        targetUser: userId,
        status: 'pending',
        expiresAt: { $gt: nowTime },
      })
        .populate('inviter', 'username full_name avatar_url')
        .populate('event', 'title eventType startDate startTime venue isVirtual')
        .limit(4)
        .lean(),
      PersonalReminder.find({
        userId,
        isCompleted: false,
      })
        .sort({ dueAt: 1 })
        .limit(5)
        .lean(),
    ]);

    const upcomingRegisteredEvents = registeredEvtRows
      .filter((r) => r.eventId && r.eventId.lifecycleStatus !== 'cancelled' && new Date(r.eventId.endDate) >= nowTime)
      .map((r) => ({
        ...r.eventId,
        registrationStatus: r.status,
      }))
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
      .slice(0, 4);

    // Phase 5: Career, Opportunities, Applications, Placement Drives, Prep & Alumni integration
    const Job = require('../models/Job');
    const JobApplication = require('../models/JobApplication');
    const CareerProfile = require('../models/CareerProfile');
    const PlacementDrive = require('../models/PlacementDrive');
    const PreparationPlan = require('../models/PreparationPlan');
    const AlumniProfile = require('../models/AlumniProfile');
    const ConnectionRequest = require('../models/ConnectionRequest');
    const UploadedDocument = require('../models/UploadedDocument');
    const Resume = require('../models/Resume');
    const { evaluateOpportunityEligibility } = require('../services/opportunityEligibilityService');

    const [
      careerUserDoc,
      careerProfileDoc,
      openJobsRaw,
      myCareerAppsRaw,
      openDrivesRaw,
      prepPlansRaw,
      resumesCount,
      resumeFilesCount,
      verifiedAlumniSuggestionsRaw,
      pendingReferralCount,
      acceptedMentorshipCount
    ] = await Promise.all([
      User.findById(userId).select('department graduation_year skills verifiedSkills careerGoal savedJobs').lean(),
      CareerProfile.findOne({ userId }).lean(),
      Job.find({
        status: 'published',
        $or: [
          { applicationDeadline: { $exists: false } },
          { applicationDeadline: null },
          { applicationDeadline: { $gte: nowTime } }
        ]
      })
        .sort({ createdAt: -1 })
        .limit(12)
        .select('title company location workMode jobType skills requiredSkills eligibility verification applicationDeadline')
        .lean(),
      JobApplication.find({ applicant: userId, archived: false })
        .populate('job', 'title company applicationDeadline')
        .sort({ updatedAt: -1 })
        .limit(12)
        .lean(),
      PlacementDrive.find({ status: { $in: ['open', 'in_progress'] } })
        .sort({ applicationDeadline: 1 })
        .limit(5)
        .select('company role location applicationDeadline eligibleDepartments eligibleAcademicYears minCgpa maxBacklogs status rounds')
        .lean(),
      PreparationPlan.find({ userId, status: { $ne: 'archived' } })
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
      Resume.countDocuments({ user_id: userId }),
      UploadedDocument.countDocuments({ ownerId: userId, category: 'resume' }),
      AlumniProfile.find({
        verificationStatus: 'verified',
        visibility: { $in: ['public', 'students-only'] },
        userId: { $ne: userId }
      })
        .populate('userId', 'full_name username avatar_url')
        .select('currentCompany currentRole graduationYear willingness skills')
        .limit(4)
        .lean(),
      ConnectionRequest.countDocuments({ requesterId: userId, status: 'pending' }),
      ConnectionRequest.countDocuments({
        $or: [{ requesterId: userId }, { alumniUserId: userId }],
        status: 'accepted'
      })
    ]);

    const savedJobsSet = new Set((careerUserDoc?.savedJobs || []).map((id) => String(id)));
    const recommendedOpportunities = openJobsRaw
      .map((j) => ({
        _id: j._id,
        title: j.title,
        company: j.company,
        location: j.location,
        workMode: j.workMode,
        jobType: j.jobType,
        applicationDeadline: j.applicationDeadline,
        verification: j.verification,
        isSaved: savedJobsSet.has(String(j._id)),
        eligibility: evaluateOpportunityEligibility(j, careerUserDoc, careerProfileDoc)
      }))
      .filter((j) => j.eligibility.state !== 'not_eligible')
      .sort((a, b) => b.eligibility.matchScore - a.eligibility.matchScore)
      .slice(0, 4);

    const activeApps = myCareerAppsRaw.filter((a) => !['rejected', 'withdrawn', 'expired'].includes(a.status));
    const appStageCounts = myCareerAppsRaw.reduce((acc, a) => {
      acc[a.status] = (acc[a.status] || 0) + 1;
      return acc;
    }, {});
    const upcomingAssessments = myCareerAppsRaw
      .filter((a) => a.assessmentDate && new Date(a.assessmentDate) >= nowTime)
      .sort((a, b) => new Date(a.assessmentDate) - new Date(b.assessmentDate))
      .slice(0, 3)
      .map((a) => ({
        _id: a._id,
        role: a.job?.title || a.manualRole || 'Opportunity',
        company: a.job?.company?.name || a.manualCompany || 'Company',
        date: a.assessmentDate
      }));
    const upcomingInterviews = myCareerAppsRaw
      .filter((a) => a.interviewDate && new Date(a.interviewDate) >= nowTime)
      .sort((a, b) => new Date(a.interviewDate) - new Date(b.interviewDate))
      .slice(0, 3)
      .map((a) => ({
        _id: a._id,
        role: a.job?.title || a.manualRole || 'Opportunity',
        company: a.job?.company?.name || a.manualCompany || 'Company',
        date: a.interviewDate
      }));

    const missingProfileItems = [];
    if (!careerProfileDoc?.headline?.trim() || !careerProfileDoc?.introduction?.trim()) missingProfileItems.push('Introduction & Headline');
    if (!(careerProfileDoc?.department || careerUserDoc?.department)) missingProfileItems.push('Department');
    if (((careerProfileDoc?.skills?.length || 0) + (careerProfileDoc?.technicalSkills?.length || 0) + (careerUserDoc?.skills?.length || 0)) < 3) missingProfileItems.push('Skills (3+)');
    if ((careerProfileDoc?.projects?.length || 0) + (careerProfileDoc?.internships?.length || 0) === 0) missingProfileItems.push('Projects / Experience');
    if (resumesCount + resumeFilesCount === 0) missingProfileItems.push('Resume Upload or Draft');

    const totalPrepTasks = prepPlansRaw.reduce((sum, p) => sum + (p.tasks?.length || 0), 0);
    const completedPrepTasks = prepPlansRaw.reduce(
      (sum, p) => sum + (p.tasks || []).filter((t) => t.completed).length,
      0
    );

    const careerOverview = {
      recommendedOpportunities,
      applicationsSummary: {
        activeCount: activeApps.length,
        totalCount: myCareerAppsRaw.length,
        stageCounts: appStageCounts,
        upcomingAssessments,
        upcomingInterviews,
        recentUpdates: myCareerAppsRaw.slice(0, 4).map((a) => ({
          _id: a._id,
          role: a.job?.title || a.manualRole || 'Opportunity',
          company: a.job?.company?.name || a.manualCompany || 'Company',
          status: a.status,
          updatedAt: a.updatedAt
        }))
      },
      placementDrives: openDrivesRaw.map((d) => ({
        ...d,
        eligibility: evaluateOpportunityEligibility(d, careerUserDoc, careerProfileDoc)
      })),
      profileCompletion: {
        missingItems: missingProfileItems,
        hasResume: resumesCount + resumeFilesCount > 0,
        resumesCount: resumesCount + resumeFilesCount,
        skillsCount: (careerProfileDoc?.skills?.length || 0) + (careerProfileDoc?.technicalSkills?.length || 0),
        projectsCount: careerProfileDoc?.projects?.length || 0,
        visibility: careerProfileDoc?.visibility || 'private'
      },
      preparationProgress: {
        activePlansCount: prepPlansRaw.length,
        totalTasks: totalPrepTasks,
        completedTasks: completedPrepTasks,
        recentPlans: prepPlansRaw.slice(0, 3).map((p) => ({
          _id: p._id,
          title: p.title,
          category: p.category,
          targetDate: p.targetDate,
          done: (p.tasks || []).filter((t) => t.completed).length,
          total: (p.tasks || []).length
        }))
      },
      alumniMentorship: {
        suggestions: verifiedAlumniSuggestionsRaw,
        pendingRequestsCount: pendingReferralCount,
        acceptedConnectionsCount: acceptedMentorshipCount
      },
      careerReminders: [
        ...upcomingAssessments.map((a) => ({ id: `assess_${a._id}`, kind: 'assessment', title: `Assessment: ${a.role} (${a.company})`, date: a.date, href: '/opportunities/applications' })),
        ...upcomingInterviews.map((i) => ({ id: `int_${i._id}`, kind: 'interview', title: `Interview: ${i.role} (${i.company})`, date: i.date, href: '/opportunities/applications' })),
        ...openJobsRaw.filter((j) => j.applicationDeadline && savedJobsSet.has(String(j._id))).slice(0, 2).map((j) => ({ id: `dl_${j._id}`, kind: 'deadline', title: `Saved deadline: ${j.title}`, date: j.applicationDeadline, href: `/opportunities/${j._id}` }))
      ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    };

    const { buildLearningWorkspaceOverview } = require('./learningWorkspace');
    const learningWorkspaceOverview = await buildLearningWorkspaceOverview(userId);

    const AIConversation = require('../models/AIConversation');
    const AIDocument = require('../models/AIDocument');
    const WorkspaceNote = require('../models/WorkspaceNote');
    const { resolveEffectiveProviderConfig } = require('../services/ai/aiKeyVaultService');
    const { getUserUsageSummary } = require('../services/ai/aiUsageService');
    const { getSuggestedPrompts } = require('../services/ai/aiPrompts');

    const [recentAiConvs, recentAiDocs, aiGeneratedNotes, aiCfg, aiUsage] = await Promise.all([
      AIConversation.find({ userId, isArchived: false })
        .sort({ lastMessageAt: -1 })
        .limit(4)
        .select('title contextModule lastMessageAt messages')
        .lean(),
      AIDocument.find({ userId, extractionStatus: 'completed' })
        .sort({ createdAt: -1 })
        .limit(3)
        .select('originalName pageCount lastSummary createdAt')
        .lean(),
      WorkspaceNote.find({ ownerId: userId, isArchived: false, tags: 'ai-generated' })
        .sort({ lastEditedAt: -1 })
        .limit(3)
        .select('title folder lastEditedAt')
        .lean(),
      resolveEffectiveProviderConfig(userId),
      getUserUsageSummary(userId),
    ]);

    const aiAssistantOverview = {
      configured: aiCfg.configured,
      provider: aiCfg.provider,
      model: aiCfg.model,
      todayCalls: aiUsage.todayCalls,
      dailyLimit: aiCfg.dailyLimitPerUser,
      recentConversations: recentAiConvs.map((c) => ({
        _id: c._id,
        title: c.title,
        contextModule: c.contextModule,
        lastMessageAt: c.lastMessageAt,
        messageCount: (c.messages || []).length,
      })),
      recentDocuments: recentAiDocs,
      aiGeneratedNotes,
      suggestedPrompts: getSuggestedPrompts('learning'),
    };

    res.json({
      suggestions,
      connectionStats: {
        acceptedCount: acceptedConnections.length,
        incomingCount: incomingRequests.length,
        outgoingCount: outgoingRequests.length
      },
      incomingRequests: incomingRequests.slice(0, 4),
      recentConnections: acceptedConnections.slice(0, 4),
      messagingSummary: {
        unreadCount: totalUnreadMessages,
        recentConversations
      },
      invitations: {
        receivedPending: receivedInvites,
        sentRecent: sentInvites
      },
      studyGroups: formattedGroups,
      upcomingGroupSessions: upcomingSessions,
      communities: {
        myCommunities,
        recommended: recommendedCommunities,
        recentDiscussions: recentCommDiscussions,
        unansweredQuestions: unansweredCommQuestions,
        invitations: communityInvites,
        pendingJoinRequestsCount,
        upcomingSessions: [
          ...upcomingCommEvents.map((e) => ({
            _id: e._id,
            kind: 'event',
            title: e.title,
            date: e.startDate,
            community: e.communityId,
            href: `/events/${e._id}`
          })),
          ...upcomingCommClassrooms.map((c) => ({
            _id: c._id,
            kind: 'classroom',
            title: c.title,
            date: c.scheduled_at,
            community: c.communityId,
            href: `/class-preview/${c._id}`
          }))
        ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      },
      learningLive: {
        liveNow: liveNowRaw,
        upcomingClasses: upcomingClassesRaw,
        myStudyRooms: myStudyRoomsRaw,
        recentLearningActivity: recentLearningRaw,
        classroomInvitations: pendingClassroomInvites
      },
      eventsOverview: {
        upcomingRegistered: upcomingRegisteredEvents,
        recommended: recommendedEventsRaw,
        createdEvents: createdEventsRaw,
        invitations: eventInvitesRaw,
        todayReminders: pendingRemindersRaw,
        communityActivities: upcomingCommEvents
      },
      careerOverview,
      learningWorkspaceOverview,
      aiAssistantOverview
    });
  } catch (error) {
    console.error('Social overview error:', error);
    res.status(500).json({ message: 'Failed to load social dashboard overview', error: error.message });
  }
});

// GET /api/dashboard/activity-feed - Real chronological activity feed (never exposes private DM content)
router.get('/activity-feed', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 30);

    const [recentNotifs, myGroups, recentConns, recentInvites, myCommJoins, recentClassParticipations] = await Promise.all([
      Notification.find({
        userId,
        type: { $ne: 'direct_message' } // Never place private DM text inside general activity stream
      })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      StudyGroup.find({ memberships: { $elemMatch: { user: userId, status: 'active' } } })
        .sort({ last_activity: -1 })
        .limit(4)
        .select('name category last_activity')
        .lean(),
      Connection.find({ status: 'accepted', $or: [{ userA: userId }, { userB: userId }] })
        .sort({ respondedAt: -1, updatedAt: -1 })
        .limit(4)
        .populate('userA userB', 'username full_name')
        .lean(),
      Invite.find({ inviter: userId, status: 'accepted' })
        .sort({ updatedAt: -1 })
        .limit(3)
        .populate('studyGroup', 'name')
        .populate('community', 'name slug')
        .populate('classroom', 'title')
        .lean(),
      CommunityMembership.find({ user: userId, status: 'active' })
        .sort({ joinedAt: -1 })
        .limit(5)
        .populate('community', 'name slug category owner')
        .lean(),
      ClassroomParticipant.find({ user_id: userId, status: { $in: ['registered', 'attending', 'left'] } })
        .sort({ updatedAt: -1 })
        .limit(4)
        .populate('classroom_id', 'title status sessionCategory scheduled_at endedAt')
        .lean()
    ]);

    const items = [];
    const seenIds = new Set();
    const pushItem = (entry) => {
      if (!seenIds.has(entry.id)) {
        seenIds.add(entry.id);
        items.push(entry);
      }
    };

    for (const n of recentNotifs) {
      pushItem({
        id: `notif_${n._id}`,
        kind: n.type,
        title: n.message,
        subtitle: n.isRead ? 'Read' : 'New update',
        href: n.actionUrl || '/notifications',
        timestamp: n.createdAt
      });
    }

    // Add real community discussions/announcements from user's authorized spaces
    const activeCommDocs = myCommJoins.filter((m) => m.community);
    if (activeCommDocs.length > 0) {
      const activeIds = activeIdsFrom(activeCommDocs);
      function activeIdsFrom(arr) {
        return arr.map((m) => m.community._id);
      }
      const memByComm = new Map(activeCommDocs.map((m) => [toIdString(m.community._id), m]));
      const spaces = await Space.find({ community: { $in: activeIds }, isArchived: false }).lean();
      const allowedSpaces = spaces.filter((sp) => {
        const mem = memByComm.get(toIdString(sp.community));
        return canAccessSpace(sp, mem?.community, mem, userId);
      });
      if (allowedSpaces.length > 0) {
        const commPosts = await CommunityPost.find({
          communityId: { $in: activeIds },
          spaceId: { $in: allowedSpaces.map((s) => s._id) },
          status: 'active'
        })
          .sort({ createdAt: -1 })
          .limit(5)
          .populate('communityId', 'name slug')
          .populate('spaceId', 'name')
          .populate('user_id', 'full_name username')
          .lean();

        for (const p of commPosts) {
          const author = p.user_id?.full_name || p.user_id?.username || 'Member';
          pushItem({
            id: `commpost_${p._id}`,
            kind: p.postType === 'announcement' ? 'community_announcement' : 'community_discussion',
            title: p.title || `${author} posted in ${p.communityId?.name || 'Community'}`,
            subtitle: `${p.communityId?.name || 'Community'} · ${p.spaceId?.name || 'Space'}`,
            href: `/communities/${p.communityId?.slug}?space=${p.spaceId?._id}&post=${p._id}`,
            timestamp: p.createdAt
          });
        }
      }

      for (const m of activeCommDocs.slice(0, 3)) {
        pushItem({
          id: `commjoin_${m._id}`,
          kind: 'community_joined',
          title: `Member of ${m.community.name}`,
          subtitle: m.community.category || 'Community',
          href: `/communities/${m.community.slug}`,
          timestamp: m.joinedAt || m.createdAt
        });
      }
    }

    for (const c of recentConns) {
      const peer = toIdString(c.userA) === userId ? c.userB : c.userA;
      if (!peer) continue;
      pushItem({
        id: `conn_${c._id}`,
        kind: 'connection',
        title: `Connected with ${peer.full_name || peer.username}`,
        subtitle: 'Student connection',
        href: `/profile/${peer._id}`,
        timestamp: c.respondedAt || c.updatedAt || c.createdAt
      });
    }

    for (const g of myGroups) {
      pushItem({
        id: `group_${g._id}`,
        kind: 'study_group',
        title: `Active in ${g.name}`,
        subtitle: g.category || 'Study Group',
        href: `/study-groups/${g._id}`,
        timestamp: g.last_activity
      });
    }

    for (const inv of recentInvites) {
      pushItem({
        id: `inv_${inv._id}`,
        kind: 'invitation',
        title: inv.studyGroup
          ? `Invitation accepted for ${inv.studyGroup.name}`
          : inv.community
          ? `Invitation accepted for ${inv.community.name}`
          : inv.classroom
          ? `Invitation accepted for ${inv.classroom.title}`
          : 'Friend invitation accepted',
        subtitle: 'Invitations',
        href: inv.community
          ? `/communities/${inv.community.slug}`
          : inv.classroom
          ? `/classroom/${inv.classroom._id}`
          : '/people?tab=invitations',
        timestamp: inv.updatedAt
      });
    }

    for (const cp of recentClassParticipations) {
      const cls = cp.classroom_id;
      if (!cls) continue;
      const isRoom = cls.sessionCategory === 'study_room';
      pushItem({
        id: `classroom_${cp._id}`,
        kind: isRoom ? 'study_room' : 'classroom',
        title: cls.status === 'completed' ? `Completed ${cls.title}` : cls.status === 'live' ? `Live now: ${cls.title}` : `Registered for ${cls.title}`,
        subtitle: isRoom ? 'Study Room' : 'Virtual Classroom',
        href: cls.status === 'completed' ? `/classroom/${cls._id}/recap` : `/classroom/${cls._id}`,
        timestamp: cls.endedAt || cp.updatedAt || cls.scheduled_at
      });
    }

    // Phase 5 Career milestones (strictly user's own non-sensitive status updates; never exposes personalNotes)
    const Job = require('../models/Job');
    const JobApplication = require('../models/JobApplication');
    const PlacementDrive = require('../models/PlacementDrive');
    const [recentOpenJobs, myRecentApps, recentOpenDrives] = await Promise.all([
      Job.find({ status: 'published' }).sort({ createdAt: -1 }).limit(3).select('title company createdAt').lean(),
      JobApplication.find({ applicant: userId, archived: false }).populate('job', 'title company').sort({ updatedAt: -1 }).limit(3).lean(),
      PlacementDrive.find({ status: 'open' }).sort({ createdAt: -1 }).limit(2).select('company role createdAt').lean()
    ]);

    for (const j of recentOpenJobs) {
      pushItem({
        id: `job_pub_${j._id}`,
        kind: 'opportunity_published',
        title: `New opportunity: ${j.title}`,
        subtitle: j.company?.name || 'Opportunities',
        href: `/opportunities/${j._id}`,
        timestamp: j.createdAt
      });
    }
    for (const app of myRecentApps) {
      pushItem({
        id: `app_upd_${app._id}`,
        kind: 'application_update',
        title: `Application (${app.status.replace('_', ' ')}): ${app.job?.title || app.manualRole || 'Role'}`,
        subtitle: app.job?.company?.name || app.manualCompany || 'Application Tracker',
        href: '/opportunities/applications',
        timestamp: app.updatedAt
      });
    }
    for (const d of recentOpenDrives) {
      pushItem({
        id: `drive_ann_${d._id}`,
        kind: 'placement_drive',
        title: `Placement drive open: ${d.company} — ${d.role}`,
        subtitle: 'Placement Cell',
        href: `/placement/drives/${d._id}`,
        timestamp: d.createdAt
      });
    }

    // Phase 6 Learning Workspace milestones (strictly owner-scoped titles/types; never leaks note body)
    const AcademicTask = require('../models/AcademicTask');
    const StudyGoal = require('../models/StudyGoal');
    const StudySessionLog = require('../models/StudySessionLog');
    const [recentTasks, recentGoals, recentStudyLogs] = await Promise.all([
      AcademicTask.find({ userId, isArchived: false }).sort({ updatedAt: -1 }).limit(3).select('title taskType status updatedAt').lean(),
      StudyGoal.find({ userId, status: { $ne: 'archived' } }).sort({ updatedAt: -1 }).limit(3).select('title planPeriod status updatedAt').lean(),
      StudySessionLog.find({ userId }).sort({ endedAt: -1 }).limit(3).select('title durationMinutes endedAt recordSource').lean()
    ]);

    for (const t of recentTasks) {
      pushItem({
        id: `acad_task_${t._id}`,
        kind: 'academic_task',
        title: `Academic task (${t.status.replace('_', ' ')}): ${t.title}`,
        subtitle: `${t.taskType} · Student-entered`,
        href: '/learning/tasks',
        timestamp: t.updatedAt
      });
    }
    for (const g of recentGoals) {
      pushItem({
        id: `study_goal_${g._id}`,
        kind: 'learning_goal',
        title: `Study goal (${g.status.replace('_', ' ')}): ${g.title}`,
        subtitle: `${g.planPeriod} plan`,
        href: '/learning/planner',
        timestamp: g.updatedAt
      });
    }
    for (const log of recentStudyLogs) {
      pushItem({
        id: `study_log_${log._id}`,
        kind: 'study_session',
        title: `Study session: ${log.title} (${log.durationMinutes} min)`,
        subtitle: log.recordSource === 'auto_recorded' ? 'Auto-recorded' : 'User-entered',
        href: '/learning/progress',
        timestamp: log.endedAt
      });
    }

    items.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
    res.json({ items: items.slice(0, limit) });
  } catch (error) {
    console.error('Activity feed error:', error);
    res.status(500).json({ message: 'Failed to load activity feed', error: error.message });
  }
});

// GET /api/dashboard/recommendations - Authorized activation & contextual next-step recommendations
router.get('/recommendations', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId)
      .select(
        'department university hasCompletedOnboarding onboardingProgress interestTags careerInterests preferredSubjects institutionId isPilotParticipant notificationPreferences'
      )
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });

    const Job = require('../models/Job');
    const NotificationPreference = require('../models/NotificationPreference');
    const [memberships, registeredEvts, notifPref] = await Promise.all([
      CommunityMembership.find({ user: userId, status: 'active' }).select('community').lean(),
      EventRegistration.find({ userId, status: 'registered' }).select('eventId').lean(),
      NotificationPreference.findOne({ user_id: userId }).lean(),
    ]);

    const joinedCommIds = memberships.map((m) => m.community);
    const regEventIds = registeredEvts.map((r) => r.eventId);

    const [recommendedCommunities, upcomingEvents, recentOpportunities] = await Promise.all([
      Community.find({
        visibility: 'public',
        ...(joinedCommIds.length ? { _id: { $nin: joinedCommIds } } : {}),
      })
        .sort({ memberCount: -1, createdAt: -1 })
        .limit(3)
        .select('name slug category description memberCount')
        .lean(),
      Event.find({
        status: 'approved',
        draft: { $ne: true },
        lifecycleStatus: { $ne: 'cancelled' },
        visibility: { $in: ['public', 'college', null] },
        startDate: { $gte: new Date() },
        ...(regEventIds.length ? { _id: { $nin: regEventIds } } : {}),
      })
        .sort({ startDate: 1 })
        .limit(3)
        .select('title eventType startDate venue isVirtual')
        .lean(),
      Job.find({ status: 'published' })
        .sort({ createdAt: -1 })
        .limit(3)
        .select('title company location workMode jobType applicationDeadline')
        .lean(),
    ]);

    const nextActions = [];
    if (!user.hasCompletedOnboarding) {
      nextActions.push({
        id: 'complete_onboarding',
        title: 'Finish your 2-minute academic onboarding',
        description: 'Set your department, subjects, and career interests so your workspace adapts accurately.',
        href: '/onboarding',
        ctaLabel: 'Continue Onboarding',
      });
    }
    if (joinedCommIds.length === 0) {
      nextActions.push({
        id: 'join_first_community',
        title: 'Join your first study community or space',
        description: 'Ask subject questions and share lecture notes with peers in public spaces.',
        href: '/communities',
        ctaLabel: 'Explore Communities',
      });
    }
    if (!user.isPilotParticipant) {
      nextActions.push({
        id: 'pilot_program',
        title: 'Join the StudentHub Pilot Programme',
        description: 'Share usability feedback directly with the engineering team and shape upcoming releases.',
        href: '/pilot',
        ctaLabel: 'View Pilot Programme',
      });
    }

    res.json({
      nextActions: nextActions.slice(0, 3),
      recommendedCommunities,
      upcomingEvents,
      recentOpportunities,
      reminderStatus: {
        remindersPaused: Boolean(notifPref?.global_mute || notifPref?.categories?.events?.enabled === false),
        quietHoursEnabled: Boolean(notifPref?.quiet_hours?.enabled),
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load recommendations', error: err.message });
  }
});

module.exports = router;
