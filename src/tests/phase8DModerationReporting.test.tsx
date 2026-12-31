import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ReportContentButton } from "@/components/moderation/ReportContentButton";
import { GovernanceReportsPanel } from "@/components/admin/governance/GovernanceContentModerationPanel";
import ReportDetailPage from "@/pages/admin/ReportDetailPage";
import ContentReviewPage from "@/pages/admin/ContentReviewPage";

const mockSubmitReport = vi.fn();
const mockFetchReports = vi.fn();
const mockFetchReportDetail = vi.fn();
const mockFetchModerators = vi.fn();
const mockUpdateLifecycle = vi.fn();
const mockFetchContentDetail = vi.fn();
const mockModerateContent = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "m1", email: "mod@studenthub.test", role: "admin", governanceRole: "content_moderator" },
    token: "test-token",
    loading: false,
    signOut: vi.fn(),
    fetchUser: vi.fn(),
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
    submitContentReport: (...args: any[]) => mockSubmitReport(...args),
    fetchGovernanceReports: (...args: any[]) => mockFetchReports(...args),
    fetchGovernanceReportDetail: (...args: any[]) => mockFetchReportDetail(...args),
    fetchModeratorsList: (...args: any[]) => mockFetchModerators(...args),
    updateReportLifecycle: (...args: any[]) => mockUpdateLifecycle(...args),
    fetchModerationContentDetail: (...args: any[]) => mockFetchContentDetail(...args),
    moderateContentItem: (...args: any[]) => mockModerateContent(...args),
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

describe("Phase 8D: Content Moderation & Reporting Center UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSubmitReport.mockResolvedValue({ _id: "rep1", status: "submitted" });
    mockFetchModerators.mockResolvedValue({
      moderators: [{ _id: "mod1", name: "Alex Mod", governanceRole: "content_moderator" }],
    });
    mockFetchReports.mockResolvedValue({
      reports: [
        {
          _id: "rep1",
          category: "abusive_behavior",
          priority: "high",
          status: "submitted",
          targetType: "community_post",
          targetId: "post1",
          targetTitle: "Hostile thread",
          reason: "Personal attacks in replies",
          reporter: { label: "Verified Reporter #A1B2" },
          createdAt: "2026-12-30T10:00:00.000Z",
        },
      ],
      total: 12,
      page: 1,
      pages: 2,
    });
    mockFetchReportDetail.mockResolvedValue({
      report: {
        _id: "rep1",
        category: "abusive_behavior",
        priority: "medium",
        status: "under_review",
        targetType: "note",
        targetId: "note1",
        targetTitle: "Spam Note Title",
        reason: "Contains promotional spam links",
        details: "Multiple external links",
        evidenceReferences: ["https://example.com/evidence.png"],
        reporter: { label: "Verified Reporter #A1B2" },
        internalNotes: [{ _id: "in1", authorName: "Alex Mod", note: "Reviewing links", createdAt: "2026-12-30T10:05:00.000Z" }],
        statusHistory: [
          {
            _id: "sh1",
            fromStatus: null,
            toStatus: "submitted",
            action: "report_submitted",
            actorName: "Reporter (Protected)",
            actorRole: "reporter",
            createdAt: "2026-12-30T10:00:00.000Z",
          },
        ],
        createdAt: "2026-12-30T10:00:00.000Z",
      },
      targetPreview: {
        kind: "note",
        title: "Spam Note Title",
        subtitle: "Computer Networks",
        status: "pending",
      },
      auditHistory: [],
    });
    mockUpdateLifecycle.mockResolvedValue({ updated: true });
    mockFetchContentDetail.mockResolvedValue({
      item: {
        kind: "note",
        title: "Spam Note Title",
        subtitle: "Computer Networks",
        author: "Student A",
        status: "pending",
      },
      reportsCount: 2,
      auditHistory: [
        {
          _id: "au1",
          action: "content_flag",
          actorEmail: "mod@studenthub.test",
          actorRole: "content_moderator",
          outcome: "success",
          createdAt: "2026-12-30T10:00:00.000Z",
        },
      ],
    });
    mockModerateContent.mockResolvedValue({ moderated: true, status: "approved" });
  });

  it("submits confidential report with category and evidence reference via ReportContentButton", async () => {
    wrap(
      <ReportContentButton
        targetType="learning_resource"
        targetId="res_123"
        targetTitle="Broken Video Tutorial"
        defaultCategory="inappropriate_resource"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Report/i }));
    fireEvent.change(screen.getByLabelText(/Summary Reason/i), {
      target: { value: "Misleading external resource link" },
    });
    fireEvent.change(screen.getByLabelText(/Evidence Reference/i), {
      target: { value: "https://example.com/proof.png" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Report/i }));

    await waitFor(() => {
      expect(mockSubmitReport).toHaveBeenCalledWith(
        expect.objectContaining({
          targetType: "learning_resource",
          targetId: "res_123",
          reason: "Misleading external resource link",
          evidenceReferences: ["https://example.com/proof.png"],
        })
      );
    });
  });

  it("supports search, pagination, and Full Case links inside GovernanceReportsPanel", async () => {
    wrap(<GovernanceReportsPanel />);

    await waitFor(() => {
      expect(screen.getByText("Personal attacks in replies")).toBeTruthy();
    });

    const fullCaseLink = screen.getByRole("link", { name: /Full Case/i });
    expect(fullCaseLink.getAttribute("href")).toBe("/admin/moderation/reports/rep1");

    const searchInput = screen.getByPlaceholderText(/Search reason, details, target title, or ID/i);
    fireEvent.change(searchInput, { target: { value: "attacks" } });
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));

    await waitFor(() => {
      expect(mockFetchReports).toHaveBeenCalledWith(
        expect.objectContaining({ q: "attacks", page: 2 })
      );
    });
  });

  it("renders ReportDetailPage with masked reporter, evidence, history, escalation, and resolution dialog", async () => {
    wrap(
      <Routes>
        <Route path="/admin/moderation/reports/:id" element={<ReportDetailPage />} />
      </Routes>,
      "/admin/moderation/reports/rep1"
    );

    await waitFor(() => {
      expect(screen.getByText("Contains promotional spam links")).toBeTruthy();
      expect(screen.getByText("https://example.com/evidence.png")).toBeTruthy();
      expect(screen.getByText(/Verified Reporter #A1B2/)).toBeTruthy();
      expect(screen.getByText("Reviewing links")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Escalate Case/i }));
    await waitFor(() => {
      expect(mockUpdateLifecycle).toHaveBeenCalledWith("rep1", expect.objectContaining({ escalate: true }));
    });

    fireEvent.click(screen.getByRole("button", { name: /^Resolve$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Confirm Report Resolution/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Resolve/i }));
    await waitFor(() => {
      expect(mockUpdateLifecycle).toHaveBeenCalledWith("rep1", expect.objectContaining({ status: "resolved" }));
    });
  });

  it("renders ContentReviewPage and applies content approval action", async () => {
    wrap(
      <Routes>
        <Route path="/admin/moderation/content/:type/:id" element={<ContentReviewPage />} />
      </Routes>,
      "/admin/moderation/content/note/note1"
    );

    await waitFor(() => {
      expect(screen.getByText("Spam Note Title")).toBeTruthy();
      expect(screen.getByText(/2 linked governance reports/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Approve/i }));
    await waitFor(() => {
      expect(screen.getByText(/Confirm Content approve/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Action/i }));
    await waitFor(() => {
      expect(mockModerateContent).toHaveBeenCalledWith("note", "note1", expect.objectContaining({ action: "approve" }));
    });
  });
});
