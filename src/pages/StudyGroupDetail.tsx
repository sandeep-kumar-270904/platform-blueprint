import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, Link as RouterLink } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
  Loader2,
  ArrowLeft,
  Users,
  Globe,
  Lock,
  Shield,
  ShieldCheck,
  Link as LinkIcon,
  Plus,
  Trash2,
  Check,
  X,
  Trophy,
  Flag,
  UserPlus,
  Copy,
  UserMinus,
  Ban,
} from 'lucide-react';
import { useStudyGroups, StudyGroupDetailType, StudyGroupMembership } from '@/hooks/useStudyGroups';
import {
  fetchConnections,
  fetchGroupInvites,
  createStudyGroupInvite,
  revokeInvite,
  ConnectionRecord,
  InviteRecord,
} from '@/hooks/usePhase1Social';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import GroupChat from '@/components/study-groups/GroupChat';
import GroupSessions from '@/components/study-groups/GroupSessions';
import GroupSettings from '@/components/study-groups/GroupSettings';
import { GroupSharedNotes } from '@/components/study-groups/GroupSharedNotes';
import { ReportModal } from '@/components/study-groups/ReportModal';
import { api } from '@/lib/api';
import { io } from 'socket.io-client';
import { toast } from 'sonner';

const StudyGroupDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const myId = user?.id || user?._id || '';

  const {
    fetchGroupDetail,
    manageMembership,
    leaveGroup,
    deleteGroup,
    addResource,
    deleteResource,
  } = useStudyGroups();

  const [group, setGroup] = useState<StudyGroupDetailType | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'discussion');

  // Resource Form
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [isResourceOpen, setIsResourceOpen] = useState(false);

  // Invite Modal State
  const [inviteOpen, setInviteOpen] = useState(false);
  const [myConnections, setMyConnections] = useState<ConnectionRecord[]>([]);
  const [groupInvites, setGroupInvites] = useState<InviteRecord[]>([]);
  const [creatingShareLink, setCreatingShareLink] = useState(false);
  const [shareLinkUrl, setShareLinkUrl] = useState<string | null>(null);

  // Confirmation Dialog State
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    actionLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Reporting
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    type: 'group' | 'member' | 'message';
    id: string;
    name?: string;
  } | null>(null);

  const openReport = (type: 'group' | 'member', targetId: string, name?: string) => {
    setReportTarget({ type, id: targetId, name });
    setReportModalOpen(true);
  };

  const loadGroup = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await fetchGroupDetail(id);
      setGroup(data);
    } catch {
      navigate('/study-groups');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  const loadInviteContext = useCallback(async () => {
    if (!id || !inviteOpen) return;
    try {
      const [connData, invData] = await Promise.all([
        fetchConnections(),
        fetchGroupInvites(id),
      ]);
      setMyConnections(connData.connections || []);
      setGroupInvites(invData || []);
    } catch {
      // non-blocking
    }
  }, [id, inviteOpen]);

  useEffect(() => {
    loadInviteContext();
  }, [loadInviteContext]);

  useEffect(() => {
    if (!group || !user) return;
    const socketUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    const socket = io(socketUrl, {
      auth: { token: localStorage.getItem('token') || localStorage.getItem('accessToken') },
      withCredentials: true,
    });
    socket.emit('join_group_room', { groupId: group._id, userId: myId });

    socket.on('membership_updated', (data: { groupId: string; memberships: StudyGroupMembership[] }) => {
      if (data.groupId === group._id) {
        setGroup((prev) =>
          prev
            ? {
                ...prev,
                memberships: data.memberships || [],
                member_count: (data.memberships || []).filter((m) => m.status === 'active').length,
              }
            : null
        );
      }
    });

    return () => {
      socket.emit('leave_group_room', group._id);
      socket.disconnect();
    };
  }, [group?._id, user, myId]);

  useEffect(() => {
    if ((activeTab === 'chat' || activeTab === 'discussion') && group) {
      api.post(`/study-groups/${group._id}/view`).catch(() => {});
    }
  }, [activeTab, group?._id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-background flex flex-col">
        <Header />
        <div className="flex-1 flex justify-center items-center">
          <Loader2 className="w-10 h-10 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (!group || !user) return null;

  const isOwner = group.owner_id === myId;
  const myMembership = (group.memberships || []).find((m) => m.user._id === myId);
  const isAdmin = isOwner || myMembership?.role === 'admin';

  const activeMembers = (group.memberships || []).filter((m) => m.status === 'active');
  const pendingMembers = (group.memberships || []).filter((m) => m.status === 'pending');

  const leaderboard = [...activeMembers].sort((a, b) => {
    const scoreA = (a.user.learningStreak?.current || 0) + (a.user.quizStreak?.current || 0);
    const scoreB = (b.user.learningStreak?.current || 0) + (b.user.quizStreak?.current || 0);
    return scoreB - scoreA;
  });

  const handleApprove = async (userId: string) => {
    await manageMembership(group._id, userId, 'active');
    loadGroup();
  };

  const handleDeny = async (userId: string) => {
    await manageMembership(group._id, userId, 'rejected');
    loadGroup();
  };

  const handlePromoteToggle = async (member: StudyGroupMembership) => {
    const action = member.role === 'admin' ? 'demote' : 'promote';
    await manageMembership(group._id, member.user._id, action);
    loadGroup();
  };

  const handleRemoveMember = (member: StudyGroupMembership) => {
    setConfirmState({
      title: `Remove ${member.user.full_name || member.user.username}?`,
      description: 'They will be removed from this study group and its upcoming session RSVPs.',
      actionLabel: 'Remove Member',
      onConfirm: async () => {
        await manageMembership(group._id, member.user._id, 'remove');
        loadGroup();
      },
    });
  };

  const handleLeaveOrDelete = () => {
    if (isOwner) {
      setConfirmState({
        title: `Delete "${group.name}"?`,
        description: 'This permanently deletes the study group, discussions, and scheduled sessions.',
        actionLabel: 'Delete Group',
        onConfirm: async () => {
          await deleteGroup(group._id);
          navigate('/study-groups');
        },
      });
    } else {
      setConfirmState({
        title: `Leave "${group.name}"?`,
        description: 'You will leave this study group and your upcoming session RSVPs will be cleared.',
        actionLabel: 'Leave Group',
        onConfirm: async () => {
          await leaveGroup(group._id);
          navigate('/study-groups');
        },
      });
    }
  };

  const handleAddResource = async () => {
    if (!resourceTitle || !resourceUrl) return;
    await addResource(group._id, { title: resourceTitle, url: resourceUrl });
    setIsResourceOpen(false);
    setResourceTitle('');
    setResourceUrl('');
    loadGroup();
  };

  const handleDeleteResource = (resourceId: string) => {
    setConfirmState({
      title: 'Delete shared resource?',
      description: 'Remove this link from the study group resource board.',
      actionLabel: 'Delete',
      onConfirm: async () => {
        await deleteResource(group._id, resourceId);
        loadGroup();
      },
    });
  };

  const handleGenerateGroupLink = async () => {
    try {
      setCreatingShareLink(true);
      const res = await createStudyGroupInvite(group._id, { maxUses: 25 });
      const url = `${window.location.origin}/invite/${res.invite.token}`;
      setShareLinkUrl(url);
      await loadInviteContext();
      toast.success('Shareable group invite link created');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create invite link');
    } finally {
      setCreatingShareLink(false);
    }
  };

  const handleInviteConnection = async (targetUserId: string, name: string) => {
    try {
      await createStudyGroupInvite(group._id, { targetUserId });
      toast.success(`Study group invite sent to ${name}`);
      await loadInviteContext();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to invite connection');
    }
  };

  const handleRevokeGroupInvite = async (inviteId: string) => {
    try {
      await revokeInvite(inviteId);
      toast.success('Group invite revoked');
      await loadInviteContext();
    } catch {
      toast.error('Failed to revoke invite');
    }
  };

  const activeMemberIds = new Set(activeMembers.map((m) => m.user._id));

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 max-w-6xl">
        <Button variant="ghost" className="mb-4 -ml-3" onClick={() => navigate('/study-groups')}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Study Groups
        </Button>

        {group.image_url && (
          <div className="mb-6 rounded-2xl overflow-hidden border border-slate-200 h-40 sm:h-52 bg-slate-100">
            <img src={group.image_url} alt={group.name} className="w-full h-full object-cover" />
          </div>
        )}

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8 bg-white dark:bg-card p-6 rounded-2xl border border-slate-200/90 shadow-xs">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap mb-2">
              <h1 className="text-2xl sm:text-3xl font-bold">{group.name}</h1>
              <Badge variant={group.privacy === 'public' ? 'secondary' : 'outline'}>
                {group.privacy === 'public' ? <Globe className="w-3 h-3 mr-1" /> : <Lock className="w-3 h-3 mr-1" />}
                {group.membership_policy === 'invite_only' ? 'Invite Only' : group.privacy}
              </Badge>
              <Badge variant="outline">{group.category}</Badge>
              <Badge variant="secondary" className="capitalize">
                {isOwner ? 'Owner' : myMembership?.role || 'Member'}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground max-w-2xl">{group.description}</p>
            <div className="flex items-center text-sm text-muted-foreground mt-2.5">
              <Users className="w-4 h-4 mr-1.5" />
              {activeMembers.length} / {group.member_limit} Members
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <Button variant="default" size="sm" onClick={() => setInviteOpen(true)}>
                <UserPlus className="w-4 h-4 mr-1.5" />
                Invite Peers
              </Button>
            )}

            {isAdmin && pendingMembers.length > 0 && (
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="relative">
                    Requests
                    <span className="ml-2 bg-primary text-primary-foreground text-xs rounded-full px-1.5 py-0.5">
                      {pendingMembers.length}
                    </span>
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Pending Join Requests</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-3 max-h-[60vh] overflow-y-auto pt-2">
                    {pendingMembers.map((m) => (
                      <div key={m.user._id} className="flex justify-between items-center p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <Avatar>
                            <AvatarImage src={m.user.avatar_url} />
                            <AvatarFallback>{m.user.username?.charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium text-sm">{m.user.full_name || m.user.username}</span>
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => handleDeny(m.user._id)}>
                            <X className="w-4 h-4 text-red-500" />
                          </Button>
                          <Button size="sm" onClick={() => handleApprove(m.user._id)}>
                            <Check className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </DialogContent>
              </Dialog>
            )}

            {!isOwner && (
              <Button variant="outline" size="sm" onClick={handleLeaveOrDelete}>
                Leave Group
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={() => openReport('group', group._id, group.name)}
              className="text-muted-foreground hover:text-orange-500"
              aria-label="Report Group"
            >
              <Flag className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {['Data Structures', 'System Design'].includes(group.category) && (
          <div className="bg-indigo-50/80 border border-indigo-100 rounded-xl p-4 mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h4 className="font-semibold text-indigo-950 text-sm">Looking to practice?</h4>
              <p className="text-xs text-indigo-800">Explore Placement Prep modules aligned with {group.category}.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="border-indigo-200 text-indigo-800 hover:bg-indigo-100 shrink-0"
              onClick={() => navigate('/placement/prep')}
            >
              Go to Prep
            </Button>
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            setSearchParams({ tab: val });
            setActiveTab(val);
          }}
          className="w-full"
        >
          <div className="w-full overflow-x-auto pb-2 mb-4">
            <TabsList className="w-max min-w-full justify-start bg-white dark:bg-card border p-1 rounded-xl">
              <TabsTrigger value="discussion" className="rounded-lg">Discussion</TabsTrigger>
              <TabsTrigger value="sessions" className="rounded-lg">Sessions</TabsTrigger>
              <TabsTrigger value="progress" className="rounded-lg">Members &amp; Progress</TabsTrigger>
              <TabsTrigger value="resources" className="rounded-lg">Shared Resources</TabsTrigger>
              <TabsTrigger value="shared-notes" className="rounded-lg">Shared Notes</TabsTrigger>
              {isAdmin && <TabsTrigger value="settings" className="rounded-lg">Settings</TabsTrigger>}
            </TabsList>
          </div>

          <TabsContent value="discussion">
            <GroupChat groupId={group._id} />
          </TabsContent>

          <TabsContent value="sessions">
            <GroupSessions groupId={group._id} />
          </TabsContent>

          <TabsContent value="progress">
            <Card className="bg-white dark:bg-card border-slate-200/90">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" /> Members &amp; Prep Leaderboard
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {leaderboard.map((m, index) => {
                    const score = (m.user.learningStreak?.current || 0) + (m.user.quizStreak?.current || 0);
                    const isGroupOwner = m.role === 'owner' || m.user._id === group.owner_id;
                    const isGroupAdmin = m.role === 'admin';
                    const canManageTarget =
                      m.user._id !== myId &&
                      !isGroupOwner &&
                      (isOwner || (isAdmin && !isGroupAdmin));

                    return (
                      <div key={m.user._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border rounded-xl bg-card">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-6 text-center font-bold text-muted-foreground text-sm shrink-0">
                            #{index + 1}
                          </div>
                          <RouterLink to={`/profile/${m.user._id}`}>
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={m.user.avatar_url} />
                              <AvatarFallback>{(m.user.full_name || m.user.username || 'U').charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                          </RouterLink>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <RouterLink
                                to={`/profile/${m.user._id}`}
                                className="font-semibold text-sm hover:text-primary truncate"
                              >
                                {m.user.full_name || m.user.username}
                              </RouterLink>
                              {isGroupOwner && (
                                <Badge variant="secondary" className="text-[10px]">
                                  <Shield className="w-3 h-3 mr-1" /> Owner
                                </Badge>
                              )}
                              {!isGroupOwner && isGroupAdmin && (
                                <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">
                                  <ShieldCheck className="w-3 h-3 mr-1" /> Admin
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Joined {new Date(m.joinedAt).toLocaleDateString()}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-3 justify-end">
                          <div className="text-right mr-2">
                            <div className="font-bold text-base">{score}</div>
                            <div className="text-[11px] text-muted-foreground">Prep Score</div>
                          </div>

                          {isOwner && !isGroupOwner && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handlePromoteToggle(m)}
                            >
                              {isGroupAdmin ? 'Remove Admin' : 'Make Admin'}
                            </Button>
                          )}

                          {canManageTarget && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              aria-label="Remove member"
                              onClick={() => handleRemoveMember(m)}
                            >
                              <UserMinus className="w-4 h-4" />
                            </Button>
                          )}

                          {m.user._id !== myId && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-orange-500"
                              onClick={() => openReport('member', m.user._id, m.user.username)}
                              aria-label="Report Member"
                            >
                              <Flag className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="resources">
            <Card className="bg-white dark:bg-card border-slate-200/90">
              <CardHeader className="flex flex-row justify-between items-center">
                <CardTitle className="text-lg">Group Resources</CardTitle>
                <Dialog open={isResourceOpen} onOpenChange={setIsResourceOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm">
                      <Plus className="w-4 h-4 mr-2" /> Add Link
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Share a Resource</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>Title</Label>
                        <Input
                          value={resourceTitle}
                          onChange={(e) => setResourceTitle(e.target.value)}
                          placeholder="e.g. Dynamic Programming Guide"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>URL</Label>
                        <Input
                          type="url"
                          value={resourceUrl}
                          onChange={(e) => setResourceUrl(e.target.value)}
                          placeholder="https://..."
                        />
                      </div>
                      <Button onClick={handleAddResource} className="w-full">
                        Share Resource
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {(group.resources || []).length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <LinkIcon className="w-12 h-12 mx-auto mb-4 opacity-20" />
                    <p>No resources shared yet.</p>
                  </div>
                ) : (
                  (group.resources || []).map((res) => {
                    const canDelete = isAdmin || res.added_by._id === myId;
                    return (
                      <div
                        key={res._id}
                        className="flex justify-between items-start p-4 border rounded-lg hover:border-primary/50 transition-colors mb-2"
                      >
                        <div className="overflow-hidden">
                          <a
                            href={res.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-primary hover:underline block truncate mb-1"
                          >
                            {res.title}
                          </a>
                          <div className="text-xs text-muted-foreground">Added by {res.added_by.username}</div>
                        </div>
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-red-500 shrink-0"
                            onClick={() => handleDeleteResource(res._id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="shared-notes">
            <GroupSharedNotes groupId={group._id} />
          </TabsContent>

          {isAdmin && (
            <TabsContent value="settings">
              <GroupSettings group={group} onUpdate={loadGroup} />
            </TabsContent>
          )}
        </Tabs>
      </div>

      {/* Invite Peers to Study Group Modal */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invite Peers to {group.name}</DialogTitle>
            <DialogDescription>
              Send a direct invitation to your connections or copy a shareable study group invite link.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            {/* Shareable Link Section */}
            <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Shareable Group Invite Link</span>
                <Button size="sm" variant="outline" onClick={handleGenerateGroupLink} disabled={creatingShareLink}>
                  {creatingShareLink && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                  Generate Link
                </Button>
              </div>
              {shareLinkUrl && (
                <div className="flex items-center gap-2">
                  <Input value={shareLinkUrl} readOnly className="text-xs font-mono bg-background" />
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(shareLinkUrl);
                      toast.success('Group link copied');
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Invite Connected Peers */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold">Your Connections</h4>
              {myConnections.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">
                  Connect with peers in Discover People to invite them directly.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {myConnections.map((conn) => {
                    const alreadyInGroup = activeMemberIds.has(conn.user._id);
                    return (
                      <div
                        key={conn._id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-lg border"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={conn.user.avatar_url} />
                            <AvatarFallback>{conn.user.full_name.charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{conn.user.full_name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {conn.user.university || conn.user.department || 'Student'}
                            </p>
                          </div>
                        </div>
                        {alreadyInGroup ? (
                          <Badge variant="secondary" className="text-[11px]">Member</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleInviteConnection(conn.user._id, conn.user.full_name)}
                          >
                            Invite
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Group Invites */}
            {groupInvites.length > 0 && (
              <div className="space-y-2 border-t pt-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Group Invitations
                </h4>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {groupInvites.map((inv) => (
                    <div key={inv._id} className="flex items-center justify-between text-xs p-2 rounded-lg border">
                      <div className="min-w-0">
                        <span className="font-medium truncate block">
                          {inv.targetUser
                            ? `Direct invite: ${inv.targetUser.full_name || inv.targetUser.username}`
                            : `Link (${inv.uses}/${inv.maxUses} uses)`}
                        </span>
                        <span className="text-muted-foreground capitalize">{inv.status}</span>
                      </div>
                      {inv.status === 'pending' && (
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={async () => {
                              await navigator.clipboard.writeText(`${window.location.origin}/invite/${inv.token}`);
                              toast.success('Copied');
                            }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={() => handleRevokeGroupInvite(inv._id)}
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Shared AlertDialog Confirmation */}
      <AlertDialog open={Boolean(confirmState)} onOpenChange={(open) => !open && setConfirmState(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmState?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmState?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (confirmState) {
                  await confirmState.onConfirm();
                  setConfirmState(null);
                }
              }}
            >
              {confirmState?.actionLabel || 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {reportTarget && (
        <ReportModal
          isOpen={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetName={reportTarget.name}
          groupId={group._id}
        />
      )}
    </div>
  );
};

export default StudyGroupDetail;
