import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Activity,
  AlertTriangle,
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck,
  Megaphone,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  fetchGovernanceOverview,
  GovernanceOverviewData,
  searchGovernance,
} from "@/hooks/useAdminGovernance";
import { toast } from "sonner";

interface GovernanceOverviewPanelProps {
  onNavigateSection: (section: string) => void;
  hasPermission: (perm: string) => boolean;
}

export const GovernanceOverviewPanel: React.FC<GovernanceOverviewPanelProps> = ({
  onNavigateSection,
  hasPermission,
}) => {
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [overview, setOverview] = useState<GovernanceOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Record<string, any[]> | null>(null);
  const [searching, setSearching] = useState(false);

  const load = async (r: "7d" | "30d" | "90d" | "all") => {
    try {
      setLoading(true);
      const data = await fetchGovernanceOverview(r);
      setOverview(data);
    } catch {
      toast.error("Failed to load live governance overview.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(range);
  }, [range]);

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

  return (
    <div className="space-y-6">
      {/* Header + Date Filter + Global Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Platform Governance Overview</h2>
          <p className="text-sm text-muted-foreground">
            Real-time administrative metrics sourced from verified MongoDB collections.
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
        </div>
      </div>

      {/* Global Administrative Search */}
      {hasPermission("global_admin_search") && (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={handleGlobalSearch} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                <Input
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

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="cursor-pointer hover:border-primary/40 transition" onClick={() => onNavigateSection("users")}>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Registered Accounts</CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : overview?.users.total ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {overview?.users.active ?? 0} active (30d) • {overview?.users.inactive ?? 0} inactive •{" "}
              {overview?.users.suspended ?? 0} suspended
            </p>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
              +{overview?.users.newRegistrations ?? 0} new registrations • {overview?.users.verified ?? 0} verified
            </p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-primary/40 transition" onClick={() => onNavigateSection("reports")}>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Moderation Reports</CardTitle>
            <ShieldAlert className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {loading ? "—" : overview?.moderation.totalPendingReports ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {overview?.moderation.pendingGovernanceReports ?? 0} governance queue •{" "}
              {overview?.moderation.pendingModuleReports ?? 0} module flags
            </p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-primary/40 transition" onClick={() => onNavigateSection("content")}>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Content Approvals</CardTitle>
            <FileCheck className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : overview?.contentApprovals.totalPending ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {overview?.contentApprovals.events ?? 0} events • {overview?.contentApprovals.notes ?? 0} notes •{" "}
              {overview?.contentApprovals.resources ?? 0} resources • {overview?.contentApprovals.interviewExperiences ?? 0}{" "}
              experiences
            </p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-primary/40 transition" onClick={() => onNavigateSection("health")}>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">Campus Activity &amp; Delivery</CardTitle>
            <Activity className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? "—" : overview?.platformActivity.communitiesCount ?? 0} Communities
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {overview?.platformActivity.publishedOpportunities ?? 0} opportunities •{" "}
              {overview?.platformActivity.upcomingEvents ?? 0} upcoming events
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {overview?.platformActivity.notificationsSent ?? 0} notifications •{" "}
              {overview?.platformActivity.notificationEmailFailures ?? 0} email failures
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Contextual Actions + Recent Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Contextual Quick Actions</CardTitle>
            <CardDescription>Jump directly to permitted governance workflows.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {hasPermission("moderate_reports") && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("reports")}>
                <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-destructive" /> Review Abuse Reports</span>
                <Badge variant="secondary">{overview?.moderation.totalPendingReports ?? 0}</Badge>
              </Button>
            )}
            {hasPermission("moderate_content") && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("content")}>
                <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-amber-600" /> Content Approval Queue</span>
                <Badge variant="secondary">{overview?.contentApprovals.totalPending ?? 0}</Badge>
              </Button>
            )}
            {hasPermission("verify_profiles") && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("users")}>
                <span className="flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Verify Profiles &amp; Hosts</span>
                <Badge variant="secondary">{overview?.users.pendingHostVerifications ?? 0}</Badge>
              </Button>
            )}
            {hasPermission("send_announcements") && (
              <Button variant="outline" className="w-full justify-between" onClick={() => onNavigateSection("announcements")}>
                <span className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-indigo-500" /> Broadcast Announcement</span>
                <Badge variant="secondary">{overview?.platformActivity.announcementsPublished ?? 0}</Badge>
              </Button>
            )}
            {hasPermission("manage_institutions") && (
              <Button variant="outline" className="w-full justify-start gap-2" onClick={() => onNavigateSection("institution")}>
                <Briefcase className="h-4 w-4 text-emerald-600" /> Campus &amp; Department Settings
              </Button>
            )}
            {hasPermission("manage_events") && (
              <Button variant="outline" className="w-full justify-start gap-2" onClick={() => onNavigateSection("legacy-events")}>
                <Calendar className="h-4 w-4 text-sky-600" /> Events &amp; Calendar Approvals
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Recent Administrative Activity</CardTitle>
              <CardDescription>Immutable security &amp; moderation audit trail.</CardDescription>
            </div>
            {hasPermission("view_audit_logs") && (
              <Button size="sm" variant="ghost" onClick={() => onNavigateSection("audit")}>
                Full Audit Log
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {!overview?.recentActivity?.length ? (
              <div className="py-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
                <Bell className="h-6 w-6 opacity-40" />
                No recent governance audit events recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {overview.recentActivity.map((log) => (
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
