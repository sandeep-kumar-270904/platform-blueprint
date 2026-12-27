import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/ui/EmptyState';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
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
import {
  SpaceFormDialog,
  ShareCommunityResourceDialog,
} from '@/components/communities/SpaceDialogs';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import {
  fetchCommunityWorkspace,
  joinCommunity,
  leaveCommunity,
  updateCommunitySettings,
  updateCommunitySpace,
  reorderCommunitySpaces,
  markSpaceVisited,
  fetchCommunityDiscussions,
  createCommunityDiscussion,
  fetchDiscussionThread,
  updateDiscussion,
  deleteDiscussion,
  reactToDiscussion,
  toggleBookmarkDiscussion,
  addDiscussionComment,
  acceptQuestionAnswer,
  fetchCommunityMembers,
  manageCommunityMember,
  transferCommunityOwnership,
  createCommunityInvite,
  fetchCommunityInvites,
  fetchCommunityResources,
  deleteCommunityResource,
  fetchCommunitySessions,
  linkCommunitySession,
  linkCommunityStudyGroup,
  fetchCommunityModeration,
  performModerationAction,
  submitCommunityReport,
  fetchCommunityLinkOptions,
  CommunitySummary,
  SpaceItem,
  CommunityDiscussion,
  CommunityCommentItem,
  CommunityResourceItem,
} from '@/hooks/usePhase2Communities';
import {
  fetchConnections,
  sendConnectionRequest,
  revokeInvite,
  ConnectionRecord,
} from '@/hooks/usePhase1Social';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Menu,
  Hash,
  Megaphone,
  HelpCircle,
  BookOpen,
  Rocket,
  Calendar,
  Lock,
  Plus,
  Search,
  Pin,
  Pencil,
  Bookmark,
  ThumbsUp,
  Sparkles,
  Award,
  MessageSquare,
  CheckCircle2,
  Flag,
  Trash2,
  Users,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Settings,
  Archive,
  RotateCcw,
  UserPlus,
  Copy,
  Ban,
  ExternalLink,
  Send,
  Radio,
  Loader2,
  Check,
  X,
  Link2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

type WorkspaceSection =
  | 'overview'
  | 'space'
  | 'resources'
  | 'members'
  | 'sessions'
  | 'about'
  | 'moderation'
  | 'settings';

const SPACE_ICONS: Record<SpaceItem['type'], any> = {
  general: Hash,
  announcements: Megaphone,
  qa: HelpCircle,
  resources: BookOpen,
  showcase: Rocket,
  events: Calendar,
};

export default function CommunityWorkspace() {
  const { idOrSlug } = useParams<{ idOrSlug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const socket = useSocket();
  const myId = user?.id || user?._id || '';

  const initialSpaceParam = searchParams.get('space');
  const initialTabParam = searchParams.get('tab') as WorkspaceSection | null;
  const initialPostParam = searchParams.get('post');
  const inviteTokenParam = searchParams.get('inviteToken');

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<{
    community: CommunitySummary;
    spaces: SpaceItem[];
    moderators: any[];
    myMembership: { status: string; role: string } | null;
    myRole: 'owner' | 'admin' | 'moderator' | 'member' | null;
    isRestrictedPreview: boolean;
    pendingRequestsCount: number;
    upcomingEvents: any[];
    upcomingClassrooms: any[];
    relatedStudyGroups: any[];
  } | null>(null);

  const [activeSection, setActiveSection] = useState<WorkspaceSection>(
    initialTabParam || (initialSpaceParam ? 'space' : 'overview')
  );
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(initialSpaceParam);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Discussions state
  const [discussions, setDiscussions] = useState<CommunityDiscussion[]>([]);
  const [discLoading, setDiscLoading] = useState(false);
  const [discSort, setDiscSort] = useState<'latest' | 'popular' | 'unanswered' | 'pinned' | 'following'>('latest');
  const [discTypeFilter, setDiscTypeFilter] = useState('all');
  const [discSearch, setDiscSearch] = useState('');

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postType, setPostType] = useState<CommunityDiscussion['postType']>('discussion');
  const [postTags, setPostTags] = useState('');
  const [linkedTeamId, setLinkedTeamId] = useState('none');
  const [linkedGroupId, setLinkedGroupId] = useState('none');
  const [posting, setPosting] = useState(false);
  const [linkOptions, setLinkOptions] = useState<{
    teams: any[];
    groups: any[];
    learningResources: any[];
    notes: any[];
    events?: any[];
    classrooms?: any[];
  }>({ teams: [], groups: [], learningResources: [], notes: [], events: [], classrooms: [] });

  // Edit Post modal state
  const [editingPost, setEditingPost] = useState<CommunityDiscussion | null>(null);
  const [editPostTitle, setEditPostTitle] = useState('');
  const [editPostContent, setEditPostContent] = useState('');
  const [editPostTags, setEditPostTags] = useState('');
  const [savingPostEdit, setSavingPostEdit] = useState(false);

  // Member sanction (warn / ban), invite email, session/group linking, ownership transfer
  const [sanctionTarget, setSanctionTarget] = useState<{ user: any; mode: 'warn' | 'ban' } | null>(null);
  const [sanctionReason, setSanctionReason] = useState('');
  const [inviteEmailInput, setInviteEmailInput] = useState('');
  const [inviteRoleInput, setInviteRoleInput] = useState<'member' | 'moderator'>('member');
  const [linkSessionOpen, setLinkSessionOpen] = useState(false);
  const [linkSessionType, setLinkSessionType] = useState<'event' | 'classroom'>('event');
  const [linkSessionTargetId, setLinkSessionTargetId] = useState('');
  const [linkGroupOpen, setLinkGroupOpen] = useState(false);
  const [linkGroupTargetId, setLinkGroupTargetId] = useState('');
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferConfirmOpen, setTransferConfirmOpen] = useState(false);

  // Thread Drawer / Modal
  const [threadPost, setThreadPost] = useState<CommunityDiscussion | null>(null);
  const [threadComments, setThreadComments] = useState<CommunityCommentItem[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replySubmitting, setReplySubmitting] = useState(false);

  // Resources, Members, Sessions, Moderation, Invites
  const [resources, setResources] = useState<CommunityResourceItem[]>([]);
  const [resourceSearch, setResourceSearch] = useState('');
  const [shareResourceOpen, setShareResourceOpen] = useState(false);

  const [membersData, setMembersData] = useState<{ members: any[]; pendingRequests: any[]; bannedMembers: any[] }>({
    members: [],
    pendingRequests: [],
    bannedMembers: [],
  });
  const [memberSearch, setMemberSearch] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [myConnections, setMyConnections] = useState<ConnectionRecord[]>([]);
  const [commInvites, setCommInvites] = useState<any[]>([]);
  const [shareInviteUrl, setShareInviteUrl] = useState<string | null>(null);

  const [sessionsData, setSessionsData] = useState<{ events: any[]; classrooms: any[] }>({
    events: [],
    classrooms: [],
  });

  const [moderationData, setModerationData] = useState<{ reports: any[]; logs: any[] }>({
    reports: [],
    logs: [],
  });

  // Space & Report Modals
  const [spaceDialogOpen, setSpaceDialogOpen] = useState(false);
  const [editingSpace, setEditingSpace] = useState<SpaceItem | null>(null);
  const [reportTarget, setReportTarget] = useState<{ contentType: string; contentId: string; label: string } | null>(null);
  const [reportReason, setReportReason] = useState('spam');
  const [reportNotes, setReportNotes] = useState('');
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  // Settings Form
  const [settingsForm, setSettingsForm] = useState({
    name: '',
    description: '',
    guidelines: '',
    visibility: 'public',
    membershipPolicy: 'open',
    moderatorsCanManageSpaces: false,
    moderatorsCanApproveMembers: true,
  });

  const loadWorkspace = useCallback(async () => {
    if (!idOrSlug) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await fetchCommunityWorkspace(idOrSlug, inviteTokenParam);
      setWorkspace(data);
      setSettingsForm({
        name: data.community.name,
        description: data.community.description,
        guidelines: data.community.guidelines || '',
        visibility: data.community.visibility,
        membershipPolicy: data.community.membershipPolicy,
        moderatorsCanManageSpaces: Boolean(data.community.permissionsConfig?.moderatorsCanManageSpaces),
        moderatorsCanApproveMembers: data.community.permissionsConfig?.moderatorsCanApproveMembers !== false,
      });

      if (!selectedSpaceId && data.spaces.length > 0) {
        const defaultSp = data.spaces.find((s) => s.isDefault) || data.spaces[0];
        setSelectedSpaceId(defaultSp._id);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load community workspace.');
    } finally {
      setLoading(false);
    }
  }, [idOrSlug, inviteTokenParam]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const community = workspace?.community || null;
  const communityId = community?._id || '';
  const myRole = workspace?.myRole || null;
  const isStaff = Boolean(myRole && ['owner', 'admin', 'moderator'].includes(myRole));
  const isAdminOrOwner = Boolean(myRole && ['owner', 'admin'].includes(myRole));
  const canManageSpacesHere =
    isAdminOrOwner ||
    (myRole === 'moderator' && Boolean(community?.permissionsConfig?.moderatorsCanManageSpaces));

  const activeSpace = workspace?.spaces.find((s) => s._id === selectedSpaceId) || null;

  const loadDiscussions = useCallback(async () => {
    if (!communityId || workspace?.isRestrictedPreview) return;
    try {
      setDiscLoading(true);
      const list = await fetchCommunityDiscussions(communityId, {
        spaceId: activeSection === 'space' && selectedSpaceId ? selectedSpaceId : undefined,
        sort: discSort,
        postType: discTypeFilter,
        q: discSearch || undefined,
      });
      setDiscussions(list);
    } catch {
      // ignore if restricted preview
    } finally {
      setDiscLoading(false);
    }
  }, [communityId, workspace?.isRestrictedPreview, activeSection, selectedSpaceId, discSort, discTypeFilter, discSearch]);

  useEffect(() => {
    if (activeSection === 'overview' || activeSection === 'space') {
      loadDiscussions();
    }
  }, [activeSection, loadDiscussions]);

  // Mark visited when opening a space
  useEffect(() => {
    if (communityId && selectedSpaceId && activeSection === 'space' && myRole) {
      markSpaceVisited(communityId, selectedSpaceId).catch(() => {});
    }
  }, [communityId, selectedSpaceId, activeSection, myRole]);

  // Open linked post from notification URL
  useEffect(() => {
    if (communityId && initialPostParam) {
      openThread(initialPostParam);
    }
  }, [communityId, initialPostParam]);

  // Load section-specific data
  useEffect(() => {
    if (!communityId || workspace?.isRestrictedPreview) return;
    if (activeSection === 'resources') {
      fetchCommunityResources(communityId, { q: resourceSearch || undefined })
        .then(setResources)
        .catch(() => {});
    } else if (activeSection === 'members' && myRole) {
      fetchCommunityMembers(communityId, { search: memberSearch || undefined })
        .then(setMembersData)
        .catch(() => {});
    } else if (activeSection === 'sessions') {
      fetchCommunitySessions(communityId).then(setSessionsData).catch(() => {});
    } else if (activeSection === 'moderation' && isStaff) {
      fetchCommunityModeration(communityId).then(setModerationData).catch(() => {});
    }
  }, [communityId, workspace?.isRestrictedPreview, activeSection, resourceSearch, memberSearch, myRole, isStaff]);

  useEffect(() => {
    if (
      communityId &&
      user &&
      (composerOpen || shareResourceOpen || linkSessionOpen || linkGroupOpen || activeSection === 'settings')
    ) {
      fetchCommunityLinkOptions(communityId).then(setLinkOptions).catch(() => {});
    }
    if (communityId && isAdminOrOwner && activeSection === 'settings') {
      fetchCommunityMembers(communityId).then(setMembersData).catch(() => {});
    }
  }, [communityId, user, composerOpen, shareResourceOpen, linkSessionOpen, linkGroupOpen, activeSection, isAdminOrOwner]);

  useEffect(() => {
    if (inviteOpen && communityId && isStaff) {
      Promise.all([fetchConnections(), fetchCommunityInvites(communityId)])
        .then(([connRes, invs]) => {
          setMyConnections(connRes.connections || []);
          setCommInvites(invs || []);
        })
        .catch(() => {});
    }
  }, [inviteOpen, communityId, isStaff]);

  // Real-time Socket.IO room updates
  useEffect(() => {
    if (!socket || !communityId) return;
    socket.emit('join_community_room', { communityId });

    const onDiscCreated = (payload: any) => {
      if (payload?.communityId === communityId) {
        loadDiscussions();
      }
    };
    const onReactionUpdated = (payload: any) => {
      if (payload?.communityId === communityId) {
        setDiscussions((prev) =>
          prev.map((d) =>
            d._id === payload.postId ? { ...d, like_count: payload.like_count } : d
          )
        );
      }
    };
    const onCommented = (payload: any) => {
      if (payload?.communityId === communityId) {
        setDiscussions((prev) =>
          prev.map((d) =>
            d._id === payload.postId ? { ...d, comment_count: payload.comment_count } : d
          )
        );
        if (threadPost && threadPost._id === payload.postId && payload.comment) {
          setThreadComments((prev) =>
            prev.some((c) => c._id === payload.comment._id) ? prev : [...prev, payload.comment]
          );
        }
      }
    };
    const onSpaceCreated = () => loadWorkspace();

    socket.on('discussion:created', onDiscCreated);
    socket.on('discussion:reaction-updated', onReactionUpdated);
    socket.on('discussion:commented', onCommented);
    socket.on('space:created', onSpaceCreated);

    return () => {
      socket.emit('leave_community_room', communityId);
      socket.off('discussion:created', onDiscCreated);
      socket.off('discussion:reaction-updated', onReactionUpdated);
      socket.off('discussion:commented', onCommented);
      socket.off('space:created', onSpaceCreated);
    };
  }, [socket, communityId, loadDiscussions, loadWorkspace, threadPost]);

  const openThread = async (postId: string) => {
    if (!communityId) return;
    try {
      setThreadLoading(true);
      const data = await fetchDiscussionThread(communityId, postId);
      setThreadPost(data.post);
      setThreadComments(data.comments || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to load discussion');
    } finally {
      setThreadLoading(false);
    }
  };

  const handleSelectSpace = (sp: SpaceItem) => {
    setSelectedSpaceId(sp._id);
    setActiveSection('space');
    setSearchParams({ space: sp._id });
    setMobileNavOpen(false);
    if (sp.type === 'qa') setPostType('question');
    else if (sp.type === 'announcements') setPostType('announcement');
    else if (sp.type === 'showcase') setPostType('showcase');
    else if (sp.type === 'resources') setPostType('resource');
    else setPostType('discussion');
  };

  const handleSwitchSection = (sec: WorkspaceSection) => {
    setActiveSection(sec);
    setSearchParams({ tab: sec });
    setMobileNavOpen(false);
  };

  const handleJoin = async () => {
    if (!community) return;
    if (!user) {
      navigate(`/auth?redirect=/communities/${community.slug}`);
      return;
    }
    try {
      const res = await joinCommunity(community._id);
      toast.success(res.message);
      await loadWorkspace();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to join');
    }
  };

  const handleLeave = async () => {
    if (!community) return;
    try {
      await leaveCommunity(community._id);
      toast.success('Left community');
      setLeaveConfirmOpen(false);
      navigate('/communities');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to leave community');
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!communityId || !postContent.trim()) return;
    try {
      setPosting(true);
      await createCommunityDiscussion(communityId, {
        spaceId: selectedSpaceId,
        title: postTitle.trim(),
        content: postContent.trim(),
        postType,
        tags: postTags.split(',').map((t) => t.trim()).filter(Boolean),
        linkedTeamId: linkedTeamId !== 'none' ? linkedTeamId : null,
        linkedStudyGroupId: linkedGroupId !== 'none' ? linkedGroupId : null,
      });
      toast.success('Discussion published!');
      setPostTitle('');
      setPostContent('');
      setPostTags('');
      setLinkedTeamId('none');
      setLinkedGroupId('none');
      setComposerOpen(false);
      await Promise.all([loadDiscussions(), loadWorkspace()]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to publish post');
    } finally {
      setPosting(false);
    }
  };

  const handleReact = async (postId: string, emoji: string) => {
    if (!communityId || !myRole) {
      toast.error('Join this community to react');
      return;
    }
    try {
      const res = await reactToDiscussion(communityId, postId, emoji);
      setDiscussions((prev) =>
        prev.map((d) => (d._id === postId ? { ...d, like_count: res.like_count, myReaction: res.myReaction } : d))
      );
      if (threadPost && threadPost._id === postId) {
        setThreadPost((prev) => (prev ? { ...prev, like_count: res.like_count, myReaction: res.myReaction } : prev));
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to react');
    }
  };

  const handleBookmark = async (postId: string) => {
    if (!communityId || !user) return;
    try {
      const res = await toggleBookmarkDiscussion(communityId, postId);
      setDiscussions((prev) => prev.map((d) => (d._id === postId ? { ...d, isBookmarked: res.isBookmarked } : d)));
      toast.success(res.isBookmarked ? 'Saved to bookmarks' : 'Removed from bookmarks');
    } catch {
      toast.error('Failed to toggle bookmark');
    }
  };

  const handlePinLock = async (post: CommunityDiscussion, updates: { is_pinned?: boolean; isLocked?: boolean }) => {
    if (!communityId) return;
    try {
      await updateDiscussion(communityId, post._id, updates);
      toast.success('Post updated');
      loadDiscussions();
      if (threadPost?._id === post._id) openThread(post._id);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Action failed');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!communityId) return;
    try {
      await deleteDiscussion(communityId, postId);
      toast.success('Post deleted');
      setDiscussions((prev) => prev.filter((d) => d._id !== postId));
      if (threadPost?._id === postId) setThreadPost(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!communityId || !threadPost || !replyText.trim()) return;
    try {
      setReplySubmitting(true);
      const res = await addDiscussionComment(communityId, threadPost._id, replyText.trim(), replyToId);
      setThreadComments((prev) => [...prev, res.comment]);
      setReplyText('');
      setReplyToId(null);
      setDiscussions((prev) =>
        prev.map((d) => (d._id === threadPost._id ? { ...d, comment_count: res.comment_count } : d))
      );
      toast.success('Reply posted');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to post reply');
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleAcceptAnswer = async (commentId: string) => {
    if (!communityId || !threadPost) return;
    try {
      await acceptQuestionAnswer(communityId, threadPost._id, commentId);
      toast.success('Accepted answer updated');
      await openThread(threadPost._id);
      loadDiscussions();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Cannot accept answer');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!communityId) return;
    try {
      await updateCommunitySettings(communityId, {
        name: settingsForm.name,
        description: settingsForm.description,
        guidelines: settingsForm.guidelines,
        visibility: settingsForm.visibility,
        membershipPolicy: settingsForm.membershipPolicy,
        permissionsConfig: {
          moderatorsCanManageSpaces: settingsForm.moderatorsCanManageSpaces,
          moderatorsCanApproveMembers: settingsForm.moderatorsCanApproveMembers,
        },
      });
      toast.success('Community settings saved');
      loadWorkspace();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update settings');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
        <Header />
        <div className="container mx-auto px-4 pt-24 max-w-7xl space-y-4">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <div className="grid lg:grid-cols-12 gap-5">
            <Skeleton className="h-96 lg:col-span-3 rounded-2xl" />
            <Skeleton className="h-96 lg:col-span-6 rounded-2xl" />
            <Skeleton className="h-96 lg:col-span-3 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !workspace || !community) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
        <Header />
        <div className="container mx-auto px-4 pt-28 max-w-md text-center space-y-4">
          <Lock className="h-10 w-10 text-muted-foreground mx-auto" />
          <h1 className="text-xl font-bold">{errorMsg || 'Community not found'}</h1>
          <Button asChild>
            <Link to="/communities">Back to Communities</Link>
          </Button>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="space-y-5">
      <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-border">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-bold text-base leading-snug">{community.name}</h2>
          <Badge variant="outline" className="text-[10px] capitalize shrink-0">
            {community.visibility}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {community.memberCount} members · {community.category}
        </p>
        {myRole ? (
          <div className="flex items-center justify-between pt-1">
            <Badge variant="secondary" className="text-[11px] capitalize">
              Role: {myRole}
            </Badge>
            {myRole !== 'owner' && (
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(true)}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                Leave
              </button>
            )}
          </div>
        ) : workspace.myMembership?.status === 'pending' ? (
          <Badge variant="secondary" className="w-full justify-center py-1">
            Join Request Pending
          </Badge>
        ) : community.membershipPolicy !== 'invite_only' ? (
          <Button size="sm" className="w-full mt-1" onClick={handleJoin}>
            {community.membershipPolicy === 'approval' ? 'Request to Join' : 'Join Community'}
          </Button>
        ) : null}
      </div>

      {/* Primary Community Navigation */}
      <nav aria-label="Community navigation" className="space-y-1">
        {[
          { id: 'overview', label: 'Overview', icon: Sparkles },
          { id: 'resources', label: 'Resources', icon: BookOpen },
          { id: 'members', label: 'Members', icon: Users, badge: workspace.pendingRequestsCount || undefined },
          { id: 'sessions', label: 'Events & Sessions', icon: Calendar },
          { id: 'about', label: 'About & Guidelines', icon: Shield },
          ...(isStaff ? [{ id: 'moderation', label: 'Moderation', icon: Flag }] : []),
          ...(isAdminOrOwner ? [{ id: 'settings', label: 'Settings', icon: Settings }] : []),
        ].map((navItem) => {
          const Icon = navItem.icon;
          const active = activeSection === navItem.id;
          return (
            <button
              key={navItem.id}
              type="button"
              onClick={() => handleSwitchSection(navItem.id as WorkspaceSection)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? 'bg-primary/10 text-primary'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-muted/50'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{navItem.label}</span>
              </span>
              {navItem.badge ? (
                <Badge className="h-5 px-1.5 text-[10px]">{navItem.badge}</Badge>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Spaces List */}
      {!workspace.isRestrictedPreview && (
        <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-border">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Spaces
            </span>
            {canManageSpacesHere && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                aria-label="Create Space"
                onClick={() => {
                  setEditingSpace(null);
                  setSpaceDialogOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <div className="space-y-1">
            {workspace.spaces
              .filter((s) => !s.isArchived)
              .map((sp) => {
                const Icon = SPACE_ICONS[sp.type] || Hash;
                const active = activeSection === 'space' && selectedSpaceId === sp._id;
                return (
                  <button
                    key={sp._id}
                    type="button"
                    onClick={() => handleSelectSpace(sp)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-muted/50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{sp.name}</span>
                      {sp.visibility !== 'all_members' && (
                        <Lock className="h-3 w-3 shrink-0 opacity-75" />
                      )}
                    </span>
                    {sp.hasUnread && !active && (
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" aria-label="Unread activity" />
                    )}
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-14 max-w-7xl">
        {/* Top Breadcrumb + Mobile Space Switcher Bar */}
        <div className="flex items-center justify-between gap-3 py-3 mb-4 border-b border-slate-200/80 dark:border-border">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="sm" className="-ml-2" asChild>
              <Link to="/communities">
                <ArrowLeft className="h-4 w-4 mr-1" /> Communities
              </Link>
            </Button>
            <span className="text-muted-foreground">/</span>
            <span className="font-semibold text-sm truncate">{community.name}</span>
            {activeSection === 'space' && activeSpace && (
              <>
                <span className="text-muted-foreground hidden sm:inline">/</span>
                <span className="text-xs font-medium text-primary hidden sm:inline truncate">
                  #{activeSpace.name}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isStaff && (
              <Button size="sm" variant="outline" onClick={() => setInviteOpen(true)} className="hidden sm:inline-flex">
                <UserPlus className="h-4 w-4 mr-1.5" /> Invite
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="h-4 w-4 mr-1.5" />
              Spaces &amp; Menu
            </Button>
          </div>
        </div>

        {/* Mobile Sheet Drawer */}
        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" className="w-80 overflow-y-auto">
            <SheetHeader className="pb-3">
              <SheetTitle>{community.name}</SheetTitle>
            </SheetHeader>
            {sidebarContent}
          </SheetContent>
        </Sheet>

        {/* Main 3-Column Desktop Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 bg-white dark:bg-card rounded-2xl border border-slate-200/90 p-4 sticky top-20 shadow-xs">
            {sidebarContent}
          </aside>

          {/* Center Content Area */}
          <section className="lg:col-span-9 xl:col-span-6 space-y-5 min-w-0">
            {workspace.isRestrictedPreview ? (
              <Card className="bg-white dark:bg-card border-slate-200/90">
                <CardContent className="p-8 text-center space-y-4">
                  <Lock className="h-10 w-10 text-muted-foreground mx-auto" />
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold">{community.name}</h2>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                      {community.description}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {community.membershipPolicy === 'invite_only'
                      ? 'This private community is invite-only.'
                      : 'This community is private. Request membership to view spaces and participate in discussions.'}
                  </p>
                  {community.membershipPolicy !== 'invite_only' &&
                    workspace.myMembership?.status !== 'pending' && (
                      <Button onClick={handleJoin}>Request to Join</Button>
                    )}
                </CardContent>
              </Card>
            ) : (
              <>
                {/* OVERVIEW / SPACE DISCUSSIONS */}
                {(activeSection === 'overview' || activeSection === 'space') && (
                  <>
                    {/* Active Space or Overview Banner */}
                    <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                      <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-lg sm:text-xl font-bold truncate">
                              {activeSection === 'space' && activeSpace
                                ? activeSpace.name
                                : `${community.name} Overview`}
                            </h1>
                            {activeSection === 'space' && activeSpace?.postingPermission === 'staff_only' && (
                              <Badge variant="outline" className="text-[11px]">Announcements Only</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {activeSection === 'space' && activeSpace
                              ? activeSpace.description || `Space channel for ${activeSpace.type}`
                              : community.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {activeSection === 'space' && activeSpace && canManageSpacesHere && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingSpace(activeSpace);
                                setSpaceDialogOpen(true);
                              }}
                            >
                              Manage Space
                            </Button>
                          )}
                          {myRole && (
                            <Button size="sm" onClick={() => setComposerOpen(true)}>
                              <Plus className="h-4 w-4 mr-1" /> New Post
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Space Toolbar: Search + Sort + Post Type */}
                    <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center bg-white dark:bg-card p-3 rounded-xl border border-slate-200/90">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          value={discSearch}
                          onChange={(e) => setDiscSearch(e.target.value)}
                          placeholder="Search posts, questions, #tags..."
                          className="pl-9 h-9 bg-[#F6F8FC] dark:bg-background"
                        />
                      </div>
                      <Select value={discSort} onValueChange={(v) => setDiscSort(v as any)}>
                        <SelectTrigger className="w-[165px] h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="latest">Latest</SelectItem>
                          <SelectItem value="popular">Popular</SelectItem>
                          <SelectItem value="unanswered">Unanswered Q&amp;A</SelectItem>
                          <SelectItem value="pinned">Pinned</SelectItem>
                          {user && <SelectItem value="following">Following</SelectItem>}
                        </SelectContent>
                      </Select>
                      <Select value={discTypeFilter} onValueChange={setDiscTypeFilter}>
                        <SelectTrigger className="w-[140px] h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Types</SelectItem>
                          <SelectItem value="discussion">Discussions</SelectItem>
                          <SelectItem value="question">Questions</SelectItem>
                          <SelectItem value="announcement">Announcements</SelectItem>
                          <SelectItem value="showcase">Showcases</SelectItem>
                          <SelectItem value="resource">Resources</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Posts Feed */}
                    {discLoading ? (
                      <div className="space-y-4">
                        <Skeleton className="h-36 w-full rounded-2xl" />
                        <Skeleton className="h-36 w-full rounded-2xl" />
                      </div>
                    ) : discussions.length === 0 ? (
                      <EmptyState
                        icon={MessageSquare}
                        title="No discussions here yet"
                        description="Start a conversation, ask a question, or share a resource with the community."
                        actionLabel={myRole ? 'Create First Post' : undefined}
                        onAction={myRole ? () => setComposerOpen(true) : undefined}
                      />
                    ) : (
                      <div className="space-y-4">
                        {discussions.map((post) => {
                          const author = post.user_id;
                          const authorName = author?.full_name || author?.username || 'Student';
                          const spaceLabel = typeof post.spaceId === 'object' ? post.spaceId?.name : null;
                          const canDeleteThis = author?._id === myId || isStaff;

                          return (
                            <Card key={post._id} className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                              <CardContent className="p-5 space-y-3">
                                {/* Header */}
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <Link to={`/profile/${author?._id}`}>
                                      <Avatar className="h-9 w-9 border">
                                        <AvatarImage src={author?.avatar_url} />
                                        <AvatarFallback>{authorName.charAt(0).toUpperCase()}</AvatarFallback>
                                      </Avatar>
                                    </Link>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <Link
                                          to={`/profile/${author?._id}`}
                                          className="text-sm font-semibold hover:text-primary truncate"
                                        >
                                          {authorName}
                                        </Link>
                                        <Badge variant="outline" className="text-[10px] capitalize">
                                          {post.postType}
                                        </Badge>
                                        {spaceLabel && (
                                          <Badge variant="secondary" className="text-[10px]">
                                            #{spaceLabel}
                                          </Badge>
                                        )}
                                        {post.is_pinned && (
                                          <Badge className="text-[10px] bg-amber-500 text-white">
                                            <Pin className="h-2.5 w-2.5 mr-1" /> Pinned
                                          </Badge>
                                        )}
                                        {post.isAnswered && (
                                          <Badge className="text-[10px] bg-emerald-600 text-white">
                                            <CheckCircle2 className="h-2.5 w-2.5 mr-1" /> Answered
                                          </Badge>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-muted-foreground">
                                        {formatDistanceToNow(new Date(post.createdAt), { addSuffix: true })}
                                        {post.isLocked && ' · Locked'}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    {isStaff && (
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7"
                                        title={post.is_pinned ? 'Unpin' : 'Pin'}
                                        onClick={() => handlePinLock(post, { is_pinned: !post.is_pinned })}
                                      >
                                        <Pin className={`h-3.5 w-3.5 ${post.is_pinned ? 'text-amber-500' : ''}`} />
                                      </Button>
                                    )}
                                    {author?._id === myId && (
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7"
                                        title="Edit post"
                                        onClick={() => {
                                          setEditingPost(post);
                                          setEditPostTitle(post.title || '');
                                          setEditPostContent(post.content || '');
                                          setEditPostTags((post.tags || []).join(', '));
                                        }}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      title="Bookmark"
                                      onClick={() => handleBookmark(post._id)}
                                    >
                                      <Bookmark className={`h-3.5 w-3.5 ${post.isBookmarked ? 'fill-primary text-primary' : ''}`} />
                                    </Button>
                                    {myRole && (
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7 text-muted-foreground hover:text-amber-600"
                                        title="Report post"
                                        onClick={() =>
                                          setReportTarget({
                                            contentType: 'community_post',
                                            contentId: post._id,
                                            label: post.title || 'this post',
                                          })
                                        }
                                      >
                                        <Flag className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                    {canDeleteThis && (
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                        title="Delete post"
                                        onClick={() => handleDeletePost(post._id)}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                {/* Body */}
                                <button
                                  type="button"
                                  onClick={() => openThread(post._id)}
                                  className="w-full text-left space-y-1.5"
                                >
                                  {post.title && (
                                    <h3 className="text-base font-bold text-slate-900 dark:text-foreground hover:text-primary">
                                      {post.title}
                                    </h3>
                                  )}
                                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap line-clamp-4">
                                    {post.content}
                                  </p>
                                </button>

                                {/* Cross-module Links (Teams / Study Groups) */}
                                {(post.linkedTeamId || post.linkedStudyGroupId) && (
                                  <div className="flex flex-wrap gap-2 pt-1">
                                    {post.linkedTeamId && (
                                      <Link
                                        to={`/team-hunt/${post.linkedTeamId._id}`}
                                        className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border bg-muted/40 hover:border-primary"
                                      >
                                        <Rocket className="h-3 w-3 text-primary" />
                                        Team: {post.linkedTeamId.title}
                                      </Link>
                                    )}
                                    {post.linkedStudyGroupId && (
                                      <Link
                                        to={`/study-groups/${post.linkedStudyGroupId._id}`}
                                        className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border bg-muted/40 hover:border-primary"
                                      >
                                        <BookOpen className="h-3 w-3 text-primary" />
                                        Study Group: {post.linkedStudyGroupId.name}
                                      </Link>
                                    )}
                                  </div>
                                )}

                                {Array.isArray(post.tags) && post.tags.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {post.tags.map((t) => (
                                      <Badge key={t} variant="outline" className="text-[11px] font-normal">
                                        #{t}
                                      </Badge>
                                    ))}
                                  </div>
                                )}

                                {/* Reactions & Comments Footer */}
                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-border">
                                  <div className="flex items-center gap-1.5">
                                    {[
                                      { key: 'like', label: 'Like', icon: ThumbsUp },
                                      { key: 'helpful', label: 'Helpful', icon: Sparkles },
                                      { key: 'insightful', label: 'Insightful', icon: Award },
                                    ].map((rx) => {
                                      const RxIcon = rx.icon;
                                      const active = post.myReaction === rx.key;
                                      return (
                                        <Button
                                          key={rx.key}
                                          size="sm"
                                          variant={active ? 'secondary' : 'ghost'}
                                          className="h-7 px-2 text-xs gap-1"
                                          onClick={() => handleReact(post._id, rx.key)}
                                        >
                                          <RxIcon className={`h-3.5 w-3.5 ${active ? 'text-primary' : ''}`} />
                                          <span className="hidden sm:inline">{rx.label}</span>
                                        </Button>
                                      );
                                    })}
                                    <span className="text-xs text-muted-foreground ml-1">
                                      {post.like_count || 0}
                                    </span>
                                  </div>

                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2.5 text-xs gap-1.5"
                                    onClick={() => openThread(post._id)}
                                  >
                                    <MessageSquare className="h-3.5 w-3.5" />
                                    <span>{post.comment_count || 0} Replies</span>
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {/* RESOURCES TAB */}
                {activeSection === 'resources' && (
                  <Card className="bg-white dark:bg-card border-slate-200/90">
                    <CardHeader className="flex flex-row items-center justify-between gap-3">
                      <CardTitle className="text-lg">Community Resources</CardTitle>
                      {myRole && (
                        <Button size="sm" onClick={() => setShareResourceOpen(true)}>
                          <Plus className="h-4 w-4 mr-1.5" /> Share Resource
                        </Button>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          value={resourceSearch}
                          onChange={(e) => setResourceSearch(e.target.value)}
                          placeholder="Search community resources..."
                          className="pl-9"
                        />
                      </div>

                      {resources.length === 0 ? (
                        <EmptyState
                          icon={BookOpen}
                          title="No shared resources yet"
                          description="Share helpful tutorials, StudentHub notes, or curated learning resources."
                        />
                      ) : (
                        <div className="space-y-3">
                          {resources.map((res) => {
                            const targetHref =
                              res.resourceType === 'learning_resource' && res.learningResourceId?._id
                                ? `/learning-resources/${res.learningResourceId._id}`
                                : res.resourceType === 'note' && res.noteId?._id
                                ? `/notes?note=${res.noteId._id}`
                                : res.externalUrl || res.fileUrl || '#';
                            const isExternal = targetHref.startsWith('http');
                            return (
                              <div key={res._id} className="p-4 rounded-xl border flex items-start justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {isExternal ? (
                                      <a
                                        href={targetHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-sm text-primary hover:underline inline-flex items-center gap-1"
                                      >
                                        {res.title}
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    ) : (
                                      <Link to={targetHref} className="font-semibold text-sm text-primary hover:underline">
                                        {res.title}
                                      </Link>
                                    )}
                                    <Badge variant="outline" className="text-[10px]">{res.category}</Badge>
                                    {res.space && (
                                      <Badge variant="secondary" className="text-[10px]">#{res.space.name}</Badge>
                                    )}
                                  </div>
                                  {res.description && (
                                    <p className="text-xs text-muted-foreground">{res.description}</p>
                                  )}
                                  <p className="text-[11px] text-muted-foreground">
                                    Shared by {res.sharedBy?.full_name || res.sharedBy?.username || 'Member'}
                                  </p>
                                </div>
                                {(res.sharedBy?._id === myId || isStaff) && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                                    onClick={async () => {
                                      await deleteCommunityResource(communityId, res._id);
                                      setResources((prev) => prev.filter((r) => r._id !== res._id));
                                      toast.success('Resource removed');
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* MEMBERS TAB */}
                {activeSection === 'members' && (
                  <div className="space-y-5">
                    {isStaff && membersData.pendingRequests.length > 0 && (
                      <Card className="bg-white dark:bg-card border-slate-200/90">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base">
                            Pending Join Requests ({membersData.pendingRequests.length})
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2.5">
                          {membersData.pendingRequests.map((reqRow) => (
                            <div key={reqRow._id} className="p-3 rounded-xl border flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <Avatar className="h-9 w-9">
                                  <AvatarImage src={reqRow.user.avatar_url} />
                                  <AvatarFallback>{reqRow.user.full_name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <Link to={`/profile/${reqRow.user._id}`} className="text-sm font-semibold hover:text-primary truncate block">
                                    {reqRow.user.full_name}
                                  </Link>
                                  <p className="text-xs text-muted-foreground truncate">
                                    {reqRow.user.university || 'Student'}
                                  </p>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    await manageCommunityMember(communityId, reqRow.user._id, { action: 'reject' });
                                    toast.info('Request declined');
                                    loadWorkspace();
                                    fetchCommunityMembers(communityId).then(setMembersData);
                                  }}
                                >
                                  <X className="h-4 w-4 text-destructive" />
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    await manageCommunityMember(communityId, reqRow.user._id, { action: 'approve' });
                                    toast.success('Member approved');
                                    loadWorkspace();
                                    fetchCommunityMembers(communityId).then(setMembersData);
                                  }}
                                >
                                  <Check className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    )}

                    <Card className="bg-white dark:bg-card border-slate-200/90">
                      <CardHeader className="flex flex-row items-center justify-between gap-3">
                        <CardTitle className="text-lg">
                          Community Members ({membersData.members.length})
                        </CardTitle>
                        {isStaff && (
                          <Button size="sm" onClick={() => setInviteOpen(true)}>
                            <UserPlus className="h-4 w-4 mr-1.5" /> Invite
                          </Button>
                        )}
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            value={memberSearch}
                            onChange={(e) => setMemberSearch(e.target.value)}
                            placeholder="Search members by name or college..."
                            className="pl-9"
                          />
                        </div>

                        <div className="space-y-2.5">
                          {membersData.members.map((m) => (
                            <div key={m._id} className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <Link to={`/profile/${m.user._id}`} className="relative shrink-0">
                                  <Avatar className="h-10 w-10">
                                    <AvatarImage src={m.user.avatar_url} />
                                    <AvatarFallback>{m.user.full_name.charAt(0).toUpperCase()}</AvatarFallback>
                                  </Avatar>
                                  {m.user.isOnline && (
                                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                                  )}
                                </Link>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Link to={`/profile/${m.user._id}`} className="font-semibold text-sm hover:text-primary truncate">
                                      {m.user.full_name}
                                    </Link>
                                    <Badge variant={m.role === 'owner' ? 'default' : 'secondary'} className="text-[10px] capitalize">
                                      {m.role}
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-muted-foreground truncate">
                                    {[m.user.university, m.user.department].filter(Boolean).join(' · ') || 'StudentHub Member'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 justify-end flex-wrap">
                                {m.user._id !== myId && m.connectionStatus === 'none' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={async () => {
                                      await sendConnectionRequest(m.user._id);
                                      toast.success('Connection request sent');
                                      fetchCommunityMembers(communityId).then(setMembersData);
                                    }}
                                  >
                                    Connect
                                  </Button>
                                )}
                                {m.user._id !== myId && m.connectionStatus === 'connected' && (
                                  <Button size="sm" variant="outline" asChild>
                                    <Link to={`/messages?userId=${m.user._id}`}>Message</Link>
                                  </Button>
                                )}

                                {isAdminOrOwner && m.role !== 'owner' && m.user._id !== myId && (
                                  <Select
                                    value={m.role}
                                    onValueChange={async (nextRole) => {
                                      try {
                                        await manageCommunityMember(communityId, m.user._id, {
                                          action: 'role',
                                          role: nextRole,
                                        });
                                        toast.success('Role updated');
                                        fetchCommunityMembers(communityId).then(setMembersData);
                                      } catch (err: any) {
                                        toast.error(err?.response?.data?.message || 'Role update failed');
                                      }
                                    }}
                                  >
                                    <SelectTrigger className="w-[115px] h-8 text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="member">Member</SelectItem>
                                      <SelectItem value="moderator">Moderator</SelectItem>
                                      {myRole === 'owner' && <SelectItem value="admin">Admin</SelectItem>}
                                    </SelectContent>
                                  </Select>
                                )}

                                {isStaff && m.role !== 'owner' && m.user._id !== myId && (
                                  <>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8 text-muted-foreground hover:text-amber-600"
                                      title="Warn member"
                                      onClick={() => {
                                        setSanctionTarget({ user: m.user, mode: 'warn' });
                                        setSanctionReason('');
                                      }}
                                    >
                                      <ShieldAlert className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                      title="Ban member"
                                      onClick={() => {
                                        setSanctionTarget({ user: m.user, mode: 'ban' });
                                        setSanctionReason('');
                                      }}
                                    >
                                      <Ban className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                      title="Remove member"
                                      onClick={async () => {
                                        await manageCommunityMember(communityId, m.user._id, { action: 'remove' });
                                        toast.success('Member removed');
                                        loadWorkspace();
                                        fetchCommunityMembers(communityId).then(setMembersData);
                                      }}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {isStaff && membersData.bannedMembers.length > 0 && (
                          <div className="pt-4 border-t space-y-2.5">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-destructive">
                              Banned Members ({membersData.bannedMembers.length})
                            </h4>
                            {membersData.bannedMembers.map((bm) => (
                              <div key={bm._id} className="p-3 rounded-xl border border-destructive/25 bg-destructive/5 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold truncate">{bm.user?.full_name || bm.user?.username}</p>
                                  <p className="text-xs text-muted-foreground truncate">
                                    {bm.bannedReason || 'Banned by moderator'}
                                  </p>
                                </div>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    await manageCommunityMember(communityId, bm.user._id, { action: 'unban' });
                                    toast.success('Member unbanned');
                                    fetchCommunityMembers(communityId).then(setMembersData);
                                  }}
                                >
                                  Unban
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* EVENTS & SESSIONS TAB */}
                {activeSection === 'sessions' && (
                  <Card className="bg-white dark:bg-card border-slate-200/90">
                    <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
                      <CardTitle className="text-lg">Events &amp; Virtual Classrooms</CardTitle>
                      <div className="flex flex-wrap gap-2">
                        {isStaff && (
                          <Button size="sm" variant="outline" onClick={() => setLinkSessionOpen(true)}>
                            <Link2 className="h-3.5 w-3.5 mr-1.5" /> Link Existing
                          </Button>
                        )}
                        <Button size="sm" variant="outline" asChild>
                          <Link to="/events/create">Host Event</Link>
                        </Button>
                        <Button size="sm" asChild>
                          <Link to="/classrooms">Open Classrooms</Link>
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                          Community Events ({sessionsData.events.length})
                        </h4>
                        {sessionsData.events.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No upcoming events linked to this community yet.</p>
                        ) : (
                          <div className="grid sm:grid-cols-2 gap-3">
                            {sessionsData.events.map((ev) => (
                              <Link
                                key={ev._id}
                                to={`/events/${ev._id}`}
                                className="p-3.5 rounded-xl border hover:border-primary/40 space-y-1"
                              >
                                <div className="font-semibold text-sm">{ev.title}</div>
                                <div className="text-xs text-muted-foreground">
                                  {new Date(ev.startDate).toLocaleDateString()} · {ev.isVirtual ? 'Virtual' : ev.venue || 'Campus'}
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                          Associated Live Classrooms ({sessionsData.classrooms.length})
                        </h4>
                        {sessionsData.classrooms.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No classrooms linked to this community yet.</p>
                        ) : (
                          <div className="grid sm:grid-cols-2 gap-3">
                            {sessionsData.classrooms.map((cls) => (
                              <Link
                                key={cls._id}
                                to={`/class-preview/${cls._id}`}
                                className="p-3.5 rounded-xl border hover:border-primary/40 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-sm truncate">{cls.title}</span>
                                  <Badge variant="secondary" className="text-[10px] capitalize">{cls.status}</Badge>
                                </div>
                                <div className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Radio className="h-3 w-3 text-primary" />
                                  {new Date(cls.scheduled_at).toLocaleString()}
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* ABOUT TAB */}
                {activeSection === 'about' && (
                  <Card className="bg-white dark:bg-card border-slate-200/90">
                    <CardHeader>
                      <CardTitle className="text-lg">About {community.name}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm">
                      <p className="leading-relaxed">{community.description}</p>
                      <div className="rounded-xl border bg-muted/30 p-4 space-y-1.5">
                        <h4 className="font-semibold flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4 text-primary" />
                          Community Guidelines
                        </h4>
                        <p className="text-muted-foreground whitespace-pre-wrap">{community.guidelines}</p>
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3 pt-2">
                        <div className="p-3 rounded-xl border">
                          <div className="text-xs text-muted-foreground">Category</div>
                          <div className="font-semibold mt-0.5">{community.category}</div>
                        </div>
                        <div className="p-3 rounded-xl border">
                          <div className="text-xs text-muted-foreground">Visibility</div>
                          <div className="font-semibold mt-0.5 capitalize">{community.visibility}</div>
                        </div>
                        <div className="p-3 rounded-xl border">
                          <div className="text-xs text-muted-foreground">Membership Policy</div>
                          <div className="font-semibold mt-0.5 capitalize">{community.membershipPolicy.replace('_', ' ')}</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* MODERATION TAB */}
                {activeSection === 'moderation' && isStaff && (
                  <div className="space-y-5">
                    <Card className="bg-white dark:bg-card border-slate-200/90">
                      <CardHeader>
                        <CardTitle className="text-lg">Reported Content Queue ({moderationData.reports.length})</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {moderationData.reports.length === 0 ? (
                          <p className="text-sm text-muted-foreground py-4 text-center">No moderation reports submitted.</p>
                        ) : (
                          moderationData.reports.map((rep) => (
                            <div key={rep._id} className="p-4 rounded-xl border space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <Badge variant={rep.status === 'pending' ? 'destructive' : 'secondary'} className="text-[10px] capitalize">
                                    {rep.status}
                                  </Badge>
                                  <span className="text-xs text-muted-foreground ml-2">{rep.content_type}</span>
                                  <p className="font-semibold text-sm mt-1">Reason: {rep.reason}</p>
                                  {rep.notes && <p className="text-xs text-muted-foreground">{rep.notes}</p>}
                                </div>
                              </div>
                              {rep.status === 'pending' && (
                                <div className="flex flex-wrap gap-2">
                                  {rep.content_type === 'community_post' && (
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      onClick={async () => {
                                        await performModerationAction(communityId, {
                                          action: 'hide_post',
                                          targetType: 'post',
                                          targetId: rep.content_id,
                                          reportId: rep._id,
                                          reason: rep.reason,
                                        });
                                        toast.success('Post hidden & report resolved');
                                        fetchCommunityModeration(communityId).then(setModerationData);
                                      }}
                                    >
                                      Hide Post
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={async () => {
                                      await performModerationAction(communityId, {
                                        action: 'dismiss_report',
                                        targetType: 'report',
                                        targetId: rep._id,
                                        reportId: rep._id,
                                      });
                                      toast.info('Report dismissed');
                                      fetchCommunityModeration(communityId).then(setModerationData);
                                    }}
                                  >
                                    Dismiss
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>

                    <Card className="bg-white dark:bg-card border-slate-200/90">
                      <CardHeader>
                        <CardTitle className="text-base">Moderation Action History</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {moderationData.logs.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No moderation actions recorded.</p>
                        ) : (
                          moderationData.logs.map((log) => (
                            <div key={log._id} className="text-xs p-2.5 rounded-lg border flex items-center justify-between gap-2">
                              <span>
                                <strong className="capitalize">{log.action.replace('_', ' ')}</strong> by{' '}
                                {log.actor?.full_name || log.actor?.username}
                                {log.reason ? ` — ${log.reason}` : ''}
                              </span>
                              <span className="text-muted-foreground shrink-0">
                                {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                              </span>
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* SETTINGS TAB */}
                {activeSection === 'settings' && isAdminOrOwner && (
                  <div className="space-y-5">
                    <Card className="bg-white dark:bg-card border-slate-200/90">
                      <CardHeader>
                        <CardTitle className="text-lg">Community Settings</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <form onSubmit={handleSaveSettings} className="space-y-4">
                          <div className="space-y-1.5">
                            <Label>Community Name</Label>
                            <Input
                              value={settingsForm.name}
                              onChange={(e) => setSettingsForm((p) => ({ ...p, name: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label>Description</Label>
                            <Textarea
                              rows={3}
                              value={settingsForm.description}
                              onChange={(e) => setSettingsForm((p) => ({ ...p, description: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label>Community Guidelines</Label>
                            <Textarea
                              rows={2}
                              value={settingsForm.guidelines}
                              onChange={(e) => setSettingsForm((p) => ({ ...p, guidelines: e.target.value }))}
                            />
                          </div>
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                              <Label>Visibility</Label>
                              <Select
                                value={settingsForm.visibility}
                                onValueChange={(v) => setSettingsForm((p) => ({ ...p, visibility: v }))}
                              >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="public">Public</SelectItem>
                                  <SelectItem value="private">Private</SelectItem>
                                  <SelectItem value="unlisted">Unlisted</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1.5">
                              <Label>Membership Policy</Label>
                              <Select
                                value={settingsForm.membershipPolicy}
                                onValueChange={(v) => setSettingsForm((p) => ({ ...p, membershipPolicy: v }))}
                              >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="open">Open Membership</SelectItem>
                                  <SelectItem value="approval">Approval Required</SelectItem>
                                  <SelectItem value="invite_only">Invite Only</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          <div className="space-y-3 pt-2 border-t">
                            <div className="flex items-center justify-between">
                              <Label className="font-normal text-sm">Allow Moderators to Create &amp; Archive Spaces</Label>
                              <Switch
                                checked={settingsForm.moderatorsCanManageSpaces}
                                onCheckedChange={(c) =>
                                  setSettingsForm((p) => ({ ...p, moderatorsCanManageSpaces: c }))
                                }
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <Label className="font-normal text-sm">Allow Moderators to Approve Join Requests</Label>
                              <Switch
                                checked={settingsForm.moderatorsCanApproveMembers}
                                onCheckedChange={(c) =>
                                  setSettingsForm((p) => ({ ...p, moderatorsCanApproveMembers: c }))
                                }
                              />
                            </div>
                          </div>

                          <Button type="submit">Save Community Settings</Button>
                        </form>
                      </CardContent>
                    </Card>

                    {/* Manage, Reorder & Archive/Restore Spaces */}
                    <Card className="bg-white dark:bg-card border-slate-200/90">
                      <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-base">Space Management, Order &amp; Archive</CardTitle>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingSpace(null);
                            setSpaceDialogOpen(true);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add Space
                        </Button>
                      </CardHeader>
                      <CardContent className="space-y-2.5">
                        {workspace.spaces.map((sp, spIdx) => (
                          <div key={sp._id} className="p-3 rounded-xl border flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm truncate">{sp.name}</span>
                                <Badge variant="outline" className="text-[10px]">{sp.type}</Badge>
                                {sp.isArchived && <Badge variant="secondary" className="text-[10px]">Archived</Badge>}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                title="Move up"
                                disabled={spIdx === 0}
                                onClick={async () => {
                                  const nextOrder = workspace.spaces.map((item) => item._id);
                                  [nextOrder[spIdx - 1], nextOrder[spIdx]] = [nextOrder[spIdx], nextOrder[spIdx - 1]];
                                  await reorderCommunitySpaces(communityId, nextOrder);
                                  toast.success('Space order updated');
                                  loadWorkspace();
                                }}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                title="Move down"
                                disabled={spIdx === workspace.spaces.length - 1}
                                onClick={async () => {
                                  const nextOrder = workspace.spaces.map((item) => item._id);
                                  [nextOrder[spIdx], nextOrder[spIdx + 1]] = [nextOrder[spIdx + 1], nextOrder[spIdx]];
                                  await reorderCommunitySpaces(communityId, nextOrder);
                                  toast.success('Space order updated');
                                  loadWorkspace();
                                }}
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingSpace(sp);
                                  setSpaceDialogOpen(true);
                                }}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  await updateCommunitySpace(communityId, sp._id, { isArchived: !sp.isArchived });
                                  toast.success(sp.isArchived ? 'Space restored' : 'Space archived');
                                  loadWorkspace();
                                }}
                              >
                                {sp.isArchived ? (
                                  <>
                                    <RotateCcw className="h-3.5 w-3.5 mr-1" /> Restore
                                  </>
                                ) : (
                                  <>
                                    <Archive className="h-3.5 w-3.5 mr-1" /> Archive
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </CardContent>
                    </Card>

                    {/* Owner-Only Ownership Transfer */}
                    {myRole === 'owner' && (
                      <Card className="bg-white dark:bg-card border-amber-300/70 dark:border-amber-500/30">
                        <CardHeader>
                          <CardTitle className="text-base">Transfer Community Ownership</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                          <Select value={transferTargetId} onValueChange={setTransferTargetId}>
                            <SelectTrigger className="flex-1">
                              <SelectValue placeholder="Select an active member..." />
                            </SelectTrigger>
                            <SelectContent>
                              {membersData.members
                                .filter((m) => m.user?._id && m.user._id !== myId)
                                .map((m) => (
                                  <SelectItem key={m.user._id} value={m.user._id}>
                                    {m.user.full_name || m.user.username} ({m.role})
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            variant="destructive"
                            disabled={!transferTargetId}
                            onClick={() => setTransferConfirmOpen(true)}
                          >
                            Transfer Ownership
                          </Button>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Desktop Right Contextual Panel */}
          <aside className="hidden xl:block xl:col-span-3 space-y-5 sticky top-20">
            <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Community Pulse</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-muted-foreground">
                <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                  {community.guidelines}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                  <div>
                    <div className="font-bold text-base text-foreground">{community.memberCount}</div>
                    <div>Members</div>
                  </div>
                  <div>
                    <div className="font-bold text-base text-foreground">{community.discussionCount}</div>
                    <div>Discussions</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {workspace.upcomingEvents.length > 0 && (
              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Upcoming Events</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {workspace.upcomingEvents.map((ev: any) => (
                    <Link
                      key={ev._id}
                      to={`/events/${ev._id}`}
                      className="block p-2.5 rounded-xl border hover:border-primary/40 text-xs"
                    >
                      <div className="font-semibold truncate text-foreground">{ev.title}</div>
                      <div className="text-muted-foreground mt-0.5">
                        {new Date(ev.startDate).toLocaleDateString()}
                      </div>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            )}

            {(workspace.relatedStudyGroups.length > 0 || isStaff) && (
              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-sm font-semibold">Related Study Groups</CardTitle>
                  <div className="flex items-center gap-2">
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => setLinkGroupOpen(true)}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        + Link
                      </button>
                    )}
                    <Link to="/study-groups" className="text-[11px] text-muted-foreground hover:underline">
                      Browse
                    </Link>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {workspace.relatedStudyGroups.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No study groups linked yet.</p>
                  ) : (
                    workspace.relatedStudyGroups.slice(0, 4).map((g: any) => (
                      <Link
                        key={g._id}
                        to={`/study-groups/${g._id}`}
                        className="block p-2.5 rounded-xl border hover:border-primary/40 text-xs"
                      >
                        <div className="font-semibold truncate text-foreground">{g.name}</div>
                        <div className="text-muted-foreground mt-0.5">
                          {g.member_count}/{g.member_limit} members
                        </div>
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>
            )}
          </aside>
        </div>
      </main>

      {/* CREATE POST DIALOG */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Create Post in {activeSpace ? `#${activeSpace.name}` : community.name}
            </DialogTitle>
            <DialogDescription>
              Use @username to mention community peers or ask a question peers can answer.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePost} className="space-y-4 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Post Type</Label>
                <Select value={postType} onValueChange={(v) => setPostType(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="discussion">General Discussion</SelectItem>
                    <SelectItem value="question">Question (Q&amp;A)</SelectItem>
                    {isStaff && <SelectItem value="announcement">Announcement</SelectItem>}
                    <SelectItem value="resource">Resource Share</SelectItem>
                    <SelectItem value="showcase">Project Showcase</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Space</Label>
                <Select value={selectedSpaceId || ''} onValueChange={setSelectedSpaceId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {workspace.spaces.filter((s) => !s.isArchived).map((sp) => (
                      <SelectItem key={sp._id} value={sp._id}>{sp.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="post-title">Title</Label>
              <Input
                id="post-title"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder={postType === 'question' ? 'Summarize your question clearly...' : 'Post headline (optional)'}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="post-body">Content *</Label>
              <Textarea
                id="post-body"
                required
                rows={4}
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Write your thoughts, code context, or question..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="post-tags">Tags (comma-separated)</Label>
              <Input
                id="post-tags"
                value={postTags}
                onChange={(e) => setPostTags(e.target.value)}
                placeholder="react, hooks, architecture"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Link Project Team (optional)</Label>
                <Select value={linkedTeamId} onValueChange={setLinkedTeamId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {linkOptions.teams.map((t) => (
                      <SelectItem key={t._id} value={t._id}>{t.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Link Study Group (optional)</Label>
                <Select value={linkedGroupId} onValueChange={setLinkedGroupId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {linkOptions.groups.map((g) => (
                      <SelectItem key={g._id} value={g._id}>{g.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setComposerOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={posting}>
                {posting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Publish
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* THREAD & Q&A DETAIL MODAL */}
      <Dialog open={Boolean(threadPost)} onOpenChange={(o) => !o && setThreadPost(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
          {threadLoading || !threadPost ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="capitalize">{threadPost.postType}</Badge>
                  {threadPost.isAnswered && (
                    <Badge className="bg-emerald-600 text-white">Accepted Answer Selected</Badge>
                  )}
                  {threadPost.isLocked && <Badge variant="secondary">Locked</Badge>}
                </div>
                <DialogTitle className="text-lg pt-1">
                  {threadPost.title || `Discussion by ${threadPost.user_id?.full_name || threadPost.user_id?.username}`}
                </DialogTitle>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto space-y-4 pr-1 py-2">
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{threadPost.content}</p>

                {isStaff && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handlePinLock(threadPost, { isLocked: !threadPost.isLocked })}
                    >
                      {threadPost.isLocked ? 'Unlock Thread' : 'Lock Thread'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handlePinLock(threadPost, { is_pinned: !threadPost.is_pinned })}
                    >
                      {threadPost.is_pinned ? 'Unpin' : 'Pin Post'}
                    </Button>
                  </div>
                )}

                <div className="space-y-3 pt-3 border-t">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {threadPost.postType === 'question' ? 'Answers & Replies' : 'Comments'} ({threadComments.length})
                  </h4>

                  {threadComments.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No replies yet. Start the thread below!</p>
                  ) : (
                    threadComments.map((c) => {
                      const canAccept =
                        threadPost.postType === 'question' &&
                        (threadPost.user_id?._id === myId || isStaff);
                      return (
                        <div
                          key={c._id}
                          className={`p-3 rounded-xl border space-y-1.5 ${
                            c.isAcceptedAnswer ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-500/10' : ''
                          } ${c.parent_id ? 'ml-6' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold">
                                {c.user_id?.full_name || c.user_id?.username || 'Student'}
                              </span>
                              {c.isAcceptedAnswer && (
                                <Badge className="bg-emerald-600 text-white text-[10px]">Accepted Answer</Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground">
                              {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
                            </span>
                          </div>
                          <p className="text-sm whitespace-pre-wrap">{c.text}</p>
                          <div className="flex items-center gap-3 pt-1">
                            {myRole && !threadPost.isLocked && (
                              <button
                                type="button"
                                className="text-[11px] text-primary hover:underline"
                                onClick={() => setReplyToId(c._id)}
                              >
                                Reply
                              </button>
                            )}
                            {canAccept && !c.isAcceptedAnswer && (
                              <button
                                type="button"
                                className="text-[11px] font-medium text-emerald-700 hover:underline"
                                onClick={() => handleAcceptAnswer(c._id)}
                              >
                                Mark as Accepted Answer
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {myRole && !threadPost.isLocked && (
                <form onSubmit={handleSendReply} className="pt-3 border-t space-y-2">
                  {replyToId && (
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Replying to comment</span>
                      <button type="button" onClick={() => setReplyToId(null)} className="underline">
                        Cancel reply
                      </button>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={threadPost.postType === 'question' ? 'Write your answer...' : 'Write a reply...'}
                      className="resize-none"
                    />
                    <Button type="submit" size="icon" className="h-auto px-3" disabled={replySubmitting || !replyText.trim()}>
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* INVITE MODAL */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invite Peers to {community.name}</DialogTitle>
            <DialogDescription>
              Send direct invitations to your connections or share an invitation link.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="p-3.5 rounded-xl border bg-muted/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Shareable Community Link</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await createCommunityInvite(communityId, { maxUses: 25 });
                    const url = `${window.location.origin}/invite/${res.invite.token}`;
                    setShareInviteUrl(url);
                    fetchCommunityInvites(communityId).then(setCommInvites);
                    toast.success('Invite link generated');
                  }}
                >
                  Generate Link
                </Button>
              </div>
              {shareInviteUrl && (
                <div className="flex gap-2">
                  <Input value={shareInviteUrl} readOnly className="text-xs font-mono bg-background" />
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(shareInviteUrl);
                      toast.success('Copied');
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Email Invite + Role Picker */}
            <form
              className="p-3.5 rounded-xl border space-y-2.5"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!inviteEmailInput.trim()) return;
                try {
                  await createCommunityInvite(communityId, {
                    inviteeEmail: inviteEmailInput.trim(),
                    role: inviteRoleInput,
                  });
                  toast.success(`Invitation sent to ${inviteEmailInput.trim()}`);
                  setInviteEmailInput('');
                  fetchCommunityInvites(communityId).then(setCommInvites);
                } catch (err: any) {
                  toast.error(err?.response?.data?.message || 'Failed to send invite');
                }
              }}
            >
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Invite by Email
              </Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  type="email"
                  placeholder="student@university.edu"
                  value={inviteEmailInput}
                  onChange={(e) => setInviteEmailInput(e.target.value)}
                  className="flex-1"
                />
                <Select value={inviteRoleInput} onValueChange={(v) => setInviteRoleInput(v as any)}>
                  <SelectTrigger className="w-[125px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Member</SelectItem>
                    <SelectItem value="moderator">Moderator</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="submit" size="sm" disabled={!inviteEmailInput.trim()}>
                  Send
                </Button>
              </div>
            </form>

            {myConnections.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Invite Connections
                </Label>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {myConnections.map((conn) => (
                    <div key={conn._id} className="p-2.5 rounded-lg border flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">{conn.user.full_name}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await createCommunityInvite(communityId, { targetUserId: conn.user._id, role: inviteRoleInput });
                            toast.success(`Invited ${conn.user.full_name}`);
                            fetchCommunityInvites(communityId).then(setCommInvites);
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || 'Already invited or member');
                          }
                        }}
                      >
                        Invite
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {commInvites.length > 0 && (
              <div className="space-y-1.5 border-t pt-3">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Invites ({commInvites.length})
                </Label>
                {commInvites.slice(0, 6).map((inv) => (
                  <div key={inv._id} className="text-xs p-2 rounded border flex items-center justify-between gap-2">
                    <span className="truncate">
                      {inv.targetUser
                        ? inv.targetUser.full_name
                        : inv.inviteeEmail
                        ? inv.inviteeEmail
                        : `Link (${inv.uses}/${inv.maxUses})`}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="capitalize text-muted-foreground">{inv.status}</span>
                      {inv.status === 'pending' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[11px] text-destructive hover:text-destructive"
                          onClick={async () => {
                            await revokeInvite(inv._id);
                            toast.success('Invitation revoked');
                            fetchCommunityInvites(communityId).then(setCommInvites);
                          }}
                        >
                          Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* REPORT DIALOG */}
      <Dialog open={Boolean(reportTarget)} onOpenChange={(o) => !o && setReportTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report {reportTarget?.label}</DialogTitle>
            <DialogDescription>Submit this content to community moderators for review.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Select value={reportReason} onValueChange={setReportReason}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="spam">Spam or self-promotion</SelectItem>
                  <SelectItem value="harassment">Harassment or disrespect</SelectItem>
                  <SelectItem value="off_topic">Off-topic / Misleading</SelectItem>
                  <SelectItem value="academic_integrity">Policy violation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Textarea rows={2} value={reportNotes} onChange={(e) => setReportNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!reportTarget) return;
                await submitCommunityReport(communityId, {
                  contentType: reportTarget.contentType,
                  contentId: reportTarget.contentId,
                  reason: reportReason,
                  notes: reportNotes,
                });
                toast.success('Report submitted to community moderators');
                setReportTarget(null);
                setReportNotes('');
              }}
            >
              Submit Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SpaceFormDialog
        open={spaceDialogOpen}
        onOpenChange={setSpaceDialogOpen}
        communityId={communityId}
        editingSpace={editingSpace}
        onSaved={loadWorkspace}
      />

      <ShareCommunityResourceDialog
        open={shareResourceOpen}
        onOpenChange={setShareResourceOpen}
        communityId={communityId}
        spaces={workspace.spaces}
        defaultSpaceId={selectedSpaceId || undefined}
        linkOptions={linkOptions}
        onShared={() => fetchCommunityResources(communityId).then(setResources)}
      />

      <AlertDialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {community.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              You can rejoin later depending on this community&apos;s membership policy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction onClick={handleLeave}>Leave Community</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* EDIT POST DIALOG */}
      <Dialog open={Boolean(editingPost)} onOpenChange={(o) => !o && setEditingPost(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Post</DialogTitle>
            <DialogDescription>Update your post headline, body, or topic tags.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editingPost || !editPostContent.trim()) return;
              try {
                setSavingPostEdit(true);
                await updateDiscussion(communityId, editingPost._id, {
                  title: editPostTitle.trim(),
                  content: editPostContent.trim(),
                  tags: editPostTags.split(',').map((t) => t.trim()).filter(Boolean),
                });
                toast.success('Post updated');
                setEditingPost(null);
                await loadDiscussions();
              } catch (err: any) {
                toast.error(err?.response?.data?.message || 'Failed to update post');
              } finally {
                setSavingPostEdit(false);
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={editPostTitle} onChange={(e) => setEditPostTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Content</Label>
              <Textarea rows={4} required value={editPostContent} onChange={(e) => setEditPostContent(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Tags (comma-separated)</Label>
              <Input value={editPostTags} onChange={(e) => setEditPostTags(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingPost(null)}>Cancel</Button>
              <Button type="submit" disabled={savingPostEdit}>{savingPostEdit ? 'Saving...' : 'Save Changes'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* WARN / BAN MEMBER DIALOG */}
      <Dialog open={Boolean(sanctionTarget)} onOpenChange={(o) => !o && setSanctionTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {sanctionTarget?.mode === 'ban' ? 'Ban' : 'Warn'} {sanctionTarget?.user?.full_name || sanctionTarget?.user?.username}
            </DialogTitle>
            <DialogDescription>
              {sanctionTarget?.mode === 'ban'
                ? 'This revokes workspace access and prevents rejoining until unbanned.'
                : 'Send an official moderation warning recorded in the moderation log.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            <Label>Reason</Label>
            <Textarea
              rows={2}
              placeholder="Explain why this action is being taken..."
              value={sanctionReason}
              onChange={(e) => setSanctionReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSanctionTarget(null)}>Cancel</Button>
            <Button
              variant={sanctionTarget?.mode === 'ban' ? 'destructive' : 'default'}
              onClick={async () => {
                if (!sanctionTarget) return;
                if (sanctionTarget.mode === 'warn') {
                  await performModerationAction(communityId, {
                    action: 'warn',
                    targetType: 'member',
                    targetId: sanctionTarget.user._id,
                    reason: sanctionReason.trim() || 'Community guideline reminder',
                  });
                  toast.success('Warning issued');
                } else {
                  await manageCommunityMember(communityId, sanctionTarget.user._id, {
                    action: 'ban',
                    reason: sanctionReason.trim() || 'Banned by moderator',
                  });
                  toast.success('Member banned');
                  loadWorkspace();
                }
                setSanctionTarget(null);
                fetchCommunityMembers(communityId).then(setMembersData);
              }}
            >
              Confirm {sanctionTarget?.mode === 'ban' ? 'Ban' : 'Warning'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* LINK EXISTING EVENT / CLASSROOM DIALOG */}
      <Dialog open={linkSessionOpen} onOpenChange={setLinkSessionOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Link Event or Virtual Classroom</DialogTitle>
            <DialogDescription>Attach an existing approved event or live classroom to this community.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label>Session Type</Label>
              <Select
                value={linkSessionType}
                onValueChange={(v) => {
                  setLinkSessionType(v as 'event' | 'classroom');
                  setLinkSessionTargetId('');
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="event">Event</SelectItem>
                  <SelectItem value="classroom">Virtual Classroom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Select {linkSessionType === 'event' ? 'Event' : 'Classroom'}</Label>
              <Select value={linkSessionTargetId} onValueChange={setLinkSessionTargetId}>
                <SelectTrigger><SelectValue placeholder="Choose a session..." /></SelectTrigger>
                <SelectContent>
                  {(linkSessionType === 'event' ? linkOptions.events || [] : linkOptions.classrooms || []).map((item: any) => (
                    <SelectItem key={item._id} value={item._id}>{item.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkSessionOpen(false)}>Cancel</Button>
            <Button
              disabled={!linkSessionTargetId}
              onClick={async () => {
                await linkCommunitySession(communityId, {
                  sessionType: linkSessionType,
                  targetId: linkSessionTargetId,
                  spaceId: selectedSpaceId,
                });
                toast.success('Session linked to community');
                setLinkSessionOpen(false);
                setLinkSessionTargetId('');
                fetchCommunitySessions(communityId).then(setSessionsData);
                loadWorkspace();
              }}
            >
              Link Session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* LINK EXISTING STUDY GROUP DIALOG */}
      <Dialog open={linkGroupOpen} onOpenChange={setLinkGroupOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Link Study Group</DialogTitle>
            <DialogDescription>Feature a relevant study group inside this community workspace.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label>Study Group</Label>
              <Select value={linkGroupTargetId} onValueChange={setLinkGroupTargetId}>
                <SelectTrigger><SelectValue placeholder="Select a study group..." /></SelectTrigger>
                <SelectContent>
                  {linkOptions.groups.map((g: any) => (
                    <SelectItem key={g._id} value={g._id}>{g.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkGroupOpen(false)}>Cancel</Button>
            <Button
              disabled={!linkGroupTargetId}
              onClick={async () => {
                await linkCommunityStudyGroup(communityId, linkGroupTargetId);
                toast.success('Study group linked to community');
                setLinkGroupOpen(false);
                setLinkGroupTargetId('');
                loadWorkspace();
              }}
            >
              Link Group
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TRANSFER OWNERSHIP CONFIRMATION */}
      <AlertDialog open={transferConfirmOpen} onOpenChange={setTransferConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Transfer Community Ownership?</AlertDialogTitle>
            <AlertDialogDescription>
              The selected member will become the new Owner of {community.name}, and your role will become Admin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!transferTargetId) return;
                await transferCommunityOwnership(communityId, transferTargetId);
                toast.success('Ownership transferred');
                setTransferConfirmOpen(false);
                setTransferTargetId('');
                loadWorkspace();
              }}
            >
              Confirm Transfer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
