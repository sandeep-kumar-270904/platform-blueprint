import api from "@/lib/api";

export interface GovernanceOverviewData {
  range: string;
  generatedAt: string;
  users: {
    total: number;
    active: number;
    inactive: number;
    suspended: number;
    verified: number;
    newRegistrations: number;
    pendingHostVerifications: number;
  };
  moderation: {
    pendingGovernanceReports: number;
    pendingModuleReports: number;
    totalPendingReports: number;
  };
  contentApprovals: {
    notes: number;
    resources: number;
    events: number;
    opportunities: number;
    interviewExperiences: number;
    totalPending: number;
  };
  platformActivity: {
    publishedOpportunities: number;
    upcomingEvents: number;
    communitiesCount: number;
    recentCommunityPosts: number;
    notificationsSent: number;
    notificationEmailFailures: number;
    announcementsPublished: number;
  };
  recentActivity: Array<{
    _id: string;
    actorEmail?: string;
    actorRole: string;
    action: string;
    category: string;
    targetType?: string;
    targetLabel?: string;
    outcome: string;
    createdAt: string;
  }>;
}

export interface HealthCheckItem {
  id: string;
  name: string;
  status: "healthy" | "degraded" | "not_configured" | "unavailable" | "disconnected";
  mode: "verified_live" | "last_known" | "not_configured" | "unavailable";
  detail: string;
}

export interface GovernanceHealthResponse {
  checkedAt: string;
  overallStatus: "healthy" | "degraded";
  checks: HealthCheckItem[];
}

export interface GovernanceUserRow {
  _id: string;
  full_name?: string;
  username?: string;
  email: string;
  role: string;
  adminRole?: string | null;
  governanceRole?: string;
  resolvedGovernanceRole: string;
  customPermissions?: string[];
  department?: string;
  academicYear?: string;
  batch?: string;
  section?: string;
  registrationNumber?: string;
  isEmailVerified?: boolean;
  institutionVerified?: boolean;
  is_verified_host?: boolean;
  host_verification_status?: string;
  can_host_classrooms?: boolean;
  banned?: boolean;
  suspendedAt?: string | null;
  suspensionReason?: string;
  quizBanned?: boolean;
  teamHuntBanned?: boolean;
  community_muted?: boolean;
  community_suspended?: boolean;
  lastActiveAt?: string;
  created_at?: string;
}

export async function fetchGovernanceOverview(range: "7d" | "30d" | "90d" | "all" = "30d") {
  const res = await api.get<GovernanceOverviewData>("/admin/governance/overview", { params: { range } });
  return res.data;
}

export async function fetchOperationalHealth() {
  const res = await api.get<GovernanceHealthResponse>("/admin/governance/health");
  return res.data;
}

export async function searchGovernance(q: string) {
  const res = await api.get<{ query: string; results: Record<string, any[]> }>("/admin/governance/search", {
    params: { q },
  });
  return res.data;
}

export async function fetchGovernanceUsers(params: {
  q?: string;
  department?: string;
  academicYear?: string;
  status?: string;
  verification?: string;
  governanceRole?: string;
  page?: number;
  limit?: number;
}) {
  const res = await api.get<{ users: GovernanceUserRow[]; total: number; page: number; pages: number }>(
    "/admin/governance/users",
    { params }
  );
  return res.data;
}

export async function fetchGovernanceUserDetail(userId: string) {
  const res = await api.get<{
    user: GovernanceUserRow & { degree?: string; graduation_year?: number; university?: string; location?: string };
    activitySummary: { sharedNotesCount: number; communityPostsCount: number; lastActiveAt: string | null };
    auditHistory: any[];
  }>(`/admin/governance/users/${userId}`);
  return res.data;
}

export async function verifyGovernanceUser(userId: string, verifyHost = false, note = "") {
  const res = await api.post(`/admin/governance/users/${userId}/verify`, { verifyHost, note });
  return res.data;
}

export async function suspendGovernanceUser(userId: string, reason: string) {
  const res = await api.post(`/admin/governance/users/${userId}/suspend`, { reason });
  return res.data;
}

export async function reactivateGovernanceUser(userId: string, note = "") {
  const res = await api.post(`/admin/governance/users/${userId}/reactivate`, { note });
  return res.data;
}

export async function updateUserCapabilities(
  userId: string,
  capabilities: Partial<
    Pick<
      GovernanceUserRow,
      "can_host_classrooms" | "quizBanned" | "teamHuntBanned" | "community_muted" | "community_suspended"
    >
  >
) {
  const res = await api.patch(`/admin/governance/users/${userId}/capabilities`, capabilities);
  return res.data;
}

export async function fetchRbacMatrix() {
  const res = await api.get<{
    permissions: Array<{ key: string; label: string; group: string; risk: string }>;
    roles: Record<string, { key: string; label: string; rank: number; description: string; permissions: string[] }>;
    actorRole: string;
    actorRank: number;
  }>("/admin/governance/rbac/matrix");
  return res.data;
}

export async function assignGovernanceRole(
  userId: string,
  payload: { governanceRole: string; customPermissions?: string[]; department?: string }
) {
  const res = await api.patch(`/admin/governance/users/${userId}/role`, payload);
  return res.data;
}

export async function revokeAdminAccess(userId: string, reason = "") {
  const res = await api.post(`/admin/governance/users/${userId}/revoke-access`, { reason });
  return res.data;
}

export async function fetchContentModerationQueue(params: { type?: string; status?: string; q?: string }) {
  const res = await api.get<{ items: any[] }>("/admin/governance/content", { params });
  return res.data;
}

export async function moderateContentItem(
  type: string,
  id: string,
  payload: { action: "approve" | "reject" | "flag" | "remove" | "archive" | "restore"; reason?: string; internalNote?: string }
) {
  const res = await api.post(`/admin/governance/content/${type}/${id}/moderate`, payload);
  return res.data;
}

export async function fetchGovernanceReports(params: { status?: string; category?: string; priority?: string }) {
  const res = await api.get<{ reports: any[] }>("/admin/governance/reports", { params });
  return res.data;
}

export async function fetchModeratorsList() {
  const res = await api.get<{ moderators: Array<{ _id: string; name: string; governanceRole: string }> }>(
    "/admin/governance/reports/moderators"
  );
  return res.data;
}

export async function updateReportLifecycle(
  reportId: string,
  payload: {
    status?: string;
    priority?: string;
    assignedModeratorId?: string | null;
    internalNote?: string;
    resolutionSummary?: string;
  }
) {
  const res = await api.patch(`/admin/governance/reports/${reportId}/lifecycle`, payload);
  return res.data;
}

export async function submitContentReport(payload: {
  category: string;
  targetType: string;
  targetId: string;
  targetUserId?: string | null;
  targetTitle?: string;
  targetExcerpt?: string;
  reason: string;
  details?: string;
  priority?: "low" | "medium" | "high" | "critical";
}) {
  const res = await api.post("/admin/governance/reports", payload);
  return res.data;
}

export async function fetchInstitutionalConfig() {
  const res = await api.get<any>("/admin/governance/institution");
  return res.data;
}

export async function updateInstitutionalConfig(payload: any) {
  const res = await api.put<any>("/admin/governance/institution", payload);
  return res.data;
}

export async function fetchPlacementSummary() {
  const res = await api.get<any>("/admin/governance/placement/summary");
  return res.data;
}

export async function fetchGovernanceCommunities(q = "") {
  const res = await api.get<{ communities: any[] }>("/admin/governance/communities", { params: q ? { q } : {} });
  return res.data;
}

export async function governCommunity(
  communityId: string,
  action: "verify" | "unverify" | "archive" | "restore",
  reason = ""
) {
  const res = await api.post(`/admin/governance/communities/${communityId}/governance`, { action, reason });
  return res.data;
}

export async function fetchAnnouncements() {
  const res = await api.get<{ announcements: any[] }>("/admin/governance/announcements");
  return res.data;
}

export async function sendSavedAnnouncement(announcementId: string) {
  const res = await api.post<{ announcement: any }>(`/admin/governance/announcements/${announcementId}/send`, {
    confirmed: true,
  });
  return res.data;
}

export async function cancelAnnouncement(announcementId: string) {
  const res = await api.patch<{ announcement: any }>(`/admin/governance/announcements/${announcementId}/cancel`);
  return res.data;
}

export async function previewAnnouncementAudience(targetAudience: {
  roles?: string[];
  departments?: string[];
  academicYears?: string[];
  batches?: string[];
}) {
  const res = await api.post<{ matchingRecipientsCount: number; maxBatchCap: number }>(
    "/admin/governance/announcements/preview",
    { targetAudience }
  );
  return res.data;
}

export async function publishAnnouncement(payload: {
  title: string;
  message: string;
  priority?: "info" | "important" | "urgent";
  actionUrl?: string;
  targetAudience?: { roles?: string[]; departments?: string[]; academicYears?: string[]; batches?: string[] };
  mode: "draft" | "schedule" | "send_now";
  scheduledFor?: string | null;
  confirmed?: boolean;
}) {
  const res = await api.post<{ announcement: any }>("/admin/governance/announcements", payload);
  return res.data;
}

export async function fetchAiGovernanceOverview() {
  const res = await api.get<any>("/admin/governance/ai/overview");
  return res.data;
}

export async function fetchGovernanceAuditLogs(params: {
  category?: string;
  outcome?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const res = await api.get<{ logs: any[]; total: number; page: number; pages: number }>(
    "/admin/governance/audit-logs",
    { params }
  );
  return res.data;
}
