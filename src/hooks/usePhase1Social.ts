import api from '@/lib/api';

export interface StudentSummary {
  _id: string;
  username: string;
  full_name: string;
  avatar_url?: string;
  bio?: string;
  role?: string;
  university?: string;
  department?: string;
  degree?: string;
  graduation_year?: number | null;
  skills: string[];
  interestTags: string[];
  institutionVerified?: boolean;
  connectionStatus: 'none' | 'pending_sent' | 'pending_received' | 'connected' | 'self';
  connectionId?: string | null;
  mutualConnectionsCount?: number;
  isOnline?: boolean;
  lastActiveAt?: string | null;
  allowMessagesFrom?: 'everyone' | 'connections' | 'none';
  suggestionReason?: string;
}

export interface ConnectionRecord {
  _id: string;
  connectedAt: string;
  note?: string;
  user: StudentSummary;
}

export interface ConnectionRequestRecord {
  _id: string;
  createdAt: string;
  note?: string;
  user: StudentSummary;
}

export interface InviteRecord {
  _id: string;
  token: string;
  type: 'platform_friend' | 'study_group' | 'community';
  inviteeEmail?: string | null;
  role?: 'member' | 'moderator' | 'admin';
  note?: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  uses: number;
  maxUses: number;
  expiresAt: string;
  createdAt: string;
  inviteUrl?: string;
  inviter?: {
    _id: string;
    username?: string;
    full_name?: string;
    avatar_url?: string;
    university?: string;
  };
  targetUser?: {
    _id: string;
    username?: string;
    full_name?: string;
    avatar_url?: string;
  } | null;
  studyGroup?: {
    _id: string;
    name: string;
    category?: string;
    privacy?: string;
    member_limit?: number;
  } | null;
  community?: {
    _id: string;
    name: string;
    slug?: string;
    category?: string;
    visibility?: string;
    membershipPolicy?: string;
    description?: string;
    memberCount?: number;
  } | null;
  acceptedBy?: Array<{
    user?: { _id: string; username?: string; full_name?: string; avatar_url?: string };
    acceptedAt: string;
  }>;
}

export interface PrivacySettingsState {
  profileVisibility: 'public' | 'connections' | 'private';
  searchable?: boolean;
  showDepartmentYear: boolean;
  showConnections: boolean;
  showActivity: boolean;
  showOnlineStatus: boolean;
  showContactInfo?: boolean;
  showLearningProgress?: boolean;
  showSharedResources?: boolean;
  showCommunityMemberships?: boolean;
  showSkillsProfile?: boolean;
  allowProductAnalytics?: boolean;
  allowMessagesFrom: 'everyone' | 'connections' | 'none';
}

export async function discoverPeople(params: {
  q?: string;
  department?: string;
  year?: string;
  college?: string;
  skill?: string;
  sort?: 'suggested' | 'active' | 'recent';
  page?: number;
  limit?: number;
}) {
  const res = await api.get('/users/discover', { params });
  return res.data as {
    users: StudentSummary[];
    total: number;
    page: number;
    totalPages: number;
    filters: { departments: string[]; colleges: string[]; years: number[] };
  };
}

export async function fetchConnections(params?: {
  search?: string;
  department?: string;
  year?: string;
  college?: string;
}) {
  const res = await api.get('/connections', { params });
  return res.data as { connections: ConnectionRecord[]; total: number };
}

export async function fetchConnectionRequests() {
  const res = await api.get('/connections/requests');
  return res.data as {
    incoming: ConnectionRequestRecord[];
    outgoing: ConnectionRequestRecord[];
    counts: { incoming: number; outgoing: number };
  };
}

export async function fetchConnectionSuggestions(limit = 8) {
  const res = await api.get('/connections/suggestions', { params: { limit } });
  return (res.data?.suggestions || []) as StudentSummary[];
}

export async function sendConnectionRequest(targetUserId: string, note = '') {
  const res = await api.post('/connections/request', { targetUserId, note });
  return res.data;
}

export async function acceptConnectionRequest(connectionId: string) {
  const res = await api.put(`/connections/${connectionId}/accept`);
  return res.data;
}

export async function declineConnectionRequest(connectionId: string) {
  const res = await api.put(`/connections/${connectionId}/decline`);
  return res.data;
}

export async function removeOrCancelConnection(connectionId: string) {
  const res = await api.delete(`/connections/${connectionId}`);
  return res.data;
}

export async function fetchSentInvites() {
  const res = await api.get('/invites/sent');
  return (res.data?.invites || []) as InviteRecord[];
}

export async function fetchReceivedInvites() {
  const res = await api.get('/invites/received');
  return (res.data?.invites || []) as InviteRecord[];
}

export async function createFriendInvite(payload: {
  inviteeEmail?: string;
  note?: string;
  expiresInDays?: number;
  maxUses?: number;
}) {
  const res = await api.post('/invites', {
    type: 'platform_friend',
    ...payload
  });
  return res.data as { invite: InviteRecord; inviteUrl: string };
}

export async function createStudyGroupInvite(groupId: string, payload: {
  targetUserId?: string;
  inviteeEmail?: string;
  role?: 'member' | 'admin';
  note?: string;
  maxUses?: number;
}) {
  const res = await api.post(`/study-groups/${groupId}/invites`, payload);
  return res.data as { invite: InviteRecord; inviteUrl: string };
}

export async function fetchGroupInvites(groupId: string) {
  const res = await api.get(`/study-groups/${groupId}/invites`);
  return (res.data?.invites || []) as InviteRecord[];
}

export async function revokeInvite(inviteId: string) {
  const res = await api.post(`/invites/${inviteId}/revoke`);
  return res.data;
}

export async function toggleBlockUser(userId: string) {
  const res = await api.post(`/users/${userId}/block`);
  return res.data as { message: string; blocked: boolean };
}

export async function fetchPrivacySettings() {
  const res = await api.get('/users/me/privacy');
  return res.data as {
    privacySettings: PrivacySettingsState;
    department: string;
    interestTags: string[];
    skillsProfilePublic: boolean;
  };
}

export async function updatePrivacySettings(settings: Partial<PrivacySettingsState>) {
  const res = await api.put('/users/me/privacy', settings);
  return res.data as { message: string; privacySettings: PrivacySettingsState };
}

export async function fetchBlockedUsers() {
  const res = await api.get('/users/me/blocked');
  return (res.data?.blockedUsers || []) as Array<{
    _id: string;
    username?: string;
    full_name?: string;
    avatar_url?: string;
    university?: string;
  }>;
}

export async function fetchUnreadMessageCount() {
  const res = await api.get('/direct-messages/unread-count');
  return Number(res.data?.unreadCount || 0);
}

export async function fetchSocialOverview() {
  const res = await api.get('/dashboard/social-overview');
  return res.data;
}

export async function fetchActivityFeed(limit = 10) {
  const res = await api.get('/dashboard/activity-feed', { params: { limit } });
  return (res.data?.items || []) as Array<{
    id: string;
    kind: string;
    title: string;
    subtitle: string;
    href: string;
    timestamp: string | null;
  }>;
}
