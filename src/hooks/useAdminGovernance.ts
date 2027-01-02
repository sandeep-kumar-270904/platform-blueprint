import api from "@/lib/api";

export interface GovernanceDomainAvailability {
  available: boolean;
  reason?: string | null;
  scope?: string;
}

export interface GovernanceOverviewData {
  range: string;
  generatedAt: string;
  cached?: boolean;
  scope?: { department?: string; platformWide?: boolean };
  availability?: Record<string, GovernanceDomainAvailability>;
  users: {
    total: number | null;
    students?: number | null;
    active: number | null;
    inactive: number | null;
    suspended: number | null;
    verified: number | null;
    newRegistrations: number | null;
    pendingHostVerifications: number | null;
  };
  moderation: {
    pendingGovernanceReports: number | null;
    pendingModuleReports: number | null;
    totalPendingReports: number | null;
  };
  contentApprovals: {
    notes: number | null;
    resources: number | null;
    events: number | null;
    opportunities: number | null;
    interviewExperiences: number | null;
    totalPending: number | null;
  };
  resourceSubmissions?: {
    notesTotal: number | null;
    resourcesTotal: number | null;
    total: number | null;
    notesInRange: number | null;
    resourcesInRange: number | null;
    inRange: number | null;
  };
  platformActivity: {
    publishedOpportunities: number | null;
    upcomingEvents: number | null;
    communitiesCount: number | null;
    recentCommunityPosts: number | null;
    notificationsSent: number | null;
    notificationEmailFailures: number | null;
    announcementsPublished: number | null;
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
  activityPagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface GovernanceAnalyticsData {
  range: string;
  bucketUnit: "day" | "month";
  generatedAt: string;
  cached?: boolean;
  registrationTrends: {
    available: boolean;
    reason?: string | null;
    scope?: string;
    series: Array<{ date: string; registrations: number; students: number }>;
  };
  accountStatusDistribution: {
    available: boolean;
    reason?: string | null;
    total: number | null;
    verified: number | null;
    unverified: number | null;
    segments: Array<{ name: string; key: string; value: number }>;
  };
  contentSubmissionTrends: {
    available: boolean;
    reason?: string | null;
    series: Array<{ date: string; notes: number; resources: number; events: number; opportunities: number }>;
  };
  platformActivityTrends: {
    available: boolean;
    reason?: string | null;
    series: Array<{ date: string; posts: number; applications: number; events: number; notes: number }>;
  };
  communityActivity: {
    available: boolean;
    reason?: string | null;
    totalCommunities: number | null;
    activeCommunities: number | null;
    archivedCommunities: number | null;
    verifiedCommunities: number | null;
    recentPosts: number | null;
    topCommunities: Array<{
      _id: string;
      name: string;
      category: string;
      visibility: string;
      isVerified: boolean;
      status: string;
      memberCount: number;
      discussionCount: number;
      postsInRange: number;
    }>;
  };
  opportunityAndEventActivity: {
    available: boolean;
    reason?: string | null;
    publishedOpportunities: number | null;
    pendingOpportunities: number | null;
    applicationsInRange: number | null;
    upcomingEvents: number | null;
    approvedEventsInRange: number | null;
    pendingEvents: number | null;
    opportunitiesByType: Array<{ type: string; count: number }>;
  };
}

export interface GovernanceActivityResponse {
  logs: GovernanceOverviewData["recentActivity"];
  total: number;
  page: number;
  limit: number;
  pages: number;
  scope: "platform" | "self_actions_only";
}

export interface HealthCheckItem {
  id: string;
  name: string;
  status: "healthy" | "degraded" | "not_configured" | "unavailable" | "disconnected" | "unknown";
  mode: "verified_live" | "last_known" | "not_configured" | "unavailable";
  detail: string;
}

export interface GovernanceHealthResponse {
  checkedAt: string;
  overallStatus: "healthy" | "degraded";
  errorRates?: {
    notificationErrorRatePct24h: number;
    aiErrorRatePct24h: number;
    adminActionErrors24h: number;
  };
  externalMonitoring?: {
    configured: boolean;
    status: string;
    requirements: string;
  };
  runtimeMetrics?: {
    startedAt: string;
    totalRequests: number;
    clientErrors4xx: number;
    serverErrors5xx: number;
    clientExceptionsTotal?: number;
    recentServerErrors: Array<{
      timestamp?: string;
      firstSeenAt?: string;
      lastSeenAt?: string;
      count?: number;
      requestId: string | null;
      method: string;
      path: string;
      statusCode: number;
      message: string;
    }>;
    recentClientErrors?: Array<{
      route: string;
      name: string;
      message: string;
      componentHint?: string | null;
      count?: number;
      lastSeenAt?: string;
    }>;
  };
  databaseTelemetry?: {
    readyState: number;
    maxPoolSize: number;
    connectionErrors: number;
    disconnectEvents: number;
    slowQueryThresholdMs: number;
    recentSlowQueries: Array<{
      collection: string;
      operation: string;
      durationMs: number;
      recordedAt: string;
    }>;
  } | null;
  activeAlerts?: Array<{
    id: string;
    severity: string;
    title: string;
    detail: string;
    runbookRef?: string;
  }>;
  failedEmailBreakdown?: Array<{
    reason: string;
    count: number;
    maxAttempts: number;
  }>;
  backgroundJobs?: Array<{
    name: string;
    schedule: string;
    status: string;
    isStuck?: boolean;
    lastRunAt: string | null;
    lastSuccessAt: string | null;
    lastDurationMs: number | null;
    runCount: number;
    errorCount: number;
    lastError: string | null;
  }>;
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

export async function fetchGovernanceOverview(
  range: "7d" | "30d" | "90d" | "all" = "30d",
  options?: { refresh?: boolean; activityPage?: number; activityLimit?: number }
) {
  const res = await api.get<GovernanceOverviewData>("/admin/governance/overview", {
    params: {
      range,
      ...(options?.refresh ? { refresh: "1" } : {}),
      ...(options?.activityPage ? { activityPage: options.activityPage } : {}),
      ...(options?.activityLimit ? { activityLimit: options.activityLimit } : {}),
    },
  });
  return res.data;
}

export async function fetchGovernanceAnalytics(
  range: "7d" | "30d" | "90d" | "all" = "30d",
  options?: { refresh?: boolean }
) {
  const res = await api.get<GovernanceAnalyticsData>("/admin/governance/analytics", {
    params: { range, ...(options?.refresh ? { refresh: "1" } : {}) },
  });
  return res.data;
}

export async function fetchGovernanceActivity(params: {
  range?: "7d" | "30d" | "90d" | "all";
  category?: string;
  page?: number;
  limit?: number;
}) {
  const res = await api.get<GovernanceActivityResponse>("/admin/governance/activity", { params });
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
  registeredFrom?: string;
  registeredTo?: string;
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
    user: GovernanceUserRow & {
      degree?: string;
      graduation_year?: number;
      university?: string;
      location?: string;
      institutionVerifiedAt?: string;
      accountVerifiedAt?: string;
    };
    activitySummary: {
      sharedNotesCount: number;
      communityPostsCount: number;
      eventsHostedCount?: number;
      studyGroupsCount?: number;
      recentNotes?: Array<{ _id: string; title: string; subject?: string; moderationStatus?: string; created_at: string }>;
      lastActiveAt: string | null;
    };
    auditHistory: any[];
  }>(`/admin/governance/users/${userId}`);
  return res.data;
}

export async function updateGovernanceUserProfile(
  userId: string,
  payload: {
    full_name?: string;
    department?: string;
    academicYear?: string;
    batch?: string;
    section?: string;
    registrationNumber?: string;
    degree?: string;
    university?: string;
    graduation_year?: number | null;
  }
) {
  const res = await api.patch(`/admin/governance/users/${userId}/profile`, payload);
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
    actorPermissions?: string[];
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

export async function fetchContentModerationQueue(params: {
  type?: string;
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const res = await api.get<{ items: any[]; total?: number; page?: number; pages?: number }>(
    "/admin/governance/content",
    { params }
  );
  return res.data;
}

export async function fetchModerationContentDetail(type: string, id: string) {
  const res = await api.get<{ item: any; reportsCount: number; auditHistory: any[] }>(
    `/admin/governance/content/${type}/${id}`
  );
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

export async function fetchGovernanceReports(params: {
  status?: string;
  category?: string;
  priority?: string;
  targetType?: string;
  q?: string;
  sort?: "newest" | "oldest" | "priority";
  page?: number;
  limit?: number;
}) {
  const res = await api.get<{ reports: any[]; total?: number; page?: number; pages?: number }>(
    "/admin/governance/reports",
    { params }
  );
  return res.data;
}

export async function fetchGovernanceReportDetail(reportId: string) {
  const res = await api.get<{ report: any; targetPreview: any; auditHistory: any[] }>(
    `/admin/governance/reports/${reportId}`
  );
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
    resolutionAction?: string;
    escalate?: boolean;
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
  evidenceReferences?: string[];
  priority?: "low" | "medium" | "high" | "critical";
}) {
  const res = await api.post("/admin/governance/reports", payload);
  return res.data;
}

export interface InstitutionalStructure {
  institutionName: string;
  shortCode: string;
  academicSystem: "semester" | "trimester" | "quarter";
  currentAcademicYear: string;
  currentSemester: string;
  departments: Array<{ code: string; name: string; headName?: string; active?: boolean }>;
  programs: Array<{ code: string; name: string; degreeLevel?: string; durationYears?: number; departmentCode?: string; active?: boolean }>;
  academicYears: string[];
  sections: string[];
  semesters: string[];
  batches: Array<{ label: string; departmentCode?: string; graduationYear: number; active?: boolean }>;
  featureFlags?: Record<string, boolean>;
}

export async function fetchPublicInstitutionalConfig() {
  const res = await api.get<InstitutionalStructure>("/institution/config");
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

export async function retryAnnouncement(announcementId: string) {
  const res = await api.post<{ announcement: any }>(`/admin/governance/announcements/${announcementId}/retry`);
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
  eligibleGroup?: string;
}) {
  const res = await api.post<{
    matchingRecipientsCount: number;
    maxBatchCap: number;
    requiresLargeAudienceConfirmation?: boolean;
  }>(
    "/admin/governance/announcements/preview",
    { targetAudience }
  );
  return res.data;
}

export async function publishAnnouncement(payload: {
  title: string;
  message: string;
  category?: "general" | "department" | "academic" | "placement" | "event" | "platform_notice";
  priority?: "info" | "important" | "urgent";
  actionUrl?: string;
  timezone?: string;
  targetAudience?: { roles?: string[]; departments?: string[]; academicYears?: string[]; batches?: string[]; eligibleGroup?: string };
  mode: "draft" | "schedule" | "send_now";
  scheduledFor?: string | null;
  confirmed?: boolean;
}) {
  const res = await api.post<{ announcement: any }>("/admin/governance/announcements", payload);
  return res.data;
}

export async function fetchGovernanceEvents(params?: {
  status?: string;
  eventType?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const res = await api.get<{ events: any[]; total: number; page: number; pages: number }>(
    "/admin/governance/events",
    { params }
  );
  return res.data;
}

export async function updateGovernanceEvent(eventId: string, payload: Record<string, any>) {
  const res = await api.patch<{ event: any }>(`/admin/governance/events/${eventId}`, payload);
  return res.data;
}

export async function fetchGovernanceEventRegistrations(eventId: string) {
  const res = await api.get<{
    event: any;
    registrations: any[];
    summary: {
      total: number;
      confirmed: number;
      pending: number;
      waitlisted: number;
      attended: number;
      noShow: number;
      attendanceRecordsCount: number;
    };
  }>(`/admin/governance/events/${eventId}/registrations`);
  return res.data;
}

export async function publishGovernanceEventAnnouncement(
  eventId: string,
  payload: { title: string; message: string }
) {
  const res = await api.post<{ announcements: any[]; recipientCount: number; notifiedCount: number }>(
    `/admin/governance/events/${eventId}/announcements`,
    payload
  );
  return res.data;
}

export async function fetchAdminOpportunities(params?: {
  status?: string;
  sourceType?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const res = await api.get<{ jobs: any[]; total: number; page: number; pages: number }>(
    "/admin/career-opportunities/jobs",
    { params }
  );
  return res.data;
}

export async function createAdminOpportunity(payload: Record<string, any>) {
  const res = await api.post<{ job: any }>("/admin/career-opportunities/jobs", payload);
  return res.data;
}

export async function updateAdminOpportunity(jobId: string, payload: Record<string, any>) {
  const res = await api.patch<{ job: any }>(`/admin/career-opportunities/jobs/${jobId}`, payload);
  return res.data;
}

export async function fetchAdminOpportunityHistory(jobId: string) {
  const res = await api.get<{ job: any; auditLogs: any[] }>(
    `/admin/career-opportunities/jobs/${jobId}/history`
  );
  return res.data;
}

export async function fetchAiGovernanceOverview(days = 7) {
  const res = await api.get<any>("/admin/governance/ai/overview", { params: { days } });
  return res.data;
}

export async function updateAiGovernancePolicy(payload: {
  provider?: "gemini" | "openai_compatible";
  model?: string;
  isEnabled?: boolean;
  dailyLimitPerUser?: number;
  allowUserProvidedKeys?: boolean;
}) {
  const res = await api.patch<{ saved: boolean; platformConfig: any }>("/admin/governance/ai/config", payload);
  return res.data;
}

export async function fetchGovernanceAuditLogs(params: {
  category?: string;
  outcome?: string;
  actor?: string;
  action?: string;
  targetType?: string;
  dateFrom?: string;
  dateTo?: string;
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

export async function fetchGovernanceAuditLogDetail(logId: string) {
  const res = await api.get<{ log: any }>(`/admin/governance/audit-logs/${logId}`);
  return res.data;
}

export async function fetchGovernanceDeletionRequests(status = "pending") {
  const res = await api.get<{ requests: any[]; total: number }>("/admin/governance/deletion-requests", {
    params: { status },
  });
  return res.data;
}

export async function processGovernanceDeletionRequest(
  userId: string,
  payload: { decision: "approve_anonymize" | "reject"; note?: string }
) {
  const res = await api.post<{ processed: boolean; decision: string; userId: string }>(
    `/admin/governance/deletion-requests/${encodeURIComponent(userId)}/process`,
    payload
  );
  return res.data;
}

export async function fetchGovernanceProductAnalytics(params?: { days?: number; institutionId?: string }) {
  const res = await api.get<any>("/admin/governance/product-analytics", { params });
  return res.data;
}

export async function fetchGovernanceInstitutions() {
  const res = await api.get<{ institutions: any[] }>("/admin/governance/institutions");
  return res.data;
}

export async function createGovernanceInstitution(payload: {
  name: string;
  domain: string;
  billingContact: string;
  seatLimit?: number;
  status?: "trial" | "active" | "suspended";
  adminEmail?: string;
}) {
  const res = await api.post<{ institution: any }>("/admin/governance/institutions", payload);
  return res.data;
}

export async function fetchGovernanceInquiries() {
  const res = await api.get<{ inquiries: any[] }>("/admin/governance/inquiries");
  return res.data;
}

export async function updateGovernanceInquiry(id: string, payload: { status?: string; adminNotes?: string }) {
  const res = await api.patch<{ inquiry: any }>(`/admin/governance/inquiries/${id}`, payload);
  return res.data;
}

export async function fetchGovernanceAmbassadors() {
  const res = await api.get<{ ambassadors: any[] }>("/admin/governance/ambassadors");
  return res.data;
}

export async function updateGovernanceAmbassador(id: string, status: "approved" | "paused" | "none") {
  const res = await api.patch<{ updated: boolean; ambassadorStatus: string }>(
    `/admin/governance/ambassadors/${id}`,
    { status }
  );
  return res.data;
}
