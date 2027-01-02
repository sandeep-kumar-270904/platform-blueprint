import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  Database,
  DollarSign,
  FileCheck,
  FileSearch,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Menu,
  MessageSquare,
  Network,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Video,
  Wrench,
  XCircle,
} from "lucide-react";
import { AdminModerationQueue } from "@/components/admin/AdminModerationQueue";
import { AdminFinancials } from "@/components/admin/AdminFinancials";
import { AdminFeedMetrics } from "@/components/admin/AdminFeedMetrics";
import { AdminClassrooms } from "@/components/admin/AdminClassrooms";
import { AdminDatabaseExplorer } from "@/components/admin/AdminDatabaseExplorer";
import { AdminAnalyticsHub } from "@/components/admin/AdminAnalyticsHub";
import { AdminPageManager } from "@/components/admin/AdminPageManager";
import { AdminTeamModeration } from "@/components/admin/AdminTeamModeration";
import { AdminSkillSwap } from "@/components/admin/AdminSkillSwap";
import { AdminCreatorsModeration } from "@/components/admin/AdminCreatorsModeration";
import { AdminAlumniVerification } from "@/components/admin/AdminAlumniVerification";
import { AdminEventsPanel } from "@/components/admin/AdminEventsPanel";
import { GovernanceOverviewPanel } from "@/components/admin/governance/GovernanceOverviewPanel";
import { GovernanceUsersRbacPanel } from "@/components/admin/governance/GovernanceUsersRbacPanel";
import {
  GovernanceCommunitiesPanel,
  GovernanceContentPanel,
  GovernanceReportsPanel,
} from "@/components/admin/governance/GovernanceContentModerationPanel";
import {
  GovernanceAnnouncementsPanel,
  GovernanceAuditLogsPanel,
  GovernanceGrowthPilotPanel,
  GovernanceInstitutionPanel,
  GovernanceOperationsPanel,
} from "@/components/admin/governance/GovernanceCampusCommsOpsPanel";
import { GovernanceSupportFeedbackPanel } from "@/components/admin/governance/GovernanceSupportFeedbackPanel";
import { useAdmin } from "@/hooks/useAdmin";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const AdminPanel = () => {
  const { isAdmin, governanceLabel, hasPermission, loading: authLoading } = useAdmin();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSection = searchParams.get("section") || "overview";

  const [activeSection, setActiveSection] = useState(initialSection);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [globalStats, setGlobalStats] = useState<any>(null);
  const [legacyLoaded, setLegacyLoaded] = useState(false);
  const [pendingHosts, setPendingHosts] = useState<any[]>([]);
  const [pendingMentors, setPendingMentors] = useState<any[]>([]);
  const [pendingEvents, setPendingEvents] = useState<any[]>([]);
  const [pendingInterviews, setPendingInterviews] = useState<any[]>([]);
  const [pendingClaims, setPendingClaims] = useState<any[]>([]);

  const getAuthHeaders = (withJson = false): Record<string, string> => {
    const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
    return {
      ...(withJson ? { "Content-Type": "application/json" } : {}),
      ...(token && token !== "null" && token !== "undefined" ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const navigateSection = (section: string) => {
    setActiveSection(section);
    setSearchParams({ section });
    setMobileNavOpen(false);
  };

  useEffect(() => {
    const paramSec = searchParams.get("section");
    if (paramSec) {
      setActiveSection((prev) => (prev !== paramSec ? paramSec : prev));
    }
  }, [searchParams]);

  const fetchAdminOverviewData = useCallback(async () => {
    try {
      const opts = { headers: getAuthHeaders(), credentials: "include" as RequestCredentials };
      const [statsRes, hostsRes, mentorsRes, eventsRes, intRes, claimsRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/stats/global`, opts),
        fetch(`${API_URL}/api/admin/host-verifications`, opts),
        fetch(`${API_URL}/api/admin/mentors/pending`, opts),
        fetch(`${API_URL}/api/admin/events/pending`, opts),
        fetch(`${API_URL}/api/admin/interview-experiences/pending`, opts),
        fetch(`${API_URL}/api/admin/colleges/claims`, opts),
      ]);
      if (statsRes.ok) setGlobalStats(await statsRes.json());
      if (hostsRes.ok) setPendingHosts(await hostsRes.json());
      if (mentorsRes.ok) setPendingMentors(await mentorsRes.json());
      if (eventsRes.ok) setPendingEvents(await eventsRes.json());
      if (intRes.ok) setPendingInterviews(await intRes.json());
      if (claimsRes.ok) {
        const claimsData = await claimsRes.json();
        setPendingClaims(Array.isArray(claimsData?.claims) ? claimsData.claims : []);
      }
      setLegacyLoaded(true);
    } catch (error) {
      console.error("Failed to load legacy verification queues", error);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAdmin) return;
    if (activeSection === "pending-requests" && !legacyLoaded) {
      fetchAdminOverviewData();
    }
  }, [isAdmin, authLoading, activeSection, legacyLoaded, fetchAdminOverviewData]);

  const handleHostAction = async (userId: string, action: "approve" | "reject") => {
    try {
      const reason = action === "reject" ? (prompt("Reason for rejection (optional):") ?? "") : undefined;
      if (action === "reject" && reason === null) return;
      const res = await fetch(`${API_URL}/api/admin/host-verifications/${userId}/${action}`, {
        method: "POST",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify(reason ? { reason } : {}),
      });
      if (!res.ok) throw new Error("Failed to update host verification");
      toast.success(`Host request ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  const handleMentorAction = async (id: string, action: "approve" | "reject") => {
    try {
      const res = await fetch(`${API_URL}/api/admin/mentors/${id}/${action}`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify(action === "reject" ? { reason: "Rejected by admin" } : {}),
      });
      if (!res.ok) throw new Error("Failed to update mentor application");
      toast.success(`Mentor ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  const handleEventAction = async (id: string, action: "approve" | "reject") => {
    try {
      const reason =
        action === "reject" ? prompt("Reason for rejection:") || "Does not meet event guidelines" : undefined;
      const res = await fetch(`${API_URL}/api/admin/events/${id}/${action}`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify(action === "reject" ? { reason } : {}),
      });
      if (!res.ok) throw new Error("Failed to update event");
      toast.success(`Event ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  const handleInterviewAction = async (id: string, action: "approve" | "reject") => {
    try {
      const res = await fetch(`${API_URL}/api/admin/interview-experiences/${id}/moderate`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("Failed to moderate experience");
      toast.success(`Experience ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse flex flex-col items-center">
          <ShieldAlert className="h-12 w-12 text-muted-foreground mb-4" />
          <h2 className="text-xl font-semibold text-muted-foreground">Loading Governance Control Center...</h2>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="text-center max-w-md">
          <ShieldAlert className="mx-auto h-16 w-16 text-destructive mb-4" />
          <h1 className="text-3xl font-bold mb-2">Access Denied</h1>
          <p className="text-muted-foreground mb-6">You do not have administrative governance privileges.</p>
          <Button asChild>
            <Link to="/">Return to Home</Link>
          </Button>
        </div>
      </div>
    );
  }

  const pendingCount =
    pendingHosts.length + pendingMentors.length + pendingEvents.length + pendingInterviews.length + pendingClaims.length;

  const navGroups = [
    {
      group: "Governance Workspace",
      items: [
        { id: "overview", label: "Overview & Search", icon: LayoutDashboard, show: true },
        {
          id: "users",
          label: "Users & RBAC",
          icon: Users,
          show: hasPermission("view_users") || hasPermission("assign_roles"),
        },
        {
          id: "content",
          label: "Content Approvals",
          icon: FileCheck,
          show:
            hasPermission("approve_resources") ||
            hasPermission("moderate_content") ||
            hasPermission("manage_events") ||
            hasPermission("publish_opportunities"),
        },
        {
          id: "reports",
          label: "Reports Center",
          icon: ShieldAlert,
          badge: globalStats?.pendingReports || 0,
          show: hasPermission("moderate_reports"),
        },
        {
          id: "communities",
          label: "Communities Governance",
          icon: Network,
          show: hasPermission("communities.manage"),
        },
        {
          id: "institution",
          label: "College & Depts",
          icon: Building2,
          show: hasPermission("manage_institutions") || hasPermission("view_admin_dashboard"),
        },
        {
          id: "announcements",
          label: "Announcements",
          icon: Megaphone,
          show: hasPermission("send_announcements"),
        },
        {
          id: "health",
          label: "Health, AI & Placement",
          icon: Server,
          show:
            hasPermission("view_platform_health") ||
            hasPermission("view_ai_admin") ||
            hasPermission("manage_placement_drives") ||
            hasPermission("view_placement_applications") ||
            hasPermission("publish_opportunities"),
        },
        {
          id: "audit",
          label: "Audit Logs",
          icon: FileSearch,
          show: hasPermission("view_audit_logs"),
        },
        {
          id: "support",
          label: "Support & Feedback",
          icon: LifeBuoy,
          show: hasPermission("moderate_reports"),
        },
        {
          id: "pilot-growth",
          label: "Pilot & Multi-College",
          icon: BarChart3,
          show: hasPermission("view_analytics") || hasPermission("manage_institutions"),
        },
      ],
    },
    {
      group: "Domain Operations",
      items: [
        { id: "pending-requests", label: "Verification Queues", icon: Clock, badge: pendingCount, show: true },
        { id: "moderation", label: "Unified Legacy Flags", icon: AlertTriangle, show: hasPermission("moderate_reports") },
        { id: "events", label: "Events Panel", icon: Activity, show: hasPermission("manage_events") },
        { id: "classrooms", label: "Classrooms", icon: Video, show: hasPermission("manage_communities") || hasPermission("manage_users") },
        { id: "analytics", label: "Growth & Feed Metrics", icon: BarChart3, show: hasPermission("view_analytics") },
        { id: "team-moderation", label: "Teams Moderation", icon: Users, show: hasPermission("moderate_content") },
        { id: "creators", label: "Creators Zone", icon: Video, show: hasPermission("moderate_content") },
        { id: "alumni", label: "Alumni Registry", icon: GraduationCap, show: hasPermission("verify_profiles") },
        { id: "skill-swap", label: "Skill Swap", icon: Activity, show: hasPermission("moderate_content") },
        { id: "financials", label: "Disputes & Financials", icon: DollarSign, show: hasPermission("manage_collections") || hasPermission("view_analytics") },
        { id: "site-pages", label: "CMS Site Pages", icon: FileText, show: hasPermission("manage_institutions") || hasPermission("manage_collections") },
        { id: "database", label: "Collection Explorer", icon: Database, show: hasPermission("manage_collections") },
        { id: "consoles", label: "All Domain Consoles", icon: ClipboardList, show: true },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 pt-24 pb-12">
        {/* Top Banner */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-6 mb-6 border-b">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">StudentHub Governance Console</h1>
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                {governanceLabel}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Permission-checked platform governance, moderation workflows, institutional controls, and operational telemetry.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="lg:hidden">
                  <Menu className="h-4 w-4 mr-1.5" />
                  Sections
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 overflow-y-auto">
                <SheetHeader className="pb-3 border-b">
                  <SheetTitle className="text-left flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" /> Governance Menu
                  </SheetTitle>
                </SheetHeader>
                <div className="mt-4 space-y-5">
                  {navGroups.map((group) => {
                    const visibleItems = group.items.filter((i) => i.show);
                    if (visibleItems.length === 0) return null;
                    return (
                      <div key={group.group} className="space-y-1">
                        <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {group.group}
                        </div>
                        {visibleItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => navigateSection(item.id)}
                            className={cn(
                              "w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-left",
                              activeSection === item.id
                                ? "bg-primary/10 text-primary"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            )}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <item.icon className="h-4 w-4 shrink-0" />
                              <span className="truncate">{item.label}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </SheetContent>
            </Sheet>
            {hasPermission("global_admin_search") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  navigateSection("overview");
                  setTimeout(() => document.getElementById("admin-global-search-input")?.focus(), 80);
                }}
                title="Jump to permission-aware global admin search"
              >
                <Search className="h-3.5 w-3.5 mr-1.5" />
                <span className="hidden sm:inline">Global Search</span>
              </Button>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to="/notifications" title="Admin Notifications">
                <Bell className="h-3.5 w-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Notifications</span>
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/profile" title="Account & Profile">
                <User className="h-3.5 w-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Account</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="hidden lg:inline-flex"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/dashboard">Student View</Link>
            </Button>
          </div>
        </div>

        {/* Mobile horizontal nav */}
        <div className="flex lg:hidden gap-1.5 overflow-x-auto pb-3 mb-4 scrollbar-hide">
          {navGroups.flatMap((g) => g.items.filter((i) => i.show)).map((item) => (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={activeSection === item.id ? "default" : "outline"}
              className="whitespace-nowrap shrink-0"
              onClick={() => navigateSection(item.id)}
            >
              <item.icon className="h-3.5 w-3.5 mr-1.5" />
              {item.label}
            </Button>
          ))}
        </div>

        {/* SaaS Sidebar + Workspace */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <aside
            className={cn(
              "hidden lg:block shrink-0 space-y-5 sticky top-24 transition-all",
              sidebarCollapsed ? "w-16" : "w-64"
            )}
          >
            {navGroups.map((group) => {
              const visibleItems = group.items.filter((i) => i.show);
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.group} className="space-y-1">
                  {!sidebarCollapsed && (
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.group}
                    </div>
                  )}
                  {visibleItems.map((item) => {
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateSection(item.id)}
                        title={item.label}
                        className={cn(
                          "w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors text-left",
                          active
                            ? "bg-primary/10 text-primary"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <item.icon className="h-4 w-4 shrink-0" />
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!sidebarCollapsed && typeof item.badge === "number" && item.badge > 0 && (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                            {item.badge}
                          </Badge>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </aside>

          <main className="flex-1 min-w-0 w-full space-y-6">
            {activeSection === "overview" && (
              <GovernanceOverviewPanel onNavigateSection={navigateSection} hasPermission={hasPermission} />
            )}

            {activeSection === "users" && <GovernanceUsersRbacPanel hasPermission={hasPermission} />}
            {activeSection === "content" && <GovernanceContentPanel />}
            {activeSection === "reports" && <GovernanceReportsPanel />}
            {activeSection === "communities" && <GovernanceCommunitiesPanel />}
            {activeSection === "institution" && (
              <GovernanceInstitutionPanel canEdit={hasPermission("manage_institutions")} />
            )}
            {activeSection === "announcements" && <GovernanceAnnouncementsPanel />}
            {activeSection === "health" && <GovernanceOperationsPanel hasPermission={hasPermission} />}
            {activeSection === "audit" && <GovernanceAuditLogsPanel />}
            {activeSection === "support" && <GovernanceSupportFeedbackPanel />}
            {activeSection === "pilot-growth" && <GovernanceGrowthPilotPanel hasPermission={hasPermission} />}

            {activeSection === "pending-requests" && (
              <div className="grid md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Host Verifications</span>
                      <Badge variant={pendingHosts.length ? "destructive" : "secondary"}>{pendingHosts.length}</Badge>
                    </CardTitle>
                    <CardDescription>Students requesting permission to host virtual classrooms.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {pendingHosts.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No pending host verification requests.</p>
                    ) : (
                      pendingHosts.map((h) => (
                        <div key={h._id} className="p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium truncate">{h.full_name || h.username || "User"}</p>
                            <p className="text-xs text-muted-foreground truncate">{h.email}</p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <Button size="sm" onClick={() => handleHostAction(h._id, "approve")}>
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                            </Button>
                            <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleHostAction(h._id, "reject")}>
                              <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Mentor Applications</span>
                      <Badge variant={pendingMentors.length ? "destructive" : "secondary"}>{pendingMentors.length}</Badge>
                    </CardTitle>
                    <CardDescription>Pending mentor verification requests.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {pendingMentors.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No pending mentor applications.</p>
                    ) : (
                      pendingMentors.map((m) => (
                        <div key={m._id} className="p-3 rounded-lg border flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium truncate">{m.user_id?.full_name || m.user_id?.username || "Mentor"}</p>
                            <p className="text-xs text-muted-foreground truncate">{m.currentRole || m.headline || "Applicant"}</p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <Button size="sm" onClick={() => handleMentorAction(m._id, "approve")}>Approve</Button>
                            <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleMentorAction(m._id, "reject")}>Reject</Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Pending Events</span>
                      <Badge variant={pendingEvents.length ? "destructive" : "secondary"}>{pendingEvents.length}</Badge>
                    </CardTitle>
                    <CardDescription>Campus events awaiting publication approval.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {pendingEvents.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No pending event approvals.</p>
                    ) : (
                      pendingEvents.map((ev) => (
                        <div key={ev._id} className="p-3 rounded-lg border flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium truncate">{ev.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              Hosted by {ev.hostedBy?.full_name || ev.hostedBy?.username || "Member"}
                            </p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <Button size="sm" onClick={() => handleEventAction(ev._id, "approve")}>Approve</Button>
                            <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleEventAction(ev._id, "reject")}>Reject</Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Interview Experiences &amp; College Claims</span>
                      <Badge variant={pendingInterviews.length + pendingClaims.length ? "destructive" : "secondary"}>
                        {pendingInterviews.length + pendingClaims.length}
                      </Badge>
                    </CardTitle>
                    <CardDescription>Placement stories and official college claims.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {pendingInterviews.length === 0 && pendingClaims.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No pending submissions.</p>
                    ) : (
                      <>
                        {pendingInterviews.map((exp) => (
                          <div key={exp._id} className="p-3 rounded-lg border flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium truncate">{exp.companyId?.name || "Company"} — {exp.role || "Interview"}</p>
                              <p className="text-xs text-muted-foreground truncate">By {exp.author?.full_name || exp.author?.username || "Student"}</p>
                            </div>
                            <div className="flex gap-2 shrink-0">
                              <Button size="sm" onClick={() => handleInterviewAction(exp._id, "approve")}>Approve</Button>
                              <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleInterviewAction(exp._id, "reject")}>Reject</Button>
                            </div>
                          </div>
                        ))}
                        {pendingClaims.map((cl) => (
                          <div key={cl._id} className="p-3 rounded-lg border flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium truncate">College Claim: {cl.collegeId?.name || "College"}</p>
                              <p className="text-xs text-muted-foreground truncate">{cl.userId?.email}</p>
                            </div>
                            <Button size="sm" variant="outline" asChild><Link to="/admin/colleges">Review</Link></Button>
                          </div>
                        ))}
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {activeSection === "moderation" && <div className="bg-card p-6 rounded-xl border"><AdminModerationQueue /></div>}
            {activeSection === "events" && <div className="bg-card p-6 rounded-xl border"><AdminEventsPanel /></div>}
            {activeSection === "classrooms" && <div className="bg-card p-6 rounded-xl border"><AdminClassrooms /></div>}
            {activeSection === "analytics" && (
              <div className="space-y-6">
                <div className="bg-card p-6 rounded-xl border"><AdminAnalyticsHub /></div>
                <div className="bg-card p-6 rounded-xl border"><AdminFeedMetrics /></div>
              </div>
            )}
            {activeSection === "team-moderation" && <div className="bg-card p-6 rounded-xl border"><AdminTeamModeration /></div>}
            {activeSection === "creators" && <div className="bg-card p-6 rounded-xl border"><AdminCreatorsModeration /></div>}
            {activeSection === "alumni" && <div className="bg-card p-6 rounded-xl border"><AdminAlumniVerification /></div>}
            {activeSection === "skill-swap" && <div className="bg-card p-6 rounded-xl border"><AdminSkillSwap /></div>}
            {activeSection === "financials" && <div className="bg-card p-6 rounded-xl border"><AdminFinancials /></div>}
            {activeSection === "site-pages" && <div className="bg-card p-6 rounded-xl border"><AdminPageManager /></div>}
            {activeSection === "database" && hasPermission("manage_collections") && (
              <div className="bg-card p-6 rounded-xl border"><AdminDatabaseExplorer /></div>
            )}

            {activeSection === "consoles" && (
              <Card>
                <CardHeader>
                  <CardTitle>Specialized Domain Consoles</CardTitle>
                  <CardDescription>Dedicated moderation &amp; operational sub-pages across StudentHub modules.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/ai?tab=settings"><Sparkles className="mr-2.5 h-4 w-4 text-primary" /> AI Key Vault &amp; Telemetry</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/mentors"><Users className="mr-2.5 h-4 w-4 text-blue-500" /> Mentors &amp; Cohorts</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/colleges"><GraduationCap className="mr-2.5 h-4 w-4 text-purple-500" /> College Insights</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/resumes"><FileText className="mr-2.5 h-4 w-4 text-indigo-500" /> Resume Builder &amp; AI</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/community"><MessageSquare className="mr-2.5 h-4 w-4 text-teal-500" /> Community Feed</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/placement"><Activity className="mr-2.5 h-4 w-4 text-green-500" /> Placement Prep</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/placement/admin/drives"><Briefcase className="mr-2.5 h-4 w-4 text-emerald-600" /> Placement Drives</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/career-opportunities"><Briefcase className="mr-2.5 h-4 w-4 text-sky-600" /> Career Opportunities</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/study-groups"><Users className="mr-2.5 h-4 w-4 text-indigo-500" /> Peer Study Groups</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/classrooms"><Video className="mr-2.5 h-4 w-4 text-red-500" /> Virtual Classrooms</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/quizzes-overview"><ClipboardList className="mr-2.5 h-4 w-4 text-amber-500" /> Quizzes Overview</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/quiz-reports"><ShieldAlert className="mr-2.5 h-4 w-4 text-rose-500" /> Quiz Reports</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/news-moderation"><Newspaper className="mr-2.5 h-4 w-4 text-slate-600" /> Tech News Moderation</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/skill-swap"><Activity className="mr-2.5 h-4 w-4 text-pink-500" /> Skill Swap Moderation</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/creators"><Video className="mr-2.5 h-4 w-4 text-indigo-500" /> Creators Zone</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/hostels"><Building2 className="mr-2.5 h-4 w-4 text-emerald-500" /> Student Hostels</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/room-rentals"><Home className="mr-2.5 h-4 w-4 text-blue-600" /> Room Rentals</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/roommates"><Home className="mr-2.5 h-4 w-4 text-cyan-500" /> Roommate Finder</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/repair"><Wrench className="mr-2.5 h-4 w-4 text-gray-600" /> Repair &amp; Maintenance</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/alumni"><GraduationCap className="mr-2.5 h-4 w-4 text-blue-500" /> Alumni Verification</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11" asChild>
                    <Link to="/admin/salary-moderation"><DollarSign className="mr-2.5 h-4 w-4 text-green-600" /> Salary Insights</Link>
                  </Button>
                </CardContent>
              </Card>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;
