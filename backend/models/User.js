const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true
  },
  username: {
    type: String,
    unique: true,
    sparse: true
  },
  password: {
    type: String,
    required: function() {
      // password is only required if authProvider is 'local'
      return !this.authProvider || this.authProvider === 'local';
    }
  },
  googleId: { type: String, default: null },
  githubId: { type: String, default: null },
  linkedinId: { type: String, default: null },
  authProvider: { type: String, default: 'local' },
  refreshToken: { type: String, default: null },
  
  // -----------------------------------------
  // Locale Preferences
  // -----------------------------------------
  locale: { type: String, enum: ['en', 'te'], default: 'en' },
  
  // -----------------------------------------
  // Community Moderation & Privacy
  // -----------------------------------------
  muted_users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  blocked_users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  muted_posts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost' }],
  clubs: [{ type: String }],
  community_muted: { type: Boolean, default: false },
  community_suspended: { type: Boolean, default: false },
  community_verified: { type: Boolean, default: false },
  
  // -----------------------------------------
  // Security & Settings
  consent: {
    accepted_at: { type: Date },
    terms_version: { type: String },
    ip_address: { type: String }
  },
  knownDevices: [{
    hash: String,
    os: String,
    browser: String,
    region: String,
    last_seen: Date
  }],
  pendingLinkProvider: {
    provider: String,
    id: String,
    expiresAt: Date
  },
  pendingEmail: { type: String, default: null },
  emailChangeToken: { type: String, default: null },
  failedLoginAttempts: { type: Number, default: 0 },
  lockUntil: { type: Date, default: null },

  resetPasswordToken: { type: String, default: null },
  resetPasswordExpires: { type: Date, default: null },
  isEmailVerified: { type: Boolean, default: false },
  emailVerificationToken: { type: String, default: null },

  full_name: {
    type: String
  },
  bio: {
    type: String
  },
  location: {
    type: String
  },
  university: {
    type: String
  },
  graduation_year: {
    type: Number
  },
  degree: {
    type: String
  },
  department: {
    type: String,
    trim: true,
    default: ''
  },
  avatar_url: {
    type: String
  },
  lastActiveAt: {
    type: Date,
    default: Date.now
  },
  privacySettings: {
    profileVisibility: {
      type: String,
      enum: ['public', 'connections', 'private'],
      default: 'public'
    },
    searchable: { type: Boolean, default: true },
    showDepartmentYear: { type: Boolean, default: true },
    showConnections: { type: Boolean, default: true },
    showActivity: { type: Boolean, default: true },
    showOnlineStatus: { type: Boolean, default: true },
    showContactInfo: { type: Boolean, default: false },
    showLearningProgress: { type: Boolean, default: true },
    showSharedResources: { type: Boolean, default: true },
    showCommunityMemberships: { type: Boolean, default: true },
    showSkillsProfile: { type: Boolean, default: true },
    allowProductAnalytics: { type: Boolean, default: true },
    allowMessagesFrom: {
      type: String,
      enum: ['everyone', 'connections', 'none'],
      default: 'everyone'
    }
  },
  learningStreak: {
    current: { type: Number, default: 0 },
    longest: { type: Number, default: 0 },
    lastActiveDate: { type: Date, default: null }
  },
  quizStreak: {
    current: { type: Number, default: 0 },
    longest: { type: Number, default: 0 },
    lastActivityDate: { type: Date, default: null }
  },
  newsStreak: {
    current: { type: Number, default: 0 },
    longest: { type: Number, default: 0 },
    lastActiveDate: { type: Date, default: null }
  },
  hasCompletedNewsOnboarding: {
    type: Boolean,
    default: false
  },
  hasCompletedOnboarding: {
    type: Boolean,
    default: false
  },
  onboardingProgress: {
    currentStep: { type: Number, default: 0, min: 0 },
    completedSteps: [{ type: String, trim: true }],
    skippedSteps: [{ type: String, trim: true }],
    dismissedBanner: { type: Boolean, default: false },
    lastSavedAt: { type: Date, default: null }
  },
  onboardingPreferences: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  dashboardPreferences: {
    layout: { type: String, enum: ['balanced', 'compact', 'focus'], default: 'balanced' },
    widgetVisibility: {
      onboardingPrompt: { type: Boolean, default: true },
      statsOverview: { type: Boolean, default: true },
      peopleSuggestions: { type: Boolean, default: true },
      scheduleCalendar: { type: Boolean, default: true },
      recentActivity: { type: Boolean, default: true },
      learningSummary: { type: Boolean, default: true },
      careerSummary: { type: Boolean, default: true },
      aiQuickWidget: { type: Boolean, default: true },
      supportUpdates: { type: Boolean, default: true }
    },
    widgetOrder: {
      type: [String],
      default: ['statsOverview', 'scheduleCalendar', 'learningSummary', 'careerSummary', 'peopleSuggestions', 'recentActivity']
    },
    quickShortcuts: {
      type: [String],
      default: ['learning', 'communities', 'classrooms', 'events', 'opportunities', 'ai']
    },
    preferredSubjects: [{ type: String, trim: true }],
    opportunityInterests: [{ type: String, trim: true }],
    communityInterests: [{ type: String, trim: true }]
  },
  userPreferences: {
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    timezone: { type: String, trim: true, default: 'UTC' },
    dateFormat: { type: String, enum: ['MMM d, yyyy', 'dd/MM/yyyy', 'yyyy-MM-dd'], default: 'MMM d, yyyy' },
    timeFormat: { type: String, enum: ['12h', '24h'], default: '12h' },
    reducedMotion: { type: String, enum: ['system', 'reduce', 'no-preference'], default: 'system' },
    fontSize: { type: String, enum: ['default', 'large'], default: 'default' },
    highContrast: { type: Boolean, default: false }
  },
  badges: [{
    badgeId: String,
    earnedAt: { type: Date, default: Date.now }
  }],
  totalQuizPoints: { type: Number, default: 0 },
  blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  interestTags: [{ type: String, trim: true }],
  nonTechnicalSkills: [{ type: String, trim: true }],
  preferredTechnologies: [{ type: String, trim: true }],
  careerInterests: [{ type: String, trim: true }],
  domainsOfInterest: [{ type: String, trim: true }],
  skillsProfilePublic: {
    type: Boolean,
    default: false
  },
  skills: [{
    skillName: { type: String, required: true },
    sourceCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }]
  }],
  verifiedSkills: [{
    skill: { type: String, required: true },
    score: { type: Number },
    verifiedAt: { type: Date, default: Date.now }
  }],
  videoIntroUrl: { type: String },
  videoIntroUploadedAt: { type: Date },
  institutionVerified: { type: Boolean, default: false },
  institutionVerifiedAt: { type: Date },
  lastAnnualReflection: { type: Date }, // Phase 12
  institutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution' },
  role: {
    type: String,
    enum: ['user', 'student', 'recruiter', 'admin'],
    default: 'user'
  },
  can_host_classrooms: {
    type: Boolean,
    default: true
  },
  is_verified_host: { type: Boolean, default: false },
  host_verification_status: { 
    type: String, 
    enum: ['unverified', 'pending', 'verified', 'rejected'], 
    default: 'unverified' 
  },
  host_verification_proof: { type: String, default: null },
  gamification_badges: [{
    badge_id: String,
    name: String,
    earned_at: { type: Date, default: Date.now }
  }],
  communityTitle: { type: String, default: null }, // e.g. 'NSS President', 'Club Lead'
  adminRole: {
    type: String,
    enum: ['super', 'moderator', null],
    default: null
  },
  governanceRole: {
    type: String,
    enum: [
      'student',
      'super_admin',
      'platform_admin',
      'college_admin',
      'department_admin',
      'placement_admin',
      'content_moderator',
      'community_moderator',
      'event_manager',
      'support_staff',
    ],
    default: 'student'
  },
  customPermissions: [{ type: String, trim: true }],
  academicYear: { type: String, trim: true, default: '' },
  semester: { type: String, trim: true, default: '' },
  section: { type: String, trim: true, default: '' },
  batch: { type: String, trim: true, default: '' },
  registrationNumber: { type: String, trim: true, default: '' },
  deactivatedAt: { type: Date, default: null },
  deactivationReason: { type: String, trim: true, default: '' },
  suspendedAt: { type: Date, default: null },
  suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  suspensionReason: { type: String, trim: true, default: '' },
  accountVerifiedAt: { type: Date, default: null },
  accountVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  recruiterProfile: {
    companyName: { type: String },
    companyWebsite: { type: String },
    companyLogoUrl: { type: String },
    verificationStatus: { 
      type: String, 
      enum: ['unverified', 'pending', 'verified', 'rejected'], 
      default: 'unverified' 
    },
    verificationDocUrl: { type: String },
    verifiedAt: { type: Date },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: { type: String }
  },
  banned: { type: Boolean, default: false },
  quizBanned: { type: Boolean, default: false },
  teamHuntBanned: { type: Boolean, default: false },
  bannedAt: { type: Date },
  banReason: { type: String },
  savedColleges: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'College' 
  }],
  feeReminders: [{
    collegeId: { type: mongoose.Schema.Types.ObjectId, ref: 'College' },
    note: { type: String }
  }],
  subscribedQuizzes: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Quiz' 
  }],
  viewedColleges: [{
    collegeId: { type: mongoose.Schema.Types.ObjectId, ref: 'College' },
    viewedAt: { type: Date, default: Date.now }
  }],
  savedScholarships: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Scholarship'
  }],
  savedRoomRentals: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RoomRental'
  }],
  bookmarked_notes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Note'
  }],
  savedJobs: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job'
  }],
  savedHostels: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hostel'
  }],
  savedRoommates: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RoommateProfile'
  }],
  created_at: {
    type: Date,
    default: Date.now
  },
  deletedAt: {
    type: Date,
    default: null
  },
  deletionRequestStatus: {
    type: String,
    enum: ['none', 'pending', 'cancelled', 'completed'],
    default: 'none',
    index: true
  },
  deletionRequestedAt: { type: Date, default: null },
  deletionScheduledFor: { type: Date, default: null },
  deletionRequestReason: { type: String, trim: true, maxlength: 500, default: '' },
  deletionProcessedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  deletionProcessedAt: { type: Date, default: null },
  careerVisibility: {
    openToWork: { type: Boolean, default: false },
    visibleToRecruiters: { type: Boolean, default: false },
    visiblePreferredRoles: [{ type: String }],
    visiblePreferredLocations: [{ type: String }],
    expectedCTC: {
      min: { type: Number },
      max: { type: Number },
      currency: { type: String, default: 'INR' }
    },
    noticePeriod: { type: String },
    profileLastUpdatedForVisibility: { type: Date },
    profileViewCount: { type: Number, default: 0 },
    profileViewers: [{
      recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      viewedAt: { type: Date, default: Date.now }
    }],
    searchKeywords: [{ type: String }]
  },
  careerGoal: {
    targetRole: { type: String },
    targetRoleId: { type: mongoose.Schema.Types.ObjectId, ref: 'CareerRole' }, // Reference for deterministic pathing
    targetSkills: [{ type: String }]
  },
  defaultApplicationProfile: {
    resumeUrl: { type: String },
    defaultCoverLetter: { type: String }
  },
  resumeBackupSettings: {
    interval: { type: String, enum: ['none', 'monthly', 'quarterly'], default: 'none' },
    lastBackupAt: { type: Date, default: null }
  },
  notificationPreferences: {
    question_answered: { type: Boolean, default: true },
    review_upvoted: { type: Boolean, default: true },
    answer_upvoted: { type: Boolean, default: true },
    event_reminder: { type: Boolean, default: true },
    event_approved: { type: Boolean, default: true },
    event_rejected: { type: Boolean, default: true },
    event_cancelled_or_changed: { type: Boolean, default: true },
    waitlist_promoted: { type: Boolean, default: true },
    course_reminder: { type: Boolean, default: true },
    course_streak_milestone: { type: Boolean, default: true },
    roomRentals_booking: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' },
    roomRentals_inquiry: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' },
    roomRentals_priceDrop: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' },
    roomRentals_message: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' },
    applicationUpdates: { 
      inApp: { type: Boolean, default: true }, 
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    newApplicants: { 
      inApp: { type: Boolean, default: true }, 
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    scholarships: {
      deadline_reminders: { type: Boolean, default: true },
      weekly_digest: { type: Boolean, default: true },
      recommendation_updates: { type: Boolean, default: true },
      review_outcomes: { type: Boolean, default: true },
      compliance_reminders: { type: Boolean, default: true },
      award_updates: { type: Boolean, default: true }
    },
    accountVerification: { 
      inApp: { type: Boolean, default: true }, 
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    deadlines: { 
      inApp: { type: Boolean, default: true }, 
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    profileViews: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    companyUpdates: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    jobAlerts: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    liveSessionReminders: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    liveSessionResults: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    quizModeration: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    quizChallenges: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    quizTournaments: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    classQuizzes: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    aiQuestionsReview: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    leaderboardActivity: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    mentorUpdates: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    subscriptions: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    communityForums: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    cohorts: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    learningPaths: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    innovationHub: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    roommateConnections: {
      new_requests: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' },
      accepted: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' },
      declined: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' },
      disconnected: { type: String, enum: ['instant', 'digest', 'off'], default: 'instant' }
    }
  },
  newsPreferences: {
    followedCategories: [{ type: String }],
    followedTags: [{ type: String }],
    preferredSources: [{ type: String }],
    mutedSources: [{ type: String }],
    mutedTags: [{ type: String }],
    digestFrequency: { type: String, enum: ['daily', 'weekly', 'off'], default: 'off' },
    followedAuthors: [{ type: String }]
  },
  
  // Referrals, Pilot & Campus Ambassador Attribution
  referralCode: { type: String, unique: true, sparse: true },
  referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  referredAt: { type: Date, default: null },
  walletCredit: { type: Number, default: 0 },
  pilotCohort: { type: String, trim: true, default: '' },
  isPilotParticipant: { type: Boolean, default: false },
  ambassadorStatus: {
    type: String,
    enum: ['none', 'pending', 'approved', 'paused'],
    default: 'none',
    index: true,
  },
  ambassadorInstitutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', default: null },
  ambassadorMotivation: { type: String, trim: true, maxlength: 600, default: '' },
  ambassadorAppliedAt: { type: Date, default: null },
  ambassadorApprovedAt: { type: Date, default: null },
  ambassadorApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  
  webPushSubscriptions: [{
    endpoint: String,
    keys: {
      p256dh: String,
      auth: String
    }
  }],

  // Subscriptions
  subscriptionTier: { type: String, enum: ['free', 'plus', 'pro'], default: 'free' },

  // Phase 11: Scholarship Submissions
  scholarshipSubmissionStats: {
    approvedCount: { type: Number, default: 0 },
    rejectedCount: { type: Number, default: 0 },
    spotCheckEligible: { type: Boolean, default: false }
  },
  
  // Phase 14: Skill Swap Trust
  skillSwapNoShowCount: { type: Number, default: 0 },
  skillSwapTrustFlag: { type: String, enum: ['none', 'warned', 'restricted'], default: 'none' },

  // Creators Zone Phase 4: Follow/Unfollow
  creatorFollowers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  creatorFollowing: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  mutedCreators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
});

UserSchema.index({ deletedAt: 1, created_at: -1 });
UserSchema.index({ deletedAt: 1, banned: 1, lastActiveAt: -1 });
UserSchema.index({ deletedAt: 1, department: 1 });
UserSchema.index({ institutionId: 1, deletedAt: 1 });

// Query helper for privacy
UserSchema.query.visibleCandidates = function() {
  return this.where({ 'careerVisibility.visibleToRecruiters': true });
};

module.exports = mongoose.model('User', UserSchema);
