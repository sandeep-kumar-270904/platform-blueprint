import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { SectionHeader } from "@/components/ui/section-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  AlertTriangle,
  BookOpen,
  Download,
  ExternalLink,
  LifeBuoy,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  RefreshCw,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import api from "@/lib/api";
import { SimpleBreadcrumbs } from "@/components/ui/breadcrumb";
import { formatRegionalDateTime } from "@/lib/dateFormat";
import { safeHref } from "@/lib/safeUrl";
import {
  addProductFeedbackFollowUp,
  createSupportTicket,
  FeedbackCategory,
  fetchMyProductFeedback,
  fetchMySupportTicketById,
  fetchMySupportTickets,
  reopenSupportTicket,
  replySupportTicket,
  submitProductFeedback,
  SupportAttachmentPayload,
  uploadFeedbackAttachment,
  uploadSupportAttachment,
} from "@/hooks/usePhase9Ux";

const TICKET_STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  open: "default",
  in_progress: "secondary",
  waiting_for_user: "destructive",
  resolved: "outline",
  closed: "outline",
};

async function triggerAttachmentDownload(att: SupportAttachmentPayload) {
  const safe = safeHref(att.url, { allowRelative: true });
  if (!safe || safe === "#") {
    toast.error("Attachment URL is invalid.");
    return;
  }
  if (
    safe.startsWith("/api/support/attachments/") ||
    safe.includes("/api/support/attachments/") ||
    safe.startsWith("/api/product-feedback/attachments/") ||
    safe.includes("/api/product-feedback/attachments/")
  ) {
    try {
      const apiRelPath = safe.startsWith("/api/") ? safe.replace(/^\/api/, "") : safe;
      const res = await api.get(apiRelPath, { responseType: "blob" });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = att.label || "evidence";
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

function AttachmentChips({ attachments }: { attachments?: SupportAttachmentPayload[] }) {
  if (!Array.isArray(attachments) || attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {attachments.map((att, idx) => {
        const isApiUpload =
          att.url?.includes("/api/support/attachments/") ||
          att.url?.includes("/api/product-feedback/attachments/");
        return (
          <button
            key={`${att.docId || att.url}-${idx}`}
            type="button"
            onClick={() => triggerAttachmentDownload(att)}
            className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-[11px] hover:bg-muted transition"
          >
            {isApiUpload ? <Download className="h-3 w-3" /> : <ExternalLink className="h-3 w-3" />}
            <span className="truncate max-w-[180px]">{att.label || "Attachment"}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function SupportTicketsPage() {
  const { id: routeTicketId } = useParams<{ id?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "feedback" || location.pathname === "/feedback"
      ? "feedback"
      : "support";
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (searchParams.get("tab") === "feedback" || location.pathname === "/feedback") {
      setActiveTab("feedback");
    }
  }, [searchParams, location.pathname]);

  // Support tickets state
  const [tickets, setTickets] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [deepLinkError, setDeepLinkError] = useState<string | null>(null);
  const [loadingTickets, setLoadingTickets] = useState(true);

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("technical_issue");
  const [priority, setPriority] = useState("medium");
  const [description, setDescription] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [uploadedAttachments, setUploadedAttachments] = useState<SupportAttachmentPayload[]>([]);
  const [uploadingCreateAtt, setUploadingCreateAtt] = useState(false);
  const [creatingTicket, setCreatingTicket] = useState(false);

  const [replyText, setReplyText] = useState("");
  const [replyAttachments, setReplyAttachments] = useState<SupportAttachmentPayload[]>([]);
  const [uploadingReplyAtt, setUploadingReplyAtt] = useState(false);
  const [replying, setReplying] = useState(false);
  const [reopenReason, setReopenReason] = useState("");

  // Feedback state
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [selectedFeedback, setSelectedFeedback] = useState<any>(null);
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>("feature_request");
  const [fbModule, setFbModule] = useState("dashboard");
  const [fbTitle, setFbTitle] = useState("");
  const [fbDesc, setFbDesc] = useState("");
  const [fbRating, setFbRating] = useState<string>("5");
  const [fbContext, setFbContext] = useState("");
  const [fbAttachmentUrl, setFbAttachmentUrl] = useState("");
  const [fbAttachments, setFbAttachments] = useState<SupportAttachmentPayload[]>([]);
  const [uploadingFbAtt, setUploadingFbAtt] = useState(false);
  const [submittingFb, setSubmittingFb] = useState(false);
  const [fbFollowUpText, setFbFollowUpText] = useState("");
  const [sendingFbFollowUp, setSendingFbFollowUp] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadingTickets(true);
    setDeepLinkError(null);
    try {
      const [tRes, fRes] = await Promise.all([
        fetchMySupportTickets({ status: statusFilter, limit: 25 }),
        fetchMyProductFeedback({ limit: 25 }),
      ]);
      const list = tRes.tickets || [];
      setTickets(list);
      const fbItems = fRes.feedback || [];
      setFeedbackList(fbItems);
      const fidParam = searchParams.get("fid");
      if (fbItems.length > 0) {
        setSelectedFeedback((prev: any) => {
          if (fidParam) return fbItems.find((f: any) => f._id === fidParam) || prev || fbItems[0];
          return prev ? fbItems.find((f: any) => f._id === prev._id) || fbItems[0] : fbItems[0];
        });
      } else {
        setSelectedFeedback(null);
      }

      if (routeTicketId) {
        const inList = list.find((t: any) => t._id === routeTicketId);
        if (inList) {
          setSelectedTicket(inList);
        } else {
          try {
            const single = await fetchMySupportTicketById(routeTicketId);
            setSelectedTicket(single.ticket);
          } catch (err: any) {
            setSelectedTicket(null);
            setDeepLinkError(
              err?.response?.data?.message || "This support ticket could not be accessed."
            );
          }
        }
      } else if (list.length > 0) {
        setSelectedTicket((prev: any) =>
          prev ? list.find((t: any) => t._id === prev._id) || list[0] : list[0]
        );
      } else {
        setSelectedTicket(null);
      }
    } catch {
      toast.error("Failed to load support history.");
    } finally {
      setLoadingTickets(false);
    }
  }, [statusFilter, routeTicketId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleFileUpload = async (
    file: File | null,
    target: "create" | "reply"
  ) => {
    if (!file) return;
    if (target === "create") setUploadingCreateAtt(true);
    else setUploadingReplyAtt(true);
    try {
      const res = await uploadSupportAttachment(file);
      if (target === "create") {
        setUploadedAttachments((prev) => [...prev.slice(0, 4), res.attachment]);
      } else {
        setReplyAttachments((prev) => [...prev.slice(0, 4), res.attachment]);
      }
      toast.success(`Attached "${res.attachment.label}"`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to upload evidence file.");
    } finally {
      if (target === "create") setUploadingCreateAtt(false);
      else setUploadingReplyAtt(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 4 || description.trim().length < 10) {
      toast.error("Please enter a subject (4+ chars) and description (10+ chars).");
      return;
    }
    setCreatingTicket(true);
    try {
      const combinedAttachments: SupportAttachmentPayload[] = [...uploadedAttachments];
      if (attachmentUrl.trim()) {
        combinedAttachments.push({ label: "Reference Link", url: attachmentUrl.trim() });
      }
      const res = await createSupportTicket({
        subject: subject.trim(),
        category,
        priority,
        description: description.trim(),
        attachments: combinedAttachments,
      });
      toast.success(`Support ticket ${res.ticket.ticketNumber} created.`);
      setSubject("");
      setDescription("");
      setAttachmentUrl("");
      setUploadedAttachments([]);
      setTickets((prev) => [res.ticket, ...prev]);
      setSelectedTicket(res.ticket);
      setDeepLinkError(null);
      navigate(`/support/${res.ticket._id}`, { replace: true });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not submit support ticket.");
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setReplying(true);
    try {
      const res = await replySupportTicket(selectedTicket._id, {
        message: replyText.trim(),
        attachments: replyAttachments,
      });
      setReplyText("");
      setReplyAttachments([]);
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t._id === res.ticket._id ? res.ticket : t)));
      toast.success("Reply added to ticket.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send reply.");
    } finally {
      setReplying(false);
    }
  };

  const handleReopen = async () => {
    if (!selectedTicket) return;
    try {
      const res = await reopenSupportTicket(
        selectedTicket._id,
        reopenReason.trim() || "Issue recurred"
      );
      setReopenReason("");
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t._id === res.ticket._id ? res.ticket : t)));
      toast.success("Support ticket reopened.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to reopen ticket.");
    }
  };

  const handleFeedbackFileUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingFbAtt(true);
    try {
      const res = await uploadFeedbackAttachment(file);
      setFbAttachments((prev) => [...prev.slice(0, 4), res.attachment]);
      toast.success(`Attached "${res.attachment.label}"`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to upload feedback attachment.");
    } finally {
      setUploadingFbAtt(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fbTitle.trim().length < 4 || fbDesc.trim().length < 10) {
      toast.error("Please enter a title (4+ chars) and details (10+ chars).");
      return;
    }
    setSubmittingFb(true);
    try {
      const res = await submitProductFeedback({
        category: fbCategory,
        module: fbModule,
        title: fbTitle.trim(),
        description: fbDesc.trim(),
        rating: fbRating ? Number(fbRating) : null,
        pageContext: fbContext.trim(),
        attachmentUrl: fbAttachmentUrl.trim(),
        attachments: fbAttachments,
      });
      toast.success(
        `Thank you! Feedback ${res.feedback.feedbackRef || ""} submitted privately to StudentHub.`
      );
      setFbTitle("");
      setFbDesc("");
      setFbContext("");
      setFbAttachmentUrl("");
      setFbAttachments([]);
      setFeedbackList((prev) => [res.feedback, ...prev]);
      setSelectedFeedback(res.feedback);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to submit feedback.");
    } finally {
      setSubmittingFb(false);
    }
  };

  const handleSendFeedbackFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeedback || !fbFollowUpText.trim()) return;
    setSendingFbFollowUp(true);
    try {
      const res = await addProductFeedbackFollowUp(selectedFeedback._id, fbFollowUpText.trim());
      setFbFollowUpText("");
      setSelectedFeedback(res.feedback);
      setFeedbackList((prev) => prev.map((f) => (f._id === res.feedback._id ? res.feedback : f)));
      toast.success("Follow-up added to feedback submission.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send follow-up.");
    } finally {
      setSendingFbFollowUp(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 pt-24 space-y-6">
        <SimpleBreadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            {
              label: activeTab === "feedback" ? "Product Feedback" : "Support Tickets",
              href: activeTab === "feedback" ? "/feedback" : "/support",
            },
            ...(activeTab === "support" && selectedTicket && routeTicketId
              ? [{ label: selectedTicket.ticketNumber || "Ticket" }]
              : []),
          ]}
        />
        <SectionHeader
          title="Support & Product Feedback"
          description="Open support requests, upload supporting evidence, track replies, or submit private product suggestions."
          actions={
            <Button variant="outline" size="sm" asChild>
              <Link to="/help">
                <BookOpen className="h-4 w-4 mr-1.5" /> Browse Help Center
              </Link>
            </Button>
          }
        />

        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v);
            setSearchParams({ tab: v });
          }}
        >
          <TabsList className="w-full sm:w-auto flex-wrap h-auto justify-start">
            <TabsTrigger value="support" className="gap-1.5">
              <LifeBuoy className="h-4 w-4" /> Support Tickets ({tickets.length})
            </TabsTrigger>
            <TabsTrigger value="feedback" className="gap-1.5">
              <MessageSquarePlus className="h-4 w-4" /> Product Feedback ({feedbackList.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="support" className="space-y-6 pt-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Create Support Ticket */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Submit Support Request</CardTitle>
                  <CardDescription>Describe the issue so authorized support staff can assist you.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateTicket} className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="tk-subject">Subject *</Label>
                      <Input
                        id="tk-subject"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        required
                        minLength={4}
                        placeholder="Cannot access placement drive pass"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label htmlFor="tk-cat">Category</Label>
                        <Select value={category} onValueChange={setCategory}>
                          <SelectTrigger id="tk-cat"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="account_profile">Account &amp; Profile</SelectItem>
                            <SelectItem value="learning_workspace">Learning Workspace</SelectItem>
                            <SelectItem value="communities">Communities</SelectItem>
                            <SelectItem value="virtual_classrooms">Virtual Classrooms</SelectItem>
                            <SelectItem value="events_calendar">Events &amp; Calendar</SelectItem>
                            <SelectItem value="opportunities_placements">Opportunities &amp; Placements</SelectItem>
                            <SelectItem value="ai_assistant">AI Assistant</SelectItem>
                            <SelectItem value="privacy_security">Privacy &amp; Security</SelectItem>
                            <SelectItem value="technical_issue">Technical Issue</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tk-prio">Priority</Label>
                        <Select value={priority} onValueChange={setPriority}>
                          <SelectTrigger id="tk-prio"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                            <SelectItem value="urgent">Urgent</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="tk-desc">Description *</Label>
                      <Textarea
                        id="tk-desc"
                        rows={4}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        required
                        minLength={10}
                        placeholder="Include clear steps or context..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="tk-file">Upload Evidence (Image, PDF, Doc, TXT up to 5MB)</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="tk-file"
                          type="file"
                          accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx,.txt,.csv"
                          disabled={uploadingCreateAtt || uploadedAttachments.length >= 5}
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            handleFileUpload(f, "create");
                            e.target.value = "";
                          }}
                        />
                        {uploadingCreateAtt && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
                      </div>
                      {uploadedAttachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {uploadedAttachments.map((att, idx) => (
                            <Badge key={idx} variant="secondary" className="gap-1 text-[11px]">
                              <Paperclip className="h-3 w-3" />
                              <span className="max-w-[140px] truncate">{att.label}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${att.label}`}
                                onClick={() =>
                                  setUploadedAttachments((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="tk-att">Or External Reference Link (Optional)</Label>
                      <Input
                        id="tk-att"
                        value={attachmentUrl}
                        onChange={(e) => setAttachmentUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={creatingTicket}>
                      {creatingTicket && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Submit Ticket
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* My Tickets & Conversation */}
              <div className="lg:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm">My Support Tickets</h3>
                  <div className="flex items-center gap-2">
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger aria-label="Filter tickets by status" className="h-8 w-[160px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="waiting_for_user">Waiting for User</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="outline" onClick={loadAll}>
                      <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
                    </Button>
                  </div>
                </div>

                {deepLinkError && (
                  <Card className="border-destructive/40 bg-destructive/5">
                    <CardContent className="p-4 flex items-center justify-between gap-3 text-sm">
                      <div className="flex items-center gap-2 text-destructive">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>{deepLinkError}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setDeepLinkError(null);
                          navigate("/support", { replace: true });
                        }}
                      >
                        Back to My Tickets
                      </Button>
                    </CardContent>
                  </Card>
                )}

                {loadingTickets ? (
                  <Card>
                    <CardContent className="p-6 text-sm text-muted-foreground">Loading tickets...</CardContent>
                  </Card>
                ) : tickets.length === 0 && !selectedTicket ? (
                  <Card>
                    <CardContent className="p-6 text-sm text-muted-foreground">
                      No support tickets found for this filter.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {tickets.map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          onClick={() => {
                            setSelectedTicket(t);
                            setDeepLinkError(null);
                            navigate(`/support/${t._id}`, { replace: true });
                          }}
                          className={`w-full text-left rounded-lg border p-3 transition ${
                            selectedTicket?._id === t._id
                              ? "border-primary bg-primary/5 ring-1 ring-primary"
                              : "hover:bg-muted/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-muted-foreground">{t.ticketNumber}</span>
                            <div className="flex items-center gap-1">
                              {t.escalated && (
                                <Badge variant="destructive" className="text-[10px]">
                                  Escalated
                                </Badge>
                              )}
                              <Badge
                                variant={TICKET_STATUS_VARIANT[t.status] || "outline"}
                                className="text-[10px] capitalize"
                              >
                                {String(t.status).replace(/_/g, " ")}
                              </Badge>
                            </div>
                          </div>
                          <div className="font-medium text-sm mt-1 truncate">{t.subject}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 capitalize">
                            {String(t.category).replace(/_/g, " ")} · {t.priority}
                          </div>
                        </button>
                      ))}
                    </div>

                    {selectedTicket && (
                      <Card>
                        <CardHeader className="pb-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge variant="outline" className="font-mono">
                              {selectedTicket.ticketNumber}
                            </Badge>
                            <div className="flex items-center gap-1.5">
                              {selectedTicket.escalated && (
                                <Badge variant="destructive" className="text-[10px] gap-1">
                                  <AlertTriangle className="h-3 w-3" /> Escalated
                                </Badge>
                              )}
                              <Badge
                                variant={TICKET_STATUS_VARIANT[selectedTicket.status] || "outline"}
                                className="capitalize"
                              >
                                {String(selectedTicket.status).replace(/_/g, " ")}
                              </Badge>
                            </div>
                          </div>
                          <CardTitle className="text-base">{selectedTicket.subject}</CardTitle>
                          <CardDescription className="whitespace-pre-wrap">
                            {selectedTicket.description}
                          </CardDescription>
                          <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
                            <span>Priority: {selectedTicket.priority}</span>
                            {selectedTicket.assignedTo && (
                              <span>
                                Assigned to:{" "}
                                {selectedTicket.assignedTo.full_name ||
                                  selectedTicket.assignedTo.username ||
                                  "Support Agent"}
                              </span>
                            )}
                            {selectedTicket.createdAt && (
                              <span>Opened {formatRegionalDateTime(selectedTicket.createdAt)}</span>
                            )}
                          </div>
                          <AttachmentChips attachments={selectedTicket.attachments} />
                        </CardHeader>

                        <CardContent className="space-y-3">
                          {selectedTicket.resolutionSummary && (
                            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2.5 text-xs space-y-1">
                              <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                                Resolution Summary
                              </div>
                              <p>{selectedTicket.resolutionSummary}</p>
                            </div>
                          )}

                          <div className="space-y-2 max-h-64 overflow-y-auto">
                            {(selectedTicket.replies || []).map((r: any, i: number) => (
                              <div
                                key={r._id || i}
                                className={`rounded-md border p-2.5 text-xs space-y-1 ${
                                  r.isStaffReply ? "bg-primary/5 border-primary/30" : "bg-muted/20"
                                }`}
                              >
                                <div className="flex justify-between gap-2 font-medium">
                                  <span>
                                    {r.authorName} {r.isStaffReply ? "(Support Staff)" : "(You)"}
                                  </span>
                                  <span className="text-muted-foreground shrink-0">
                                    {formatRegionalDateTime(r.createdAt)}
                                  </span>
                                </div>
                                <p className="whitespace-pre-wrap">{r.message}</p>
                                <AttachmentChips attachments={r.attachments} />
                              </div>
                            ))}
                          </div>

                          {selectedTicket.status === "resolved" && (
                            <div className="space-y-2 pt-2 border-t">
                              <Input
                                value={reopenReason}
                                onChange={(e) => setReopenReason(e.target.value)}
                                placeholder="Reason for reopening (optional)..."
                              />
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-muted-foreground">
                                  Reopens used: {selectedTicket.reopenedCount || 0} / 3
                                </span>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={(selectedTicket.reopenedCount || 0) >= 3}
                                  onClick={handleReopen}
                                >
                                  Reopen Resolved Ticket
                                </Button>
                              </div>
                            </div>
                          )}

                          {selectedTicket.status === "closed" ? (
                            <p className="text-xs text-muted-foreground pt-2 border-t">
                              This ticket is closed. Open a new support request if you need further help.
                            </p>
                          ) : (
                            <form onSubmit={handleSendReply} className="space-y-2 pt-2 border-t">
                              <Textarea
                                rows={2}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Add a reply or clarification..."
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                                  <Paperclip className="h-3.5 w-3.5" />
                                  <span>{uploadingReplyAtt ? "Uploading..." : "Attach Evidence"}</span>
                                  <input
                                    type="file"
                                    className="sr-only"
                                    accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx,.txt,.csv"
                                    disabled={uploadingReplyAtt || replyAttachments.length >= 5}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0] || null;
                                      handleFileUpload(f, "reply");
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                                <Button type="submit" size="sm" disabled={replying || !replyText.trim()}>
                                  <Send className="h-3.5 w-3.5 mr-1.5" /> Reply
                                </Button>
                              </div>
                              {replyAttachments.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {replyAttachments.map((att, idx) => (
                                    <Badge key={idx} variant="secondary" className="gap-1 text-[11px]">
                                      <span>{att.label}</span>
                                      <button
                                        type="button"
                                        aria-label={`Remove ${att.label}`}
                                        onClick={() =>
                                          setReplyAttachments((prev) => prev.filter((_, i) => i !== idx))
                                        }
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </form>
                          )}
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="feedback" className="space-y-6 pt-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Submit Product Feedback</CardTitle>
                  <CardDescription>
                    Private to you and StudentHub administrators. Report bugs, suggest improvements, or rate platform experience.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmitFeedback} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="fb-cat">Category</Label>
                        <Select value={fbCategory} onValueChange={(v) => setFbCategory(v as FeedbackCategory)}>
                          <SelectTrigger id="fb-cat"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="feature_request">Feature Request</SelectItem>
                            <SelectItem value="bug_report">Bug Report</SelectItem>
                            <SelectItem value="ui_feedback">UI / UX Feedback</SelectItem>
                            <SelectItem value="general_suggestion">General Suggestion</SelectItem>
                            <SelectItem value="platform_experience">Platform Experience</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="fb-module">Relevant Module</Label>
                        <Select value={fbModule} onValueChange={setFbModule}>
                          <SelectTrigger id="fb-module"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="dashboard">Dashboard</SelectItem>
                            <SelectItem value="learning_workspace">Learning Workspace</SelectItem>
                            <SelectItem value="communities">Communities</SelectItem>
                            <SelectItem value="virtual_classrooms">Virtual Classrooms</SelectItem>
                            <SelectItem value="events_calendar">Events &amp; Calendar</SelectItem>
                            <SelectItem value="opportunities_placements">Opportunities &amp; Placements</SelectItem>
                            <SelectItem value="ai_assistant">AI Assistant</SelectItem>
                            <SelectItem value="people_messaging">People &amp; Messaging</SelectItem>
                            <SelectItem value="profile_settings">Profile &amp; Settings</SelectItem>
                            <SelectItem value="help_support">Help &amp; Support</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="fb-rating">Experience Rating (1-5)</Label>
                        <Select value={fbRating} onValueChange={setFbRating}>
                          <SelectTrigger id="fb-rating"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="5">5 — Excellent</SelectItem>
                            <SelectItem value="4">4 — Good</SelectItem>
                            <SelectItem value="3">3 — Neutral</SelectItem>
                            <SelectItem value="2">2 — Needs Work</SelectItem>
                            <SelectItem value="1">1 — Poor</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="fb-ctx">Page / Route (Optional)</Label>
                        <Input id="fb-ctx" value={fbContext} onChange={(e) => setFbContext(e.target.value)} placeholder="/calendar or Dashboard" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="fb-title">Title *</Label>
                      <Input
                        id="fb-title"
                        value={fbTitle}
                        onChange={(e) => setFbTitle(e.target.value)}
                        required
                        minLength={4}
                        placeholder="Keyboard shortcut for calendar view"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="fb-desc">Details *</Label>
                      <Textarea
                        id="fb-desc"
                        rows={3}
                        value={fbDesc}
                        onChange={(e) => setFbDesc(e.target.value)}
                        required
                        minLength={10}
                        placeholder="Tell us what worked well or what could improve..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fb-file">Attachment (Optional · Image/PDF/Doc/TXT)</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="fb-file"
                          type="file"
                          accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx,.txt,.csv"
                          disabled={uploadingFbAtt || fbAttachments.length >= 5}
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            handleFeedbackFileUpload(f);
                            e.target.value = "";
                          }}
                        />
                        {uploadingFbAtt && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
                      </div>
                      {fbAttachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {fbAttachments.map((att, idx) => (
                            <Badge key={idx} variant="secondary" className="gap-1 text-[11px]">
                              <Paperclip className="h-3 w-3" />
                              <span className="max-w-[140px] truncate">{att.label}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${att.label}`}
                                onClick={() => setFbAttachments((prev) => prev.filter((_, i) => i !== idx))}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="fb-att-url">Or Reference URL (Optional)</Label>
                      <Input
                        id="fb-att-url"
                        value={fbAttachmentUrl}
                        onChange={(e) => setFbAttachmentUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={submittingFb}>
                      {submittingFb && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Submit Feedback
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <div className="lg:col-span-2 space-y-4">
                <h3 className="font-semibold text-sm">My Feedback History</h3>
                {feedbackList.length === 0 ? (
                  <Card>
                    <CardContent className="p-6 text-sm text-muted-foreground">
                      No feedback submitted yet.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {feedbackList.map((fb) => (
                        <button
                          key={fb._id}
                          type="button"
                          onClick={() => setSelectedFeedback(fb)}
                          className={`w-full text-left rounded-lg border p-3 transition ${
                            selectedFeedback?._id === fb._id
                              ? "border-primary bg-primary/5 ring-1 ring-primary"
                              : "hover:bg-muted/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-muted-foreground">
                              {fb.feedbackRef || "Submission"}
                            </span>
                            <Badge variant="outline" className="capitalize text-[10px]">
                              {String(fb.status).replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <div className="font-medium text-sm mt-1 truncate">{fb.title}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 capitalize">
                            {String(fb.category).replace(/_/g, " ")} · {String(fb.module || "other").replace(/_/g, " ")}
                          </div>
                        </button>
                      ))}
                    </div>

                    {selectedFeedback && (
                      <Card>
                        <CardHeader className="pb-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {selectedFeedback.feedbackRef || "Feedback"}
                            </Badge>
                            <Badge variant="secondary" className="capitalize text-[10px]">
                              {String(selectedFeedback.status).replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <CardTitle className="text-base">{selectedFeedback.title}</CardTitle>
                          <CardDescription className="whitespace-pre-wrap">
                            {selectedFeedback.description}
                          </CardDescription>
                          <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
                            <span className="capitalize">
                              Category: {String(selectedFeedback.category).replace(/_/g, " ")}
                            </span>
                            <span className="capitalize">
                              Module: {String(selectedFeedback.module || "other").replace(/_/g, " ")}
                            </span>
                            {selectedFeedback.rating && <span>Rating: {selectedFeedback.rating}/5</span>}
                            {selectedFeedback.createdAt && (
                              <span>Submitted {formatRegionalDateTime(selectedFeedback.createdAt)}</span>
                            )}
                          </div>
                          <AttachmentChips attachments={selectedFeedback.attachments} />
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {selectedFeedback.adminNote && (
                            <div className="rounded-md border border-primary/25 bg-primary/5 p-2.5 text-xs space-y-0.5">
                              <div className="font-semibold">Administrative Response</div>
                              <p className="whitespace-pre-wrap">{selectedFeedback.adminNote}</p>
                            </div>
                          )}

                          {(selectedFeedback.followUps || []).length > 0 && (
                            <div className="space-y-2 max-h-56 overflow-y-auto">
                              {selectedFeedback.followUps.map((fu: any, idx: number) => (
                                <div
                                  key={fu._id || idx}
                                  className={`rounded-md border p-2.5 text-xs space-y-1 ${
                                    fu.isAdminResponse ? "bg-primary/5 border-primary/30" : "bg-muted/20"
                                  }`}
                                >
                                  <div className="flex justify-between gap-2 font-medium">
                                    <span>{fu.authorName} {fu.isAdminResponse ? "(Admin)" : "(You)"}</span>
                                    <span className="text-muted-foreground shrink-0">
                                      {formatRegionalDateTime(fu.createdAt)}
                                    </span>
                                  </div>
                                  <p className="whitespace-pre-wrap">{fu.message}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {!["completed", "declined", "duplicate"].includes(selectedFeedback.status) && (
                            <form onSubmit={handleSendFeedbackFollowUp} className="space-y-2 pt-2 border-t">
                              <Textarea
                                rows={2}
                                value={fbFollowUpText}
                                onChange={(e) => setFbFollowUpText(e.target.value)}
                                placeholder="Add follow-up context or clarification..."
                              />
                              <Button
                                type="submit"
                                size="sm"
                                disabled={sendingFbFollowUp || !fbFollowUpText.trim()}
                              >
                                <Send className="h-3.5 w-3.5 mr-1.5" /> Send Follow-Up
                              </Button>
                            </form>
                          )}
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
