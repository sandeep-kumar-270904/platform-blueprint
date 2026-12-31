import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  ExternalLink,
  Flag,
  Network,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  fetchContentModerationQueue,
  fetchGovernanceCommunities,
  fetchGovernanceReports,
  fetchModeratorsList,
  governCommunity,
  moderateContentItem,
  updateReportLifecycle,
} from "@/hooks/useAdminGovernance";
import { toast } from "sonner";

export const GovernanceContentPanel: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [actionTarget, setActionTarget] = useState<{ item: any; action: "approve" | "reject" | "flag" | "remove" | "archive" | "restore" } | null>(null);
  const [reason, setReason] = useState("");
  const [internalNote, setInternalNote] = useState("");

  const loadContent = useCallback(async (targetPage = 1) => {
    try {
      setLoading(true);
      const res = await fetchContentModerationQueue({ type: typeFilter, status: statusFilter, q, page: targetPage, limit: 15 });
      setItems(res.items || []);
      setPage(res.page || targetPage);
      setPages(res.pages || 1);
      setTotal(res.total ?? (res.items || []).length);
    } catch {
      toast.error("Failed to load content moderation queue.");
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, q]);

  useEffect(() => {
    loadContent(1);
  }, [loadContent]);

  const handleConfirmAction = async () => {
    if (!actionTarget) return;
    try {
      await moderateContentItem(actionTarget.item.contentType, actionTarget.item._id, {
        action: actionTarget.action,
        reason,
        internalNote,
      });
      toast.success(`Content ${actionTarget.action} applied and synced to student modules.`);
      setActionTarget(null);
      setReason("");
      setInternalNote("");
      loadContent();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Moderation update failed.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Content Approvals &amp; Lifecycle</h2>
          <p className="text-sm text-muted-foreground">
            Approve, flag, remove, archive, or restore notes, resources, community posts, events, opportunities, and interview experiences.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => loadContent(page)}>
          <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh Queue
        </Button>
      </div>

      <Card>
        <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input
            placeholder="Search content title or subject..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadContent(1)}
            className="sm:col-span-2"
          />
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Content Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Content Types</SelectItem>
              <SelectItem value="note">Shared Notes</SelectItem>
              <SelectItem value="learning_resource">Learning Resources</SelectItem>
              <SelectItem value="community_post">Community Posts</SelectItem>
              <SelectItem value="event">Events</SelectItem>
              <SelectItem value="opportunity">Opportunities</SelectItem>
              <SelectItem value="interview_experience">Interview Experiences</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending Review</SelectItem>
              <SelectItem value="approved">Approved / Active</SelectItem>
              <SelectItem value="flagged">Flagged / Hidden</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="removed">Removed</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {loading ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">Loading content queue...</CardContent>
          </Card>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">No content items match your current filter.</CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={`${item.contentType}_${item._id}`}>
              <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="uppercase text-[11px]">
                      {item.contentType.replace("_", " ")}
                    </Badge>
                    <Badge
                      variant={
                        item.status === "approved"
                          ? "secondary"
                          : item.status === "pending" || item.status === "flagged"
                          ? "default"
                          : "destructive"
                      }
                    >
                      {item.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      By {item.author} • {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ""}
                    </span>
                  </div>
                  <div className="font-semibold truncate">{item.title}</div>
                  {item.subtitle && <div className="text-xs text-muted-foreground">{item.subtitle}</div>}
                  {item.moderationNote && (
                    <div className="text-xs text-amber-700 dark:text-amber-400">Note: {item.moderationNote}</div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 shrink-0">
                  <Button size="sm" variant="ghost" asChild>
                    <Link to={`/admin/moderation/content/${item.contentType}/${item._id}`}>
                      <ExternalLink className="h-3.5 w-3.5 mr-1" /> Review Detail
                    </Link>
                  </Button>
                  {item.status !== "approved" && (
                    <Button
                      size="sm"
                      onClick={() => setActionTarget({ item, action: item.status === "removed" || item.status === "archived" ? "restore" : "approve" })}
                    >
                      {item.status === "removed" || item.status === "archived" ? (
                        <><RotateCcw className="h-3.5 w-3.5 mr-1" /> Restore</>
                      ) : (
                        <><Check className="h-3.5 w-3.5 mr-1" /> Approve</>
                      )}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setActionTarget({ item, action: "flag" })}>
                    <Flag className="h-3.5 w-3.5 mr-1" /> Flag
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setActionTarget({ item, action: "archive" })}>
                    <Archive className="h-3.5 w-3.5 mr-1" /> Archive
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setActionTarget({ item, action: "reject" })}>
                    <X className="h-3.5 w-3.5 mr-1" /> Reject
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => setActionTarget({ item, action: "remove" })}>
                    <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Page {page} of {pages} ({total} items)
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => loadContent(page - 1)}>
            Previous
          </Button>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => loadContent(page + 1)}>
            Next
          </Button>
        </div>
      </div>

      <Dialog open={Boolean(actionTarget)} onOpenChange={(o) => !o && setActionTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">Confirm Content {actionTarget?.action}</DialogTitle>
            <DialogDescription>
              Updating <strong>{actionTarget?.item?.title}</strong> records an immutable audit event and updates student-facing availability.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Moderation Reason (Visible to Author)</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Policy compliance verified / Duplicate or outdated syllabus" />
            </div>
            <div className="space-y-1.5">
              <Label>Internal Moderator Note</Label>
              <Textarea rows={2} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} placeholder="Internal traceability note..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmAction}>Confirm Action</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const GovernanceReportsPanel: React.FC = () => {
  const [reports, setReports] = useState<any[]>([]);
  const [moderators, setModerators] = useState<Array<{ _id: string; name: string; governanceRole: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [targetTypeFilter, setTargetTypeFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "priority">("newest");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [activeReport, setActiveReport] = useState<any>(null);
  const [nextStatus, setNextStatus] = useState("under_review");
  const [nextPriority, setNextPriority] = useState("medium");
  const [assignedMod, setAssignedMod] = useState("unassigned");
  const [internalNote, setInternalNote] = useState("");
  const [resolutionSummary, setResolutionSummary] = useState("");

  const loadReports = useCallback(async (targetPage = 1) => {
    try {
      setLoading(true);
      const [repRes, modRes] = await Promise.all([
        fetchGovernanceReports({
          q: q.trim() || undefined,
          status: statusFilter,
          category: categoryFilter,
          priority: priorityFilter,
          targetType: targetTypeFilter,
          sort: sortOrder,
          page: targetPage,
          limit: 15,
        }),
        fetchModeratorsList(),
      ]);
      setReports(repRes.reports || []);
      setPage(repRes.page || targetPage);
      setPages(repRes.pages || 1);
      setTotal(repRes.total ?? (repRes.reports || []).length);
      setModerators(modRes.moderators || []);
    } catch {
      toast.error("Failed to load moderation queue.");
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, categoryFilter, priorityFilter, targetTypeFilter, sortOrder]);

  useEffect(() => {
    loadReports(1);
  }, [loadReports]);

  const openManage = (rep: any) => {
    setActiveReport(rep);
    setNextStatus(rep.status || "submitted");
    setNextPriority(rep.priority || "medium");
    setAssignedMod(rep.assignedModeratorId?._id || "unassigned");
    setInternalNote("");
    setResolutionSummary(rep.resolutionSummary || "");
  };

  const handleSaveLifecycle = async (escalate = false) => {
    if (!activeReport) return;
    try {
      await updateReportLifecycle(activeReport._id, {
        status: escalate ? undefined : nextStatus,
        priority: escalate ? "critical" : nextPriority,
        assignedModeratorId: assignedMod === "unassigned" ? null : assignedMod,
        internalNote,
        resolutionSummary,
        escalate,
      });
      toast.success(escalate ? "Case escalated to critical attention." : "Report lifecycle updated cleanly.");
      setActiveReport(null);
      loadReports(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update report.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Reports &amp; Moderation Lifecycle Center</h2>
          <p className="text-sm text-muted-foreground">
            Triage abuse, harassment, scam, and policy reports with masked reporter protection, search, sorting, and moderator assignment.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => loadReports(page)}>
          <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh
        </Button>
      </div>

      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              placeholder="Search reason, details, target title, or ID..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadReports(1)}
              className="lg:col-span-2"
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger><SelectValue placeholder="Lifecycle Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="under_review">Under Review</SelectItem>
                <SelectItem value="assigned">Assigned</SelectItem>
                <SelectItem value="action_required">Action Required</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="dismissed">Dismissed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="harassment">Harassment</SelectItem>
                <SelectItem value="spam">Spam</SelectItem>
                <SelectItem value="inappropriate_content">Inappropriate Content</SelectItem>
                <SelectItem value="inappropriate_post">Inappropriate Post</SelectItem>
                <SelectItem value="misleading_opportunity">Misleading Opportunity</SelectItem>
                <SelectItem value="suspicious_account">Suspicious Account</SelectItem>
                <SelectItem value="abusive_behavior">Abusive Behavior</SelectItem>
                <SelectItem value="inappropriate_resource">Inappropriate Resource</SelectItem>
                <SelectItem value="community_misuse">Community Misuse</SelectItem>
                <SelectItem value="policy_violation">Policy Violation</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select value={targetTypeFilter} onValueChange={setTargetTypeFilter}>
              <SelectTrigger><SelectValue placeholder="Reported Target Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Target Types</SelectItem>
                <SelectItem value="user">Accounts / Profiles</SelectItem>
                <SelectItem value="community_post">Community Posts</SelectItem>
                <SelectItem value="community_comment">Comments</SelectItem>
                <SelectItem value="note">Notes</SelectItem>
                <SelectItem value="learning_resource">Learning Resources</SelectItem>
                <SelectItem value="opportunity">Opportunities</SelectItem>
                <SelectItem value="event">Events</SelectItem>
                <SelectItem value="interview_experience">Interview Experiences</SelectItem>
              </SelectContent>
            </Select>

            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger><SelectValue placeholder="Priority" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priorities</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortOrder} onValueChange={(v) => setSortOrder(v as "newest" | "oldest" | "priority")}>
              <SelectTrigger><SelectValue placeholder="Sort Order" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Sort: Newest First</SelectItem>
                <SelectItem value="priority">Sort: Highest Priority</SelectItem>
                <SelectItem value="oldest">Sort: Oldest First</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {loading ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading reports...</CardContent></Card>
        ) : reports.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground flex flex-col items-center gap-2">
              <ShieldAlert className="h-8 w-8 opacity-40" />
              No reports match your selected filters.
            </CardContent>
          </Card>
        ) : (
          reports.map((rep) => (
            <Card key={rep._id}>
              <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="uppercase text-[10px]">
                      {rep.category?.replace("_", " ")}
                    </Badge>
                    <Badge variant={rep.priority === "critical" || rep.priority === "high" ? "destructive" : "secondary"}>
                      {rep.priority || "medium"} priority
                    </Badge>
                    <Badge>{rep.status}</Badge>
                    <span className="text-xs text-muted-foreground">
                      Target: {rep.targetType} ({rep.targetTitle || rep.targetId})
                    </span>
                  </div>
                  <p className="font-medium text-sm">{rep.reason}</p>
                  {rep.details && <p className="text-xs text-muted-foreground">{rep.details}</p>}
                  {rep.resolutionSummary && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Resolution: {rep.resolutionSummary}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Reporter: {rep.reporter?.label || "Protected"} • Assigned:{" "}
                    {rep.assignedModeratorId?.full_name || "Unassigned"} •{" "}
                    {rep.createdAt ? new Date(rep.createdAt).toLocaleString() : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {rep.source !== "legacy" && (
                    <Button size="sm" variant="ghost" asChild>
                      <Link to={`/admin/moderation/reports/${rep._id}`}>
                        <ExternalLink className="h-3.5 w-3.5 mr-1" /> Full Case
                      </Link>
                    </Button>
                  )}
                  <Button size="sm" onClick={() => openManage(rep)}>
                    Manage Case
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Page {page} of {pages} ({total} report{total === 1 ? "" : "s"})
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => loadReports(page - 1)}>
            Previous
          </Button>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => loadReports(page + 1)}>
            Next
          </Button>
        </div>
      </div>

      <Dialog open={Boolean(activeReport)} onOpenChange={(o) => !o && setActiveReport(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Moderation Report Case</DialogTitle>
            <DialogDescription>
              Reporter identity remains shielded from reported users. All state transitions are logged.
            </DialogDescription>
          </DialogHeader>
          {activeReport && (
            <div className="space-y-4">
              <div className="rounded-lg border p-3 bg-muted/20 text-xs space-y-1">
                <div><strong>Reason:</strong> {activeReport.reason}</div>
                {activeReport.details && <div><strong>Details:</strong> {activeReport.details}</div>}
                <div><strong>Target:</strong> {activeReport.targetType} • {activeReport.targetId}</div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Lifecycle Status</Label>
                  <Select value={nextStatus} onValueChange={setNextStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="submitted">Submitted</SelectItem>
                      <SelectItem value="under_review">Under Review</SelectItem>
                      <SelectItem value="assigned">Assigned</SelectItem>
                      <SelectItem value="action_required">Action Required</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                      <SelectItem value="dismissed">Dismissed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Priority</Label>
                  <Select value={nextPriority} onValueChange={setNextPriority}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Assign Moderator</Label>
                <Select value={assignedMod} onValueChange={setAssignedMod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {moderators.map((m) => (
                      <SelectItem key={m._id} value={m._id}>
                        {m.name} ({m.governanceRole})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {Array.isArray(activeReport.internalNotes) && activeReport.internalNotes.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Previous Internal Notes</Label>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {activeReport.internalNotes.map((n: any, idx: number) => (
                      <div key={n._id || idx} className="text-xs rounded border p-2 bg-muted/15">
                        <span className="font-semibold">{n.authorName}:</span> {n.note}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Add Internal Moderator Note</Label>
                <Textarea rows={2} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} placeholder="Private review note..." />
              </div>

              <div className="space-y-1.5">
                <Label>Resolution Summary</Label>
                <Textarea rows={2} value={resolutionSummary} onChange={(e) => setResolutionSummary(e.target.value)} placeholder="Outcome summary..." />
              </div>
            </div>
          )}
          <DialogFooter className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setActiveReport(null)}>Cancel</Button>
            {activeReport?.source !== "legacy" && (
              <Button variant="secondary" onClick={() => handleSaveLifecycle(true)}>
                <AlertTriangle className="h-3.5 w-3.5 mr-1 text-amber-600" /> Escalate
              </Button>
            )}
            <Button onClick={() => handleSaveLifecycle(false)}>Save Case Update</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const GovernanceCommunitiesPanel: React.FC = () => {
  const [communities, setCommunities] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchGovernanceCommunities(q);
      setCommunities(res.communities || []);
    } catch {
      toast.error("Failed to load communities directory.");
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (id: string, action: "verify" | "unverify" | "archive" | "restore") => {
    try {
      await governCommunity(id, action);
      toast.success(`Community ${action} applied cleanly.`);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Community update failed.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Network className="h-5 w-5 text-primary" />
            Communities &amp; Collaboration Governance
          </h2>
          <p className="text-sm text-muted-foreground">
            Verify official campus communities, review policies, archive inactive spaces, or restore suspended hubs.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh
        </Button>
      </div>

      <Card>
        <CardContent className="pt-4 flex gap-2">
          <Input
            placeholder="Search community name, category, or department..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
          <Button type="button" onClick={load}>Search</Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {loading ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading communities...</CardContent></Card>
        ) : communities.length === 0 ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No communities found.</CardContent></Card>
        ) : (
          communities.map((c) => (
            <Card key={c._id}>
              <CardHeader className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 space-y-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-base">{c.name}</CardTitle>
                    {c.isVerified && (
                      <Badge className="bg-emerald-600 gap-1"><CheckCircle2 className="h-3 w-3" /> Verified</Badge>
                    )}
                    <Badge variant="outline">{c.visibility || "public"}</Badge>
                    <Badge variant={c.status === "archived" ? "destructive" : "secondary"}>{c.status || "active"}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {c.category} {c.department ? `• Dept: ${c.department}` : ""} • {c.memberCount || 0} members
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {c.isVerified ? (
                    <Button size="sm" variant="outline" onClick={() => handleAction(c._id, "unverify")}>Unverify</Button>
                  ) : (
                    <Button size="sm" onClick={() => handleAction(c._id, "verify")}>Verify</Button>
                  )}
                  {c.status === "archived" ? (
                    <Button size="sm" variant="outline" onClick={() => handleAction(c._id, "restore")}>Restore</Button>
                  ) : (
                    <Button size="sm" variant="destructive" onClick={() => handleAction(c._id, "archive")}>Archive</Button>
                  )}
                </div>
              </CardHeader>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
