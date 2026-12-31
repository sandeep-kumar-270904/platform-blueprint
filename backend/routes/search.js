const express = require('express');
const router = express.Router();
const College = require('../models/College');
const Event = require('../models/Event');
const auth = require('../middleware/auth');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const Space = require('../models/Space');
const CommunityResource = require('../models/CommunityResource');
const { toIdString, getBlockedIdSet } = require('../services/socialPrivacyService');
const { canAccessSpace } = require('../services/communityPermissionService');
const { getUserScopedContextIds } = require('../services/eventAccessService');

// GET /api/search?q=query
router.get('/', auth.optionalAuth, async (req, res) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (!query) {
      return res.json({
        colleges: [],
        events: [],
        courses: [],
        communities: [],
        spaces: [],
        discussions: [],
        questions: [],
        resources: [],
        opportunities: [],
        placementDrives: [],
        interviewExperiences: [],
        careerResources: [],
        alumniProfiles: [],
        subjects: [],
        workspaceNotes: [],
        academicTasks: [],
        learningGoals: [],
        workspaceResources: [],
      });
    }

    const userId = req.user?.id || null;
    const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(safeQuery, 'i');

    const Course = require('../models/Course');
    const LearningPath = require('../models/LearningPath');
    const Idea = require('../models/Idea');
    const BrainstormSession = require('../models/BrainstormSession');
    const IdeaCircle = require('../models/IdeaCircle');
    const RoomRental = require('../models/RoomRental');
    const User = require('../models/User');
    const CommunityPost = require('../models/CommunityPost');
    const RepairProvider = require('../models/RepairProvider');
    const RoommateProfile = require('../models/RoommateProfile');
    const RoommateGroup = require('../models/RoommateGroup');
    const Job = require('../models/Job');
    const PlacementDrive = require('../models/PlacementDrive');
    const InterviewExperience = require('../models/InterviewExperience');
    const PlacementResource = require('../models/PlacementResource');
    const AlumniProfile = require('../models/AlumniProfile');
    const Subject = require('../models/Subject');
    const WorkspaceNote = require('../models/WorkspaceNote');
    const AcademicTask = require('../models/AcademicTask');
    const StudyGoal = require('../models/StudyGoal');
    const WorkspaceResource = require('../models/WorkspaceResource');
    const StudyGroup = require('../models/StudyGroup');

    // Determine user's active community memberships & blocked users for permission-aware search
    let myMemberships = [];
    let blockedIds = new Set();
    if (userId) {
      const [mems, me] = await Promise.all([
        CommunityMembership.find({ user: userId, status: 'active' }).lean(),
        User.findById(userId).select('blocked_users blockedUsers').lean()
      ]);
      myMemberships = mems;
      blockedIds = getBlockedIdSet(me);
    }
    const activeMembershipMap = new Map(myMemberships.map((m) => [toIdString(m.community), m]));
    const activeCommunityIds = myMemberships.map((m) => m.community);

    // Search communities (public OR active member)
    const matchedCommunities = await Community.find({
      $and: [
        {
          $or: [
            { visibility: 'public' },
            ...(activeCommunityIds.length ? [{ _id: { $in: activeCommunityIds } }] : [])
          ]
        },
        {
          $or: [
            { name: regex },
            { description: regex },
            { category: regex },
            { subject: regex },
            { tags: regex }
          ]
        }
      ]
    })
      .select('name slug description category visibility memberCount spaceCount coverImage icon owner')
      .limit(8)
      .lean();

    // Load accessible spaces across public + member communities for permission-aware Space/Discussion/Resource search
    const publicCommIds = (
      await Community.find({ visibility: 'public' }).select('_id owner').lean()
    ).map((c) => c._id);
    const searchableCommIds = [...new Set([...publicCommIds, ...activeCommunityIds].map(String))];

    const candidateCommunities = searchableCommIds.length
      ? await Community.find({ _id: { $in: searchableCommIds } }).select('_id visibility owner name slug').lean()
      : [];
    const commMap = new Map(candidateCommunities.map((c) => [toIdString(c._id), c]));

    const candidateSpaces = searchableCommIds.length
      ? await Space.find({ community: { $in: searchableCommIds }, isArchived: false }).lean()
      : [];
    const accessibleSpaces = candidateSpaces.filter((sp) => {
      const comm = commMap.get(toIdString(sp.community));
      const mem = activeMembershipMap.get(toIdString(sp.community)) || null;
      return canAccessSpace(sp, comm, mem, userId);
    });
    const accessibleSpaceIds = accessibleSpaces.map((s) => s._id);
    const matchedSpaces = accessibleSpaces
      .filter((sp) => regex.test(sp.name) || regex.test(sp.description || ''))
      .slice(0, 6)
      .map((sp) => ({
        ...sp,
        communityInfo: commMap.get(toIdString(sp.community)) || null
      }));

    const eventVisibilityOr = userId
      ? await (async () => {
          const ctx = await getUserScopedContextIds(userId);
          return [
            { visibility: { $in: ['public', 'college', null] } },
            { visibility: { $exists: false } },
            { hostedBy: userId },
            { coOrganizers: userId },
            ...(ctx.registeredEventIds.length ? [{ _id: { $in: ctx.registeredEventIds } }] : []),
            ...(ctx.communityIds.length ? [{ visibility: 'community', communityId: { $in: ctx.communityIds } }] : []),
            ...(ctx.groupIds.length ? [{ visibility: 'group', studyGroupId: { $in: ctx.groupIds } }] : []),
          ];
        })()
      : [
          { visibility: { $in: ['public', 'college', null] } },
          { visibility: { $exists: false } },
        ];

    const [
      colleges,
      events,
      courses,
      paths,
      ideas,
      brainstorms,
      ideaCircles,
      users,
      posts,
      questions,
      communityResources,
      matchedTags,
      providers,
      roommateProfiles,
      roommateGroups,
      roomRentals,
      opportunities,
      placementDrives,
      interviewExperiences,
      careerResources,
      alumniProfiles,
      subjects,
      workspaceNotes,
      academicTasks,
      learningGoals,
      workspaceResources
    ] = await Promise.all([
      College.find({
        $or: [
          { name: regex },
          { 'location.city': regex },
          { 'location.state': regex }
        ]
      })
      .select('name location imageUrl rating type')
      .limit(5),

      Event.find({
        status: 'approved',
        draft: { $ne: true },
        lifecycleStatus: { $ne: 'cancelled' },
        $and: [
          { $or: eventVisibilityOr },
          {
            $or: [
              { title: regex },
              { description: regex },
              { tags: regex },
              { eventType: regex },
              { venue: regex },
              { hostName: regex },
            ],
          },
        ],
      })
      .populate('hostCollegeId', 'name')
      .populate('communityId', 'name slug')
      .limit(8),

      Course.find({
        $or: [
          { title: regex },
          { tags: regex },
          { category: regex },
          { provider: regex }
        ]
      })
      .select('title provider thumbnailImage category level')
      .limit(5),

      LearningPath.find({
        $or: [
          { title: regex },
          { category: regex }
        ]
      })
      .select('title thumbnailImage category level')
      .limit(3),

      Idea.find({
        is_public: true,
        $or: [
          { title: regex },
          { description: regex },
          { category: regex }
        ]
      })
      .select('title description category status upvoteCount commentCount')
      .limit(5),

      BrainstormSession.find({
        status: 'open',
        $or: [
          { title: regex },
          { description: regex },
          { category: regex }
        ]
      })
      .select('title description category status')
      .limit(5),

      IdeaCircle.find({
        isPrivate: false,
        $or: [
          { name: regex },
          { description: regex },
          { category: regex }
        ]
      })
      .select('name description category isPrivate')
      .limit(5),

      User.find({
        banned: { $ne: true },
        deletedAt: null,
        deactivatedAt: null,
        'privacySettings.profileVisibility': { $ne: 'private' },
        'privacySettings.searchable': { $ne: false },
        ...(blockedIds.size > 0 ? { _id: { $nin: Array.from(blockedIds) } } : {}),
        $or: [
          { username: regex },
          { full_name: regex },
          { university: regex },
          { department: regex }
        ]
      })
      .select('username full_name avatar_url role university department privacySettings')
      .limit(6)
      .lean()
      .then((rows) =>
        rows.map((u) => ({
          _id: u._id,
          username: u.username,
          full_name: u.full_name,
          avatar_url: u.avatar_url,
          role: u.role,
          university: u.university,
          department: u.privacySettings?.showDepartmentYear === false ? '' : u.department,
        }))
      ),

      // Permission-aware community + public posts
      CommunityPost.find({
        status: { $nin: ['hidden', 'deleted', 'pending_review'] },
        $and: [
          {
            $or: [
              { communityId: null, privacy: 'public' },
              ...(accessibleSpaceIds.length ? [{ spaceId: { $in: accessibleSpaceIds } }] : [])
            ]
          },
          {
            $or: [
              { title: regex },
              { content: regex },
              { tags: regex }
            ]
          }
        ]
      })
      .select('title content tags postType like_count comment_count user_id communityId spaceId createdAt isAnswered')
      .populate('user_id', 'full_name username avatar_url')
      .populate('communityId', 'name slug')
      .populate('spaceId', 'name slug')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),

      // Dedicated Q&A Questions search
      CommunityPost.find({
        status: { $nin: ['hidden', 'deleted', 'pending_review'] },
        postType: 'question',
        $and: [
          {
            $or: [
              { communityId: null, privacy: 'public' },
              ...(accessibleSpaceIds.length ? [{ spaceId: { $in: accessibleSpaceIds } }] : [])
            ]
          },
          {
            $or: [
              { title: regex },
              { content: regex },
              { tags: regex }
            ]
          }
        ]
      })
      .select('title content tags comment_count isAnswered user_id communityId spaceId createdAt')
      .populate('user_id', 'full_name username avatar_url')
      .populate('communityId', 'name slug')
      .sort({ isAnswered: 1, createdAt: -1 })
      .limit(6)
      .lean(),

      // Permission-aware Community Resources
      searchableCommIds.length
        ? CommunityResource.find({
            community: { $in: searchableCommIds },
            status: 'active',
            $or: [
              { space: null },
              ...(accessibleSpaceIds.length ? [{ space: { $in: accessibleSpaceIds } }] : [])
            ],
            $and: [
              {
                $or: [{ title: regex }, { description: regex }, { category: regex }, { tags: regex }]
              }
            ]
          })
            .populate('community', 'name slug')
            .populate('space', 'name')
            .limit(6)
            .lean()
        : Promise.resolve([]),

      CommunityPost.distinct('tags', { tags: regex, status: { $nin: ['hidden', 'deleted', 'pending_review'] } }),

      RepairProvider.find({
        isActive: true,
        $or: [
          { name: regex },
          { category: regex },
          { 'services.name': regex }
        ]
      })
      .select('name category imageUrl location rating')
      .limit(5),

      RoommateProfile.find({
        status: 'active',
        isPaused: false,
        isHidden: false
      })
      .populate({
        path: 'user',
        match: { banned: { $ne: true }, deletedAt: null, $or: [{ name: regex }, { full_name: regex }] },
        select: 'name full_name avatar_url profilePicture'
      })
      .limit(10),

      RoommateGroup.find({
        status: 'open',
        $or: [
          { name: regex },
          { description: regex }
        ]
      })
      .select('name description targetSize status')
      .limit(5),

      RoomRental.find({
        status: 'Available',
        verificationStatus: { $ne: 'Rejected' },
        $or: [
          { title: regex },
          { description: regex },
          { location: regex }
        ]
      })
      .populate('lister', 'name full_name avatar_url profilePicture')
      .select('title rent location roomType')
      .limit(5),

      Job.find({
        status: 'published',
        $or: [
          { title: regex },
          { 'company.name': regex },
          { skills: regex },
          { location: regex },
          { description: regex }
        ]
      })
      .select('title company location workMode jobType applicationDeadline verification')
      .limit(8)
      .lean(),

      PlacementDrive.find({
        status: { $in: ['open', 'in_progress'] },
        $or: [
          { company: regex },
          { role: regex },
          { description: regex }
        ]
      })
      .select('company role location applicationDeadline status')
      .limit(6)
      .lean(),

      InterviewExperience.find({
        status: 'approved',
        $or: [
          { companyName: regex },
          { role: regex },
          { title: regex },
          { topicsCovered: regex }
        ]
      })
      .select('companyName role recruitmentType title outcome isAnonymous createdAt')
      .limit(6)
      .lean(),

      PlacementResource.find({
        isPublic: true,
        $or: [
          { title: regex },
          { description: regex },
          { category: regex }
        ]
      })
      .select('title category description fileUrl createdAt')
      .limit(6)
      .lean(),

      AlumniProfile.find({
        verificationStatus: 'verified',
        visibility: userId ? { $in: ['public', 'students-only'] } : 'public',
        $or: [
          { currentCompany: regex },
          { currentRole: regex },
          { skills: regex },
          { areasOfExpertise: regex }
        ]
      })
      .populate('userId', 'full_name username avatar_url')
      .select('currentCompany currentRole graduationYear branch willingness skills visibility')
      .limit(6)
      .lean(),

      // Phase 6: Strict owner-scoped private learning workspace search
      userId
        ? Subject.find({
            userId,
            isArchived: false,
            $or: [{ name: regex }, { code: regex }, { description: regex }, { semester: regex }]
          })
            .select('name code semester courseType topics')
            .limit(6)
            .lean()
        : Promise.resolve([]),

      userId
        ? (async () => {
            const activeGroups = await StudyGroup.find({
              memberships: { $elemMatch: { user: userId, status: 'active' } }
            })
              .select('_id')
              .lean();
            const groupIds = activeGroups.map((g) => g._id);
            return WorkspaceNote.find({
              isArchived: false,
              $and: [
                {
                  $or: [
                    { ownerId: userId },
                    ...(groupIds.length ? [{ 'sharedWithGroups.groupId': { $in: groupIds } }] : [])
                  ]
                },
                {
                  $or: [{ title: regex }, { plainText: regex }, { tags: regex }, { folder: regex }]
                }
              ]
            })
              .select('title folder collectionName tags ownerId updatedAt isPinned')
              .limit(6)
              .lean();
          })()
        : Promise.resolve([]),

      userId
        ? AcademicTask.find({
            userId,
            isArchived: false,
            $or: [{ title: regex }, { description: regex }]
          })
            .select('title taskType priority status dueAt sourceLabel')
            .limit(6)
            .lean()
        : Promise.resolve([]),

      userId
        ? StudyGoal.find({
            userId,
            status: { $ne: 'archived' },
            $or: [{ title: regex }, { description: regex }]
          })
            .select('title planPeriod status targetDate priority')
            .limit(6)
            .lean()
        : Promise.resolve([]),

      userId
        ? WorkspaceResource.find({
            userId,
            $or: [{ title: regex }, { description: regex }, { tags: regex }, { collectionName: regex }]
          })
            .select('title resourceType url collectionName isBookmarked')
            .limit(6)
            .lean()
        : Promise.resolve([])
    ]);

    const filteredProfiles = roommateProfiles
      .filter((p) => p.user != null)
      .slice(0, 5)
      .map((p) => ({
        _id: p._id,
        bio: p.bio,
        budgetRange: p.budgetRange,
        user: p.user
      }));

    const combinedCourses = [
      ...courses.map((c) => ({ ...c.toObject(), searchType: 'course' })),
      ...paths.map((p) => ({ ...p.toObject(), searchType: 'path' }))
    ];

    res.json({
      colleges,
      events,
      courses: combinedCourses,
      ideas,
      brainstorms,
      ideaCircles,
      users,
      posts,
      discussions: posts,
      questions,
      communities: matchedCommunities,
      spaces: matchedSpaces,
      resources: communityResources,
      tags: matchedTags.slice(0, 5),
      providers,
      roommateProfiles: filteredProfiles,
      roommateGroups,
      roomRentals,
      opportunities,
      placementDrives,
      interviewExperiences: interviewExperiences.map((e) => ({
        ...e,
        userSubmittedLabel: true
      })),
      careerResources,
      alumniProfiles,
      subjects,
      workspaceNotes,
      academicTasks,
      learningGoals,
      workspaceResources
    });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ message: 'Server error during search' });
  }
});

module.exports = router;
