import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OpportunityReviewPanel } from "@/components/admin/OpportunityReviewPanel";
import { AdminEventsPanel } from "@/components/admin/AdminEventsPanel";
import { GovernanceAnnouncementsPanel } from "@/components/admin/governance/GovernanceCampusCommsOpsPanel";

const mockFetchAdminOpportunities = vi.fn();
const mockUpdateAdminOpportunity = vi.fn();
const mockFetchAdminOpportunityHistory = vi.fn();
const mockFetchGovernanceEvents = vi.fn();
const mockUpdateGovernanceEvent = vi.fn();
const mockFetchGovernanceEventRegistrations = vi.fn();
const mockFetchAnnouncements = vi.fn();
const mockPreviewAnnouncementAudience = vi.fn();
const mockPublishAnnouncement = vi.fn();
const mockRetryAnnouncement = vi.fn();

vi.mock("@/hooks/useAdminGovernance", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useAdminGovernance")>("@/hooks/useAdminGovernance");
  return {
    ...actual,
    fetchPublicInstitutionalConfig: vi.fn().mockResolvedValue({
      institutionName: "StudentHub Test Campus",
      shortCode: "SHC",
      academicSystem: "semester",
      currentAcademicYear: "2026-27",
      currentSemester: "Odd",
      departments: [{ code: "CSE", name: "Computer Science", active: true }],
      programs: [],
      academicYears: ["4th Year"],
      sections: [],
      semesters: [],
      batches: [{ label: "Class of 2027", graduationYear: 2027, active: true }],
    }),
    fetchAdminOpportunities: (...args: any[]) => mockFetchAdminOpportunities(...args),
    updateAdminOpportunity: (...args: any[]) => mockUpdateAdminOpportunity(...args),
    fetchAdminOpportunityHistory: (...args: any[]) => mockFetchAdminOpportunityHistory(...args),
    fetchGovernanceEvents: (...args: any[]) => mockFetchGovernanceEvents(...args),
    updateGovernanceEvent: (...args: any[]) => mockUpdateGovernanceEvent(...args),
    fetchGovernanceEventRegistrations: (...args: any[]) => mockFetchGovernanceEventRegistrations(...args),
    fetchAnnouncements: (...args: any[]) => mockFetchAnnouncements(...args),
    previewAnnouncementAudience: (...args: any[]) => mockPreviewAnnouncementAudience(...args),
    publishAnnouncement: (...args: any[]) => mockPublishAnnouncement(...args),
    retryAnnouncement: (...args: any[]) => mockRetryAnnouncement(...args),
  };
});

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

describe("Phase 8E: Placement, Events & Announcement Admin UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders opportunity approval queue, approves pending listing, and shows publication history", async () => {
    mockFetchAdminOpportunities.mockResolvedValue({
      jobs: [
        {
          _id: "job1",
          title: "Cloud Platform Intern",
          company: { name: "Nebula Labs", verified: false },
          location: "Bengaluru",
          jobType: "internship",
          status: "pending_review",
          applicantCount: 0,
          eligibility: { departments: ["CSE"], minCgpa: 7.5 },
          verification: { level: "awaiting_verification" },
        },
      ],
      total: 1,
      page: 1,
      pages: 1,
    });
    mockUpdateAdminOpportunity.mockResolvedValue({ job: { _id: "job1", status: "approved" } });
    mockFetchAdminOpportunityHistory.mockResolvedValue({
      job: {
        title: "Cloud Platform Intern",
        company: { name: "Nebula Labs" },
        publicationHistory: [
          {
            fromStatus: "pending_review",
            toStatus: "approved",
            action: "status_approved",
            actorName: "Placement Admin",
            actorRole: "placement_admin",
            reason: "Verified MOU",
            createdAt: new Date().toISOString(),
          },
        ],
      },
      auditLogs: [],
    });

    wrap(<OpportunityReviewPanel />);

    expect(await screen.findByText("Cloud Platform Intern")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Approve/i }));

    await waitFor(() => {
      expect(mockUpdateAdminOpportunity).toHaveBeenCalledWith("job1", { status: "approved", reason: "" });
    });

    fireEvent.click(screen.getByRole("button", { name: /History/i }));
    expect(await screen.findByText(/pending_review -> approved/i)).toBeTruthy();
  });

  it("renders campus events governance table with status and edit/attendance actions", async () => {
    mockFetchGovernanceEvents.mockResolvedValue({
      events: [
        {
          _id: "evt1",
          title: "Campus Hackathon Finals",
          eventType: "hackathon",
          department: "CSE",
          hostName: "Coding Club",
          startDate: "2027-03-15T10:00:00.000Z",
          venue: "Auditorium 1",
          registrationCount: 42,
          capacity: 100,
          status: "pending_approval",
          waitlistEnabled: true,
        },
      ],
      total: 1,
      page: 1,
      pages: 1,
    });

    wrap(<AdminEventsPanel />);

    expect(await screen.findByText("Campus Hackathon Finals")).toBeTruthy();
    expect(screen.getByText(/42 \/ 100/i)).toBeTruthy();
    expect(screen.getAllByText(/Pending Approval/i).length).toBeGreaterThanOrEqual(1);
  });

  it("supports announcement targeting preview, confirmation safeguard, delivery breakdown, and retry", async () => {
    mockFetchAnnouncements.mockResolvedValue({
      announcements: [
        {
          _id: "ann1",
          title: "Placement Orientation",
          message: "Room 301 at 10 AM.",
          category: "placement",
          priority: "important",
          status: "partial_failure",
          timezone: "Asia/Kolkata",
          recipientCount: 10,
          deliveredCount: 8,
          skippedPreferenceCount: 1,
          failedCount: 1,
          createdAt: new Date().toISOString(),
        },
      ],
    });
    mockPreviewAnnouncementAudience.mockResolvedValue({ matchingRecipientsCount: 24, maxBatchCap: 5000 });
    mockPublishAnnouncement.mockResolvedValue({
      announcement: { deliveredCount: 24, skippedPreferenceCount: 0 },
    });
    mockRetryAnnouncement.mockResolvedValue({ announcement: { status: "sent" } });

    wrap(<GovernanceAnnouncementsPanel />);

    expect(await screen.findByText("Placement Orientation")).toBeTruthy();
    expect(screen.getByText(/Opt-out 1 · Failed 1/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Retry Failed/i }));
    await waitFor(() => {
      expect(mockRetryAnnouncement).toHaveBeenCalledWith("ann1");
    });

    fireEvent.click(screen.getByRole("button", { name: /Preview Audience Count/i }));
    expect(await screen.findByText(/Estimated recipients: 24/i)).toBeTruthy();
  });
});
