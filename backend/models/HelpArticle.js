const mongoose = require('mongoose');

const HELP_CATEGORIES = [
  { id: 'getting_started', label: 'Getting Started' },
  { id: 'account_profile', label: 'Profile & Account' },
  { id: 'learning_workspace', label: 'Learning Workspace' },
  { id: 'communities', label: 'Communities' },
  { id: 'virtual_classrooms', label: 'Virtual Classrooms' },
  { id: 'events_calendar', label: 'Events' },
  { id: 'opportunities_placements', label: 'Opportunities' },
  { id: 'ai_assistant', label: 'AI Assistant' },
  { id: 'privacy_security', label: 'Privacy & Security' },
  { id: 'technical_issues', label: 'Technical Issues' },
];

const VALID_CATEGORY_IDS = HELP_CATEGORIES.map((c) => c.id);

const faqSchema = new mongoose.Schema(
  {
    q: { type: String, required: true, trim: true, maxlength: 300 },
    a: { type: String, required: true, trim: true, maxlength: 1500 },
  },
  { _id: false }
);

const helpArticleSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 140,
      index: true,
    },
    category: {
      type: String,
      enum: VALID_CATEGORY_IDS,
      required: true,
      index: true,
    },
    categoryLabel: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    summary: { type: String, required: true, trim: true, maxlength: 400 },
    body: [{ type: String, trim: true, maxlength: 3000 }],
    faqs: [faqSchema],
    routeHref: { type: String, trim: true, default: '/dashboard', maxlength: 200 },
    relatedSlugs: [{ type: String, trim: true, lowercase: true, maxlength: 140 }],
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'published',
      index: true,
    },
    displayOrder: { type: Number, default: 100 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

helpArticleSchema.index({ status: 1, category: 1, displayOrder: 1 });

const DEFAULT_HELP_ARTICLES = [
  {
    slug: 'getting-started-onboarding',
    category: 'getting_started',
    categoryLabel: 'Getting Started',
    title: 'Getting Started & Personalizing Your Command Center',
    summary: 'Complete or resume your onboarding steps, set learning goals, and customize dashboard widgets.',
    routeHref: '/onboarding',
    relatedSlugs: ['profile-academic-setup', 'learning-workspace-guide'],
    displayOrder: 10,
    status: 'published',
    body: [
      'Use the onboarding wizard at /onboarding to configure your college, department, academic year, semester, skills, and career interests. Every optional step can be skipped and resumed later.',
      'From /settings/preferences you can control dashboard widget visibility, widget ordering, layout density, and quick shortcuts without losing existing module integrations.',
    ],
    faqs: [
      {
        q: 'Can I skip onboarding and update my academic details later?',
        a: 'Yes. You can skip any optional step and update your profile or resume onboarding anytime from Profile Settings or Dashboard.',
      },
      {
        q: 'How do I reset my dashboard widgets to defaults?',
        a: 'Open Settings -> Preferences & Accessibility and click Restore Defaults.',
      },
    ],
  },
  {
    slug: 'profile-academic-setup',
    category: 'account_profile',
    categoryLabel: 'Profile & Account',
    title: 'Managing Your Profile, Academic Details & Email Verification',
    summary: 'Update your academic profile, bio, skills, avatar, and verify your university email.',
    routeHref: '/settings',
    relatedSlugs: ['privacy-security-sessions', 'getting-started-onboarding'],
    displayOrder: 20,
    status: 'published',
    body: [
      'Visit /settings to edit your full name, username, university, department, degree, academic year, semester, section, skills, and areas of interest.',
      'To confirm your university email or review institutional verification status, go to /settings/security. Verified .edu or .ac.in emails qualify for institutional verification.',
    ],
    faqs: [
      {
        q: 'Does filling in my college automatically verify my account?',
        a: 'No. Verification requires either a confirmed institutional email (.edu / .ac.in) or administrative review.',
      },
    ],
  },
  {
    slug: 'learning-workspace-guide',
    category: 'learning_workspace',
    categoryLabel: 'Learning Workspace',
    title: 'Organizing Subjects, Notes, Study Plans & Academic Tasks',
    summary: 'Manage your semester courses, structured notes, study planner, and academic deadlines in one place.',
    routeHref: '/learning',
    relatedSlugs: ['communities-and-spaces', 'ai-assistant-and-vault'],
    displayOrder: 30,
    status: 'published',
    body: [
      'The Learning Workspace (/learning) groups Subjects & Courses (/learning/subjects), Personal Notes (/learning/notes), Saved Resources (/learning/resources), Study Planner (/learning/planner), Academic Tasks (/learning/tasks), and Progress (/learning/progress).',
      'Notes stay private to you by default or can be explicitly shared with active Study Groups you belong to.',
    ],
    faqs: [
      {
        q: 'Are my personal notes visible to everyone?',
        a: 'No. Personal workspace notes remain private to you unless you share them with a specific study group.',
      },
    ],
  },
  {
    slug: 'communities-and-spaces',
    category: 'communities',
    categoryLabel: 'Communities',
    title: 'Joining Communities, Spaces & Q&A Discussions',
    summary: 'Discover subject communities, participate in spaces, and ask questions with accepted answers.',
    routeHref: '/communities',
    relatedSlugs: ['virtual-classrooms-study-rooms', 'privacy-security-sessions'],
    displayOrder: 40,
    status: 'published',
    body: [
      'Browse public or invite-only communities at /communities. Inside each community, spaces organize announcements, general discussions, Q&A threads, resources, and showcases.',
      'Moderators can pin important threads, mark accepted answers on Q&A questions, and review reported posts.',
    ],
    faqs: [
      {
        q: 'Why can I not post inside an Announcements space?',
        a: 'Space posting permissions are configured per community role (such as owner or moderator for official announcements).',
      },
    ],
  },
  {
    slug: 'virtual-classrooms-study-rooms',
    category: 'virtual_classrooms',
    categoryLabel: 'Virtual Classrooms',
    title: 'Hosting or Joining Virtual Classrooms & Live Study Rooms',
    summary: 'Use the pre-join audio/video lobby, whiteboard, shared notes, and waiting room controls.',
    routeHref: '/classrooms',
    relatedSlugs: ['events-and-unified-calendar', 'troubleshooting-account-support'],
    displayOrder: 50,
    status: 'published',
    body: [
      'Join scheduled classrooms at /classrooms or open collaborative peer study rooms at /study-rooms. Check camera and microphone devices in the Pre-Join Lobby before entering.',
      'Inside a room, participants can collaborate on the shared Whiteboard, Markdown notes, polls, Q&A, and Pomodoro timer, and review recaps after sessions end.',
    ],
    faqs: [
      {
        q: 'What if I cannot hear audio or see camera video?',
        a: 'Check browser camera and microphone permissions and confirm your active device is selected in the Pre-Join Lobby.',
      },
    ],
  },
  {
    slug: 'events-and-unified-calendar',
    category: 'events_calendar',
    categoryLabel: 'Events',
    title: 'Discovering Events, QR Check-In & Unified Calendar Sync',
    summary: 'Register for campus events, access QR passes, and export schedules to .ics calendars.',
    routeHref: '/events',
    relatedSlugs: ['virtual-classrooms-study-rooms', 'opportunities-and-placements'],
    displayOrder: 60,
    status: 'published',
    body: [
      'Discover hackathons, workshops, and seminars at /events. Confirmed registrations generate a signed check-in pass accessible from the event page.',
      'View upcoming events, classrooms, study sessions, and personal reminders in Month, Week, Day, or Agenda views at /calendar, with RFC 5545 .ics export.',
    ],
    faqs: [
      {
        q: 'What happens if an event reaches capacity?',
        a: 'If the organizer enabled a waitlist, new registrations join the waitlist and are promoted automatically if a confirmed seat opens.',
      },
    ],
  },
  {
    slug: 'opportunities-and-placements',
    category: 'opportunities_placements',
    categoryLabel: 'Opportunities',
    title: 'Tracking Opportunities, Eligibility & Campus Placement Drives',
    summary: 'Review eligibility criteria, register for campus drives, track rounds, and prepare with ATS tools.',
    routeHref: '/opportunities',
    relatedSlugs: ['ai-assistant-and-vault', 'profile-academic-setup'],
    displayOrder: 70,
    status: 'published',
    body: [
      'Explore internships, full-time roles, and campus placements at /opportunities, and dedicated campus drives at /placement/drives.',
      'Keep your Career Profile (/career/profile) and department/graduation year up to date so eligibility checks reflect accurate academic requirements.',
    ],
    faqs: [
      {
        q: 'Who can view my placement drive application?',
        a: 'Only you (for your own status and disclosed round outcomes) and authorized Placement Administrators.',
      },
    ],
  },
  {
    slug: 'ai-assistant-and-vault',
    category: 'ai_assistant',
    categoryLabel: 'AI Assistant',
    title: 'Using StudentHub AI Tools, Usage Limits & BYO API Keys',
    summary: 'Understand daily AI limits, document/PDF intelligence, and personal key storage.',
    routeHref: '/ai',
    relatedSlugs: ['learning-workspace-guide', 'privacy-security-sessions'],
    displayOrder: 80,
    status: 'published',
    body: [
      'Access contextual study chat, academic and career tools, and private PDF analysis at /ai. Usage enforces per-user daily and burst rate limits.',
      'Where enabled by platform policy, you can optionally store an encrypted personal Gemini or OpenAI-compatible API key under Usage & Settings.',
    ],
    faqs: [
      {
        q: 'Are my personal API keys visible to anyone?',
        a: 'No. Keys are encrypted at rest and only masked suffixes are ever returned.',
      },
    ],
  },
  {
    slug: 'privacy-security-sessions',
    category: 'privacy_security',
    categoryLabel: 'Privacy & Security',
    title: 'Controlling Profile Privacy, Active Sessions & Account Security',
    summary: 'Restrict profile visibility, hide search discoverability, revoke sessions, or deactivate/delete your account.',
    routeHref: '/settings/privacy',
    relatedSlugs: ['profile-academic-setup', 'troubleshooting-account-support'],
    displayOrder: 90,
    status: 'published',
    body: [
      'Use /settings/privacy to control public vs connections-only vs private visibility, search discoverability, department/year display, contact visibility, connections list, activity visibility, and direct message permissions.',
      'Visit /settings/security to change your password, inspect recent login activity, view active device sessions, and revoke individual or all other sessions.',
    ],
    faqs: [
      {
        q: 'What is the difference between deactivating and deleting my account?',
        a: 'Deactivating temporarily disables access until you sign back in and confirm reactivation. Deleting permanently anonymizes your personal identifiers after password verification while preserving shared community thread integrity.',
      },
    ],
  },
  {
    slug: 'troubleshooting-account-support',
    category: 'technical_issues',
    categoryLabel: 'Technical Issues',
    title: 'Troubleshooting Login, Notifications & Submitting Support Requests',
    summary: 'Resolve notification channel issues, check quiet hours, or contact StudentHub Support.',
    routeHref: '/support',
    relatedSlugs: ['privacy-security-sessions', 'getting-started-onboarding'],
    displayOrder: 100,
    status: 'published',
    body: [
      'If notifications are missing, review /settings/notifications to ensure In-App or Email channels, category toggles, and Quiet Hours are configured as intended.',
      'If an issue persists, open a support ticket at /support with clear steps, category, and optional uploaded evidence. You can track replies and reopen eligible resolved tickets.',
    ],
    faqs: [
      {
        q: 'Can I reopen a resolved support ticket?',
        a: 'Yes. Resolved tickets can be reopened from your My Support Tickets panel at /support if your issue recurs (up to 3 reopens).',
      },
    ],
  },
];

const HelpArticle = mongoose.model('HelpArticle', helpArticleSchema);

let seedingPromise = null;
async function ensureDefaultHelpArticlesSeeded() {
  const existingCount = await HelpArticle.estimatedDocumentCount();
  if (existingCount > 0) return;
  if (!seedingPromise) {
    seedingPromise = Promise.all(
      DEFAULT_HELP_ARTICLES.map((art) =>
        HelpArticle.updateOne({ slug: art.slug }, { $setOnInsert: art }, { upsert: true })
      )
    )
      .catch(() => {})
      .finally(() => {
        seedingPromise = null;
      });
  }
  await seedingPromise;
}

module.exports = HelpArticle;
module.exports.HELP_CATEGORIES = HELP_CATEGORIES;
module.exports.VALID_CATEGORY_IDS = VALID_CATEGORY_IDS;
module.exports.DEFAULT_HELP_ARTICLES = DEFAULT_HELP_ARTICLES;
module.exports.ensureDefaultHelpArticlesSeeded = ensureDefaultHelpArticlesSeeded;
