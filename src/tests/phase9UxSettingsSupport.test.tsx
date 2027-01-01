import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";

import OnboardingFlow from "@/pages/OnboardingFlow";
import HelpCenterPage from "@/pages/HelpCenterPage";
import SupportTicketsPage from "@/pages/SupportTicketsPage";
import PreferencesSettings from "@/pages/PreferencesSettings";
import { GovernanceSupportFeedbackPanel } from "@/components/admin/governance/GovernanceSupportFeedbackPanel";
import { TagChipInput } from "@/components/profile/TagChipInput";
import { ProfileCompletionCard } from "@/components/profile/ProfileCompletionCard";
import PrivacySettings from "@/pages/PrivacySettings";
import { SecuritySettings } from "@/components/dashboard/SecuritySettings";
import AccountSettings from "@/pages/AccountSettings";
import { formatRegionalDate, formatRegionalTime, isValidTimezone } from "@/lib/dateFormat";

const mockFetchUser = vi.fn().mockResolvedValue(undefined);
const mockSaveOnboardingState = vi.fn().mockResolvedValue({ message: "Saved", user: {} });
const mockCreateSupportTicket = vi.fn().mockResolvedValue({
  ticket: { _id: "tk_new", ticketNumber: "SH-9001", subject: "Need help", status: "open", priority: "medium", replies: [] },
});
const mockVoteHelpArticle = vi.fn().mockResolvedValue({ slug: "getting-started-onboarding", helpfulCount: 4, notHelpfulCount: 0 });
const mockUpdateAdminTicket = vi.fn().mockResolvedValue({
  ticket: { _id: "tk_1", ticketNumber: "SH-1001", subject: "Login issue", category: "account_access", priority: "high", status: "in_progress", description: "Help", replies: [] },
});

const stableMockUser = {
  id: "user_1",
  email: "alex@studenthub.test",
  full_name: "Alex Student",
  username: "alex_s",
  role: "student",
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: stableMockUser,
    token: "test-token",
    loading: false,
    fetchUser: mockFetchUser,
    signOut: vi.fn(),
  }),
}));

vi.mock("@/hooks/useAdminGovernance", () => ({
  fetchPublicInstitutionalConfig: vi.fn().mockResolvedValue({
    collegeInfo: { name: "State Institute of Tech" },
    departments: [{ name: "Computer Science", code: "CSE" }],
    academicYears: ["1st Year", "2nd Year", "3rd Year", "Final Year"],
    semesters: ["Sem 1", "Sem 5"],
    sections: ["A", "B"],
    batches: ["2023-2027", "2024-2028"],
  }),
}));

vi.mock("@/hooks/usePhase9Ux", () => ({
  applyClientUxPreferences: vi.fn(),
  fetchOnboardingState: vi.fn().mockResolvedValue({
    hasCompletedOnboarding: false,
    onboardingProgress: { currentStep: 3, completedSteps: ["welcome", "basic_profile"], skippedSteps: [], dismissedBanner: false },
    onboardingPreferences: { primary_goal: "Placement & Career Prep", learning_style: "Mix of Both", time_availability: "5-10 hrs", six_month_goals: [] },
    completionPct: 45,
    profile: { full_name: "Alex Student", username: "alex_s", university: "State Institute of Tech", department: "Computer Science (CSE)", skills: [], interestTags: [] },
  }),
  saveOnboardingState: (...args: any[]) => mockSaveOnboardingState(...args),
  fetchProfileCompletion: vi.fn().mockResolvedValue({
    completionPct: 75,
    institutionVerified: false,
    completion: {
      percentage: 75,
      completedCount: 3,
      totalCoreCount: 4,
      optionalCompletedCount: 1,
      optionalTotalCount: 2,
      sections: [],
    },
  }),
  fetchUserUxPreferences: vi.fn().mockResolvedValue({
    userPreferences: {
      theme: "system",
      timezone: "UTC",
      dateFormat: "MMM d, yyyy",
      timeFormat: "12h",
      reducedMotion: "system",
      fontSize: "default",
      highContrast: false,
    },
    locale: "en",
  }),
  updateUserUxPreferences: vi.fn().mockResolvedValue({
    userPreferences: { theme: "dark", timezone: "UTC", dateFormat: "MMM d, yyyy", timeFormat: "12h", reducedMotion: "reduce", fontSize: "large", highContrast: false },
    locale: "en",
  }),
  fetchSecurityOverview: vi.fn().mockResolvedValue({
    email: "alex@studenthub.test",
    isEmailVerified: true,
    authProvider: "local",
    hasPassword: true,
    connectedProviders: { google: true, github: false, linkedin: false },
    accountStatus: "active",
    sessions: [
      { sessionId: "s1", deviceOs: "Windows", deviceBrowser: "Chrome", region: "Local", lastUsedAt: new Date().toISOString(), createdAt: new Date().toISOString(), isCurrent: true },
      { sessionId: "s2", deviceOs: "Linux", deviceBrowser: "Firefox", region: "Campus", lastUsedAt: new Date().toISOString(), createdAt: new Date().toISOString(), isCurrent: false },
    ],
    recentActivity: [{ _id: "ev1", eventType: "login_success", userAgent: "Chrome", createdAt: new Date().toISOString() }],
  }),
  revokeSession: vi.fn().mockResolvedValue({ revoked: true }),
  revokeOtherSessions: vi.fn().mockResolvedValue({ revokedCount: 1 }),
  unlinkOAuthProvider: vi.fn().mockResolvedValue({ message: "google disconnected", connectedProviders: { google: false, github: false, linkedin: false } }),
  fetchDashboardPreferences: vi.fn().mockResolvedValue({
    dashboardPreferences: {
      layout: "balanced",
      widgetVisibility: {
        onboardingPrompt: true,
        statsOverview: true,
        peopleSuggestions: true,
        scheduleCalendar: true,
        recentActivity: true,
        learningSummary: true,
        careerSummary: true,
        aiQuickWidget: true,
        supportUpdates: true,
      },
      widgetOrder: ["statsOverview", "scheduleCalendar"],
      quickShortcuts: ["learning", "communities"],
      preferredSubjects: ["Systems"],
      opportunityInterests: [],
      communityInterests: [],
    },
  }),
  updateDashboardPreferences: vi.fn().mockResolvedValue({ dashboardPreferences: { layout: "compact" } }),
  resetDashboardPreferences: vi.fn().mockResolvedValue({
    dashboardPreferences: {
      layout: "balanced",
      widgetVisibility: {
        onboardingPrompt: true,
        statsOverview: true,
        peopleSuggestions: true,
        scheduleCalendar: true,
        recentActivity: true,
        learningSummary: true,
        careerSummary: true,
        aiQuickWidget: true,
        supportUpdates: true,
      },
      widgetOrder: ["statsOverview", "scheduleCalendar"],
      quickShortcuts: ["learning"],
      preferredSubjects: [],
      opportunityInterests: [],
      communityInterests: [],
    },
  }),
  fetchHelpArticles: vi.fn().mockResolvedValue({
    articles: [
      {
        slug: "getting-started-onboarding",
        category: "getting_started",
        categoryLabel: "Getting Started",
        title: "Getting Started & Personalizing Your Command Center",
        summary: "Complete or resume onboarding steps.",
        routeHref: "/onboarding",
        relatedSlugs: [],
        body: ["Use /onboarding to set your academic stage and learning goals."],
        faqs: [{ q: "Can I skip?", a: "Yes, optional steps can be skipped." }],
        helpfulCount: 3,
        notHelpfulCount: 0,
      },
    ],
    categories: [{ id: "all", label: "All Topics" }, { id: "getting_started", label: "Getting Started" }],
  }),
  voteHelpArticle: (...args: any[]) => mockVoteHelpArticle(...args),
  fetchHelpArticleBySlug: vi.fn().mockResolvedValue({
    article: {
      slug: "getting-started-onboarding",
      category: "getting_started",
      categoryLabel: "Getting Started",
      title: "Getting Started & Personalizing Your Command Center",
      summary: "Complete or resume onboarding steps.",
      routeHref: "/onboarding",
      relatedSlugs: [],
      body: ["Use /onboarding to set your academic stage and learning goals."],
      faqs: [{ q: "Can I skip?", a: "Yes, optional steps can be skipped." }],
      helpfulCount: 3,
      notHelpfulCount: 0,
    },
    relatedArticles: [],
  }),
  uploadSupportAttachment: vi.fn().mockResolvedValue({
    attachment: { docId: "doc_1", label: "evidence.png", url: "/api/support/attachments/doc_1/download" },
  }),
  fetchMySupportTickets: vi.fn().mockResolvedValue({
    tickets: [
      {
        _id: "tk_1",
        ticketNumber: "SH-1001",
        subject: "Issue uploading transcript",
        category: "technical_issue",
        priority: "medium",
        status: "open",
        description: "Upload timed out.",
        replies: [],
      },
    ],
    total: 1,
    page: 1,
    pages: 1,
  }),
  fetchMySupportTicketById: vi.fn().mockResolvedValue({
    ticket: {
      _id: "tk_1",
      ticketNumber: "SH-1001",
      subject: "Issue uploading transcript",
      category: "technical_issue",
      priority: "medium",
      status: "open",
      description: "Upload timed out.",
      replies: [],
    },
  }),
  createSupportTicket: (...args: any[]) => mockCreateSupportTicket(...args),
  replySupportTicket: vi.fn().mockResolvedValue({ ticket: {} }),
  reopenSupportTicket: vi.fn().mockResolvedValue({ ticket: {} }),
  uploadFeedbackAttachment: vi.fn().mockResolvedValue({
    attachment: { docId: "fb_doc_1", label: "bug.png", url: "/api/product-feedback/attachments/fb_doc_1/download" },
  }),
  fetchMyProductFeedback: vi.fn().mockResolvedValue({ feedback: [], total: 0, page: 1, pages: 1 }),
  fetchMyProductFeedbackById: vi.fn().mockResolvedValue({ feedback: null }),
  submitProductFeedback: vi.fn().mockResolvedValue({
    feedback: { _id: "fb_1", feedbackRef: "FB-2027-AA11BB", title: "Idea", category: "platform_experience", module: "dashboard", status: "new" },
  }),
  addProductFeedbackFollowUp: vi.fn().mockResolvedValue({ feedback: {} }),
  fetchAdminSupportTickets: vi.fn().mockResolvedValue({
    tickets: [
      {
        _id: "tk_1",
        ticketNumber: "SH-1001",
        subject: "Login issue",
        category: "account_access",
        priority: "high",
        status: "open",
        description: "Help logging in",
        userId: { full_name: "Alex", email: "alex@studenthub.test" },
        replies: [],
        internalNotes: [{ _id: "in_1", authorName: "Agent", authorRole: "support_staff", note: "Private check" }],
      },
    ],
    staffAgents: [{ _id: "ag_1", full_name: "Support Agent", governanceRole: "support_staff" }],
  }),
  updateAdminSupportTicket: (...args: any[]) => mockUpdateAdminTicket(...args),
  fetchAdminHelpArticles: vi.fn().mockResolvedValue({
    articles: [
      {
        _id: "art_1",
        slug: "getting-started-onboarding",
        category: "getting_started",
        categoryLabel: "Getting Started",
        title: "Getting Started & Personalizing Your Command Center",
        summary: "Guide overview",
        status: "published",
        helpfulCount: 3,
        notHelpfulCount: 0,
      },
    ],
    categories: [{ id: "getting_started", label: "Getting Started" }],
  }),
  createAdminHelpArticle: vi.fn().mockResolvedValue({
    article: { _id: "art_2", slug: "new-draft", title: "New Draft", category: "getting_started", categoryLabel: "Getting Started", summary: "Draft", status: "draft" },
  }),
  updateAdminHelpArticle: vi.fn().mockResolvedValue({ article: { _id: "art_1", status: "draft" } }),
  deleteAdminHelpArticle: vi.fn().mockResolvedValue({ deleted: true, id: "art_1" }),
  fetchAdminProductFeedback: vi.fn().mockResolvedValue({
    feedback: [
      {
        _id: "fb_1",
        feedbackRef: "FB-2027-111111",
        title: "Add keyboard cheat sheet",
        category: "feature_request",
        module: "dashboard",
        priority: "high",
        description: "Would help power users",
        status: "new",
        userId: { full_name: "Alex" },
        internalNotes: [{ _id: "fin_1", authorName: "Staff", note: "Internal review note" }],
      },
    ],
  }),
  fetchAdminFeedbackAnalytics: vi.fn().mockResolvedValue({
    windowDays: 30,
    totalSubmissions: 3,
    uniqueIssuesCount: 2,
    duplicateCount: 1,
    averageRating: 4.5,
    ratedCount: 2,
    byCategory: [{ _id: "feature_request", count: 2, uniqueCount: 2 }],
    byModule: [{ _id: "dashboard", count: 2, uniqueCount: 1 }],
    byStatus: [{ _id: "new", count: 2 }, { _id: "duplicate", count: 1 }],
    byPriority: [{ _id: "high", count: 1 }],
    commonIssues: [],
    trend: [{ date: "2027-01-01", count: 3, uniqueCount: 2 }],
  }),
  updateAdminProductFeedback: vi.fn().mockResolvedValue({ feedback: { _id: "fb_1", status: "planned" } }),
  fetchAccountLifecycleStatus: vi.fn().mockResolvedValue({
    accountStatus: "active",
    deactivatedAt: null,
    deactivationReason: "",
    deletionRequestStatus: "none",
    deletionRequestedAt: null,
    deletionScheduledFor: null,
    deletionRequestReason: "",
  }),
  requestAccountDeletion: vi.fn().mockResolvedValue({
    message: "Scheduled",
    deletionRequestStatus: "pending",
    deletionRequestedAt: "2027-01-01T12:00:00.000Z",
    deletionScheduledFor: "2027-01-15T12:00:00.000Z",
    deletionRequestReason: "Done",
  }),
  cancelAccountDeletionRequest: vi.fn().mockResolvedValue({ message: "Cancelled", deletionRequestStatus: "cancelled" }),
  deactivateAccount: vi.fn().mockResolvedValue({ message: "Deactivated", deactivatedAt: "2027-01-01T12:00:00.000Z" }),
  deleteAccountWithAuth: vi.fn().mockResolvedValue({ message: "Deleted" }),
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <header>MockHeader</header>,
}));

vi.mock("@/pages/SettingsLayout", () => ({
  SettingsLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/hooks/usePhase1Social", () => ({
  fetchPrivacySettings: vi.fn().mockResolvedValue({
    privacySettings: {
      profileVisibility: "public",
      searchable: true,
      showDepartmentYear: true,
      showConnections: true,
      showActivity: true,
      showOnlineStatus: true,
      showContactInfo: false,
      showLearningProgress: true,
      showSharedResources: true,
      showCommunityMemberships: true,
      showSkillsProfile: true,
      allowMessagesFrom: "everyone",
    },
  }),
  updatePrivacySettings: vi.fn().mockResolvedValue({}),
  fetchBlockedUsers: vi.fn().mockResolvedValue([]),
  toggleBlockUser: vi.fn().mockResolvedValue({}),
}));

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

describe("Phase 9 Frontend UX, Onboarding, Preferences, Help & Support", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resumes 7-stage onboarding at saved step and persists progress", async () => {
    wrap(<OnboardingFlow />);
    await waitFor(() => expect(screen.getByText(/Stage 3 of 7/i)).toBeTruthy());
    expect(screen.getByText(/Academic Information/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    await waitFor(() => expect(mockSaveOnboardingState).toHaveBeenCalled());
  });

  it("renders grounded Help Center articles and submits helpful vote", async () => {
    wrap(<HelpCenterPage />);
    await waitFor(() =>
      expect(screen.getAllByText(/Getting Started & Personalizing Your Command Center/i).length).toBeGreaterThanOrEqual(1)
    );
    const yesBtn = screen.getByRole("button", { name: /Yes \(3\)/i });
    fireEvent.click(yesBtn);
    await waitFor(() => expect(mockVoteHelpArticle).toHaveBeenCalledWith("getting-started-onboarding", true));
  });

  it("renders student Support & Feedback console and creates support ticket", async () => {
    wrap(<SupportTicketsPage />);
    await waitFor(() => expect(screen.getAllByText(/Issue uploading transcript/i).length).toBeGreaterThanOrEqual(1));

    fireEvent.change(screen.getByPlaceholderText(/Cannot access placement drive pass/i), {
      target: { value: "Need assistance with calendar sync" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Include clear steps or context/i), {
      target: { value: "Events show wrong offset." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Ticket/i }));

    await waitFor(() => expect(mockCreateSupportTicket).toHaveBeenCalled());
  });

  it("renders Dashboard & UX Preferences customization controls", async () => {
    wrap(<PreferencesSettings />);
    await waitFor(() => expect(screen.getByText(/Appearance, Language & Accessibility/i)).toBeTruthy());
    expect(screen.getByText(/Dashboard Layout/i)).toBeTruthy();
  });

  it("renders Admin Governance Support & Feedback panel with valid workflow states", async () => {
    wrap(<GovernanceSupportFeedbackPanel />);
    await waitFor(() => expect(screen.getByText(/Login issue/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Ticket status"), { target: { value: "in_progress" } });
    await waitFor(() => expect(mockUpdateAdminTicket).toHaveBeenCalledWith("tk_1", { status: "in_progress" }));
  });

  it("TagChipInput adds, deduplicates case-insensitively, and removes entries", () => {
    const onChange = vi.fn();
    wrap(
      <TagChipInput
        id="skills-input"
        label="Technical Skills"
        value={["React"]}
        onChange={onChange}
      />
    );
    const input = screen.getByLabelText("Technical Skills");
    fireEvent.change(input, { target: { value: "react" } });
    fireEvent.click(screen.getByRole("button", { name: /Add to Technical Skills/i }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/already added/i)).toBeTruthy();

    fireEvent.change(input, { target: { value: "TypeScript" } });
    fireEvent.click(screen.getByRole("button", { name: /Add to Technical Skills/i }));
    expect(onChange).toHaveBeenCalledWith(["React", "TypeScript"]);

    fireEvent.click(screen.getByRole("button", { name: /Remove React/i }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("ProfileCompletionCard shows missing core links, separates optional sections, and marks unverified info honestly", () => {
    wrap(
      <ProfileCompletionCard
        institutionVerified={false}
        completion={{
          percentage: 50,
          completedCount: 2,
          totalCoreCount: 4,
          optionalCompletedCount: 0,
          optionalTotalCount: 2,
          sections: [
            { id: "basic", label: "Basic Profile", completed: true, optional: false, missingFields: [], href: "/settings#section-basic", onboardingStep: 2 },
            { id: "academic", label: "Academic Information", completed: false, optional: false, missingFields: ["Department"], href: "/settings#section-academic", onboardingStep: 3 },
            { id: "avatar_bio", label: "Profile Photo & Bio", completed: false, optional: true, missingFields: ["Short bio"], href: "/settings#section-basic", onboardingStep: 2 },
          ],
        }}
      />
    );
    expect(screen.getByText(/50% Core Complete/i)).toBeTruthy();
    expect(screen.getByText(/Self-Reported \(Pending Verification\)/i)).toBeTruthy();
    expect(screen.getByText(/Missing: Department/i)).toBeTruthy();
    expect(screen.getByText(/\(Optional\)/i)).toBeTruthy();
  });

  it("OnboardingFlow Stage 7 introduces all 7 key StudentHub modules", async () => {
    wrap(<OnboardingFlow />);
    await waitFor(() => expect(screen.getByText(/Stage 3 of 7/i)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /7\. Platform Tour/i }));
    await waitFor(() => expect(screen.getByText(/Explore Your StudentHub Modules/i)).toBeTruthy());
    expect(screen.getByText(/Learning Workspace/i)).toBeTruthy();
    expect(screen.getByText(/Communities/i)).toBeTruthy();
    expect(screen.getByText(/People & Connections/i)).toBeTruthy();
    expect(screen.getByText(/Virtual Classrooms/i)).toBeTruthy();
    expect(screen.getByText(/Events & Calendar/i)).toBeTruthy();
    expect(screen.getByText(/Opportunities/i)).toBeTruthy();
    expect(screen.getByText(/AI Assistant/i)).toBeTruthy();
  });

  it("PrivacySettings renders Live Visibility Preview toggling Campus Peer vs Connected Student", async () => {
    wrap(<PrivacySettings />);
    await waitFor(() => expect(screen.getByText(/Live Visibility Preview/i)).toBeTruthy());
    expect(screen.getByText(/Protected \(Hidden\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Connected Student/i }));
    expect(screen.getByText(/Discoverable in Search/i)).toBeTruthy();
  });

  it("SecuritySettings displays connected providers, active sessions, and recovery link", async () => {
    wrap(<SecuritySettings />);
    await waitFor(() => expect(screen.getByText(/Active Sessions \(2\)/i)).toBeTruthy());
    expect(screen.getByText(/Current Session/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Forgot current password/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Disconnect/i })).toBeTruthy();
  });

  it("Phase 9C: regional formatting utility formats date/time across timezones and validates IANA timezones", () => {
    expect(isValidTimezone("Asia/Kolkata")).toBe(true);
    expect(isValidTimezone("Mars/Invalid")).toBe(false);
    const isoDate = "2027-01-15T14:30:00.000Z";
    expect(formatRegionalDate(isoDate, { dateFormat: "yyyy-MM-dd", timezone: "UTC" })).toBe("2027-01-15");
    expect(formatRegionalDate(isoDate, { dateFormat: "dd/MM/yyyy", timezone: "UTC" })).toBe("15/01/2027");
    expect(formatRegionalTime(isoDate, { timeFormat: "24h", timezone: "UTC" })).toBe("14:30");
  });

  it("Phase 9C: PreferencesSettings supports keyboard shortcut toggle and shows honest regional preview", async () => {
    wrap(<PreferencesSettings />);
    await waitFor(() => expect(screen.getByText(/Additional UI translations are not yet active/i)).toBeTruthy());
    const learningChip = screen.getByRole("checkbox", { name: /Learning Workspace/i });
    fireEvent.keyDown(learningChip, { key: " " });
    expect(learningChip.getAttribute("aria-checked")).toBe("false");
  });

  it("Phase 9D: Support Staff workspace displays private internal notes, staff assignment, and escalation controls", async () => {
    wrap(<GovernanceSupportFeedbackPanel />);
    await waitFor(() => expect(screen.getByText(/Private Internal Notes/i)).toBeTruthy());
    expect(screen.getByText(/Private check/i)).toBeTruthy();
    expect(screen.getByLabelText(/Assign ticket/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Escalate/i }));
    await waitFor(() =>
      expect(mockUpdateAdminTicket).toHaveBeenCalledWith("tk_1", {
        escalate: true,
        escalationReason: "Escalated for specialist review",
      })
    );
  });

  it("Phase 9E: Admin Feedback workspace displays real analytics summary and private internal notes", async () => {
    wrap(<GovernanceSupportFeedbackPanel />);
    const fbTab = screen.getByRole("tab", { name: /Product Feedback/i });
    fireEvent.mouseDown(fbTab);
    fireEvent.click(fbTab);
    await waitFor(() => expect(screen.getByText(/Feedback Analytics/i)).toBeTruthy());
    expect(screen.getByText(/Marked Duplicates/i)).toBeTruthy();
    expect(screen.getByText(/Internal review note/i)).toBeTruthy();
    expect(screen.getByText(/FB-2027-111111/i)).toBeTruthy();
  });

  it("Phase 9F: AccountSettings displays scheduled deletion request (14-day grace), deactivation, and permanent deletion controls", async () => {
    wrap(<AccountSettings />);
    await waitFor(() => expect(screen.getByText(/Account Lifecycle & Deletion Requests/i)).toBeTruthy());
    expect(screen.getByRole("button", { name: /Request Scheduled Deletion \(14-Day Grace\)/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Deactivate Account/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Delete Account Permanently/i })).toBeTruthy();
  });
});
