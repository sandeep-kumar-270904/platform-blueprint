import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Video,
  Users,
  BookOpen,
  Compass,
  Target,
  Briefcase,
  Code2,
  Mic,
  FileText,
  ClipboardList,
  Sparkles,
  Calendar,
  UserPlus,
  GraduationCap,
  Network,
  Lightbulb,
  RefreshCw,
  MessageSquare,
  HelpCircle,
  LifeBuoy,
  Shield,
  Film,
  Newspaper,
  Building2,
  Home,
  UsersRound,
  Wrench,
  Heart,
  Zap,
  BarChart2,
  User,
  Settings,
  ShieldCheck,
  Radio,
  Search,
  Award,
  TrendingUp,
  Bell,
  Layers,
} from "lucide-react";
import type { User as AuthUser } from "@/hooks/useAuth";

export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  description?: string;
  groupId: string;
  matchPrefixes?: string[];
  badge?: string;
  /** Optional permission gate evaluated against authenticated user */
  requiresPermission?: (user: AuthUser | null) => boolean;
}

export interface NavGroupConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}

export interface PublicNavGroup {
  title: string;
  items: Array<{
    title: string;
    href: string;
    desc: string;
  }>;
}

export function isAdminUser(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  const govRole = (user as { governanceRole?: string | null }).governanceRole;
  return Boolean(
    user.role === "admin" ||
      user.adminRole === "super" ||
      user.adminRole === "moderator" ||
      (govRole && govRole !== "student")
  );
}

export function isHostUser(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.is_verified_host || isAdminUser(user));
}

export function isRecruiterUser(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return user.role === "recruiter" || isAdminUser(user);
}

/**
 * Primary workspace navigation groups for AppShell (authenticated workspace).
 * Contains only actively mounted & registered routes in App.tsx.
 * Intentionally excludes disconnected/removed routes (e.g. /jobs, /quiz/classes).
 */
export const APP_NAV_GROUPS: NavGroupConfig[] = [
  {
    id: "home",
    label: "Home",
    items: [
      {
        id: "command-center",
        label: "Command Center",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "Overview, deadlines, progress & next actions",
        groupId: "home",
        matchPrefixes: ["/dashboard"],
      },
      {
        id: "global-search",
        label: "Explore & Search",
        href: "/search",
        icon: Search,
        description: "Search colleges, events, resources & peers",
        groupId: "home",
        matchPrefixes: ["/search"],
      },
      {
        id: "studenthub-ai",
        label: "StudentHub AI",
        href: "/ai",
        icon: Sparkles,
        description: "Context-aware study assistant, tools & PDFs",
        groupId: "home",
        matchPrefixes: ["/ai", "/ai-assistant"],
      },
    ],
  },
  {
    id: "learning",
    label: "Learning",
    items: [
      {
        id: "learning-workspace",
        label: "Learning Workspace",
        href: "/learning",
        icon: GraduationCap,
        description: "Central hub for courses, notes, goals & deadlines",
        groupId: "learning",
        matchPrefixes: ["/learning"],
      },
      {
        id: "learning-subjects",
        label: "Subjects & Courses",
        href: "/learning/subjects",
        icon: Layers,
        description: "Organize semester courses, topics & checklists",
        groupId: "learning",
        matchPrefixes: ["/learning/subjects"],
      },
      {
        id: "workspace-notes",
        label: "Personal Notes",
        href: "/learning/notes",
        icon: FileText,
        description: "Structured personal notes & study group sharing",
        groupId: "learning",
        matchPrefixes: ["/learning/notes"],
      },
      {
        id: "study-planner",
        label: "Study Planner",
        href: "/learning/planner",
        icon: Calendar,
        description: "Daily & weekly goals synced with Calendar",
        groupId: "learning",
        matchPrefixes: ["/learning/planner"],
      },
      {
        id: "academic-tasks",
        label: "Academic Tasks",
        href: "/learning/tasks",
        icon: ClipboardList,
        description: "Student-entered assignments, labs & exam prep",
        groupId: "learning",
        matchPrefixes: ["/learning/tasks"],
      },
      {
        id: "classrooms",
        label: "Virtual Classrooms",
        href: "/classrooms",
        icon: Video,
        description: "Live sessions, previews & recaps",
        groupId: "learning",
        matchPrefixes: ["/classrooms", "/class-preview", "/classroom"],
      },
      {
        id: "study-rooms",
        label: "Live Study Rooms",
        href: "/study-rooms",
        icon: Users,
        description: "Peer focus sprints & collaborative rooms",
        groupId: "learning",
        matchPrefixes: ["/study-rooms"],
      },
      {
        id: "study-groups",
        label: "Study Groups",
        href: "/study-groups",
        icon: Users,
        description: "Peer study rooms & shared notes",
        groupId: "learning",
        matchPrefixes: ["/study-groups", "/placement/study-groups"],
      },
      {
        id: "notes",
        label: "Notes Hub",
        href: "/notes",
        icon: BookOpen,
        description: "Share and download study notes",
        groupId: "learning",
        matchPrefixes: ["/notes"],
      },
      {
        id: "learning-resources",
        label: "Resources & Roadmaps",
        href: "/learning-resources",
        icon: Compass,
        description: "Curated tutorials, technologies & paths",
        groupId: "learning",
        matchPrefixes: ["/learning-resources", "/learning-paths", "/roadmaps"],
      },
      {
        id: "quizzes",
        label: "Quiz Hub",
        href: "/quizzes",
        icon: Target,
        description: "Practice quizzes, challenges & live arena",
        groupId: "learning",
        matchPrefixes: ["/quizzes", "/quiz", "/question-bank", "/live/join"],
      },
    ],
  },
  {
    id: "career",
    label: "Career & Placement",
    items: [
      {
        id: "opportunities",
        label: "Opportunities Hub",
        href: "/opportunities",
        icon: Briefcase,
        description: "Internships, jobs, recommendations & eligibility",
        groupId: "career",
        matchPrefixes: ["/opportunities"],
      },
      {
        id: "career-applications",
        label: "My Applications",
        href: "/opportunities/applications",
        icon: ClipboardList,
        description: "Track career applications, assessments & interviews",
        groupId: "career",
        matchPrefixes: ["/opportunities/applications"],
      },
      {
        id: "placement-drives",
        label: "Placement Drives",
        href: "/placement/drives",
        icon: Award,
        description: "Campus recruitment drives, rounds & outcomes",
        groupId: "career",
        matchPrefixes: ["/placement/drives", "/placement/admin/drives"],
      },
      {
        id: "career-profile",
        label: "Career Profile",
        href: "/career/profile",
        icon: User,
        description: "Skills, projects, recruiter privacy & private resumes",
        groupId: "career",
        matchPrefixes: ["/career/profile"],
      },
      {
        id: "career-preparation",
        label: "Prep Workspace",
        href: "/career/preparation",
        icon: BookOpen,
        description: "Preparation plans, checklists & interview stories",
        groupId: "career",
        matchPrefixes: ["/career/preparation", "/career/interview-experiences"],
      },
      {
        id: "placement",
        label: "Placement Hub",
        href: "/placement",
        icon: TrendingUp,
        description: "Placement cell, dashboard & company prep",
        groupId: "career",
        matchPrefixes: ["/placement", "/companies/followed", "/assessments"],
      },
      {
        id: "dsa-prep",
        label: "DSA Practice",
        href: "/placement/dsa",
        icon: Code2,
        description: "Topic-wise DSA problems & company tags",
        groupId: "career",
        matchPrefixes: ["/placement/dsa"],
      },
      {
        id: "mock-interviews",
        label: "Mock Interviews",
        href: "/placement/mock-interviews",
        icon: Mic,
        description: "Interview practice & GD prep",
        groupId: "career",
        matchPrefixes: [
          "/placement/mock-interviews",
          "/placement/interview-prep",
          "/placement/group-discussion",
        ],
      },
      {
        id: "resume-builder",
        label: "Resume & Portfolios",
        href: "/resume-builder",
        icon: FileText,
        description: "Resumes, ATS tips, cover letters & portfolio",
        groupId: "career",
        matchPrefixes: ["/resume-builder"],
      },
      {
        id: "tracker",
        label: "Application Tracker",
        href: "/tracker",
        icon: ClipboardList,
        description: "Track applications, deadlines & status",
        groupId: "career",
        matchPrefixes: ["/tracker"],
      },
      {
        id: "ai-mentor",
        label: "AI Career Mentor",
        href: "/ai-mentor",
        icon: Sparkles,
        description: "AI career insights & path guidance",
        groupId: "career",
        matchPrefixes: ["/ai-mentor", "/career-path"],
      },
    ],
  },
  {
    id: "community",
    label: "Opportunities & Community",
    items: [
      {
        id: "people",
        label: "People & Connections",
        href: "/people",
        icon: Users,
        description: "Discover students, requests & invitations",
        groupId: "community",
        matchPrefixes: ["/people", "/profile"],
      },
      {
        id: "messages",
        label: "Direct Messages",
        href: "/messages",
        icon: MessageSquare,
        description: "1:1 student conversations",
        groupId: "community",
        matchPrefixes: ["/messages", "/alumni/connections/messages"],
      },
      {
        id: "events",
        label: "Events & Hackathons",
        href: "/events",
        icon: Calendar,
        description: "Competitions, workshops & campus activities",
        groupId: "community",
        matchPrefixes: ["/events"],
      },
      {
        id: "calendar",
        label: "Campus Calendar",
        href: "/calendar",
        icon: Calendar,
        description: "Unified schedule, classes & personal reminders",
        groupId: "community",
        matchPrefixes: ["/calendar"],
      },
      {
        id: "team-hunt",
        label: "Team Hunt",
        href: "/team-hunt",
        icon: UserPlus,
        description: "Find teammates for hackathons & projects",
        groupId: "community",
        matchPrefixes: ["/team-hunt"],
      },
      {
        id: "mentors",
        label: "Mentors & AMAs",
        href: "/mentors",
        icon: GraduationCap,
        description: "Book mentor sessions & browse AMAs",
        groupId: "community",
        matchPrefixes: ["/mentors"],
      },
      {
        id: "alumni",
        label: "Alumni Network",
        href: "/alumni/connections",
        icon: Network,
        description: "Connect with verified alumni",
        groupId: "community",
        matchPrefixes: ["/alumni"],
      },
      {
        id: "innovation-hub",
        label: "Innovation Hub",
        href: "/innovation-hub",
        icon: Lightbulb,
        description: "Startup ideas, pitches & brainstorms",
        groupId: "community",
        matchPrefixes: ["/innovation-hub", "/founders-passport"],
      },
      {
        id: "skill-swap",
        label: "Skill Swap",
        href: "/skill-swap",
        icon: RefreshCw,
        description: "Peer skill exchange & circles",
        groupId: "community",
        matchPrefixes: ["/skill-swap"],
      },
      {
        id: "communities",
        label: "Communities & Spaces",
        href: "/communities",
        icon: Layers,
        description: "Subject communities, spaces, Q&A & resources",
        groupId: "community",
        matchPrefixes: ["/communities"],
      },
      {
        id: "community-feed",
        label: "Community & Forum",
        href: "/community",
        icon: MessageSquare,
        description: "Posts, discussions & community threads",
        groupId: "community",
        matchPrefixes: ["/community", "/forum"],
      },
      {
        id: "qa-board",
        label: "Q&A Board",
        href: "/qa-board",
        icon: HelpCircle,
        description: "Technical questions & peer answers",
        groupId: "community",
        matchPrefixes: ["/qa-board", "/placement/doubt-solving"],
      },
      {
        id: "creators",
        label: "Creators Zone",
        href: "/creators",
        icon: Film,
        description: "Educational creators & video content",
        groupId: "community",
        matchPrefixes: ["/creators"],
      },
      {
        id: "news",
        label: "Tech News",
        href: "/news",
        icon: Newspaper,
        description: "Curated tech and AI stories",
        groupId: "community",
        matchPrefixes: ["/news"],
      },
    ],
  },
  {
    id: "services",
    label: "Student Services",
    items: [
      {
        id: "colleges",
        label: "Colleges & Comparisons",
        href: "/college-insights",
        icon: Building2,
        description: "College insights, reviews & comparisons",
        groupId: "services",
        matchPrefixes: ["/college-insights", "/colleges", "/compare", "/insights"],
      },
      {
        id: "hostels",
        label: "Hostels & Rooms",
        href: "/hostels",
        icon: Home,
        description: "Campus hostels, saved lists & room rentals",
        groupId: "services",
        matchPrefixes: ["/hostels", "/room-rentals"],
      },
      {
        id: "roommates",
        label: "Roommate Finder",
        href: "/roommate-finder",
        icon: UsersRound,
        description: "Match with compatible roommates",
        groupId: "services",
        matchPrefixes: ["/roommate-finder"],
      },
      {
        id: "repair",
        label: "Campus Repair",
        href: "/repair",
        icon: Wrench,
        description: "Device repair services & requests",
        groupId: "services",
        matchPrefixes: ["/repair", "/dashboard/repair-requests"],
      },
      {
        id: "wellness",
        label: "Wellness",
        href: "/wellness",
        icon: Heart,
        description: "Wellbeing check-ins & balance tools",
        groupId: "services",
        matchPrefixes: ["/wellness"],
      },
      {
        id: "daily-hacks",
        label: "Daily Hacks",
        href: "/daily-hacks",
        icon: Zap,
        description: "Productivity tips & student showcases",
        groupId: "services",
        matchPrefixes: ["/daily-hacks"],
      },
    ],
  },
  {
    id: "personal",
    label: "Personal Workspace",
    items: [
      {
        id: "analytics",
        label: "Study Analytics",
        href: "/analytics",
        icon: BarChart2,
        description: "Personal learning metrics & charts",
        groupId: "personal",
        matchPrefixes: ["/analytics"],
      },
      {
        id: "leaderboard",
        label: "Leaderboard",
        href: "/leaderboard",
        icon: Award,
        description: "Quiz & community standings",
        groupId: "personal",
        matchPrefixes: ["/leaderboard"],
      },
      {
        id: "profile",
        label: "My Profile",
        href: "/profile",
        icon: User,
        description: "Public profile & badges",
        groupId: "personal",
        matchPrefixes: ["/profile"],
      },
      {
        id: "settings",
        label: "Settings",
        href: "/settings",
        icon: Settings,
        description: "Profile, privacy, preferences & account settings",
        groupId: "personal",
        matchPrefixes: ["/settings"],
      },
      {
        id: "help-center",
        label: "Help Center",
        href: "/help",
        icon: HelpCircle,
        description: "Guides, FAQs & feature documentation",
        groupId: "personal",
        matchPrefixes: ["/help"],
      },
      {
        id: "support",
        label: "Support & Feedback",
        href: "/support",
        icon: LifeBuoy,
        description: "Support tickets & product feedback",
        groupId: "personal",
        matchPrefixes: ["/support", "/feedback"],
      },
    ],
  },
  {
    id: "portals",
    label: "Authorized Portals",
    items: [
      {
        id: "host-dashboard",
        label: "Host Console",
        href: "/host-dashboard",
        icon: Radio,
        description: "Manage hosted classroom sessions",
        groupId: "portals",
        matchPrefixes: ["/host-dashboard"],
        requiresPermission: isHostUser,
      },
      {
        id: "recruiter-verify",
        label: "Recruiter Portal",
        href: "/recruiter/verify",
        icon: ShieldCheck,
        description: "Recruiter verification tools",
        groupId: "portals",
        matchPrefixes: ["/recruiter"],
        requiresPermission: isRecruiterUser,
      },
      {
        id: "creator-studio",
        label: "Creator Studio",
        href: "/creator-dashboard",
        icon: TrendingUp,
        description: "Manage uploaded content & creator stats",
        groupId: "portals",
        matchPrefixes: ["/creator-dashboard"],
        requiresPermission: (u) => Boolean(u),
      },
      {
        id: "admin-panel",
        label: "Admin Control Plane",
        href: "/admin",
        icon: ShieldCheck,
        description: "Platform moderation & administration",
        groupId: "portals",
        matchPrefixes: ["/admin"],
        requiresPermission: isAdminUser,
      },
    ],
  },
];

/**
 * Extra sub-routes exposed cleanly inside Cmd/Ctrl+K CommandPalette & Breadcrumbs
 * without cluttering the primary left sidebar.
 */
export const QUICK_JUMP_SUBROUTES: Array<{
  id: string;
  label: string;
  href: string;
  groupLabel: string;
  icon: LucideIcon;
  keywords?: string;
}> = [
  {
    id: "compare-colleges",
    label: "Compare Colleges",
    href: "/compare",
    groupLabel: "Student Services",
    icon: Building2,
    keywords: "college comparison rankings fees",
  },
  {
    id: "roadmaps-sub",
    label: "Career Roadmaps",
    href: "/roadmaps",
    groupLabel: "Learning",
    icon: Compass,
    keywords: "roadmap track guide",
  },
  {
    id: "career-path-sub",
    label: "Career Paths",
    href: "/career-path",
    groupLabel: "Career & Placement",
    icon: Briefcase,
    keywords: "career paths exploration",
  },
  {
    id: "interview-prep-sub",
    label: "Company Interview Prep",
    href: "/placement/interview-prep",
    groupLabel: "Career & Placement",
    icon: Mic,
    keywords: "company questions hr technical",
  },
  {
    id: "gd-prep-sub",
    label: "Group Discussion Prep",
    href: "/placement/group-discussion",
    groupLabel: "Career & Placement",
    icon: Users,
    keywords: "gd practice discussion",
  },
  {
    id: "assessments-sub",
    label: "Assessments",
    href: "/assessments",
    groupLabel: "Career & Placement",
    icon: Target,
    keywords: "oa aptitude practice",
  },
  {
    id: "room-rentals-sub",
    label: "Room Rentals",
    href: "/room-rentals",
    groupLabel: "Student Services",
    icon: Home,
    keywords: "housing apartments rooms",
  },
  {
    id: "saved-hostels-sub",
    label: "Saved Hostels",
    href: "/hostels/saved",
    groupLabel: "Student Services",
    icon: Home,
    keywords: "bookmarked hostels",
  },
  {
    id: "forum-sub",
    label: "Discussion Forum",
    href: "/forum",
    groupLabel: "Opportunities & Community",
    icon: MessageSquare,
    keywords: "threads forum",
  },
  {
    id: "notifications-center",
    label: "Notifications",
    href: "/notifications",
    groupLabel: "Personal Workspace",
    icon: Bell,
    keywords: "alerts notifications activity updates",
  },
  {
    id: "notifications-settings-sub",
    label: "Notification Preferences",
    href: "/settings/notifications",
    groupLabel: "Personal Workspace",
    icon: Bell,
    keywords: "alerts email preferences",
  },
  {
    id: "privacy-settings-sub",
    label: "Privacy & Data Settings",
    href: "/settings/privacy",
    groupLabel: "Personal Workspace",
    icon: Shield,
    keywords: "privacy visibility searchable data",
  },
  {
    id: "preferences-settings-sub",
    label: "Preferences & Dashboard",
    href: "/settings/preferences",
    groupLabel: "Personal Workspace",
    icon: Settings,
    keywords: "theme accessibility layout dashboard customize",
  },
  {
    id: "security-settings-sub",
    label: "Security & Sessions",
    href: "/settings/security",
    groupLabel: "Personal Workspace",
    icon: Shield,
    keywords: "sessions password login history 2fa",
  },
  {
    id: "account-settings-sub",
    label: "Account & Lifecycle",
    href: "/settings/account",
    groupLabel: "Personal Workspace",
    icon: Settings,
    keywords: "password account deactivate delete export",
  },
];

/**
 * Compact 4-pillar navigation for PublicShell (unauthenticated / landing pages).
 */
export const PUBLIC_NAV_GROUPS: PublicNavGroup[] = [
  {
    title: "Explore",
    items: [
      { title: "Events & Hackathons", href: "/events", desc: "Competitions and workshops" },
      { title: "Notes Hub", href: "/notes", desc: "Share and access study materials" },
      { title: "Learning Resources", href: "/learning-resources", desc: "Curated tutorials and paths" },
      { title: "College Insights", href: "/college-insights", desc: "Reviews and comparisons" },
    ],
  },
  {
    title: "Career",
    items: [
      { title: "Placement Cell", href: "/placement", desc: "DSA and interview prep" },
      { title: "Resume Builder", href: "/resume-builder", desc: "ATS-friendly resume tools" },
      { title: "Mentors", href: "/mentors", desc: "1:1 guidance sessions" },
      { title: "AI Career Mentor", href: "/ai-mentor", desc: "Personalized career advice" },
    ],
  },
  {
    title: "Community",
    items: [
      { title: "Study Groups", href: "/study-groups", desc: "Collaborative study rooms" },
      { title: "Team Hunt", href: "/team-hunt", desc: "Find hackathon teammates" },
      { title: "Creators Zone", href: "/creators", desc: "Student creators and content" },
      { title: "Community & News", href: "/community", desc: "Discussions and tech updates" },
    ],
  },
  {
    title: "Services",
    items: [
      { title: "Hostels & Rooms", href: "/hostels", desc: "Campus housing listings" },
      { title: "Roommate Finder", href: "/roommate-finder", desc: "Compatible roommate matching" },
      { title: "Repair Services", href: "/repair", desc: "Device repair and maintenance" },
      { title: "Wellness Tracker", href: "/wellness", desc: "Wellbeing check-ins" },
    ],
  },
];

/**
 * Returns visible groups filtered by authenticated user role/permissions.
 */
export function getAuthorizedNavGroups(user: AuthUser | null): NavGroupConfig[] {
  return APP_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      item.requiresPermission ? item.requiresPermission(user) : true
    ),
  })).filter((group) => group.items.length > 0);
}

/**
 * Returns whether a given NavItem matches the current pathname.
 */
export function isNavItemActive(item: Pick<NavItemConfig, "href" | "matchPrefixes">, pathname: string): boolean {
  if (pathname === item.href) return true;
  if (item.href === "/dashboard") {
    return pathname === "/dashboard" || pathname.endsWith("/dashboard");
  }
  const prefixes = item.matchPrefixes && item.matchPrefixes.length > 0 ? item.matchPrefixes : [item.href];
  // Avoid highlighting /placement when specifically inside /placement/dsa or /placement/mock-interviews
  if (item.href === "/placement") {
    return (
      pathname === "/placement" ||
      pathname === "/placement/dashboard" ||
      pathname === "/placement/search" ||
      pathname === "/placement/resources" ||
      pathname.startsWith("/companies/followed") ||
      pathname.startsWith("/assessments")
    );
  }
  if (item.href === "/placement/mock-interviews") {
    return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  }
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Matches a pathname to group & page metadata for contextual breadcrumbs.
 */
export function resolveRouteContext(pathname: string): {
  groupLabel: string;
  pageLabel: string;
  href: string;
} {
  // Check primary nav items (more specific prefixes first)
  const allItems = APP_NAV_GROUPS.flatMap((g) =>
    g.items.map((item) => ({ ...item, groupLabel: g.label }))
  );

  // Check exact match first across primary & subroutes
  const exactPrimary = allItems.find((i) => i.href === pathname);
  if (exactPrimary) {
    return {
      groupLabel: exactPrimary.groupLabel,
      pageLabel: exactPrimary.label,
      href: exactPrimary.href,
    };
  }

  const exactSub = QUICK_JUMP_SUBROUTES.find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
  if (exactSub) {
    return {
      groupLabel: exactSub.groupLabel,
      pageLabel: exactSub.label,
      href: exactSub.href,
    };
  }

  const prefixPrimary = allItems.find((item) => isNavItemActive(item, pathname));
  if (prefixPrimary) {
    return {
      groupLabel: prefixPrimary.groupLabel,
      pageLabel: prefixPrimary.label,
      href: prefixPrimary.href,
    };
  }

  // Readable fallback for nested/dynamic routes
  const cleanSegment = pathname
    .split("/")
    .filter(Boolean)
    .slice(-1)[0]
    ?.replace(/-/g, " ")
    ?.replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    groupLabel: "Workspace",
    pageLabel: cleanSegment || "StudentHub",
    href: pathname,
  };
}

/**
 * Routes that intentionally render without the persistent AppShell sidebar
 * (marketing home, auth flows, onboarding, live fullscreen video/exam rooms, public share links).
 */
export function isStandaloneRoute(pathname: string): boolean {
  if (pathname === "/") return true;
  const exactStandalone = new Set([
    "/auth",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
    "/onboarding",
    "/privacy",
    "/terms",
    "/claim-alumni",
  ]);
  if (exactStandalone.has(pathname)) return true;

  const prefixStandalone = [
    "/invite/",
    "/video/",
    "/classroom/",
    "/live/",
    "/gd-live/",
    "/portfolio/",
    "/resume/shared/",
    "/public/",
  ];
  if (prefixStandalone.some((prefix) => pathname.startsWith(prefix))) return true;

  if (pathname.startsWith("/placement/oa/simulate/")) return true;
  if (/^\/quizzes\/[^/]+\/take$/.test(pathname)) return true;

  return false;
}
