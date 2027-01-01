import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createAdminHelpArticle,
  deleteAdminHelpArticle,
  fetchAdminFeedbackAnalytics,
  fetchAdminHelpArticles,
  fetchAdminProductFeedback,
  fetchAdminSupportTickets,
  updateAdminHelpArticle,
  updateAdminProductFeedback,
  updateAdminSupportTicket,
} from "@/hooks/usePhase9Ux";
import { useAuth } from "@/hooks/useAuth";
import api from "@/lib/api";
import { formatRegionalDateTime } from "@/lib/dateFormat";
import { safeHref } from "@/lib/safeUrl";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Download,
  ExternalLink,
  LifeBuoy,
  Loader2,
  Lock,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

async function downloadStaffAttachment(url: string, label: string) {
  const safe = safeHref(url, { allowRelative: true });
  if (!safe || safe === "#") return;
  if (safe.includes("/api/support/attachments/") || safe.includes("/api/product-feedback/attachments/")) {
    try {
      const apiPath = safe.startsWith("/api/") ? safe.replace(/^\/api/, "") : safe;
      const res = await api.get(apiPath, { responseType: "blob" });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = label || "evidence";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to download attachment.");
    }
    return;
  }
  window.open(safe, "_blank", "noopener,noreferrer");
}

export const GovernanceSupportFeedbackPanel = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<"tickets" | "articles" | "feedback">("tickets");
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [articlesLoading, setArticlesLoading] = useState(true);

  const [tickets, setTickets] = useState<any[]>([]);
  const [staffAgents, setStaffAgents] = useState<any[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<any[]>([]);
  const [feedbackAnalytics, setFeedbackAnalytics] = useState<any | null>(null);
  const [helpArticles, setHelpArticles] = useState<any[]>([]);
  const [helpCategories, setHelpCategories] = useState<Array<{ id: string; label: string }>>([]);

  const [queueFilter, setQueueFilter] = useState<"all" | "mine" | "unassigned" | "escalated">("all");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Feedback filters & drafts
  const [fbQueueFilter, setFbQueueFilter] = useState<"all" | "mine" | "unassigned">("all");
  const [fbStatusFilter, setFbStatusFilter] = useState("");
  const [fbCategoryFilter, setFbCategoryFilter] = useState("");
  const [fbModuleFilter, setFbModuleFilter] = useState("");
  const [fbPriorityFilter, setFbPriorityFilter] = useState("");
  const [fbSearchQuery, setFbSearchQuery] = useState("");
  const [fbPublicDrafts, setFbPublicDrafts] = useState<Record<string, string>>({});
  const [fbInternalDrafts, setFbInternalDrafts] = useState<Record<string, string>>({});
  const [fbDupDrafts, setFbDupDrafts] = useState<Record<string, string>>({});

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [escalationDrafts, setEscalationDrafts] = useState<Record<string, string>>({});
  const [resolutionDrafts, setResolutionDrafts] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Help article composer
  const [newArtTitle, setNewArtTitle] = useState("");
  const [newArtCategory, setNewArtCategory] = useState("technical_issues");
  const [newArtSummary, setNewArtSummary] = useState("");
  const [newArtBody, setNewArtBody] = useState("");
  const [newArtRoute, setNewArtRoute] = useState("/support");
  const [newArtStatus, setNewArtStatus] = useState<"draft" | "published">("draft");
  const [savingArt, setSavingArt] = useState(false);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    try {
      const data = await fetchAdminSupportTickets({
        queue: queueFilter,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        q: searchQuery.trim() || undefined,
      });
      setTickets(data.tickets || []);
      if (Array.isArray(data.staffAgents)) setStaffAgents(data.staffAgents);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not load support tickets");
    } finally {
      setTicketsLoading(false);
    }
  }, [queueFilter, statusFilter, priorityFilter, searchQuery]);

  const loadFeedback = useCallback(async () => {
    setFeedbackLoading(true);
    try {
      const [data, analytics] = await Promise.all([
        fetchAdminProductFeedback({
          queue: fbQueueFilter,
          status: fbStatusFilter || undefined,
          category: fbCategoryFilter || undefined,
          module: fbModuleFilter || undefined,
          priority: fbPriorityFilter || undefined,
          q: fbSearchQuery.trim() || undefined,
        }),
        typeof fetchAdminFeedbackAnalytics === "function"
          ? fetchAdminFeedbackAnalytics({
              category: fbCategoryFilter || undefined,
              module: fbModuleFilter || undefined,
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      setFeedbackItems(data.feedback || []);
      if (Array.isArray(data.staffAgents) && data.staffAgents.length > 0) {
        setStaffAgents(data.staffAgents);
      }
      if (analytics) setFeedbackAnalytics(analytics);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not load product feedback");
    } finally {
      setFeedbackLoading(false);
    }
  }, [fbQueueFilter, fbStatusFilter, fbCategoryFilter, fbModuleFilter, fbPriorityFilter, fbSearchQuery]);

  const loadArticles = useCallback(async () => {
    setArticlesLoading(true);
    try {
      const data = await fetchAdminHelpArticles();
      setHelpArticles(data.articles || []);
      if (data.categories?.length) setHelpCategories(data.categories);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not load help articles");
    } finally {
      setArticlesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
    loadFeedback();
    loadArticles();
  }, []);

  const handleTicketUpdate = async (
    ticketId: string,
    payload: {
      status?: string;
      priority?: string;
      assignedTo?: string | null;
      replyMessage?: string;
      internalNote?: string;
      escalate?: boolean;
      escalationReason?: string;
      resolutionSummary?: string;
    }
  ) => {
    setUpdatingId(ticketId);
    try {
      const res = await updateAdminSupportTicket(ticketId, payload);
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? res.ticket : t)));
      if (payload.replyMessage) {
        setReplyDrafts((prev) => ({ ...prev, [ticketId]: "" }));
      }
      if (payload.internalNote) {
        setNoteDrafts((prev) => ({ ...prev, [ticketId]: "" }));
      }
      if (payload.escalate) {
        setEscalationDrafts((prev) => ({ ...prev, [ticketId]: "" }));
      }
      toast.success("Support ticket updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update ticket");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleFeedbackUpdate = async (
    id: string,
    payload: {
      status?: string;
      priority?: string;
      assignedTo?: string | null;
      duplicateOf?: string | null;
      adminNote?: string;
      publicReply?: string;
      internalNote?: string;
    }
  ) => {
    setUpdatingId(id);
    try {
      const res = await updateAdminProductFeedback(id, payload);
      setFeedbackItems((prev) => prev.map((f) => (f._id === id ? res.feedback : f)));
      if (payload.publicReply) setFbPublicDrafts((prev) => ({ ...prev, [id]: "" }));
      if (payload.internalNote) setFbInternalDrafts((prev) => ({ ...prev, [id]: "" }));
      if (payload.duplicateOf) setFbDupDrafts((prev) => ({ ...prev, [id]: "" }));
      toast.success("Feedback updated");
      if (typeof fetchAdminFeedbackAnalytics === "function") {
        fetchAdminFeedbackAnalytics({
          category: fbCategoryFilter || undefined,
          module: fbModuleFilter || undefined,
        })
          .then((a) => setFeedbackAnalytics(a))
          .catch(() => {});
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update feedback");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCreateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newArtTitle.trim() || !newArtSummary.trim()) return;
    setSavingArt(true);
    try {
      const res = await createAdminHelpArticle({
        title: newArtTitle.trim(),
        category: newArtCategory,
        summary: newArtSummary.trim(),
        body: newArtBody.trim() || newArtSummary.trim(),
        routeHref: newArtRoute.trim() || "/support",
        status: newArtStatus,
      });
      setHelpArticles((prev) => [res.article, ...prev]);
      setNewArtTitle("");
      setNewArtSummary("");
      setNewArtBody("");
      toast.success(`Help article "${res.article.title}" saved as ${res.article.status}.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create Help Center article.");
    } finally {
      setSavingArt(false);
    }
  };

  const handleArticleStatusChange = async (id: string, status: "draft" | "published" | "archived") => {
    try {
      const res = await updateAdminHelpArticle(id, { status });
      setHelpArticles((prev) => prev.map((a) => (a._id === id ? res.article : a)));
      toast.success(`Article marked as ${status}.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update article status.");
    }
  };

  const handleDeleteArticle = async (id: string) => {
    try {
      await deleteAdminHelpArticle(id);
      setHelpArticles((prev) => prev.filter((a) => a._id !== id));
      toast.success("Help article deleted.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete article.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-primary" /> Support Staff Workspace &amp; Help Center
          </h2>
          <p className="text-sm text-muted-foreground">
            Triage student tickets, assign agents, add private internal notes, escalate cases, and publish Help articles.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            loadTickets();
            loadFeedback();
            loadArticles();
          }}
        >
          <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <TabsList>
          <TabsTrigger value="tickets">Support Tickets ({tickets.length})</TabsTrigger>
          <TabsTrigger value="articles">Help Center Articles ({helpArticles.length})</TabsTrigger>
          <TabsTrigger value="feedback">Product Feedback ({feedbackItems.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="tickets" className="space-y-4 mt-4">
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Support queue filter"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={queueFilter}
              onChange={(e) => setQueueFilter(e.target.value as any)}
            >
              <option value="all">All Queues</option>
              <option value="mine">Assigned to Me</option>
              <option value="unassigned">Unassigned</option>
              <option value="escalated">Escalated</option>
            </select>
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ticket #, subject, description..."
              className="max-w-xs"
            />
            <select
              aria-label="Filter status"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_for_user">Waiting for User</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <select
              aria-label="Filter priority"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="">All priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <Button variant="secondary" onClick={loadTickets}>
              Apply
            </Button>
          </div>

          {ticketsLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : tickets.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No support tickets match your filters.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {tickets.map((ticket) => {
                const isClosed = ticket.status === "closed";
                return (
                  <Card key={ticket._id} className={ticket.escalated ? "border-destructive/40" : ""}>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {ticket.ticketNumber}
                            </Badge>
                            {ticket.escalated && (
                              <Badge variant="destructive" className="text-[10px] gap-1">
                                <AlertTriangle className="h-3 w-3" /> Escalated
                              </Badge>
                            )}
                            <Badge variant="secondary" className="text-[10px] capitalize">
                              {ticket.priority}
                            </Badge>
                          </div>
                          <CardTitle className="text-base">{ticket.subject}</CardTitle>
                          <CardDescription>
                            {ticket.userId?.full_name || ticket.userId?.username || "Student"} (
                            {ticket.userId?.email || "—"}) · Category:{" "}
                            {String(ticket.category).replace(/_/g, " ")}
                          </CardDescription>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Assign ticket"
                            className="h-8 px-2 rounded-md border bg-background text-xs"
                            value={ticket.assignedTo?._id || ticket.assignedTo || ""}
                            disabled={updatingId === ticket._id}
                            onChange={(e) =>
                              handleTicketUpdate(ticket._id, {
                                assignedTo: e.target.value || null,
                              })
                            }
                          >
                            <option value="">Unassigned</option>
                            {staffAgents.map((agent) => (
                              <option key={agent._id} value={agent._id}>
                                {agent.full_name || agent.username || agent.email} (
                                {agent.governanceRole || "admin"})
                              </option>
                            ))}
                          </select>
                          {user?.id && (ticket.assignedTo?._id || ticket.assignedTo) !== user.id && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              disabled={updatingId === ticket._id}
                              onClick={() =>
                                handleTicketUpdate(ticket._id, { assignedTo: user.id })
                              }
                            >
                              Assign to Me
                            </Button>
                          )}
                          <select
                            aria-label="Ticket status"
                            className="h-8 px-2 rounded-md border bg-background text-xs"
                            value={ticket.status}
                            disabled={updatingId === ticket._id || isClosed}
                            onChange={(e) =>
                              handleTicketUpdate(ticket._id, { status: e.target.value })
                            }
                          >
                            <option value="open">Open</option>
                            <option value="in_progress">In Progress</option>
                            <option value="waiting_for_user">Waiting for User</option>
                            <option value="resolved">Resolved</option>
                            <option value="closed">Closed</option>
                          </select>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <p className="text-sm whitespace-pre-wrap">{ticket.description}</p>

                      {Array.isArray(ticket.attachments) && ticket.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {ticket.attachments.map((att: any, idx: number) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => downloadStaffAttachment(att.url, att.label)}
                              className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-[11px] hover:bg-muted"
                            >
                              {att.url?.includes("/api/support/attachments/") ? (
                                <Download className="h-3 w-3" />
                              ) : (
                                <ExternalLink className="h-3 w-3" />
                              )}
                              <span>{att.label || "Evidence"}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {ticket.escalated && ticket.escalationReason && (
                        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-2.5 text-xs">
                          <span className="font-semibold text-destructive">Escalation Reason: </span>
                          <span>{ticket.escalationReason}</span>
                        </div>
                      )}

                      {Array.isArray(ticket.replies) && ticket.replies.length > 0 && (
                        <div className="space-y-2 border-t pt-3">
                          <p className="text-xs font-semibold text-muted-foreground">
                            Public Conversation ({ticket.replies.length})
                          </p>
                          {ticket.replies.slice(-5).map((rep: any, idx: number) => (
                            <div
                              key={rep._id || idx}
                              className={`rounded-lg border p-2.5 text-xs ${
                                rep.isStaffReply || rep.authorRole === "staff"
                                  ? "bg-primary/5 border-primary/25"
                                  : "bg-muted/30"
                              }`}
                            >
                              <div className="flex justify-between gap-2 font-semibold mb-0.5">
                                <span>
                                  {rep.isStaffReply ? `${rep.authorName || "Support Staff"} (Staff)` : rep.authorName || "Student"}
                                </span>
                                <span className="text-muted-foreground font-normal">
                                  {formatRegionalDateTime(rep.createdAt)}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap">{rep.message}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Private Internal Staff Notes */}
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                          <Lock className="h-3.5 w-3.5" />
                          <span>Private Internal Notes ({(ticket.internalNotes || []).length}) — Staff Only</span>
                        </div>
                        {(ticket.internalNotes || []).map((n: any, idx: number) => (
                          <div key={n._id || idx} className="rounded border bg-background/80 p-2 text-xs">
                            <div className="flex justify-between gap-2 font-medium text-muted-foreground">
                              <span>
                                {n.authorName} ({n.authorRole})
                              </span>
                              <span>{formatRegionalDateTime(n.createdAt)}</span>
                            </div>
                            <p className="mt-0.5 whitespace-pre-wrap">{n.note}</p>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <Input
                            value={noteDrafts[ticket._id] || ""}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [ticket._id]: e.target.value }))
                            }
                            placeholder="Add private staff note (never shown to student)..."
                            className="h-8 text-xs"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs shrink-0"
                            disabled={updatingId === ticket._id || !(noteDrafts[ticket._id] || "").trim()}
                            onClick={() =>
                              handleTicketUpdate(ticket._id, {
                                internalNote: noteDrafts[ticket._id].trim(),
                              })
                            }
                          >
                            Save Note
                          </Button>
                        </div>
                      </div>

                      {!isClosed && (
                        <div className="space-y-3 pt-1 border-t">
                          <div className="flex gap-2">
                            <Textarea
                              rows={2}
                              placeholder="Write a public reply to the student..."
                              value={replyDrafts[ticket._id] || ""}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [ticket._id]: e.target.value }))
                              }
                            />
                            <Button
                              size="sm"
                              className="self-end shrink-0"
                              disabled={updatingId === ticket._id || !(replyDrafts[ticket._id] || "").trim()}
                              onClick={() =>
                                handleTicketUpdate(ticket._id, {
                                  replyMessage: replyDrafts[ticket._id].trim(),
                                  status: ticket.status === "open" ? "in_progress" : ticket.status,
                                })
                              }
                            >
                              <Send className="h-3.5 w-3.5 mr-1" /> Reply
                            </Button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {!ticket.escalated && (
                              <div className="flex gap-1.5">
                                <Input
                                  value={escalationDrafts[ticket._id] || ""}
                                  onChange={(e) =>
                                    setEscalationDrafts((prev) => ({
                                      ...prev,
                                      [ticket._id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Escalation reason..."
                                  className="h-8 text-xs"
                                />
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="h-8 text-xs shrink-0"
                                  disabled={updatingId === ticket._id}
                                  onClick={() =>
                                    handleTicketUpdate(ticket._id, {
                                      escalate: true,
                                      escalationReason:
                                        (escalationDrafts[ticket._id] || "").trim() ||
                                        "Escalated for specialist review",
                                    })
                                  }
                                >
                                  Escalate
                                </Button>
                              </div>
                            )}

                            <div className="flex gap-1.5">
                              <Input
                                value={resolutionDrafts[ticket._id] || ""}
                                onChange={(e) =>
                                  setResolutionDrafts((prev) => ({
                                    ...prev,
                                    [ticket._id]: e.target.value,
                                  }))
                                }
                                placeholder="Resolution summary..."
                                className="h-8 text-xs"
                              />
                              {ticket.status !== "resolved" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="h-8 text-xs shrink-0"
                                  disabled={updatingId === ticket._id}
                                  onClick={() =>
                                    handleTicketUpdate(ticket._id, {
                                      status: "resolved",
                                      resolutionSummary: (resolutionDrafts[ticket._id] || "").trim(),
                                    })
                                  }
                                >
                                  Resolve
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs shrink-0"
                                disabled={updatingId === ticket._id}
                                onClick={() =>
                                  handleTicketUpdate(ticket._id, {
                                    status: "closed",
                                    resolutionSummary: (resolutionDrafts[ticket._id] || "").trim(),
                                  })
                                }
                              >
                                Close
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="articles" className="space-y-5 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Plus className="h-4 w-4 text-primary" /> Create Help Center Article
              </CardTitle>
              <CardDescription>
                Draft guides remain hidden from students until explicitly published.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateArticle} className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="art-title">Title *</Label>
                    <Input
                      id="art-title"
                      value={newArtTitle}
                      onChange={(e) => setNewArtTitle(e.target.value)}
                      required
                      placeholder="How to use Study Planner reminders"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="art-cat">Category</Label>
                    <select
                      id="art-cat"
                      className="h-10 w-full px-3 rounded-md border bg-background text-sm"
                      value={newArtCategory}
                      onChange={(e) => setNewArtCategory(e.target.value)}
                    >
                      {helpCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="art-status">Initial Visibility</Label>
                    <select
                      id="art-status"
                      className="h-10 w-full px-3 rounded-md border bg-background text-sm"
                      value={newArtStatus}
                      onChange={(e) => setNewArtStatus(e.target.value as any)}
                    >
                      <option value="draft">Draft (Staff Only)</option>
                      <option value="published">Published (Public)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="art-sum">Summary *</Label>
                    <Input
                      id="art-sum"
                      value={newArtSummary}
                      onChange={(e) => setNewArtSummary(e.target.value)}
                      required
                      placeholder="Short overview shown in search results"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="art-route">Linked Route</Label>
                    <Input
                      id="art-route"
                      value={newArtRoute}
                      onChange={(e) => setNewArtRoute(e.target.value)}
                      placeholder="/learning/planner"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="art-body">Article Body (blank line separates paragraphs)</Label>
                  <Textarea
                    id="art-body"
                    rows={3}
                    value={newArtBody}
                    onChange={(e) => setNewArtBody(e.target.value)}
                    placeholder="Accurate step-by-step guidance matching StudentHub features..."
                  />
                </div>
                <Button type="submit" disabled={savingArt}>
                  {savingArt && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Create Article
                </Button>
              </form>
            </CardContent>
          </Card>

          {articlesLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-2.5">
              {helpArticles.map((art) => (
                <Card key={art._id || art.slug}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <BookOpen className="h-4 w-4 text-primary shrink-0" />
                        <span className="font-semibold text-sm">{art.title}</span>
                        <Badge variant={art.status === "published" ? "default" : "secondary"} className="text-[10px] capitalize">
                          {art.status}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {art.categoryLabel}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{art.summary}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Slug: <code>{art.slug}</code> · Helpful: {art.helpfulCount || 0} / Not helpful:{" "}
                        {art.notHelpfulCount || 0}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Article status for ${art.title}`}
                        className="h-8 px-2 rounded-md border bg-background text-xs"
                        value={art.status}
                        onChange={(e) => handleArticleStatusChange(art._id, e.target.value as any)}
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                        <option value="archived">Archived</option>
                      </select>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${art.title}`}
                        onClick={() => handleDeleteArticle(art._id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="feedback" className="space-y-5 mt-4">
          {feedbackAnalytics && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" /> Feedback Analytics (Last {feedbackAnalytics.windowDays} Days)
                </CardTitle>
                <CardDescription>
                  Computed directly from submitted feedback records with duplicate submissions separated.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground">Total Submissions</div>
                    <div className="text-2xl font-bold">{feedbackAnalytics.totalSubmissions}</div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground">Unique Feedback</div>
                    <div className="text-2xl font-bold">{feedbackAnalytics.uniqueIssuesCount}</div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground">Marked Duplicates</div>
                    <div className="text-2xl font-bold">{feedbackAnalytics.duplicateCount}</div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground">Avg Experience Rating</div>
                    <div className="text-2xl font-bold">
                      {feedbackAnalytics.averageRating !== null
                        ? `${feedbackAnalytics.averageRating} / 5`
                        : "Not rated"}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-md border p-3 space-y-1.5">
                    <div className="font-semibold">By Category</div>
                    {(feedbackAnalytics.byCategory || []).length === 0 ? (
                      <p className="text-muted-foreground">No records</p>
                    ) : (
                      feedbackAnalytics.byCategory.map((c: any) => (
                        <div key={c._id} className="flex justify-between capitalize">
                          <span>{String(c._id).replace(/_/g, " ")}</span>
                          <span className="font-mono">{c.uniqueCount} unique ({c.count} total)</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-md border p-3 space-y-1.5">
                    <div className="font-semibold">By Module</div>
                    {(feedbackAnalytics.byModule || []).length === 0 ? (
                      <p className="text-muted-foreground">No records</p>
                    ) : (
                      feedbackAnalytics.byModule.slice(0, 6).map((m: any) => (
                        <div key={m._id} className="flex justify-between capitalize">
                          <span>{String(m._id).replace(/_/g, " ")}</span>
                          <span className="font-mono">{m.uniqueCount} unique</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-md border p-3 space-y-1.5">
                    <div className="font-semibold">Status Distribution &amp; Common Issues</div>
                    {(feedbackAnalytics.byStatus || []).map((s: any) => (
                      <div key={s._id} className="flex justify-between capitalize">
                        <span>{String(s._id).replace(/_/g, " ")}</span>
                        <span className="font-mono">{s.count}</span>
                      </div>
                    ))}
                    {(feedbackAnalytics.commonIssues || []).length > 0 && (
                      <div className="pt-2 border-t mt-2 space-y-1">
                        <div className="font-semibold">Top Issue Areas</div>
                        {feedbackAnalytics.commonIssues.slice(0, 3).map((ci: any, idx: number) => (
                          <div key={idx} className="text-muted-foreground truncate">
                            • {String(ci.module).replace(/_/g, " ")} ({String(ci.category).replace(/_/g, " ")}): {ci.uniqueCount}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Feedback queue filter"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={fbQueueFilter}
              onChange={(e) => setFbQueueFilter(e.target.value as any)}
            >
              <option value="all">All Queues</option>
              <option value="mine">Assigned to Me</option>
              <option value="unassigned">Unassigned</option>
            </select>
            <Input
              value={fbSearchQuery}
              onChange={(e) => setFbSearchQuery(e.target.value)}
              placeholder="Search ref, title, description..."
              className="max-w-xs"
            />
            <select
              aria-label="Filter feedback category"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={fbCategoryFilter}
              onChange={(e) => setFbCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              <option value="feature_request">Feature Request</option>
              <option value="bug_report">Bug Report</option>
              <option value="ui_feedback">UI / UX Feedback</option>
              <option value="general_suggestion">General Suggestion</option>
              <option value="platform_experience">Platform Experience</option>
            </select>
            <select
              aria-label="Filter feedback module"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={fbModuleFilter}
              onChange={(e) => setFbModuleFilter(e.target.value)}
            >
              <option value="">All Modules</option>
              <option value="dashboard">Dashboard</option>
              <option value="learning_workspace">Learning Workspace</option>
              <option value="communities">Communities</option>
              <option value="virtual_classrooms">Virtual Classrooms</option>
              <option value="events_calendar">Events &amp; Calendar</option>
              <option value="opportunities_placements">Opportunities</option>
              <option value="ai_assistant">AI Assistant</option>
              <option value="people_messaging">People &amp; Messaging</option>
              <option value="profile_settings">Profile &amp; Settings</option>
              <option value="help_support">Help &amp; Support</option>
              <option value="other">Other</option>
            </select>
            <select
              aria-label="Filter feedback status"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={fbStatusFilter}
              onChange={(e) => setFbStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="new">New</option>
              <option value="submitted">Submitted</option>
              <option value="under_review">Under Review</option>
              <option value="planned">Planned</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="declined">Declined</option>
              <option value="duplicate">Duplicate</option>
            </select>
            <select
              aria-label="Filter feedback priority"
              className="h-10 px-3 rounded-md border bg-background text-sm"
              value={fbPriorityFilter}
              onChange={(e) => setFbPriorityFilter(e.target.value)}
            >
              <option value="">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <Button variant="secondary" onClick={loadFeedback}>
              Apply
            </Button>
          </div>

          {feedbackLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : feedbackItems.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No product feedback matches your filters.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {feedbackItems.map((item) => (
                <Card key={item._id}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.feedbackRef && (
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {item.feedbackRef}
                            </Badge>
                          )}
                          <Badge variant="secondary" className="text-[10px] capitalize">
                            {String(item.module || "other").replace(/_/g, " ")}
                          </Badge>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {item.priority || "medium"}
                          </Badge>
                        </div>
                        <p className="font-semibold text-sm flex items-center gap-2">
                          <MessageSquarePlus className="h-4 w-4 text-primary" />
                          {item.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.userId?.full_name || item.userId?.username || "Student"} · Category:{" "}
                          {String(item.category).replace(/_/g, " ")}
                          {item.rating ? ` · Rating: ${item.rating}/5` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Assign feedback"
                          className="h-8 px-2 rounded-md border bg-background text-xs"
                          value={item.assignedTo?._id || item.assignedTo || ""}
                          disabled={updatingId === item._id}
                          onChange={(e) =>
                            handleFeedbackUpdate(item._id, { assignedTo: e.target.value || null })
                          }
                        >
                          <option value="">Unassigned</option>
                          {staffAgents.map((agent) => (
                            <option key={agent._id} value={agent._id}>
                              {agent.full_name || agent.username || agent.email}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Feedback priority"
                          className="h-8 px-2 rounded-md border bg-background text-xs"
                          value={item.priority || "medium"}
                          disabled={updatingId === item._id}
                          onChange={(e) =>
                            handleFeedbackUpdate(item._id, { priority: e.target.value })
                          }
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                        <select
                          aria-label="Feedback status"
                          className="h-8 px-2 rounded-md border bg-background text-xs"
                          value={item.status}
                          disabled={updatingId === item._id}
                          onChange={(e) => handleFeedbackUpdate(item._id, { status: e.target.value })}
                        >
                          <option value="new">New</option>
                          <option value="submitted">Submitted</option>
                          <option value="under_review">Under Review</option>
                          <option value="planned">Planned</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                          <option value="declined">Declined</option>
                          <option value="duplicate">Duplicate</option>
                        </select>
                      </div>
                    </div>

                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{item.description}</p>

                    {item.duplicateOf && (
                      <div className="text-xs rounded border bg-muted/40 px-2.5 py-1.5">
                        Marked duplicate of:{" "}
                        <span className="font-mono">
                          {item.duplicateOf.feedbackRef || item.duplicateOf._id}
                        </span>{" "}
                        ({item.duplicateOf.title})
                      </div>
                    )}

                    {Array.isArray(item.attachments) && item.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.attachments.map((att: any, idx: number) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => downloadStaffAttachment(att.url, att.label)}
                            className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-[11px] hover:bg-muted"
                          >
                            {att.url?.includes("/api/product-feedback/attachments/") ? (
                              <Download className="h-3 w-3" />
                            ) : (
                              <ExternalLink className="h-3 w-3" />
                            )}
                            <span>{att.label || "Attachment"}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Private Staff-Only Internal Notes */}
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Private Internal Notes ({(item.internalNotes || []).length}) — Staff Only</span>
                      </div>
                      {(item.internalNotes || []).map((n: any, idx: number) => (
                        <div key={n._id || idx} className="rounded border bg-background/80 p-2 text-xs">
                          <span className="font-medium text-muted-foreground">{n.authorName}: </span>
                          <span>{n.note}</span>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <Input
                          value={fbInternalDrafts[item._id] || ""}
                          onChange={(e) =>
                            setFbInternalDrafts((prev) => ({ ...prev, [item._id]: e.target.value }))
                          }
                          placeholder="Add private internal note (never exposed to students)..."
                          className="h-8 text-xs"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs shrink-0"
                          disabled={updatingId === item._id || !(fbInternalDrafts[item._id] || "").trim()}
                          onClick={() =>
                            handleFeedbackUpdate(item._id, {
                              internalNote: fbInternalDrafts[item._id].trim(),
                            })
                          }
                        >
                          Save Note
                        </Button>
                      </div>
                    </div>

                    {/* Public Response + Duplicate Link */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 border-t">
                      <div className="flex gap-1.5">
                        <Input
                          value={fbPublicDrafts[item._id] || ""}
                          onChange={(e) =>
                            setFbPublicDrafts((prev) => ({ ...prev, [item._id]: e.target.value }))
                          }
                          placeholder="Public response visible to student..."
                          className="h-8 text-xs"
                        />
                        <Button
                          size="sm"
                          className="h-8 text-xs shrink-0"
                          disabled={updatingId === item._id || !(fbPublicDrafts[item._id] || "").trim()}
                          onClick={() =>
                            handleFeedbackUpdate(item._id, {
                              publicReply: fbPublicDrafts[item._id].trim(),
                              adminNote: fbPublicDrafts[item._id].trim(),
                            })
                          }
                        >
                          <Send className="h-3 w-3 mr-1" /> Respond
                        </Button>
                      </div>

                      <div className="flex gap-1.5">
                        <select
                          aria-label="Link duplicate feedback"
                          className="h-8 flex-1 px-2 rounded-md border bg-background text-xs"
                          value={fbDupDrafts[item._id] || ""}
                          onChange={(e) =>
                            setFbDupDrafts((prev) => ({ ...prev, [item._id]: e.target.value }))
                          }
                        >
                          <option value="">Link duplicate to original...</option>
                          {feedbackItems
                            .filter((cand) => cand._id !== item._id)
                            .map((cand) => (
                              <option key={cand._id} value={cand._id}>
                                {cand.feedbackRef || cand._id} — {cand.title}
                              </option>
                            ))}
                        </select>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs shrink-0"
                          disabled={updatingId === item._id || !fbDupDrafts[item._id]}
                          onClick={() =>
                            handleFeedbackUpdate(item._id, {
                              status: "duplicate",
                              duplicateOf: fbDupDrafts[item._id],
                            })
                          }
                        >
                          Mark Duplicate
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};
