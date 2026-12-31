const express = require('express');
const mongoose = require('mongoose');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const SupportTicket = require('../models/SupportTicket');
const HelpArticleFeedback = require('../models/HelpArticleFeedback');
const notificationService = require('../services/notificationService');

const ticketLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: 'Too many support requests submitted recently. Please wait before opening another ticket.' },
});

function isSafeHttpOrRelativeUrl(val) {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed.slice(0, 500);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    return '';
  }
  return '';
}

const HELP_ARTICLES = [
  {
    slug: 'getting-started-onboarding',
    category: 'getting_started',
    categoryLabel: 'Getting Started',
    title: 'Getting Started & Personalizing Your Command Center',
    summary: 'Complete or resume your onboarding steps, set learning goals, and customize dashboard widgets.',
    routeHref: '/onboarding',
    relatedSlugs: ['profile-academic-setup', 'learning-workspace-guide'],
    body: [
      'Use the onboarding wizard at /onboarding to configure your college, department, academic year, semester, skills, and career interests. Every optional step can be skipped and resumed later.',
      'From /settings/preferences you can control dashboard widget visibility, widget ordering, layout density, and quick shortcuts without losing existing module integrations.',
    ],
    faqs: [
      { q: 'Can I skip onboarding and update my academic details later?', a: 'Yes. You can skip any optional step and update your profile or resume onboarding anytime from Profile Settings or Dashboard.' },
      { q: 'How do I reset my dashboard widgets to defaults?', a: 'Open Settings -> Dashboard & Preferences and click Restore Defaults.' },
    ],
  },
  {
    slug: 'profile-academic-setup',
    category: 'account_profile',
    categoryLabel: 'Account & Profile',
    title: 'Managing Your Profile, Academic Details & Email Verification',
    summary: 'Update your academic profile, bio, skills, avatar, and verify your university email.',
    routeHref: '/settings',
    relatedSlugs: ['privacy-security-sessions', 'getting-started-onboarding'],
    body: [
      'Visit /settings to edit your full name, username, university, department, degree, academic year, semester, section, skills, and areas of interest.',
      'To confirm your university email or request institutional verification, go to /settings/account. Accounts with verified .edu or .ac.in emails qualify for institutional verification.',
    ],
    faqs: [
      { q: 'Does filling in my college automatically verify my account?', a: 'No. Verification requires either a confirmed institutional email (.edu / .ac.in) or administrative review of submitted documentation.' },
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
    body: [
      'The Learning Workspace (/learning) groups Subjects & Courses (/learning/subjects), Personal Notes (/learning/notes), Saved Resources (/learning/resources), Study Planner (/learning/planner), Academic Tasks (/learning/tasks), and Progress (/learning/progress).',
      'Notes can stay private or be explicitly shared with active Study Groups you belong to.',
    ],
    faqs: [
      { q: 'Are my personal notes visible to everyone?', a: 'No. Personal workspace notes remain private to you unless you share them with a specific study group.' },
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
    body: [
      'Browse public or invite-only communities at /communities. Inside each community, spaces organize announcements, general discussions, Q&A threads, resources, and showcases.',
      'Moderators can pin important threads, mark accepted answers on Q&A questions, and review reported posts.',
    ],
    faqs: [
      { q: 'Why can I not post inside an Announcements space?', a: 'Space posting permissions are configured per community role (such as owner or moderator for official announcements).' },
    ],
  },
  {
    slug: 'virtual-classrooms-study-rooms',
    category: 'virtual_classrooms',
    categoryLabel: 'Virtual Classrooms',
    title: 'Hosting or Joining Virtual Classrooms & Live Study Rooms',
    summary: 'Use the pre-join audio/video lobby, whiteboard, shared notes, and waiting room controls.',
    routeHref: '/classrooms',
    relatedSlugs: ['events-and-unified-calendar', 'technical-issues-guide'],
    body: [
      'Join live scheduled sessions at /classrooms or open collaborative peer study rooms at /study-rooms. Check camera and microphone devices in the Pre-Join Lobby before entering.',
      'Inside a room, participants can collaborate on the shared HTML5 Whiteboard, Markdown notes, polls, Q&A, and Pomodoro timer, and review recaps after sessions end.',
    ],
    faqs: [
      { q: 'What if I cannot hear audio or see camera video?', a: 'Check browser camera/microphone permissions and ensure your active device is selected in the Pre-Join Lobby.' },
    ],
  },
  {
    slug: 'events-and-unified-calendar',
    category: 'events_calendar',
    categoryLabel: 'Events & Calendar',
    title: 'Discovering Events, QR Check-In & Unified Calendar Sync',
    summary: 'Register for campus events, access QR passes, and export schedules to .ics calendars.',
    routeHref: '/events',
    relatedSlugs: ['virtual-classrooms-study-rooms', 'opportunities-and-placements'],
    body: [
      'Discover hackathons, workshops, and seminars at /events. Confirmed registrations generate a signed check-in pass accessible from the event page.',
      'View all upcoming events, classrooms, study sessions, and personal reminders in Month, Week, Day, or Agenda views at /calendar, with RFC 5545 .ics export.',
    ],
    faqs: [
      { q: 'What happens if an event reaches capacity?', a: 'If the organizer enabled a waitlist, new registrations join the waitlist and are promoted automatically if a confirmed seat opens.' },
    ],
  },
  {
    slug: 'opportunities-and-placements',
    category: 'opportunities_placements',
    categoryLabel: 'Opportunities & Placements',
    title: 'Tracking Opportunities, Eligibility & Campus Placement Drives',
    summary: 'Review eligibility criteria, register for campus drives, track rounds, and prepare with ATS tools.',
    routeHref: '/opportunities',
    relatedSlugs: ['ai-assistant-and-vault', 'profile-academic-setup'],
    body: [
      'Explore internships, full-time roles, and campus placements at /opportunities, and dedicated campus drives at /placement/drives.',
      'Keep your Career Profile (/career/profile) and department/graduation year up to date so eligibility checks reflect accurate academic requirements.',
    ],
    faqs: [
      { q: 'Who can view my placement drive application?', a: 'Only you (for your own status and disclosed round outcomes) and authorized Placement Administrators.' },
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
    body: [
      'Access contextual study chat, 14+ academic and career tools, and private PDF analysis at /ai. Usage enforces per-user daily and burst rate limits.',
      'Where enabled by platform policy, you can optionally store an encrypted personal Gemini or OpenAI-compatible API key under Usage & Settings.',
    ],
    faqs: [
      { q: 'Are my personal API keys visible to anyone?', a: 'No. Keys are encrypted at rest with AES-256-GCM and only masked suffixes are ever returned.' },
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
    body: [
      'Use /settings/privacy to control public vs connections-only vs private visibility, search discoverability, department/year display, contact visibility, connections list, activity visibility, and direct message permissions.',
      'Visit /settings/security to change your password, inspect recent login activity, view active device sessions, and revoke individual or all other sessions.',
    ],
    faqs: [
      { q: 'What is the difference between deactivating and deleting my account?', a: 'Deactivating temporarily disables access until you sign back in and confirm reactivation. Deleting permanently anonymizes your PII after password verification while preserving shared community thread integrity.' },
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
    body: [
      'If notifications are missing, review /settings/notifications to ensure In-App or Email channels, category toggles, and Quiet Hours are configured as intended.',
      'If an issue persists, open a support ticket at /support with clear steps, category, and optional screenshot links. You can track replies and reopen eligible resolved tickets.',
    ],
    faqs: [
      { q: 'Can I reopen a resolved support ticket?', a: 'Yes. Resolved tickets can be reopened from your My Tickets tab at /support if your issue recurs.' },
    ],
  },
];

// GET /api/support/help-articles - Public searchable Help Center catalog + persisted vote counts
router.get('/help-articles', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || 'all').trim();

    let articles = HELP_ARTICLES;
    if (category && category !== 'all') {
      articles = articles.filter((a) => a.category === category);
    }
    if (q) {
      articles = articles.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.categoryLabel.toLowerCase().includes(q) ||
          a.body.some((p) => p.toLowerCase().includes(q)) ||
          a.faqs.some((f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q))
      );
    }

    const counts = await HelpArticleFeedback.find({
      slug: { $in: articles.map((a) => a.slug) },
    })
      .select('slug helpfulCount notHelpfulCount')
      .lean();
    const countMap = new Map(counts.map((c) => [c.slug, c]));

    const enriched = articles.map((a) => {
      const stats = countMap.get(a.slug);
      return {
        ...a,
        helpfulCount: stats?.helpfulCount || 0,
        notHelpfulCount: stats?.notHelpfulCount || 0,
      };
    });

    const categories = Array.from(
      new Map(HELP_ARTICLES.map((a) => [a.category, { id: a.category, label: a.categoryLabel }])).values()
    );

    res.json({ articles: enriched, categories });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load Help Center articles', error: err.message });
  }
});

// POST /api/support/help-articles/:slug/feedback - Record helpful / not helpful feedback
router.post('/help-articles/:slug/feedback', authMiddleware.optionalAuth, async (req, res) => {
  try {
    const article = HELP_ARTICLES.find((a) => a.slug === req.params.slug);
    if (!article) return res.status(404).json({ message: 'Help article not found' });

    const helpful = Boolean(req.body?.helpful);
    let doc = await HelpArticleFeedback.findOne({ slug: article.slug });
    if (!doc) {
      doc = new HelpArticleFeedback({ slug: article.slug });
    }

    if (req.user?.id) {
      const existingVote = doc.votes.find((v) => String(v.userId) === String(req.user.id));
      if (existingVote) {
        if (existingVote.helpful !== helpful) {
          if (existingVote.helpful) {
            doc.helpfulCount = Math.max(0, doc.helpfulCount - 1);
            doc.notHelpfulCount += 1;
          } else {
            doc.notHelpfulCount = Math.max(0, doc.notHelpfulCount - 1);
            doc.helpfulCount += 1;
          }
          existingVote.helpful = helpful;
        }
      } else {
        doc.votes.push({ userId: req.user.id, helpful });
        if (helpful) doc.helpfulCount += 1;
        else doc.notHelpfulCount += 1;
      }
    } else {
      if (helpful) doc.helpfulCount += 1;
      else doc.notHelpfulCount += 1;
    }

    await doc.save();
    res.json({
      slug: doc.slug,
      helpfulCount: doc.helpfulCount,
      notHelpfulCount: doc.notHelpfulCount,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to record article feedback', error: err.message });
  }
});

// POST /api/support/tickets - Student creates a support ticket
router.post('/tickets', authMiddleware, ticketLimiter, async (req, res) => {
  try {
    const { subject, category = 'other', description, priority = 'medium', attachments = [] } = req.body || {};
    if (!subject || !String(subject).trim() || !description || !String(description).trim()) {
      return res.status(400).json({ message: 'Subject and description are required.' });
    }

    const cleanAttachments = Array.isArray(attachments)
      ? attachments
          .slice(0, 5)
          .map((a) => ({
            label: String(a?.label || 'Attachment').trim().slice(0, 140),
            url: isSafeHttpOrRelativeUrl(a?.url),
          }))
          .filter((a) => a.url)
      : [];

    const validCategories = [
      'account_profile',
      'learning_workspace',
      'communities',
      'virtual_classrooms',
      'events_calendar',
      'opportunities_placements',
      'ai_assistant',
      'privacy_security',
      'technical_issue',
      'other',
    ];
    const validPriorities = ['low', 'medium', 'high', 'urgent'];

    const ticketNumber = `SH-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const ticket = await SupportTicket.create({
      ticketNumber,
      userId: req.user.id,
      subject: String(subject).trim().slice(0, 180),
      category: validCategories.includes(category) ? category : 'other',
      description: String(description).trim().slice(0, 5000),
      priority: validPriorities.includes(priority) ? priority : 'medium',
      status: 'open',
      attachments: cleanAttachments,
      lastActivityAt: new Date(),
    });

    await notificationService.createNotification({
      userId: req.user.id,
      type: 'support_ticket_created',
      relatedContentId: ticket._id,
      message: `Support ticket ${ticket.ticketNumber} opened: "${ticket.subject}".`,
      actionUrl: '/support',
    });

    res.status(201).json({ ticket });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create support ticket', error: err.message });
  }
});

// GET /api/support/tickets/mine - Student views strictly their own support tickets
router.get('/tickets/mine', authMiddleware, async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(String(req.query.limit || '15'), 10) || 15));

    const filter = { userId: req.user.id };
    if (status !== 'all') filter.status = status;

    const [tickets, total] = await Promise.all([
      SupportTicket.find(filter)
        .sort({ lastActivityAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('assignedTo', 'full_name username governanceRole')
        .lean(),
      SupportTicket.countDocuments(filter),
    ]);

    res.json({ tickets, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch your support tickets', error: err.message });
  }
});

// GET /api/support/tickets/:id - Owner only (support staff use /api/admin/governance/support-tickets)
router.get('/tickets/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id)
      .populate('assignedTo', 'full_name username governanceRole')
      .lean();
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });
    if (String(ticket.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to access another user’s support ticket.' });
    }
    res.json({ ticket });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load support ticket', error: err.message });
  }
});

// POST /api/support/tickets/:id/replies - Ticket owner adds a reply (with optional safe attachments)
router.post('/tickets/:id/replies', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });
    if (String(ticket.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to reply to this ticket.' });
    }
    if (ticket.status === 'closed') {
      return res.status(400).json({ message: 'Closed tickets cannot receive new replies.' });
    }

    const message = String(req.body?.message || '').trim().slice(0, 4000);
    if (!message) return res.status(400).json({ message: 'Reply message is required.' });

    const cleanAttachments = Array.isArray(req.body?.attachments)
      ? req.body.attachments
          .slice(0, 5)
          .map((a) => ({
            label: String(a?.label || 'Attachment').trim().slice(0, 140),
            url: isSafeHttpOrRelativeUrl(a?.url),
          }))
          .filter((a) => a.url)
      : [];

    ticket.replies.push({
      authorId: req.user.id,
      authorName: req.user.full_name || req.user.username || 'Student',
      authorRole: 'student',
      isStaffReply: false,
      message,
      attachments: cleanAttachments,
    });
    if (ticket.status === 'waiting_for_user') {
      ticket.status = 'open';
    }
    ticket.lastActivityAt = new Date();
    await ticket.save();

    res.status(201).json({ ticket });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add ticket reply', error: err.message });
  }
});

// POST /api/support/tickets/:id/reopen - Ticket owner reopens an eligible resolved ticket
router.post('/tickets/:id/reopen', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid ticket ID' });
    }
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ message: 'Support ticket not found' });
    if (String(ticket.userId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Unauthorized to reopen this ticket.' });
    }
    if (ticket.status !== 'resolved') {
      return res.status(400).json({ message: 'Only resolved tickets can be reopened.' });
    }
    const reason = String(req.body?.reason || '').trim().slice(0, 1000);
    ticket.status = 'open';
    ticket.reopenedCount = (ticket.reopenedCount || 0) + 1;
    ticket.lastActivityAt = new Date();
    if (reason) {
      ticket.replies.push({
        authorId: req.user.id,
        authorName: req.user.full_name || 'Student',
        authorRole: 'student',
        isStaffReply: false,
        message: `[Reopened] ${reason}`,
      });
    }
    await ticket.save();

    res.json({ ticket });
  } catch (err) {
    res.status(500).json({ message: 'Failed to reopen ticket', error: err.message });
  }
});

module.exports = router;
module.exports.HELP_ARTICLES = HELP_ARTICLES;
