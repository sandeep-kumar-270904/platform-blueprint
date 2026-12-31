import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  fetchAdminProductFeedback,
  fetchAdminSupportTickets,
  updateAdminProductFeedback,
  updateAdminSupportTicket,
} from "@/hooks/usePhase9Ux";
import { Loader2, LifeBuoy, MessageSquarePlus, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";

export const GovernanceSupportFeedbackPanel = () => {
  const [tab, setTab] = useState<"tickets" | "feedback">("tickets");
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [tickets, setTickets] = useState<any[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadTickets = async () => {
    setTicketsLoading(true);
    try {
      const data = await fetchAdminSupportTickets({
        status: statusFilter || undefined,
        q: searchQuery.trim() || undefined,
      });
      setTickets(data.tickets || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not load support tickets");
    } finally {
      setTicketsLoading(false);
    }
  };

  const loadFeedback = async () => {
    setFeedbackLoading(true);
    try {
      const data = await fetchAdminProductFeedback();
      setFeedbackItems(data.feedback || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not load product feedback");
    } finally {
      setFeedbackLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
    loadFeedback();
  }, []);

  const handleTicketUpdate = async (
    ticketId: string,
    payload: { status?: string; priority?: string; replyMessage?: string }
  ) => {
    setUpdatingId(ticketId);
    try {
      const res = await updateAdminSupportTicket(ticketId, payload);
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? res.ticket : t)));
      if (payload.replyMessage) {
        setReplyDrafts((prev) => ({ ...prev, [ticketId]: "" }));
      }
      toast.success("Support ticket updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update ticket");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleFeedbackUpdate = async (id: string, status: string, adminNote?: string) => {
    setUpdatingId(id);
    try {
      const res = await updateAdminProductFeedback(id, { status, adminNote });
      setFeedbackItems((prev) => prev.map((f) => (f._id === id ? res.feedback : f)));
      toast.success("Feedback status updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update feedback");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-primary" /> Support Tickets &amp; Product Feedback
          </h2>
          <p className="text-sm text-muted-foreground">
            Triage student help requests, reply cleanly, and review private product feedback submissions.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            loadTickets();
            loadFeedback();
          }}
        >
          <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <TabsList>
          <TabsTrigger value="tickets">Support Tickets ({tickets.length})</TabsTrigger>
          <TabsTrigger value="feedback">Product Feedback ({feedbackItems.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="tickets" className="space-y-4 mt-4">
          <div className="flex flex-wrap gap-2">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ticket subject or description..."
              className="max-w-xs"
            />
            <select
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
            <Button variant="secondary" onClick={loadTickets}>
              Filter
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
              {tickets.map((ticket) => (
                <Card key={ticket._id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-base">{ticket.subject}</CardTitle>
                        <CardDescription>
                          {ticket.userId?.full_name || ticket.userId?.username || "Student"} (
                          {ticket.userId?.email || "—"}) · Category: {ticket.category}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{ticket.priority}</Badge>
                        <select
                          aria-label="Ticket status"
                          className="h-8 px-2 rounded-md border bg-background text-xs"
                          value={ticket.status}
                          disabled={updatingId === ticket._id}
                          onChange={(e) => handleTicketUpdate(ticket._id, { status: e.target.value })}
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
                  <CardContent className="space-y-3">
                    <p className="text-sm whitespace-pre-wrap">{ticket.description}</p>
                    {Array.isArray(ticket.replies) && ticket.replies.length > 0 && (
                      <div className="space-y-2 border-t pt-3">
                        {ticket.replies.slice(-3).map((rep: any, idx: number) => (
                          <div key={rep._id || idx} className="rounded-lg border bg-muted/30 p-2.5 text-xs">
                            <span className="font-semibold">
                              {rep.isStaffReply || rep.authorRole === "staff" ? rep.authorName || "Support Staff" : "Student"}:
                            </span>{" "}
                            <span>{rep.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <Textarea
                        rows={2}
                        placeholder="Write a staff reply..."
                        value={replyDrafts[ticket._id] || ""}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [ticket._id]: e.target.value }))
                        }
                      />
                      <Button
                        size="sm"
                        className="self-end"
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
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="feedback" className="space-y-4 mt-4">
          {feedbackLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : feedbackItems.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No product feedback submitted yet.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {feedbackItems.map((item) => (
                <Card key={item._id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm flex items-center gap-2">
                          <MessageSquarePlus className="h-4 w-4 text-primary" />
                          {item.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.userId?.full_name || item.userId?.username || "Student"} · Category:{" "}
                          {item.category}
                          {item.rating ? ` · Rating: ${item.rating}/5` : ""}
                        </p>
                      </div>
                      <select
                        aria-label="Feedback status"
                        className="h-8 px-2 rounded-md border bg-background text-xs"
                        value={item.status}
                        disabled={updatingId === item._id}
                        onChange={(e) => handleFeedbackUpdate(item._id, e.target.value)}
                      >
                        <option value="submitted">Submitted</option>
                        <option value="under_review">Under Review</option>
                        <option value="planned">Planned</option>
                        <option value="completed">Completed</option>
                        <option value="declined">Declined</option>
                      </select>
                    </div>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{item.description}</p>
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
