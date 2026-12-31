import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GovernanceOverviewPanel } from "@/components/admin/governance/GovernanceOverviewPanel";

const mockFetchOverview = vi.fn();
const mockFetchAnalytics = vi.fn();
const mockFetchActivity = vi.fn();
const mockSearchGovernance = vi.fn();

vi.mock("@/hooks/useAdminGovernance", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useAdminGovernance")>("@/hooks/useAdminGovernance");
  return {
    ...actual,
    fetchGovernanceOverview: (...args: any[]) => mockFetchOverview(...args),
    fetchGovernanceAnalytics: (...args: any[]) => mockFetchAnalytics(...args),
    fetchGovernanceActivity: (...args: any[]) => mockFetchActivity(...args),
    searchGovernance: (...args: any[]) => mockSearchGovernance(...args),
    fetchOperationalHealth: vi.fn().mockResolvedValue({ checkedAt: new Date().toISOString(), overallStatus: "healthy", checks: [] }),
  };
});

function renderPanel(onNavigateSection = vi.fn(), perms: string[] = []) {
  const permSet = new Set(perms);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter>
          <GovernanceOverviewPanel onNavigateSection={onNavigateSection} hasPermission={(p) => permSet.has(p)} />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

const fullOverview = {
  range: "30d",
  generatedAt: "2026-12-31T10:00:00.000Z",
  scope: { platformWide: true },
  availability: {
    users: { available: true, scope: "platform", reason: null },
    moderation: { available: true, reason: null },
    contentApprovals: { available: true, reason: null },
    resources: { available: true, reason: null },
    opportunities: { available: true, reason: null },
    events: { available: true, reason: null },
    communities: { available: true, reason: null },
    communications: { available: true, reason: null },
    auditLogs: { available: true, scope: "platform", reason: null },
  },
  users: {
    total: 120,
    students: 110,
    active: 88,
    inactive: 28,
    suspended: 4,
    verified: 95,
    newRegistrations: 14,
    pendingHostVerifications: 3,
  },
  moderation: { pendingGovernanceReports: 5, pendingModuleReports: 2, totalPendingReports: 7 },
  contentApprovals: { notes: 2, resources: 1, events: 3, opportunities: 1, interviewExperiences: 0, totalPending: 7 },
  resourceSubmissions: { notesTotal: 45, resourcesTotal: 19, total: 64, notesInRange: 8, resourcesInRange: 4, inRange: 12 },
  platformActivity: {
    publishedOpportunities: 18,
    upcomingEvents: 6,
    communitiesCount: 9,
    recentCommunityPosts: 37,
    notificationsSent: 210,
    notificationEmailFailures: 1,
    announcementsPublished: 4,
  },
  recentActivity: [],
  activityPagination: { page: 1, limit: 8, total: 2, pages: 1 },
};

const fullAnalytics = {
  range: "30d",
  bucketUnit: "day" as const,
  generatedAt: "2026-12-31T10:00:00.000Z",
  registrationTrends: {
    available: true,
    reason: null,
    series: [{ date: "2026-12-30", registrations: 4, students: 4 }],
  },
  accountStatusDistribution: {
    available: true,
    reason: null,
    total: 120,
    verified: 95,
    unverified: 25,
    segments: [
      { name: "Active (30d)", key: "active", value: 88 },
      { name: "Inactive", key: "inactive", value: 28 },
      { name: "Suspended", key: "suspended", value: 4 },
    ],
  },
  contentSubmissionTrends: {
    available: true,
    reason: null,
    series: [{ date: "2026-12-30", notes: 3, resources: 1, events: 1, opportunities: 2 }],
  },
  platformActivityTrends: {
    available: true,
    reason: null,
    series: [{ date: "2026-12-30", posts: 12, applications: 5, events: 1, notes: 3 }],
  },
  communityActivity: {
    available: true,
    reason: null,
    totalCommunities: 9,
    activeCommunities: 8,
    archivedCommunities: 1,
    verifiedCommunities: 6,
    recentPosts: 37,
    topCommunities: [
      {
        _id: "c1",
        name: "Algorithms Hub",
        category: "CS",
        visibility: "public",
        isVerified: true,
        status: "active",
        memberCount: 52,
        discussionCount: 15,
        postsInRange: 19,
      },
    ],
  },
  opportunityAndEventActivity: {
    available: true,
    reason: null,
    publishedOpportunities: 18,
    pendingOpportunities: 2,
    applicationsInRange: 44,
    upcomingEvents: 6,
    approvedEventsInRange: 5,
    pendingEvents: 3,
    opportunitiesByType: [{ type: "internship", count: 12 }],
  },
};

describe("Phase 8B: Central Admin Dashboard & Platform Analytics UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!window.ResizeObserver) {
      window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    mockFetchOverview.mockResolvedValue(fullOverview);
    mockFetchAnalytics.mockResolvedValue(fullAnalytics);
    mockFetchActivity.mockResolvedValue({
      logs: [
        {
          _id: "log1",
          actorEmail: "admin@studenthub.test",
          actorRole: "super_admin",
          action: "user_verified",
          category: "user",
          targetLabel: "Alice CSE",
          outcome: "success",
          createdAt: "2026-12-31T09:30:00.000Z",
        },
      ],
      total: 12,
      page: 1,
      limit: 8,
      pages: 2,
      scope: "platform",
    });
    mockSearchGovernance.mockResolvedValue({ query: "Alice", results: { users: [{ _id: "u1", full_name: "Alice" }] } });
  });

  it("renders real database KPI counts, analytics widgets, all 7 Quick Actions, and paginated activity for Super Admin", async () => {
    const navSpy = vi.fn();
    renderPanel(navSpy, [
      "global_admin_search",
      "view_users",
      "verify_profiles",
      "moderate_content",
      "moderate_reports",
      "send_announcements",
      "publish_opportunities",
      "manage_events",
      "view_analytics",
      "view_audit_logs",
    ]);

    await waitFor(() => {
      expect(screen.getByText(/Central Admin Dashboard & Analytics/i)).toBeTruthy();
      expect(screen.getByText(/110/)).toBeTruthy(); // students
      expect(screen.getByText(/64 total notes & resources/i)).toBeTruthy();
      expect(screen.getByText("Algorithms Hub")).toBeTruthy();
    });

    // All 7 Role-Aware Quick Actions are visible
    expect(screen.getByText("Manage Users")).toBeTruthy();
    expect(screen.getByText("Review Content")).toBeTruthy();
    expect(screen.getByText("Open Moderation")).toBeTruthy();
    expect(screen.getByText("Publish Announcements")).toBeTruthy();
    expect(screen.getByText("Manage Opportunities")).toBeTruthy();
    expect(screen.getByText("Manage Events")).toBeTruthy();
    expect(screen.getByText("Review Platform Activity")).toBeTruthy();

    // Events shortcut navigates to "events" (not broken "legacy-events")
    fireEvent.click(screen.getByRole("button", { name: /Manage Events/i }));
    expect(navSpy).toHaveBeenCalledWith("events");

    // Date range filter and Activity Pagination triggers backend calls
    fireEvent.click(screen.getByRole("button", { name: "Last 7d" }));
    await waitFor(() => {
      expect(mockFetchOverview).toHaveBeenCalledWith("7d", expect.any(Object));
      expect(mockFetchAnalytics).toHaveBeenCalledWith("7d", expect.any(Object));
    });

    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    await waitFor(() => {
      expect(mockFetchActivity).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
    });
  });

  it("hides unauthorized Quick Actions and distinguishes Unavailable metrics from 0 / empty states", async () => {
    mockFetchOverview.mockResolvedValue({
      ...fullOverview,
      availability: {
        ...fullOverview.availability,
        users: { available: false, reason: "Restricted: requires users.view permission" },
        opportunities: { available: false, reason: "Restricted: requires opportunities.manage permission" },
      },
      users: {
        total: null,
        students: null,
        active: null,
        inactive: null,
        suspended: null,
        verified: null,
        newRegistrations: null,
        pendingHostVerifications: null,
      },
      contentApprovals: { notes: 0, resources: 0, events: 0, opportunities: 0, interviewExperiences: 0, totalPending: 0 },
      platformActivity: {
        ...fullOverview.platformActivity,
        publishedOpportunities: null,
        upcomingEvents: 0,
      },
    });
    mockFetchAnalytics.mockResolvedValue({
      ...fullAnalytics,
      registrationTrends: { available: true, reason: null, series: [{ date: "2026-12-30", registrations: 0, students: 0 }] },
      accountStatusDistribution: {
        available: false,
        reason: "Restricted: requires users.view permission",
        total: null,
        verified: null,
        unverified: null,
        segments: [],
      },
    });

    // Moderator without users, opportunities, announcements, or events permissions
    renderPanel(vi.fn(), ["moderate_content", "moderate_reports", "view_analytics"]);

    await waitFor(() => {
      expect(screen.getAllByText(/Restricted: requires users.view permission/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Metric Unavailable/i)).toBeTruthy();
      expect(screen.getByText(/No user registrations recorded in the selected date window\./i)).toBeTruthy();
    });

    expect(screen.queryByText("Manage Users")).toBeNull();
    expect(screen.queryByText("Manage Opportunities")).toBeNull();
    expect(screen.queryByText("Publish Announcements")).toBeNull();
    expect(screen.queryByText("Manage Events")).toBeNull();
    expect(screen.getByText("Review Content")).toBeTruthy();
    expect(screen.getByText("Open Moderation")).toBeTruthy();
  });
});
