import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DollarSign, GraduationCap, FileText, Activity, MessageSquare, ShieldAlert, BarChart3, AlertTriangle, Users, Video, Building2, Wrench, Home, CheckCircle2, XCircle, Clock, Sparkles, Newspaper, ClipboardList, Briefcase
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
import { useAdmin } from "@/hooks/useAdmin";
import { toast } from 'sonner';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const AdminPanel = () => {
  const navigate = useNavigate();
  const { isAdmin, loading: authLoading } = useAdmin();
  const [globalStats, setGlobalStats] = useState<any>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [pendingHosts, setPendingHosts] = useState<any[]>([]);
  const [pendingMentors, setPendingMentors] = useState<any[]>([]);
  const [pendingEvents, setPendingEvents] = useState<any[]>([]);
  const [pendingInterviews, setPendingInterviews] = useState<any[]>([]);
  const [pendingClaims, setPendingClaims] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");

  const getAuthHeaders = (withJson = false): Record<string, string> => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
    return {
      ...(withJson ? { 'Content-Type': 'application/json' } : {}),
      ...(token && token !== 'null' && token !== 'undefined' ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  useEffect(() => {
    if (authLoading) return;
    if (isAdmin) {
      fetchAdminOverviewData();
    } else {
      setStatsLoading(false);
    }
  }, [isAdmin, authLoading]);

  const fetchAdminOverviewData = async () => {
    try {
      const opts = { headers: getAuthHeaders(), credentials: 'include' as RequestCredentials };
      const [statsRes, hostsRes, mentorsRes, eventsRes, intRes, claimsRes, usersRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/stats/global`, opts),
        fetch(`${API_URL}/api/admin/host-verifications`, opts),
        fetch(`${API_URL}/api/admin/mentors/pending`, opts),
        fetch(`${API_URL}/api/admin/events/pending`, opts),
        fetch(`${API_URL}/api/admin/interview-experiences/pending`, opts),
        fetch(`${API_URL}/api/admin/colleges/claims`, opts),
        fetch(`${API_URL}/api/admin/users`, opts)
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
      if (usersRes.ok) setUsersList(await usersRes.json());
    } catch (error) {
      console.error("Failed to load admin overview data", error);
    } finally {
      setStatsLoading(false);
    }
  };

  const handleHostAction = async (userId: string, action: 'approve' | 'reject') => {
    try {
      const reason = action === 'reject' ? (prompt("Reason for rejection (optional):") ?? "") : undefined;
      if (action === 'reject' && reason === null) return;
      const res = await fetch(`${API_URL}/api/admin/host-verifications/${userId}/${action}`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(reason ? { reason } : {})
      });
      if (!res.ok) throw new Error('Failed to update host verification');
      toast.success(`Host request ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  const handleMentorAction = async (id: string, action: 'approve' | 'reject') => {
    try {
      const res = await fetch(`${API_URL}/api/admin/mentors/${id}/${action}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(action === 'reject' ? { reason: 'Rejected by admin' } : {})
      });
      if (!res.ok) throw new Error('Failed to update mentor application');
      toast.success(`Mentor ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  const handleEventAction = async (id: string, action: 'approve' | 'reject') => {
    try {
      const reason = action === 'reject' ? (prompt("Reason for rejection:") || "Does not meet event guidelines") : undefined;
      const res = await fetch(`${API_URL}/api/admin/events/${id}/${action}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(action === 'reject' ? { reason } : {})
      });
      if (!res.ok) throw new Error('Failed to update event');
      toast.success(`Event ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  const handleInterviewAction = async (id: string, action: 'approve' | 'reject') => {
    try {
      const res = await fetch(`${API_URL}/api/admin/interview-experiences/${id}/moderate`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ action })
      });
      if (!res.ok) throw new Error('Failed to moderate experience');
      toast.success(`Experience ${action}d`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  const handleUserBanToggle = async (u: any) => {
    try {
      const endpoint = u.banned ? `unban` : `ban`;
      const res = await fetch(`${API_URL}/api/admin/users/${u._id}/${endpoint}`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(u.banned ? {} : { banReason: 'Suspended by administrator' })
      });
      if (!res.ok) throw new Error('Failed to update ban status');
      toast.success(u.banned ? `${u.email} unbanned` : `${u.email} banned`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  const handleSuspendHostToggle = async (u: any) => {
    try {
      const suspend = u.can_host_classrooms !== false;
      const res = await fetch(`${API_URL}/api/admin/users/${u._id}/suspend-host`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ suspend })
      });
      if (!res.ok) throw new Error('Failed to update hosting permission');
      toast.success(suspend ? `Suspended hosting for ${u.email}` : `Restored hosting for ${u.email}`);
      await fetchAdminOverviewData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    }
  };

  if (authLoading || statsLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse flex flex-col items-center">
          <ShieldAlert className="h-12 w-12 text-muted-foreground mb-4" />
          <h2 className="text-xl font-semibold text-muted-foreground">Loading Admin Dashboard...</h2>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <ShieldAlert className="mx-auto h-16 w-16 text-destructive mb-4" />
          <h1 className="text-3xl font-bold mb-2">Access Denied</h1>
          <p className="text-muted-foreground mb-6">You do not have administrative privileges.</p>
          <Button asChild><Link to="/">Return to Home</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 pt-24 pb-10">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h1 className="text-4xl font-bold tracking-tight">Admin Control Center</h1>
            <p className="text-muted-foreground mt-2">Centralized management across all StudentHub modules.</p>
          </div>
          <Button variant="outline" asChild>
            <Link to="/dashboard">Switch to Student View</Link>
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-8">
          <TabsList className="bg-muted/50 border p-1 rounded-lg flex flex-wrap h-auto justify-start gap-1">
            <TabsTrigger value="overview"><BarChart3 className="mr-2 h-4 w-4" /> Dashboard</TabsTrigger>
            <TabsTrigger value="pending-requests">
              <Clock className="mr-2 h-4 w-4" /> Pending Requests
              {(pendingHosts.length + pendingMentors.length + pendingEvents.length + pendingInterviews.length + pendingClaims.length) > 0 && (
                <Badge variant="destructive" className="ml-2">
                  {pendingHosts.length + pendingMentors.length + pendingEvents.length + pendingInterviews.length + pendingClaims.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="users"><Users className="mr-2 h-4 w-4" /> Users ({usersList.length})</TabsTrigger>
            <TabsTrigger value="classrooms"><Video className="mr-2 h-4 w-4" /> Classrooms</TabsTrigger>
            <TabsTrigger value="analytics"><Activity className="mr-2 h-4 w-4" /> Analytics Hub</TabsTrigger>
            <TabsTrigger value="database"><FileText className="mr-2 h-4 w-4" /> DB Explorer</TabsTrigger>
            <TabsTrigger value="moderation">
              <AlertTriangle className="mr-2 h-4 w-4" /> Moderation Queue
              {globalStats?.pendingReports > 0 && <Badge variant="destructive" className="ml-2">{globalStats.pendingReports}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="financials">
              <DollarSign className="mr-2 h-4 w-4" /> Financials
              {globalStats?.openDisputes > 0 && <Badge variant="destructive" className="ml-2">{globalStats.openDisputes}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="feed-metrics">
              <Activity className="mr-2 h-4 w-4" /> Feed Metrics
            </TabsTrigger>
            <TabsTrigger value="site-pages">
              <FileText className="mr-2 h-4 w-4" /> Site Pages
            </TabsTrigger>
            <TabsTrigger value="team-moderation">
              <Users className="mr-2 h-4 w-4" /> Teams
            </TabsTrigger>
            <TabsTrigger value="skill-swap">
              <Activity className="mr-2 h-4 w-4" /> Skill Swap
            </TabsTrigger>
            <TabsTrigger value="creators">
              <Video className="mr-2 h-4 w-4" /> Creators Zone
            </TabsTrigger>
            <TabsTrigger value="alumni">
              <GraduationCap className="mr-2 h-4 w-4" /> Alumni
            </TabsTrigger>
            <TabsTrigger value="events">
              <Activity className="mr-2 h-4 w-4" /> Events
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <div className="grid md:grid-cols-4 gap-6 mb-8">
              <Card className="cursor-pointer hover:border-primary/40 transition" onClick={() => setActiveTab("pending-requests")}>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Pending Requests</CardTitle></CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{globalStats?.pendingRequestsTotal ?? (pendingHosts.length + pendingMentors.length + pendingEvents.length + pendingInterviews.length + pendingClaims.length)}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {globalStats?.pendingHosts || pendingHosts.length} Hosts • {globalStats?.pendingMentors || pendingMentors.length} Mentors • {globalStats?.pendingEvents || pendingEvents.length} Events
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Reports Queue</CardTitle></CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{globalStats?.pendingReports || 0}</div>
                  <p className="text-xs text-muted-foreground mt-1">Across all modules</p>
                </CardContent>
              </Card>
              <Card className="cursor-pointer hover:border-primary/40 transition" onClick={() => setActiveTab("users")}>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Platform Users</CardTitle></CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{globalStats?.totalUsers ?? usersList.length}</div>
                  <p className="text-xs text-muted-foreground mt-1">Active accounts</p>
                </CardContent>
              </Card>
              <Card className="cursor-pointer hover:border-primary/40 transition" onClick={() => setActiveTab("classrooms")}>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Virtual Classrooms</CardTitle></CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{globalStats?.totalClassrooms ?? 0}</div>
                  <p className="text-xs text-muted-foreground mt-1">Scheduled & completed</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              <Card>
                <CardHeader>
                  <CardTitle>Module Dashboards</CardTitle>
                  <CardDescription>Deep dive into every domain console, moderation queue, and AI platform control.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/ai?tab=settings"><Sparkles className="mr-2.5 h-4 w-4 text-primary shrink-0" /> AI Key Vault &amp; Telemetry</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/mentors"><Users className="mr-2.5 h-4 w-4 text-blue-500 shrink-0" /> Mentors &amp; Cohorts</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/colleges"><GraduationCap className="mr-2.5 h-4 w-4 text-purple-500 shrink-0" /> College Insights</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/resumes"><FileText className="mr-2.5 h-4 w-4 text-indigo-500 shrink-0" /> Resume Builder &amp; AI</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/community"><MessageSquare className="mr-2.5 h-4 w-4 text-teal-500 shrink-0" /> Community Feed</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/placement"><Activity className="mr-2.5 h-4 w-4 text-green-500 shrink-0" /> Placement Prep</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/placement/admin/drives"><Briefcase className="mr-2.5 h-4 w-4 text-emerald-600 shrink-0" /> Placement Drives</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/career-opportunities"><Briefcase className="mr-2.5 h-4 w-4 text-sky-600 shrink-0" /> Career Opportunities</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/study-groups"><Users className="mr-2.5 h-4 w-4 text-indigo-500 shrink-0" /> Peer Study Groups</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/classrooms"><Video className="mr-2.5 h-4 w-4 text-red-500 shrink-0" /> Virtual Classrooms</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/quizzes-overview"><ClipboardList className="mr-2.5 h-4 w-4 text-amber-500 shrink-0" /> Quizzes Overview</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/quiz-reports"><ShieldAlert className="mr-2.5 h-4 w-4 text-rose-500 shrink-0" /> Quiz Reports</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/news-moderation"><Newspaper className="mr-2.5 h-4 w-4 text-slate-600 shrink-0" /> Tech News Moderation</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/skill-swap"><Activity className="mr-2.5 h-4 w-4 text-pink-500 shrink-0" /> Skill Swap Moderation</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/creators"><Video className="mr-2.5 h-4 w-4 text-indigo-500 shrink-0" /> Creators Zone</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/hostels"><Building2 className="mr-2.5 h-4 w-4 text-emerald-500 shrink-0" /> Student Hostels</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/room-rentals"><Home className="mr-2.5 h-4 w-4 text-blue-600 shrink-0" /> Room Rentals</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/roommates"><Home className="mr-2.5 h-4 w-4 text-cyan-500 shrink-0" /> Roommate Finder</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/repair"><Wrench className="mr-2.5 h-4 w-4 text-gray-600 shrink-0" /> Repair &amp; Maintenance</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/alumni"><GraduationCap className="mr-2.5 h-4 w-4 text-blue-500 shrink-0" /> Alumni Verification</Link>
                  </Button>
                  <Button variant="outline" className="justify-start h-11 text-left" asChild>
                    <Link to="/admin/salary-moderation"><DollarSign className="mr-2.5 h-4 w-4 text-green-600 shrink-0" /> Salary Insights</Link>
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>User Lookup &amp; Impersonation</CardTitle>
                  <CardDescription>Enter a User ID to view their dashboard securely.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      id="impersonate-user-id" 
                      placeholder="Paste User ID here..." 
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                    <Button onClick={() => {
                      const id = (document.getElementById('impersonate-user-id') as HTMLInputElement)?.value?.trim();
                      if (id) navigate(`/admin/users/${encodeURIComponent(id)}/dashboard`);
                    }}>
                      View Dashboard
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Recent Bans & Suspensions</CardTitle>
                </CardHeader>
                <CardContent>
                  {globalStats?.recentBans?.length === 0 ? (
                    <p className="text-muted-foreground">No recent bans.</p>
                  ) : (
                    <div className="space-y-4">
                      {globalStats?.recentBans?.map((user: any) => (
                        <div key={user._id} className="flex justify-between items-center border-b pb-2 last:border-0">
                          <div>
                            <p className="font-medium">{user.full_name}</p>
                            <p className="text-xs text-muted-foreground">{user.banReason}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" asChild>
                              <Link to={`/admin/users/${user._id}/dashboard`}>View Dash</Link>
                            </Button>
                            <Badge variant="destructive">Banned</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="pending-requests" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>Host Verifications</span>
                    <Badge variant={pendingHosts.length ? "destructive" : "secondary"}>{pendingHosts.length}</Badge>
                  </CardTitle>
                  <CardDescription>Students requesting permission to host free virtual classrooms.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingHosts.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No pending host verification requests.</p>
                  ) : pendingHosts.map((h) => (
                    <div key={h._id} className="p-3 rounded-lg border bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{h.full_name || h.username || 'User'}</p>
                        <p className="text-xs text-muted-foreground truncate">{h.email}</p>
                        {h.host_verification_proof && (
                          <a href={h.host_verification_proof} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline truncate block mt-1">
                            {h.host_verification_proof}
                          </a>
                        )}
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <Button size="sm" onClick={() => handleHostAction(h._id, 'approve')}>
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleHostAction(h._id, 'reject')}>
                          <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                        </Button>
                      </div>
                    </div>
                  ))}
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
                  ) : pendingMentors.map((m) => (
                    <div key={m._id} className="p-3 rounded-lg border bg-background flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{m.user_id?.full_name || m.user_id?.username || 'Mentor'}</p>
                        <p className="text-xs text-muted-foreground truncate">{m.currentRole || m.headline || 'Applicant'}</p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <Button size="sm" onClick={() => handleMentorAction(m._id, 'approve')}>Approve</Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleMentorAction(m._id, 'reject')}>Reject</Button>
                      </div>
                    </div>
                  ))}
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
                  ) : pendingEvents.map((ev) => (
                    <div key={ev._id} className="p-3 rounded-lg border bg-background flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{ev.title}</p>
                        <p className="text-xs text-muted-foreground truncate">Hosted by {ev.hostedBy?.full_name || ev.hostedBy?.username || 'Member'}</p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <Button size="sm" onClick={() => handleEventAction(ev._id, 'approve')}>Approve</Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleEventAction(ev._id, 'reject')}>Reject</Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>Interview Experiences & College Claims</span>
                    <Badge variant={(pendingInterviews.length + pendingClaims.length) ? "destructive" : "secondary"}>
                      {pendingInterviews.length + pendingClaims.length}
                    </Badge>
                  </CardTitle>
                  <CardDescription>Placement submissions and college official verification claims.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingInterviews.length === 0 && pendingClaims.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No pending interview or college claim submissions.</p>
                  ) : (
                    <>
                      {pendingInterviews.map((exp) => (
                        <div key={exp._id} className="p-3 rounded-lg border bg-background flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium truncate">{exp.companyId?.name || 'Company'} — {exp.role || 'Interview'}</p>
                            <p className="text-xs text-muted-foreground truncate">By {exp.author?.full_name || exp.author?.username || 'Student'}</p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <Button size="sm" onClick={() => handleInterviewAction(exp._id, 'approve')}>Approve</Button>
                            <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleInterviewAction(exp._id, 'reject')}>Reject</Button>
                          </div>
                        </div>
                      ))}
                      {pendingClaims.map((cl) => (
                        <div key={cl._id} className="p-3 rounded-lg border bg-background flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium truncate">College Claim: {cl.collegeId?.name || 'College'}</p>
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
          </TabsContent>

          <TabsContent value="users" className="bg-card p-6 rounded-xl border shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h2 className="text-xl font-bold">Users, Hosts & Roles</h2>
                <p className="text-sm text-muted-foreground">Manage host verification, hosting suspensions, and account bans.</p>
              </div>
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter by name or email..."
                className="flex h-9 w-full sm:w-64 rounded-md border border-input bg-background px-3 py-1 text-sm"
              />
            </div>
            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 border-b text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Host Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {usersList
                    .filter((u) => {
                      const q = userSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        String(u.email || '').toLowerCase().includes(q) ||
                        String(u.full_name || '').toLowerCase().includes(q) ||
                        String(u.username || '').toLowerCase().includes(q)
                      );
                    })
                    .map((u) => (
                      <tr key={u._id} className="hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <div className="font-medium">{u.full_name || u.username || 'Member'}</div>
                          <div className="text-xs text-muted-foreground">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role || 'user'}</Badge>
                          {u.banned && <Badge variant="destructive" className="ml-2">Banned</Badge>}
                        </td>
                        <td className="px-4 py-3">
                          {u.is_verified_host ? (
                            <Badge variant={u.can_host_classrooms === false ? "destructive" : "outline"}>
                              {u.can_host_classrooms === false ? "Suspended" : "Verified Host"}
                            </Badge>
                          ) : (
                            <Badge variant="outline">{u.host_verification_status || 'unverified'}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-2 flex-wrap">
                            {!u.is_verified_host && (
                              <Button size="sm" variant="outline" onClick={() => handleHostAction(u._id, 'approve')}>
                                Verify Host
                              </Button>
                            )}
                            {u.is_verified_host && (
                              <Button size="sm" variant="outline" onClick={() => handleSuspendHostToggle(u)}>
                                {u.can_host_classrooms === false ? "Restore Host" : "Suspend Host"}
                              </Button>
                            )}
                            <Button size="sm" variant={u.banned ? "secondary" : "destructive"} onClick={() => handleUserBanToggle(u)}>
                              {u.banned ? "Unban" : "Ban"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="classrooms" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminClassrooms />
          </TabsContent>

          <TabsContent value="analytics" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminAnalyticsHub />
          </TabsContent>

          <TabsContent value="database" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminDatabaseExplorer />
          </TabsContent>

          <TabsContent value="moderation" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminModerationQueue />
          </TabsContent>

          <TabsContent value="financials" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminFinancials />
          </TabsContent>

          <TabsContent value="feed-metrics" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminFeedMetrics />
          </TabsContent>
          
          <TabsContent value="site-pages" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminPageManager />
          </TabsContent>

          <TabsContent value="team-moderation" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminTeamModeration />
          </TabsContent>

          <TabsContent value="skill-swap" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminSkillSwap />
          </TabsContent>

          <TabsContent value="creators" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminCreatorsModeration />
          </TabsContent>

          <TabsContent value="alumni" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminAlumniVerification />
          </TabsContent>

          <TabsContent value="events" className="bg-card p-6 rounded-xl border shadow-sm">
            <AdminEventsPanel />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default AdminPanel;
