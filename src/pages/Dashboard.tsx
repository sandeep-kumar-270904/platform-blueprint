import { lazy, Suspense, useCallback, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useSyncStatusToast } from "@/hooks/useSyncStatusToast";
import { SyncStatusIndicator } from "@/components/dashboard/SyncStatusIndicator";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SkeletonList } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { isHostUser, isAdminUser } from "@/config/navigation";
import { DashboardOverview } from "@/components/dashboard/DashboardOverview";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  BookOpen,
  Lightbulb,
  Users,
  Bell,
  Star,
  ArrowRight,
  Handshake,
  Radio,
  User,
  UserPlus,
  Calendar,
  Target,
  GraduationCap,
  MessageSquare,
  Briefcase,
  Flame,
  TrendingUp,
  BarChart2,
  Lock,
  Building2,
  RefreshCw,
  Sparkles,
  ChevronDown,
} from "lucide-react";

// Lazy-load secondary Dashboard modules to keep initial Command Center bundle light
const MyIdeas = lazy(() =>
  import("@/components/dashboard/MyIdeas").then((m) => ({ default: m.MyIdeas }))
);
const MyCollaborations = lazy(() =>
  import("@/components/dashboard/MyCollaborations").then((m) => ({
    default: m.MyCollaborations,
  }))
);
const JoinRequestsManager = lazy(() =>
  import("@/components/dashboard/JoinRequestsManager").then((m) => ({
    default: m.JoinRequestsManager,
  }))
);
const TeamHuntDashboardWidget = lazy(() =>
  import("@/components/dashboard/TeamHuntDashboardWidget").then((m) => ({
    default: m.TeamHuntDashboardWidget,
  }))
);
const SkillSwapDashboardWidget = lazy(() =>
  import("@/components/dashboard/SkillSwapDashboardWidget").then((m) => ({
    default: m.SkillSwapDashboardWidget,
  }))
);
const CreatorDashboardWidget = lazy(() =>
  import("@/components/dashboard/CreatorDashboardWidget").then((m) => ({
    default: m.CreatorDashboardWidget,
  }))
);
const HostAnalytics = lazy(() =>
  import("@/components/dashboard/HostAnalytics").then((m) => ({
    default: m.HostAnalytics,
  }))
);
const NotificationsPanel = lazy(() =>
  import("@/components/dashboard/NotificationsPanel").then((m) => ({
    default: m.NotificationsPanel,
  }))
);
const LiveActivity = lazy(() =>
  import("@/components/dashboard/LiveActivity").then((m) => ({
    default: m.LiveActivity,
  }))
);
const ProfileManager = lazy(() =>
  import("@/components/dashboard/ProfileManager").then((m) => ({
    default: m.ProfileManager,
  }))
);
const ReferralsManager = lazy(() =>
  import("@/components/dashboard/ReferralsManager").then((m) => ({
    default: m.ReferralsManager,
  }))
);
const LearningProgress = lazy(() =>
  import("@/components/dashboard/LearningProgress").then((m) => ({
    default: m.LearningProgress,
  }))
);
const SecuritySettings = lazy(() =>
  import("@/components/dashboard/SecuritySettings").then((m) => ({
    default: m.SecuritySettings,
  }))
);
const SavedColleges = lazy(() =>
  import("@/components/dashboard/SavedColleges").then((m) => ({
    default: m.SavedColleges,
  }))
);
const MyActivity = lazy(() =>
  import("@/components/dashboard/MyActivity").then((m) => ({
    default: m.MyActivity,
  }))
);
const NotificationSettings = lazy(() =>
  import("@/components/dashboard/NotificationSettings").then((m) => ({
    default: m.NotificationSettings,
  }))
);
const MyMentorBookings = lazy(() =>
  import("@/components/dashboard/MyMentorBookings").then((m) => ({
    default: m.MyMentorBookings,
  }))
);
const MentorSessionManagement = lazy(() =>
  import("@/components/dashboard/MentorSessionManagement").then((m) => ({
    default: m.MentorSessionManagement,
  }))
);
const CareerVisibilityManager = lazy(() =>
  import("@/components/dashboard/CareerVisibilityManager").then((m) => ({
    default: m.CareerVisibilityManager,
  }))
);
const MenteeSubscription = lazy(() =>
  import("@/components/dashboard/MenteeSubscription").then((m) => ({
    default: m.MenteeSubscription,
  }))
);

export type Section =
  | "overview"
  | "courses"
  | "ideas"
  | "collaborations"
  | "requests"
  | "teams"
  | "skill-swap"
  | "creators"
  | "progress"
  | "notifications"
  | "notification-settings"
  | "live"
  | "analytics"
  | "profile"
  | "referrals"
  | "subscription"
  | "career-visibility"
  | "security"
  | "links"
  | "saved-colleges"
  | "activity"
  | "mentor-bookings"
  | "mentor-management";

const PRIMARY_TABS: Array<{ id: Section; label: string; icon: any }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "progress", label: "Learning", icon: TrendingUp },
  { id: "teams", label: "Teams & Collaborations", icon: Users },
  { id: "activity", label: "Activity & Bookings", icon: Star },
  { id: "profile", label: "Profile", icon: User },
  { id: "notifications", label: "Notifications", icon: Bell },
];

const MORE_SECTIONS: Array<{
  id: Section;
  label: string;
  icon: any;
  requiresRole?: (u: any) => boolean;
}> = [
  { id: "ideas", label: "My Ideas", icon: Lightbulb },
  { id: "collaborations", label: "Collaborations", icon: Handshake },
  { id: "requests", label: "Join Requests", icon: UserPlus },
  { id: "mentor-bookings", label: "My Mentor Bookings", icon: Handshake },
  { id: "skill-swap", label: "Skill Swap", icon: RefreshCw },
  { id: "creators", label: "Creators Studio Widget", icon: Sparkles },
  { id: "saved-colleges", label: "Saved Colleges", icon: Building2 },
  { id: "live", label: "Live Activity", icon: Radio },
  { id: "links", label: "Quick Shortcuts", icon: ArrowRight },
  { id: "notification-settings", label: "Notification Settings", icon: Bell },
  { id: "career-visibility", label: "Career Visibility", icon: Briefcase },
  { id: "referrals", label: "Wallet & Referrals", icon: Users },
  { id: "subscription", label: "My Subscription", icon: Star },
  { id: "security", label: "Security", icon: Lock },
  {
    id: "analytics",
    label: "Host Analytics",
    icon: BarChart2,
    requiresRole: (u) => isHostUser(u),
  },
  {
    id: "mentor-management",
    label: "Mentor Console",
    icon: Briefcase,
    requiresRole: (u) => u?.role === "mentor" || isAdminUser(u),
  },
];

const Dashboard = () => {
  const { user } = useAuth();
  const { id: impersonateUserId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetUserId = impersonateUserId || user?.id;

  const urlSection = (searchParams.get("section") as Section | null) || "overview";
  const [activeSection, setActiveSectionState] = useState<Section>(urlSection);

  const setActiveSection = useCallback(
    (next: Section) => {
      setActiveSectionState(next);
      if (next === "overview") {
        searchParams.delete("section");
      } else {
        searchParams.set("section", next);
      }
      setSearchParams(searchParams, { replace: false });
    },
    [searchParams, setSearchParams]
  );

  // Sync URL back/forward navigation cleanly
  const currentSection: Section =
    (searchParams.get("section") as Section | null) || activeSection || "overview";

  const [stats, setStats] = useState({
    notesCount: 0,
    notesViews: 0,
    notesDownloads: 0,
    ideasCount: 0,
    teamsCount: 0,
    notificationsCount: 0,
    totalQuizzes: 0,
    avgQuizScore: 0,
    classroomsCount: 0,
    eventsCount: 0,
    currentStreak: 0,
  });
  const [achievements, setAchievements] = useState<any[]>([]);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(false);

  const fetchStats = useCallback(async () => {
    if (!targetUserId) return;
    try {
      setSummaryError(false);
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
      const token = localStorage.getItem("token");
      const url = new URL(`${API_URL}/api/dashboard/summary`);
      if (impersonateUserId) url.searchParams.append("userId", impersonateUserId);
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch stats");
      const data = await res.json();

      setStats({
        notesCount: data.stats.notesCount ?? null,
        notesViews: data.stats.notesViews ?? null,
        notesDownloads: data.stats.notesDownloads ?? null,
        ideasCount: data.stats.ideasCount ?? null,
        teamsCount: data.stats.teamsCount ?? null,
        notificationsCount: data.stats.notificationsCount ?? null,
        totalQuizzes: data.stats.totalQuizzes ?? null,
        avgQuizScore: data.stats.avgQuizScore ?? null,
        classroomsCount: data.stats.classroomsCount ?? null,
        eventsCount: data.stats.eventsCount ?? null,
        currentStreak: data.stats.currentStreak ?? null,
      });
      setAchievements(data.achievements || []);
    } catch (error) {
      console.error(error);
      setSummaryError(true);
    } finally {
      setIsStatsLoading(false);
    }
  }, [targetUserId, impersonateUserId]);

  const syncStatus = useRealtimeSync({
    channelName: user ? `dashboard-stats-${targetUserId}` : undefined,
    enabled: !!user,
    filters: [],
    onChange: fetchStats,
    pollIntervalMs: 30000,
  });
  useSyncStatusToast(syncStatus, "Dashboard sync");

  // Active registered modules only (omits removed /jobs route)
  const quickLinks = [
    { title: "Notes Hub", href: "/notes", icon: BookOpen, desc: "Study materials" },
    { title: "Innovation Hub", href: "/innovation-hub", icon: Lightbulb, desc: "Ideas & startups" },
    { title: "Events", href: "/events", icon: Calendar, desc: "Hackathons & workshops" },
    { title: "Placement Hub", href: "/placement", icon: Briefcase, desc: "DSA & interview prep" },
    { title: "Study Groups", href: "/study-groups", icon: Users, desc: "Collaborate" },
    { title: "Mentors", href: "/mentors", icon: GraduationCap, desc: "Book sessions" },
    { title: "Quiz Hub", href: "/quizzes", icon: Target, desc: "Test knowledge" },
    { title: "Community Forum", href: "/community", icon: MessageSquare, desc: "Discuss & learn" },
    { title: "Founders Passport", href: "/founders-passport", icon: Flame, desc: "Innovation ID" },
  ];

  const authorizedMoreSections = MORE_SECTIONS.filter((sec) =>
    sec.requiresRole ? sec.requiresRole(user) : true
  );

  const renderSection = () => {
    if (!targetUserId) return null;

    if (currentSection === "overview") {
      return (
        <DashboardOverview
          stats={stats}
          achievements={achievements}
          setActiveSection={setActiveSection}
          isLoading={isStatsLoading}
          targetUserId={targetUserId}
          hasSummaryError={summaryError}
          onRetrySummary={fetchStats}
        />
      );
    }

    return (
      <Suspense fallback={<SkeletonList count={4} />}>
        {(() => {
          switch (currentSection) {
            case "ideas":
              return <MyIdeas userId={targetUserId} />;
            case "collaborations":
              return <MyCollaborations userId={targetUserId} />;
            case "requests":
              return <JoinRequestsManager userId={targetUserId} />;
            case "teams":
              return (
                <div className="space-y-6">
                  <TeamHuntDashboardWidget />
                  <MyCollaborations userId={targetUserId} />
                </div>
              );
            case "skill-swap":
              return <SkillSwapDashboardWidget />;
            case "creators":
              return <CreatorDashboardWidget />;
            case "progress":
              return <LearningProgress />;
            case "notifications":
              return <NotificationsPanel userId={targetUserId} />;
            case "notification-settings":
              return <NotificationSettings />;
            case "live":
              return <LiveActivity />;
            case "analytics":
              return <HostAnalytics userId={targetUserId} />;
            case "profile":
              return <ProfileManager userId={targetUserId} email={user?.email || ""} />;
            case "referrals":
              return <ReferralsManager />;
            case "subscription":
              return <MenteeSubscription />;
            case "career-visibility":
              return <CareerVisibilityManager />;
            case "security":
              return <SecuritySettings />;
            case "saved-colleges":
              return <SavedColleges />;
            case "activity":
              return (
                <div className="space-y-6">
                  <MyMentorBookings />
                  <MyActivity />
                </div>
              );
            case "mentor-bookings":
              return <MyMentorBookings />;
            case "mentor-management":
              return <MentorSessionManagement />;
            case "links":
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {quickLinks.map((link) => (
                    <Link key={link.href} to={link.href}>
                      <Card variant="interactive" className="h-full">
                        <CardContent className="p-5 flex items-center gap-4">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <link.icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-semibold text-sm text-foreground">
                              {link.title}
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5 truncate">
                              {link.desc}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  ))}
                </div>
              );
            default:
              return (
                <DashboardOverview
                  stats={stats}
                  achievements={achievements}
                  setActiveSection={setActiveSection}
                  isLoading={isStatsLoading}
                  targetUserId={targetUserId}
                  hasSummaryError={summaryError}
                  onRetrySummary={fetchStats}
                />
              );
          }
        })()}
      </Suspense>
    );
  };

  const isSecondarySectionActive = authorizedMoreSections.some(
    (s) => s.id === currentSection
  );

  return (
    <div className="min-h-screen bg-[#F3F6FA] dark:bg-[#071124]">
      <Header />

      <div className="container mx-auto pt-5 pb-12 space-y-5">
        {/* Impersonation Banner (Preserved for Admin Impersonation Route) */}
        {impersonateUserId && (
          <div className="bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--status-error-fg)] p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-sm">Admin Impersonation Mode</h3>
              <p className="text-xs opacity-90">
                Viewing dashboard for user: {impersonateUserId}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const token = localStorage.getItem("token");
                await fetch(
                  `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/users/${impersonateUserId}/adjust-points`,
                  {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${token}`,
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ points: 500 }),
                  }
                );
                fetchStats();
              }}
            >
              +500 Points
            </Button>
          </div>
        )}

        {user || impersonateUserId ? (
          <>
            {/* Executive Rounded-Full Section Pill Navigation Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
              <nav
                aria-label="Dashboard sections"
                className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
              >
                {PRIMARY_TABS.map((tab) => {
                  const active = currentSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSection(tab.id)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-[13.5px] font-medium whitespace-nowrap transition-all shrink-0 h-9",
                        active
                          ? "bg-[#7C5CFC] text-white shadow-[0_6px_16px_-4px_rgba(124,92,252,0.45)]"
                          : "bg-white/85 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                      )}
                    >
                      <tab.icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tab.label}</span>
                      {tab.id === "notifications" &&
                        (stats.notificationsCount ?? 0) > 0 && (
                          <span
                            className={cn(
                              "ml-1 rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums",
                              active
                                ? "bg-white/20 text-white"
                                : "bg-violet-50 text-[#7C5CFC] dark:bg-violet-500/20 dark:text-violet-300"
                            )}
                          >
                            {stats.notificationsCount}
                          </span>
                        )}
                    </button>
                  );
                })}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant={isSecondarySectionActive ? "default" : "outline"}
                      size="sm"
                      className={cn(
                        "h-9 rounded-full px-4 gap-1.5 shrink-0 text-xs sm:text-[13.5px]",
                        isSecondarySectionActive
                          ? "bg-[#7C5CFC] hover:bg-[#6B48F5] text-white border-transparent shadow-[0_6px_16px_-4px_rgba(124,92,252,0.45)]"
                          : "bg-white/85 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-white/10"
                      )}
                    >
                      <span>More Tools</span>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel className="text-xs text-muted-foreground">
                      Workspace & Account Tools
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {authorizedMoreSections.map((sec) => (
                      <DropdownMenuItem
                        key={sec.id}
                        onClick={() => setActiveSection(sec.id)}
                        className={cn(
                          "cursor-pointer",
                          currentSection === sec.id && "bg-primary/10 text-primary font-medium"
                        )}
                      >
                        <sec.icon className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{sec.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                {user && <SyncStatusIndicator status={syncStatus} />}
              </div>
            </div>

            <main id="dashboard-main-view" className="min-w-0">
              {renderSection()}
            </main>
          </>
        ) : (
          <Card className="max-w-lg mx-auto text-center p-8">
            <LayoutDashboard className="h-14 w-14 mx-auto text-muted-foreground mb-4" aria-hidden="true" />
            <h2 className="text-xl font-bold mb-2">Sign in to access your Command Center</h2>
            <p className="text-sm text-muted-foreground mb-6">
              Track your courses, upcoming events, teams, and placement readiness in one workspace.
            </p>
            <Button size="lg" asChild>
              <Link to="/auth">
                Sign In <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
