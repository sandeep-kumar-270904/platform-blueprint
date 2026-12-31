import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck,
  Lock,
  Megaphone,
  Network,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchGovernanceActivity,
  fetchGovernanceAnalytics,
  fetchGovernanceOverview,
  fetchOperationalHealth,
  GovernanceActivityResponse,
  GovernanceAnalyticsData,
  GovernanceHealthResponse,
  GovernanceOverviewData,
  searchGovernance,
} from "@/hooks/useAdminGovernance";
import { toast } from "sonner";

interface GovernanceOverviewPanelProps {
  onNavigateSection: (section: string) => void;
  hasPermission: (perm: string) => boolean;
}

const ACCOUNT_STATUS_COLORS: Record<string, string> = {
  active: "#10b981",
  inactive: "#94a3b8",
  suspended: "#ef4444",
};

function renderUnavailableBadge(reason?: string | null) {
  return (
    <div className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-xs text-muted-foreground">
      <Lock className="h-3 w-3 shrink-0" />
      <span>{reason || "Unavailable for your role"}</span>
    </div>
  );
}

interface AnalyticsCardWrapperProps {
  title: string;
  description: string;
  loading: boolean;
  available?: boolean;
  reason?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  children: React.ReactNode;
}

const AnalyticsCardWrapper: React.FC<AnalyticsCardWrapperProps> = ({
  title,
  description,
  loading,
  available = true,
  reason,
  empty = false,
  emptyMessage = "No recorded database activity in this date window.",
  children,
}) => (
  <Card className="flex flex-col">
    <CardHeader className="pb-2">
      <CardTitle className="text-base">{title}</CardTitle>
      <CardDescription>{description}</CardDescription>
    </CardHeader>
    <CardContent className="flex-1 min-h-[240px] flex flex-col justify-center">
      {loading ? (
        <div className="h-56 w-full rounded-lg bg-muted/40 animate-pulse flex items-center justify-center text-xs text-muted-foreground">
          Aggregating live database records...
        </div>
      ) : !available ? (
        <div className="h-56 rounded-lg border border-dashed bg-muted/20 flex flex-col items-center justify-center text-center px-4 gap-2">
          <Lock className="h-5 w-5 text-muted-foreground" />
          <p className="text-sm font-medium text-muted-foreground">Metric Unavailable</p>
          <p className="text-xs text-muted-foreground max-w-xs">{reason || "Your current role does not include access to this dataset."}</p>
        </div>
      ) : empty ? (
        <div className="h-56 rounded-lg border border-dashed bg-muted/10 flex flex-col items-center justify-center text-center px-4 gap-1.5">
          <BarChart3 className="h-5 w-5 text-muted-foreground/60" />
          <p className="text-xs text-muted-foreground">{emptyMessage}</p>
        </div>
      ) : (
        children
      )}
    </CardContent>
  </Card>
);

export const GovernanceOverviewPanel: React.FC<GovernanceOverviewPanelProps> = ({
  onNavigateSection,
  hasPermission,
}) => {
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [overview, setOverview] = useState<GovernanceOverviewData | null>(null);
  const [analytics, setAnalytics] = useState<GovernanceAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Record<string, any[]> | null>(null);
  const [searching, setSearching] = useState(false);

  const [activityData, setActivityData] = useState<GovernanceActivityResponse | null>(null);
  const [activityPage, setActivityPage] = useState(1);
  const [activityCategory, setActivityCategory] = useState("all");
  const [activityLoading, setActivityLoading] = useState(false);
  const [healthSnapshot, setHealthSnapshot] = useState<GovernanceHealthResponse | null>(null);

  const loadDashboard = useCallback(async (selectedRange: "7d" | "30d" | "90d" | "all", forceRefresh = false) => {
    setLoading(true);
    setAnalyticsLoading(true);

    const overviewPromise = fetchGovernanceOverview(selectedRange, { refresh: forceRefresh, activityLimit: 8 })
      .then((data) => {
        setOverview(data);
      })
      .catch(() => {
        toast.error("Failed to load live governance overview.");
      })
      .finally(() => setLoading(false));

    const healthPromise = (async () => {
      if (!hasPermission("view_platform_health")) return;
      try {
        if (typeof fetchOperationalHealth === "function") {
          const h = await fetchOperationalHealth();
          setHealthSnapshot(h);
        }
      } catch {
        // Optional operational alert banner should never block dashboard overview
      }
    })();

    const canRequestAnalytics =
      hasPermission("view_analytics") || hasPermission("view_admin_dashboard") || hasPermission("analytics.view");

    const analyticsPromise = canRequestAnalytics
      ? fetchGovernanceAnalytics(selectedRange, { refresh: forceRefresh })
          .then((data) => {
            setAnalytics(data);
          })
          .catch(() => {
            setAnalytics(null);
          })
          .finally(() => setAnalyticsLoading(false))
      : Promise.resolve().then(() => {
          setAnalytics(null);
          setAnalyticsLoading(false);
        });

    await Promise.all([overviewPromise, analyticsPromise, healthPromise]);
  }, [hasPermission]);

  const loadActivityPage = useCallback(
    async (selectedRange: "7d" | "30d" | "90d" | "all", page: number, category: string) => {
      setActivityLoading(true);
      try {
        const res = await fetchGovernanceActivity({ range: selectedRange, page, limit: 8, category });
        setActivityData(res);
      } catch {
        setActivityData(null);
      } finally {
        setActivityLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    setActivityPage(1);
    loadDashboard(range, false);
  }, [range, loadDashboard]);

  useEffect(() => {
    loadActivityPage(range, activityPage, activityCategory);
  }, [range, activityPage, activityCategory, loadActivityPage]);

  const handleGlobalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    try {
      setSearching(true);
      const res = await searchGovernance(searchQuery.trim());
      setSearchResults(res.results || {});
    } catch {
      toast.error("Global administrative search failed.");
    } finally {
      setSearching(false);
    }
  };

  const avail = overview?.availability || {};
  const isAvailable = (key: string, value: unknown) => {
    if (avail[key] && avail[key].available === false) return false;
    return value !== null && value !== undefined;
  };

  const usersAvailable = isAvailable("users", overview?.users?.total);
  const moderationAvailable = isAvailable("moderation", overview?.moderation?.totalPendingReports);
  const approvalsAvailable = isAvailable("contentApprovals", overview?.contentApprovals?.totalPending);
  const resourcesAvailable = isAvailable("resources", overview?.resourceSubmissions?.total);
  const opportunitiesAvailable = isAvailable("opportunities", overview?.platformActivity?.publishedOpportunities);
  const eventsAvailable = isAvailable("events", overview?.platformActivity?.upcomingEvents);
  const communitiesAvailable = isAvailable("communities", overview?.platformActivity?.communitiesCount);
  const commsAvailable = isAvailable("communications", overview?.platformActivity?.notificationsSent);

  const displayedActivityLogs = activityData?.logs ?? overview?.recentActivity ?? [];
  const totalActivityPages = activityData?.pages ?? overview?.activityPagination?.pages ?? 1;
  const totalActivityCount = activityData?.total ?? overview?.activityPagination?.total ?? displayedActivityLogs.length;

  const hasRegData = Boolean(
    analytics?.registrationTrends?.series?.some((p) => p.registrations > 0 || p.students > 0)
  );
  const hasContentTrendData = Boolean(
    analytics?.contentSubmissionTrends?.series?.some(
      (p) => p.notes > 0 || p.resources > 0 || p.events > 0 || p.opportunities > 0
    )
  );
  const hasPlatformTrendData = Boolean(
    analytics?.platformActivityTrends?.series?.some(
      (p) => p.posts > 0 || p.applications > 0 || p.events > 0 || p.notes > 0
    )
  );

  return (
    <div className="space-y-6">
      {/* Header + Date Filter + Refresh */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-semibold tracking-tight">Central Admin Dashboard &amp; Analytics</h2>
            {overview?.scope?.department && (
              <Badge variant="outline">Department Scope: {overview.scope.department}</Badge>
            )}
            {overview?.cached && (
              <Badge variant="secondary" className="text-[11px]">
                Cached Snapshot
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Aggregated real-time platform metrics across users, moderation, content, communities, events, and careers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["7d", "30d", "90d", "all"] as const).map((r) => (
            <Button
              key={r}
              type="button"
              size="sm"
              variant={range === r ? "default" : "outline"}
              onClick={() => setRange(r)}
            >
              {r === "all" ? "All time" : `Last ${r}`}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              loadDashboard(range, true);
              loadActivityPage(range, activityPage, activityCategory);
            }}
            disabled={loading}
            title="Force refresh cached dashboard data"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Critical Operational Alerts (Live Health & Backlog Derived) */}
      {(healthSnapshot?.checks?.some((c) => c.status === "degraded" || c.status === "unavailable" || c.status === "disconnected") ||
        (overview?.moderation?.totalPendingReports ?? 0) > 10) && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm">
              <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-destructive">Operational Attention Required</div>
                <p className="text-xs text-muted-foreground">
                  {healthSnapshot?.checks
                    ?.filter((c) => c.status === "degraded" || c.status === "unavailable" || c.status === "disconnected")
                    .map((c) => `${c.name} (${c.status})`)
                    .join(", ")}
                  {(overview?.moderation?.totalPendingReports ?? 0) > 10
                    ? ` · ${overview?.moderation?.totalPendingReports} pending safety reports`
                    : ""}
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              {hasPermission("view_platform_health") && (
                <Button size="sm" variant="outline" onClick={() => onNavigateSection("health")}>
                  Inspect Health
                </Button>
              )}
              {hasPermission("moderate_reports") && (overview?.moderation?.totalPendingReports ?? 0) > 0 && (
                <Button size="sm" variant="outline" onClick={() => onNavigateSection("reports")}>
                  Open Reports
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Global Administrative Search */}
      {hasPermission("global_admin_search") && (
        <Card id="admin-global-search-card">
          <CardContent className="pt-5">
            <form onSubmit={handleGlobalSearch} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                <Input
                  id="admin-global-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Permission-aware search across users, communities, events, opportunities, notes, reports..."
                  className="pl-9"
                />
              </div>
              <Button type="submit" disabled={searching}>
                {searching ? "Searching..." : "Search Admin Records"}
              </Button>
              {searchResults && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchResults(null);
                  }}
                >
                  Clear
                </Button>
              )}
            </form>

            {searchResults && (
              <div className="mt-4 pt-4 border-t grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(searchResults).map(([bucket, rows]) => (
                  <div key={bucket} className="space-y-2 rounded-lg border p-3 bg-muted/20">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {bucket}
                      </span>
                      <Badge variant="secondary">{rows.length}</Badge>
                    </div>
                    {rows.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No matching records</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs">
                        {rows.map((item: any) => (
                          <li key={item._id} className="truncate font-medium">
                            {item.full_name || item.title || item.name || item.reason || item.email}
                            {item.email && item.full_name ? ` (${item.email})` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Primary KPI Grid (6 Real-Data Cards with Unavailable vs Zero Distinction) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. Total Registered Students & New Registrations */}
        <Card
          className={usersAvailable ? "cursor-pointer hover:border-primary/40 transition" : "opacity-85"}
          onClick={() => usersAvailable && onNavigateSection("users")}
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Registered Students</CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-2xl font-bold">—</div>
            ) : !usersAvailable ? (
              renderUnavailableBadge(avail.users?.reason)
            ) : (
              <>
                <div className="text-2xl font-bold">
                  {overview?.users.students ?? overview?.users.total ?? 0}
                  <span className="text-xs font-normal text-muted-foreground ml-2">
                    ({overview?.users.total ?? 0} total accounts)
                  </span>
                </div>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                  +{overview?.users.newRegistrations ?? 0} new registrations ({range === "all" ? "all time" : range})
                </p>
              </>
            )}
          </CardContent>
        </Card>

        {/* 2. Account Status & Verification */}
        <Card
          className={usersAvailable ? "cursor-pointer hover:border-primary/40 transition" : "opacity-85"}
          onClick={() => usersAvailable && onNavigateSection("users")}
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Account Health &amp; Verification</CardTitle>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-2xl font-bold">—</div>
            ) : !usersAvailable ? (
              renderUnavailableBadge(avail.users?.reason)
            ) : (
              <>
                <div className="text-2xl font-bold">
                  {overview?.users.active ?? 0}
                  <span className="text-xs font-normal text-muted-foreground ml-2">active (30d)</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {overview?.users.suspended ?? 0} suspended • {overview?.users.inactive ?? 0} inactive •{" "}
                  {overview?.users.verified ?? 0} verified profiles
                </p>
              </>
            )}
          </CardContent>
        </Card>

        {/* 3. Pending Content Approvals & Resource Submissions */}
        <Card
          className={approvalsAvailable || resourcesAvailable ? "cursor-pointer hover:border-primary/40 transition" : "opacity-85"}
          onClick={() => (approvalsAvailable || resourcesAvailable) && onNavigateSection("content")}
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Content Approvals &amp; Resources
            </CardTitle>
            <FileCheck className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-2xl font-bold">—</div>
            ) : !approvalsAvailable && !resourcesAvailable ? (
              renderUnavailableBadge(avail.contentApprovals?.reason || avail.resources?.reason)
            ) : (
              <>
                <div className="text-2xl font-bold">
                  {approvalsAvailable ? overview?.contentApprovals.totalPending ?? 0 : "Restricted"}
                  <span className="text-xs font-normal text-muted-foreground ml-2">pending approvals</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {approvalsAvailable
                    ? `${overview?.contentApprovals.notes ?? 0} notes • ${overview?.contentApprovals.resources ?? 0} resources • ${overview?.contentApprovals.events ?? 0} events`
                    : "Approval queue restricted"}
                </p>
                {resourcesAvailable && overview?.resourceSubmissions && (
                  <p className="text-xs text-sky-600 dark:text-sky-400 mt-1">
                    {overview.resourceSubmissions.total ?? 0} total notes &amp; resources (+
                    {overview.resourceSubmissions.inRange ?? 0} in {range})
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* 4. Pending Reports */}
        <Card
          className={moderationAvailable ? "cursor-pointer hover:border-primary/40 transition" : "opacity-85"}
          onClick={() => moderationAvailable && onNavigateSection("reports")}
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Moderation Reports</CardTitle>
            <ShieldAlert className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-2xl font-bold">—</div>
            ) : !moderationAvailable ? (
              renderUnavailableBadge(avail.moderation?.reason)
            ) : (
              <>
                <div className="text-2xl font-bold text-destructive">
                  {overview?.moderation.totalPendingReports ?? 0}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {overview?.moderation.pendingGovernanceReports ?? 0} governance queue •{" "}
                  {overview?.moderation.pendingModuleReports ?? 0} module flags
                </p>
              </>
            )}
          </CardContent>
        </Card>

        {/* 5. Published Opportunities & Upcoming Events */}
        <Card
          className={eventsAvailable ? "cursor-pointer hover:border-primary/40 transition" : ""}
          onClick={() => eventsAvailable && onNavigateSection("events")}
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Opportunities &amp; Events</CardTitle>
            <Briefcase className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-2xl font-bold">—</div>
            ) : !opportunitiesAvailable && !eventsAvailable ? (
              renderUnavailableBadge(avail.opportunities?.reason || avail.events?.reason)
            ) : (
              <>
                <div className="text-2xl font-bold">
                  {opportunitiesAvailable ? `${overview?.platformActivity.publishedOpportunities ?? 0} Jobs` : "—"}
                  <span className="text-xs font-normal text-muted-foreground ml-2">
                    • {eventsAvailable ? `${overview?.platformActivity.upcomingEvents ?? 0} upcoming events` : "events restricted"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {opportunitiesAvailable
                    ? "Published opportunities open for applications"
                    : avail.opportunities?.reason}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        {/* 6. Community Activity & Announcements */}
        <Card
          className={communitiesAvailable ? "cursor-pointer hover:border-primary/40 transition" : ""}
          onClick={() => communitiesAvailable && onNavigateSection("communities")}
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Community &amp; Comms Activity</CardTitle>
            <Activity className="h-4 w-4 text-teal-600" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-2xl font-bold">—</div>
            ) : !communitiesAvailable && !commsAvailable ? (
              renderUnavailableBadge(avail.communities?.reason || avail.communications?.reason)
            ) : (
              <>
                <div className="text-2xl font-bold">
                  {communitiesAvailable ? `${overview?.platformActivity.communitiesCount ?? 0} Communities` : "Restricted"}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {communitiesAvailable ? `${overview?.platformActivity.recentCommunityPosts ?? 0} active posts` : "Posts restricted"}{" "}
                  {commsAvailable
                    ? `• ${overview?.platformActivity.notificationsSent ?? 0} notifications • ${overview?.platformActivity.announcementsPublished ?? 0} broadcasts`
                    : ""}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Role-Aware Quick Actions + Analytics Visualizations */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Quick Action Center</CardTitle>
            <CardDescription>Role-aware administrative workflows.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(hasPermission("view_users") || hasPermission("manage_users") || hasPermission("verify_profiles")) && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("users")}>
                <span className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" /> Manage Users
                </span>
                <Badge variant="secondary">{overview?.users.pendingHostVerifications ?? 0}</Badge>
              </Button>
            )}
            {(hasPermission("moderate_content") || hasPermission("approve_resources")) && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("content")}>
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-amber-600" /> Review Content
                </span>
                <Badge variant="secondary">{overview?.contentApprovals.totalPending ?? 0}</Badge>
              </Button>
            )}
            {hasPermission("moderate_reports") && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("reports")}>
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-destructive" /> Open Moderation
                </span>
                <Badge variant="secondary">{overview?.moderation.totalPendingReports ?? 0}</Badge>
              </Button>
            )}
            {hasPermission("send_announcements") && (
              <Button
                variant="outline"
                className="w-full justify-between"
                onClick={() => onNavigateSection("announcements")}
              >
                <span className="flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-indigo-500" /> Publish Announcements
                </span>
                <Badge variant="secondary">{overview?.platformActivity.announcementsPublished ?? 0}</Badge>
              </Button>
            )}
            {(hasPermission("publish_opportunities") || hasPermission("opportunities.manage")) && (
              <Button variant="outline" className="w-full justify-between" asChild>
                <Link to="/admin/career-opportunities">
                  <span className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-emerald-600" /> Manage Opportunities
                  </span>
                  <Badge variant="secondary">{overview?.platformActivity.publishedOpportunities ?? 0}</Badge>
                </Link>
              </Button>
            )}
            {hasPermission("manage_events") && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("events")}>
                <span className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-sky-600" /> Manage Events
                </span>
                <Badge variant="secondary">{overview?.contentApprovals.events ?? 0}</Badge>
              </Button>
            )}
            {(hasPermission("view_analytics") || hasPermission("view_audit_logs")) && (
              <Button
                variant="outline"
                className="w-full justify-start gap-2"
                onClick={() =>
                  hasPermission("view_audit_logs") ? onNavigateSection("audit") : onNavigateSection("analytics")
                }
              >
                <BarChart3 className="h-4 w-4 text-teal-600" /> Review Platform Activity
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Analytics Section (Real MongoDB Aggregations) */}
        <div id="admin-analytics-section" className="xl:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-6">
          <AnalyticsCardWrapper
            title="User Registration Trends"
            description={`New account signups (${analytics?.bucketUnit === "month" ? "monthly" : "daily"} over ${range})`}
            loading={analyticsLoading}
            available={analytics?.registrationTrends?.available ?? false}
            reason={analytics?.registrationTrends?.reason}
            empty={!hasRegData}
            emptyMessage="No user registrations recorded in the selected date window."
          >
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics?.registrationTrends?.series || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="registrations"
                    name="All Accounts"
                    stroke="#2563eb"
                    fill="#2563eb"
                    fillOpacity={0.18}
                  />
                  <Area
                    type="monotone"
                    dataKey="students"
                    name="Students"
                    stroke="#10b981"
                    fill="#10b981"
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsCardWrapper>

          <AnalyticsCardWrapper
            title="Account Status Distribution"
            description="Active (30d), inactive, suspended & verification breakdown"
            loading={analyticsLoading}
            available={analytics?.accountStatusDistribution?.available ?? false}
            reason={analytics?.accountStatusDistribution?.reason}
            empty={(analytics?.accountStatusDistribution?.total ?? 0) === 0}
            emptyMessage="No non-deleted user accounts present."
          >
            <div className="flex flex-col sm:flex-row items-center gap-4 h-56">
              <div className="w-full sm:w-1/2 h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics?.accountStatusDistribution?.segments || []}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {(analytics?.accountStatusDistribution?.segments || []).map((seg) => (
                        <Cell key={seg.key} fill={ACCOUNT_STATUS_COLORS[seg.key] || "#6366f1"} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full sm:w-1/2 space-y-2 text-xs">
                {(analytics?.accountStatusDistribution?.segments || []).map((seg) => (
                  <div key={seg.key} className="flex items-center justify-between border rounded-md px-2.5 py-1.5">
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: ACCOUNT_STATUS_COLORS[seg.key] || "#6366f1" }}
                      />
                      {seg.name}
                    </span>
                    <span className="font-semibold">{seg.value}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1 text-muted-foreground">
                  <span>Verified profiles</span>
                  <span className="font-semibold text-foreground">
                    {analytics?.accountStatusDistribution?.verified ?? 0} / {analytics?.accountStatusDistribution?.total ?? 0}
                  </span>
                </div>
              </div>
            </div>
          </AnalyticsCardWrapper>

          <AnalyticsCardWrapper
            title="Content Submission Trends"
            description="Notes, resources, events & opportunities submitted"
            loading={analyticsLoading}
            available={analytics?.contentSubmissionTrends?.available ?? false}
            reason={analytics?.contentSubmissionTrends?.reason}
            empty={!hasContentTrendData}
            emptyMessage="No notes, resources, events, or opportunities submitted in this date window."
          >
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.contentSubmissionTrends?.series || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="notes" stackId="c" fill="#3b82f6" name="Notes" />
                  <Bar dataKey="resources" stackId="c" fill="#14b8a6" name="Resources" />
                  <Bar dataKey="events" stackId="c" fill="#f59e0b" name="Events" />
                  <Bar dataKey="opportunities" stackId="c" fill="#8b5cf6" name="Opportunities" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsCardWrapper>

          <AnalyticsCardWrapper
            title="Platform Activity Trends"
            description="Community posts, job applications, events & note uploads"
            loading={analyticsLoading}
            available={analytics?.platformActivityTrends?.available ?? false}
            reason={analytics?.platformActivityTrends?.reason}
            empty={!hasPlatformTrendData}
            emptyMessage="No cross-module activity recorded in this window."
          >
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics?.platformActivityTrends?.series || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="posts" stroke="#0ea5e9" strokeWidth={2} dot={false} name="Posts" />
                  <Line
                    type="monotone"
                    dataKey="applications"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                    name="Job Apps"
                  />
                  <Line type="monotone" dataKey="events" stroke="#f59e0b" strokeWidth={2} dot={false} name="Events" />
                  <Line type="monotone" dataKey="notes" stroke="#10b981" strokeWidth={2} dot={false} name="Notes" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsCardWrapper>

          {/* Community Activity Breakdown */}
          <AnalyticsCardWrapper
            title="Community Activity"
            description="Active vs archived communities and top discussion spaces"
            loading={analyticsLoading}
            available={analytics?.communityActivity?.available ?? false}
            reason={analytics?.communityActivity?.reason}
            empty={(analytics?.communityActivity?.totalCommunities ?? 0) === 0}
            emptyMessage="No communities exist in the database yet."
          >
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Total</span>
                  <span className="font-semibold text-sm">{analytics?.communityActivity?.totalCommunities ?? 0}</span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Verified</span>
                  <span className="font-semibold text-sm text-emerald-600">
                    {analytics?.communityActivity?.verifiedCommunities ?? 0}
                  </span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Archived</span>
                  <span className="font-semibold text-sm">{analytics?.communityActivity?.archivedCommunities ?? 0}</span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Posts ({range})</span>
                  <span className="font-semibold text-sm text-sky-600">
                    {analytics?.communityActivity?.recentPosts ?? 0}
                  </span>
                </div>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {(analytics?.communityActivity?.topCommunities || []).map((comm) => (
                  <div key={comm._id} className="flex items-center justify-between text-xs border rounded-md px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Network className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="font-medium truncate">{comm.name}</span>
                      {comm.isVerified && <Badge variant="secondary" className="text-[10px] py-0">Verified</Badge>}
                    </div>
                    <span className="text-muted-foreground shrink-0 ml-2">
                      {comm.postsInRange} posts • {comm.memberCount} members
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </AnalyticsCardWrapper>

          {/* Opportunity & Event Activity Breakdown */}
          <AnalyticsCardWrapper
            title="Opportunity & Event Activity"
            description="Published careers, student applications & scheduled events"
            loading={analyticsLoading}
            available={analytics?.opportunityAndEventActivity?.available ?? false}
            reason={analytics?.opportunityAndEventActivity?.reason}
            empty={false}
          >
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Published Jobs</span>
                  <span className="font-semibold text-sm">
                    {analytics?.opportunityAndEventActivity?.publishedOpportunities ?? 0}
                  </span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Pending Jobs</span>
                  <span className="font-semibold text-sm text-amber-600">
                    {analytics?.opportunityAndEventActivity?.pendingOpportunities ?? 0}
                  </span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Applications ({range})</span>
                  <span className="font-semibold text-sm text-indigo-600">
                    {analytics?.opportunityAndEventActivity?.applicationsInRange ?? 0}
                  </span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Upcoming Events</span>
                  <span className="font-semibold text-sm">
                    {analytics?.opportunityAndEventActivity?.upcomingEvents ?? 0}
                  </span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Approved ({range})</span>
                  <span className="font-semibold text-sm text-emerald-600">
                    {analytics?.opportunityAndEventActivity?.approvedEventsInRange ?? 0}
                  </span>
                </div>
                <div className="rounded-md border p-2">
                  <span className="text-muted-foreground block">Pending Events</span>
                  <span className="font-semibold text-sm text-amber-600">
                    {analytics?.opportunityAndEventActivity?.pendingEvents ?? 0}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(analytics?.opportunityAndEventActivity?.opportunitiesByType || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No published opportunity type distribution available yet.</p>
                ) : (
                  analytics?.opportunityAndEventActivity?.opportunitiesByType.map((item) => (
                    <Badge key={item.type} variant="outline" className="text-xs capitalize">
                      {item.type}: {item.count}
                    </Badge>
                  ))
                )}
              </div>
            </div>
          </AnalyticsCardWrapper>
        </div>
      </div>

      {/* Paginated & Date-Filtered Recent Administrative Activity */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Recent Administrative Activity</CardTitle>
            <CardDescription>
              {avail.auditLogs?.scope === "self_actions_only"
                ? "Showing your own administrative actions (full platform audit trail requires audit.view)."
                : "Immutable security & moderation audit trail."}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "user", "moderation", "content", "announcement", "community", "rbac"] as const).map((cat) => (
              <Button
                key={cat}
                type="button"
                size="sm"
                variant={activityCategory === cat ? "default" : "outline"}
                className="h-7 px-2.5 text-xs capitalize"
                onClick={() => {
                  setActivityPage(1);
                  setActivityCategory(cat);
                }}
              >
                {cat}
              </Button>
            ))}
            {hasPermission("view_audit_logs") && (
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => onNavigateSection("audit")}>
                Full Log
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {activityLoading && displayedActivityLogs.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground animate-pulse">
              Loading recent audit activity...
            </div>
          ) : displayedActivityLogs.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
              <Bell className="h-6 w-6 opacity-40" />
              No administrative audit events recorded for this filter.
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedActivityLogs.map((log) => (
                <div
                  key={log._id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border bg-muted/20 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-[11px] uppercase">
                        {log.category}
                      </Badge>
                      <span className="font-medium">{log.action}</span>
                      {log.targetLabel && (
                        <span className="text-muted-foreground truncate max-w-[220px]">→ {log.targetLabel}</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Actor: {log.actorEmail || "Admin"} ({log.actorRole}) • Outcome: {log.outcome}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground flex items-center gap-1 shrink-0">
                    <Clock className="h-3 w-3" />
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Pagination Footer */}
          <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {activityPage} of {totalActivityPages} • {totalActivityCount} record{totalActivityCount === 1 ? "" : "s"}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2"
                disabled={activityPage <= 1 || activityLoading}
                onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Prev
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2"
                disabled={activityPage >= totalActivityPages || activityLoading}
                onClick={() => setActivityPage((p) => Math.min(totalActivityPages, p + 1))}
              >
                Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
