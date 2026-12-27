import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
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
import { useAuth } from '@/hooks/useAuth';
import {
  discoverCommunities,
  fetchCommunityCategories,
  fetchMyCommunities,
  fetchCommunityWorkspace,
  createCommunity,
  joinCommunity,
  CommunitySummary,
} from '@/hooks/usePhase2Communities';
import { fetchReceivedInvites, InviteRecord } from '@/hooks/usePhase1Social';
import {
  Compass,
  Plus,
  Search,
  Users,
  Layers,
  Globe,
  Lock,
  EyeOff,
  Sparkles,
  ArrowRight,
  Calendar,
  BookOpen,
  ShieldCheck,
  Clock,
  Loader2,
  Mail,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

const CATEGORY_OPTIONS = [
  'Web Development',
  'Data Structures & Algorithms',
  'AI & Machine Learning',
  'Systems & Cloud',
  'Product & Design',
  'Career & Placements',
  'Campus Life',
  'General',
];

export default function Communities() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = searchParams.get('tab') || 'discover';
  const setActiveTab = (t: string) => setSearchParams({ tab: t });

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'recommended' | 'popular' | 'active' | 'newest'>('recommended');

  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [myCommunities, setMyCommunities] = useState<CommunitySummary[]>([]);
  const [pendingCommunities, setPendingCommunities] = useState<CommunitySummary[]>([]);
  const [categories, setCategories] = useState<Array<{ name: string; count: number; members: number }>>([]);
  const [invitations, setInvitations] = useState<InviteRecord[]>([]);
  const [filterMeta, setFilterMeta] = useState<{ departments: string[]; subjects: string[] }>({
    departments: [],
    subjects: [],
  });
  const [loading, setLoading] = useState(true);

  // Create Community Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    description: '',
    category: 'Web Development',
    subject: '',
    department: '',
    tags: '',
    coverImage: '',
    visibility: 'public' as 'public' | 'private' | 'unlisted',
    membershipPolicy: 'open' as 'open' | 'approval' | 'invite_only',
    guidelines: 'Be respectful, share practical resources, and keep threads constructive.',
  });

  // Preview Modal
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadDiscovery = useCallback(async () => {
    try {
      setLoading(true);
      const [disc, cats] = await Promise.all([
        discoverCommunities({
          q: debouncedQ || undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          department: departmentFilter !== 'all' ? departmentFilter : undefined,
          sort: sortBy,
        }),
        fetchCommunityCategories(),
      ]);
      setCommunities(disc.communities || []);
      setFilterMeta(disc.filters || { departments: [], subjects: [] });
      setCategories(cats || []);
    } catch {
      toast.error('Failed to load communities');
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, categoryFilter, departmentFilter, sortBy]);

  const loadUserContext = useCallback(async () => {
    if (!user) return;
    try {
      const [mine, recInvites] = await Promise.all([
        fetchMyCommunities(),
        fetchReceivedInvites(),
      ]);
      setMyCommunities(mine.communities || []);
      setPendingCommunities(mine.pending || []);
      setInvitations((recInvites || []).filter((i) => i.type === 'community'));
    } catch {
      // non-blocking
    }
  }, [user]);

  useEffect(() => {
    loadDiscovery();
  }, [loadDiscovery]);

  useEffect(() => {
    loadUserContext();
  }, [loadUserContext]);

  const handleOpenCreate = () => {
    if (!user) {
      navigate('/auth?redirect=/communities');
      return;
    }
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.description.trim()) return;
    try {
      setCreating(true);
      const res = await createCommunity({
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        description: form.description.trim(),
        category: form.category,
        subject: form.subject.trim() || undefined,
        department: form.department.trim() || undefined,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
        coverImage: form.coverImage.trim() || undefined,
        visibility: form.visibility,
        membershipPolicy: form.membershipPolicy,
        guidelines: form.guidelines.trim() || undefined,
      });
      toast.success(`Community "${res.community.name}" created with starter spaces!`);
      setCreateOpen(false);
      navigate(`/communities/${res.community.slug}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create community');
    } finally {
      setCreating(false);
    }
  };

  const handlePreview = async (comm: CommunitySummary) => {
    try {
      setPreviewLoading(true);
      setPreviewData({ community: comm });
      const data = await fetchCommunityWorkspace(comm.slug || comm._id);
      setPreviewData(data);
    } catch {
      // keep summary preview
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleJoin = async (comm: CommunitySummary) => {
    if (!user) {
      navigate(`/auth?redirect=/communities/${comm.slug}`);
      return;
    }
    try {
      setJoiningId(comm._id);
      const res = await joinCommunity(comm._id);
      toast.success(res.message);
      await Promise.all([loadDiscovery(), loadUserContext()]);
      if (res.status === 'active') {
        setPreviewData(null);
        navigate(`/communities/${comm.slug}`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to join community');
    } finally {
      setJoiningId(null);
    }
  };

  const renderVisibilityBadge = (vis: CommunitySummary['visibility']) => {
    if (vis === 'private') {
      return (
        <Badge variant="outline" className="text-[11px] gap-1">
          <Lock className="h-3 w-3" /> Private
        </Badge>
      );
    }
    if (vis === 'unlisted') {
      return (
        <Badge variant="outline" className="text-[11px] gap-1">
          <EyeOff className="h-3 w-3" /> Unlisted
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-[11px] gap-1">
        <Globe className="h-3 w-3" /> Public
      </Badge>
    );
  };

  const renderCommunityCard = (comm: CommunitySummary) => {
    const status = comm.myMembership?.status || comm.membershipStatus;
    const isJoined = status === 'active';
    const isPending = status === 'pending';

    return (
      <Card
        key={comm._id}
        className="bg-white dark:bg-card border-slate-200/90 shadow-xs hover:border-primary/40 transition-colors flex flex-col overflow-hidden"
      >
        {comm.coverImage ? (
          <div className="h-28 bg-slate-100 overflow-hidden">
            <img src={comm.coverImage} alt={comm.name} className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className="h-16 bg-slate-900/95 px-5 flex items-center justify-between text-white">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-300">
              {comm.category}
            </span>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>
        )}

        <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <Link
                to={`/communities/${comm.slug}`}
                className="font-bold text-base text-slate-900 dark:text-foreground hover:text-primary line-clamp-1"
              >
                {comm.name}
              </Link>
              {renderVisibilityBadge(comm.visibility)}
            </div>

            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
              {comm.description}
            </p>

            {Array.isArray(comm.tags) && comm.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {comm.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[10px] font-normal px-2 py-0">
                    #{tag}
                  </Badge>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-1">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" /> {comm.memberCount} members
              </span>
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" /> {comm.spaceCount} spaces
              </span>
              {(comm.unreadSpacesCount || 0) > 0 && (
                <Badge className="text-[10px] px-1.5 py-0">{comm.unreadSpacesCount} new</Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-border">
            {isJoined ? (
              <Button size="sm" className="flex-1" asChild>
                <Link to={`/communities/${comm.slug}`}>
                  Open Workspace
                  <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                </Link>
              </Button>
            ) : isPending ? (
              <Button size="sm" variant="secondary" className="flex-1" disabled>
                <Clock className="h-3.5 w-3.5 mr-1.5" />
                Pending Approval
              </Button>
            ) : comm.membershipPolicy === 'invite_only' ? (
              <Button size="sm" variant="outline" className="flex-1" onClick={() => handlePreview(comm)}>
                Preview (Invite Only)
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={joiningId === comm._id}
                  onClick={() => handleJoin(comm)}
                >
                  {comm.membershipPolicy === 'approval' ? 'Request to Join' : 'Join Community'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => handlePreview(comm)}>
                  Preview
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const recommendedList = communities
    .filter((c) => !c.myMembership || c.myMembership.status !== 'active')
    .slice(0, 9);

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-14 max-w-7xl">
        {/* Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pb-6 border-b border-slate-200/80 dark:border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary mb-1.5">
              <Compass className="h-3.5 w-3.5" />
              Communities &amp; Spaces
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-foreground">
              Student Communities
            </h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              Join structured subject communities with focused channels, Q&amp;A threads, shared resources, and live events.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="outline" size="sm" asChild>
              <Link to="/community">Global Feed</Link>
            </Button>
            <Button size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4 mr-1.5" />
              Create Community
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="overflow-x-auto pb-2 mb-6">
            <TabsList className="inline-flex h-10 bg-white dark:bg-card border border-slate-200 dark:border-border p-1 rounded-xl">
              <TabsTrigger value="discover" className="rounded-lg px-4 text-sm">Discover Communities</TabsTrigger>
              <TabsTrigger value="mine" className="rounded-lg px-4 text-sm">
                My Communities
                {myCommunities.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-[11px] px-1.5 py-0">
                    {myCommunities.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="recommended" className="rounded-lg px-4 text-sm">Recommended</TabsTrigger>
              <TabsTrigger value="categories" className="rounded-lg px-4 text-sm">Categories</TabsTrigger>
              <TabsTrigger value="invitations" className="rounded-lg px-4 text-sm">
                Invitations
                {invitations.length > 0 && (
                  <Badge className="ml-2 text-[11px] px-1.5 py-0">{invitations.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* 1. DISCOVER */}
          <TabsContent value="discover" className="space-y-6 mt-0">
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardContent className="p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search communities by topic, subject, tag, or skill..."
                    className="pl-9 bg-[#F6F8FC] dark:bg-background"
                  />
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="w-[180px] bg-[#F6F8FC] dark:bg-background">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      {CATEGORY_OPTIONS.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                    <SelectTrigger className="w-[160px] bg-[#F6F8FC] dark:bg-background">
                      <SelectValue placeholder="Department" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Departments</SelectItem>
                      {(filterMeta?.departments || []).map((d) => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                    <SelectTrigger className="w-[155px] bg-[#F6F8FC] dark:bg-background">
                      <SelectValue placeholder="Sort" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recommended">Recommended</SelectItem>
                      <SelectItem value="popular">Most Popular</SelectItem>
                      <SelectItem value="active">Recently Active</SelectItem>
                      <SelectItem value="newest">Newest</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Skeleton key={n} className="h-64 w-full rounded-2xl" />
                ))}
              </div>
            ) : communities.length === 0 ? (
              <EmptyState
                icon={Compass}
                title="No communities found"
                description="Create the first community for your subject or clear your filters to browse all communities."
                actionLabel="Create Community"
                onAction={handleOpenCreate}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {communities.map(renderCommunityCard)}
              </div>
            )}
          </TabsContent>

          {/* 2. MY COMMUNITIES */}
          <TabsContent value="mine" className="space-y-6 mt-0">
            {!user ? (
              <EmptyState
                icon={Users}
                title="Sign in to view your communities"
                description="Join communities to participate in spaces, Q&A, and community events."
                actionLabel="Sign In"
                onAction={() => navigate('/auth?redirect=/communities?tab=mine')}
              />
            ) : myCommunities.length === 0 && pendingCommunities.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="You haven't joined any communities yet"
                description="Browse subject communities tailored to your degree and skills, or start your own."
                actionLabel="Discover Communities"
                onAction={() => setActiveTab('discover')}
              />
            ) : (
              <>
                {pendingCommunities.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                      Pending Approval ({pendingCommunities.length})
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {pendingCommunities.map(renderCommunityCard)}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {myCommunities.map(renderCommunityCard)}
                </div>
              </>
            )}
          </TabsContent>

          {/* 3. RECOMMENDED */}
          <TabsContent value="recommended" className="space-y-5 mt-0">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>Matched against your department, skills, and community activity</span>
            </div>
            {recommendedList.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No new recommendations right now"
                description="You have explored or joined the available public communities."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {recommendedList.map(renderCommunityCard)}
              </div>
            )}
          </TabsContent>

          {/* 4. CATEGORIES */}
          <TabsContent value="categories" className="mt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CATEGORY_OPTIONS.map((catName) => {
                const match = categories.find((c) => (c?.name || '').toLowerCase() === catName.toLowerCase());
                return (
                  <Card
                    key={catName}
                    className="bg-white dark:bg-card border-slate-200/90 hover:border-primary/40 cursor-pointer transition-colors"
                    onClick={() => {
                      setCategoryFilter(catName);
                      setActiveTab('discover');
                    }}
                  >
                    <CardContent className="p-5 space-y-2">
                      <BookOpen className="h-5 w-5 text-primary" />
                      <h3 className="font-semibold text-base">{catName}</h3>
                      <p className="text-xs text-muted-foreground">
                        {match?.count || 0} communities · {match?.members || 0} members
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* 5. INVITATIONS */}
          <TabsContent value="invitations" className="mt-0">
            {invitations.length === 0 ? (
              <EmptyState
                icon={Mail}
                title="No pending community invitations"
                description="When someone invites you directly to a community or private space, it will appear here."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {invitations.map((inv: any) => (
                  <Card key={inv._id} className="bg-white dark:bg-card border-slate-200/90">
                    <CardContent className="p-5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-base truncate">
                          {inv.community?.name || 'Community Invitation'}
                        </h3>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          Invited by {inv.inviter?.full_name || inv.inviter?.username || 'Moderator'} ·{' '}
                          {inv.community?.category}
                        </p>
                      </div>
                      <Button size="sm" asChild>
                        <Link to={`/invite/${inv.token}`}>Accept / View</Link>
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      {/* CREATE COMMUNITY DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create a Student Community</DialogTitle>
            <DialogDescription>
              Starter spaces (Announcements, General Discussion, Questions &amp; Answers) will be created automatically.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4 pt-2">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="comm-name">Community Name *</Label>
                <Input
                  id="comm-name"
                  required
                  value={form.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      name: val,
                      slug: val.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
                    }));
                  }}
                  placeholder="e.g. Web Development Guild"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="comm-slug">URL Slug *</Label>
                <Input
                  id="comm-slug"
                  required
                  value={form.slug}
                  onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="web-development-guild"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="comm-desc">Description *</Label>
              <Textarea
                id="comm-desc"
                required
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe who this community is for and what members share together."
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Category *</Label>
                <Select value={form.category} onValueChange={(v) => setForm((p) => ({ ...p, category: v }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="comm-dept">Department (optional)</Label>
                <Input
                  id="comm-dept"
                  value={form.department}
                  onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                  placeholder="Computer Science"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="comm-subj">Subject (optional)</Label>
                <Input
                  id="comm-subj"
                  value={form.subject}
                  onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                  placeholder="Full-Stack Web"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Visibility</Label>
                <Select value={form.visibility} onValueChange={(v) => setForm((p) => ({ ...p, visibility: v as any }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">Public (Listed &amp; discoverable)</SelectItem>
                    <SelectItem value="private">Private (Members access workspace)</SelectItem>
                    <SelectItem value="unlisted">Unlisted (Invite or link only)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Membership Policy</Label>
                <Select
                  value={form.membershipPolicy}
                  onValueChange={(v) => setForm((p) => ({ ...p, membershipPolicy: v as any }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open Membership</SelectItem>
                    <SelectItem value="approval">Approval Required</SelectItem>
                    <SelectItem value="invite_only">Invitation Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="comm-tags">Tags (comma-separated)</Label>
                <Input
                  id="comm-tags"
                  value={form.tags}
                  onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
                  placeholder="React, Node.js, TypeScript"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="comm-cover">Cover Image URL (optional)</Label>
                <Input
                  id="comm-cover"
                  value={form.coverImage}
                  onChange={(e) => setForm((p) => ({ ...p, coverImage: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="comm-guidelines">Community Guidelines</Label>
              <Textarea
                id="comm-guidelines"
                rows={2}
                value={form.guidelines}
                onChange={(e) => setForm((p) => ({ ...p, guidelines: e.target.value }))}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Create Community
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* COMMUNITY PREVIEW MODAL */}
      <Dialog open={Boolean(previewData)} onOpenChange={(o) => !o && setPreviewData(null)}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          {previewData && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-2 pr-6">
                  <DialogTitle className="text-xl">{previewData.community.name}</DialogTitle>
                  {renderVisibilityBadge(previewData.community.visibility)}
                </div>
                <DialogDescription>
                  {previewData.community.category} · {previewData.community.memberCount} members ·{' '}
                  {previewData.community.spaceCount} spaces
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-sm">
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {previewData.community.description}
                </p>

                {previewData.community.guidelines && (
                  <div className="rounded-xl border bg-muted/40 p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                      Community Guidelines
                    </div>
                    <p className="text-xs leading-relaxed text-foreground">{previewData.community.guidelines}</p>
                  </div>
                )}

                {previewLoading ? (
                  <Skeleton className="h-20 w-full" />
                ) : (
                  <>
                    {Array.isArray(previewData.moderators) && previewData.moderators.length > 0 && (
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Organizers &amp; Moderators
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                          {previewData.moderators.slice(0, 5).map((m: any) => (
                            <Badge key={m._id} variant="secondary" className="text-xs">
                              {m.user?.full_name || m.user?.username} ({m.role})
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {Array.isArray(previewData.upcomingEvents) && previewData.upcomingEvents.length > 0 && (
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Upcoming Sessions &amp; Events
                        </h4>
                        <div className="space-y-1.5">
                          {previewData.upcomingEvents.map((ev: any) => (
                            <div key={ev._id} className="text-xs p-2 rounded-lg border flex items-center gap-2">
                              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                              <span className="truncate font-medium">{ev.title}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {previewData.community.lastActivityAt && (
                  <p className="text-xs text-muted-foreground">
                    Last active {formatDistanceToNow(new Date(previewData.community.lastActivityAt), { addSuffix: true })}
                  </p>
                )}
              </div>

              <DialogFooter className="gap-2">
                {previewData.community.visibility === 'public' && (
                  <Button variant="outline" asChild>
                    <Link to={`/communities/${previewData.community.slug}`}>Open Preview</Link>
                  </Button>
                )}
                {previewData.community.membershipPolicy !== 'invite_only' && (
                  <Button
                    disabled={joiningId === previewData.community._id}
                    onClick={() => handleJoin(previewData.community)}
                  >
                    {previewData.community.membershipPolicy === 'approval' ? 'Request to Join' : 'Join Community'}
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
