import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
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
import { BookOpen, LifeBuoy, Loader2, MessageSquarePlus, RefreshCw, Send } from "lucide-react";
import {
  createSupportTicket,
  fetchMyProductFeedback,
  fetchMySupportTickets,
  reopenSupportTicket,
  replySupportTicket,
  submitProductFeedback,
} from "@/hooks/usePhase9Ux";

const TICKET_STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  open: "default",
  in_progress: "secondary",
  waiting_for_user: "destructive",
  resolved: "outline",
  closed: "outline",
};

export default function SupportTicketsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "feedback" ? "feedback" : "support";
  const [activeTab, setActiveTab] = useState(initialTab);

  // Support tickets state
  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("technical_issue");
  const [priority, setPriority] = useState("medium");
  const [description, setDescription] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);

  // Feedback state
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [fbCategory, setFbCategory] = useState<"feature_request" | "ui_feedback" | "bug_report" | "general_suggestion">("feature_request");
  const [fbTitle, setFbTitle] = useState("");
  const [fbDesc, setFbDesc] = useState("");
  const [fbRating, setFbRating] = useState<string>("5");
  const [fbContext, setFbContext] = useState("");
  const [submittingFb, setSubmittingFb] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const [tRes, fRes] = await Promise.all([
        fetchMySupportTickets({ limit: 25 }),
        fetchMyProductFeedback({ limit: 25 }),
      ]);
      setTickets(tRes.tickets || []);
      setFeedbackList(fRes.feedback || []);
      if (tRes.tickets?.length) {
        setSelectedTicket((prev: any) =>
          prev ? tRes.tickets.find((t: any) => t._id === prev._id) || tRes.tickets[0] : tRes.tickets[0]
        );
      }
    } catch {
      toast.error("Failed to load support history.");
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingTicket(true);
    try {
      const res = await createSupportTicket({
        subject,
        category,
        priority,
        description,
        attachments: attachmentUrl.trim() ? [{ label: "Reference Link", url: attachmentUrl.trim() }] : [],
      });
      toast.success(`Support ticket ${res.ticket.ticketNumber} created.`);
      setSubject("");
      setDescription("");
      setAttachmentUrl("");
      setTickets((prev) => [res.ticket, ...prev]);
      setSelectedTicket(res.ticket);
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
      const res = await replySupportTicket(selectedTicket._id, { message: replyText.trim() });
      setReplyText("");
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
      const res = await reopenSupportTicket(selectedTicket._id, "Issue recurred");
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t._id === res.ticket._id ? res.ticket : t)));
      toast.success("Support ticket reopened.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to reopen ticket.");
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingFb(true);
    try {
      const res = await submitProductFeedback({
        category: fbCategory,
        title: fbTitle,
        description: fbDesc,
        rating: fbRating ? Number(fbRating) : null,
        pageContext: fbContext,
      });
      toast.success("Thank you! Your feedback has been submitted privately to StudentHub admins.");
      setFbTitle("");
      setFbDesc("");
      setFbContext("");
      setFeedbackList((prev) => [res.feedback, ...prev]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to submit feedback.");
    } finally {
      setSubmittingFb(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 pt-24 space-y-6">
        <SectionHeader
          title="Support & Product Feedback"
          description="Open support requests, track replies, or submit private product suggestions to StudentHub."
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
                      <Input id="tk-subject" value={subject} onChange={(e) => setSubject(e.target.value)} required placeholder="Cannot access placement drive pass" />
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
                      <Textarea id="tk-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} required placeholder="Include clear steps or context..." />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="tk-att">Attachment / Screenshot URL (Optional)</Label>
                      <Input id="tk-att" value={attachmentUrl} onChange={(e) => setAttachmentUrl(e.target.value)} placeholder="https://..." />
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
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-sm">My Support Tickets</h3>
                  <Button size="sm" variant="outline" onClick={loadAll}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
                  </Button>
                </div>

                {loadingTickets ? (
                  <Card><CardContent className="p-6 text-sm text-muted-foreground">Loading tickets...</CardContent></Card>
                ) : tickets.length === 0 ? (
                  <Card><CardContent className="p-6 text-sm text-muted-foreground">You have not opened any support tickets yet.</CardContent></Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {tickets.map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          onClick={() => setSelectedTicket(t)}
                          className={`w-full text-left rounded-lg border p-3 transition ${
                            selectedTicket?._id === t._id ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-muted-foreground">{t.ticketNumber}</span>
                            <Badge variant={TICKET_STATUS_VARIANT[t.status] || "outline"} className="text-[10px] capitalize">
                              {String(t.status).replace(/_/g, " ")}
                            </Badge>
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
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline">{selectedTicket.ticketNumber}</Badge>
                            <Badge variant={TICKET_STATUS_VARIANT[selectedTicket.status] || "outline"} className="capitalize">
                              {String(selectedTicket.status).replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <CardTitle className="text-base pt-1">{selectedTicket.subject}</CardTitle>
                          <CardDescription>{selectedTicket.description}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="space-y-2 max-h-60 overflow-y-auto">
                            {(selectedTicket.replies || []).map((r: any, i: number) => (
                              <div
                                key={r._id || i}
                                className={`rounded-md border p-2.5 text-xs ${r.isStaffReply ? "bg-primary/5 border-primary/30" : "bg-muted/20"}`}
                              >
                                <div className="flex justify-between font-medium mb-1">
                                  <span>{r.authorName} {r.isStaffReply ? "(Support Staff)" : "(You)"}</span>
                                  <span className="text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</span>
                                </div>
                                <p>{r.message}</p>
                              </div>
                            ))}
                          </div>

                          {selectedTicket.status === "resolved" && (
                            <Button size="sm" variant="outline" onClick={handleReopen}>
                              Reopen Resolved Ticket
                            </Button>
                          )}

                          {selectedTicket.status !== "closed" && (
                            <form onSubmit={handleSendReply} className="space-y-2 pt-2 border-t">
                              <Textarea
                                rows={2}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Add a reply or clarification..."
                              />
                              <Button type="submit" size="sm" disabled={replying || !replyText.trim()}>
                                <Send className="h-3.5 w-3.5 mr-1.5" /> Reply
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

          <TabsContent value="feedback" className="space-y-6 pt-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Submit Product Feedback</CardTitle>
                  <CardDescription>
                    Private to you and StudentHub administrators. Share ideas, UI improvements, or bug reports.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmitFeedback} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="fb-cat">Category</Label>
                        <Select value={fbCategory} onValueChange={(v) => setFbCategory(v as any)}>
                          <SelectTrigger id="fb-cat"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="feature_request">Feature Request</SelectItem>
                            <SelectItem value="ui_feedback">UI / UX Feedback</SelectItem>
                            <SelectItem value="bug_report">Bug Report</SelectItem>
                            <SelectItem value="general_suggestion">General Suggestion</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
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
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="fb-title">Title *</Label>
                      <Input id="fb-title" value={fbTitle} onChange={(e) => setFbTitle(e.target.value)} required placeholder="Keyboard shortcut for calendar view" />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="fb-desc">Details *</Label>
                      <Textarea id="fb-desc" rows={3} value={fbDesc} onChange={(e) => setFbDesc(e.target.value)} required placeholder="Tell us what worked well or what could improve..." />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="fb-ctx">Page / Module (Optional)</Label>
                      <Input id="fb-ctx" value={fbContext} onChange={(e) => setFbContext(e.target.value)} placeholder="/calendar or Dashboard" />
                    </div>
                    <Button type="submit" disabled={submittingFb}>
                      {submittingFb && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Submit Feedback
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">My Feedback History</CardTitle>
                  <CardDescription>Track review status of your private submissions.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {feedbackList.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No feedback submitted yet.</p>
                  ) : (
                    feedbackList.map((fb) => (
                      <div key={fb._id} className="rounded-md border p-3 space-y-1 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{fb.title}</span>
                          <Badge variant="outline" className="capitalize text-[10px]">{String(fb.status).replace("_", " ")}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{fb.description}</p>
                        {fb.adminNote && (
                          <div className="text-xs bg-muted/40 rounded p-2 mt-1">
                            <span className="font-medium">Admin Note:</span> {fb.adminNote}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
