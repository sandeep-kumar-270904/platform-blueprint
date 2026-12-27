import { useState, useEffect } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Users,
  Settings,
  BarChart3,
  Download,
  Trash2,
  ArrowLeft,
  ExternalLink,
  CalendarDays,
  MapPin,
  Clock,
  Star,
  QrCode,
  Megaphone,
  UserPlus,
  CheckCircle2,
  XCircle,
  Ban,
  CalendarClock,
  Rocket,
  Search,
} from "lucide-react";
import { format } from "date-fns";
import {
  publishEvent,
  cancelEventByOrganizer,
  postponeEventSchedule,
  postEventAnnouncement,
  reviewEventRegistration,
  checkInEventAttendee,
  inviteUserToEvent,
} from "@/hooks/useEvents";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EventManage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState<any>(null);
  const [attendees, setAttendees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<any>({});
  const [attendeeSearch, setAttendeeSearch] = useState("");
  const [attendeeStatusFilter, setAttendeeStatusFilter] = useState("all");

  // Lifecycle & announcement states
  const [announcementText, setAnnouncementText] = useState("");
  const [announcementPinned, setAnnouncementPinned] = useState(false);
  const [postingAnnouncement, setPostingAnnouncement] = useState(false);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [reschedMode, setReschedMode] = useState<"rescheduled" | "postponed">("rescheduled");
  const [reschedStartDate, setReschedStartDate] = useState("");
  const [reschedEndDate, setReschedEndDate] = useState("");
  const [reschedStartTime, setReschedStartTime] = useState("");
  const [reschedEndTime, setReschedEndTime] = useState("");

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [lastInviteUrl, setLastInviteUrl] = useState("");

  // QR / Manual Check-in states
  const [qrInput, setQrInput] = useState("");
  const [checkingIn, setCheckingIn] = useState(false);
  const [lastCheckIn, setLastCheckIn] = useState<any>(null);

  const loadDashboardData = async () => {
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
      const [eventRes, attendeesRes] = await Promise.all([
        fetch(`${API_URL}/api/events/${id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
        }),
        fetch(`${API_URL}/api/events/${id}/attendees`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
        }),
      ]);

      if (eventRes.ok) {
        const data = await eventRes.json();
        setEvent(data);
        const sd = data.startDate?.substring(0, 10) || "";
        const ed = data.endDate?.substring(0, 10) || "";
        setForm({
          title: data.title || "",
          description: data.description || "",
          eventType: data.eventType || "workshop",
          eventMode: data.eventMode || (data.isVirtual ? "online" : "in_person"),
          isVirtual: Boolean(data.isVirtual),
          venue: data.venue || "",
          venueInstructions: data.venueInstructions || "",
          meetingUrl: data.meetingUrl || "",
          visibility: data.visibility || "public",
          department: data.department || "",
          startDate: sd,
          endDate: ed,
          startTime: data.startTime || "10:00",
          endTime: data.endTime || "12:00",
          timezone: data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
          registrationRequired: data.registrationRequired !== false,
          approvalRequired: Boolean(data.approvalRequired),
          waitlistEnabled: data.waitlistEnabled !== false,
          attendanceEnabled: data.attendanceEnabled !== false,
          capacity: data.capacity || "",
          tags: Array.isArray(data.tags) ? data.tags.join(", ") : "",
          bannerImage: data.bannerImage || "",
        });
        setReschedStartDate(sd);
        setReschedEndDate(ed);
        setReschedStartTime(data.startTime || "10:00");
        setReschedEndTime(data.endTime || "12:00");
      }
      if (attendeesRes.ok) {
        setAttendees(await attendeesRes.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [id]);

  if (loading) return <div className="min-h-screen bg-background pt-24 text-center">Loading organizer console...</div>;
  if (!event) return <div className="min-h-screen bg-background pt-24 text-center">Event not found or unauthorized.</div>;

  const handleUpdate = async () => {
    setSaving(true);
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
      const payload = {
        ...form,
        isVirtual: form.eventMode === "online" || form.eventMode === "hybrid",
        tags: form.tags
          ? form.tags
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean)
          : [],
        capacity: form.capacity ? Number(form.capacity) : null,
      };

      const res = await fetch(`${API_URL}/api/events/${id}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to update event");
      toast.success("Event updated successfully!");
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    try {
      const res = await publishEvent(event._id);
      toast.success(res.message || "Event published!");
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCancelEvent = async () => {
    try {
      await cancelEventByOrganizer(event._id, cancelReason || "Cancelled by organizer");
      toast.success("Event cancelled and registered attendees notified");
      setCancelModalOpen(false);
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await postponeEventSchedule(event._id, {
        mode: reschedMode,
        startDate: reschedStartDate,
        endDate: reschedEndDate,
        startTime: reschedStartTime,
        endTime: reschedEndTime,
      });
      toast.success(`Event marked ${reschedMode}`);
      setRescheduleModalOpen(false);
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementText.trim()) return;
    setPostingAnnouncement(true);
    try {
      await postEventAnnouncement(event._id, announcementText.trim(), announcementPinned);
      toast.success("Announcement broadcast to all registered attendees");
      setAnnouncementText("");
      setAnnouncementPinned(false);
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setPostingAnnouncement(false);
    }
  };

  const handleReviewRegistration = async (
    regId: string,
    action: "approve" | "reject" | "promote" | "mark_no_show"
  ) => {
    try {
      await reviewEventRegistration(event._id, regId, action);
      toast.success(`Registration ${action.replace("_", " ")}d`);
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCheckIn = async (payload: { qrToken?: string; registrationId?: string }) => {
    setCheckingIn(true);
    try {
      const res = await checkInEventAttendee(event._id, payload);
      setLastCheckIn(res);
      setQrInput("");
      toast.success(res.message || "Attendee checked in");
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setCheckingIn(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await inviteUserToEvent(event._id, {
        inviteeEmail: inviteEmail.trim() || undefined,
        note: inviteNote.trim() || undefined,
      });
      const url = `${window.location.origin}${res.inviteUrl}`;
      setLastInviteUrl(url);
      toast.success(inviteEmail.trim() ? "Email invite sent & link generated" : "Invite link created");
      setInviteEmail("");
      setInviteNote("");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
      const res = await fetch(`${API_URL}/api/events/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete event");
      toast.success("Event deleted");
      navigate("/events");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const downloadCSV = async () => {
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
      const res = await fetch(`${API_URL}/api/events/${id}/attendees?format=csv`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to export attendees CSV");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${event.title.replace(/[^a-z0-9]+/gi, "_")}_attendees.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Attendees CSV downloaded");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const activeAttendees = attendees.filter((a) => ["registered", "approved", "attended"].includes(a.status)).length;
  const pendingAttendees = attendees.filter((a) => a.status === "pending").length;
  const waitlistedAttendees = attendees.filter((a) => a.status === "waitlisted").length;
  const checkedInAttendees = attendees.filter((a) => a.checkedIn).length;

  const filteredAttendees = attendees.filter((a) => {
    if (attendeeStatusFilter !== "all" && a.status !== attendeeStatusFilter) return false;
    if (!attendeeSearch.trim()) return true;
    const q = attendeeSearch.toLowerCase();
    return (
      a.userId?.full_name?.toLowerCase().includes(q) ||
      a.userId?.email?.toLowerCase().includes(q) ||
      a.userId?.username?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-background">
      <Header />

      {/* Dashboard Header */}
      <div className="bg-muted/40 pt-10 pb-10 border-b">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <Button
            variant="ghost"
            size="sm"
            className="mb-4 -ml-3 text-muted-foreground hover:text-foreground"
            onClick={() => navigate("/events")}
          >
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Events
          </Button>

          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <Badge variant={event.status === "approved" ? "default" : "secondary"} className="uppercase">
                  {String(event.status || "").replace("_", " ")}
                </Badge>
                <Badge variant="outline" className="uppercase">
                  {event.lifecycleStatus}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {event.eventMode || (event.isVirtual ? "online" : "in_person")}
                </Badge>
                <Badge variant="secondary" className="capitalize">
                  {event.visibility || "public"}
                </Badge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">{event.title}</h1>
              <div className="flex flex-wrap items-center gap-4 text-muted-foreground text-sm font-medium">
                <span className="flex items-center">
                  <CalendarDays className="w-4 h-4 mr-1.5" />
                  {format(new Date(event.startDate), "MMM d, yyyy")} • {event.startTime}
                </span>
                <span className="flex items-center">
                  <MapPin className="w-4 h-4 mr-1.5" />
                  {event.venue || "Online"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              {(event.draft || event.lifecycleStatus === "draft") && (
                <Button onClick={handlePublish} className="rounded-xl">
                  <Rocket className="w-4 h-4 mr-2" /> Publish Event
                </Button>
              )}
              <Button variant="outline" onClick={() => setInviteModalOpen(true)} className="rounded-xl">
                <UserPlus className="w-4 h-4 mr-2" /> Invite Peers
              </Button>
              {event.lifecycleStatus !== "cancelled" && (
                <>
                  <Button variant="outline" onClick={() => setRescheduleModalOpen(true)} className="rounded-xl">
                    <CalendarClock className="w-4 h-4 mr-2" /> Reschedule
                  </Button>
                  <Button variant="outline" onClick={() => setCancelModalOpen(true)} className="rounded-xl text-destructive border-destructive/40">
                    <Ban className="w-4 h-4 mr-2" /> Cancel Event
                  </Button>
                </>
              )}
              <Button onClick={() => navigate(`/events/${id}`)} className="rounded-xl shadow-sm">
                <ExternalLink className="w-4 h-4 mr-2" /> Public Page
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8">
        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="mb-8 bg-muted/50 p-1.5 rounded-xl border border-muted flex flex-wrap h-auto">
            <TabsTrigger value="overview" className="gap-2 rounded-lg py-2 px-4">
              <BarChart3 className="w-4 h-4" /> Overview &amp; Updates
            </TabsTrigger>
            <TabsTrigger value="attendees" className="gap-2 rounded-lg py-2 px-4">
              <Users className="w-4 h-4" /> Attendees ({attendees.length})
              {pendingAttendees > 0 && (
                <Badge variant="destructive" className="ml-1 text-[10px] px-1.5">
                  {pendingAttendees} pending
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="checkin" className="gap-2 rounded-lg py-2 px-4">
              <QrCode className="w-4 h-4" /> Check-In ({checkedInAttendees})
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-2 rounded-lg py-2 px-4">
              <Settings className="w-4 h-4" /> Settings
            </TabsTrigger>
          </TabsList>

          {/* OVERVIEW & ANNOUNCEMENTS */}
          <TabsContent value="overview" className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start mb-2">
                    <p className="text-muted-foreground text-sm font-medium">Confirmed Attendees</p>
                    <div className="p-2 bg-primary/10 rounded-lg text-primary">
                      <Users className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold">{activeAttendees}</div>
                  {pendingAttendees > 0 && (
                    <p className="text-xs text-amber-600 mt-1">{pendingAttendees} awaiting approval</p>
                  )}
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start mb-2">
                    <p className="text-muted-foreground text-sm font-medium">Checked In</p>
                    <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-600">
                      <QrCode className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold">{checkedInAttendees}</div>
                  <p className="text-xs text-muted-foreground mt-1">Waitlisted: {waitlistedAttendees}</p>
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start mb-2">
                    <p className="text-muted-foreground text-sm font-medium">Capacity</p>
                    <div className="p-2 bg-muted rounded-lg text-muted-foreground">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold">{event.capacity || "∞"}</div>
                  {event.capacity && (
                    <div className="w-full bg-secondary h-1.5 mt-3 rounded-full overflow-hidden">
                      <div
                        className="bg-primary h-full"
                        style={{ width: `${Math.min((activeAttendees / event.capacity) * 100, 100)}%` }}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start mb-2">
                    <p className="text-muted-foreground text-sm font-medium">Avg Rating</p>
                    <div className="p-2 bg-amber-500/10 rounded-lg text-amber-600">
                      <Star className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold">{event.avgRating > 0 ? event.avgRating.toFixed(1) : "-"}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Based on {event.totalFeedbackCount || 0} reviews
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Megaphone className="w-5 h-5 text-primary" /> Broadcast Update to Attendees
                  </CardTitle>
                  <CardDescription>
                    Sends an in-app notification to all registered attendees and posts to the event page.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handlePostAnnouncement} className="space-y-4">
                    <Textarea
                      rows={3}
                      maxLength={1000}
                      value={announcementText}
                      onChange={(e) => setAnnouncementText(e.target.value)}
                      placeholder="e.g. Doors open at 9:30 AM in Hall B. Bring your QR ticket!"
                    />
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Switch checked={announcementPinned} onCheckedChange={setAnnouncementPinned} />
                        <Label className="text-xs">Pin announcement at top</Label>
                      </div>
                      <Button type="submit" disabled={postingAnnouncement || !announcementText.trim()}>
                        {postingAnnouncement ? "Sending..." : "Post Announcement"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="text-lg">Published Announcements</CardTitle>
                  <CardDescription>Recent organizer updates visible on the event page.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {Array.isArray(event.announcements) && event.announcements.length > 0 ? (
                    [...event.announcements].reverse().map((ann: any, idx: number) => (
                      <div key={ann._id || idx} className="p-3 rounded-xl border bg-muted/20 space-y-1">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">{ann.authorName || "Organizer"}</span>
                          <span>{ann.createdAt ? format(new Date(ann.createdAt), "MMM d, h:mm a") : ""}</span>
                        </div>
                        <p className="text-sm">{ann.message}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground py-6 text-center">No announcements posted yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ATTENDEES & APPROVAL QUEUE */}
          <TabsContent value="attendees">
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle>Attendees, Approvals &amp; Waitlist</CardTitle>
                  <CardDescription>Approve applicants, promote waitlisted seats, mark attendance, or export CSV.</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <Input
                      value={attendeeSearch}
                      onChange={(e) => setAttendeeSearch(e.target.value)}
                      placeholder="Search attendee..."
                      className="pl-8 h-9 w-48 text-sm"
                    />
                  </div>
                  <Select value={attendeeStatusFilter} onValueChange={setAttendeeStatusFilter}>
                    <SelectTrigger className="w-36 h-9 text-sm">
                      <SelectValue placeholder="All Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="registered">Registered</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="waitlisted">Waitlisted</SelectItem>
                      <SelectItem value="attended">Attended</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" onClick={downloadCSV} className="rounded-xl h-9">
                    <Download className="w-4 h-4 mr-2" /> Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="rounded-xl border overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-muted/60 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3.5 font-semibold">Attendee</th>
                        <th className="px-4 py-3.5 font-semibold">Status</th>
                        <th className="px-4 py-3.5 font-semibold">Check-In</th>
                        <th className="px-4 py-3.5 font-semibold">Registered</th>
                        <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredAttendees.map((a: any) => (
                        <tr key={a._id} className="bg-card hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-foreground">{a.userId?.full_name || "N/A"}</div>
                            <div className="text-muted-foreground text-xs">{a.userId?.email || "N/A"}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge variant="outline" className="uppercase text-[10px]">
                              {a.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            {a.checkedIn ? (
                              <span className="text-emerald-600 font-medium inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Checked In
                              </span>
                            ) : (
                              <span className="text-muted-foreground">Not yet</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-muted-foreground text-xs">
                            {a.registeredAt ? format(new Date(a.registeredAt), "MMM d, yyyy h:mm a") : "-"}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex justify-end gap-1.5 flex-wrap">
                              {a.status === "pending" && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs text-emerald-600"
                                    onClick={() => handleReviewRegistration(a._id, "approve")}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs text-destructive"
                                    onClick={() => handleReviewRegistration(a._id, "reject")}
                                  >
                                    <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                                  </Button>
                                </>
                              )}
                              {a.status === "waitlisted" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() => handleReviewRegistration(a._id, "promote")}
                                >
                                  Promote
                                </Button>
                              )}
                              {["registered", "approved"].includes(a.status) && !a.checkedIn && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="h-7 text-xs"
                                  onClick={() => handleCheckIn({ registrationId: a._id })}
                                >
                                  Check In
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredAttendees.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-6 py-10 text-center text-muted-foreground">
                            No attendees match this filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* CRYPTOGRAPHIC QR CHECK-IN CONSOLE */}
          <TabsContent value="checkin">
            <div className="grid lg:grid-cols-2 gap-6">
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-primary" /> Verify Signed Attendee Pass
                  </CardTitle>
                  <CardDescription>
                    Paste or scan an attendee&apos;s cryptographic QR ticket string (starts with{" "}
                    <span className="font-mono">sh_evt.</span>). Replay &amp; tampered passes are blocked automatically.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="qr-token-input">Ticket QR Token</Label>
                    <Input
                      id="qr-token-input"
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="sh_evt...."
                      className="font-mono text-xs"
                    />
                  </div>
                  <Button
                    disabled={checkingIn || !qrInput.trim()}
                    onClick={() => handleCheckIn({ qrToken: qrInput.trim() })}
                  >
                    {checkingIn ? "Verifying..." : "Verify & Check In Attendee"}
                  </Button>

                  {lastCheckIn && (
                    <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-sm space-y-1">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" /> Check-In Verified
                      </p>
                      <p className="text-muted-foreground">
                        {lastCheckIn.message}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle>Recent Check-Ins</CardTitle>
                  <CardDescription>{checkedInAttendees} verified check-ins recorded.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {attendees
                    .filter((a) => a.checkedIn)
                    .slice(0, 8)
                    .map((a) => (
                      <div key={a._id} className="flex items-center justify-between p-2.5 rounded-lg border text-sm">
                        <div>
                          <p className="font-medium">{a.userId?.full_name || a.userId?.username}</p>
                          <p className="text-xs text-muted-foreground">{a.userId?.email}</p>
                        </div>
                        <Badge variant="outline" className="text-emerald-600 border-emerald-500/30">
                          {a.checkInTime ? format(new Date(a.checkInTime), "h:mm a") : "Checked in"}
                        </Badge>
                      </div>
                    ))}
                  {checkedInAttendees === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-6">No attendees checked in yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* SETTINGS TAB */}
          <TabsContent value="settings">
            <div className="grid lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-6">
                <Card className="rounded-2xl shadow-sm">
                  <CardHeader>
                    <CardTitle>Basic Details &amp; Access</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="space-y-2">
                      <Label>Event Title</Label>
                      <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label>Description</Label>
                      <Textarea
                        className="min-h-[140px]"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Department / Club</Label>
                        <Input
                          value={form.department}
                          onChange={(e) => setForm({ ...form, department: e.target.value })}
                          placeholder="e.g. Computer Science"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Visibility</Label>
                        <Select value={form.visibility} onValueChange={(v) => setForm({ ...form, visibility: v })}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="public">Public (Anyone)</SelectItem>
                            <SelectItem value="college">Campus Only</SelectItem>
                            <SelectItem value="community">Community Members</SelectItem>
                            <SelectItem value="group">Study Group Members</SelectItem>
                            <SelectItem value="invite_only">Invite Only</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl shadow-sm">
                  <CardHeader>
                    <CardTitle>Mode, Venue &amp; Registration</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="grid sm:grid-cols-3 gap-3">
                      {(["in_person", "online", "hybrid"] as const).map((m) => (
                        <Button
                          key={m}
                          type="button"
                          variant={form.eventMode === m ? "default" : "outline"}
                          className="capitalize"
                          onClick={() => setForm({ ...form, eventMode: m })}
                        >
                          {m.replace("_", " ")}
                        </Button>
                      ))}
                    </div>

                    {form.eventMode !== "online" && (
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Physical Venue</Label>
                          <Input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>Room / Arrival Instructions</Label>
                          <Input
                            value={form.venueInstructions}
                            onChange={(e) => setForm({ ...form, venueInstructions: e.target.value })}
                            placeholder="Building B, Room 302"
                          />
                        </div>
                      </div>
                    )}

                    {form.eventMode !== "in_person" && (
                      <div className="space-y-2">
                        <Label>Meeting / Stream URL</Label>
                        <Input
                          value={form.meetingUrl}
                          onChange={(e) => setForm({ ...form, meetingUrl: e.target.value })}
                          placeholder="https://meet.jit.si/..."
                        />
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Capacity (Empty = unlimited)</Label>
                        <Input
                          type="number"
                          value={form.capacity}
                          onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Timezone</Label>
                        <Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t">
                      <div className="flex items-center justify-between">
                        <Label>Require Host Approval for Registrations</Label>
                        <Switch
                          checked={form.approvalRequired}
                          onCheckedChange={(v) => setForm({ ...form, approvalRequired: v })}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label>Enable Waitlist when Full</Label>
                        <Switch
                          checked={form.waitlistEnabled}
                          onCheckedChange={(v) => setForm({ ...form, waitlistEnabled: v })}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label>Enable Signed QR Check-In</Label>
                        <Switch
                          checked={form.attendanceEnabled}
                          onCheckedChange={(v) => setForm({ ...form, attendanceEnabled: v })}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                <Card className="rounded-2xl shadow-sm bg-muted/20">
                  <CardHeader>
                    <CardTitle>Save Configuration</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-5">
                      Need to change dates or times? Use the <span className="font-semibold">Reschedule</span> action
                      in the header so attendees get notified cleanly.
                    </p>
                    <Button onClick={handleUpdate} disabled={saving} className="w-full rounded-xl h-11 font-semibold">
                      {saving ? "Saving..." : "Save Changes"}
                    </Button>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl shadow-sm border-destructive/20 bg-destructive/5">
                  <CardHeader>
                    <CardTitle className="text-destructive">Danger Zone</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-5">
                      Prefer cancelling over deleting if students already registered. Deleting removes all event records.
                    </p>
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="destructive" className="w-full rounded-xl h-11">
                          <Trash2 className="w-4 h-4 mr-2" /> Delete Permanently
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="rounded-2xl">
                        <DialogHeader>
                          <DialogTitle>Delete Event</DialogTitle>
                        </DialogHeader>
                        <p className="text-muted-foreground text-sm">
                          Are you sure you want to permanently delete <span className="font-bold text-foreground">{event.title}</span>?
                        </p>
                        <DialogFooter className="mt-4">
                          <Button variant="destructive" onClick={handleDelete}>
                            Yes, delete permanently
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Cancel Event Dialog */}
      <Dialog open={cancelModalOpen} onOpenChange={setCancelModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Event</DialogTitle>
            <DialogDescription>
              Registered and waitlisted students will be notified and new registrations will close.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Cancellation Reason</Label>
            <Textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Rescheduling due to exam week..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelModalOpen(false)}>Keep Event</Button>
            <Button variant="destructive" onClick={handleCancelEvent}>Confirm Cancellation</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reschedule / Postpone Dialog */}
      <Dialog open={rescheduleModalOpen} onOpenChange={setRescheduleModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule or Postpone Event</DialogTitle>
            <DialogDescription>
              Updates event dates/times, resets scheduled reminder flags, and alerts confirmed attendees.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReschedule} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Status Label</Label>
              <Select value={reschedMode} onValueChange={(v) => setReschedMode(v as "rescheduled" | "postponed")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rescheduled">Rescheduled (New Date Confirmed)</SelectItem>
                  <SelectItem value="postponed">Postponed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Date</Label>
                <Input type="date" value={reschedStartDate} onChange={(e) => setReschedStartDate(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <Input type="time" value={reschedStartTime} onChange={(e) => setReschedStartTime(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>End Date</Label>
                <Input type="date" value={reschedEndDate} onChange={(e) => setReschedEndDate(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <Input type="time" value={reschedEndTime} onChange={(e) => setReschedEndTime(e.target.value)} required />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRescheduleModalOpen(false)}>Cancel</Button>
              <Button type="submit">Update Schedule &amp; Notify</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invite Peer Dialog */}
      <Dialog open={inviteModalOpen} onOpenChange={setInviteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite Students to Event</DialogTitle>
            <DialogDescription>
              Generate an invitation link or email an invitation directly. Works for public and invite-only events.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSendInvite} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Invitee Email (Optional — leave blank for shareable link)</Label>
              <Input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="peer@university.edu"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Personal Note</Label>
              <Input
                value={inviteNote}
                onChange={(e) => setInviteNote(e.target.value)}
                placeholder="Join me at this session!"
              />
            </div>
            {lastInviteUrl && (
              <div className="p-3 rounded-lg bg-muted text-xs break-all font-mono">
                {lastInviteUrl}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviteModalOpen(false)}>Close</Button>
              <Button type="submit">Create Invite</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
