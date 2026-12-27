import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { safeOpenExternal } from "@/lib/safeUrl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Video, Users, Calendar, Clock, Plus, Loader2, ExternalLink, LogOut, CheckCircle2, MessageCircle, AlertTriangle, Trash2, Share2, UserPlus, Send, Search, Bell, BellRing, Star, Edit, PlayCircle, LayoutGrid, List, Sparkles, Radio, ChevronLeft, ChevronRight, X, Hash, Timer, Zap } from "lucide-react";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { useVirtualClassroom } from "@/hooks/useVirtualClassroom";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { SyncStatusIndicator } from "@/components/dashboard/SyncStatusIndicator";
import { ClassroomChat } from "@/components/classroom/ClassroomChat";
import { useTranslation } from "react-i18next";
import { formatToTimezone, generateICS, downloadICS } from "@/utils/calendarUtils";
import { cn } from "@/lib/utils";
import {
  SubjectSquircle,
  SeatCapacityBar,
  LearnerAvatarStack,
  StatusIndicatorDot,
  getSubjectStyle,
} from "@/components/virtual-classroom/classroomTheme";

const isSafeUrl = (url?: string | null) => {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

interface VirtualClassroomProps {
  initialTab?: 'all' | 'live' | 'upcoming' | 'study_rooms' | 'mine';
}

const VirtualClassroom = ({ initialTab = 'all' }: VirtualClassroomProps) => {
  const { user, fetchUser } = useAuth();
  const navigate = useNavigate();
  const canHostClassrooms = Boolean(user && (user.is_verified_host || user.role === 'admin'));
  const { t } = useTranslation();
  const {
    classrooms, joined, loading, error, status, join, joinByCode, leave, create, loadMore, hasMore,
    refetch, toggleReminder, submitRating, addRecording, editClassroom, cancelClassroom,
    addMaterial, addAnnouncement, downloadCertificate, fetchHistory
  } = useVirtualClassroom();
  const [hubTab, setHubTab] = useState<'all' | 'live' | 'upcoming' | 'study_rooms' | 'mine'>(initialTab);
  const [open, setOpen] = useState(false);
  const [studyRoomModal, setStudyRoomModal] = useState(false);
  const [codeModal, setCodeModal] = useState(false);
  const [joinCodeEntry, setJoinCodeEntry] = useState("");
  const [studyRoomForm, setStudyRoomForm] = useState({
    title: "",
    subject: "General",
    description: "",
    studyRoomType: "group" as "silent" | "group" | "discussion" | "subject" | "exam_prep",
    visibility: "public" as "public" | "unlisted" | "invite-only",
    max_participants: 8,
    timerMinutes: 25,
    waitingRoomEnabled: false,
  });
  const [chatRoom, setChatRoom] = useState<any>(null);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [pendingJoin, setPendingJoin] = useState<(() => void) | null>(null);
  const [inviteDialog, setInviteDialog] = useState<any>(null);
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("All");
  const [languageFilter, setLanguageFilter] = useState<string>("All");
  const [form, setForm] = useState<any>({ duration_minutes: 60, max_participants: 50, visibility: "public", type: "interactive", is_series: false, series_count: 2, series_frequency: 'weekly', co_host_emails: [], tags: [], prerequisite_classes_str: '', language: 'English', status: 'scheduled' });
  const [historyDialog, setHistoryDialog] = useState(false);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [ratingDialog, setRatingDialog] = useState<any>(null);
  const [ratingForm, setRatingForm] = useState({ rating: 5, feedback: "", technical_issue: false, technical_issue_details: "" });
  const [editDialog, setEditDialog] = useState<any>(null);
  const [recordingDialog, setRecordingDialog] = useState<any>(null);
  const [materialDialog, setMaterialDialog] = useState<any>(null);
  const [materialForm, setMaterialForm] = useState({ title: '', url: '' });
  const [announcementDialog, setAnnouncementDialog] = useState<any>(null);
  const [announcementForm, setAnnouncementForm] = useState({ message: '' });
  const [verifyProof, setVerifyProof] = useState('');
  const [verifyingHost, setVerifyingHost] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [calendarAnchor, setCalendarAnchor] = useState<Date>(() => startOfWeek(new Date(), { weekStartsOn: 0 }));
  const [quickFilter, setQuickFilter] = useState<'all' | 'live' | 'joined'>('all');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);

  useEffect(() => {
    setHubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/classrooms/collections`)
      .then(res => (res.ok ? res.json() : []))
      .then(data => {
        if (Array.isArray(data)) setCollections(data);
      })
      .catch(() => {});
  }, []);

  const handleOpenStudyRoom = async () => {
    if (!studyRoomForm.title.trim()) {
      toast({ title: "Room topic required", variant: "destructive" });
      return;
    }
    const createdRoom = await create({
      ...studyRoomForm,
      sessionCategory: 'study_room',
      isInstant: true,
      transportMode: 'webrtc',
      duration_minutes: 90,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    });
    if (createdRoom?.id) {
      setStudyRoomModal(false);
      setStudyRoomForm({
        title: "",
        subject: "General",
        description: "",
        studyRoomType: "group",
        visibility: "public",
        max_participants: 8,
        timerMinutes: 25,
        waitingRoomEnabled: false,
      });
      navigate(`/classroom/${createdRoom.id}`);
    }
  };

  const handleSubmitJoinByCode = async () => {
    if (!joinCodeEntry.trim()) {
      toast({ title: "Enter a classroom or study room code", variant: "destructive" });
      return;
    }
    const res = await joinByCode(joinCodeEntry);
    if (res?.classroom?._id) {
      setCodeModal(false);
      setJoinCodeEntry("");
      navigate(`/classroom/${res.classroom._id}`);
    }
  };

  const handleCreate = async (statusOverride?: 'draft' | 'scheduled') => {
    if (!canHostClassrooms) {
      toast({ title: "Host verification required", description: "Submit verification before publishing classrooms.", variant: "destructive" });
      return;
    }
    if (!form.title) return toast({ title: "Class title is required", variant: "destructive" });
    if (!form.scheduled_at) return toast({ title: "Schedule time is required", variant: "destructive" });
    
    const payload = { ...form, status: statusOverride || form.status || 'scheduled' };
    if (typeof payload.co_host_emails === 'string') {
      payload.co_host_emails = payload.co_host_emails.split(',').map((e: string) => e.trim()).filter(Boolean);
    }
    if (typeof payload.tags === 'string') {
      payload.tags = payload.tags.split(',').map((t: string) => t.trim()).filter(Boolean);
    }

    if (payload.prerequisite_classes_str) {
      payload.prerequisite_classes = payload.prerequisite_classes_str.split(',').map((id: string) => id.trim()).filter(Boolean);
    }

    await create({
      ...payload,
      waitingRoomEnabled: Boolean(payload.waitingRoomEnabled),
      transportMode: payload.transportMode || 'webrtc',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    });
    setOpen(false);
    setForm({ duration_minutes: 60, max_participants: 50, visibility: "public", type: "interactive", is_series: false, series_count: 2, series_frequency: 'weekly', co_host_emails: [], tags: [], prerequisite_classes_str: '', language: 'English', status: 'scheduled' });
  };

  const handleRequestHostVerification = async () => {
    if (!verifyProof.trim()) {
      toast({ title: "Proof link required", description: "Enter a LinkedIn, GitHub, or portfolio URL.", variant: "destructive" });
      return;
    }
    setVerifyingHost(true);
    try {
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/classrooms/verify-host`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({ proof: verifyProof.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Verification request failed');
      toast({ title: "Verification submitted", description: "Your host request is pending admin approval." });
      setVerifyProof('');
      setOpen(false);
      await fetchUser();
    } catch (err: any) {
      toast({ title: "Request failed", description: err.message, variant: "destructive" });
    } finally {
      setVerifyingHost(false);
    }
  };

  const handleJoinAttempt = async (c: any, joinSeries = false, joinCode?: string) => {
    if (!user) {
      toast({ title: "Sign in required", variant: "destructive" });
      return;
    }
    if (c.visibility === 'invite-only' && !joinCode) {
      setInviteCodeInput("");
      setInviteDialog({ classroom: c, joinSeries });
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/classrooms/check-conflict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({ scheduled_at: c.scheduled_at, duration_minutes: c.duration_minutes, role: 'participant' })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.conflict) {
          setConflictWarning(`You are already scheduled for "${data.conflicting_class}" at this time. Are you sure you want to RSVP?`);
          setPendingJoin(() => () => join(c.id, { joinSeries, joinCode }));
          return;
        }
      }
      join(c.id, { joinSeries, joinCode });
    } catch {
      join(c.id, { joinSeries, joinCode });
    }
  };

  const isLive = (c: any) => {
    const start = new Date(c.scheduled_at).getTime();
    const end = start + c.duration_minutes * 60000;
    return Date.now() >= start && Date.now() <= end;
  };

  const handleOpenHistory = async () => {
    const items = await fetchHistory();
    setHistoryData(items);
    setHistoryDialog(true);
  };

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const handleShare = async (c: any) => {
    const url = `${window.location.origin}/classroom/${c.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: c.title, text: `Join this live session: ${c.title}`, url });
      } catch (err) {}
    } else {
      navigator.clipboard.writeText(url);
      toast({ title: "Link copied to clipboard!" });
    }
  };

    const markExternalAttendance = async (classroomId: string) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/classrooms/${classroomId}/attend`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        credentials: 'include'
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleFollow = async (hostId: string) => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    if (user.id === hostId) return;
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/users/${hostId}/follow`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        credentials: 'include'
      });
      if (res.ok) {
        toast({ title: "Host followed!" });
      } else {
        const data = await res.json();
        if (data.message === 'Already following host') {
          toast({ title: "Already following host" });
        } else {
          toast({ title: "Failed to follow", variant: "destructive" });
        }
      }
    } catch {
      toast({ title: "Failed to follow", variant: "destructive" });
    }
  };
  const weekStrip = Array.from({ length: 7 }, (_, i) => addDays(calendarAnchor, i));
  const currentWeekStart = startOfWeek(new Date(), { weekStartsOn: 0 });
  const isCurrentWeek = isSameDay(calendarAnchor, currentWeekStart);
  const liveCount = classrooms.filter(isLive).length;
  const joinedCount = Object.values(joined).filter((p: any) => p && p.status !== 'left').length;

  const baseSubjects = ["All", "Technology", "Design", "Business", "Math", "Science"];
  const extraSubjects = Array.from(
    new Set(classrooms.map((c) => c.subject).filter((s): s is string => Boolean(s && !baseSubjects.includes(s))))
  );
  const availableSubjects = [...baseSubjects, ...extraSubjects];

  const sortedUpcoming = [...classrooms]
    .filter((c) => c.scheduled_at && c.status !== 'cancelled')
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
  const nextSession = sortedUpcoming.find((c) => new Date(c.scheduled_at).getTime() >= Date.now() - c.duration_minutes * 60000) || sortedUpcoming[0];
  const nextSessionDate = nextSession?.scheduled_at ? new Date(nextSession.scheduled_at) : null;
  const activeCollection = collections.find((col) => (col.id || col._id) === selectedCollectionId);
  const collectionClassIds = activeCollection
    ? new Set(
        (activeCollection.virtual_classroom_collection_items || []).map((item: any) =>
          String(item?.classroom_id?._id || item?.classroom_id || item)
        )
      )
    : null;

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-14 max-w-7xl space-y-6">
        {isOffline && (
          <div className="bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border border-yellow-500/30 p-3 rounded-2xl flex items-center justify-center gap-2 font-medium text-sm">
            <AlertTriangle className="h-4 w-4" />
            You are offline. Showing cached upcoming sessions.
          </div>
        )}

        {/* Product Header Strip (Classes Hub style) */}
        <div className="rounded-[24px] border border-slate-200/80 dark:border-border bg-white/95 dark:bg-card p-5 sm:p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Video className="h-6 w-6" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                  <Sparkles className="h-3 w-3" /> Free Interactive Learning Rooms
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-foreground">
                  {t("Virtual Classroom")}
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {t("Live and scheduled learning sessions.")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <SyncStatusIndicator status={status} />
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl"
                onClick={() => {
                  if (!user) {
                    toast({ title: "Sign in required", description: "Sign in to join a session by code." });
                    navigate("/auth?redirect=/classrooms");
                    return;
                  }
                  setCodeModal(true);
                }}
              >
                <Hash className="h-3.5 w-3.5 mr-1" /> Join by Code
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl border-primary/30 text-primary hover:bg-primary/5"
                onClick={() => {
                  if (!user) {
                    toast({ title: "Sign in required", description: "Sign in to open a live study room." });
                    navigate("/auth?redirect=/study-rooms");
                    return;
                  }
                  setStudyRoomModal(true);
                }}
              >
                <Timer className="h-3.5 w-3.5 mr-1" /> Open Study Room
              </Button>
              {user && (
                <Button variant="outline" size="sm" className="rounded-xl" onClick={handleOpenHistory}>
                  My History
                </Button>
              )}
              {user && (
                <Link to="/host-dashboard">
                  <Button variant="outline" size="sm" className="rounded-xl">Host Dashboard</Button>
                </Link>
              )}
              {user && canHostClassrooms && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="rounded-xl"
                  onClick={async () => {
                    const instant = await create({
                      title: `${user?.full_name || user?.username || 'Host'}'s Instant Session`,
                      subject: subjectFilter !== 'All' ? subjectFilter : 'General',
                      sessionCategory: 'classroom',
                      isInstant: true,
                      transportMode: 'webrtc',
                      max_participants: 50,
                      visibility: 'public',
                      duration_minutes: 60,
                    });
                    if (instant?.id) navigate(`/classroom/${instant.id}`);
                  }}
                >
                  <Zap className="h-3.5 w-3.5 mr-1 text-amber-500" /> Instant Class
                </Button>
              )}
              {user && (
                <Dialog open={open} onOpenChange={setOpen}>
                  <DialogTrigger asChild>
                    {canHostClassrooms ? (
                      <Button size="sm" className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-primary dark:text-primary-foreground">
                        <Plus className="h-4 w-4 mr-1" />Schedule Class
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" className="rounded-xl">
                        <Plus className="h-4 w-4 mr-1" />
                        {user.host_verification_status === 'pending' ? 'Host Verification Pending' : 'Become a Host'}
                      </Button>
                    )}
                  </DialogTrigger>
                <DialogContent className={canHostClassrooms ? "max-w-4xl max-h-[90vh] overflow-y-auto" : "max-w-lg"}>
                  <DialogHeader>
                    <DialogTitle>{canHostClassrooms ? "Schedule a Classroom" : "Host Verification Required"}</DialogTitle>
                    <DialogDescription>
                      {canHostClassrooms
                        ? "Configure your free virtual classroom details, visibility, and schedule."
                        : "Verified hosts can publish free classes and series on StudentHub."}
                    </DialogDescription>
                  </DialogHeader>
                  {!canHostClassrooms ? (
                    <div className="space-y-4 py-2">
                      {user.host_verification_status === 'pending' ? (
                        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-200">
                          Your host verification request is currently pending admin approval. Once approved, you can schedule free classes here or from the Host Dashboard.
                        </div>
                      ) : (
                        <>
                          <div className="space-y-2">
                            <Label htmlFor="host-proof-url">LinkedIn or Portfolio URL</Label>
                            <Input
                              id="host-proof-url"
                              placeholder="https://linkedin.com/in/..."
                              value={verifyProof}
                              onChange={e => setVerifyProof(e.target.value)}
                            />
                          </div>
                          <DialogFooter>
                            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                            <Button onClick={handleRequestHostVerification} disabled={verifyingHost || !verifyProof.trim()}>
                              {verifyingHost ? "Submitting..." : "Submit Verification Request"}
                            </Button>
                          </DialogFooter>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 py-2">
                    <div><Label htmlFor="title">Title</Label><Input id="title" value={form.title || ""} onChange={e => setForm({ ...form, title: e.target.value })} /></div>
                    <div><Label htmlFor="subject">Subject</Label><Input id="subject" value={form.subject || ""} onChange={e => setForm({ ...form, subject: e.target.value })} /></div>
                    <div className="md:col-span-2"><Label htmlFor="description">Description</Label><Textarea id="description" value={form.description || ""} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
                    <div><Label htmlFor="scheduled-at">Scheduled At</Label><Input id="scheduled-at" type="datetime-local" onChange={e => setForm({ ...form, scheduled_at: new Date(e.target.value).toISOString() })} /></div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label htmlFor="duration-min">Duration (min)</Label><Input id="duration-min" type="number" value={form.duration_minutes} onChange={e => setForm({ ...form, duration_minutes: +e.target.value })} /></div>
                      <div><Label htmlFor="max-participants">Max Participants</Label><Input id="max-participants" type="number" value={form.max_participants} onChange={e => setForm({ ...form, max_participants: +e.target.value })} /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label>Type</Label>
                        <Select value={form.type} onValueChange={v => setForm({ ...form, type: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="interactive">Interactive</SelectItem>
                            <SelectItem value="webinar">Webinar</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Visibility</Label>
                        <Select value={form.visibility} onValueChange={v => setForm({ ...form, visibility: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="public">Public</SelectItem>
                            <SelectItem value="unlisted">Unlisted</SelectItem>
                            <SelectItem value="invite-only">Invite Only</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="md:col-span-2 grid grid-cols-2 gap-3 pt-2 border-t mt-2">
                      <div className="flex items-center gap-2 pt-6">
                        <input type="checkbox" id="is_series" checked={form.is_series} onChange={(e) => setForm({ ...form, is_series: e.target.checked })} className="h-4 w-4" />
                        <Label htmlFor="is_series">Recurring Series</Label>
                      </div>
                      {form.is_series && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label>Sessions</Label>
                            <Input type="number" min="2" max="10" value={form.series_count} onChange={e => setForm({ ...form, series_count: +e.target.value })} />
                          </div>
                          <div>
                            <Label>Freq</Label>
                            <Select value={form.series_frequency} onValueChange={v => setForm({ ...form, series_frequency: v })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="daily">Daily</SelectItem>
                                <SelectItem value="weekly">Weekly</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t mt-2">
                      <div><Label>Co-Hosts (Emails, comma separated)</Label><Input placeholder="host2@example.com, host3@example.com" value={typeof form.co_host_emails === 'string' ? form.co_host_emails : form.co_host_emails.join(', ')} onChange={e => setForm({ ...form, co_host_emails: e.target.value })} /></div>
                      <div><Label>Tags (comma separated)</Label><Input placeholder="react, typescript, beginners" value={typeof form.tags === 'string' ? form.tags : form.tags.join(', ')} onChange={e => setForm({ ...form, tags: e.target.value })} /></div>
                      <div><Label>Prerequisite Class IDs (comma separated)</Label><Input placeholder="ObjectId1, ObjectId2" value={form.prerequisite_classes_str || ''} onChange={e => setForm({ ...form, prerequisite_classes_str: e.target.value })} /></div>
                      <div>
                        <Label>Language</Label>
                        <Select value={form.language} onValueChange={v => setForm({ ...form, language: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="English">English</SelectItem>
                            <SelectItem value="Spanish">Spanish</SelectItem>
                            <SelectItem value="French">French</SelectItem>
                            <SelectItem value="Mandarin">Mandarin</SelectItem>
                            <SelectItem value="Hindi">Hindi</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                  <DialogFooter className="flex gap-2">
                    <Button variant="outline" onClick={() => handleCreate('draft')}>Save as Draft</Button>
                    <Button onClick={() => handleCreate('scheduled')}>Publish</Button>
                  </DialogFooter>
                    </>
                  )}
                </DialogContent>
              </Dialog>
              )}
            </div>
          </div>

          {/* Interactive KPI Tiles + Navigable Weekly Schedule Strip */}
          <div className="mt-5 pt-5 border-t border-slate-100 dark:border-border grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
            <div className="xl:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { key: "all", label: "Sessions", value: classrooms.length, tint: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300", icon: Video, interactive: true },
                { key: "live", label: "Live Now", value: liveCount, tint: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", icon: Radio, interactive: true },
                { key: "joined", label: "Joined", value: joinedCount, tint: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300", icon: CheckCircle2, interactive: true },
                { key: "free", label: "Access", value: "Free", tint: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300", icon: Sparkles, interactive: false },
              ].map((stat) => {
                const Icon = stat.icon;
                const isSelectedTile =
                  (stat.key === "all" && quickFilter === "all" && !selectedDay) ||
                  (stat.key !== "all" && stat.interactive && quickFilter === stat.key);

                if (!stat.interactive) {
                  return (
                    <div key={stat.label} className="rounded-2xl border border-slate-100 dark:border-border bg-slate-50/70 dark:bg-muted/30 px-3.5 py-2.5 flex items-center gap-2.5">
                      <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0", stat.tint)}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-muted-foreground truncate">{stat.label}</p>
                        <p className="text-base font-bold text-slate-900 dark:text-foreground tabular-nums">{stat.value}</p>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={stat.label}
                    type="button"
                    aria-pressed={isSelectedTile}
                    onClick={() => {
                      if (stat.key === "all") {
                        setQuickFilter("all");
                        setSelectedDay(null);
                      } else {
                        setQuickFilter((prev) => (prev === stat.key ? "all" : (stat.key as "live" | "joined")));
                      }
                    }}
                    className={cn(
                      "rounded-2xl border px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-all",
                      isSelectedTile
                        ? "border-primary/40 bg-primary/5 ring-1 ring-primary/25 shadow-xs"
                        : "border-slate-100 dark:border-border bg-slate-50/70 dark:bg-muted/30 hover:border-primary/30"
                    )}
                  >
                    <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0", stat.tint)}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-muted-foreground truncate">{stat.label}</p>
                      <p className="text-base font-bold text-slate-900 dark:text-foreground tabular-nums">{stat.value}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="xl:col-span-6 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-full"
                    aria-label="Previous week"
                    onClick={() => setCalendarAnchor((prev) => addDays(prev, -7))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 min-w-[105px] text-center">
                    {format(calendarAnchor, "MMM yyyy")}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-full"
                    aria-label="Next week"
                    onClick={() => setCalendarAnchor((prev) => addDays(prev, 7))}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                  {!isCurrentWeek && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs rounded-full"
                      onClick={() => setCalendarAnchor(currentWeekStart)}
                    >
                      Today
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {nextSessionDate && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-[11px] rounded-full border-teal-300/80 text-teal-700 dark:border-teal-500/40 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/10"
                      onClick={() => {
                        setCalendarAnchor(startOfWeek(nextSessionDate, { weekStartsOn: 0 }));
                        setSelectedDay(nextSessionDate);
                      }}
                    >
                      Next: {format(nextSessionDate, "MMM d")}
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className={cn(
                      "px-2.5 h-7 rounded-full text-[11px] font-medium transition-colors shrink-0 border",
                      !selectedDay
                        ? "bg-slate-900 text-white border-slate-900 dark:bg-primary dark:border-primary dark:text-primary-foreground"
                        : "bg-white dark:bg-card border-slate-200 dark:border-border text-muted-foreground hover:bg-slate-50"
                    )}
                  >
                    All Days
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {weekStrip.map((day) => {
                  const dayCount = classrooms.filter((cls) => cls.scheduled_at && isSameDay(new Date(cls.scheduled_at), day)).length;
                  const active = selectedDay ? isSameDay(selectedDay, day) : false;
                  const isToday = isSameDay(day, new Date());
                  return (
                    <button
                      key={day.toISOString()}
                      type="button"
                      aria-label={`${format(day, "EEEE, MMM d")}${dayCount > 0 ? `, ${dayCount} session${dayCount > 1 ? 's' : ''}` : ''}`}
                      aria-pressed={active}
                      onClick={() => setSelectedDay((prev) => (prev && isSameDay(prev, day) ? null : day))}
                      className={cn(
                        "flex flex-col items-center justify-center px-1.5 py-1.5 rounded-2xl border transition-all",
                        active
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : dayCount > 0
                          ? "bg-teal-50/70 dark:bg-teal-500/10 border-teal-200/80 dark:border-teal-500/30 hover:border-primary/50"
                          : isToday
                          ? "bg-slate-50 dark:bg-muted/40 border-slate-300 dark:border-border hover:border-primary/40"
                          : "bg-white dark:bg-card border-slate-200/80 dark:border-border hover:border-primary/40"
                      )}
                    >
                      <span className="text-[10px] opacity-75">{format(day, "EEE")}</span>
                      <span className="text-xs font-bold tabular-nums">{format(day, "d")}</span>
                      <span
                        className={cn(
                          "mt-0.5 text-[9px] font-bold leading-none",
                          dayCount > 0
                            ? active
                              ? "text-white"
                              : "text-teal-600 dark:text-teal-300"
                            : "h-1 w-1 rounded-full opacity-0"
                        )}
                      >
                        {dayCount > 0 ? `• ${dayCount}` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        
        {/* Curated Collections */}
        {collections.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Curated Collections</h2>
              {selectedCollectionId && (
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelectedCollectionId(null)}>
                  Clear Collection Filter
                </Button>
              )}
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 hide-scrollbar">
              {collections.map(col => {
                const colId = col.id || col._id;
                const isSelectedCol = selectedCollectionId === colId;
                return (
                  <Card
                    key={colId}
                    onClick={() => setSelectedCollectionId((prev) => (prev === colId ? null : colId))}
                    className={cn(
                      "min-w-[270px] rounded-[20px] bg-white/95 dark:bg-card shadow-xs shrink-0 hover:shadow-md transition-all cursor-pointer",
                      isSelectedCol ? "border-primary ring-1 ring-primary/30" : "border-slate-200/80 dark:border-border"
                    )}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-center gap-2.5">
                        <SubjectSquircle subject={col.title} size="sm" featured />
                        <h3 className="font-bold text-sm line-clamp-1">{col.title}</h3>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{col.description}</p>
                    </CardHeader>
                    <CardContent className="text-xs font-medium text-teal-600 dark:text-teal-400">
                      {col.virtual_classroom_collection_items?.length || 0} Sessions included
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* Hub Experience Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
          {[
            { id: 'all', label: 'Discover All' },
            { id: 'live', label: 'Live Now' },
            { id: 'upcoming', label: 'Upcoming Classes' },
            { id: 'study_rooms', label: 'Study Rooms' },
            ...(user ? [{ id: 'mine', label: 'My Sessions' }] : []),
          ].map((tabItem) => (
            <Button
              key={tabItem.id}
              type="button"
              size="sm"
              variant={hubTab === tabItem.id ? "default" : "secondary"}
              className="rounded-xl shrink-0"
              onClick={() => {
                const nextTab = tabItem.id as typeof hubTab;
                setHubTab(nextTab);
                refetch(false, searchQuery, subjectFilter, nextTab === 'all' ? '' : nextTab, nextTab === 'study_rooms' ? 'study_room' : '');
              }}
            >
              {tabItem.label}
            </Button>
          ))}
        </div>

        {/* Subject Hubs, Language, View Toggle and Search */}
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="flex overflow-x-auto pb-1 gap-2 hide-scrollbar flex-1">
            {availableSubjects.map(subject => (
              <Button
                key={subject}
                variant={subjectFilter === subject ? "default" : "outline"}
                size="sm"
                className="rounded-full shrink-0"
                onClick={() => {
                  setSubjectFilter(subject);
                  refetch(false, searchQuery, subject);
                }}
              >
                {subject}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="flex items-center rounded-full border border-slate-200 dark:border-border bg-white dark:bg-card p-0.5 shrink-0">
              <Button
                type="button"
                size="icon"
                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                className="h-8 w-8 rounded-full"
                aria-label="Grid view"
                onClick={() => setViewMode('grid')}
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                className="h-8 w-8 rounded-full"
                aria-label="List view"
                onClick={() => setViewMode('list')}
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
            <Select value={languageFilter} onValueChange={setLanguageFilter}>
              <SelectTrigger className="w-[130px] sm:w-[145px] rounded-full bg-white dark:bg-card">
                <SelectValue placeholder="Language" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Languages</SelectItem>
                <SelectItem value="English">English</SelectItem>
                <SelectItem value="Spanish">Spanish</SelectItem>
                <SelectItem value="French">French</SelectItem>
                <SelectItem value="Mandarin">Mandarin</SelectItem>
                <SelectItem value="Hindi">Hindi</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative flex-1 min-w-[200px] sm:flex-initial sm:w-64 flex items-center gap-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                type="text" 
                placeholder="Search classes..." 
                className="pl-9 pr-8 rounded-full bg-white dark:bg-card" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && refetch(false, searchQuery, subjectFilter)}
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery("");
                    refetch(false, "", subjectFilter);
                  }}
                  className="absolute right-14 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <Button size="sm" variant="secondary" className="rounded-full shrink-0" onClick={() => refetch(false, searchQuery, subjectFilter)}>
                Go
              </Button>
            </div>
          </div>
        </div>

        {(selectedDay || quickFilter !== 'all' || selectedCollectionId) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-medium text-foreground">
              <span>Active filters:</span>
              {selectedDay && <Badge variant="secondary">Date: {format(selectedDay, "EEE, MMM d, yyyy")}</Badge>}
              {quickFilter === 'live' && <Badge variant="destructive">Live Now</Badge>}
              {quickFilter === 'joined' && <Badge variant="secondary">Your RSVPs</Badge>}
              {activeCollection && <Badge variant="secondary">Collection: {activeCollection.title}</Badge>}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={() => {
                setSelectedDay(null);
                setQuickFilter('all');
                setSelectedCollectionId(null);
              }}
            >
              Reset filters
            </Button>
          </div>
        )}

        {(() => {
          const qLower = searchQuery.trim().toLowerCase();
          const filteredClassrooms = classrooms.filter(c => {
            if (hubTab === 'study_rooms' && c.sessionCategory !== 'study_room') return false;
            if (hubTab === 'live' && !isLive(c)) return false;
            if (hubTab === 'upcoming' && (c.status !== 'scheduled' || c.sessionCategory === 'study_room')) return false;
            if (hubTab === 'mine') {
              const hostIdStr = typeof c.host_id === 'string' ? c.host_id : (c.host_id as any)?._id;
              if (!joined[c.id] && hostIdStr !== user?.id) return false;
            }
            if (subjectFilter !== "All" && c.subject !== subjectFilter) return false;
            if (languageFilter !== "All" && c.language !== languageFilter) return false;
            if (selectedDay && (!c.scheduled_at || !isSameDay(new Date(c.scheduled_at), selectedDay))) return false;
            if (quickFilter === 'live' && !isLive(c)) return false;
            if (quickFilter === 'joined') {
              const p = joined[c.id];
              if (!p || p.status === 'left') return false;
            }
            if (collectionClassIds && !collectionClassIds.has(String(c.id || c._id))) return false;
            if (qLower) {
              const hostObj = typeof c.host_id === 'object' ? c.host_id : null;
              const hostText = `${hostObj?.full_name || ''} ${hostObj?.first_name || ''} ${hostObj?.last_name || ''}`;
              const hay = `${c.title || ''} ${c.description || ''} ${c.subject || ''} ${(c.tags || []).join(' ')} ${hostText}`.toLowerCase();
              if (!hay.includes(qLower)) return false;
            }
            return true;
          });

          if (error) {
            return (
              <div className="text-center py-16 border rounded-[22px] bg-destructive/10 border-destructive/20 text-destructive mb-8">
                <AlertTriangle className="h-8 w-8 mx-auto mb-3" />
                <p className="font-medium">{error}</p>
                <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>Retry</Button>
              </div>
            );
          }

          if (loading) {
            return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
          }

          if (filteredClassrooms.length === 0) {
            return (
              <div className="text-center py-16 rounded-[24px] border border-dashed border-slate-200 dark:border-border bg-white/70 dark:bg-card/50">
                <Video className="h-9 w-9 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground font-medium">
                  No classrooms scheduled for {subjectFilter === "All" ? (selectedDay ? format(selectedDay, "MMM d") : "now") : subjectFilter}.
                </p>
                {selectedDay && (
                  <Button variant="outline" size="sm" className="mt-3 rounded-full" onClick={() => setSelectedDay(null)}>
                    Show all days
                  </Button>
                )}
              </div>
            );
          }

          const spotlightClasses = filteredClassrooms.filter((c) => isLive(c) || c.is_featured).slice(0, 2);

          return (
            <div className="space-y-8">
              {/* Featured / Live Spotlight Wide Cards (Reference: Classes top cards) */}
              {spotlightClasses.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-teal-500" /> Featured &amp; Live Now
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {spotlightClasses.map((c) => {
                      const live = isLive(c);
                      const hostObj = typeof c.host_id === 'object' ? c.host_id : null;
                      const hostName = hostObj?.full_name || `${hostObj?.first_name || ''} ${hostObj?.last_name || ''}`.trim() || 'Instructor';
                      const participation = joined[c.id];
                      const isJoined = !!participation && participation.status !== 'left';
                      return (
                        <Card
                          key={`spot-${c.id}`}
                          className="rounded-[22px] border border-slate-200/80 dark:border-border bg-white/95 dark:bg-card shadow-[0_6px_24px_-8px_rgba(15,23,42,0.08)] overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md"
                        >
                          <CardContent className="p-5 sm:p-6 space-y-4">
                            <div className="flex items-start gap-4">
                              <SubjectSquircle subject={c.subject} size="lg" featured={c.is_featured} />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-muted-foreground">
                                    {c.participant_count}/{c.max_participants} Learners · {c.duration_minutes} min
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <StatusIndicatorDot live={live} status={c.status} />
                                    <Badge variant={live ? "destructive" : "secondary"} className="text-[11px]">
                                      {live ? "LIVE" : "Featured"}
                                    </Badge>
                                    <Badge variant="outline" className="text-[11px]">Free</Badge>
                                  </div>
                                </div>
                                <h3 className="text-lg font-bold text-slate-900 dark:text-foreground mt-1 line-clamp-1">
                                  {c.title}
                                </h3>
                                {c.description && (
                                  <p className="text-xs text-muted-foreground line-clamp-2 mt-1 leading-relaxed">
                                    {c.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-border items-center">
                              <SeatCapacityBar current={c.participant_count} max={c.max_participants} subject={c.subject} />
                              <div>
                                <p className="text-[11px] font-medium text-muted-foreground mb-1">Participants</p>
                                <LearnerAvatarStack count={c.participant_count} seedLabel={c.title} />
                              </div>
                              <div className="flex items-center justify-between sm:justify-end gap-2">
                                <div className="min-w-0 text-right hidden sm:block">
                                  <p className="text-[10px] text-muted-foreground">Instructor</p>
                                  <p className="text-xs font-semibold truncate">{hostName}</p>
                                </div>
                                {isJoined ? (
                                  <Link to={`/classroom/${c.id}`}>
                                    <Button size="sm" variant={live ? "destructive" : "default"} className="rounded-xl">
                                      Enter Room
                                    </Button>
                                  </Link>
                                ) : (
                                  <Button size="sm" className="rounded-xl" onClick={() => handleJoinAttempt(c, false)}>
                                    {live ? "Join Live Free" : "Reserve Free"}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-foreground">
                    All Classes ({filteredClassrooms.length})
                  </h2>
                </div>
                <div className={cn(
                  viewMode === 'grid'
                    ? "grid md:grid-cols-2 lg:grid-cols-3 gap-5"
                    : "flex flex-col gap-3.5"
                )}>
                  {filteredClassrooms.map(c => {
                    const live = isLive(c);
                    const participation = joined[c.id];
                    const isJoined = !!participation && participation.status !== 'left';
                    const full = c.participant_count >= c.max_participants;
                    const hostObj = typeof c.host_id === 'object' ? c.host_id : null;
                    const hostIdStr = typeof c.host_id === 'string' ? c.host_id : hostObj?._id || '';
                    const isOwner = Boolean(user && hostIdStr === user.id);
                    const subjStyle = getSubjectStyle(c.subject);

                    return (
                    <Card
                      key={c.id}
                      className={cn(
                        "rounded-[20px] border border-slate-200/80 dark:border-border bg-white/95 dark:bg-card shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] hover:-translate-y-0.5 hover:shadow-md transition-all flex",
                        viewMode === 'list' ? "flex-col lg:flex-row lg:items-center lg:justify-between p-1" : "flex-col"
                      )}
                    >
                      <CardHeader className={cn("pb-3", viewMode === 'list' && "lg:flex-1")}>
                        <div className="flex items-start gap-3">
                          <SubjectSquircle subject={c.subject} size="md" featured={Boolean(c.is_featured)} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                                {c.participant_count}/{c.max_participants} learners · {c.duration_minutes}m
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {c.sessionCategory === 'study_room' && (
                                  <Badge variant="outline" className="text-[10px] border-primary/30 text-primary bg-primary/5 capitalize">
                                    {c.studyRoomType || 'study'} room
                                  </Badge>
                                )}
                                {participation?.status === 'waiting_admission' && (
                                  <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-600 bg-amber-50">
                                    Waiting Room
                                  </Badge>
                                )}
                                <StatusIndicatorDot live={live} status={c.status} />
                                <Badge variant={c.status === 'draft' ? "outline" : (live ? "destructive" : "secondary")} className="text-[10px]" role="status" aria-live="polite">
                                  {live ? "LIVE" : c.status.toUpperCase()}
                                </Badge>
                              </div>
                            </div>
                            <h3 className="font-bold text-[15px] leading-snug text-slate-900 dark:text-foreground line-clamp-2">
                              {c.visibility !== 'invite-only' ? (
                                <Link to={`/class-preview/${c.id}`} className="hover:text-primary transition-colors">
                                  {c.title}
                                </Link>
                              ) : (
                                c.title
                              )}
                            </h3>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                          <Badge variant="secondary" className="whitespace-nowrap text-[11px]">Free</Badge>
                          {c.subject && (
                            <Badge variant="outline" className={cn("w-fit text-[11px] border-0", subjStyle.pastelBg, subjStyle.accentText)}>
                              {c.subject}
                            </Badge>
                          )}
                          {c.language && <Badge variant="outline" className="text-[11px] bg-muted/40">{c.language}</Badge>}
                          {c.is_featured && <Badge className="bg-amber-400 text-slate-950 hover:bg-amber-300 text-[11px]">★ Featured</Badge>}
                          {c.visibility === 'invite-only' && <Badge variant="outline" className="text-[11px]">Private</Badge>}
                          {(c.series_total ?? 1) > 1 && (
                            <Badge variant="outline" className="text-[11px] text-muted-foreground border-primary/20">
                              Series ({c.series_index}/{c.series_total})
                            </Badge>
                          )}
                          {participation?.status === "waitlisted" && <Badge variant="outline" className="text-orange-500 border-orange-500 text-[11px]">Waitlisted</Badge>}
                          {(c.rating_count ?? 0) > 0 && (
                            <span className="ml-auto inline-flex items-center text-xs font-semibold text-amber-500">
                              <Star className="h-3.5 w-3.5 fill-amber-500 mr-1" />
                              {c.rating_avg?.toFixed(1)} ({c.rating_count})
                            </span>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className={cn("space-y-3 text-sm flex-1", viewMode === 'list' && "lg:py-4")}>
                        {c.description && <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{c.description}</p>}

                        <div className="flex items-center justify-between text-xs text-muted-foreground gap-2">
                          <span className="flex items-center gap-1.5 truncate">
                            <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                            {formatToTimezone(c.scheduled_at, undefined, 'en')}
                          </span>
                          <span className="flex items-center gap-1 shrink-0" aria-label={`${c.participant_count} out of ${c.max_participants} participants`} role="status" aria-live="polite">
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            {full ? "Full" : `${Math.max(c.max_participants - c.participant_count, 0)} left`}
                          </span>
                        </div>

                        <div className="rounded-xl bg-slate-50/80 dark:bg-muted/30 border border-slate-100 dark:border-border/60 p-2.5 space-y-2">
                          <SeatCapacityBar current={c.participant_count} max={c.max_participants} subject={c.subject} />
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <LearnerAvatarStack count={c.participant_count} seedLabel={c.title} />
                            <div className="flex items-center gap-1.5 min-w-0">
                              {hostObj?.avatar ? (
                                <img src={hostObj.avatar} alt="host" className="w-5 h-5 rounded-full" />
                              ) : (
                                <div className="w-5 h-5 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">
                                  {(hostObj?.first_name?.[0] || hostObj?.full_name?.[0] || 'H')}
                                </div>
                              )}
                              <span className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                                {hostObj?.full_name || `${hostObj?.first_name || ''} ${hostObj?.last_name || ''}`.trim() || 'Instructor'}
                                {hostObj?.is_verified_host && <CheckCircle2 className="h-3 w-3 text-blue-500 shrink-0" aria-label="Verified Host" />}
                              </span>
                            </div>
                          </div>
                        </div>

                        {c.tags && c.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {c.tags.slice(0, 3).map((tag: string) => (
                              <Badge key={tag} variant="secondary" className="text-[10px] py-0">{tag}</Badge>
                            ))}
                            {c.tags.length > 3 && <Badge variant="secondary" className="text-[10px] py-0">+{c.tags.length - 3}</Badge>}
                          </div>
                        )}

                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {c.visibility !== 'invite-only' && (
                            <Link to={`/class-preview/${c.id}`}>
                              <Button variant="outline" size="sm" className="h-7 rounded-lg text-xs">
                                Preview
                              </Button>
                            </Link>
                          )}
                          {c.visibility !== 'invite-only' && (
                            <Button variant="outline" size="sm" className="h-7 rounded-lg text-xs" onClick={() => handleShare(c)}>
                              <Share2 className="h-3 w-3 mr-1" /> Share
                            </Button>
                          )}
                          {isOwner && c.visibility === 'invite-only' && c.join_code && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 rounded-lg text-xs font-mono"
                              onClick={() => {
                                navigator.clipboard?.writeText(c.join_code!);
                                toast({ title: "Invite code copied", description: c.join_code });
                              }}
                            >
                              Code: {c.join_code}
                            </Button>
                          )}
                          {!isOwner && hostIdStr && (
                            <Button variant="outline" size="sm" className="h-7 rounded-lg text-xs" onClick={() => handleFollow(hostIdStr)}>
                              <UserPlus className="h-3 w-3 mr-1" /> Follow Host
                            </Button>
                          )}
                        </div>
                      </CardContent>

                      <CardFooter className={cn("gap-2 flex-wrap pt-3 border-t border-slate-100 dark:border-border/60", viewMode === 'list' && "lg:w-64 lg:border-t-0 lg:border-l lg:pt-6")}>
                    {isOwner ? (
                      // Host tools
                      <>
                        <Link to={`/classroom/${c.id}`} className="flex-1">
                          <Button variant={live ? "destructive" : "default"} size="sm" className="w-full rounded-xl">
                            <ExternalLink className="h-4 w-4 mr-1" />
                            {live ? "Enter Classroom" : "Enter Room"}
                          </Button>
                        </Link>
                        {c.status === "completed" ? (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => setRecordingDialog(c)}>
                              <PlayCircle className="h-4 w-4 mr-2" /> Add Recording
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setMaterialDialog(c)}>
                              <ExternalLink className="h-4 w-4 mr-2" /> Add Material
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setAnnouncementDialog(c)}>
                              <Bell className="h-4 w-4 mr-2" /> Add Announcement
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button variant="outline" size="sm" onClick={() => setEditDialog(c)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setMaterialDialog(c)} title="Add Material">
                              <ExternalLink className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setAnnouncementDialog(c)} title="Add Announcement">
                              <Bell className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => cancelClassroom(c.id)} className="text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button>
                      </>
                    ) : isJoined ? (
                      // Participant tools
                      <>
                        {participation?.status !== "waitlisted" && (
                          isSafeUrl(c.external_video_url) ? (
                            <a href={c.external_video_url!} target="_blank" rel="noopener noreferrer" className="flex-1" onClick={() => markExternalAttendance(c.id)}>
                              <Button variant={live ? "destructive" : "default"} size="sm" className="w-full rounded-xl">
                                <ExternalLink className="h-4 w-4 mr-1" />
                                {live ? "Join External Live" : "Open Link"}
                              </Button>
                            </a>
                          ) : (
                            <Link to={`/classroom/${c.id}`} className="flex-1">
                              <Button variant={live ? "destructive" : "default"} size="sm" className="w-full rounded-xl">
                                <ExternalLink className="h-4 w-4 mr-1" />
                                {live ? "Enter Classroom" : "Enter Room"}
                              </Button>
                            </Link>
                          )
                        )}
                        {participation?.status === "waitlisted" && (
                          <Button variant="secondary" size="sm" className="flex-1 rounded-xl" disabled>
                            On Waitlist
                          </Button>
                        )}
                        
                        {c.status === "completed" && isSafeUrl(c.recording_url) && (
                          <Button variant="outline" size="sm" onClick={() => safeOpenExternal(c.recording_url, { allowRelative: false })}>
                            <PlayCircle className="h-4 w-4 mr-1" /> Watch
                          </Button>
                        )}
                        {c.status === "completed" && participation?.status === "attending" && (
                          <Button variant="outline" size="sm" onClick={() => setRatingDialog(c)}>
                            <Star className="h-4 w-4 mr-1" /> Rate
                          </Button>
                        )}

                        <Button variant="outline" size="sm" onClick={() => setChatRoom(c)}>
                          <MessageCircle className="h-4 w-4" />
                        </Button>
                        {!live && c.status !== "completed" && (
                           <Button 
                             variant={participation?.reminders_opt_in ? "default" : "outline"} 
                             size="sm" 
                             onClick={() => toggleReminder(c.id)}
                           >
                             {participation?.reminders_opt_in ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                           </Button>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => leave(c.id)}><LogOut className="h-4 w-4" /></Button>
                      </>
                    ) : (
                      <div className="w-full flex flex-col gap-2">
                        <Button 
                          size="sm" 
                          variant={c.participant_count >= c.max_participants ? "secondary" : "default"}
                          className="w-full rounded-xl"
                          disabled={isOffline}
                          onClick={() => handleJoinAttempt(c, false)}
                        >
                          {full ? <><Clock className="h-4 w-4 mr-1" aria-hidden="true" />Join Waitlist (Free)</> : <><CheckCircle2 className="h-4 w-4 mr-1" aria-hidden="true" />Join Free Session</>}
                        </Button>
                        {c.parent_series_id && (
                          <Button 
                            size="sm" 
                            variant="outline"
                            className="w-full rounded-xl border-primary text-primary hover:bg-primary hover:text-white"
                            disabled={isOffline}
                            onClick={() => handleJoinAttempt(c, true)}
                          >
                            <Calendar className="h-4 w-4 mr-1" aria-hidden="true" /> Join Full Series
                          </Button>
                        )}
                      </div>
                    )}
                    
                    {/* Add to Calendar button in a separate row if not live and not completed */}
                    {isJoined && !live && c.status !== "completed" && !isOwner && (
                      <Button variant="outline" size="sm" className="w-full mt-1 rounded-xl" onClick={() => downloadICS(c.title, generateICS(c.title, c.description, c.scheduled_at, c.duration_minutes, `${window.location.origin}/classroom/${c.id}`))}>
                        <Calendar className="h-4 w-4 mr-1" /> Add to Calendar
                      </Button>
                    )}
                      </CardFooter>
                    </Card>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}
        
        {!loading && hasMore && classrooms.length > 0 && (
          <div className="mt-8 flex justify-center">
            <Button variant="outline" onClick={() => loadMore(searchQuery, subjectFilter)}>
              Load More Sessions
            </Button>
          </div>
        )}
      </div>

      <Dialog open={!!chatRoom} onOpenChange={(o) => !o && setChatRoom(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{chatRoom?.title}</DialogTitle>
            <DialogDescription>Real-time classroom chat for joined members.</DialogDescription>
          </DialogHeader>
          {chatRoom && <ClassroomChat classroomId={chatRoom.id} />}
        </DialogContent>
      </Dialog>

      {/* Invite-Only Join Code Modal */}
      <Dialog open={!!inviteDialog} onOpenChange={(o) => !o && setInviteDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Private Classroom Invite Code</DialogTitle>
            <DialogDescription>Enter the invite code shared by the host to join this private session.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              &ldquo;{inviteDialog?.classroom?.title}&rdquo; is invite-only. Enter the code shared by the host to join for free.
            </p>
            <Input
              placeholder="Enter invite code (e.g. A1B2C3D4)"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteDialog(null)}>Cancel</Button>
            <Button
              disabled={!inviteCodeInput.trim()}
              onClick={() => {
                const target = inviteDialog;
                const code = inviteCodeInput.trim();
                setInviteDialog(null);
                handleJoinAttempt(target.classroom, target.joinSeries, code);
              }}
            >
              Verify & Join
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Schedule Conflict Confirmation Modal */}
      <Dialog open={!!conflictWarning} onOpenChange={(o) => !o && setConflictWarning(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Conflict</DialogTitle>
            <DialogDescription>Confirm whether you still want to RSVP during an overlapping session.</DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">{conflictWarning}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setConflictWarning(null); setPendingJoin(null); }}>Cancel</Button>
            <Button onClick={() => {
              const fn = pendingJoin;
              setConflictWarning(null);
              setPendingJoin(null);
              if (fn) fn();
            }}>Join Anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Edit Modal */}
      <Dialog open={!!editDialog} onOpenChange={(o) => !o && setEditDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Classroom</DialogTitle>
            <DialogDescription>Update the title, description, or duration for this session.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Title</Label><Input value={editDialog?.title || ""} onChange={e => setEditDialog({ ...editDialog, title: e.target.value })} /></div>
            <div><Label>Description</Label><Textarea value={editDialog?.description || ""} onChange={e => setEditDialog({ ...editDialog, description: e.target.value })} /></div>
            <div><Label>Duration (min)</Label><Input type="number" value={editDialog?.duration_minutes || 60} onChange={e => setEditDialog({ ...editDialog, duration_minutes: +e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(null)}>Cancel</Button>
            <Button onClick={() => {
              editClassroom(editDialog.id, { title: editDialog.title, description: editDialog.description, duration_minutes: editDialog.duration_minutes });
              setEditDialog(null);
            }}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recording Modal */}
      <Dialog open={!!recordingDialog} onOpenChange={(o) => !o && setRecordingDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Session Recording</DialogTitle>
            <DialogDescription>Attach an external recording URL for participants to replay.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label>Recording URL (YouTube, Vimeo, etc.)</Label>
            <Input 
              value={recordingDialog?.recording_url || ""} 
              onChange={e => setRecordingDialog({ ...recordingDialog, recording_url: e.target.value })} 
              placeholder="https://..." 
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordingDialog(null)}>Cancel</Button>
            <Button onClick={() => {
              addRecording(recordingDialog.id, recordingDialog.recording_url);
              setRecordingDialog(null);
            }}>Save Link</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rating Modal */}
      <Dialog open={!!ratingDialog} onOpenChange={(o) => !o && setRatingDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rate this Session</DialogTitle>
            <DialogDescription>Share your rating and optional technical feedback.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Rating (1-5)</Label>
              <div className="flex gap-2 mt-2">
                {[1, 2, 3, 4, 5].map(star => (
                  <Button 
                    key={star} 
                    variant="ghost" 
                    size="sm" 
                    className="p-1 h-auto" 
                    onClick={() => setRatingForm({ ...ratingForm, rating: star })}
                  >
                    <Star className={`h-8 w-8 ${ratingForm.rating >= star ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground'}`} />
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label>Feedback (Optional)</Label>
              <Textarea 
                placeholder="What did you think of this class?"
                value={ratingForm.feedback}
                onChange={(e) => setRatingForm({ ...ratingForm, feedback: e.target.value })}
              />
            </div>
            <div className="pt-2 border-t mt-2">
              <div className="flex items-center gap-2">
                <input 
                  type="checkbox" 
                  id="tech_issue" 
                  checked={ratingForm.technical_issue} 
                  onChange={(e) => setRatingForm({ ...ratingForm, technical_issue: e.target.checked })}
                  className="h-4 w-4"
                />
                <Label htmlFor="tech_issue" className="text-destructive font-semibold">I experienced a technical issue</Label>
              </div>
              {ratingForm.technical_issue && (
                <div className="mt-2">
                  <Textarea 
                    placeholder="Please describe the issue (audio, video, disconnects, etc.)"
                    value={ratingForm.technical_issue_details}
                    onChange={(e) => setRatingForm({ ...ratingForm, technical_issue_details: e.target.value })}
                  />
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRatingDialog(null)}>Cancel</Button>
            <Button onClick={() => {
              submitRating(ratingDialog.id, ratingForm.rating, ratingForm.feedback, ratingForm.technical_issue, ratingForm.technical_issue_details);
              setRatingDialog(null);
              setRatingForm({ rating: 5, feedback: "", technical_issue: false, technical_issue_details: "" });
            }}>Submit Feedback</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Material Modal */}
      <Dialog open={!!materialDialog} onOpenChange={(o) => !o && setMaterialDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Class Material</DialogTitle>
            <DialogDescription>Share slides, notes, or reading links with enrolled learners.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Material Title</Label>
              <Input placeholder="e.g. Lecture Slides" value={materialForm.title} onChange={e => setMaterialForm({ ...materialForm, title: e.target.value })} />
            </div>
            <div>
              <Label>URL</Label>
              <Input placeholder="https://..." value={materialForm.url} onChange={e => setMaterialForm({ ...materialForm, url: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMaterialDialog(null)}>Cancel</Button>
            <Button onClick={() => {
              addMaterial(materialDialog.id, materialForm.title, materialForm.url);
              setMaterialDialog(null);
              setMaterialForm({ title: '', url: '' });
            }}>Add Material</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Announcement Modal */}
      <Dialog open={!!announcementDialog} onOpenChange={(o) => !o && setAnnouncementDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Announcement</DialogTitle>
            <DialogDescription>Broadcast a notice to all registered classroom participants.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Announcement Message</Label>
              <Textarea 
                placeholder="Important updates for the class..."
                value={announcementForm.message} 
                onChange={e => setAnnouncementForm({ ...announcementForm, message: e.target.value })} 
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnnouncementDialog(null)}>Cancel</Button>
            <Button onClick={() => {
              addAnnouncement(announcementDialog.id, announcementForm.message);
              setAnnouncementDialog(null);
              setAnnouncementForm({ message: '' });
            }}>Send</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Join by Code Modal */}
      <Dialog open={codeModal} onOpenChange={setCodeModal}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Join with Session Code</DialogTitle>
            <DialogDescription>Enter the 8-character classroom or study room code shared by the host.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Input
              placeholder="e.g. A1B2C3D4"
              value={joinCodeEntry}
              onChange={(e) => setJoinCodeEntry(e.target.value.toUpperCase())}
              className="font-mono uppercase tracking-widest text-center text-base"
              maxLength={16}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCodeModal(false)}>Cancel</Button>
            <Button onClick={handleSubmitJoinByCode}>Enter Session</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Open Instant Study Room Modal (Available to all students) */}
      <Dialog open={studyRoomModal} onOpenChange={setStudyRoomModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Open a Live Study Room</DialogTitle>
            <DialogDescription>Start a free peer study space with shared timer, notes, and whiteboard.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <Label>Topic / Focus Goal</Label>
              <Input
                placeholder="e.g. Operating Systems Midterm Prep"
                value={studyRoomForm.title}
                onChange={(e) => setStudyRoomForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Room Style</Label>
                <Select
                  value={studyRoomForm.studyRoomType}
                  onValueChange={(v: any) => setStudyRoomForm((f) => ({ ...f, studyRoomType: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="group">Group Study</SelectItem>
                    <SelectItem value="silent">Silent Pomodoro</SelectItem>
                    <SelectItem value="discussion">Topic Discussion</SelectItem>
                    <SelectItem value="subject">Subject Lounge</SelectItem>
                    <SelectItem value="exam_prep">Exam Prep Sprint</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Visibility</Label>
                <Select
                  value={studyRoomForm.visibility}
                  onValueChange={(v: any) => setStudyRoomForm((f) => ({ ...f, visibility: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">Public</SelectItem>
                    <SelectItem value="unlisted">Link Only</SelectItem>
                    <SelectItem value="invite-only">Invite Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Seats (2-24)</Label>
                <Input
                  type="number"
                  min={2}
                  max={24}
                  value={studyRoomForm.max_participants}
                  onChange={(e) => setStudyRoomForm((f) => ({ ...f, max_participants: Number(e.target.value) || 8 }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Focus Timer (mins)</Label>
                <Input
                  type="number"
                  min={5}
                  max={180}
                  value={studyRoomForm.timerMinutes}
                  onChange={(e) => setStudyRoomForm((f) => ({ ...f, timerMinutes: Number(e.target.value) || 25 }))}
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <Label className="text-xs text-muted-foreground">Require waiting room admission</Label>
              <Switch
                checked={studyRoomForm.waitingRoomEnabled}
                onCheckedChange={(v) => setStudyRoomForm((f) => ({ ...f, waitingRoomEnabled: v }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStudyRoomModal(false)}>Cancel</Button>
            <Button onClick={handleOpenStudyRoom}>Launch Study Room</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History Modal */}
      {historyDialog && (
        <Dialog open={historyDialog} onOpenChange={setHistoryDialog}>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>My Class History</DialogTitle>
              <DialogDescription>Completed sessions you attended or hosted, with recap and certificate downloads.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {historyData.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No past classes found.</p>
              ) : (
                historyData.map((c: any) => (
                  <Card key={c.id || c._id} className="p-4 flex flex-col md:flex-row gap-4 justify-between items-center bg-card border">
                    <div>
                      <h4 className="font-bold">{c.title}</h4>
                      <div className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                        <Calendar className="h-4 w-4" /> 
                        {formatToTimezone(c.scheduled_at, undefined, 'en')}
                      </div>
                      {(c.host_id?._id === user?.id || c.host_id === user?.id) && <Badge variant="outline" className="mt-2">Hosted by me</Badge>}
                    </div>
                    <div className="flex gap-2">
                      <Link to={`/classroom/${c.id || c._id}/recap`}>
                        <Button variant="secondary" size="sm">View Recap</Button>
                      </Link>
                      <Button variant="outline" size="sm" onClick={() => downloadCertificate(c.id || c._id)}>
                        Download Certificate
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default VirtualClassroom;
