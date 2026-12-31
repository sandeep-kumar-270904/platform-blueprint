import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RequirePermission } from "@/components/auth/RequirePermission";
import AdminPanel from "@/pages/AdminPanel";
import { DashboardOverview } from "@/components/dashboard/DashboardOverview";
import { ReportContentButton } from "@/components/moderation/ReportContentButton";

let mockUser: any = null;
let mockAdminState: any = {
  isAdmin: false,
  governanceRole: "student",
  governanceLabel: "Student",
  roleRank: 0,
  permissions: [],
  hasPermission: () => false,
  loading: false,
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, token: mockUser ? "test-token" : null, loading: false, signOut: vi.fn(), fetchUser: vi.fn() }),
}));

vi.mock("@/hooks/useAdmin", () => ({
  useAdmin: () => mockAdminState,
}));

vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ isDarkMode: false, toggleTheme: vi.fn() }),
}));

vi.mock("@/components/notifications/NotificationBell", () => ({
  NotificationBell: () => <button type="button">NotificationsMock</button>,
}));

vi.mock("@/hooks/useRecentModules", () => ({
  useRecentModules: () => ({ recentModules: [] }),
}));

vi.mock("@/hooks/useAdminGovernance", () => ({
  fetchGovernanceOverview: vi.fn().mockResolvedValue({
    range: "30d",
    generatedAt: new Date().toISOString(),
    users: { total: 42, active: 30, inactive: 10, suspended: 2, verified: 35, newRegistrations: 5, pendingHostVerifications: 1 },
    moderation: { pendingGovernanceReports: 2, pendingModuleReports: 1, totalPendingReports: 3 },
    contentApprovals: { notes: 1, resources: 0, events: 2, opportunities: 0, interviewExperiences: 1, totalPending: 4 },
    platformActivity: {
      publishedOpportunities: 8,
      upcomingEvents: 4,
      communitiesCount: 6,
      recentCommunityPosts: 19,
      notificationsSent: 24,
      notificationEmailFailures: 0,
      announcementsPublished: 2,
    },
    recentActivity: [],
  }),
  fetchGovernanceAnalytics: vi.fn().mockResolvedValue({
    range: "30d",
    bucketUnit: "day",
    generatedAt: new Date().toISOString(),
    registrationTrends: { available: false, reason: "Restricted", series: [] },
    accountStatusDistribution: { available: false, reason: "Restricted", total: null, verified: null, unverified: null, segments: [] },
    contentSubmissionTrends: { available: false, reason: "Restricted", series: [] },
    platformActivityTrends: { available: false, reason: "Restricted", series: [] },
    communityActivity: { available: false, reason: "Restricted", totalCommunities: null, activeCommunities: null, archivedCommunities: null, verifiedCommunities: null, recentPosts: null, topCommunities: [] },
    opportunityAndEventActivity: { available: false, reason: "Restricted", publishedOpportunities: null, pendingOpportunities: null, applicationsInRange: null, upcomingEvents: null, approvedEventsInRange: null, pendingEvents: null, opportunitiesByType: [] },
  }),
  fetchGovernanceActivity: vi.fn().mockResolvedValue({
    logs: [],
    total: 0,
    page: 1,
    limit: 8,
    pages: 1,
    scope: "self_actions_only",
  }),
  searchGovernance: vi.fn().mockResolvedValue({ query: "", results: {} }),
  fetchOperationalHealth: vi.fn().mockResolvedValue({ checkedAt: new Date().toISOString(), overallStatus: "healthy", checks: [] }),
  submitContentReport: vi.fn().mockResolvedValue({ _id: "rep_1", status: "submitted" }),
}));

function renderWithProviders(ui: React.ReactElement, initialRoute = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

describe("Phase 8 Governance Frontend Security & Integration", () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => { store[k] = v; },
        removeItem: (k: string) => { delete store[k]; },
        clear: () => { Object.keys(store).forEach((k) => delete store[k]); },
        key: (idx: number) => Object.keys(store)[idx] ?? null,
        get length() { return Object.keys(store).length; },
      },
      configurable: true,
    });
    if (!window.ResizeObserver) {
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    }
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      })
    );
  });

  it("blocks students from admin routes via ProtectedRoute and AdminPanel", () => {
    mockUser = { id: "s1", email: "student@studenthub.test", role: "student", governanceRole: "student" };
    mockAdminState = {
      isAdmin: false,
      governanceRole: "student",
      governanceLabel: "Student",
      roleRank: 0,
      permissions: [],
      hasPermission: () => false,
      loading: false,
    };

    renderWithProviders(
      <Routes>
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin", "moderator", "super"]}>
              <AdminPanel />
            </ProtectedRoute>
          }
        />
      </Routes>,
      "/admin"
    );

    expect(screen.getByText(/Access Restricted/i)).toBeTruthy();
  });

  it("renders permission-filtered SaaS AdminPanel for authorized moderators (hiding Super Admin DB Explorer)", async () => {
    mockUser = {
      id: "m1",
      email: "mod@studenthub.test",
      role: "admin",
      adminRole: "moderator",
      governanceRole: "content_moderator",
    };
    const modPerms = new Set([
      "view_admin_dashboard",
      "global_admin_search",
      "view_analytics",
      "approve_resources",
      "moderate_content",
      "moderate_reports",
    ]);
    mockAdminState = {
      isAdmin: true,
      governanceRole: "content_moderator",
      governanceLabel: "Content Moderator",
      roleRank: 50,
      permissions: Array.from(modPerms),
      hasPermission: (p: string) => modPerms.has(p),
      loading: false,
    };

    renderWithProviders(<AdminPanel />, "/admin");

    await waitFor(() => {
      expect(screen.getByText(/StudentHub Governance Console/i)).toBeTruthy();
    });
    expect(screen.getAllByText(/Content Approvals/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Reports Center/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Collection Explorer/i)).toBeNull();
  });

  it("integrates Governance Control Plane card on DashboardOverview only for admins, never students", async () => {
    mockUser = { id: "s1", email: "student@studenthub.test", role: "student", governanceRole: "student" };
    const { rerender } = renderWithProviders(
      <DashboardOverview
        stats={{
          notesCount: 1,
          notesViews: 2,
          notesDownloads: 0,
          ideasCount: 0,
          teamsCount: 0,
          notificationsCount: 0,
          totalQuizzes: 0,
          avgQuizScore: 0,
          classroomsCount: 0,
          eventsCount: 0,
          currentStreak: 0,
        }}
      />
    );
    expect(screen.queryByText(/Admin Control Plane/i)).toBeNull();

    mockUser = {
      id: "a1",
      email: "admin@studenthub.test",
      role: "admin",
      governanceRole: "platform_admin",
    };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    rerender(
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <MemoryRouter>
            <DashboardOverview
              stats={{
                notesCount: 1,
                notesViews: 2,
                notesDownloads: 0,
                ideasCount: 0,
                teamsCount: 0,
                notificationsCount: 0,
                totalQuizzes: 0,
                avgQuizScore: 0,
                classroomsCount: 0,
                eventsCount: 0,
                currentStreak: 0,
              }}
            />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Admin Control Plane/i)).toBeTruthy();
      expect(screen.getByText(/Open Moderation Reports/i)).toBeTruthy();
    });
  });

  it("renders ReportContentButton dialog trigger cleanly", () => {
    renderWithProviders(
      <ReportContentButton targetType="event" targetId="ev1" targetTitle="Campus Event" />
    );
    expect(screen.getByRole("button", { name: /Report/i })).toBeTruthy();
  });

  it("enforces permission-aware rendering via RequirePermission and ProtectedRoute requiredPermissions", () => {
    const perms = new Set(["users.view", "content.approve"]);
    mockUser = { id: "m2", email: "mod2@studenthub.test", role: "admin", governanceRole: "content_moderator" };
    mockAdminState = {
      isAdmin: true,
      governanceRole: "content_moderator",
      governanceLabel: "Content Moderator",
      roleRank: 50,
      permissions: Array.from(perms),
      hasPermission: (p: string) => perms.has(p),
      loading: false,
    };

    renderWithProviders(
      <div>
        <RequirePermission permission="content.approve">
          <div>Approved Queue Control</div>
        </RequirePermission>
        <RequirePermission permission="roles.manage" fallback={<div>Role Manager Hidden</div>}>
          <div>Role Manager Visible</div>
        </RequirePermission>
        <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute allowedRoles={["admin"]} requiredPermissions={["roles.manage"]}>
                <div>Super Admin Roles Page</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </div>
    );

    expect(screen.getByText("Approved Queue Control")).toBeTruthy();
    expect(screen.getByText("Role Manager Hidden")).toBeTruthy();
    expect(screen.queryByText("Role Manager Visible")).toBeNull();
    expect(screen.queryByText("Super Admin Roles Page")).toBeNull();
    expect(screen.getByText(/Access Restricted/i)).toBeTruthy();
  });

  it("blocks content_moderator from opportunities.manage routes and allows placement_admin", () => {
    const modPerms = new Set(["content.review", "reports.manage"]);
    mockUser = { id: "m3", email: "mod3@studenthub.test", role: "admin", governanceRole: "content_moderator" };
    mockAdminState = {
      isAdmin: true,
      governanceRole: "content_moderator",
      governanceLabel: "Content Moderator",
      roleRank: 50,
      permissions: Array.from(modPerms),
      hasPermission: (p: string) => modPerms.has(p),
      loading: false,
    };

    const { unmount } = renderWithProviders(
      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requiredPermissions={["opportunities.manage"]}>
              <div>Career Opportunities Admin Workspace</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    );

    expect(screen.queryByText("Career Opportunities Admin Workspace")).toBeNull();
    expect(screen.getByText(/Access Restricted/i)).toBeTruthy();
    unmount();

    const placePerms = new Set(["opportunities.manage", "placement.drives.manage"]);
    mockUser = { id: "p1", email: "place@studenthub.test", role: "admin", governanceRole: "placement_admin" };
    mockAdminState = {
      isAdmin: true,
      governanceRole: "placement_admin",
      governanceLabel: "Placement Admin",
      roleRank: 70,
      permissions: Array.from(placePerms),
      hasPermission: (p: string) => placePerms.has(p),
      loading: false,
    };

    renderWithProviders(
      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requiredPermissions={["opportunities.manage"]}>
              <div>Career Opportunities Admin Workspace</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    );

    expect(screen.getByText("Career Opportunities Admin Workspace")).toBeTruthy();
  });
});
