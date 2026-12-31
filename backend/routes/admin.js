const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const Note = require('../models/Note');
const { NoteComment } = require('../models/NoteComment');
const Report = require('../models/Report');
const User = require('../models/User');
const Quiz = require('../models/Quiz');
const AuditLog = require('../models/AuditLog');
const notificationService = require('../services/notificationService');
const Review = require('../models/Review');
const Event = require('../models/Event');
const MentorProfile = require('../models/MentorProfile');
const MentorBooking = require('../models/MentorBooking');
const { AMASession } = require('../models/AMA');
const MentorReview = require('../models/MentorReview');
const PayoutTracking = require('../models/PayoutTracking');
const AdminActionLog = require('../models/AdminActionLog');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const Notification = require('../models/Notification');
const { isAdminAccessUser, resolveGovernanceRole, getUserPermissions, getDotPermissions, getRoleDefinition } = require('../config/rbac');

// Check if user has admin governance access middleware
const isAdmin = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!isAdminAccessUser(user)) {
      return res.status(403).json({ message: 'Access denied. Admin only.' });
    }
    req.adminUser = user;
    next();
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// Check if user is admin route (exposes resolved governance role & permissions cleanly)
router.get('/check', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('role adminRole governanceRole customPermissions banned deletedAt department institutionId')
      .lean();
    const isAdminFlag = isAdminAccessUser(user);
    const governanceRole = resolveGovernanceRole(user);
    const canonicalPerms = isAdminFlag ? Array.from(getUserPermissions(user)) : [];
    const dotPerms = isAdminFlag ? getDotPermissions(user) : [];
    const roleDef = getRoleDefinition(governanceRole);
    res.json({
      isAdmin: isAdminFlag,
      governanceRole,
      governanceLabel: roleDef.label,
      roleRank: roleDef.rank,
      permissions: Array.from(new Set([...canonicalPerms, ...dotPerms])),
      dotPermissions: dotPerms,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/admin/stats/global
router.get('/stats/global', authMiddleware, isAdmin, async (req, res) => {
  try {

    const MentorProfile = require('../models/MentorProfile');
    const Dispute = require('../models/Dispute');
    const Report = require('../models/Report');
    const IdeaReport = require('../models/IdeaReport');
    const JobReport = require('../models/JobReport');
    const QuizReport = require('../models/QuizReport');
    const NewsReport = require('../models/NewsReport');
    const Institution = require('../models/Institution');
    const Cohort = require('../models/Cohort');
    const CollegeOfficialAccount = require('../models/CollegeOfficialAccount');

    const [
      pendingHosts,
      pendingMentors,
      pendingRecruiters,
      pendingEvents,
      pendingClaims,
      pendingInterviewExperiences,
      openDisputes,
      generalR, ideaR, jobR, quizR, newsR,
      recentBans,
      institutions,
      totalUsers,
      totalClassrooms
    ] = await Promise.all([
      User.countDocuments({ host_verification_status: 'pending' }),
      MentorProfile.countDocuments({ verificationStatus: 'pending' }),
      User.countDocuments({ 'recruiterProfile.verificationStatus': 'pending' }),
      Event.countDocuments({ status: 'pending_approval' }),
      CollegeOfficialAccount.countDocuments({ verificationStatus: 'pending' }),
      InterviewExperience.countDocuments({ status: 'pending' }),
      Dispute.countDocuments({ status: 'open' }),
      Report.countDocuments({ status: 'pending' }),
      IdeaReport.countDocuments({ status: 'pending' }),
      JobReport.countDocuments({ status: 'pending' }),
      QuizReport.countDocuments({ status: 'pending' }),
      NewsReport.countDocuments({ status: 'pending' }),
      User.find({ banned: true }).sort({ bannedAt: -1 }).limit(5).select('full_name email banReason bannedAt'),
      Institution.find().select('name seatLimit').lean(),
      User.countDocuments({ deletedAt: null }),
      VirtualClassroom.countDocuments({})
    ]);

    const totalReports = generalR + ideaR + jobR + quizR + newsR;
    const pendingVerifications = pendingHosts + pendingMentors + pendingRecruiters;
    const pendingRequestsTotal = pendingVerifications + pendingEvents + pendingClaims + pendingInterviewExperiences;

    // Calculate seat utilization
    const cohorts = await Cohort.find().lean();
    let usedSeats = 0;
    let totalSeats = 0;
    institutions.forEach(inst => totalSeats += inst.seatLimit);
    cohorts.forEach(coh => usedSeats += (coh.students ? coh.students.length : 0));

    res.json({
      pendingVerifications,
      pendingHosts,
      pendingMentors,
      pendingRecruiters,
      pendingEvents,
      pendingClaims,
      pendingInterviewExperiences,
      pendingRequestsTotal,
      pendingReports: totalReports,
      openDisputes,
      totalUsers,
      totalClassrooms,
      recentBans,
      seats: { used: usedSeats, total: totalSeats }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/admin/users - Directory for admin user & host management (no secrets/passwords)
router.get('/users', authMiddleware, isAdmin, async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const filter = { deletedAt: null };
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ full_name: regex }, { username: regex }, { email: regex }];
    }
    const users = await User.find(filter)
      .select('full_name username email role adminRole is_verified_host host_verification_status host_verification_proof can_host_classrooms banned createdAt')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/admin/community/anonymous-posts
// Audit endpoint for viewing real authors of anonymous posts
router.get('/community/anonymous-posts', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const CommunityPost = require('../models/CommunityPost');
    
    const posts = await CommunityPost.find({ isAnonymous: true })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate('user_id', 'full_name username email') // Get real user details for audit
      .lean();

    const total = await CommunityPost.countDocuments({ isAnonymous: true });
    
    res.json({
      posts,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page)
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/admin/reviews/flags
router.get('/reviews/flags', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, status = 'pending' } = req.query;
    const ReviewFlag = require('../models/ReviewFlag');
    
    const flags = await ReviewFlag.find({ status })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate('reviewId')
      .populate('collegeId', 'name')
      .lean();

    const total = await ReviewFlag.countDocuments({ status });
    
    res.json({
      flags,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page)
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/admin/reviews/flags/:id
router.put('/reviews/flags/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { status, notes } = req.body;
    const ReviewFlag = require('../models/ReviewFlag');
    const Review = require('../models/Review');
    
    const flag = await ReviewFlag.findById(req.params.id);
    if (!flag) return res.status(404).json({ message: 'Flag not found' });
    
    flag.status = status;
    flag.notes = notes || flag.notes;
    flag.reviewedBy = req.user.id;
    flag.reviewedAt = new Date();
    await flag.save();
    
    // Only if admin decides to delete the review
    if (status === 'reviewed_deleted') {
      await Review.findByIdAndDelete(flag.reviewId);
    }
    
    res.json(flag);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/admin/colleges/claims
router.get('/colleges/claims', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, status = 'pending' } = req.query;
    const CollegeOfficialAccount = require('../models/CollegeOfficialAccount');
    
    const claims = await CollegeOfficialAccount.find({ verificationStatus: status })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate('userId', 'full_name username email')
      .populate('collegeId', 'name')
      .lean();

    const total = await CollegeOfficialAccount.countDocuments({ verificationStatus: status });
    
    res.json({
      claims,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page)
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/admin/colleges/claims/:id
router.put('/colleges/claims/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const CollegeOfficialAccount = require('../models/CollegeOfficialAccount');
    
    const claim = await CollegeOfficialAccount.findById(req.params.id);
    if (!claim) return res.status(404).json({ message: 'Claim not found' });
    
    claim.verificationStatus = status;
    if (status === 'verified') {
      claim.verifiedAt = new Date();
      claim.verifiedBy = req.user.id;
    }
    await claim.save();
    
    res.json(claim);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/admin/stats/feed
router.get('/stats/feed', authMiddleware, isAdmin, async (req, res) => {
  try {
    const CommunityPost = require('../models/CommunityPost');
    
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    const postsPerDay = await CommunityPost.aggregate([
      { $match: { created_at: { $gte: sevenDaysAgo } } },
      { $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$created_at" } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    const topTags = await CommunityPost.aggregate([
      { $unwind: "$tags" },
      { $group: { _id: "$tags", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);
    
    const totalPosts = await CommunityPost.countDocuments();
    const flaggedPosts = await CommunityPost.countDocuments({ status: 'pending_review' });
    const flaggedRate = totalPosts > 0 ? (flaggedPosts / totalPosts) * 100 : 0;

    res.json({
      postsPerDay,
      topTags,
      flaggedRate
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get admin dashboard payload
router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const [notes, comments, reports, usersData, notesCount, usersCount, pendingReports] = await Promise.all([
      Note.find().sort({ created_at: -1 }),
      NoteComment.find().sort({ created_at: -1 }).limit(200),
      Report.find().sort({ created_at: -1 }),
      User.find().sort({ created_at: -1 }),
      Note.countDocuments(),
      User.countDocuments(),
      Report.countDocuments({ status: 'pending' })
    ]);
    
    const flaggedNotes = await Note.countDocuments({ report_count: { $gt: 0 } });
    
    // Enrich notes with profiles
    const userIds = [...new Set([...notes.map(n => n.user_id), ...comments.map(c => c.user_id), ...reports.map(r => r.reported_by)])];
    const profiles = await User.find({ _id: { $in: userIds } }).select('username full_name avatar_url');
    const profileMap = profiles.reduce((acc, p) => { acc[p._id] = p; return acc; }, {});
    
    const noteMap = notes.reduce((acc, n) => { acc[n._id] = n; return acc; }, {});
    
    const enrichedNotes = notes.map(n => {
      const nObj = n.toObject();
      nObj.profile = profileMap[n.user_id] || null;
      nObj.quality_score = Number(((n.rating || 0) * 0.5 + Math.min(n.downloads || 0, 1000) / 1000 * 3 + Math.min(n.views || 0, 5000) / 5000 * 2).toFixed(2));
      nObj.id = n._id;
      return nObj;
    });
    
    const enrichedComments = comments.map(c => {
      const cObj = c.toObject();
      cObj.profile = profileMap[c.user_id] || null;
      cObj.note_title = noteMap[c.note_id] ? noteMap[c.note_id].title : 'Unknown';
      cObj.id = c._id;
      return cObj;
    });
    
    const enrichedReports = reports.map(r => {
      const rObj = r.toObject();
      rObj.reporter_profile = profileMap[r.reported_by] || null;
      rObj.id = r._id;
      return rObj;
    });
    
    // User stats
    const userStatsMap = {};
    notes.forEach(n => {
      if (!userStatsMap[n.user_id]) userStatsMap[n.user_id] = { count: 0, totalRating: 0 };
      userStatsMap[n.user_id].count++;
      userStatsMap[n.user_id].totalRating += (n.rating || 0);
    });
    
    const enrichedUsers = usersData.map(u => {
      const uObj = u.toObject();
      const s = userStatsMap[u._id] || { count: 0, totalRating: 0 };
      uObj.notes_count = s.count;
      uObj.avg_rating = s.count > 0 ? Number((s.totalRating / s.count).toFixed(1)) : 0;
      uObj.id = u._id;
      return uObj;
    });
    
    res.json({
      notes: enrichedNotes,
      comments: enrichedComments,
      reports: enrichedReports,
      users: enrichedUsers,
      stats: { totalNotes: notesCount, totalUsers: usersCount, pendingReports, flaggedNotes }
    });
    
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Admin actions
router.delete('/notes/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    await Note.findByIdAndDelete(req.params.id);
    res.json({ message: 'Note deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/comments/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    await NoteComment.findByIdAndDelete(req.params.id);
    res.json({ message: 'Comment deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/reports/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    const report = await Report.findByIdAndUpdate(req.params.id, {
      status: req.body.status,
      admin_note: req.body.admin_note || null
    });
    res.json(report);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/admin/users/:userId/ban
router.patch('/users/:userId/ban', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { reason } = req.body;
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    user.banned = true;
    user.banReason = reason || 'Admin action';
    user.bannedAt = new Date();
    await user.save();
    
    res.json({ message: 'User banned successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PATCH /api/admin/users/:userId/unban
router.patch('/users/:userId/unban', authMiddleware, isAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    user.banned = false;
    user.banReason = null;
    user.bannedAt = null;
    await user.save();
    
    res.json({ message: 'User unbanned successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/admin/host-verifications - Fetch pending host verifications
router.get('/host-verifications', authMiddleware, isAdmin, async (req, res) => {
  try {
    const pendingHosts = await User.find({ host_verification_status: 'pending' })
      .select('full_name username email host_verification_proof created_at')
      .sort({ created_at: -1 });
    res.json(pendingHosts);
  } catch (err) {
    res.status(500).json({ message: 'Error fetching host verifications', error: err.message });
  }
});

// POST /api/admin/host-verifications/:id/approve
router.post('/host-verifications/:id/approve', authMiddleware, isAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) return res.status(404).json({ message: 'User not found' });
    
    targetUser.is_verified_host = true;
    targetUser.host_verification_status = 'verified';
    await targetUser.save();
    
    await notificationService.createNotification({
      userId: targetUser._id,
      type: 'host_verification_approved',
      relatedContentId: targetUser._id,
      message: 'Your host verification request has been approved. You can now host virtual classrooms!'
    });
    
    res.json({ message: 'Host approved successfully', user: targetUser });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/admin/host-verifications/:id/reject
router.post('/host-verifications/:id/reject', authMiddleware, isAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) return res.status(404).json({ message: 'User not found' });
    
    targetUser.is_verified_host = false;
    targetUser.host_verification_status = 'rejected';
    await targetUser.save();
    
    const reason = req.body.reason || 'No specific reason provided by the administrator.';

    await notificationService.createNotification({
      userId: targetUser._id,
      type: 'host_verification_rejected',
      relatedContentId: targetUser._id,
      message: `Your host verification request was rejected. Reason: ${reason}`
    });
    
    res.json({ message: 'Host rejected successfully', user: targetUser });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/admin/recruiter-verifications - Fetch pending recruiter verifications
router.get('/recruiter-verifications', authMiddleware, isAdmin, async (req, res) => {
  try {
    const pendingRecruiters = await User.find({ 'recruiterProfile.verificationStatus': 'pending' })
      .select('full_name username email role recruiterProfile created_at')
      .sort({ created_at: -1 })
      .lean();
    res.json(pendingRecruiters);
  } catch (err) {
    res.status(500).json({ message: 'Error fetching recruiter verifications', error: err.message });
  }
});

// POST /api/admin/recruiter-verifications/:id/approve
router.post('/recruiter-verifications/:id/approve', authMiddleware, isAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) return res.status(404).json({ message: 'User not found' });

    targetUser.role = targetUser.role === 'admin' ? 'admin' : 'recruiter';
    targetUser.recruiterProfile = {
      ...(targetUser.recruiterProfile?.toObject ? targetUser.recruiterProfile.toObject() : targetUser.recruiterProfile || {}),
      verificationStatus: 'verified',
      verifiedAt: new Date(),
      verifiedBy: req.user.id
    };
    await targetUser.save();

    await notificationService.createNotification({
      userId: targetUser._id,
      type: 'recruiter_verification_approved',
      relatedContentId: targetUser._id,
      message: `Recruiter verification approved for ${targetUser.recruiterProfile?.companyName || 'your organization'}.`
    });

    res.json({ message: 'Recruiter approved successfully', user: targetUser });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/admin/recruiter-verifications/:id/reject
router.post('/recruiter-verifications/:id/reject', authMiddleware, isAdmin, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) return res.status(404).json({ message: 'User not found' });

    const reason = req.body?.reason || 'Verification requirements were not satisfied.';
    targetUser.recruiterProfile = {
      ...(targetUser.recruiterProfile?.toObject ? targetUser.recruiterProfile.toObject() : targetUser.recruiterProfile || {}),
      verificationStatus: 'rejected',
      rejectionReason: reason
    };
    await targetUser.save();

    await notificationService.createNotification({
      userId: targetUser._id,
      type: 'recruiter_verification_rejected',
      relatedContentId: targetUser._id,
      message: `Your recruiter verification was declined. Reason: ${reason}`
    });

    res.json({ message: 'Recruiter verification rejected', user: targetUser });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/admin/flagged-reviews - Fetch flagged reviews
router.get('/flagged-reviews', authMiddleware, async (req, res) => {
  try {
    // We already have a middleware check at /check or similar, but let's assume authMiddleware passes.
    // In production we should verify admin here.
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });

    const reviews = await Review.find({
      $or: [
        { flaggedCount: { $gt: 0 } },
        { status: 'hidden' }
      ]
    })
    .populate('collegeId', 'name')
    .populate('userId', 'username full_name')
    .sort({ flaggedCount: -1, createdAt: -1 });
    
    res.json(reviews);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching flagged reviews', error: error.message });
  }
});

// PUT /api/admin/reviews/:id/moderate - Moderate review
router.put('/reviews/:id/moderate', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });

    const { action } = req.body; // 'approve', 'hide', 'delete'
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found' });

    if (action === 'approve') {
      review.flaggedCount = 0;
      review.flagReasons = [];
      review.status = 'public';
      await review.save();
      
      // Notify the user that their review was approved/restored
      await notificationService.createNotification({
        userId: review.userId,
        type: 'review_reported_resolved',
        relatedCollegeId: review.collegeId,
        relatedContentId: review._id,
        message: 'Your review was reported but has been reviewed and restored by an admin.'
      });
      
      res.json({ message: 'Review approved and restored to public', review });
    } else if (action === 'hide') {
      review.status = 'hidden';
      await review.save();
      res.json({ message: 'Review hidden', review });
    } else if (action === 'delete') {
      await Review.findByIdAndDelete(req.params.id);
      res.json({ message: 'Review deleted' });
    } else {
      res.status(400).json({ message: 'Invalid action' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Error moderating review', error: error.message });
  }
});

// GET /api/admin/events/pending
router.get('/events/pending', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
    
    const pendingEvents = await Event.find({ status: 'pending_approval' })
      .populate('hostedBy', 'username full_name')
      .sort({ createdAt: -1 });
      
    res.json(pendingEvents);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/admin/events/:id/approve
router.put('/events/:id/approve', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
    
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    
    event.status = 'approved';
    await event.save();
    
    // Notify host
    await notificationService.createNotification({
      userId: event.hostedBy,
      type: 'event_approved',
      relatedContentId: event._id,
      message: `Your event "${event.title}" has been approved and is now live!`
    });
    
    res.json({ message: 'Event approved', event });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/admin/events/:id/reject
router.put('/events/:id/reject', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
    
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    
    if (!req.body.reason || req.body.reason.trim() === '') {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }
    
    event.status = 'rejected';
    event.rejectionReason = req.body.reason;
    await event.save();
    
    // Notify host
    await notificationService.createNotification({
      userId: event.hostedBy,
      type: 'event_rejected',
      relatedContentId: event._id,
      message: `Your event "${event.title}" was rejected. Reason: ${event.rejectionReason}`
    });
    
    res.json({ message: 'Event rejected', event });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/admin/mentors/pending
router.get('/mentors/pending', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
    
    const pendingMentors = await MentorProfile.find({ verificationStatus: 'pending' })
      .populate('user_id', 'username full_name avatar_url')
      .sort({ createdAt: -1 });
      
    res.json(pendingMentors);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/admin/mentors/:id/approve
router.put('/mentors/:id/approve', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
    
    const mentor = await MentorProfile.findById(req.params.id);
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found' });
    
    mentor.verificationStatus = 'approved';
    mentor.verifiedBy = req.adminUser._id;
    mentor.verificationDate = new Date();
    await mentor.save();

    await AdminActionLog.create({ adminId: req.adminUser._id, actionType: 'approve_mentor', targetId: mentor._id, reason: 'Approved application' });
    
    // Notify user
    await notificationService.createNotification({
      userId: mentor.user_id,
      type: 'mentor_application_approved',
      relatedContentId: mentor._id,
      message: `Congratulations! Your mentor application has been approved.`
    });
    
    res.json({ message: 'Mentor approved', mentor });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/admin/mentors/:id/reject
router.put('/mentors/:id/reject', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
    
    const mentor = await MentorProfile.findById(req.params.id);
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found' });
    
    if (!req.body.reason || req.body.reason.trim() === '') {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }
    
    mentor.verificationStatus = 'rejected';
    mentor.rejectionReason = req.body.reason;
    mentor.verifiedBy = req.adminUser._id;
    mentor.verificationDate = new Date();
    await mentor.save();

    await AdminActionLog.create({ adminId: req.adminUser._id, actionType: 'reject_mentor', targetId: mentor._id, reason: req.body.reason });
    
    // Notify user
    await notificationService.createNotification({
      userId: mentor.user_id,
      type: 'mentor_application_rejected',
      relatedContentId: mentor._id,
      message: `Your mentor application was rejected. Reason: ${req.body.reason}`
    });
    
    res.json({ message: 'Mentor rejected', mentor });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/admin/mentors/analytics
router.get('/mentors/analytics', authMiddleware, isAdmin, async (req, res) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalActiveMentors,
      totalSessionsThisMonth,
      totalAMAsHosted,
      totalPayoutsThisMonth,
      pendingApplications,
      mostBookedMentors
    ] = await Promise.all([
      MentorProfile.countDocuments({ verificationStatus: 'approved', isActive: true }),
      MentorBooking.countDocuments({ 
        createdAt: { $gte: startOfMonth },
        status: { $in: ['confirmed', 'completed'] }
      }),
      AMASession.countDocuments({ status: { $ne: 'cancelled' } }),
      PayoutTracking.aggregate([
        { $match: { createdAt: { $gte: startOfMonth }, status: 'paid' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      MentorProfile.countDocuments({ verificationStatus: 'pending' }),
      MentorBooking.aggregate([
        { $match: { status: { $in: ['confirmed', 'completed'] } } },
        { $group: { _id: '$mentorId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'mentorprofiles', localField: '_id', foreignField: '_id', as: 'mentor' } },
        { $unwind: '$mentor' },
        { $lookup: { from: 'users', localField: 'mentor.user_id', foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $project: { _id: 1, count: 1, name: '$user.full_name', email: '$user.email' } }
      ])
    ]);

    res.json({
      totalActiveMentors,
      totalSessionsThisMonth,
      totalAMAsHosted,
      platformRevenueThisMonth: totalPayoutsThisMonth[0]?.total || 0,
      pendingApplications,
      mostBookedMentors
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/admin/mentors/:id/suspend
router.post('/mentors/:id/suspend', authMiddleware, isAdmin, async (req, res) => {
  try {
    const mentor = await MentorProfile.findById(req.params.id);
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found' });
    
    const { reason } = req.body;
    if (!reason || reason.trim() === '') {
      return res.status(400).json({ message: 'Suspension reason is required' });
    }
    
    mentor.verificationStatus = 'suspended';
    mentor.suspensionReason = reason;
    await mentor.save();

    await AdminActionLog.create({ adminId: req.adminUser._id, actionType: 'suspend_mentor', targetId: mentor._id, reason });

    await notificationService.createNotification({
      userId: mentor.user_id,
      type: 'mentor_application_status',
      relatedContentId: mentor._id,
      message: `Your mentor account has been suspended. Reason: ${reason}`
    });
    
    res.json({ message: 'Mentor suspended', mentor });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/admin/mentors/:id/unsuspend
router.post('/mentors/:id/unsuspend', authMiddleware, isAdmin, async (req, res) => {
  try {
    const mentor = await MentorProfile.findById(req.params.id);
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found' });
    
    const { reason } = req.body;
    if (!reason || reason.trim() === '') {
      return res.status(400).json({ message: 'Reason is required' });
    }
    
    mentor.verificationStatus = 'approved';
    mentor.suspensionReason = null;
    await mentor.save();

    await AdminActionLog.create({ adminId: req.adminUser._id, actionType: 'unsuspend_mentor', targetId: mentor._id, reason });

    await notificationService.createNotification({
      userId: mentor.user_id,
      type: 'mentor_application_status',
      relatedContentId: mentor._id,
      message: `Your mentor account has been reinstated.`
    });
    
    res.json({ message: 'Mentor unsuspended', mentor });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/admin/mentor-reviews/flagged
router.get('/mentor-reviews/flagged', authMiddleware, isAdmin, async (req, res) => {
  try {
    const flaggedReviews = await MentorReview.find({ moderationStatus: 'flagged' })
      .populate('menteeId', 'username full_name')
      .populate('mentorId', 'username full_name')
      .sort({ createdAt: -1 });
    res.json(flaggedReviews);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching flagged reviews', error: error.message });
  }
});

// PUT /api/admin/mentor-reviews/:id/moderate
router.put('/mentor-reviews/:id/moderate', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { action, reason } = req.body; // 'hide', 'unhide'
    const review = await MentorReview.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found' });
    if (!reason) return res.status(400).json({ message: 'Reason required for moderation log' });

    if (action === 'hide') {
      review.moderationStatus = 'hidden';
      await review.save();
      await AdminActionLog.create({ adminId: req.adminUser._id, actionType: 'hide_review', targetId: review._id, reason });
      res.json({ message: 'Review hidden', review });
    } else if (action === 'unhide') {
      review.moderationStatus = 'approved'; // clearing the flag
      await review.save();
      await AdminActionLog.create({ adminId: req.adminUser._id, actionType: 'unhide_review', targetId: review._id, reason });
      res.json({ message: 'Review unhidden', review });
    } else {
      res.status(400).json({ message: 'Invalid action' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Error moderating review', error: error.message });
  }
});

// POST /api/admin/qa-trigger-abandoned
router.post('/qa-trigger-abandoned', authMiddleware, async (req, res) => {
  try {
    const { attemptId } = req.body;
    const QuizAttempt = require('../models/QuizAttempt');
    
    // Backdate the attempt
    await QuizAttempt.updateOne(
      { _id: attemptId },
      { $set: { startedAt: new Date(Date.now() - 60 * 60 * 1000) } } // 1 hour ago
    );
    
    // Trigger the cron
    const cronService = require('../services/cronService');
    await cronService.checkAbandonedQuizAttempts();
    
    // Return updated attempt
    const updated = await QuizAttempt.findById(attemptId);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: 'Error', error: err.message });
  }
});

// GET /api/admin/disputes
router.get('/disputes', authMiddleware, isAdmin, async (req, res) => {
  try {
    const Dispute = require('../models/Dispute');
    const disputes = await Dispute.find()
      .populate('raisedBy', 'full_name username')
      .populate({ path: 'bookingId', populate: { path: 'mentorId', populate: { path: 'user_id', select: 'full_name' } } })
      .sort({ createdAt: -1 });
    res.json(disputes);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PUT /api/admin/disputes/:id/resolve
router.put('/disputes/:id/resolve', authMiddleware, isAdmin, async (req, res) => {
  try {
    const Dispute = require('../models/Dispute');
    const { resolution, adminNotes } = req.body;
    const dispute = await Dispute.findById(req.params.id).populate('bookingId');
    if (!dispute) return res.status(404).json({ message: 'Dispute not found' });
    
    dispute.status = 'resolved';
    dispute.resolution = resolution;
    dispute.adminNotes = adminNotes;
    dispute.resolvedBy = req.adminUser._id;
    await dispute.save();

    if (resolution === 'refunded') {
      // In a real app, call Stripe API here to refund the payment intent
      // Stripe.refunds.create({ payment_intent: dispute.bookingId.paymentIntentId });
      dispute.bookingId.status = 'cancelled';
      dispute.bookingId.paymentStatus = 'refunded';
      await dispute.bookingId.save();
    } else if (resolution === 'banned') {
      const mentor = await MentorProfile.findById(dispute.bookingId.mentorId);
      if (mentor) {
        mentor.verificationStatus = 'suspended';
        mentor.suspensionReason = 'Banned after dispute resolution: ' + adminNotes;
        await mentor.save();
      }
    }

    // Notify user
    await notificationService.createNotification({
      userId: dispute.raisedBy,
      type: 'dispute_resolved',
      relatedContentId: dispute._id,
      message: `Your dispute has been resolved. Resolution: ${resolution}.`
    });
    
    res.json({ message: 'Dispute resolved', dispute });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});


// POST /api/admin/users/:userId/adjust-points
router.post('/users/:userId/adjust-points', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { points } = req.body;
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    user.totalQuizPoints = (user.totalQuizPoints || 0) + (points || 0);
    await user.save();
    
    res.json({ message: 'Points adjusted', totalQuizPoints: user.totalQuizPoints });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// --- COMMUNITY FEED ADMIN ---

const CommunityPost = require('../models/CommunityPost');
const CommunityComment = require('../models/CommunityComment');

// GET /api/admin/community/posts
router.get('/community/posts', authMiddleware, isAdmin, async (req, res) => {
  try {
    const posts = await CommunityPost.find()
      .populate('user_id', 'username full_name avatar_url')
      .sort({ created_at: -1 });
    res.json(posts);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/admin/community/posts/:id/action
router.put('/community/posts/:id/action', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { action } = req.body;
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    
    if (action === 'hide') post.status = 'hidden';
    else if (action === 'unhide') post.status = 'active';
    else if (action === 'pin') post.is_pinned = true;
    else if (action === 'unpin') post.is_pinned = false;
    else if (action === 'delete') {
      await CommunityPost.findByIdAndDelete(req.params.id);
      await AdminActionLog.create({ adminId: req.adminUser._id, actionType: `community_post_delete`, targetId: req.params.id, reason: 'Admin panel action' });
      return res.json({ message: 'Post deleted' });
    }
    await post.save();
    await AdminActionLog.create({ adminId: req.adminUser._id, actionType: `community_post_${action}`, targetId: post._id, reason: 'Admin panel action' });
    res.json(post);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/admin/community/comments
router.get('/community/comments', authMiddleware, isAdmin, async (req, res) => {
  try {
    const comments = await CommunityComment.find()
      .populate('user_id', 'username full_name avatar_url')
      .sort({ createdAt: -1 });
    res.json(comments);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// DELETE /api/admin/community/comments/:id
router.delete('/community/comments/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    const comment = await CommunityComment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Comment not found' });
    comment.status = 'deleted';
    await comment.save();
    await AdminActionLog.create({ adminId: req.adminUser._id, actionType: 'community_comment_delete', targetId: comment._id, reason: 'Admin panel action' });
    res.json({ message: 'Comment deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/admin/community/reports
router.get('/community/reports', authMiddleware, isAdmin, async (req, res) => {
  try {
    const posts = await CommunityPost.find({ 
      $or: [{ report_count: { $gt: 0 } }, { status: 'pending_review' }] 
    }).populate('user_id', 'username full_name avatar_url');
    
    const comments = await CommunityComment.find({ 
      $or: [{ report_count: { $gt: 0 } }, { status: 'pending_review' }] 
    }).populate('user_id', 'username full_name avatar_url');
    
    res.json({ posts, comments });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/admin/community/reports/:type/:id/action
router.post('/community/reports/:type/:id/action', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { action } = req.body;
    const { type, id } = req.params;
    
    let doc = type === 'post' ? await CommunityPost.findById(id) : await CommunityComment.findById(id);
    if (!doc) return res.status(404).json({ message: 'Not found' });
    
    if (action === 'approve') {
      doc.report_count = 0;
      doc.status = 'active';
      doc.auto_flag_reason = null;
      await doc.save();
      res.json({ message: 'Approved' });
    } else if (action === 'remove') {
      doc.status = 'hidden';
      await doc.save();
      res.json({ message: 'Removed' });
    } else if (action === 'warn') {
      await notificationService.createNotification({
        userId: doc.user_id,
        type: 'community_warning',
        relatedContentId: doc._id,
        message: 'Your recent community content has received multiple reports. Please review our community guidelines.'
      });
      await AdminActionLog.create({ adminId: req.adminUser._id, actionType: `community_report_${type}_warn`, targetId: doc._id, reason: 'Admin panel action' });
      res.json({ message: 'User warned' });
    } else {
      res.status(400).json({ message: 'Invalid action' });
    }
    
    if (action === 'approve' || action === 'remove') {
      await AdminActionLog.create({ adminId: req.adminUser._id, actionType: `community_report_${type}_${action}`, targetId: doc._id, reason: 'Admin panel action' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/admin/community/users
router.get('/community/users', authMiddleware, isAdmin, async (req, res) => {
  try {
    const users = await User.find().select('username full_name avatar_url community_muted community_suspended community_verified');
    
    const postCounts = await CommunityPost.aggregate([{ $group: { _id: '$user_id', count: { $sum: 1 } } }]);
    const reportCounts = await CommunityPost.aggregate([{ $group: { _id: '$user_id', count: { $sum: '$report_count' } } }]);
    
    const pMap = postCounts.reduce((acc, p) => { acc[p._id.toString()] = p.count; return acc; }, {});
    const rMap = reportCounts.reduce((acc, p) => { acc[p._id.toString()] = p.count; return acc; }, {});
    
    const enriched = users.map(u => ({
      _id: u._id,
      username: u.username,
      full_name: u.full_name,
      avatar_url: u.avatar_url,
      community_muted: u.community_muted,
      community_suspended: u.community_suspended,
      community_verified: u.community_verified,
      post_count: pMap[u._id.toString()] || 0,
      report_count: rMap[u._id.toString()] || 0
    }));
    
    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/admin/community/users/:id/action
router.put('/community/users/:id/action', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { action } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    if (action === 'mute') user.community_muted = true;
    else if (action === 'unmute') user.community_muted = false;
    else if (action === 'suspend') user.community_suspended = true;
    else if (action === 'unsuspend') user.community_suspended = false;
    else if (action === 'verify') user.community_verified = true;
    else if (action === 'unverify') user.community_verified = false;
    
    await user.save();
    await AdminActionLog.create({ adminId: req.adminUser._id, actionType: `community_user_${action}`, targetId: user._id, reason: 'Admin panel action' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// --- INTERVIEW EXPERIENCES ADMIN ---
const InterviewExperience = require('../models/InterviewExperience');

// GET /api/admin/interview-experiences/pending
router.get('/interview-experiences/pending', authMiddleware, isAdmin, async (req, res) => {
  try {
    const pending = await InterviewExperience.find({ status: 'pending' })
      .populate('author', 'username full_name avatarUrl')
      .populate('companyId', 'name')
      .sort({ createdAt: -1 });
    res.json(pending);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/admin/interview-experiences/:id/moderate
router.put('/interview-experiences/:id/moderate', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { action } = req.body; // 'approve', 'reject'
    const experience = await InterviewExperience.findById(req.params.id).populate('companyId');
    if (!experience) return res.status(404).json({ message: 'Interview Experience not found' });

    if (action === 'approve') {
      experience.status = 'approved';
      await experience.save();

      // Hook: Notify users who have starred this target company
      const TargetCompany = require('../models/TargetCompany');
      if (TargetCompany) {
        const targeters = await TargetCompany.find({ company_id: experience.companyId._id }).select('user_id');
        const companyName = experience.companyId.name;
        
        for (const target of targeters) {
          if (target.user_id.toString() !== experience.author.toString()) {
            await notificationService.createNotification({
              userId: target.user_id,
              type: 'placement_new_content',
              relatedContentId: experience._id,
              message: `New interview experience approved for ${companyName}!`
            });
          }
        }
      }

      res.json({ message: 'Experience approved', experience });
    } else if (action === 'reject') {
      experience.status = 'rejected';
      await experience.save();
      res.json({ message: 'Experience rejected', experience });
    } else {
      res.status(400).json({ message: 'Invalid action' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Error moderating experience', error: error.message });
  }
});

// GET /api/admin/classrooms - Fetch all classes for admin
router.get('/classrooms', authMiddleware, isAdmin, async (req, res) => {
  try {
    const classrooms = await VirtualClassroom.find().sort({ scheduled_at: -1 }).populate('host_id', 'name email avatar_url');
    res.json(classrooms);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/admin/classrooms/:id - Delete a classroom
router.delete('/classrooms/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    const classroom = await VirtualClassroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Not found' });
    
    await VirtualClassroom.findByIdAndDelete(req.params.id);
    
    
    await AdminActionLog.create({
      adminId: req.user.id,
      actionType: 'DELETE',
      targetModel: 'VirtualClassroom',
      targetId: req.params.id,
      details: { title: classroom.title },
      ipAddress: req.ip
    });
    
    // Notify host and participants

    const participants = await ClassroomParticipant.find({ classroom_id: classroom._id });
    const notifications = participants.map(p => ({
      userId: p.user_id,
      type: 'event_cancelled',
      message: `The class "${classroom.title}" has been removed by platform administration.`,
    }));
    notifications.push({
      userId: classroom.host_id,
      type: 'event_cancelled',
      message: `Your class "${classroom.title}" has been removed by platform administration for violating guidelines.`,
    });
    
    await Notification.insertMany(notifications);
    await ClassroomParticipant.deleteMany({ classroom_id: classroom._id });

    res.json({ message: 'Classroom deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/admin/classrooms/feedback/:classroomId/:userId - Remove feedback
router.delete('/classrooms/feedback/:classroomId/:userId', authMiddleware, isAdmin, async (req, res) => {
  try {
    const participant = await ClassroomParticipant.findOne({ 
      classroom_id: req.params.classroomId, 
      user_id: req.params.userId 
    });
    
    if (!participant) return res.status(404).json({ message: 'Feedback not found' });
    
    participant.rating = undefined;
    participant.feedback = undefined;
    await participant.save();

    // Recompute avg rating
    const classroom = await VirtualClassroom.findById(req.params.classroomId);
    if (classroom) {
      const allRatings = await ClassroomParticipant.find({ classroom_id: classroom._id, rating: { $ne: null } });
      if (allRatings.length === 0) {
        classroom.rating_avg = 0;
        classroom.rating_count = 0;
      } else {
        const sum = allRatings.reduce((acc, p) => acc + p.rating, 0);
        classroom.rating_count = allRatings.length;
        classroom.rating_avg = sum / allRatings.length;
      }
      await classroom.save();
    }
    const Notification = require('../models/Notification');
    await Notification.create({
      userId: req.params.userId,
      type: 'moderation_alert',
      message: `Your feedback for the classroom "${classroom ? classroom.title : 'an ended class'}" was removed by an administrator for violating community guidelines.`,
      relatedLiveSession: req.params.classroomId
    });
    
    res.json({ message: 'Feedback removed and user notified' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/admin/users/:id/suspend-host
router.post('/users/:id/suspend-host', authMiddleware, isAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    user.can_host_classrooms = req.body.suspend === false ? true : false;
    await user.save();

    await AdminActionLog.create({
      adminId: req.user.id,
      actionType: 'UPDATE',
      targetModel: 'User',
      targetId: req.params.id,
      details: { action: 'suspend_host', suspended: req.body.suspend },
      ipAddress: req.ip
    });

    
    // Optional: Cancel all their upcoming classes if they are suspended
    if (!user.can_host_classrooms) {
      const VirtualClassroom = require('../models/VirtualClassroom');
      await VirtualClassroom.updateMany(
        { host_id: user._id, status: 'scheduled' },
        { $set: { status: 'cancelled' } }
      );
      // NOTE: Notifications/Refunds for these auto-cancelled classes would need to be dispatched.
      // For Phase 8 we will leave them cancelled silently to simplify scope, but normally we'd run the refund script.
    }

    res.json({ message: 'Host suspension updated successfully', can_host_classrooms: user.can_host_classrooms });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/admin/classrooms/reporting
router.get('/classrooms/reporting', authMiddleware, isAdmin, async (req, res) => {
  try {
    const classrooms = await VirtualClassroom.find({ status: { $ne: 'draft' } }).lean();
    const participants = await ClassroomParticipant.find().lean();
    
    // Most popular categories (subjects)
    const subjectCounts = classrooms.reduce((acc, c) => {
      const sub = c.subject || 'Uncategorized';
      acc[sub] = (acc[sub] || 0) + 1;
      return acc;
    }, {});
    const popularCategories = Object.entries(subjectCounts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 10);

    // Busiest time slots (hours)
    const hourCounts = classrooms.reduce((acc, c) => {
      const hour = new Date(c.scheduled_at).getHours();
      acc[hour] = (acc[hour] || 0) + 1;
      return acc;
    }, {});
    const timeSlots = Object.entries(hourCounts).map(([hour, count]) => ({ hour: parseInt(hour), count })).sort((a, b) => b.count - a.count).slice(0, 5);

    // Free-platform overview (payments disabled for Virtual Classrooms)
    const totalVolume = 0;
    const refunds = 0;
    const pendingPayouts = 0;

    // System Health
    const technicalIssues = participants.filter(p => p.connection_quality === 'poor' || p.technical_issue).length;
    const errorRates = {
      join: totalParticipants > 0 ? `${((technicalIssues / totalParticipants) * 100).toFixed(1)}%` : '0.0%',
      payment: '0.0%',
      scheduling: '0.0%'
    };

    // Moderation Queue
    const Report = require('../models/Report');
    const pendingReports = await Report.countDocuments({ content_type: 'classroom', status: 'pending' });
    const flaggedHosts = await User.countDocuments({ can_host_classrooms: false });

    // Base metrics
    const totalClasses = classrooms.length;
    const totalParticipants = participants.length;
    const attendedCount = participants.filter(p => p.status === 'attending' || p.status === 'left').length;
    const attendanceRate = totalParticipants > 0 ? Math.round((attendedCount / totalParticipants) * 100) : 0;

    res.json({
      totalClasses,
      totalParticipants,
      attendanceRate,
      popularCategories,
      timeSlots,
      revenue: {
        totalVolume,
        refunds,
        pendingPayouts
      },
      health: {
        technicalIssues,
        errorRates
      },
      moderation: {
        pendingReports,
        flaggedHosts
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});


// ==========================================
// QUIZ MODERATION QUEUE
// ==========================================

// GET /api/admin/quiz-reports
router.get('/quiz-reports', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { status } = req.query;
    const query = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    
    const reports = await QuizReport.find(query)
      .populate({ path: 'targetId', select: 'title category mode status creator' })
      .populate('reportedBy', 'full_name email')
      .populate('reviewedBy', 'full_name')
      .sort({ createdAt: -1 })
      .lean();
      
    res.json(reports);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// PATCH /api/admin/quiz-reports/:id
router.patch('/quiz-reports/:id', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { action, adminNote } = req.body;
    const report = await QuizReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found' });
    
    const quiz = await Quiz.findById(report.targetId);
    
    // Audit log preparation
    const auditLog = new AuditLog({
      actor_id: req.user.id,
      action: `quiz_report_${action}`,
      entity_type: 'quiz_report',
      entity_id: report._id,
      metadata: { reason: adminNote, targetQuizId: report.targetId }
    });

    if (action === 'dismiss') {
      report.status = 'reviewed_dismissed';
      report.reviewedBy = req.user.id;
      report.reviewedAt = new Date();
      report.adminNote = adminNote;
      await report.save();
      await auditLog.save();
      return res.json({ message: 'Report dismissed', report });
    }

    if (action === 'unpublish') {
      report.status = 'reviewed_actioned';
      report.reviewedBy = req.user.id;
      report.reviewedAt = new Date();
      report.adminNote = adminNote;
      await report.save();
      
      if (quiz) {
        quiz.status = 'unpublished';
        await quiz.save();
        
        // Notify creator
        await notificationService.sendNotification({
          userId: quiz.creator,
          type: 'alert',
          title: 'Quiz Unpublished',
          message: `Your quiz "${quiz.title}" has been unpublished by a moderator. Reason: ${adminNote || 'Policy violation'}`,
          link: '/my-quizzes'
        });
      }
      await auditLog.save();
      return res.json({ message: 'Quiz unpublished', report });
    }

    if (action === 'delete') {
      report.status = 'reviewed_actioned';
      report.reviewedBy = req.user.id;
      report.reviewedAt = new Date();
      report.adminNote = adminNote;
      await report.save();
      
      if (quiz) {
        quiz.status = 'deleted'; // soft delete or actual delete
        await quiz.save();
        
        // Notify creator
        await notificationService.sendNotification({
          userId: quiz.creator,
          type: 'alert',
          title: 'Quiz Deleted',
          message: `Your quiz "${quiz.title}" has been deleted by a moderator. Reason: ${adminNote || 'Severe policy violation'}`,
          link: '/my-quizzes'
        });
      }
      await auditLog.save();
      return res.json({ message: 'Quiz deleted', report });
    }

    res.status(400).json({ message: 'Invalid action' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// POST /api/admin/users/:id/quiz-ban
router.post('/users/:id/quiz-ban', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { reason, ban } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    user.quizBanned = ban;
    if (ban && reason) {
      user.banReason = reason;
    }
    await user.save();
    
    const auditLog = new AuditLog({
      actor_id: req.user.id,
      action: ban ? 'quiz_ban_user' : 'quiz_unban_user',
      entity_type: 'user',
      entity_id: user._id,
      metadata: { reason }
    });
    await auditLog.save();
    
    if (ban) {
      await notificationService.sendNotification({
        userId: user._id,
        type: 'alert',
        title: 'Quiz Creation Restricted',
        message: `Your quiz creation privileges have been restricted. Reason: ${reason || 'Policy violation'}`,
      });
    }

    res.json({ message: ban ? 'User restricted from creating quizzes' : 'User quiz restriction lifted', user });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});


// ----------------------------------------------------
// Roommate Finder Moderation
// ----------------------------------------------------
const RoommateProfile = require('../models/RoommateProfile');
const RoommateConnection = require('../models/RoommateConnection');

// GET /api/admin/roommates/stats
router.get('/roommates/stats', authMiddleware, isAdmin, async (req, res) => {
  try {
    const totalProfiles = await RoommateProfile.countDocuments();
    const activeProfiles = await RoommateProfile.countDocuments({ status: 'active' });
    const hiddenProfiles = await RoommateProfile.countDocuments({ $or: [{ status: 'paused' }, { visibility: 'hidden' }] });
    
    // New this week
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    const newProfiles = await RoommateProfile.countDocuments({ createdAt: { $gte: oneWeekAgo } });

    const totalConnections = await RoommateConnection.countDocuments();
    const pendingConnections = await RoommateConnection.countDocuments({ status: 'Pending' });
    const acceptedConnections = await RoommateConnection.countDocuments({ status: 'Accepted' });

    res.json({
      totalProfiles,
      activeProfiles,
      hiddenProfiles,
      newProfiles,
      totalConnections,
      pendingConnections,
      acceptedConnections
    });
  } catch (error) {
    console.error('Error fetching roommate stats:', error);
    res.status(500).json({ message: 'Server Error' });
  }
});

// GET /api/admin/roommates/profiles
router.get('/roommates/profiles', authMiddleware, isAdmin, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const profiles = await RoommateProfile.find()
      .populate('user', 'name full_name email avatar_url profilePicture')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await RoommateProfile.countDocuments();

    res.json({
      profiles,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Error fetching roommate profiles:', error);
    res.status(500).json({ message: 'Server Error' });
  }
});

// PUT /api/admin/roommates/profiles/:id/deactivate
router.put('/roommates/profiles/:id/deactivate', authMiddleware, isAdmin, async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ message: 'A reason for deactivation is required.' });

    const profile = await RoommateProfile.findById(req.params.id);
    if (!profile) return res.status(404).json({ message: 'Profile not found' });

    profile.status = 'paused';
    profile.visibility = 'hidden';
    await profile.save();

    // Log the action
    await AdminActionLog.create({
      adminId: req.user.id,
      actionType: 'DEACTIVATE_ROOMMATE_PROFILE',
      targetId: profile._id,
      modelName: 'RoommateProfile',
      reason: reason,
      changes: { status: 'paused', visibility: 'hidden' }
    });

    // Notify user
    await notificationService.createNotification({
      userId: profile.user,
      type: 'moderation_alert',
      message: `Your Roommate Finder profile was deactivated by moderation: ${reason}`,
      relatedContentId: profile._id,
      actionUrl: '/find-roommates?tab=profile',
      actorId: req.user.id
    });

    res.json({ message: 'Profile deactivated successfully', profile });
  } catch (error) {
    console.error('Error deactivating profile:', error);
    res.status(500).json({ message: 'Server Error' });
  }
});

// GET /api/admin/roommates/connections
router.get('/roommates/connections', authMiddleware, isAdmin, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const connections = await RoommateConnection.find()
      .populate('requester', 'name full_name email')
      .populate('recipient', 'name full_name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await RoommateConnection.countDocuments();

    res.json({
      connections,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Error fetching roommate connections:', error);
    res.status(500).json({ message: 'Server Error' });
  }
});

// GET /api/admin/email-status - Safe email transport configuration summary (never leaks credentials)
router.get('/email-status', authMiddleware, isAdmin, async (_req, res) => {
  try {
    const emailService = require('../services/emailService');
    res.json(emailService.getEmailStatus());
  } catch (error) {
    res.status(500).json({ message: 'Failed to inspect email transport configuration' });
  }
});

// POST /api/admin/email-test - Dispatch a test StudentHub email to confirm SMTP/Resend delivery
router.post('/email-test', authMiddleware, isAdmin, async (req, res) => {
  try {
    const emailService = require('../services/emailService');
    const recipient = typeof req.body?.recipientEmail === 'string' && req.body.recipientEmail.includes('@')
      ? req.body.recipientEmail.trim().toLowerCase()
      : req.adminUser?.email;
    if (!recipient || !recipient.includes('@')) {
      return res.status(400).json({ message: 'Valid recipient email required' });
    }
    const result = await emailService.sendWelcomeEmail(
      recipient,
      req.adminUser?.full_name || req.adminUser?.username || 'StudentHub Admin'
    );
    res.json({ message: 'Test email dispatched', status: emailService.getEmailStatus(), result });
  } catch (error) {
    res.status(500).json({ message: error?.message || 'Failed to send test email' });
  }
});

module.exports = router;


