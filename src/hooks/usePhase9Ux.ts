import api from "@/lib/api";

export interface ProfileCompletionSection {
  id: string;
  label: string;
  completed: boolean;
  optional: boolean;
  missingFields: string[];
  href: string;
  onboardingStep: number;
}

export interface ProfileCompletionSummary {
  percentage: number;
  completedCount: number;
  totalCoreCount: number;
  optionalCompletedCount: number;
  optionalTotalCount: number;
  sections: ProfileCompletionSection[];
}

export interface OnboardingProgressState {
  currentStep: number;
  completedSteps: string[];
  skippedSteps: string[];
  dismissedBanner: boolean;
  lastSavedAt?: string | null;
}

export interface DashboardPreferencesState {
  layout: "balanced" | "compact" | "focus";
  widgetVisibility: {
    onboardingPrompt: boolean;
    statsOverview: boolean;
    peopleSuggestions: boolean;
    scheduleCalendar: boolean;
    recentActivity: boolean;
    learningSummary: boolean;
    careerSummary: boolean;
    aiQuickWidget: boolean;
    supportUpdates: boolean;
  };
  widgetOrder: string[];
  quickShortcuts: string[];
  preferredSubjects: string[];
  opportunityInterests: string[];
  communityInterests: string[];
}

export interface UserUxPreferencesState {
  theme: "light" | "dark" | "system";
  timezone: string;
  dateFormat: "MMM d, yyyy" | "dd/MM/yyyy" | "yyyy-MM-dd";
  timeFormat: "12h" | "24h";
  reducedMotion: "system" | "reduce" | "no-preference";
  fontSize: "default" | "large";
  highContrast: boolean;
}

export interface SecurityOverviewResponse {
  email: string;
  isEmailVerified: boolean;
  authProvider: string;
  hasPassword: boolean;
  connectedProviders: {
    google: boolean;
    github: boolean;
    linkedin: boolean;
  };
  accountStatus: "active" | "deactivated" | "scheduled_deletion";
  deactivatedAt?: string | null;
  sessions: Array<{
    sessionId: string;
    deviceOs: string;
    deviceBrowser: string;
    region: string;
    lastUsedAt: string;
    createdAt: string;
    isCurrent: boolean;
  }>;
  recentActivity: Array<{
    _id: string;
    eventType: string;
    ipAddress?: string;
    userAgent?: string;
    metadata?: Record<string, any>;
    createdAt: string;
  }>;
}

export function applyClientUxPreferences(prefs: Partial<UserUxPreferencesState>) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  if (prefs.theme) {
    if (prefs.theme === "system") {
      localStorage.removeItem("theme");
      const systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.classList.toggle("dark", Boolean(systemDark));
      root.style.colorScheme = systemDark ? "dark" : "light";
    } else {
      localStorage.setItem("theme", prefs.theme);
      root.classList.toggle("dark", prefs.theme === "dark");
      root.style.colorScheme = prefs.theme;
    }
  }

  if (prefs.reducedMotion) {
    root.classList.toggle("reduce-motion", prefs.reducedMotion === "reduce");
  }
  if (prefs.fontSize) {
    root.classList.toggle("text-scale-large", prefs.fontSize === "large");
  }
  if (typeof prefs.highContrast === "boolean") {
    root.classList.toggle("high-contrast", prefs.highContrast);
  }
  try {
    const prev = JSON.parse(localStorage.getItem("sh_ux_prefs") || "{}");
    const merged = { ...prev, ...prefs };
    localStorage.setItem("sh_ux_prefs", JSON.stringify(merged));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("sh:prefs-updated", { detail: { userPreferences: merged } }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchOnboardingState() {
  const res = await api.get<{
    hasCompletedOnboarding: boolean;
    onboardingProgress: OnboardingProgressState;
    onboardingPreferences: Record<string, any>;
    completion: ProfileCompletionSummary;
    completionPct: number;
    profile: Record<string, any>;
  }>("/users/me/onboarding");
  return res.data;
}

export async function fetchProfileCompletion() {
  const res = await api.get<{
    completion: ProfileCompletionSummary;
    completionPct: number;
    institutionVerified: boolean;
  }>("/users/me/completion");
  return res.data;
}

export async function saveOnboardingState(payload: {
  hasCompletedOnboarding?: boolean;
  onboardingProgress?: Partial<OnboardingProgressState>;
  onboardingPreferences?: Record<string, any>;
  profileUpdates?: Record<string, any>;
  dashboardPreferences?: Partial<DashboardPreferencesState>;
}) {
  const res = await api.put<{ message: string; user: any }>("/users/me/onboarding", payload);
  return res.data;
}

export async function fetchDashboardPreferences() {
  const res = await api.get<{
    dashboardPreferences: DashboardPreferencesState;
    defaults: DashboardPreferencesState;
  }>("/users/me/dashboard-preferences");
  return res.data;
}

export async function updateDashboardPreferences(payload: Partial<DashboardPreferencesState>) {
  const res = await api.put<{ dashboardPreferences: DashboardPreferencesState }>(
    "/users/me/dashboard-preferences",
    payload
  );
  return res.data;
}

export async function resetDashboardPreferences() {
  const res = await api.post<{ dashboardPreferences: DashboardPreferencesState }>(
    "/users/me/dashboard-preferences/reset"
  );
  return res.data;
}

export async function fetchUserUxPreferences() {
  const res = await api.get<{ userPreferences: UserUxPreferencesState; locale: string }>(
    "/users/me/preferences"
  );
  return res.data;
}

export async function updateUserUxPreferences(
  payload: Partial<UserUxPreferencesState> & { locale?: string }
) {
  const res = await api.put<{ userPreferences: UserUxPreferencesState; locale: string }>(
    "/users/me/preferences",
    payload
  );
  return res.data;
}

export async function fetchSecurityOverview() {
  const res = await api.get<SecurityOverviewResponse>("/settings/security-overview");
  return res.data;
}

export async function revokeSession(sessionId: string) {
  const res = await api.post<{ revoked: boolean; sessionId: string }>(
    `/settings/sessions/${sessionId}/revoke`
  );
  return res.data;
}

export async function revokeOtherSessions() {
  const res = await api.post<{ revokedCount: number }>("/settings/sessions/revoke-others");
  return res.data;
}

export async function unlinkOAuthProvider(provider: "google" | "github" | "linkedin", currentPassword?: string) {
  const res = await api.post<{ message: string; connectedProviders: SecurityOverviewResponse["connectedProviders"] }>(
    `/settings/providers/${provider}/unlink`,
    { currentPassword }
  );
  return res.data;
}

export interface AccountLifecycleState {
  accountStatus: "active" | "deactivated" | "deletion_requested" | "deleted";
  deactivatedAt: string | null;
  deactivationReason: string;
  deletionRequestStatus: "none" | "pending" | "cancelled" | "completed";
  deletionRequestedAt: string | null;
  deletionScheduledFor: string | null;
  deletionRequestReason: string;
}

export async function fetchAccountLifecycleStatus() {
  const res = await api.get<AccountLifecycleState>("/settings/account-lifecycle");
  return res.data;
}

export async function requestAccountDeletion(payload: {
  email: string;
  currentPassword?: string;
  reason?: string;
}) {
  const res = await api.post<{
    message: string;
    deletionRequestStatus: "pending";
    deletionRequestedAt: string;
    deletionScheduledFor: string;
    deletionRequestReason: string;
  }>("/settings/deletion-request", payload);
  return res.data;
}

export async function cancelAccountDeletionRequest() {
  const res = await api.post<{ message: string; deletionRequestStatus: "cancelled" }>(
    "/settings/deletion-request/cancel"
  );
  return res.data;
}

export async function deactivateAccount(payload: {
  currentPassword?: string;
  confirmText: string;
  reason?: string;
}) {
  const res = await api.post<{ message: string; deactivatedAt: string }>(
    "/settings/deactivate-account",
    payload
  );
  return res.data;
}

export async function deleteAccountWithAuth(payload: { email: string; currentPassword?: string }) {
  const res = await api.post<{ message: string }>("/settings/delete-account", payload);
  return res.data;
}

export async function fetchHelpArticles(params?: { q?: string; category?: string }) {
  const res = await api.get<{
    articles: Array<{
      slug: string;
      category: string;
      categoryLabel: string;
      title: string;
      summary: string;
      routeHref: string;
      relatedSlugs: string[];
      body: string[];
      faqs: Array<{ q: string; a: string }>;
      helpfulCount: number;
      notHelpfulCount: number;
    }>;
    categories: Array<{ id: string; label: string }>;
  }>("/support/help-articles", { params });
  return res.data;
}

export async function fetchHelpArticleBySlug(slug: string) {
  const res = await api.get<{
    article: {
      _id?: string;
      slug: string;
      category: string;
      categoryLabel: string;
      title: string;
      summary: string;
      routeHref: string;
      relatedSlugs: string[];
      body: string[];
      faqs: Array<{ q: string; a: string }>;
      helpfulCount: number;
      notHelpfulCount: number;
    };
    relatedArticles: Array<{
      slug: string;
      title: string;
      summary: string;
      category: string;
      categoryLabel: string;
    }>;
  }>(`/support/help-articles/${encodeURIComponent(slug)}`);
  return res.data;
}

export async function voteHelpArticle(slug: string, helpful: boolean) {
  const res = await api.post<{ slug: string; helpfulCount: number; notHelpfulCount: number }>(
    `/support/help-articles/${slug}/feedback`,
    { helpful }
  );
  return res.data;
}

export interface SupportAttachmentPayload {
  docId?: string | null;
  label: string;
  url: string;
  mimeType?: string;
  size?: number;
}

export async function uploadSupportAttachment(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await api.post<{ attachment: SupportAttachmentPayload }>("/support/attachments", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}

export async function fetchMySupportTickets(params?: { status?: string; page?: number; limit?: number }) {
  const res = await api.get<{ tickets: any[]; total: number; page: number; pages: number }>(
    "/support/tickets/mine",
    { params }
  );
  return res.data;
}

export async function fetchMySupportTicketById(ticketId: string) {
  const res = await api.get<{ ticket: any }>(`/support/tickets/${encodeURIComponent(ticketId)}`);
  return res.data;
}

export async function createSupportTicket(payload: {
  subject: string;
  category: string;
  description: string;
  priority?: string;
  attachments?: SupportAttachmentPayload[];
}) {
  const res = await api.post<{ ticket: any }>("/support/tickets", payload);
  return res.data;
}

export async function replySupportTicket(
  ticketId: string,
  payload: { message: string; attachments?: SupportAttachmentPayload[] }
) {
  const res = await api.post<{ ticket: any }>(`/support/tickets/${ticketId}/replies`, payload);
  return res.data;
}

export async function reopenSupportTicket(ticketId: string, reason = "") {
  const res = await api.post<{ ticket: any }>(`/support/tickets/${ticketId}/reopen`, { reason });
  return res.data;
}

export type FeedbackCategory =
  | "feature_request"
  | "ui_feedback"
  | "bug_report"
  | "general_suggestion"
  | "platform_experience";

export async function uploadFeedbackAttachment(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await api.post<{ attachment: SupportAttachmentPayload }>("/product-feedback/attachments", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}

export async function fetchMyProductFeedback(params?: {
  status?: string;
  category?: string;
  module?: string;
  page?: number;
  limit?: number;
}) {
  const res = await api.get<{ feedback: any[]; total: number; page: number; pages: number }>(
    "/product-feedback/mine",
    { params }
  );
  return res.data;
}

export async function fetchMyProductFeedbackById(id: string) {
  const res = await api.get<{ feedback: any }>(`/product-feedback/${encodeURIComponent(id)}`);
  return res.data;
}

export async function submitProductFeedback(payload: {
  category: FeedbackCategory;
  module?: string;
  title: string;
  description: string;
  rating?: number | null;
  pageContext?: string;
  attachmentUrl?: string;
  attachments?: SupportAttachmentPayload[];
}) {
  const res = await api.post<{ feedback: any }>("/product-feedback", payload);
  return res.data;
}

export async function addProductFeedbackFollowUp(feedbackId: string, message: string) {
  const res = await api.post<{ feedback: any }>(
    `/product-feedback/${encodeURIComponent(feedbackId)}/followups`,
    { message }
  );
  return res.data;
}

export async function fetchAdminSupportTickets(params?: {
  status?: string;
  category?: string;
  priority?: string;
  queue?: "all" | "mine" | "unassigned" | "escalated";
  q?: string;
  page?: number;
}) {
  const res = await api.get<{
    tickets: any[];
    total: number;
    page: number;
    pages: number;
    staffAgents?: Array<{ _id: string; full_name?: string; username?: string; email?: string; governanceRole?: string }>;
  }>("/admin/governance/support-tickets", { params });
  return res.data;
}

export async function updateAdminSupportTicket(
  ticketId: string,
  payload: {
    status?: string;
    priority?: string;
    assignedTo?: string | null;
    replyMessage?: string;
    internalNote?: string;
    escalate?: boolean;
    escalationReason?: string;
    resolutionSummary?: string;
  }
) {
  const res = await api.patch<{ ticket: any }>(`/admin/governance/support-tickets/${ticketId}`, payload);
  return res.data;
}

export async function fetchAdminHelpArticles() {
  const res = await api.get<{
    articles: any[];
    categories: Array<{ id: string; label: string }>;
  }>("/admin/governance/help-articles");
  return res.data;
}

export async function createAdminHelpArticle(payload: {
  title: string;
  slug?: string;
  category: string;
  summary: string;
  body: string[] | string;
  faqs?: Array<{ q: string; a: string }>;
  routeHref?: string;
  status?: "draft" | "published" | "archived";
}) {
  const res = await api.post<{ article: any }>("/admin/governance/help-articles", payload);
  return res.data;
}

export async function updateAdminHelpArticle(
  id: string,
  payload: {
    title?: string;
    category?: string;
    summary?: string;
    body?: string[] | string;
    faqs?: Array<{ q: string; a: string }>;
    routeHref?: string;
    status?: "draft" | "published" | "archived";
  }
) {
  const res = await api.patch<{ article: any }>(`/admin/governance/help-articles/${id}`, payload);
  return res.data;
}

export async function deleteAdminHelpArticle(id: string) {
  const res = await api.delete<{ deleted: boolean; id: string }>(`/admin/governance/help-articles/${id}`);
  return res.data;
}

export async function fetchAdminProductFeedback(params?: {
  status?: string;
  category?: string;
  module?: string;
  priority?: string;
  queue?: "all" | "mine" | "unassigned";
  q?: string;
  page?: number;
}) {
  const res = await api.get<{
    feedback: any[];
    total: number;
    page: number;
    pages: number;
    staffAgents?: Array<{ _id: string; full_name?: string; username?: string; email?: string; governanceRole?: string }>;
  }>("/admin/governance/feedback", { params });
  return res.data;
}

export async function fetchAdminFeedbackAnalytics(params?: {
  category?: string;
  module?: string;
  days?: number;
}) {
  const res = await api.get<{
    windowDays: number;
    totalSubmissions: number;
    uniqueIssuesCount: number;
    duplicateCount: number;
    averageRating: number | null;
    ratedCount: number;
    byCategory: Array<{ _id: string; count: number; uniqueCount: number }>;
    byModule: Array<{ _id: string; count: number; uniqueCount: number }>;
    byStatus: Array<{ _id: string; count: number }>;
    byPriority: Array<{ _id: string; count: number }>;
    commonIssues: Array<{
      module: string;
      category: string;
      count: number;
      uniqueCount: number;
      duplicateCount: number;
      sampleTitle: string;
    }>;
    trend: Array<{ date: string; count: number; uniqueCount: number }>;
  }>("/admin/governance/feedback/analytics", { params });
  return res.data;
}

export async function updateAdminProductFeedback(
  feedbackId: string,
  payload: {
    status?: string;
    priority?: string;
    module?: string;
    assignedTo?: string | null;
    duplicateOf?: string | null;
    adminNote?: string;
    publicReply?: string;
    internalNote?: string;
    statusNote?: string;
  }
) {
  const res = await api.patch<{ feedback: any }>(`/admin/governance/feedback/${feedbackId}`, payload);
  return res.data;
}
