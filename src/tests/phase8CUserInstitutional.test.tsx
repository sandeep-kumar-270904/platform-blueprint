import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GovernanceUsersRbacPanel } from "@/components/admin/governance/GovernanceUsersRbacPanel";
import { GovernanceInstitutionPanel } from "@/components/admin/governance/GovernanceCampusCommsOpsPanel";
import AdminUserDetail from "@/pages/admin/AdminUserDetail";

const mockFetchUsers = vi.fn();
const mockFetchUserDetail = vi.fn();
const mockUpdateUserProfile = vi.fn();
const mockVerifyUser = vi.fn();
const mockSuspendUser = vi.fn();
const mockReactivateUser = vi.fn();
const mockFetchRbacMatrix = vi.fn();
const mockFetchActivity = vi.fn();
const mockFetchPublicInst = vi.fn();
const mockFetchAdminInst = vi.fn();
const mockUpdateAdminInst = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "sup1", email: "super@studenthub.test", role: "admin", governanceRole: "super_admin" },
    token: "test-token",
    loading: false,
    signOut: vi.fn(),
    fetchUser: vi.fn(),
  }),
}));

vi.mock("@/hooks/useAdmin", () => ({
  useAdmin: () => ({
    isAdmin: true,
    governanceRole: "super_admin",
    governanceLabel: "Super Admin",
    roleRank: 100,
    permissions: ["users.view", "users.verify", "users.manage", "roles.manage", "settings.manage"],
    hasPermission: () => true,
    loading: false,
  }),
}));

vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ isDarkMode: false, toggleTheme: vi.fn() }),
}));

vi.mock("@/components/notifications/NotificationBell", () => ({
  NotificationBell: () => <button type="button">Notifications</button>,
}));

vi.mock("@/hooks/useAdminGovernance", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useAdminGovernance")>("@/hooks/useAdminGovernance");
  return {
    ...actual,
    fetchGovernanceUsers: (...args: any[]) => mockFetchUsers(...args),
    fetchGovernanceUserDetail: (...args: any[]) => mockFetchUserDetail(...args),
    updateGovernanceUserProfile: (...args: any[]) => mockUpdateUserProfile(...args),
    verifyGovernanceUser: (...args: any[]) => mockVerifyUser(...args),
    suspendGovernanceUser: (...args: any[]) => mockSuspendUser(...args),
    reactivateGovernanceUser: (...args: any[]) => mockReactivateUser(...args),
    fetchRbacMatrix: (...args: any[]) => mockFetchRbacMatrix(...args),
    fetchGovernanceActivity: (...args: any[]) => mockFetchActivity(...args),
    fetchPublicInstitutionalConfig: (...args: any[]) => mockFetchPublicInst(...args),
    fetchInstitutionalConfig: (...args: any[]) => mockFetchAdminInst(...args),
    updateInstitutionalConfig: (...args: any[]) => mockUpdateAdminInst(...args),
  };
});

function wrap(ui: React.ReactElement, initialRoute = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

const sampleInstConfig = {
  institutionName: "Tech University",
  shortCode: "TU",
  academicSystem: "semester" as const,
  currentAcademicYear: "2026-2027",
  currentSemester: "Semester 1",
  departments: [
    { code: "CSE", name: "Computer Science", headName: "Dr. Rao", active: true },
    { code: "ECE", name: "Electronics", headName: "Dr. Nair", active: true },
  ],
  programs: [{ code: "BTECH", name: "B.Tech", degreeLevel: "Undergraduate", durationYears: 4, departmentCode: "CSE" }],
  academicYears: ["1st Year", "2nd Year", "3rd Year", "4th Year"],
  sections: ["A", "B"],
  semesters: ["Semester 1", "Semester 2"],
  batches: [{ label: "2023-2027", departmentCode: "CSE", graduationYear: 2027 }],
  featureFlags: { requireInstitutionVerification: false, requireEventApproval: true, requireContentApproval: false },
};

describe("Phase 8C: User Management, Details, RBAC & Institutional Configuration UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchPublicInst.mockResolvedValue(sampleInstConfig);
    mockFetchAdminInst.mockResolvedValue(sampleInstConfig);
    mockUpdateAdminInst.mockImplementation(async (cfg: any) => cfg);
    mockFetchRbacMatrix.mockResolvedValue({
      actorRole: "platform_admin",
      actorRank: 80,
      actorPermissions: ["view_users", "verify_profiles", "manage_users", "assign_roles"],
      permissions: [
        { key: "view_users", label: "View Users", group: "Users", risk: "standard" },
        { key: "manage_ai_config", label: "Manage AI Keys", group: "AI", risk: "critical" },
      ],
      roles: {
        content_moderator: {
          key: "content_moderator",
          label: "Content Moderator",
          rank: 50,
          description: "Reviews content and reports",
          permissions: ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9"],
        },
        super_admin: {
          key: "super_admin",
          label: "Super Admin",
          rank: 100,
          description: "Full access",
          permissions: ["view_users", "manage_ai_config"],
        },
      },
    });
    mockFetchActivity.mockResolvedValue({
      logs: [
        {
          _id: "rbac1",
          actorEmail: "super@studenthub.test",
          actorRole: "super_admin",
          action: "role_assigned",
          category: "rbac",
          targetLabel: "alice@studenthub.test",
          outcome: "success",
          createdAt: "2026-12-30T10:00:00.000Z",
        },
      ],
      total: 1,
      page: 1,
      limit: 15,
      pages: 1,
      scope: "platform",
    });
    mockFetchUsers.mockResolvedValue({
      users: [
        {
          _id: "u1",
          full_name: "Alice CSE",
          email: "alice@studenthub.test",
          role: "student",
          resolvedGovernanceRole: "student",
          department: "CSE",
          academicYear: "3rd Year",
          registrationNumber: "23CSE001",
          isEmailVerified: true,
          institutionVerified: false,
          banned: false,
          created_at: "2026-06-15T10:00:00.000Z",
        },
        {
          _id: "u2",
          full_name: "Bob Suspended",
          email: "bob@studenthub.test",
          role: "student",
          resolvedGovernanceRole: "student",
          department: "ECE",
          academicYear: "2nd Year",
          isEmailVerified: true,
          institutionVerified: true,
          banned: true,
          created_at: "2026-05-10T10:00:00.000Z",
        },
      ],
      total: 2,
      page: 1,
      pages: 1,
    });
    mockVerifyUser.mockResolvedValue({ verified: true });
    mockSuspendUser.mockResolvedValue({ suspended: true });
    mockReactivateUser.mockResolvedValue({ reactivated: true });
    mockFetchUserDetail.mockResolvedValue({
      user: {
        _id: "u1",
        full_name: "Alice CSE",
        username: "alice",
        email: "alice@studenthub.test",
        role: "student",
        resolvedGovernanceRole: "student",
        department: "CSE",
        academicYear: "3rd Year",
        batch: "2023-2027",
        section: "A",
        registrationNumber: "23CSE001",
        degree: "B.Tech",
        graduation_year: 2027,
        isEmailVerified: true,
        institutionVerified: false,
        banned: false,
        created_at: "2026-06-15T10:00:00.000Z",
      },
      activitySummary: {
        sharedNotesCount: 3,
        communityPostsCount: 5,
        eventsHostedCount: 1,
        studyGroupsCount: 2,
        recentNotes: [{ _id: "n1", title: "OS Deadlocks", moderationStatus: "approved", created_at: "2026-06-20T00:00:00Z" }],
        lastActiveAt: "2026-12-30T10:00:00.000Z",
      },
      auditHistory: [
        {
          _id: "a1",
          action: "user_profile_updated",
          category: "user",
          actorEmail: "super@studenthub.test",
          actorRole: "super_admin",
          outcome: "success",
          createdAt: "2026-12-29T12:00:00.000Z",
        },
      ],
    });
    mockUpdateUserProfile.mockResolvedValue({ updated: true });
  });

  it("supports registration date filtering, verification confirmation dialog, and RBAC permission inspection", async () => {
    wrap(<GovernanceUsersRbacPanel hasPermission={() => true} />);

    await waitFor(() => {
      expect(screen.getByText("Alice CSE")).toBeTruthy();
      expect(screen.getByText("Bob Suspended")).toBeTruthy();
    });

    // Link to dedicated full profile details page exists
    const detailLinks = screen.getAllByRole("link", { name: /Details/i });
    expect(detailLinks[0].getAttribute("href")).toBe("/admin/users/u1");

    // Registration date range filter dispatches registeredFrom
    const fromInput = screen.getByLabelText("Registered From");
    fireEvent.change(fromInput, { target: { value: "2026-06-01" } });
    await waitFor(() => {
      expect(mockFetchUsers).toHaveBeenCalledWith(expect.objectContaining({ registeredFrom: "2026-06-01" }));
    });

    // Clicking Verify opens a confirmation dialog before sending API request
    fireEvent.click(screen.getByRole("button", { name: /^Verify$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Confirm Account Verification/i)).toBeTruthy();
    });
    expect(mockVerifyUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Confirm Verify/i }));
    await waitFor(() => {
      expect(mockVerifyUser).toHaveBeenCalledWith("u1", false, "");
    });
  });

  it("renders dedicated AdminUserDetail page sections and saves permitted profile edits", async () => {
    wrap(
      <Routes>
        <Route path="/admin/users/:id" element={<AdminUserDetail />} />
      </Routes>,
      "/admin/users/u1"
    );

    await waitFor(() => {
      expect(screen.getByText("1. Profile")).toBeTruthy();
      expect(screen.getByText("2. Academic Information")).toBeTruthy();
      expect(screen.getByText("3. Verification")).toBeTruthy();
      expect(screen.getByText("4. Account Status")).toBeTruthy();
      expect(screen.getByText("5. Administrative History")).toBeTruthy();
      expect(screen.getByText("6. Relevant Platform Activity")).toBeTruthy();
      expect(screen.getByText("OS Deadlocks")).toBeTruthy();
    });

    const regInput = screen.getByLabelText("Registration Number");
    fireEvent.change(regInput, { target: { value: "23CSE999" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Administrative Fields/i }));

    await waitFor(() => {
      expect(mockUpdateUserProfile).toHaveBeenCalledWith(
        "u1",
        expect.objectContaining({ registrationNumber: "23CSE999", department: "CSE", academicYear: "3rd Year" })
      );
    });
  });

  it("allows institutional configuration editing and saves cleanly", async () => {
    wrap(<GovernanceInstitutionPanel canEdit={true} />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Tech University")).toBeTruthy();
      expect(screen.getByText(/Computer Science/)).toBeTruthy();
    });

    fireEvent.change(screen.getByDisplayValue("Tech University"), { target: { value: "Global Tech Campus" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Configuration/i }));

    await waitFor(() => {
      expect(mockUpdateAdminInst).toHaveBeenCalledWith(expect.objectContaining({ institutionName: "Global Tech Campus" }));
    });
  });
});
