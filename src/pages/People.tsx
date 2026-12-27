import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/EmptyState';
import { InviteFriendModal } from '@/components/people/InviteFriendModal';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import {
  discoverPeople,
  fetchConnections,
  fetchConnectionRequests,
  fetchConnectionSuggestions,
  sendConnectionRequest,
  acceptConnectionRequest,
  declineConnectionRequest,
  removeOrCancelConnection,
  fetchSentInvites,
  fetchReceivedInvites,
  revokeInvite,
  StudentSummary,
  ConnectionRecord,
  ConnectionRequestRecord,
  InviteRecord,
} from '@/hooks/usePhase1Social';
import {
  Search,
  Users,
  UserPlus,
  UserCheck,
  Clock,
  Send,
  Mail,
  MessageSquare,
  GraduationCap,
  Check,
  X,
  Copy,
  Ban,
  Sparkles,
  UserMinus,
  Link2,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

export default function People() {
  const { user } = useAuth();
  const socket = useSocket();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = searchParams.get('tab') || 'discover';
  const setActiveTab = (tab: string) => {
    setSearchParams({ tab });
  };

  // Discover state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [collegeFilter, setCollegeFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'suggested' | 'active' | 'recent'>('suggested');
  const [discoverUsers, setDiscoverUsers] = useState<StudentSummary[]>([]);
  const [suggestions, setSuggestions] = useState<StudentSummary[]>([]);
  const [filterOptions, setFilterOptions] = useState<{
    departments: string[];
    colleges: string[];
    years: number[];
  }>({ departments: [], colleges: [], years: [] });
  const [discoverLoading, setDiscoverLoading] = useState(true);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  // Connections & Requests state
  const [connections, setConnections] = useState<ConnectionRecord[]>([]);
  const [connSearch, setConnSearch] = useState('');
  const [connectionsLoading, setConnectionsLoading] = useState(true);

  const [incomingRequests, setIncomingRequests] = useState<ConnectionRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<ConnectionRequestRecord[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);

  // Invitations state
  const [sentInvites, setSentInvites] = useState<InviteRecord[]>([]);
  const [receivedInvites, setReceivedInvites] = useState<InviteRecord[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  // Dialogs
  const [connectTarget, setConnectTarget] = useState<StudentSummary | null>(null);
  const [connectNote, setConnectNote] = useState('');
  const [connectSubmitting, setConnectSubmitting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<{
    connectionId: string;
    name: string;
    isPendingCancel?: boolean;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadDiscover = useCallback(async () => {
    try {
      setDiscoverLoading(true);
      setDiscoverError(null);
      const data = await discoverPeople({
        q: debouncedQuery || undefined,
        department: departmentFilter !== 'all' ? departmentFilter : undefined,
        college: collegeFilter !== 'all' ? collegeFilter : undefined,
        year: yearFilter !== 'all' ? yearFilter : undefined,
        sort: sortBy,
      });
      setDiscoverUsers(data.users);
      setFilterOptions(data.filters);
    } catch (err: any) {
      setDiscoverError(err?.response?.data?.message || 'Unable to load student directory.');
    } finally {
      setDiscoverLoading(false);
    }
  }, [debouncedQuery, departmentFilter, collegeFilter, yearFilter, sortBy]);

  const loadSuggestions = useCallback(async () => {
    if (!user) return;
    try {
      const list = await fetchConnectionSuggestions(6);
      setSuggestions(list);
    } catch {
      // Optional suggestion panel failure stays non-blocking
    }
  }, [user]);

  const loadConnectionsAndRequests = useCallback(async () => {
    if (!user) return;
    try {
      setConnectionsLoading(true);
      setRequestsLoading(true);
      const [connRes, reqRes] = await Promise.all([
        fetchConnections({ search: connSearch || undefined }),
        fetchConnectionRequests(),
      ]);
      setConnections(connRes.connections);
      setIncomingRequests(reqRes.incoming);
      setOutgoingRequests(reqRes.outgoing);
    } catch {
      toast.error('Failed to load connections');
    } finally {
      setConnectionsLoading(false);
      setRequestsLoading(false);
    }
  }, [user, connSearch]);

  const loadInvites = useCallback(async () => {
    if (!user) return;
    try {
      setInvitesLoading(true);
      const [sent, received] = await Promise.all([fetchSentInvites(), fetchReceivedInvites()]);
      setSentInvites(sent);
      setReceivedInvites(received);
    } catch {
      toast.error('Failed to load invitations');
    } finally {
      setInvitesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadDiscover();
  }, [loadDiscover]);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  useEffect(() => {
    loadConnectionsAndRequests();
  }, [loadConnectionsAndRequests]);

  useEffect(() => {
    loadInvites();
  }, [loadInvites]);

  // Real-time socket updates for connections and invites
  useEffect(() => {
    if (!socket) return;
    const refreshSocial = () => {
      loadDiscover();
      loadSuggestions();
      loadConnectionsAndRequests();
    };
    const refreshInvites = () => {
      loadInvites();
    };
    socket.on('connection:request', refreshSocial);
    socket.on('connection:accepted', refreshSocial);
    socket.on('connection:declined', refreshSocial);
    socket.on('connection:removed', refreshSocial);
    socket.on('invitation:accepted', refreshInvites);
    socket.on('invitation:created', refreshInvites);

    return () => {
      socket.off('connection:request', refreshSocial);
      socket.off('connection:accepted', refreshSocial);
      socket.off('connection:declined', refreshSocial);
      socket.off('connection:removed', refreshSocial);
      socket.off('invitation:accepted', refreshInvites);
      socket.off('invitation:created', refreshInvites);
    };
  }, [socket, loadDiscover, loadSuggestions, loadConnectionsAndRequests, loadInvites]);

  const handleOpenConnect = (student: StudentSummary) => {
    if (!user) {
      navigate(`/auth?redirect=/people`);
      return;
    }
    setConnectTarget(student);
    setConnectNote('');
  };

  const handleSubmitConnect = async () => {
    if (!connectTarget) return;
    try {
      setConnectSubmitting(true);
      await sendConnectionRequest(connectTarget._id, connectNote);
      toast.success(`Connection request sent to ${connectTarget.full_name}`);
      setConnectTarget(null);
      setConnectNote('');
      await Promise.all([loadDiscover(), loadSuggestions(), loadConnectionsAndRequests()]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not send connection request');
    } finally {
      setConnectSubmitting(false);
    }
  };

  const handleAccept = async (connectionId: string, name?: string) => {
    try {
      await acceptConnectionRequest(connectionId);
      toast.success(name ? `Connected with ${name}` : 'Connection request accepted');
      await Promise.all([loadDiscover(), loadSuggestions(), loadConnectionsAndRequests()]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to accept request');
    }
  };

  const handleDecline = async (connectionId: string) => {
    try {
      await declineConnectionRequest(connectionId);
      toast.info('Connection request declined');
      await Promise.all([loadDiscover(), loadConnectionsAndRequests()]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to decline request');
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    try {
      await removeOrCancelConnection(removeTarget.connectionId);
      toast.success(
        removeTarget.isPendingCancel
          ? 'Connection request canceled'
          : `Removed connection with ${removeTarget.name}`
      );
      setRemoveTarget(null);
      await Promise.all([loadDiscover(), loadSuggestions(), loadConnectionsAndRequests()]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Action failed');
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await revokeInvite(inviteId);
      toast.success('Invitation revoked');
      loadInvites();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to revoke invitation');
    }
  };

  const copyInviteUrl = async (token: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/invite/${token}`);
      toast.success('Invitation link copied');
    } catch {
      toast.error('Unable to copy link');
    }
  };

  const renderRelationshipActions = (student: StudentSummary, compact = false) => {
    if (student.connectionStatus === 'connected') {
      return (
        <div className="flex items-center gap-2 w-full">
          <Button
            size="sm"
            variant="default"
            className="flex-1"
            onClick={() => navigate(`/messages?userId=${student._id}`)}
          >
            <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
            Message
          </Button>
          {!compact && (
            <Button
              size="sm"
              variant="outline"
              asChild
            >
              <Link to={`/profile/${student._id}`}>Profile</Link>
            </Button>
          )}
        </div>
      );
    }

    if (student.connectionStatus === 'pending_sent' && student.connectionId) {
      return (
        <div className="flex items-center gap-2 w-full">
          <Button size="sm" variant="secondary" className="flex-1" disabled>
            <Clock className="h-3.5 w-3.5 mr-1.5" />
            Requested
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setRemoveTarget({
                connectionId: student.connectionId!,
                name: student.full_name,
                isPendingCancel: true,
              })
            }
          >
            Cancel
          </Button>
        </div>
      );
    }

    if (student.connectionStatus === 'pending_received' && student.connectionId) {
      return (
        <div className="flex items-center gap-2 w-full">
          <Button
            size="sm"
            className="flex-1"
            onClick={() => handleAccept(student.connectionId!, student.full_name)}
          >
            <Check className="h-3.5 w-3.5 mr-1.5" />
            Accept
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleDecline(student.connectionId!)}
          >
            Decline
          </Button>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2 w-full">
        <Button size="sm" className="flex-1" onClick={() => handleOpenConnect(student)}>
          <UserPlus className="h-3.5 w-3.5 mr-1.5" />
          Connect
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link to={`/profile/${student._id}`}>Profile</Link>
        </Button>
      </div>
    );
  };

  const resetDiscoverFilters = () => {
    setSearchQuery('');
    setDepartmentFilter('all');
    setCollegeFilter('all');
    setYearFilter('all');
    setSortBy('suggested');
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    departmentFilter !== 'all' ||
    collegeFilter !== 'all' ||
    yearFilter !== 'all';

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-14 max-w-7xl">
        {/* Clean Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pb-6 border-b border-slate-200/80 dark:border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary mb-1.5">
              <Users className="h-3.5 w-3.5" />
              Student Network
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-foreground">
              People &amp; Connections
            </h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              Discover classmates across colleges and departments, manage connection requests, and invite peers to collaborate.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="outline" size="sm" asChild>
              <Link to="/messages">
                <MessageSquare className="h-4 w-4 mr-1.5" />
                Messages
              </Link>
            </Button>
            <Button size="sm" onClick={() => setInviteModalOpen(true)}>
              <Link2 className="h-4 w-4 mr-1.5" />
              Invite Friend
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="overflow-x-auto pb-2 mb-6">
            <TabsList className="inline-flex h-10 bg-white dark:bg-card border border-slate-200 dark:border-border p-1 rounded-xl">
              <TabsTrigger value="discover" className="rounded-lg px-4 text-sm">
                Discover People
              </TabsTrigger>
              <TabsTrigger value="connections" className="rounded-lg px-4 text-sm">
                My Connections
                {connections.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-[11px] px-1.5 py-0">
                    {connections.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="requests" className="rounded-lg px-4 text-sm">
                Requests
                {incomingRequests.length > 0 && (
                  <Badge className="ml-2 text-[11px] px-1.5 py-0 bg-primary text-primary-foreground">
                    {incomingRequests.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="invitations" className="rounded-lg px-4 text-sm">
                Invitations
                {receivedInvites.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-[11px] px-1.5 py-0">
                    {receivedInvites.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* 1. DISCOVER TAB */}
          <TabsContent value="discover" className="space-y-8 mt-0">
            {/* Suggested Students Strip */}
            {!hasActiveFilters && suggestions.length > 0 && (
              <section aria-labelledby="suggested-students-heading" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 id="suggested-students-heading" className="text-sm font-semibold text-slate-900 dark:text-foreground flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Suggested Students For You
                  </h2>
                  <span className="text-xs text-muted-foreground">Based on shared college, skills &amp; mutuals</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {suggestions.slice(0, 3).map((peer) => (
                    <Card key={`sugg-${peer._id}`} className="bg-white dark:bg-card border-slate-200/90 shadow-xs hover:border-primary/40 transition-colors">
                      <CardContent className="p-4 flex flex-col justify-between h-full gap-3">
                        <div className="flex items-start gap-3">
                          <Link to={`/profile/${peer._id}`} className="relative shrink-0">
                            <Avatar className="h-11 w-11 border border-slate-200">
                              <AvatarImage src={peer.avatar_url} alt={peer.full_name} />
                              <AvatarFallback className="bg-slate-900 text-white text-sm">
                                {peer.full_name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            {peer.isOnline && (
                              <span
                                title="Online"
                                className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white"
                              />
                            )}
                          </Link>
                          <div className="min-w-0 flex-1">
                            <Link to={`/profile/${peer._id}`} className="font-semibold text-sm text-slate-900 dark:text-foreground hover:text-primary truncate block">
                              {peer.full_name}
                            </Link>
                            <p className="text-xs text-muted-foreground truncate">
                              {peer.university || (peer.username ? `@${peer.username}` : 'Student')}
                              {peer.department ? ` · ${peer.department}` : ''}
                            </p>
                            {peer.suggestionReason && (
                              <p className="text-[11px] font-medium text-primary mt-1">
                                {peer.suggestionReason}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="pt-1">
                          {renderRelationshipActions(peer)}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {/* Search & Filter Toolbar */}
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardContent className="p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name, @username, college, department, or skill..."
                    className="pl-9 bg-[#F6F8FC] dark:bg-background border-slate-200"
                    aria-label="Search students"
                  />
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Select value={collegeFilter} onValueChange={setCollegeFilter}>
                    <SelectTrigger className="w-[155px] bg-[#F6F8FC] dark:bg-background">
                      <SelectValue placeholder="College" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Colleges</SelectItem>
                      {filterOptions.colleges.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                    <SelectTrigger className="w-[155px] bg-[#F6F8FC] dark:bg-background">
                      <SelectValue placeholder="Department" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Departments</SelectItem>
                      {filterOptions.departments.map((d) => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={yearFilter} onValueChange={setYearFilter}>
                    <SelectTrigger className="w-[125px] bg-[#F6F8FC] dark:bg-background">
                      <SelectValue placeholder="Grad Year" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Years</SelectItem>
                      {filterOptions.years.map((y) => (
                        <SelectItem key={y} value={String(y)}>Class of {y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                    <SelectTrigger className="w-[150px] bg-[#F6F8FC] dark:bg-background">
                      <SelectValue placeholder="Sort" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="suggested">Suggested</SelectItem>
                      <SelectItem value="active">Recently Active</SelectItem>
                      <SelectItem value="recent">Newest Profiles</SelectItem>
                    </SelectContent>
                  </Select>

                  {hasActiveFilters && (
                    <Button variant="ghost" size="sm" onClick={resetDiscoverFilters}>
                      Reset
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Directory Grid */}
            {discoverLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Card key={n} className="bg-white dark:bg-card">
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-12 w-12 rounded-full" />
                        <div className="space-y-2 flex-1">
                          <Skeleton className="h-4 w-3/4" />
                          <Skeleton className="h-3 w-1/2" />
                        </div>
                      </div>
                      <Skeleton className="h-8 w-full" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : discoverError ? (
              <Card className="bg-white border-red-200">
                <CardContent className="p-8 text-center space-y-3">
                  <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
                  <p className="text-sm font-medium">{discoverError}</p>
                  <Button variant="outline" size="sm" onClick={loadDiscover}>
                    Try Again
                  </Button>
                </CardContent>
              </Card>
            ) : discoverUsers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No matching students found"
                description={
                  hasActiveFilters
                    ? 'Try clearing or broadening your college, department, or keyword filters.'
                    : 'Students who join StudentHub and share public profiles will appear here.'
                }
                actionLabel={hasActiveFilters ? 'Clear Filters' : 'Invite a Classmate'}
                onAction={() => (hasActiveFilters ? resetDiscoverFilters() : setInviteModalOpen(true))}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {discoverUsers.map((student) => (
                  <Card
                    key={student._id}
                    className="bg-white dark:bg-card border-slate-200/90 shadow-xs hover:border-primary/40 transition-colors flex flex-col"
                  >
                    <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex items-start gap-3.5">
                          <Link to={`/profile/${student._id}`} className="relative shrink-0">
                            <Avatar className="h-12 w-12 border border-slate-200">
                              <AvatarImage src={student.avatar_url} alt={student.full_name} />
                              <AvatarFallback className="bg-slate-900 text-white font-medium">
                                {student.full_name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            {student.isOnline && (
                              <span
                                title="Online now"
                                className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white"
                              />
                            )}
                          </Link>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <Link
                                to={`/profile/${student._id}`}
                                className="font-semibold text-base text-slate-900 dark:text-foreground hover:text-primary truncate"
                              >
                                {student.full_name}
                              </Link>
                              {student.institutionVerified && (
                                <ShieldCheck className="h-4 w-4 text-primary shrink-0" aria-label="Verified student" />
                              )}
                            </div>
                            {student.username && (
                              <p className="text-xs text-muted-foreground truncate">@{student.username}</p>
                            )}
                            {(student.university || student.department || student.graduation_year) && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-1 truncate">
                                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate">
                                  {[
                                    student.university,
                                    student.department,
                                    student.graduation_year ? `'${String(student.graduation_year).slice(-2)}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </p>
                            )}
                          </div>
                        </div>

                        {student.bio && (
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {student.bio}
                          </p>
                        )}

                        {student.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {student.skills.slice(0, 3).map((sk) => (
                              <Badge key={sk} variant="secondary" className="text-[11px] font-normal px-2 py-0.5">
                                {sk}
                              </Badge>
                            ))}
                            {student.skills.length > 3 && (
                              <Badge variant="outline" className="text-[11px] font-normal px-2 py-0.5">
                                +{student.skills.length - 3}
                              </Badge>
                            )}
                          </div>
                        )}

                        {(student.mutualConnectionsCount || 0) > 0 && (
                          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {student.mutualConnectionsCount} mutual connection
                            {student.mutualConnectionsCount === 1 ? '' : 's'}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-border">
                        {renderRelationshipActions(student)}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* 2. MY CONNECTIONS TAB */}
          <TabsContent value="connections" className="space-y-6 mt-0">
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardContent className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={connSearch}
                    onChange={(e) => setConnSearch(e.target.value)}
                    placeholder="Filter connections by name, college, or skill..."
                    className="pl-9 bg-[#F6F8FC] dark:bg-background"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {connections.length} connected student{connections.length === 1 ? '' : 's'}
                </p>
              </CardContent>
            </Card>

            {connectionsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((n) => (
                  <Skeleton key={n} className="h-36 w-full rounded-xl" />
                ))}
              </div>
            ) : connections.length === 0 ? (
              <EmptyState
                icon={UserCheck}
                title="No connections yet"
                description="Connect with peers from Discover People or respond to pending connection requests."
                actionLabel="Discover People"
                onAction={() => setActiveTab('discover')}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {connections.map((conn) => (
                  <Card key={conn._id} className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                    <CardContent className="p-5 flex flex-col justify-between gap-4 h-full">
                      <div className="flex items-start gap-3">
                        <Link to={`/profile/${conn.user._id}`} className="relative shrink-0">
                          <Avatar className="h-11 w-11 border border-slate-200">
                            <AvatarImage src={conn.user.avatar_url} alt={conn.user.full_name} />
                            <AvatarFallback className="bg-slate-900 text-white">
                              {conn.user.full_name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          {conn.user.isOnline && (
                            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                          )}
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/profile/${conn.user._id}`}
                            className="font-semibold text-sm text-slate-900 dark:text-foreground hover:text-primary truncate block"
                          >
                            {conn.user.full_name}
                          </Link>
                          <p className="text-xs text-muted-foreground truncate">
                            {[conn.user.university, conn.user.department].filter(Boolean).join(' · ') || 'StudentHub Member'}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            Connected {formatDistanceToNow(new Date(conn.connectedAt), { addSuffix: true })}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-border">
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() => navigate(`/messages?userId=${conn.user._id}`)}
                        >
                          <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                          Message
                        </Button>
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/profile/${conn.user._id}`}>Profile</Link>
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          aria-label={`Remove connection with ${conn.user.full_name}`}
                          onClick={() =>
                            setRemoveTarget({
                              connectionId: conn._id,
                              name: conn.user.full_name,
                            })
                          }
                        >
                          <UserMinus className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* 3. REQUESTS TAB */}
          <TabsContent value="requests" className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-0">
            {/* Incoming */}
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Incoming Requests</h2>
                  <Badge variant="secondary">{incomingRequests.length}</Badge>
                </div>

                {requestsLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : incomingRequests.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                    No incoming connection requests right now.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {incomingRequests.map((req) => (
                      <div key={req._id} className="p-3.5 rounded-xl border border-slate-200/80 space-y-3">
                        <div className="flex items-start gap-3">
                          <Link to={`/profile/${req.user._id}`}>
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={req.user.avatar_url} alt={req.user.full_name} />
                              <AvatarFallback>{req.user.full_name.charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                          </Link>
                          <div className="min-w-0 flex-1">
                            <Link to={`/profile/${req.user._id}`} className="font-semibold text-sm hover:text-primary block truncate">
                              {req.user.full_name}
                            </Link>
                            <p className="text-xs text-muted-foreground truncate">
                              {[req.user.university, req.user.department].filter(Boolean).join(' · ') || 'Student'}
                            </p>
                            {req.note && (
                              <p className="text-xs bg-muted/50 rounded-md px-2.5 py-1.5 mt-2 text-foreground">
                                &ldquo;{req.note}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button size="sm" className="flex-1" onClick={() => handleAccept(req._id, req.user.full_name)}>
                            <Check className="h-3.5 w-3.5 mr-1.5" />
                            Accept
                          </Button>
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => handleDecline(req._id)}>
                            <X className="h-3.5 w-3.5 mr-1.5" />
                            Decline
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Outgoing */}
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Outgoing Requests</h2>
                  <Badge variant="outline">{outgoingRequests.length}</Badge>
                </div>

                {requestsLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : outgoingRequests.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                    No pending outgoing connection requests.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {outgoingRequests.map((req) => (
                      <div key={req._id} className="p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Link to={`/profile/${req.user._id}`}>
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={req.user.avatar_url} alt={req.user.full_name} />
                              <AvatarFallback>{req.user.full_name.charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                          </Link>
                          <div className="min-w-0">
                            <Link to={`/profile/${req.user._id}`} className="font-semibold text-sm hover:text-primary block truncate">
                              {req.user.full_name}
                            </Link>
                            <p className="text-xs text-muted-foreground">
                              Sent {formatDistanceToNow(new Date(req.createdAt), { addSuffix: true })}
                            </p>
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setRemoveTarget({
                              connectionId: req._id,
                              name: req.user.full_name,
                              isPendingCancel: true,
                            })
                          }
                        >
                          Cancel
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 4. INVITATIONS TAB */}
          <TabsContent value="invitations" className="space-y-6 mt-0">
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold">Grow Your Study Circle Safely</h2>
                  <p className="text-sm text-muted-foreground">
                    Invite classmates to join StudentHub or invite connections into your study groups. Friend links never auto-connect accounts.
                  </p>
                </div>
                <Button onClick={() => setInviteModalOpen(true)} className="shrink-0">
                  <Send className="h-4 w-4 mr-1.5" />
                  Create Friend Invite
                </Button>
              </CardContent>
            </Card>

            {/* Received Direct Invitations */}
            {receivedInvites.length > 0 && (
              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardContent className="p-5 space-y-3">
                  <h3 className="text-sm font-semibold">Received Study Group Invitations</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {receivedInvites.map((inv) => (
                      <div key={inv._id} className="p-3.5 rounded-xl border flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">
                            {inv.studyGroup?.name || 'Study Group Invitation'}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            From {inv.inviter?.full_name || inv.inviter?.username || 'a peer'}
                          </p>
                        </div>
                        <Button size="sm" asChild>
                          <Link to={`/invite/${inv.token}`}>Review</Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Sent Invitations History */}
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardContent className="p-5 space-y-4">
                <h3 className="text-base font-semibold">Sent Invitations</h3>

                {invitesLoading ? (
                  <Skeleton className="h-32 w-full" />
                ) : sentInvites.length === 0 ? (
                  <EmptyState
                    icon={Mail}
                    title="No invitations sent yet"
                    description="Generate a personal invite link to bring classmates onto StudentHub or into a study group."
                    actionLabel="Create Invite Link"
                    onAction={() => setInviteModalOpen(true)}
                  />
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-border">
                    {sentInvites.map((inv) => (
                      <div
                        key={inv._id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium">
                              {inv.type === 'study_group'
                                ? `Study Group: ${inv.studyGroup?.name || 'Group'}`
                                : inv.inviteeEmail || 'Shareable Friend Invite'}
                            </span>
                            <Badge
                              variant={
                                inv.status === 'accepted'
                                  ? 'default'
                                  : inv.status === 'pending'
                                  ? 'secondary'
                                  : 'outline'
                              }
                              className="capitalize text-[11px]"
                            >
                              {inv.status}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Uses: {inv.uses}/{inv.maxUses} · Created{' '}
                            {formatDistanceToNow(new Date(inv.createdAt), { addSuffix: true })} · Expires{' '}
                            {new Date(inv.expiresAt).toLocaleDateString()}
                          </p>
                        </div>

                        {inv.status === 'pending' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => copyInviteUrl(inv.token)}
                            >
                              <Copy className="h-3.5 w-3.5 mr-1.5" />
                              Copy Link
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              onClick={() => handleRevokeInvite(inv._id)}
                            >
                              <Ban className="h-3.5 w-3.5 mr-1" />
                              Revoke
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      {/* Send Connection Request Dialog */}
      <Dialog open={Boolean(connectTarget)} onOpenChange={(open) => !open && setConnectTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Connect with {connectTarget?.full_name}</DialogTitle>
            <DialogDescription>
              Add an optional introduction note to let them know how you know each other or what you&apos;d like to collaborate on.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="connect-note">Personal Note (optional)</Label>
            <Textarea
              id="connect-note"
              rows={3}
              maxLength={300}
              placeholder="Hi! Saw your profile in StudentHub — would love to connect for study groups and placement prep."
              value={connectNote}
              onChange={(e) => setConnectNote(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConnectTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitConnect} disabled={connectSubmitting}>
              Send Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove / Cancel Confirmation */}
      <AlertDialog open={Boolean(removeTarget)} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {removeTarget?.isPendingCancel ? 'Cancel connection request?' : 'Remove connection?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {removeTarget?.isPendingCancel
                ? `Cancel your pending connection request to ${removeTarget.name}?`
                : `Are you sure you want to remove ${removeTarget?.name} from your connections? You can still send a request again later.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRemove}>
              {removeTarget?.isPendingCancel ? 'Cancel Request' : 'Remove Connection'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <InviteFriendModal
        open={inviteModalOpen}
        onOpenChange={setInviteModalOpen}
        onCreated={() => loadInvites()}
      />
    </div>
  );
}
