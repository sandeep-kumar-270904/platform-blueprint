import { useState, useEffect } from "react";
import { Header } from "@/components/layout/Header";
import { useAuth } from "@/hooks/useAuth";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Loader2, Plus, Calendar as CalendarIcon, Users, Trash2, Edit2, Video, Star, Clock, Sparkles } from "lucide-react";
import { useVirtualClassroom } from "@/hooks/useVirtualClassroom";
import {
  SubjectSquircle,
  SeatCapacityBar,
  LearnerAvatarStack,
  StatusIndicatorDot,
} from "@/components/virtual-classroom/classroomTheme";

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const getStoredToken = () => (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function' ? localStorage.getItem('token') : null);

export default function HostDashboard() {
  const { user } = useAuth();
  const { create, editClassroom, cancelClassroom, addRecording } = useVirtualClassroom();
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [openTemplate, setOpenTemplate] = useState(false);
  const [createDialog, setCreateDialog] = useState(false);
  const [form, setForm] = useState<any>({ title: "", duration_minutes: 60, max_participants: 50, visibility: "public", type: "interactive", external_video_url: "" });
  
  // Bulk schedule state
  const [scheduleModalOpen, setScheduleModalOpen] = useState<string | null>(null);
  const [bulkConfig, setBulkConfig] = useState({ instances: 4, intervalDays: 7, startDate: new Date().toISOString().split('T')[0] });

  // Host Action Dialogs
  const [editDialog, setEditDialog] = useState<any>(null);
  const [conflictWarning, setConflictWarning] = useState<any>(null);
  const [pendingClassAction, setPendingClassAction] = useState<(() => Promise<void>) | null>(null);
  const [groupEnrollDialog, setGroupEnrollDialog] = useState<any>(null);
  const [groupName, setGroupName] = useState("");
  const [groupEmails, setGroupEmails] = useState("");
  const [bulkMessageDialog, setBulkMessageDialog] = useState<any>(null);
  const [bulkMessage, setBulkMessage] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [recordingDialog, setRecordingDialog] = useState<any>(null);
  const [feedbackDialog, setFeedbackDialog] = useState<any>(null);
  const [verifyDialog, setVerifyDialog] = useState(false);
  const [verifyProof, setVerifyProof] = useState("");
  
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [replyText, setReplyText] = useState<{ [key: string]: string }>({});

  const handleReplyFeedback = async (participantId: string) => {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/${feedbackDialog._id}/feedback/${participantId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}) },
        credentials: 'include',
        body: JSON.stringify({ response: replyText[participantId] })
      });
      if (!res.ok) throw new Error("Failed to reply");
      toast({ title: "Reply posted", description: "Your response has been published." });
      
      setFeedbacks(prev => prev.map(f => f._id === participantId ? { ...f, host_response: replyText[participantId] } : f));
      setReplyText(prev => ({ ...prev, [participantId]: "" }));
    } catch (e: any) {
      toast({ title: "Reply failed", description: e.message, variant: "destructive" });
    }
  };


  
  const handleVerifyHost = async () => {
    if (!verifyProof.trim()) {
      toast({ title: "Proof required", description: "Please provide a LinkedIn URL or portfolio link.", variant: "destructive" });
      return;
    }
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/verify-host`, {
        method: 'POST',
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ proof: verifyProof })
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Verification failed");
      }
      toast({ title: "Request Submitted", description: "Your verification request is now pending admin approval." });
      setVerifyDialog(false);
      window.location.reload();
    } catch (e: any) {
      toast({ title: "Verification failed", description: e.message, variant: "destructive" });
    }
  };

  const fetchHostData = async () => {
    try {
      const token = getStoredToken();
      const authHeaders: Record<string, string> = token ? { 'Authorization': `Bearer ${token}` } : {};
      const [sessRes, tempRes, analyticsRes] = await Promise.all([
        fetch(`${API_URL}/api/classrooms/host`, { headers: authHeaders, credentials: 'include' }),
        fetch(`${API_URL}/api/classrooms/templates`, { headers: authHeaders, credentials: 'include' }),
        fetch(`${API_URL}/api/classrooms/host/analytics`, { headers: authHeaders, credentials: 'include' })
      ]);

      if (sessRes.ok) {
        const rawSessions = await sessRes.json();
        setSessions(Array.isArray(rawSessions) ? rawSessions.map((s: any) => ({ ...s, id: s._id || s.id })) : []);
      }
      if (tempRes.ok) {
        const rawTemplates = await tempRes.json();
        setTemplates(Array.isArray(rawTemplates) ? rawTemplates.map((t: any) => ({ ...t, id: t._id || t.id })) : []);
      }
      if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchHostData();
  }, [user?.id]);

  const saveAsTemplate = async (classroomId: string) => {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/save-template`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to save template');
      toast({ title: "Template saved successfully" });
      fetchHostData();
    } catch {
      toast({ title: "Error", description: "Failed to save template", variant: "destructive" });
    }
  };

  const handleGroupEnroll = async () => {
    if (!groupName || !groupEmails || !groupEnrollDialog) return;
    setActionLoading(true);
    try {
      const token = getStoredToken();
      const emails = groupEmails.split(',').map(e => e.trim()).filter(Boolean);
      const res = await fetch(`${API_URL}/api/classrooms/${groupEnrollDialog._id || groupEnrollDialog.id}/group-enroll`, {
        method: 'POST',
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ group_name: groupName, emails })
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: "Success", description: `Enrolled ${data.enrolledCount || 0} members for ${groupName}` });
        setGroupEnrollDialog(null);
        setGroupName("");
        setGroupEmails("");
        fetchHostData();
      } else {
        toast({ title: "Error", description: data.message || "Failed to enroll group", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Server error", variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkMessage = async () => {
    if (!bulkMessage || !bulkMessageDialog) return;
    setActionLoading(true);
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/${bulkMessageDialog._id || bulkMessageDialog.id}/bulk-message`, {
        method: 'POST',
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message: bulkMessage })
      });
      if (res.ok) {
        toast({ title: "Message Sent", description: "All participants have been notified." });
        setBulkMessageDialog(null);
        setBulkMessage("");
      } else {
        toast({ title: "Error", description: "Failed to send message", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Server error", variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  const downloadRoster = async (c: any) => {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/${c._id || c.id}/export-roster`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${String(c.title || 'classroom').replace(/[^a-zA-Z0-9_-]+/g, '_')}_roster.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast({ title: "Export failed", variant: "destructive" });
    }
  };

  const handleCreate = async () => {
    try {
      const token = getStoredToken();
      const confRes = await fetch(`${API_URL}/api/classrooms/check-conflict`, {
        method: 'POST',
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ scheduled_at: form.scheduled_at, duration_minutes: form.duration_minutes, role: 'host' })
      });
      if (confRes.ok) {
        const confData = await confRes.json();
        if (confData.conflict) {
          setConflictWarning(`You are already hosting "${confData.conflicting_class}" at this time. Are you sure you want to schedule this?`);
          setPendingClassAction(() => async () => {
            await handleAction(() => create(form));
            setCreateDialog(false);
          });
          return;
        }
      }

      await handleAction(() => create(form));
      setCreateDialog(false);
    } catch {}
  };

  const handleAction = async (action: () => Promise<unknown>) => {
    await action();
    fetchHostData();
  };

  const handleFetchFeedback = async (id: string) => {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/${id}/feedback`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        credentials: 'include'
      });
      if (res.ok) setFeedbacks(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateTemplate = async () => {
    if (!user) return toast({ title: "Sign in required", description: "You must be logged in", variant: "destructive" });
    if (!form.title) return toast({ title: "Title required", description: "Template title is required", variant: "destructive" });

    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/templates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify(form)
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || 'Failed to create template');
      }

      const data = await res.json();
      toast({ title: "Template saved!" });
      setTemplates([{ ...data, id: data._id || data.id }, ...templates]);
      setOpenTemplate(false);
      setForm({ title: "", duration_minutes: 60, max_participants: 50, visibility: "public", type: "interactive", external_video_url: "" });
    } catch (error: any) {
      toast({ title: "Failed to create template", description: error.message, variant: "destructive" });
    }
  };

  const handleBulkSchedule = async (templateId: string) => {
    if (!user) return;
    const template = templates.find(t => (t.id || t._id) === templateId);
    if (!template) return;

    const newSessions = [];
    const currentDate = new Date(bulkConfig.startDate);

    for (let i = 0; i < bulkConfig.instances; i++) {
      newSessions.push({
        title: `${template.title} (Session ${i + 1})`,
        subject: template.subject,
        description: template.description,
        duration_minutes: template.duration_minutes,
        max_participants: template.max_participants,
        visibility: template.visibility,
        type: template.type,
        scheduled_at: currentDate.toISOString()
      });
      currentDate.setDate(currentDate.getDate() + bulkConfig.intervalDays);
    }

    try {
      const token = getStoredToken();
      const res = await fetch(`${API_URL}/api/classrooms/bulk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({ sessions: newSessions })
      });
      
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || 'Failed to bulk schedule');
      }
      
      toast({ title: "Bulk scheduling complete!", description: `Created ${bulkConfig.instances} sessions.` });
      setScheduleModalOpen(null);
      await fetchHostData();
    } catch (error: any) {
      toast({ title: "Failed to bulk schedule", description: error.message, variant: "destructive" });
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center">
      <Loader2 className="animate-spin h-8 w-8 text-primary" aria-label="Loading dashboard..." />
      <span className="sr-only">Loading dashboard</span>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 max-w-7xl space-y-6">
        
        <div className="rounded-[24px] border border-slate-200/80 dark:border-border bg-white/95 dark:bg-card p-5 sm:p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Instructor Studio
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Host Dashboard</h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Manage your free live cohorts, recurring templates, and session analytics.
                </p>
              </div>
            </div>
            {(user?.is_verified_host || user?.role === 'admin') && (
              <Button onClick={() => setCreateDialog(true)} className="rounded-xl">
                <Plus className="h-4 w-4 mr-2" /> Schedule Free Session
              </Button>
            )}
          </div>

          {analytics && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100 dark:border-border">
              <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 px-4 py-3 flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-white dark:bg-card text-indigo-600 flex items-center justify-center shadow-xs shrink-0">
                  <Video className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Total Sessions</p>
                  <p className="text-lg font-bold tabular-nums">{analytics.totalSessions || 0}</p>
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 px-4 py-3 flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-white dark:bg-card text-emerald-600 flex items-center justify-center shadow-xs shrink-0">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Total Attendees</p>
                  <p className="text-lg font-bold tabular-nums">{analytics.totalAttendees || 0}</p>
                </div>
              </div>
              <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 px-4 py-3 flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-white dark:bg-card text-amber-600 flex items-center justify-center shadow-xs shrink-0">
                  <Star className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Avg Rating</p>
                  <p className="text-lg font-bold tabular-nums">{analytics.avgRating || '—'}</p>
                </div>
              </div>
              <div className="rounded-2xl bg-sky-50/70 dark:bg-sky-500/10 border border-sky-100 dark:border-sky-500/20 px-4 py-3 flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-white dark:bg-card text-sky-600 flex items-center justify-center shadow-xs shrink-0">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">Avg Duration</p>
                  <p className="text-lg font-bold tabular-nums">{analytics.avgDuration || 0}m</p>
                </div>
              </div>
            </div>
          )}
        </div>
        
        {user && !user.is_verified_host && user.role !== 'admin' && (
          <div className="bg-amber-100 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 p-4 rounded-lg mb-6 flex items-start sm:items-center justify-between flex-col sm:flex-row gap-4">
            <div>
              <h3 className="font-semibold text-amber-900 dark:text-amber-200">Host Verification Required</h3>
              <p className="text-sm text-amber-800 dark:text-amber-300">
                To maintain quality, hosts must be verified before creating classes and series.
              </p>
            </div>
            {user.host_verification_status === 'pending' ? (
              <span className="shrink-0 bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2 rounded-md font-medium text-sm">
                Verification Pending
              </span>
            ) : (
              <Dialog open={verifyDialog} onOpenChange={setVerifyDialog}>
                <DialogTrigger asChild>
                  <Button className="shrink-0 bg-amber-600 hover:bg-amber-700 text-white">
                    Request Verification
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Host Verification Request</DialogTitle>
                    <DialogDescription>Submit a public profile or portfolio URL for admin approval.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <p className="text-sm text-muted-foreground">
                      Please provide a link to your LinkedIn profile or portfolio to verify your credentials.
                    </p>
                    <div className="space-y-2">
                      <Label htmlFor="proof">Verification Proof</Label>
                      <Input
                        id="proof"
                        placeholder="https://linkedin.com/in/..."
                        value={verifyProof}
                        onChange={(e) => setVerifyProof(e.target.value)}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setVerifyDialog(false)}>Cancel</Button>
                    <Button onClick={handleVerifyHost}>Submit Request</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
        )}

        
        <Tabs defaultValue="upcoming">
          <TabsList className="mb-6">
            <TabsTrigger value="upcoming">All Sessions</TabsTrigger>
            <TabsTrigger value="templates">Templates & Bulk</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="upcoming">
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {sessions.map(s => {
                const start = new Date(s.scheduled_at).getTime();
                const end = start + s.duration_minutes * 60000;
                const now = Date.now();
                const isLive = s.status !== 'completed' && s.status !== 'cancelled' && now >= start && now <= end;
                const isEnded = s.status === 'completed' || now > end;
                const sId = s.id || s._id;

                return (
                  <Card key={sId} className={`rounded-[20px] border border-slate-200/80 dark:border-border bg-white/95 dark:bg-card shadow-xs hover:shadow-md transition-all flex flex-col ${s.status === 'cancelled' ? 'opacity-55' : ''}`}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start gap-3">
                        <SubjectSquircle subject={s.subject} size="md" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {s.participant_count}/{s.max_participants} learners
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <StatusIndicatorDot live={isLive} status={s.status} />
                              {s.status === 'cancelled' ? (
                                <span className="bg-red-500/10 text-red-700 dark:text-red-400 text-[10px] px-2 py-0.5 rounded-full font-semibold">Cancelled</span>
                              ) : isLive ? (
                                <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-semibold animate-pulse">LIVE</span>
                              ) : isEnded ? (
                                <span className="bg-slate-500/10 text-slate-700 dark:text-slate-400 text-[10px] px-2 py-0.5 rounded-full font-semibold">Ended</span>
                              ) : (
                                <span className="bg-sky-500/10 text-sky-700 dark:text-sky-400 text-[10px] px-2 py-0.5 rounded-full font-semibold">Upcoming</span>
                              )}
                            </div>
                          </div>
                          <h3 className="font-bold text-[15px] leading-snug line-clamp-2">{s.title}</h3>
                          {s.visibility === 'invite-only' && s.join_code && (
                            <span className="inline-block text-[11px] font-mono bg-muted px-2 py-0.5 rounded mt-1">
                              Code: {s.join_code}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-2.5">
                        <CalendarIcon className="h-3.5 w-3.5 text-primary shrink-0" /> {new Date(s.scheduled_at).toLocaleString()}
                      </div>
                      <div className="mt-2.5 rounded-xl bg-slate-50/80 dark:bg-muted/30 border border-slate-100 dark:border-border/60 p-2.5 space-y-2">
                        <SeatCapacityBar current={s.participant_count} max={s.max_participants} subject={s.subject} compact />
                        <div className="flex items-center justify-between gap-2">
                          <LearnerAvatarStack count={s.participant_count} seedLabel={s.title} />
                          <span className="text-[11px] text-muted-foreground tabular-nums">{s.duration_minutes}m · Free</span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="mt-auto">
                      <div className="grid grid-cols-2 gap-2 mt-4">
                        {s.status !== 'cancelled' && !isEnded && (
                          <Button size="sm" variant="default" onClick={() => { window.location.href = `/classroom/${sId}`; }}>
                            <Video className="h-3 w-3 mr-1" /> Enter Room
                          </Button>
                        )}
                        {s.status !== 'cancelled' && isEnded && (
                          <Button size="sm" variant="default" onClick={() => { window.location.href = `/classroom/${sId}/recap`; }}>
                            Recap
                          </Button>
                        )}
                        {s.status !== 'cancelled' && !isEnded && (
                          <Button size="sm" variant="outline" aria-label={`Edit ${s.title}`} className="focus:ring-2 focus:ring-primary" onClick={() => setEditDialog({ ...s, id: sId })}><Edit2 className="h-3 w-3 mr-1" aria-hidden="true"/> Edit</Button>
                        )}
                        {s.status !== 'cancelled' && (
                          <Button size="sm" variant="outline" aria-label={`Recording for ${s.title}`} className="focus:ring-2 focus:ring-primary" onClick={() => setRecordingDialog({ ...s, id: sId })}><Video className="h-3 w-3 mr-1" aria-hidden="true"/> Recording</Button>
                        )}
                        {s.status !== 'cancelled' && !isEnded && (
                          <Button size="sm" variant="outline" onClick={() => setGroupEnrollDialog({ ...s, _id: sId })}>
                            Group Enroll
                          </Button>
                        )}
                        {s.status !== 'cancelled' && !isEnded && (
                          <Button size="sm" variant="outline" onClick={() => setBulkMessageDialog({ ...s, _id: sId })}>
                            Announce
                          </Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => downloadRoster({ ...s, _id: sId })}>
                          Export CSV
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => saveAsTemplate(sId)}>
                          Save Template
                        </Button>
                        {s.status !== 'cancelled' && isEnded && (
                          <Button size="sm" variant="outline" aria-label={`Ratings for ${s.title}`} className="focus:ring-2 focus:ring-primary" onClick={() => { setFeedbackDialog({ ...s, _id: sId }); handleFetchFeedback(sId); }}><Star className="h-3 w-3 mr-1" aria-hidden="true"/> Ratings</Button>
                        )}
                        {s.status !== 'cancelled' && !isEnded && (
                          <Button size="sm" variant="outline" aria-label={`Cancel ${s.title}`} onClick={() => handleAction(() => cancelClassroom(sId))} className="text-destructive hover:bg-destructive/10 focus:ring-2 focus:ring-destructive"><Trash2 className="h-3 w-3 mr-1" aria-hidden="true"/> Cancel</Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              {sessions.length === 0 && (
                <p className="text-muted-foreground">No sessions created yet.</p>
              )}
            </div>
          </TabsContent>

          <TabsContent value="templates">
            <div className="mb-4 flex justify-between items-center">
              <h2 className="text-xl font-semibold">Your Templates</h2>
              <Dialog open={openTemplate} onOpenChange={setOpenTemplate}>
                <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> New Template</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create Session Template</DialogTitle>
                    <DialogDescription>Save a reusable classroom setup for recurring workshops.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    <Label htmlFor="title-pattern">Title Pattern</Label><Input id="title-pattern" value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="e.g. Weekly Math Prep" />
                    <Label htmlFor="duration-min">Duration (min)</Label><Input id="duration-min" type="number" value={form.duration_minutes} onChange={e => setForm({...form, duration_minutes: +e.target.value})} />
                  </div>
                  <DialogFooter><Button onClick={handleCreateTemplate}>Save Template</Button></DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
            
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {templates.map(t => (
                <Card key={t.id}>
                  <CardHeader className="pb-2">
                    <h3 className="font-bold">{t.title}</h3>
                    <p className="text-xs text-muted-foreground">{t.duration_minutes} min • {t.max_participants} max</p>
                  </CardHeader>
                  <CardContent>
                    <Dialog open={scheduleModalOpen === t.id} onOpenChange={(o) => setScheduleModalOpen(o ? t.id : null)}>
                      <DialogTrigger asChild>
                        <Button className="w-full mt-2" variant="secondary" disabled={!user?.is_verified_host && user?.role !== 'admin'}>
                          <CalendarIcon className="h-4 w-4 mr-2" /> Bulk Schedule
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Bulk Schedule: {t.title}</DialogTitle>
                          <DialogDescription>Generate multiple scheduled classroom sessions from this template.</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-3 py-4">
                          <div>
                            <Label htmlFor="start-date-time-first-session">Start Date/Time (First Session)</Label><Input id="start-date-time-first-session" type="datetime-local" onChange={e => setBulkConfig({...bulkConfig, startDate: new Date(e.target.value).toISOString()})} />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label htmlFor="number-of-sessions">Number of Sessions</Label><Input id="number-of-sessions" type="number" value={bulkConfig.instances} onChange={e => setBulkConfig({...bulkConfig, instances: +e.target.value})} />
                            </div>
                            <div>
                              <Label htmlFor="interval-days">Interval (Days)</Label><Input id="interval-days" type="number" value={bulkConfig.intervalDays} onChange={e => setBulkConfig({...bulkConfig, intervalDays: +e.target.value})} />
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground mt-2">
                            This will create {bulkConfig.instances} sessions, one every {bulkConfig.intervalDays} days starting on the selected date.
                          </p>
                        </div>
                        <DialogFooter><Button onClick={() => handleBulkSchedule(t.id)}>Generate Schedule</Button></DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </CardContent>
                </Card>
              ))}
              {templates.length === 0 && <p className="text-muted-foreground">No templates saved.</p>}
            </div>
          </TabsContent>

          <TabsContent value="analytics">
            {analytics ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Sessions</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-bold">{analytics.totalSessions}</div></CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Attendees</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-bold">{analytics.totalAttendees}</div></CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Avg Rating</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-bold flex items-center"><Star className="h-6 w-6 text-amber-500 fill-amber-500 mr-2" aria-hidden="true"/> {analytics.avgRating}</div></CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Avg Duration</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-bold flex items-center"><Clock className="h-6 w-6 text-primary mr-2" aria-hidden="true"/> {analytics.avgDuration || 0}m</div></CardContent>
                  </Card>
                </div>
                
                <h3 className="text-xl font-bold mt-8 mb-4">Class-by-Class Analytics</h3>
                <div className="overflow-x-auto border rounded-md bg-card">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-muted-foreground bg-muted/50 border-b uppercase">
                      <tr>
                        <th className="px-4 py-3">Class Title</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-center">Total Joins</th>
                        <th className="px-4 py-3 text-center">Waitlist</th>
                        <th className="px-4 py-3 text-center">Attendance %</th>
                        <th className="px-4 py-3 text-center">Rating</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {analytics.classMetrics && analytics.classMetrics.map((cm: any) => (
                        <tr key={cm.id} className="hover:bg-muted/50">
                          <td className="px-4 py-3 font-medium">{cm.title}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{new Date(cm.scheduled_at).toLocaleDateString()}</td>
                          <td className="px-4 py-3 text-center">{cm.totalJoins} / {cm.capacity}</td>
                          <td className="px-4 py-3 text-center">{cm.waitlistSize > 0 ? <span className="text-amber-500 font-bold">{cm.waitlistSize}</span> : 0}</td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              {cm.completionRate}%
                              <div className="w-16 h-2 bg-muted rounded overflow-hidden">
                                <div className="h-full bg-primary" style={{ width: `${cm.completionRate}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center font-medium flex items-center justify-center">
                            {cm.averageRating > 0 ? (
                              <><Star className="h-3 w-3 fill-amber-500 text-amber-500 mr-1" aria-hidden="true"/> {cm.averageRating.toFixed(1)}</>
                            ) : (
                              <span className="text-muted-foreground text-xs">N/A</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {(!analytics.classMetrics || analytics.classMetrics.length === 0) && (
                        <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No class analytics available.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="text-center py-12"><Loader2 className="animate-spin mx-auto h-8 w-8 text-muted-foreground" aria-label="Loading analytics..." /></div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Host Action Dialogs */}
      <Dialog open={!!editDialog} onOpenChange={(o) => !o && setEditDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Classroom</DialogTitle>
            <DialogDescription>Modify details for this scheduled classroom.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Title</Label><Input value={editDialog?.title || ""} onChange={e => setEditDialog({ ...editDialog, title: e.target.value })} /></div>
            <div><Label>Description</Label><Textarea value={editDialog?.description || ""} onChange={e => setEditDialog({ ...editDialog, description: e.target.value })} /></div>
            <div><Label>Duration (min)</Label><Input type="number" value={editDialog?.duration_minutes || 60} onChange={e => setEditDialog({ ...editDialog, duration_minutes: +e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(null)}>Cancel</Button>
            <Button onClick={() => {
              handleAction(() => editClassroom(editDialog.id, { title: editDialog.title, description: editDialog.description, duration_minutes: editDialog.duration_minutes }));
              setEditDialog(null);
            }}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!recordingDialog} onOpenChange={(o) => !o && setRecordingDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Session Recording</DialogTitle>
            <DialogDescription>Attach a playback link for this classroom.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label>Recording URL</Label>
            <Input 
              value={recordingDialog?.recording_url || ""} 
              onChange={e => setRecordingDialog({ ...recordingDialog, recording_url: e.target.value })} 
              placeholder="https://..." 
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordingDialog(null)}>Cancel</Button>
            <Button onClick={() => {
              handleAction(() => addRecording(recordingDialog.id, recordingDialog.recording_url));
              setRecordingDialog(null);
            }}>Save Link</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!feedbackDialog} onOpenChange={(o) => !o && setFeedbackDialog(null)}>
        <DialogContent className="max-w-xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ratings & Feedback for {feedbackDialog?.title}</DialogTitle>
            <DialogDescription>Review participant ratings and post host responses.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {feedbacks.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">No feedback submitted yet.</p>
            ) : (
              feedbacks.map((f, i) => (
                <div key={i} className="border rounded p-3 text-sm space-y-2">
                  <div className="flex justify-between items-start">
                    <span className="font-semibold">{f.user_id?.name || 'Anonymous'}</span>
                    <span className="flex items-center text-amber-500"><Star className="h-3 w-3 fill-amber-500 mr-1"/> {f.rating}</span>
                  </div>
                  
                  {f.feedback && <p className="text-muted-foreground">{f.feedback}</p>}
                  
                  {f.host_response ? (
                    <div className="mt-2 pl-3 border-l-2 border-primary/50 text-xs">
                      <p className="font-semibold text-primary/80">Your Response:</p>
                      <p>{f.host_response}</p>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <Textarea 
                        placeholder="Publicly reply to this feedback..." 
                        className="text-xs min-h-[60px]"
                        value={replyText[f._id] || ""}
                        onChange={(e) => setReplyText(prev => ({ ...prev, [f._id]: e.target.value }))}
                      />
                      <div className="flex justify-end">
                        <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => handleReplyFeedback(f._id)}>Post Reply</Button>
                      </div>
                    </div>
                  )}

                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Schedule Free Session Modal */}
      <Dialog open={createDialog} onOpenChange={setCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Free Session</DialogTitle>
            <DialogDescription>Publish a free live session for students on StudentHub.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div><Label>Title</Label><Input value={form.title || ""} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. DSA Mock Review" /></div>
            <div><Label>Subject</Label><Input value={form.subject || ""} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="Technology" /></div>
            <div><Label>Scheduled At</Label><Input type="datetime-local" onChange={e => e.target.value && setForm({ ...form, scheduled_at: new Date(e.target.value).toISOString() })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Duration (min)</Label><Input type="number" value={form.duration_minutes} onChange={e => setForm({ ...form, duration_minutes: +e.target.value })} /></div>
              <div><Label>Max Participants</Label><Input type="number" value={form.max_participants} onChange={e => setForm({ ...form, max_participants: +e.target.value })} /></div>
            </div>
            <div><Label>Description</Label><Textarea value={form.description || ""} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialog(false)}>Cancel</Button>
            <Button onClick={handleCreate}>Publish Session</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Group Enroll Modal */}
      <Dialog open={!!groupEnrollDialog} onOpenChange={(o) => !o && setGroupEnrollDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cohort Enrollment: {groupEnrollDialog?.title}</DialogTitle>
            <DialogDescription>Enroll registered student emails together under a cohort label.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div><Label>Group / Cohort Name</Label><Input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="e.g. CS 2026 Section A" /></div>
            <div><Label>Registered Student Emails (comma-separated)</Label><Textarea value={groupEmails} onChange={e => setGroupEmails(e.target.value)} placeholder="a@edu.org, b@edu.org" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGroupEnrollDialog(null)}>Cancel</Button>
            <Button disabled={actionLoading || !groupName.trim() || !groupEmails.trim()} onClick={handleGroupEnroll}>
              {actionLoading ? "Enrolling..." : "Enroll Group"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Announcement Modal */}
      <Dialog open={!!bulkMessageDialog} onOpenChange={(o) => !o && setBulkMessageDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Announce to Participants: {bulkMessageDialog?.title}</DialogTitle>
            <DialogDescription>Send a classroom notification to all enrolled attendees.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label>Announcement Message</Label>
            <Textarea value={bulkMessage} onChange={e => setBulkMessage(e.target.value)} placeholder="Share room updates, prep notes, or schedule reminders..." />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkMessageDialog(null)}>Cancel</Button>
            <Button disabled={actionLoading || !bulkMessage.trim()} onClick={handleBulkMessage}>
              {actionLoading ? "Sending..." : "Send Announcement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Schedule Conflict Confirmation */}
      <Dialog open={!!conflictWarning} onOpenChange={(o) => !o && setConflictWarning(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Conflict Detected</DialogTitle>
            <DialogDescription>Confirm whether you want to schedule an overlapping session.</DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">{conflictWarning}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setConflictWarning(null); setPendingClassAction(null); }}>Cancel</Button>
            <Button onClick={async () => {
              const fn = pendingClassAction;
              setConflictWarning(null);
              setPendingClassAction(null);
              if (fn) await fn();
            }}>Schedule Anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
