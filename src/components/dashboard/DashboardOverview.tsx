import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { format, formatDistanceToNow } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { SectionHeader } from "@/components/ui/section-header";
import { ListItem } from "@/components/ui/list-item";
import { PageHeading } from "@/components/ui/typography";
import { ProgressIndicator } from "@/components/ui/progress";
import { Skeleton, SkeletonList } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { useAuth } from "@/hooks/useAuth";
import { useRecentModules } from "@/hooks/useRecentModules";
import { useCommandCenterData } from "@/hooks/useCommandCenterData";
import { isAdminUser, isHostUser, isRecruiterUser } from "@/config/navigation";
import {
  ArrowRight,
  Users,
  Lightbulb,
  Target,
  Calendar,
  Flame,
  BookOpen,
  FileText,
  Briefcase,
  Video,
  GraduationCap,
  CheckCircle2,
  Clock,
  Bell,
  ShieldCheck,
  Radio,
  Sparkles,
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
  const prefersReducedMotion = useReducedMotion();
  const { recentModules } = useRecentModules();
  const {
    data: cmdData,
    loading: cmdLoading,
    error: cmdError,
    refetch: refetchCmd,
  } = useCommandCenterData(targetUserId);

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
    Boolean(user?.email),
    Boolean(user?.university),
    Boolean(user?.degree || user?.graduation_year),
    Boolean(user?.avatar_url || user?.profilePicture),
  ];
  const profileCompletion = Math.round(
    (profileChecks.filter(Boolean).length / profileChecks.length) * 100
  );

  // Real derived recommended actions
  const nextActions: Array<{
    id: string;
    label: string;
    detail: string;
    href?: string;
    section?: string;
  }> = [];

  if (profileCompletion < 80) {
    nextActions.push({
      id: "profile",
      label: "Complete your student profile",
      detail: `${profileCompletion}% fields filled`,
      section: "profile",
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
      transition: { duration: 0.22, ease: "easeOut" },
    },
  };

  const placementValue = !cmdData.placement
    ? "—"
    : cmdData.placement.status === "active"
    ? `${cmdData.placement.readinessScore}%`
    : "Not started";

  const placementHelper = !cmdData.placement
    ? "Placement summary unavailable"
    : cmdData.placement.status === "active"
    ? `${cmdData.placement.dsaSolved} DSA solved · ${cmdData.placement.mocksCompleted} mocks`
    : "Start DSA or mock interview track";

  const quizHelper =
    cmdData.learning.quizAttempts > 0
      ? `${cmdData.learning.avgQuizScore}% avg · ${cmdData.learning.roadmapStepsDone} steps`
      : "No quiz attempts yet";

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

  return (
    <motion.div
      className="space-y-6"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Band 1: Welcome & Profile Summary + Primary CTA */}
      <motion.div variants={itemVariants} className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <PageHeading>
                {greeting}
                {firstName ? `, ${firstName}` : ""}
              </PageHeading>
              <StatusBadge status="success" label="Active" />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-muted-foreground">
              {user?.university && <span>{user.university}</span>}
              {user?.degree && (
                <>
                  {user?.university && <span aria-hidden="true">•</span>}
                  <span>{user.degree}</span>
                </>
              )}
              <span>
                {user?.university || user?.degree ? "• " : ""}Profile{" "}
                <strong className="font-medium text-foreground tabular-nums">
                  {profileCompletion}%
                </strong>{" "}
                complete
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {profileCompletion < 100 && setActiveSection && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveSection("profile")}
              >
                Edit Profile
              </Button>
            )}
            <Button size="sm" asChild>
              <Link to={primaryAction.href}>
                {primaryAction.label}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Error Alert if summary failed cleanly */}
        {(hasSummaryError || cmdError) && (
          <ErrorState
            title="Some workspace metrics could not be loaded"
            description={cmdError || "Check your connection or retry refreshing the dashboard."}
            onRetry={() => {
              onRetrySummary?.();
              refetchCmd();
            }}
          />
        )}

        {/* Real 4-Metric KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="Active Streak"
            value={
              stats.currentStreak !== null ? `${currentStreak}d` : "—"
            }
            helper={
              currentStreak > 0
                ? "Consecutive active days"
                : "Complete an activity today"
            }
            icon={Flame}
            loading={isLoading}
          />
          <StatCard
            label="Quizzes Completed"
            value={cmdData.learning.quizAttempts}
            helper={quizHelper}
            icon={Target}
            loading={combinedLoading}
            href="/quizzes"
          />
          <StatCard
            label="Placement Readiness"
            value={placementValue}
            helper={placementHelper}
            icon={Briefcase}
            loading={cmdLoading}
            href="/placement"
          />
          <StatCard
            label="Upcoming Schedule"
            value={cmdData.upcomingTimeline.length}
            helper={
              cmdData.upcomingTimeline.length > 0
                ? "Events, classrooms & sessions"
                : "No scheduled commitments"
            }
            icon={Calendar}
            loading={cmdLoading}
            href="/events"
          />
        </div>
      </motion.div>

      {/* Band 2: 12-Column Action Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Column (8 Cols) */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* A. Continue Previous Activity / Quick Launch */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                {recentModules.length > 0
                  ? "Continue where you left off"
                  : "Quick Start Workspace"}
              </CardTitle>
              {setActiveSection && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs h-8"
                  onClick={() => setActiveSection("links")}
                >
                  All shortcuts
                  <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              )}
            </CardHeader>
            <CardContent className="pt-0 space-y-2">
              {recentModules.length > 0 ? (
                recentModules.map((mod) => (
                  <ListItem
                    key={mod.href}
                    to={mod.href}
                    icon={Clock}
                    title={mod.label}
                    description={`Visited in ${mod.groupLabel}`}
                    trailing={
                      <span className="text-xs text-muted-foreground hidden sm:inline">
                        {formatDistanceToNow(mod.visitedAt, { addSuffix: true })}
                      </span>
                    }
                    showChevron
                  />
                ))
              ) : (
                <>
                  <ListItem
                    to="/resume-builder"
                    icon={FileText}
                    title="Build or upload your Resume"
                    description="Create ATS-ready resumes & cover letters"
                    showChevron
                  />
                  <ListItem
                    to="/study-groups"
                    icon={Users}
                    title="Join a Study Group"
                    description="Collaborate in peer study rooms"
                    showChevron
                  />
                  <ListItem
                    to="/events"
                    icon={Calendar}
                    title="Discover Hackathons & Events"
                    description="Register for campus workshops and competitions"
                    showChevron
                  />
                </>
              )}
            </CardContent>
          </Card>

          {/* B. Upcoming Activities & Deadlines */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                Upcoming Activities & Sessions
              </CardTitle>
              <Link
                to="/events"
                className="text-xs font-medium text-primary hover:underline"
              >
                Browse Events
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              {cmdLoading ? (
                <SkeletonList count={3} />
              ) : cmdData.upcomingTimeline.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No upcoming sessions or events"
                  description="Your registered events, scheduled virtual classrooms, and confirmed mentor sessions will appear here."
                  actionLabel="Explore Events"
                  actionHref="/events"
                />
              ) : (
                <div className="space-y-2">
                  {cmdData.upcomingTimeline.map((item) => (
                    <ListItem
                      key={item.id}
                      to={item.href}
                      icon={timelineIcon(item.type)}
                      title={item.title}
                      description={`${format(new Date(item.date), "EEE, MMM d · p")}${
                        item.meta ? ` · ${item.meta}` : ""
                      }`}
                      trailing={
                        <Badge variant="secondary" className="text-[11px] font-medium">
                          {item.badge}
                        </Badge>
                      }
                      showChevron
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* C. Learning, Career & Collaboration Snapshot */}
          <div className="space-y-3">
            <SectionHeader title="Module Snapshots" as="h2" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Learning Card */}
              <Card className="flex flex-col">
                <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Learning
                      </span>
                      <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                    </div>
                    <div className="space-y-2">
                      <ProgressIndicator
                        label="Avg Quiz Score"
                        value={cmdData.learning.avgQuizScore}
                        size="sm"
                      />
                      <p className="text-xs text-muted-foreground">
                        {cmdData.learning.studyGroups} study groups ·{" "}
                        {cmdData.learning.classroomsJoined} classrooms ·{" "}
                        {stats.notesCount ?? 0} notes
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" asChild className="w-full justify-between">
                    <Link to="/learning-resources">
                      Learning Hub
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>

              {/* Career & Resume Card */}
              <Card className="flex flex-col">
                <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Career & Resumes
                      </span>
                      <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                    </div>
                    {cmdLoading ? (
                      <Skeleton className="h-12 w-full" />
                    ) : cmdData.resumes.length > 0 ? (
                      <>
                        <p className="text-sm font-semibold text-foreground truncate">
                          {cmdData.resumes[0].title || "Untitled Resume"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {cmdData.resumes.length} saved{" "}
                          {cmdData.resumes.length === 1 ? "resume" : "resumes"}
                          {typeof cmdData.resumes[0].atsScore?.score === "number" &&
                          cmdData.resumes[0].atsScore.score > 0
                            ? ` · ATS ${cmdData.resumes[0].atsScore.score}/100`
                            : ""}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No resumes saved yet. Create a tailored resume or prepare for interviews.
                      </p>
                    )}
                  </div>
                  <Button variant="outline" size="sm" asChild className="w-full justify-between">
                    <Link to="/resume-builder">
                      Resume Suite
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>

              {/* Collaboration Card */}
              <Card className="flex flex-col">
                <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Collaboration
                      </span>
                      <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-foreground tabular-nums">
                      {stats.teamsCount ?? 0} Teams · {stats.ideasCount ?? 0} Ideas
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {stats.eventsCount ?? 0} event registrations ·{" "}
                      {achievements.filter((a) => !a.locked).length} unlocked badges
                    </p>
                  </div>
                  <Button variant="outline" size="sm" asChild className="w-full justify-between">
                    <Link to="/team-hunt">
                      Team Hunt
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>

        {/* Right Rail (4 Cols) */}
        <div className="lg:col-span-4 space-y-6 min-w-0">
          {/* 1. Recommended Next Actions */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                Recommended Next Steps
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-2">
              {cmdLoading ? (
                <SkeletonList count={3} />
              ) : nextActions.length === 0 ? (
                <div className="rounded-lg border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--status-success-fg)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Core workspace ready</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Your profile, resume, quizzes, and team setup are active. Continue practicing in Placement Hub.
                  </p>
                  <Button size="sm" variant="outline" asChild className="w-full mt-1">
                    <Link to="/placement">Open Placement Hub</Link>
                  </Button>
                </div>
              ) : (
                nextActions.map((act) =>
                  act.section && setActiveSection ? (
                    <ListItem
                      key={act.id}
                      onClick={() => setActiveSection(act.section)}
                      icon={Lightbulb}
                      title={act.label}
                      description={act.detail}
                      showChevron
                    />
                  ) : (
                    <ListItem
                      key={act.id}
                      to={act.href}
                      icon={ArrowRight}
                      title={act.label}
                      description={act.detail}
                      showChevron
                    />
                  )
                )
              )}
            </CardContent>
          </Card>

          {/* 2. Recent Notifications */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
                Notifications
              </CardTitle>
              {setActiveSection && (
                <button
                  type="button"
                  onClick={() => setActiveSection("notifications")}
                  className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1"
                >
                  View all
                </button>
              )}
            </CardHeader>
            <CardContent className="pt-0">
              {cmdLoading ? (
                <SkeletonList count={3} />
              ) : cmdData.notifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="All caught up"
                  description="No recent notifications right now."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {cmdData.notifications.map((notif) => (
                    <li key={notif._id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                          notif.isRead ? "bg-muted-foreground/30" : "bg-primary"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs leading-snug ${
                            notif.isRead
                              ? "text-muted-foreground"
                              : "font-medium text-foreground"
                          }`}
                        >
                          {notif.message}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {formatDistanceToNow(new Date(notif.createdAt), {
                            addSuffix: true,
                          })}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* 3. Role-Gated Portals (Shown Strictly When Authorized) */}
          {(isHostUser(user) || isRecruiterUser(user) || isAdminUser(user)) && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  Authorized Portals
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-2">
                {isHostUser(user) && (
                  <ListItem
                    to="/host-dashboard"
                    icon={Radio}
                    title="Host Console"
                    description="Manage hosted classrooms & analytics"
                    showChevron
                  />
                )}
                {isRecruiterUser(user) && (
                  <ListItem
                    to="/recruiter/verify"
                    icon={ShieldCheck}
                    title="Recruiter Verification"
                    description="Verify recruiter access & status"
                    showChevron
                  />
                )}
                {isAdminUser(user) && (
                  <ListItem
                    to="/admin"
                    icon={ShieldCheck}
                    title="Admin Control Plane"
                    description="Platform moderation & governance"
                    showChevron
                  />
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
