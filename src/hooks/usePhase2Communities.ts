import api from '@/lib/api';

export interface CommunitySummary {
  _id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  subject?: string;
  department?: string;
  tags: string[];
  coverImage?: string;
  icon?: string;
  guidelines?: string;
  visibility: 'public' | 'private' | 'unlisted';
  membershipPolicy: 'open' | 'approval' | 'invite_only';
  owner?: {
    _id: string;
    username?: string;
    full_name?: string;
    avatar_url?: string;
    university?: string;
    department?: string;
  };
  permissionsConfig?: {
    moderatorsCanManageSpaces?: boolean;
    moderatorsCanApproveMembers?: boolean;
  };
  memberCount: number;
  spaceCount: number;
  discussionCount: number;
  lastActivityAt: string;
  myMembership?: { status: string; role: string } | null;
  myRole?: 'owner' | 'admin' | 'moderator' | 'member';
  membershipStatus?: string;
  unreadSpacesCount?: number;
}

export interface SpaceItem {
  _id: string;
  community: string;
  name: string;
  slug: string;
  description: string;
  type: 'general' | 'announcements' | 'qa' | 'resources' | 'showcase' | 'events';
  order: number;
  visibility: 'all_members' | 'roles' | 'explicit';
  allowedRoles: string[];
  allowedMembers: string[];
  postingPermission: 'all_members' | 'staff_only';
  isPinned: boolean;
  isDefault: boolean;
  isArchived: boolean;
  postCount: number;
  lastPostAt: string;
  hasUnread?: boolean;
}

export interface CommunityDiscussion {
  _id: string;
  title?: string;
  content: string;
  postType: 'discussion' | 'question' | 'announcement' | 'resource' | 'showcase' | 'poll';
  tags: string[];
  attachments?: Array<{ name: string; url: string; fileType: string; isPrivate?: boolean }>;
  reactions?: Array<{ userId: string; emoji: string }>;
  like_count: number;
  comment_count: number;
  is_pinned?: boolean;
  isLocked?: boolean;
  isAnswered?: boolean;
  acceptedAnswerId?: string | null;
  isBookmarked?: boolean;
  myReaction?: string | null;
  edited_at?: string | null;
  createdAt: string;
  user_id?: {
    _id: string;
    username?: string;
    full_name?: string;
    avatar_url?: string;
    university?: string;
    department?: string;
  };
  spaceId?: { _id: string; name: string; slug: string; type: string } | string;
  linkedTeamId?: { _id: string; title: string; category: string; status: string } | null;
  linkedStudyGroupId?: { _id: string; name: string; category: string; privacy: string } | null;
  linkedResourceId?: { _id: string; title: string; technology?: string; topic?: string } | null;
  pollOptions?: Array<{ text: string; voteCount: number }>;
}

export interface CommunityCommentItem {
  _id: string;
  post_id: string;
  parent_id?: string | null;
  text: string;
  isAcceptedAnswer?: boolean;
  createdAt: string;
  user_id?: {
    _id: string;
    username?: string;
    full_name?: string;
    avatar_url?: string;
    university?: string;
  };
}

export interface CommunityResourceItem {
  _id: string;
  title: string;
  description?: string;
  category?: string;
  tags: string[];
  resourceType: 'learning_resource' | 'note' | 'link' | 'file';
  externalUrl?: string;
  fileUrl?: string;
  learningResourceId?: any;
  noteId?: any;
  space?: { _id: string; name: string } | null;
  sharedBy?: { _id: string; username?: string; full_name?: string; avatar_url?: string };
  createdAt: string;
}

export async function discoverCommunities(params?: {
  q?: string;
  category?: string;
  subject?: string;
  department?: string;
  interest?: string;
  sort?: 'recommended' | 'popular' | 'active' | 'newest';
}) {
  const res = await api.get('/communities/discover', { params });
  return res.data as {
    communities: CommunitySummary[];
    total: number;
    filters: { departments: string[]; subjects: string[] };
  };
}

export async function fetchCommunityCategories() {
  const res = await api.get('/communities/categories');
  return (res.data?.categories || []) as Array<{ name: string; count: number; members: number }>;
}

export async function fetchMyCommunities() {
  const res = await api.get('/communities/mine');
  return res.data as { communities: CommunitySummary[]; pending: CommunitySummary[] };
}

export async function createCommunity(payload: {
  name: string;
  slug?: string;
  description: string;
  category: string;
  subject?: string;
  department?: string;
  tags?: string[];
  coverImage?: string;
  icon?: string;
  guidelines?: string;
  visibility?: 'public' | 'private' | 'unlisted';
  membershipPolicy?: 'open' | 'approval' | 'invite_only';
}) {
  const res = await api.post('/communities', payload);
  return res.data as { community: CommunitySummary; spaces: SpaceItem[] };
}

export async function fetchCommunityWorkspace(idOrSlug: string, inviteToken?: string | null) {
  const res = await api.get(`/communities/${idOrSlug}`, {
    params: inviteToken ? { inviteToken } : undefined,
  });
  return res.data as {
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
  };
}

export async function updateCommunitySettings(communityId: string, payload: any) {
  const res = await api.put(`/communities/${communityId}`, payload);
  return res.data;
}

export async function joinCommunity(communityId: string, note = '') {
  const res = await api.post(`/communities/${communityId}/join`, { note });
  return res.data;
}

export async function leaveCommunity(communityId: string) {
  const res = await api.post(`/communities/${communityId}/leave`);
  return res.data;
}

export async function fetchCommunityMembers(communityId: string, params?: { search?: string; roleFilter?: string }) {
  const res = await api.get(`/communities/${communityId}/members`, { params });
  return res.data as { members: any[]; pendingRequests: any[]; bannedMembers: any[] };
}

export async function manageCommunityMember(
  communityId: string,
  userId: string,
  payload: { action: string; role?: string; reason?: string }
) {
  const res = await api.put(`/communities/${communityId}/members/${userId}`, payload);
  return res.data;
}

export async function transferCommunityOwnership(communityId: string, newOwnerId: string) {
  const res = await api.post(`/communities/${communityId}/transfer-ownership`, { newOwnerId });
  return res.data;
}

export async function createCommunityInvite(
  communityId: string,
  payload: { targetUserId?: string; inviteeEmail?: string; role?: string; note?: string; maxUses?: number }
) {
  const res = await api.post(`/communities/${communityId}/invites`, payload);
  return res.data;
}

export async function fetchCommunityInvites(communityId: string) {
  const res = await api.get(`/communities/${communityId}/invites`);
  return (res.data?.invites || []) as any[];
}

export async function createCommunitySpace(communityId: string, payload: any) {
  const res = await api.post(`/communities/${communityId}/spaces`, payload);
  return res.data as { space: SpaceItem };
}

export async function updateCommunitySpace(communityId: string, spaceId: string, payload: any) {
  const res = await api.put(`/communities/${communityId}/spaces/${spaceId}`, payload);
  return res.data as { space: SpaceItem };
}

export async function reorderCommunitySpaces(communityId: string, spaceIds: string[]) {
  const res = await api.put(`/communities/${communityId}/spaces/reorder`, { spaceIds });
  return res.data;
}

export async function markSpaceVisited(communityId: string, spaceId: string) {
  await api.post(`/communities/${communityId}/spaces/${spaceId}/visit`);
}

export async function fetchCommunityDiscussions(
  communityId: string,
  params?: { spaceId?: string; sort?: string; postType?: string; tag?: string; q?: string }
) {
  const res = await api.get(`/communities/${communityId}/discussions`, { params });
  return (res.data?.discussions || []) as CommunityDiscussion[];
}

export async function createCommunityDiscussion(communityId: string, payload: any) {
  const res = await api.post(`/communities/${communityId}/discussions`, payload);
  return res.data as { post: CommunityDiscussion };
}

export async function fetchDiscussionThread(communityId: string, postId: string) {
  const res = await api.get(`/communities/${communityId}/discussions/${postId}`);
  return res.data as { post: CommunityDiscussion; comments: CommunityCommentItem[] };
}

export async function updateDiscussion(communityId: string, postId: string, payload: any) {
  const res = await api.put(`/communities/${communityId}/discussions/${postId}`, payload);
  return res.data;
}

export async function deleteDiscussion(communityId: string, postId: string) {
  const res = await api.delete(`/communities/${communityId}/discussions/${postId}`);
  return res.data;
}

export async function reactToDiscussion(communityId: string, postId: string, emoji: string) {
  const res = await api.post(`/communities/${communityId}/discussions/${postId}/react`, { emoji });
  return res.data as { like_count: number; myReaction: string | null; reactions: any[] };
}

export async function toggleBookmarkDiscussion(communityId: string, postId: string) {
  const res = await api.post(`/communities/${communityId}/discussions/${postId}/bookmark`);
  return res.data as { isBookmarked: boolean };
}

export async function addDiscussionComment(
  communityId: string,
  postId: string,
  text: string,
  parentId?: string | null
) {
  const res = await api.post(`/communities/${communityId}/discussions/${postId}/comments`, {
    text,
    parent_id: parentId || null,
  });
  return res.data as { comment: CommunityCommentItem; comment_count: number };
}

export async function acceptQuestionAnswer(communityId: string, postId: string, commentId: string) {
  const res = await api.put(`/communities/${communityId}/discussions/${postId}/accept-answer/${commentId}`);
  return res.data;
}

export async function fetchCommunityResources(communityId: string, params?: { spaceId?: string; q?: string; category?: string }) {
  const res = await api.get(`/communities/${communityId}/resources`, { params });
  return (res.data?.resources || []) as CommunityResourceItem[];
}

export async function shareCommunityResource(communityId: string, payload: any) {
  const res = await api.post(`/communities/${communityId}/resources`, payload);
  return res.data as { resource: CommunityResourceItem };
}

export async function deleteCommunityResource(communityId: string, resId: string) {
  const res = await api.delete(`/communities/${communityId}/resources/${resId}`);
  return res.data;
}

export async function fetchCommunitySessions(communityId: string) {
  const res = await api.get(`/communities/${communityId}/sessions`);
  return res.data as { events: any[]; classrooms: any[] };
}

export async function linkCommunitySession(
  communityId: string,
  payload: { sessionType: 'event' | 'classroom'; targetId: string; spaceId?: string }
) {
  const res = await api.post(`/communities/${communityId}/sessions/link`, payload);
  return res.data;
}

export async function linkCommunityStudyGroup(communityId: string, studyGroupId: string) {
  const res = await api.post(`/communities/${communityId}/study-groups/link`, { studyGroupId });
  return res.data;
}

export async function submitCommunityReport(
  communityId: string,
  payload: { contentType: string; contentId: string; reason: string; notes?: string }
) {
  const res = await api.post(`/communities/${communityId}/reports`, payload);
  return res.data;
}

export async function fetchCommunityModeration(communityId: string) {
  const res = await api.get(`/communities/${communityId}/moderation/reports`);
  return res.data as { reports: any[]; logs: any[] };
}

export async function performModerationAction(communityId: string, payload: any) {
  const res = await api.post(`/communities/${communityId}/moderation/actions`, payload);
  return res.data;
}

export async function fetchCommunityLinkOptions(communityId: string) {
  const res = await api.get(`/communities/${communityId}/link-options`);
  return res.data as {
    teams: any[];
    groups: any[];
    learningResources: any[];
    notes: any[];
    events?: any[];
    classrooms?: any[];
  };
}
