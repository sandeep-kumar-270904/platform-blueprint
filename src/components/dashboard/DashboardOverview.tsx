import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  addDays,
  format,
  formatDistanceToNow,
  isSameDay,
  startOfWeek,
} from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonList } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { useAuth } from "@/hooks/useAuth";
import api from "@/lib/api";
import { formatRegionalDateTime } from "@/lib/dateFormat";
import { useRecentModules } from "@/hooks/useRecentModules";
import { useCommandCenterData } from "@/hooks/useCommandCenterData";
import { isAdminUser, isHostUser, isRecruiterUser } from "@/config/navigation";
import { fetchGovernanceOverview, GovernanceOverviewData } from "@/hooks/useAdminGovernance";
import { CareerCommandSection } from "@/components/dashboard/CareerCommandSection";
import { LearningCommandSection } from "@/components/dashboard/LearningCommandSection";
import { AICommandSection } from "@/components/dashboard/AICommandSection";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { sendConnectionRequest, acceptConnectionRequest } from "@/hooks/usePhase1Social";
import {
  DashboardPreferencesState,
  fetchDashboardPreferences,
  fetchMySupportTickets,
  fetchOnboardingState,
  OnboardingProgressState,
  ProfileCompletionSummary,
  saveOnboardingState,
} from "@/hooks/usePhase9Ux";
import { toast } from "sonner";
import {
  ArrowRight,
  ArrowUpRight,
  Users,
  UserPlus,
  MessageSquare,
  Mail,
  Lightbulb,
  Target,
  Calendar,
  BookOpen,
  FileText,
  Briefcase,
  Video,
  GraduationCap,
  CheckCircle2,
  Bell,
  ShieldCheck,
  Radio,
  Sparkles,
  ChevronRight,
  Plus,
  Clock,
  Layers,
  Award,
  Flame,
  Check,
  LifeBuoy,
  SlidersHorizontal,
} from "lucide-react";

export interface DashboardStats {
  notesCount: number | null;
  notesViews: number | null;
  notesDownloads: number | null;
  ideasCount: number | null;
  teamsCount: number | null;
  notificationsCount: number | null;
  totalQuizzes: number | null;
  avgQuizScore: number | null;
  classroomsCount: number | null;
  eventsCount: number | null;
  currentStreak: number | null;
}

export const DashboardOverview = ({
  stats,
  achievements = [],
  setActiveSection,
  isLoading,
  targetUserId,
  hasSummaryError = false,
  onRetrySummary,
}: {
  stats: DashboardStats;
  achievements?: any[];
  setActiveSection?: (s: any) => void;
  isLoading?: boolean;
  targetUserId?: string;
  hasSummaryError?: boolean;
  onRetrySummary?: () => void;
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { recentModules } = useRecentModules();
  const {
    data: cmdData,
    loading: cmdLoading,
    error: cmdError,
    refetch: refetchCmd,
  } = useCommandCenterData(targetUserId);

  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [adminSummary, setAdminSummary] = useState<GovernanceOverviewData | null>(null);
  const [dashPrefs, setDashPrefs] = useState<DashboardPreferencesState | null>(null);
  const [onbInfo, setOnbInfo] = useState<{
    hasCompletedOnboarding: boolean;
    onboardingProgress: OnboardingProgressState;
    completion: ProfileCompletionSummary | null;
    completionPct: number;
  } | null>(null);
  const [recentTickets, setRecentTickets] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<{
    nextActions: Array<{ id: string; title: string; description: string; href: string; ctaLabel: string }>;
    recommendedCommunities: Array<{ _id: string; name: string; slug: string; category: string; memberCount: number }>;
    upcomingEvents: Array<{ _id: string; title: string; eventType: string; startDate: string }>;
    recentOpportunities: Array<{ _id: string; title: string; company?: { name?: string }; workMode?: string }>;
    reminderStatus?: { remindersPaused?: boolean; quietHoursEnabled?: boolean };
  } | null>(null);
  const showAdminGovernance = isAdminUser(user);

  useEffect(() => {
    if (!user?.id || (targetUserId && targetUserId !== user.id)) return;
    let active = true;
    Promise.all([
      fetchDashboardPreferences().catch(() => null),
      fetchOnboardingState().catch(() => null),
      fetchMySupportTickets({ limit: 3 }).catch(() => null),
      api.get("/dashboard/recommendations").then((r) => r.data).catch(() => null),
    ]).then(([prefsRes, onbRes, ticketsRes, recRes]) => {
      if (!active) return;
      if (prefsRes?.dashboardPreferences) setDashPrefs(prefsRes.dashboardPreferences);
      if (onbRes) {
        setOnbInfo({
          hasCompletedOnboarding: Boolean(onbRes.hasCompletedOnboarding),
          onboardingProgress: onbRes.onboardingProgress,
          completion: onbRes.completion || null,
          completionPct: Number(onbRes.completionPct || 0),
        });
      }
      if (ticketsRes?.tickets) setRecentTickets(ticketsRes.tickets);
      if (recRes) setRecommendations(recRes);
    });
    return () => {
      active = false;
    };
  }, [targetUserId, user?.id]);

  useEffect(() => {
    const onPrefsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.dashboardPreferences) {
        setDashPrefs(detail.dashboardPreferences);
      }
    };
    window.addEventListener("sh:prefs-updated", onPrefsUpdated);
    return () => window.removeEventListener("sh:prefs-updated", onPrefsUpdated);
  }, []);

  const widgetVisible = (key: keyof DashboardPreferencesState["widgetVisibility"]) => {
    if (!dashPrefs?.widgetVisibility) return true;
    return dashPrefs.widgetVisibility[key] !== false;
  };

  const widgetFlexOrder = (key: string, fallbackOrder: number) => {
    const SLOT_ORDERS = [0, 2, 7, 8];
    const list = dashPrefs?.widgetOrder;
    if (!Array.isArray(list) || list.length === 0) return fallbackOrder;
    const idx = list.indexOf(key);
    if (idx === -1) return fallbackOrder + 10;
    return SLOT_ORDERS[idx] ?? fallbackOrder + 10;
  };

  const shortcutMeta: Record<string, { label: string; href: string }> = {
    learning: { label: "Learning Workspace", href: "/learning-workspace" },
    communities: { label: "Communities", href: "/communities" },
    classrooms: { label: "Virtual Classrooms", href: "/classrooms" },
    events: { label: "Events & Calendar", href: "/events" },
    opportunities: { label: "Opportunities", href: "/opportunities" },
    ai: { label: "AI Assistant", href: "/ai-assistant" },
    people: { label: "People & Messages", href: "/people" },
    support: { label: "Help & Support", href: "/support" },
  };

  useEffect(() => {
    if (!showAdminGovernance) {
      setAdminSummary(null);
      return;
    }
    let mounted = true;
    fetchGovernanceOverview("7d")
      .then((res) => {
        if (mounted) setAdminSummary(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [showAdminGovernance]);

  const handleQuickConnect = async (peerId: string, name: string) => {
    try {
      setConnectingId(peerId);
      await sendConnectionRequest(peerId);
      toast.success(`Connection request sent to ${name}`);
      refetchCmd();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send request");
    } finally {
      setConnectingId(null);
    }
  };

  const handleQuickAccept = async (connectionId: string, name: string) => {
    try {
      await acceptConnectionRequest(connectionId);
      toast.success(`Connected with ${name}`);
      refetchCmd();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to accept request");
    }
  };
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  const combinedLoading = Boolean(isLoading || cmdLoading);
  const currentStreak = stats.currentStreak ?? 0;

  // Personalized Greeting & Profile Completion derived strictly from real User fields
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName =
    (user?.full_name || user?.name || user?.username || "")
      .trim()
      .split(/\s+/)[0] || null;

  const profileChecks = [
    Boolean(user?.full_name || user?.name),
    Boolean(user?.username),
    Boolean(user?.university),
    Boolean(user?.department),
    Boolean(user?.academicYear || user?.graduation_year),
    Boolean(Array.isArray(user?.skills) && user!.skills!.length > 0),
    Boolean(user?.careerGoal?.targetRole || (Array.isArray(user?.careerInterests) && user!.careerInterests!.length > 0)),
  ];
  const fallbackCompletion = Math.round(
    (profileChecks.filter(Boolean).length / profileChecks.length) * 100
  );
  const profileCompletion = onbInfo?.completion ? onbInfo.completion.percentage : fallbackCompletion;
  const missingCoreSections = onbInfo?.completion?.sections?.filter((s) => !s.optional && !s.completed) || [];
  const unlockedBadgesCount = achievements.filter((a) => !a.locked).length;

  // Real derived recommended actions
  const nextActions: Array<{
    id: string;
    label: string;
    detail: string;
    href?: string;
    section?: string;
  }> = [];

  if (missingCoreSections.length > 0) {
    nextActions.push({
      id: "profile",
      label: `Complete ${missingCoreSections[0].label}`,
      detail: `${profileCompletion}% core complete · Missing: ${missingCoreSections[0].missingFields[0] || "details"}`,
      href: missingCoreSections[0].href,
    });
  } else if (profileCompletion < 100) {
    nextActions.push({
      id: "profile",
      label: "Complete your student profile",
      detail: `${profileCompletion}% core fields filled`,
      href: "/settings",
    });
  }
  if (cmdData.resumes.length === 0) {
    nextActions.push({
      id: "resume",
      label: "Create your first ATS resume",
      detail: "Build from templates with ATS feedback",
      href: "/resume-builder",
    });
  }
  if (cmdData.learning.quizAttempts === 0) {
    nextActions.push({
      id: "quiz",
      label: "Attempt a baseline practice quiz",
      detail: "Track accuracy & build momentum",
      href: "/quizzes",
    });
  }
  if ((stats.teamsCount ?? 0) === 0 && cmdData.learning.studyGroups === 0) {
    nextActions.push({
      id: "team",
      label: "Join a study group or project team",
      detail: "Collaborate with peers on StudentHub",
      href: "/study-groups",
    });
  }

  // Primary Header CTA driven by real state
  const primaryAction =
    recentModules.length > 0
      ? {
          label: `Continue ${recentModules[0].label}`,
          href: recentModules[0].href,
        }
      : cmdData.upcomingTimeline.length > 0
      ? {
          label: `Open ${cmdData.upcomingTimeline[0].badge}`,
          href: cmdData.upcomingTimeline[0].href,
        }
      : {
          label: "Explore Events",
          href: "/events",
        };

  const placementValue = !cmdData.placement
    ? "—"
    : cmdData.placement.status === "active"
    ? `${cmdData.placement.readinessScore}%`
    : "0%";

  const latestResumeAts =
    typeof cmdData.resumes[0]?.atsScore?.score === "number" &&
    cmdData.resumes[0].atsScore.score > 0
      ? `ATS ${cmdData.resumes[0].atsScore.score}/100`
      : null;

  // Row 1: 4 Spotlight Track Cards (TalentOS-inspired top row adapted for StudentHub modules)
  const spotlightTracks = [
    {
      id: "learning",
      title: "Learning & Quizzes",
      subtitle: "Practice quizzes, study rooms, and course materials.",
      href: "/quizzes",
      icon: BookOpen,
      iconBg:
        "bg-pink-50 text-pink-600 border-pink-200/70 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/20",
      status: cmdData.learning.quizAttempts > 0 ? "Active" : "Ready",
      statusPill:
        cmdData.learning.quizAttempts > 0
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
      metricLabel: "Attempts",
      metricValue: `${cmdData.learning.quizAttempts} · ${cmdData.learning.avgQuizScore}% avg`,
      metaLabel: "Rooms",
      metaValue: `${cmdData.learning.studyGroups} groups · ${cmdData.learning.classroomsJoined} classes`,
    },
    {
      id: "placement",
      title: "Placement & DSA",
      subtitle: "Coding practice, mock interviews, and company prep.",
      href: "/placement",
      icon: Briefcase,
      iconBg:
        "bg-sky-50 text-sky-600 border-sky-200/70 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/20",
      status: cmdData.placement?.status === "active" ? "Active" : "Open",
      statusPill:
        cmdData.placement?.status === "active"
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
      metricLabel: "Readiness",
      metricValue: `${placementValue} (${cmdData.placement?.dsaSolved ?? 0} DSA)`,
      metaLabel: "Mocks",
      metaValue: `${cmdData.placement?.mocksCompleted ?? 0} completed`,
    },
    {
      id: "resumes",
      title: "Resumes & Portfolio",
      subtitle: "Craft ATS resumes, portfolios, and cover letters.",
      href: "/resume-builder",
      icon: FileText,
      iconBg:
        "bg-violet-50 text-violet-600 border-violet-200/70 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/20",
      status: cmdData.resumes.length > 0 ? "Active" : "Draft",
      statusPill:
        cmdData.resumes.length > 0
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      metricLabel: "Documents",
      metricValue: `${cmdData.resumes.length} saved`,
      metaLabel: "ATS Check",
      metaValue: latestResumeAts || (cmdData.resumes.length > 0 ? "Ready" : "Not scored"),
    },
    {
      id: "teams",
      title: "Innovation & Teams",
      subtitle: "Pitch startup ideas, join teams, and enter hackathons.",
      href: "/team-hunt",
      icon: Users,
      iconBg:
        "bg-teal-50 text-teal-600 border-teal-200/70 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/20",
      status:
        (stats.teamsCount ?? 0) + (stats.ideasCount ?? 0) > 0
          ? "Active"
          : "Open",
      statusPill:
        (stats.teamsCount ?? 0) + (stats.ideasCount ?? 0) > 0
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
      metricLabel: "Teams",
      metricValue: `${stats.teamsCount ?? 0} active`,
      metaLabel: "Ideas & Events",
      metaValue: `${stats.ideasCount ?? 0} ideas · ${stats.eventsCount ?? 0} events`,
    },
  ];

  // Row 2: 4 Clean KPI Cards (TalentOS middle KPI strip)
  const kpiCards = [
    {
      label: "Quizzes Completed",
      value: cmdData.learning.quizAttempts,
      helper:
        cmdData.learning.quizAttempts > 0
          ? `${cmdData.learning.avgQuizScore}% average score`
          : "Attempt your first quiz",
      href: "/quizzes",
      icon: Target,
      iconBg: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
    },
    {
      label: "Placement Readiness",
      value: placementValue,
      helper:
        cmdData.placement?.status === "active"
          ? `${cmdData.placement.dsaSolved} DSA · ${cmdData.placement.mocksCompleted} mocks`
          : "Start DSA or mock prep",
      href: "/placement",
      icon: Briefcase,
      iconBg: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    },
    {
      label: "Notes Shared",
      value: stats.notesCount ?? 0,
      helper: `${stats.notesViews ?? 0} views · ${stats.notesDownloads ?? 0} downloads`,
      href: "/notes",
      icon: Layers,
      iconBg: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      label: "Upcoming Schedule",
      value: cmdData.upcomingTimeline.length,
      helper:
        cmdData.upcomingTimeline.length > 0
          ? "Events, classrooms & sessions"
          : "No scheduled commitments",
      href: "/events",
      icon: Calendar,
      iconBg: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
    },
  ];

  // Current week strip anchored on Monday for Schedule gradient panel
  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const visibleTimeline = selectedDay
    ? cmdData.upcomingTimeline.filter((item) =>
        isSameDay(new Date(item.date), selectedDay)
      )
    : cmdData.upcomingTimeline;

  // Real metrics across modules for Area Curve & Bar Breakdown (0 invented points)
  const moduleSeries = [
    { label: "Notes", value: stats.notesCount ?? 0, accent: "#00C4B8" },
    { label: "Quizzes", value: cmdData.learning.quizAttempts, accent: "#7C5CFC" },
    { label: "Groups", value: cmdData.learning.studyGroups, accent: "#00C4B8" },
    { label: "Classes", value: cmdData.learning.classroomsJoined, accent: "#7C5CFC" },
    { label: "Events", value: stats.eventsCount ?? 0, accent: "#00C4B8" },
    {
      label: "Teams",
      value: (stats.teamsCount ?? 0) + (stats.ideasCount ?? 0),
      accent: "#7C5CFC",
    },
  ];
  const maxSeriesVal = Math.max(1, ...moduleSeries.map((s) => s.value));
  const totalActivityItems = moduleSeries.reduce((s, item) => s + item.value, 0);

  // Indigo Smooth Area Curve coordinates (viewBox 340 x 120)
  const chartWidth = 340;
  const chartTop = 18;
  const chartBottom = 100;
  const chartSpanY = chartBottom - chartTop;
  const curvePoints = moduleSeries.map((item, idx) => {
    const x = 18 + (idx / (moduleSeries.length - 1)) * (chartWidth - 36);
    const ratio = item.value / maxSeriesVal;
    const y = chartBottom - ratio * chartSpanY;
    return { ...item, x, y };
  });
  const linePath = curvePoints
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${curvePoints[curvePoints.length - 1].x.toFixed(
    1
  )} ${chartBottom} L ${curvePoints[0].x.toFixed(1)} ${chartBottom} Z`;

  // Real semi-circular gauge for Profile Health
  const gaugeRadius = 56;
  const gaugeArcLength = Math.PI * gaugeRadius;
  const gaugeProgress = (profileCompletion / 100) * gaugeArcLength;

  // Workspace Table Rows derived strictly from real state
  const workspaceRows = [
    {
      id: "resume",
      initials: "RS",
      avatarBg:
        "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
      title:
        cmdData.resumes.length > 0
          ? cmdData.resumes[0].title || "Untitled Resume"
          : "Create your first ATS Resume",
      subtitle:
        cmdData.resumes.length > 0
          ? `${cmdData.resumes.length} saved ${
              cmdData.resumes.length === 1 ? "resume" : "resumes"
            }`
          : "Resume Builder",
      statusLabel: latestResumeAts
        ? latestResumeAts
        : cmdData.resumes.length > 0
        ? "Saved"
        : "Not started",
      statusTone:
        cmdData.resumes.length > 0
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      dotColor: cmdData.resumes.length > 0 ? "bg-emerald-500" : "bg-amber-500",
      when: cmdData.resumes[0]?.updated_at
        ? formatDistanceToNow(new Date(cmdData.resumes[0].updated_at), {
            addSuffix: true,
          })
        : "Ready to build",
      category: "Career & Portfolio",
      href: "/resume-builder",
    },
    {
      id: "collab",
      initials: "TM",
      avatarBg:
        "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300",
      title: `${stats.teamsCount ?? 0} Teams · ${stats.ideasCount ?? 0} Ideas`,
      subtitle: "Innovation & Team Hunt",
      statusLabel:
        (stats.teamsCount ?? 0) + (stats.ideasCount ?? 0) > 0
          ? "Active"
          : "Open",
      statusTone:
        (stats.teamsCount ?? 0) + (stats.ideasCount ?? 0) > 0
          ? "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
          : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
      dotColor:
        (stats.teamsCount ?? 0) + (stats.ideasCount ?? 0) > 0
          ? "bg-violet-500"
          : "bg-slate-400",
      when: `${stats.eventsCount ?? 0} registered events`,
      category: "Collaboration",
      href: "/team-hunt",
    },
    ...(recentModules.length > 0
      ? recentModules.slice(0, 2).map((mod, idx) => ({
          id: `recent-${mod.href}-${idx}`,
          initials: mod.label
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || "")
            .join(""),
          avatarBg:
            "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
          title: mod.label,
          subtitle: mod.groupLabel,
          statusLabel: "Visited",
          statusTone:
            "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
          dotColor: "bg-sky-500",
          when: formatDistanceToNow(mod.visitedAt, { addSuffix: true }),
          category: mod.groupLabel,
          href: mod.href,
        }))
      : [
          {
            id: "learning-starter",
            initials: "LR",
            avatarBg:
              "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
            title: "Learning Resources & Study Groups",
            subtitle: `${cmdData.learning.classroomsJoined} classrooms · ${
              stats.notesCount ?? 0
            } notes`,
            statusLabel:
              cmdData.learning.studyGroups > 0 || (stats.notesCount ?? 0) > 0
                ? "Active"
                : "Explore",
            statusTone:
              "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
            dotColor: "bg-emerald-500",
            when: `${cmdData.learning.roadmapStepsDone} roadmap steps`,
            category: "Learning",
            href: "/learning-resources",
          },
        ]),
  ];

  const timelineIcon = (type: string) => {
    switch (type) {
      case "classroom":
        return Video;
      case "mentor":
        return GraduationCap;
      case "placement":
        return Target;
      default:
        return Calendar;
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: prefersReducedMotion ? 0 : 0.04 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 8 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
    },
  };

  const cardSurface =
    "rounded-[20px] bg-white dark:bg-[#0D1A34] border border-slate-200/80 dark:border-white/10 shadow-[0_4px_24px_-10px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_-12px_rgba(0,0,0,0.55)]";

  return (
    <motion.div
      className="space-y-5"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* ============================================================
          BAND 1: EXECUTIVE HEADER + TALENTOS-STYLE COMPACT STATUS STRIP
         ============================================================ */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-0.5"
      >
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {greeting}
              {firstName ? `, ${firstName}` : ""}
            </span>
            {user?.university && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{user.university}</span>
              </>
            )}
            {user?.degree && (
              <>
                <span aria-hidden="true">·</span>
                <span>{user.degree}</span>
              </>
            )}
          </div>
          <h1 className="text-[26px] sm:text-[32px] leading-tight font-semibold tracking-tight text-slate-900 dark:text-white">
            Let&apos;s get to work
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Streak Badge Pill (Real Data) */}
          <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white dark:bg-[#0D1A34] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums shadow-2xs">
            <Flame className="h-3.5 w-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
            <span>
              {stats.currentStreak !== null ? `${currentStreak}d Streak` : "—"}
            </span>
          </span>

          {/* Unlocked Badges / Status Pill (Real Data) */}
          <span className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white dark:bg-[#0D1A34] border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200">
            <Award className="h-3.5 w-3.5 text-[#7C5CFC]" aria-hidden="true" />
            <span>{unlockedBadgesCount} badges unlocked</span>
          </span>

          {profileCompletion < 100 && setActiveSection && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setActiveSection("profile")}
              className="rounded-full h-9 px-3.5 bg-white dark:bg-[#0D1A34] border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-medium"
            >
              Edit Profile
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            asChild
            className="rounded-full h-9 px-3.5 bg-white dark:bg-[#0D1A34] border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-medium"
          >
            <Link to="/settings/preferences">
              <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Customize
            </Link>
          </Button>

          <Button
            size="sm"
            asChild
            className="rounded-full h-9 px-4 bg-gradient-to-r from-[#7C5CFC] to-[#6366F1] hover:from-[#6D48F5] hover:to-[#4F46E5] text-white shadow-[0_6px_18px_-4px_rgba(124,92,252,0.45)] text-xs font-medium"
          >
            <Link to={primaryAction.href}>
              <span>{primaryAction.label}</span>
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </motion.div>

      {/* Explicit Error Recovery Banner */}
      {(hasSummaryError || cmdError) && (
        <motion.div variants={itemVariants}>
          <ErrorState
            title="Some workspace metrics could not be loaded"
            description={
              cmdError || "Check your connection or retry refreshing the dashboard."
            }
            onRetry={() => {
              onRetrySummary?.();
              refetchCmd();
            }}
          />
        </motion.div>
      )}

      {/* Personalized Quick Shortcuts & Onboarding Resume Prompt */}
      {widgetVisible("onboardingPrompt") &&
        onbInfo &&
        !onbInfo.hasCompletedOnboarding &&
        !onbInfo.onboardingProgress?.dismissedBanner && (
          <motion.div
            variants={itemVariants}
            className={cn(
              cardSurface,
              "p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-primary/25 bg-primary/[0.04]"
            )}
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] bg-primary/10 text-primary border-primary/20">
                  Onboarding Stage {Math.min(7, Math.max(1, onbInfo.onboardingProgress?.currentStep || 1))} / 7
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Profile {onbInfo.completionPct || profileCompletion}% ready
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Finish personalizing your StudentHub workspace
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add your academic details, interests, and preferred dashboard widgets anytime.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button size="sm" asChild className="rounded-full h-8 text-xs">
                <Link to="/onboarding">Resume Setup</Link>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full h-8 text-xs"
                onClick={() => {
                  setOnbInfo((prev) =>
                    prev
                      ? {
                          ...prev,
                          onboardingProgress: { ...prev.onboardingProgress, dismissedBanner: true },
                        }
                      : prev
                  );
                  saveOnboardingState({ onboardingProgress: { dismissedBanner: true } }).catch(() => {});
                }}
              >
                Dismiss
              </Button>
            </div>
          </motion.div>
        )}

      {Array.isArray(dashPrefs?.quickShortcuts) && dashPrefs!.quickShortcuts.length > 0 && (
        <motion.div variants={itemVariants} className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Quick Shortcuts
          </span>
          {dashPrefs!.quickShortcuts
            .map((id) => ({ id, meta: shortcutMeta[id] }))
            .filter((item) => Boolean(item.meta))
            .map(({ id, meta }) => (
              <Link
                key={id}
                to={meta.href}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium bg-white dark:bg-[#0D1A34] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-primary/40 hover:text-primary transition-colors"
              >
                <span>{meta.label}</span>
              </Link>
            ))}
        </motion.div>
      )}

      {recommendations &&
        (recommendations.nextActions.length > 0 ||
          recommendations.recommendedCommunities.length > 0 ||
          recommendations.upcomingEvents.length > 0) && (
          <motion.div
            variants={itemVariants}
            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-[#0D1A34]/80 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recommended Next Steps
                </h2>
              </div>
              {recommendations.reminderStatus?.remindersPaused && (
                <Link to="/settings/notifications" className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline">
                  Event reminders paused in preferences
                </Link>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {recommendations.nextActions.slice(0, 2).map((act) => (
                <Link
                  key={act.id}
                  to={act.href}
                  className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-background/70 p-3 hover:border-primary/40 transition-colors flex flex-col justify-between gap-1.5"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{act.title}</div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{act.description}</p>
                  </div>
                  <span className="text-[11px] font-medium text-primary inline-flex items-center gap-1">
                    {act.ctaLabel} <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </Link>
              ))}
              {recommendations.recommendedCommunities[0] && (
                <Link
                  to={`/communities/${recommendations.recommendedCommunities[0].slug || recommendations.recommendedCommunities[0]._id}`}
                  className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-background/70 p-3 hover:border-primary/40 transition-colors flex flex-col justify-between gap-1.5"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Explore Community: {recommendations.recommendedCommunities[0].name}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {recommendations.recommendedCommunities[0].category} · {recommendations.recommendedCommunities[0].memberCount} members
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-primary inline-flex items-center gap-1">
                    Visit Space <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </Link>
              )}
            </div>
          </motion.div>
        )}

      {/* ============================================================
          BAND 2: 4 SPOTLIGHT TRACK CARDS (TalentOS Top Row Style)
         ============================================================ */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {spotlightTracks.map((track) => (
          <Link
            key={track.id}
            to={track.href}
            className={cn(
              cardSurface,
              "group p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300/90 dark:hover:border-white/20"
            )}
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div
                  className={cn(
                    "h-9 w-9 rounded-xl border flex items-center justify-center shrink-0",
                    track.iconBg
                  )}
                >
                  <track.icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="h-7 w-7 rounded-full border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-400 group-hover:text-slate-800 dark:group-hover:text-white transition-colors">
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>

              <div>
                <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white group-hover:text-[#7C5CFC] dark:group-hover:text-violet-300 transition-colors truncate">
                  {track.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                  {track.subtitle}
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 dark:text-slate-500">Status</span>
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[11px] font-medium",
                    track.statusPill
                  )}
                >
                  {track.status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 dark:text-slate-500">
                  {track.metricLabel}
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums truncate">
                  {combinedLoading ? "…" : track.metricValue}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 dark:text-slate-500">
                  {track.metaLabel}
                </span>
                <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums truncate">
                  {combinedLoading ? "…" : track.metaValue}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </motion.div>

      {/* ============================================================
          BAND 3: 4 CLEAN KPI STAT CARDS (CRM Pastel Icon Badge Strip)
         ============================================================ */}
      {widgetVisible("statsOverview") && (
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {kpiCards.map((kpi) => (
          <Link
            key={kpi.label}
            to={kpi.href}
            className={cn(
              cardSurface,
              "group p-4 sm:p-5 flex items-center gap-3.5 transition-all hover:shadow-md hover:border-slate-300/90 dark:hover:border-white/20"
            )}
          >
            <div
              className={cn(
                "h-11 w-11 rounded-full flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105",
                kpi.iconBg
              )}
            >
              <kpi.icon className="h-4 w-4" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {kpi.label}
              </span>
              {combinedLoading ? (
                <Skeleton className="h-7 w-20 mt-1.5" />
              ) : (
                <>
                  <p className="text-[26px] leading-tight font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {kpi.value}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {kpi.helper}
                  </p>
                </>
              )}
            </div>
          </Link>
        ))}
      </motion.div>
      )}

      {/* ============================================================
          BAND 4: MAIN WORKSPACE + CHARTS (8 COLS) & SCHEDULE RAIL (4 COLS)
         ============================================================ */}
      <div className={cn("grid grid-cols-1 xl:grid-cols-12 items-start", dashPrefs?.layout === "compact" ? "gap-3.5" : "gap-5")}>
        {/* LEFT COLUMN (8 Cols) */}
        <div className={cn("xl:col-span-8 flex flex-col min-w-0", dashPrefs?.layout === "compact" ? "gap-3.5" : "gap-5")}>
          {/* A. Active Workspace Table Card */}
          {widgetVisible("recentActivity") && (
          <motion.div
            variants={itemVariants}
            style={{ order: widgetFlexOrder("recentActivity", 0) }}
            className={cn(cardSurface, dashPrefs?.layout === "compact" ? "p-4" : "p-5 sm:p-6")}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16.5px] font-semibold tracking-tight text-slate-900 dark:text-white">
                  Active Workspace
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Resumes, collaborations, and recently visited modules
                </p>
              </div>
              <div className="flex items-center gap-2">
                {setActiveSection && (
                  <button
                    type="button"
                    onClick={() => setActiveSection("links")}
                    className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                  >
                    All Shortcuts
                  </button>
                )}
                <Link
                  to="/resume-builder"
                  className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/25 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New Resume</span>
                </Link>
              </div>
            </div>

            {cmdLoading ? (
              <SkeletonList rows={3} />
            ) : (
              <div className="divide-y divide-slate-100/80 dark:divide-white/5">
                <div className="hidden md:grid grid-cols-12 gap-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] px-3 py-2 mb-1 text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
                  <div className="col-span-5">Workspace Item</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-2">Activity</div>
                  <div className="col-span-2">Category</div>
                  <div className="col-span-1 text-right">Open</div>
                </div>

                {workspaceRows.map((row) => (
                  <Link
                    key={row.id}
                    to={row.href}
                    className="group grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-3 py-3.5 items-center rounded-xl px-2 -mx-2 hover:bg-slate-50/90 dark:hover:bg-white/[0.04] transition-colors"
                  >
                    <div className="md:col-span-5 flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          "h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold shrink-0",
                          row.avatarBg
                        )}
                      >
                        {row.initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-slate-900 dark:text-white truncate group-hover:text-[#7C5CFC] dark:group-hover:text-violet-300 transition-colors">
                          {row.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {row.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="md:col-span-2 flex items-center">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium",
                          row.statusTone
                        )}
                      >
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", row.dotColor)}
                          aria-hidden="true"
                        />
                        {row.statusLabel}
                      </span>
                    </div>

                    <div className="md:col-span-2 text-xs text-slate-600 dark:text-slate-300 truncate">
                      {row.when}
                    </div>

                    <div className="md:col-span-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {row.category}
                    </div>

                    <div className="hidden md:flex md:col-span-1 justify-end">
                      <span className="h-7 w-7 rounded-full border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-400 group-hover:text-slate-800 dark:group-hover:text-white group-hover:border-slate-300 transition-colors">
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </motion.div>
          )}

          {/* B. Visual Analytics Row (Indigo Curve Card + Workload Bars + Profile Health Gauge) */}
          <motion.div
            variants={itemVariants}
            style={{ order: 1 }}
            className="grid grid-cols-1 md:grid-cols-12 gap-4"
          >
            {/* Card 1 (5 cols): Activity Curve (TalentOS "Candidate Growth" style with real data) */}
            <div className={cn(cardSurface, "md:col-span-5 p-5 flex flex-col justify-between")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                    Activity Footprint
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    {hoveredPointIdx !== null
                      ? `${curvePoints[hoveredPointIdx].label}: ${curvePoints[hoveredPointIdx].value} recorded`
                      : `${totalActivityItems} total items across modules`}
                  </p>
                </div>
                <Link
                  to="/analytics"
                  aria-label="Open Analytics"
                  className="h-7 w-7 rounded-full border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-2">
                <svg
                  viewBox={`0 0 ${chartWidth} 118`}
                  className="w-full h-32 overflow-visible"
                  role="img"
                  aria-label={`Activity footprint chart across ${moduleSeries.length} modules`}
                >
                  <defs>
                    <linearGradient id="indigoAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7C5CFC" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#7C5CFC" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[28, 64, 100].map((yLine) => (
                    <line
                      key={yLine}
                      x1="12"
                      y1={yLine}
                      x2={chartWidth - 12}
                      y2={yLine}
                      stroke="currentColor"
                      strokeDasharray="3 4"
                      className="text-slate-200 dark:text-white/10"
                    />
                  ))}
                  <path d={areaPath} fill="url(#indigoAreaFill)" opacity="0.45" />
                  {curvePoints.map((pt, idx) => {
                    const active = hoveredPointIdx === idx;
                    const barHeight = Math.max(6, chartBottom - pt.y);
                    return (
                      <rect
                        key={`bar-${pt.label}`}
                        x={pt.x - 7}
                        y={pt.y}
                        width={14}
                        height={barHeight}
                        rx={5}
                        fill={active ? "#F59E0B" : "#FBBF24"}
                        fillOpacity={active ? 0.92 : 0.72}
                        className="transition-all duration-200 pointer-events-none"
                      />
                    );
                  })}
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#0EA5E9"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {curvePoints.map((pt, idx) => {
                    const active = hoveredPointIdx === idx;
                    return (
                      <g
                        key={pt.label}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredPointIdx(idx)}
                        onMouseLeave={() => setHoveredPointIdx(null)}
                      >
                        {active && (
                          <line
                            x1={pt.x}
                            y1={pt.y}
                            x2={pt.x}
                            y2={chartBottom}
                            stroke="#0EA5E9"
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={active ? 5 : 3.5}
                          fill={active ? "#0EA5E9" : "#FFFFFF"}
                          stroke="#0EA5E9"
                          strokeWidth="2"
                        />
                        <text
                          x={pt.x}
                          y="114"
                          textAnchor="middle"
                          className="fill-slate-400 dark:fill-slate-500 text-[9.5px]"
                        >
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Card 2 (4 cols): Workload Bars */}
            <div className={cn(cardSurface, "md:col-span-4 p-5 flex flex-col justify-between")}>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                    Workload
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    {hoveredBarIndex !== null
                      ? `${moduleSeries[hoveredBarIndex].label}: ${moduleSeries[hoveredBarIndex].value}`
                      : "Module breakdown"}
                  </p>
                </div>
                <Link
                  to="/learning-resources"
                  aria-label="Open Learning Hub"
                  className="h-7 w-7 rounded-full border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="h-28 flex items-end justify-between gap-2 pt-3 pb-1 border-b border-dashed border-slate-200/80 dark:border-white/10">
                {moduleSeries.slice(0, 5).map((bar, idx) => {
                  const heightPct =
                    bar.value > 0
                      ? Math.max(18, Math.round((bar.value / maxSeriesVal) * 100))
                      : 10;
                  const isActive = hoveredBarIndex === idx;
                  return (
                    <button
                      key={bar.label}
                      type="button"
                      onMouseEnter={() => setHoveredBarIndex(idx)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                      onFocus={() => setHoveredBarIndex(idx)}
                      onBlur={() => setHoveredBarIndex(null)}
                      aria-label={`${bar.label}: ${bar.value}`}
                      className="flex-1 h-full flex flex-col justify-end items-center gap-1 focus-visible:outline-none"
                    >
                      <span
                        className={cn(
                          "text-[10px] font-semibold tabular-nums",
                          isActive || bar.value > 0
                            ? "text-slate-700 dark:text-slate-200"
                            : "text-slate-400/70"
                        )}
                      >
                        {bar.value}
                      </span>
                      <div
                        className={cn(
                          "w-full max-w-[24px] rounded-xl transition-all duration-300",
                          isActive &&
                            "bg-gradient-to-t from-[#3B82F6] to-[#6366F1] shadow-[0_6px_14px_-4px_rgba(99,102,241,0.55)]"
                        )}
                        style={{
                          height: `${heightPct}%`,
                          ...(isActive
                            ? {}
                            : {
                                background:
                                  bar.value > 0
                                    ? `linear-gradient(180deg, ${bar.accent} 0%, ${bar.accent}B8 100%)`
                                    : "rgba(148, 163, 184, 0.22)",
                              }),
                          opacity:
                            hoveredBarIndex !== null && !isActive ? 0.55 : 1,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 text-[10px] text-slate-500 dark:text-slate-400">
                {moduleSeries.slice(0, 5).map((b) => (
                  <span key={b.label} className="flex-1 text-center truncate">
                    {b.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Card 3 (3 cols): Profile Health Semi-Circular Gauge */}
            <div className={cn(cardSurface, "md:col-span-3 p-5 flex flex-col justify-between")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                    Profile Health
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    {onbInfo?.completion
                      ? `${onbInfo.completion.completedCount}/${onbInfo.completion.totalCoreCount} core sections`
                      : `${profileChecks.filter(Boolean).length}/${profileChecks.length} core sections`}
                  </p>
                </div>
                {setActiveSection && (
                  <button
                    type="button"
                    onClick={() => setActiveSection("profile")}
                    aria-label="Edit Profile Details"
                    className="h-7 w-7 rounded-full border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="relative flex flex-col items-center justify-center my-1">
                <svg
                  viewBox="0 0 140 84"
                  className="w-36 h-24 overflow-visible"
                  role="img"
                  aria-label={`Profile completion ${profileCompletion}%`}
                >
                  <defs>
                    <linearGradient id="profileGaugeGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#F59E0B" />
                      <stop offset="50%" stopColor="#00C4B8" />
                      <stop offset="100%" stopColor="#7C5CFC" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 14 70 A 56 56 0 0 1 126 70"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="14"
                    strokeLinecap="round"
                    className="text-slate-100 dark:text-white/10"
                  />
                  <path
                    d="M 14 70 A 56 56 0 0 1 126 70"
                    fill="none"
                    stroke="url(#profileGaugeGrad)"
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeDasharray={`${gaugeProgress} ${gaugeArcLength}`}
                  />
                </svg>
                <span className="-mt-7 rounded-full bg-[#00C4B8] text-white px-3 py-0.5 text-xs font-semibold shadow-sm tabular-nums">
                  {profileCompletion}%
                </span>
              </div>

              <div className="space-y-2 pt-1">
                {/* Estateo-inspired segmented pill progress ticks */}
                <div
                  className="grid grid-cols-10 gap-1"
                  aria-hidden="true"
                  title={`${profileCompletion}% complete`}
                >
                  {Array.from({ length: 10 }, (_, tickIdx) => {
                    const filled = (tickIdx + 1) * 10 <= profileCompletion;
                    return (
                      <span
                        key={tickIdx}
                        className={cn(
                          "h-3 rounded-[3px] transition-colors",
                          filled
                            ? "bg-emerald-500 dark:bg-emerald-400"
                            : "bg-slate-100 dark:bg-white/10"
                        )}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Profile</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {profileCompletion >= 80 ? "Complete" : "In progress"}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Phase 1 Network, Messages, Study Groups & Unified Activity Feed */}
          {widgetVisible("peopleSuggestions") && (
          <motion.div
            variants={itemVariants}
            style={{ order: widgetFlexOrder("peopleSuggestions", 2) }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {/* Student Network & Suggestions */}
            <div className={cn(cardSurface, "p-5 space-y-3.5")}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[#7C5CFC]" aria-hidden="true" />
                    People &amp; Connections
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {cmdData.social?.connectionStats?.acceptedCount ?? 0} connected ·{" "}
                    {cmdData.social?.connectionStats?.incomingCount ?? 0} incoming requests
                  </p>
                </div>
                <Link
                  to="/people"
                  className="text-xs font-medium text-[#7C5CFC] hover:underline shrink-0"
                >
                  Open People
                </Link>
              </div>

              {cmdLoading ? (
                <SkeletonList rows={3} />
              ) : (cmdData.social?.incomingRequests?.length ?? 0) > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Pending Requests
                  </p>
                  {cmdData.social!.incomingRequests.slice(0, 2).map((reqItem: any) => (
                    <div
                      key={reqItem._id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 p-2.5"
                    >
                      <Link to={`/profile/${reqItem.user._id}`} className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={reqItem.user.avatar_url} />
                          <AvatarFallback>{(reqItem.user.full_name || "S").charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{reqItem.user.full_name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{reqItem.user.university || "Student"}</p>
                        </div>
                      </Link>
                      <Button
                        size="sm"
                        className="h-7 px-2.5 text-xs shrink-0"
                        onClick={() => handleQuickAccept(reqItem._id, reqItem.user.full_name)}
                      >
                        <Check className="h-3 w-3 mr-1" />
                        Accept
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}

              {(cmdData.social?.suggestions?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={Users}
                  title="Explore your campus network"
                  description="Find classmates by college, department, or shared skills."
                  actionLabel="Discover People"
                  onAction={() => navigate("/people")}
                />
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Suggested Peers
                  </p>
                  {cmdData.social!.suggestions.slice(0, 3).map((peer: any) => (
                    <div
                      key={peer._id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2"
                    >
                      <Link to={`/profile/${peer._id}`} className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={peer.avatar_url} />
                          <AvatarFallback>{(peer.full_name || "S").charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                            {peer.full_name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {peer.suggestionReason || peer.university || "Student"}
                          </p>
                        </div>
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs shrink-0"
                        disabled={connectingId === peer._id}
                        onClick={() => handleQuickConnect(peer._id, peer.full_name)}
                      >
                        Connect
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Messages & Invitations */}
            <div className={cn(cardSurface, "p-5 space-y-3.5")}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#00C4B8]" aria-hidden="true" />
                    Messages &amp; Invites
                    {(cmdData.social?.messagingSummary?.unreadCount ?? 0) > 0 && (
                      <Badge className="h-5 px-1.5 text-[10px]">
                        {cmdData.social!.messagingSummary.unreadCount} unread
                      </Badge>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Direct conversations &amp; pending invitations
                  </p>
                </div>
                <Link to="/messages" className="text-xs font-medium text-[#7C5CFC] hover:underline shrink-0">
                  Inbox
                </Link>
              </div>

              {cmdLoading ? (
                <SkeletonList rows={3} />
              ) : (cmdData.social?.messagingSummary?.recentConversations?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No direct chats yet"
                  description="Start a 1:1 conversation from any student's profile or Connections list."
                />
              ) : (
                <div className="space-y-2">
                  {cmdData.social!.messagingSummary.recentConversations.slice(0, 3).map((conv: any) => (
                    <Link
                      key={conv._id}
                      to={`/messages?conversationId=${conv._id}`}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={conv.otherUser?.avatar_url} />
                          <AvatarFallback>
                            {(conv.otherUser?.full_name || "S").charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {conv.otherUser?.full_name || "Student"}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {conv.lastMessage?.content || "Open chat"}
                          </p>
                        </div>
                      </div>
                      {conv.unreadCount > 0 && (
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          {conv.unreadCount}
                        </Badge>
                      )}
                    </Link>
                  ))}
                </div>
              )}

              {(cmdData.social?.invitations?.receivedPending?.length ?? 0) > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Mail className="h-3 w-3" /> Pending Group Invites
                    </span>
                    <Link to="/people?tab=invitations" className="text-[11px] text-[#7C5CFC] hover:underline">
                      Manage
                    </Link>
                  </div>
                  {cmdData.social!.invitations.receivedPending.slice(0, 2).map((inv: any) => (
                    <Link
                      key={inv._id}
                      to={`/invite/${inv.token}`}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50/80 dark:bg-white/[0.03] hover:bg-slate-100/80"
                    >
                      <span className="truncate font-medium">
                        {inv.studyGroup?.name || "Study Group Invite"}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
          )}

          {/* My Study Groups & Unified Cross-Module Activity Feed */}
          <motion.div variants={itemVariants} style={{ order: 3 }} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* My Study Groups */}
            <div className={cn(cardSurface, "p-5 space-y-3")}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#7C5CFC]" aria-hidden="true" />
                  My Study Groups
                </h3>
                <Link to="/study-groups" className="text-xs font-medium text-[#7C5CFC] hover:underline">
                  All Groups
                </Link>
              </div>
              {cmdLoading ? (
                <SkeletonList rows={2} />
              ) : (cmdData.social?.studyGroups?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="Join a study group"
                  description="Collaborate in subject-focused study rooms with shared resources and sessions."
                  actionLabel="Browse Groups"
                  onAction={() => navigate("/study-groups")}
                />
              ) : (
                <div className="space-y-2">
                  {cmdData.social!.studyGroups.slice(0, 3).map((g: any) => (
                    <Link
                      key={g._id}
                      to={`/study-groups/${g._id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{g.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {g.category} · {g.member_count}/{g.member_limit} members
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                        {g.myRole}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Unified Activity Feed */}
            <div className={cn(cardSurface, "p-5 space-y-3")}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#00C4B8]" aria-hidden="true" />
                  Activity Feed
                </h3>
                <Link to="/notifications" className="text-xs font-medium text-[#7C5CFC] hover:underline">
                  All Activity
                </Link>
              </div>
              {cmdLoading ? (
                <SkeletonList rows={3} />
              ) : cmdData.activityFeed.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No recent activity"
                  description="Your connections, study group updates, and event activity will appear here."
                />
              ) : (
                <div className="space-y-2">
                  {cmdData.activityFeed.slice(0, 4).map((act) => (
                    <Link
                      key={act.id}
                      to={act.href}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2 hover:bg-slate-50/70 dark:hover:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate text-slate-900 dark:text-white">
                          {act.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {act.subtitle}
                          {act.timestamp ? ` · ${formatDistanceToNow(new Date(act.timestamp), { addSuffix: true })}` : ""}
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </motion.div>

          {/* Phase 2: Communities, Spaces, Q&A & Sessions */}
          <motion.div variants={itemVariants} style={{ order: 4 }} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* My Communities & Recommended */}
            <div className={cn(cardSurface, "p-5 space-y-3.5")}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#7C5CFC]" aria-hidden="true" />
                    Communities &amp; Spaces
                    {(cmdData.social?.communities?.pendingJoinRequestsCount ?? 0) > 0 && (
                      <Badge className="h-5 px-1.5 text-[10px]">
                        {cmdData.social!.communities!.pendingJoinRequestsCount} join reqs
                      </Badge>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Subject hubs, role spaces &amp; upcoming community sessions
                  </p>
                </div>
                <Link to="/communities" className="text-xs font-medium text-[#7C5CFC] hover:underline shrink-0">
                  Discover
                </Link>
              </div>

              {cmdLoading ? (
                <SkeletonList rows={3} />
              ) : (cmdData.social?.communities?.myCommunities?.length ?? 0) > 0 ? (
                <div className="space-y-2">
                  {cmdData.social!.communities!.myCommunities.slice(0, 3).map((comm: any) => (
                    <Link
                      key={comm._id}
                      to={`/communities/${comm.slug}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                          {comm.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {comm.category} · {comm.spaceCount || 0} spaces · {comm.memberCount || 0} members
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                        {comm.myRole}
                      </Badge>
                    </Link>
                  ))}
                </div>
              ) : (cmdData.social?.communities?.recommended?.length ?? 0) > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recommended Communities
                  </p>
                  {cmdData.social!.communities!.recommended.slice(0, 3).map((comm: any) => (
                    <Link
                      key={comm._id}
                      to={`/communities/${comm.slug}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                          {comm.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {comm.category} · {comm.memberCount || 0} members
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Layers}
                  title="Join a subject community"
                  description="Explore subject communities with organized spaces for Q&A, resources, and workshops."
                  actionLabel="Explore Communities"
                  onAction={() => navigate("/communities")}
                />
              )}

              {(cmdData.social?.communities?.invitations?.length ?? 0) > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Mail className="h-3 w-3" /> Community Invitations
                    </span>
                    <Link to="/communities?tab=invitations" className="text-[11px] text-[#7C5CFC] hover:underline">
                      Review ({cmdData.social!.communities!.invitations.length})
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Community Discussions, Q&A & Sessions */}
            <div className={cn(cardSurface, "p-5 space-y-3.5")}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#00C4B8]" aria-hidden="true" />
                    Community Discussions &amp; Q&amp;A
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Recent threads, open questions &amp; sessions across your spaces
                  </p>
                </div>
                <Link to="/communities?tab=mine" className="text-xs font-medium text-[#7C5CFC] hover:underline shrink-0">
                  Spaces
                </Link>
              </div>

              {cmdLoading ? (
                <SkeletonList rows={3} />
              ) : (cmdData.social?.communities?.recentDiscussions?.length ?? 0) === 0 &&
                (cmdData.social?.communities?.unansweredQuestions?.length ?? 0) === 0 &&
                (cmdData.social?.communities?.upcomingSessions?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No community threads yet"
                  description="Join a community space to follow discussions, answer peer questions, and attend live sessions."
                  actionLabel="Browse Communities"
                  onAction={() => navigate("/communities")}
                />
              ) : (
                <div className="space-y-2">
                  {(cmdData.social?.communities?.unansweredQuestions || []).slice(0, 2).map((q: any) => (
                    <Link
                      key={`q-${q._id}`}
                      to={
                        q.communityId?.slug
                          ? `/communities/${q.communityId.slug}?space=${q.spaceId?.slug || ''}&post=${q._id}`
                          : '/communities'
                      }
                      className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/70 dark:border-amber-500/20 bg-amber-50/40 dark:bg-amber-500/5 px-3 py-2 hover:bg-amber-50/80 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                          {q.title || q.content}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Open Q&amp;A · {q.communityId?.name || 'Community'}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-700 dark:text-amber-300 shrink-0">
                        Needs Answer
                      </Badge>
                    </Link>
                  ))}
                  {(cmdData.social?.communities?.recentDiscussions || []).slice(0, 2).map((d: any) => (
                    <Link
                      key={`d-${d._id}`}
                      to={
                        d.communityId?.slug
                          ? `/communities/${d.communityId.slug}?space=${d.spaceId?.slug || ''}&post=${d._id}`
                          : '/communities'
                      }
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                          {d.title || d.content}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {d.spaceId?.name || 'Discussion'} · {d.communityId?.name || 'Community'}
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                  {(cmdData.social?.communities?.upcomingSessions || []).slice(0, 1).map((sess: any) => (
                    <Link
                      key={`s-${sess.kind}-${sess._id}`}
                      to={sess.kind === 'classroom' ? `/classrooms/${sess._id}` : `/events/${sess._id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Calendar className="h-3.5 w-3.5 text-[#7C5CFC] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{sess.title}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {sess.kind === 'classroom' ? 'Classroom' : 'Event'} · {sess.communityId?.name || 'Community'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </motion.div>

          {/* Phase 3: Live Classrooms, Study Rooms & Recent Learning */}
          <motion.div
            variants={itemVariants}
            style={{ order: 5 }}
            className="rounded-[24px] bg-white dark:bg-card border border-slate-100 dark:border-white/10 p-5 sm:p-6 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.06)] space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                  <Radio className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Live Classrooms &amp; Study Rooms
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Active live sessions, peer study rooms, invites, and recent recaps
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" className="rounded-full h-8 text-xs" onClick={() => navigate("/study-rooms")}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Study Rooms
                </Button>
                <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs" onClick={() => navigate("/classrooms")}>
                  All Sessions <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>

            {((cmdData.social?.learningLive?.liveNow?.length || 0) === 0 &&
              (cmdData.social?.learningLive?.myStudyRooms?.length || 0) === 0 &&
              (cmdData.social?.learningLive?.upcomingClasses?.length || 0) === 0 &&
              (cmdData.social?.learningLive?.classroomInvitations?.length || 0) === 0) ? (
              <EmptyState
                icon={Video}
                title="No live classrooms or study rooms right now"
                description="Join an upcoming classroom, open a collaborative study room with a shared timer, or review past session notes."
                actionLabel="Explore Virtual Classrooms"
                onAction={() => navigate("/classrooms")}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[
                  ...(cmdData.social?.learningLive?.liveNow || []).slice(0, 2).map((item: any) => ({
                    ...item,
                    _badge: "Live Now",
                    _badgeCls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
                    _href: `/classroom/${item._id}`,
                  })),
                  ...(cmdData.social?.learningLive?.myStudyRooms || []).slice(0, 2).map((item: any) => ({
                    ...item,
                    _badge: `Study Room${item.studyRoomType ? ` · ${item.studyRoomType}` : ""}`,
                    _badgeCls: "bg-primary/10 text-primary border-primary/20",
                    _href: `/classroom/${item._id}`,
                  })),
                  ...(cmdData.social?.learningLive?.upcomingClasses || []).slice(0, 2).map((item: any) => ({
                    ...item,
                    _badge: "Upcoming",
                    _badgeCls: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
                    _href: `/class-preview/${item._id}`,
                  })),
                ]
                  .filter((v, idx, arr) => arr.findIndex((x) => x._id === v._id) === idx)
                  .slice(0, 4)
                  .map((sess: any) => (
                    <Link
                      key={sess._id}
                      to={sess._href}
                      className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className={cn("text-[10px] rounded-full capitalize", sess._badgeCls)}>
                            {sess._badge}
                          </Badge>
                          <span className="text-[11px] text-slate-400">
                            {sess.scheduled_at ? format(new Date(sess.scheduled_at), "MMM d · HH:mm") : "Instant"}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {sess.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {sess.subject || "General"} · Host: {sess.host_id?.full_name || sess.host_id?.username || "Instructor"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-xs text-primary font-medium pt-1">
                        <span>{sess._badge === "Live Now" ? "Enter Live Room" : "Open Details"}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                    </Link>
                  ))}
              </div>
            )}

            {((cmdData.social?.learningLive?.classroomInvitations?.length || 0) > 0 ||
              (cmdData.social?.learningLive?.recentLearningActivity?.length || 0) > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
                {(cmdData.social?.learningLive?.classroomInvitations || []).slice(0, 2).map((inv: any) => (
                  <Link
                    key={inv._id}
                    to={`/invite/${inv.token}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 px-3 py-2 text-xs hover:bg-amber-50 transition"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        Invite: {inv.classroom?.title || "Live Session"}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        From {inv.inviter?.full_name || inv.inviter?.username || "Peer"}
                      </p>
                    </div>
                    <Badge className="shrink-0 text-[10px]">Accept</Badge>
                  </Link>
                ))}
                {(cmdData.social?.learningLive?.recentLearningActivity || []).slice(0, 2).map((rec: any) => (
                  <Link
                    key={`rec-${rec._id}`}
                    to={`/classroom/${rec._id}/recap`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/[0.04] transition"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        Recap: {rec.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {rec.sharedNotes ? "Includes collaborative notes" : "View attendance & polls"}
                      </p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </motion.div>

          {/* Events, Personal Reminders & Campus Activity */}
          <motion.div
            variants={itemVariants}
            style={{ order: 6 }}
            className="rounded-[24px] bg-white dark:bg-card border border-slate-100 dark:border-white/10 p-5 sm:p-6 shadow-[0_6px_28px_-8px_rgba(15,23,42,0.06)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Events, Reminders &amp; Schedule
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Registered events, private reminders, community activities &amp; invitations
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" className="rounded-full h-8 text-xs" onClick={() => navigate("/events/create")}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Create Event
                </Button>
                <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs" onClick={() => navigate("/calendar")}>
                  Open Calendar <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>

            {((cmdData.social?.eventsOverview?.upcomingRegistered?.length || 0) === 0 &&
              (cmdData.social?.eventsOverview?.recommended?.length || 0) === 0 &&
              (cmdData.social?.eventsOverview?.todayReminders?.length || 0) === 0 &&
              (cmdData.social?.eventsOverview?.invitations?.length || 0) === 0) ? (
              <EmptyState
                icon={Calendar}
                title="No upcoming campus events or reminders"
                description="Browse hackathons, workshops, or community events, or add private study reminders to your personal schedule."
                actionLabel="Browse Events & Calendar"
                onAction={() => navigate("/events")}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {(cmdData.social?.eventsOverview?.upcomingRegistered || [])
                  .slice(0, 2)
                  .map((ev: any) => (
                    <Link
                      key={`reg-${ev._id}`}
                      to={`/events/${ev._id}`}
                      className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className="text-[10px] rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 capitalize">
                            {ev.registrationStatus || "Registered"}
                          </Badge>
                          <span className="text-[11px] text-slate-400">
                            {ev.startDate ? format(new Date(ev.startDate), "MMM d") : "TBA"}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {ev.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {ev.isVirtual ? "Online" : ev.venue || "Campus"} · {ev.communityId?.name || ev.hostName || "Campus Event"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-xs text-primary font-medium pt-1">
                        <span>View Event &amp; QR Pass</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                    </Link>
                  ))}

                {(cmdData.social?.eventsOverview?.recommended || [])
                  .slice(0, 2)
                  .map((ev: any) => (
                    <Link
                      key={`rec-ev-${ev._id}`}
                      to={`/events/${ev._id}`}
                      className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className="text-[10px] rounded-full capitalize">
                            Recommended
                          </Badge>
                          <span className="text-[11px] text-slate-400">
                            {ev.startDate ? format(new Date(ev.startDate), "MMM d") : "TBA"}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {ev.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {ev.eventMode === "online" || ev.isVirtual ? "Online" : ev.venue || "Campus"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-xs text-primary font-medium pt-1">
                        <span>RSVP &amp; Details</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                    </Link>
                  ))}
              </div>
            )}

            {((cmdData.social?.eventsOverview?.todayReminders?.length || 0) > 0 ||
              (cmdData.social?.eventsOverview?.invitations?.length || 0) > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
                {(cmdData.social?.eventsOverview?.todayReminders || []).slice(0, 2).map((rem: any) => (
                  <Link
                    key={`rem-${rem._id}`}
                    to="/calendar"
                    className="flex items-center justify-between gap-2 rounded-xl border border-rose-200/60 dark:border-rose-500/20 bg-rose-50/40 dark:bg-rose-500/10 px-3 py-2 text-xs hover:bg-rose-50 transition"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        Reminder: {rem.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Due {rem.dueAt ? formatRegionalDateTime(rem.dueAt) : "Soon"}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-[10px] capitalize">{rem.category}</Badge>
                  </Link>
                ))}
                {(cmdData.social?.eventsOverview?.invitations || []).slice(0, 2).map((inv: any) => (
                  <Link
                    key={`ev-inv-${inv._id}`}
                    to={`/invite/${inv.token}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/70 dark:border-amber-500/20 bg-amber-50/60 dark:bg-amber-500/10 px-3 py-2 text-xs hover:bg-amber-50 transition"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        Event Invite: {inv.event?.title || "Campus Event"}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        From {inv.inviter?.full_name || inv.inviter?.username || "Organizer"}
                      </p>
                    </div>
                    <Badge className="shrink-0 text-[10px]">Accept</Badge>
                  </Link>
                ))}
              </div>
            )}
          </motion.div>

          {/* Phase 6: Learning Workspace, Subjects, Notes, Planner & Academic Tasks */}
          {widgetVisible("learningSummary") && (
            <motion.div variants={itemVariants} style={{ order: widgetFlexOrder("learningSummary", 7) }}>
              <LearningCommandSection
                learning={cmdData.social?.learningWorkspaceOverview}
              />
            </motion.div>
          )}

          {/* Phase 5: Opportunities, Applications, Placement Drives, Career Profile, Prep & Alumni */}
          {widgetVisible("careerSummary") && (
            <motion.div variants={itemVariants} style={{ order: widgetFlexOrder("careerSummary", 8) }}>
              <CareerCommandSection
                career={cmdData.social?.careerOverview}
                onRefresh={refetchCmd}
              />
            </motion.div>
          )}

          {/* Phase 7: StudentHub AI Assistant */}
          {widgetVisible("aiQuickWidget") && (
            <motion.div variants={itemVariants} style={{ order: 9 }}>
              <AICommandSection ai={cmdData.social?.aiAssistantOverview} />
            </motion.div>
          )}
        </div>

        {/* ============================================================
            RIGHT RAIL (4 Cols): GRADIENT SCHEDULE + RECENT ACTIONS / NOTIFICATIONS
           ============================================================ */}
        <div className="xl:col-span-4 space-y-5 min-w-0">
          {/* Vibrant Teal-to-Cobalt Gradient Schedule Panel */}
          {widgetVisible("scheduleCalendar") && (
          <motion.div
            variants={itemVariants}
            className="rounded-[24px] bg-gradient-to-br from-[#00C4B8] via-[#0B8FE6] to-[#4A6CF7] text-white p-5 sm:p-6 shadow-[0_18px_40px_-14px_rgba(11,143,230,0.45)]"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-semibold tracking-tight">Schedule</h2>
              <div className="flex items-center gap-1.5">
                <Link
                  to="/calendar"
                  className="rounded-full px-3 py-1.5 text-xs font-medium bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm border border-white/25 transition-colors"
                >
                  Calendar
                </Link>
                <Link
                  to="/events"
                  className="rounded-full px-3 py-1.5 text-xs font-medium bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm border border-white/20 transition-colors"
                >
                  Events
                </Link>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-medium text-white/90 mb-3">
              <span>{format(today, "MMMM, yyyy")}</span>
              {selectedDay && (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="underline text-white/90 hover:text-white"
                >
                  Show all ({cmdData.upcomingTimeline.length})
                </button>
              )}
            </div>

            <div className="grid grid-cols-7 gap-1 mb-5">
              {weekDays.map((day) => {
                const isToday = isSameDay(day, today);
                const isSelected = selectedDay ? isSameDay(day, selectedDay) : false;
                const hasEvent = cmdData.upcomingTimeline.some((item) =>
                  isSameDay(new Date(item.date), day)
                );
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() =>
                      setSelectedDay((prev) =>
                        prev && isSameDay(prev, day) ? null : day
                      )
                    }
                    className={cn(
                      "flex flex-col items-center justify-center py-2 rounded-2xl transition-all text-center",
                      isSelected || (isToday && !selectedDay)
                        ? "bg-white text-[#0B2545] shadow-md font-semibold"
                        : "text-white/85 hover:bg-white/15"
                    )}
                  >
                    <span className="text-[10px] opacity-80">
                      {format(day, "EEE")}
                    </span>
                    <span className="text-sm font-semibold tabular-nums mt-0.5">
                      {format(day, "d")}
                    </span>
                    <span
                      className={cn(
                        "mt-1 h-1 w-1 rounded-full",
                        hasEvent
                          ? isSelected || (isToday && !selectedDay)
                            ? "bg-[#7C5CFC]"
                            : "bg-white"
                          : "opacity-0"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>

            {cmdLoading ? (
              <div className="space-y-3">
                <div className="h-16 rounded-2xl bg-white/15 animate-pulse" />
                <div className="h-16 rounded-2xl bg-white/15 animate-pulse" />
              </div>
            ) : visibleTimeline.length === 0 ? (
              <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-5 text-center space-y-2.5">
                <Calendar className="h-7 w-7 mx-auto text-white/90" aria-hidden="true" />
                <p className="text-sm font-medium">
                  {selectedDay
                    ? `No sessions on ${format(selectedDay, "MMM d")}`
                    : "No upcoming sessions or events"}
                </p>
                <p className="text-xs text-white/80 leading-relaxed">
                  Registered events, virtual classrooms, and mentor bookings will appear here.
                </p>
                <div className="pt-1">
                  <Link
                    to="/classrooms"
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium bg-white text-[#0B2545] hover:bg-white/90 transition-colors"
                  >
                    <span>Browse Classrooms</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-0.5">
                {visibleTimeline.map((item) => {
                  const Icon = timelineIcon(item.type);
                  return (
                    <Link
                      key={item.id}
                      to={item.href}
                      className="group flex items-center gap-3 rounded-2xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/25 p-3 transition-all"
                    >
                      <div className="h-9 w-9 rounded-full bg-white text-[#0B2545] flex items-center justify-center shrink-0 shadow-xs">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-white/85 truncate">
                          {formatRegionalDateTime(item.date)}
                          {item.meta ? ` · ${item.meta}` : ""}
                        </p>
                      </div>
                      <Badge className="bg-white/20 hover:bg-white/25 text-white border-0 text-[10px] shrink-0">
                        {item.badge}
                      </Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </motion.div>
          )}

          {/* Recommended Next Steps (CRM Soft Bordered To-Do Card Rows) */}
          {widgetVisible("supportUpdates") && (
            <motion.div variants={itemVariants} className={cn(cardSurface, "p-5 space-y-3")}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <LifeBuoy className="h-4 w-4 text-[#7C5CFC]" aria-hidden="true" />
                  Help &amp; Support
                </h3>
                <div className="flex items-center gap-2 text-xs">
                  <Link to="/help" className="text-slate-500 hover:text-primary">
                    Help Center
                  </Link>
                  <Link to="/support" className="font-medium text-[#7C5CFC] hover:underline">
                    Tickets
                  </Link>
                </div>
              </div>
              {recentTickets.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Need guidance or found a bug? Browse the Help Center or submit a private support request.
                </p>
              ) : (
                <div className="space-y-2">
                  {recentTickets.slice(0, 2).map((tk) => (
                    <Link
                      key={tk._id}
                      to="/support"
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-white/10 p-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {tk.subject}
                      </span>
                      <Badge variant="outline" className="text-[10px] shrink-0 capitalize">
                        {String(tk.status || "open").replace(/_/g, " ")}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </motion.div>
          )}
          <motion.div variants={itemVariants} className={cn(cardSurface, "p-5")}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#7C5CFC]" aria-hidden="true" />
                Recommended Next Steps
              </h3>
            </div>
            {cmdLoading ? (
              <SkeletonList rows={2} />
            ) : nextActions.length === 0 ? (
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Core workspace ready</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Profile, resume, quizzes, and team collaboration are active.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {nextActions.map((act) =>
                  act.section && setActiveSection ? (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setActiveSection(act.section)}
                      className="w-full text-left flex items-center gap-3 rounded-xl border border-slate-100/90 dark:border-white/10 bg-slate-50/65 dark:bg-white/[0.03] px-3 py-2.5 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {act.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {act.detail}
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    </button>
                  ) : (
                    <Link
                      key={act.id}
                      to={act.href || "/dashboard"}
                      className="flex items-center gap-3 rounded-xl border border-slate-100/90 dark:border-white/10 bg-slate-50/65 dark:bg-white/[0.03] px-3 py-2.5 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <div className="h-8 w-8 rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300 flex items-center justify-center shrink-0">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {act.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {act.detail}
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    </Link>
                  )
                )}
              </div>
            )}
          </motion.div>

          {/* Notifications Card (CRM Soft Bordered Activity Feed Rows) */}
          <motion.div variants={itemVariants} className={cn(cardSurface, "p-5")}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#00C4B8]" aria-hidden="true" />
                Notifications
              </h3>
              {setActiveSection && (
                <button
                  type="button"
                  onClick={() => setActiveSection("notifications")}
                  className="text-xs font-medium text-[#7C5CFC] hover:underline rounded px-1"
                >
                  View all
                </button>
              )}
            </div>
            {cmdLoading ? (
              <SkeletonList rows={2} />
            ) : cmdData.notifications.length === 0 ? (
              <EmptyState
                icon={Bell}
                title="All caught up"
                description="No recent notifications right now."
              />
            ) : (
              <ul className="space-y-2">
                {cmdData.notifications.map((notif) => (
                  <li
                    key={notif._id}
                    className="rounded-xl border border-slate-100/90 dark:border-white/10 bg-slate-50/65 dark:bg-white/[0.03] px-3 py-2.5 flex items-start gap-2.5"
                  >
                    <div
                      className={cn(
                        "h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                        notif.isRead
                          ? "bg-slate-100 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500"
                          : "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"
                      )}
                    >
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-xs leading-snug",
                          notif.isRead
                            ? "text-slate-500 dark:text-slate-400"
                            : "font-medium text-slate-900 dark:text-white"
                        )}
                      >
                        {notif.message}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                        {formatDistanceToNow(new Date(notif.createdAt), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>

          {/* Role-Gated Portals */}
          {(isHostUser(user) || isRecruiterUser(user) || isAdminUser(user)) && (
            <motion.div variants={itemVariants} className={cn(cardSurface, "p-5")}>
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <ShieldCheck className="h-4 w-4 text-[#7C5CFC]" aria-hidden="true" />
                Authorized Portals
              </h3>
              <div className="space-y-1.5">
                {isHostUser(user) && (
                  <Link
                    to="/host-dashboard"
                    className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors"
                  >
                    <Radio className="h-4 w-4 text-teal-500 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-900 dark:text-white">
                        Host Console
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Manage classrooms & analytics
                      </p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  </Link>
                )}
                {isRecruiterUser(user) && (
                  <Link
                    to="/recruiter/verify"
                    className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors"
                  >
                    <ShieldCheck className="h-4 w-4 text-sky-500 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-900 dark:text-white">
                        Recruiter Verification
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Verify recruiter access & status
                      </p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  </Link>
                )}
                {isAdminUser(user) && (
                  <div className="space-y-2 pt-1">
                    <Link
                      to="/admin"
                      className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <ShieldCheck className="h-4 w-4 text-violet-500 shrink-0" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-900 dark:text-white">
                          Admin Control Plane
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Platform moderation &amp; governance
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    </Link>
                    {adminSummary && (
                      <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-2.5 space-y-2 text-[11px]">
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Pending Approvals</span>
                          <Badge variant={adminSummary.contentApprovals.totalPending > 0 ? "default" : "secondary"} className="text-[10px] px-1.5 py-0">
                            {adminSummary.contentApprovals.totalPending}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span>Open Moderation Reports</span>
                          <Badge variant={adminSummary.moderation.totalPendingReports > 0 ? "destructive" : "secondary"} className="text-[10px] px-1.5 py-0">
                            {adminSummary.moderation.totalPendingReports}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <Link
                            to="/admin?section=reports"
                            className="text-center rounded-md border border-slate-200 dark:border-white/10 py-1 font-medium hover:bg-white dark:hover:bg-white/10 transition-colors"
                          >
                            Moderation
                          </Link>
                          <Link
                            to="/admin?section=announcements"
                            className="text-center rounded-md border border-slate-200 dark:border-white/10 py-1 font-medium hover:bg-white dark:hover:bg-white/10 transition-colors"
                          >
                            Announce
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
