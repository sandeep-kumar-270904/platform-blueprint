import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  GovernanceAuditLogsPanel,
  GovernanceOperationsPanel,
} from "@/components/admin/governance/GovernanceCampusCommsOpsPanel";
import { GovernanceOverviewPanel } from "@/components/admin/governance/GovernanceOverviewPanel";

const mockFetchOperationalHealth = vi.fn();
const mockFetchAiGovernanceOverview = vi.fn();
const mockUpdateAiGovernancePolicy = vi.fn();
const mockFetchGovernanceAuditLogs = vi.fn();
const mockFetchGovernanceAuditLogDetail = vi.fn();
const mockFetchGovernanceOverview = vi.fn();
const mockFetchGovernanceAnalytics = vi.fn();
const mockFetchGovernanceActivity = vi.fn();
const mockSearchGovernance = vi.fn();

vi.mock("@/hooks/useAdminGovernance", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useAdminGovernance")>("@/hooks/useAdminGovernance");
  return {
    ...actual,
    fetchOperationalHealth: (...args: any[]) => mockFetchOperationalHealth(...args),
    fetchAiGovernanceOverview: (...args: any[]) => mockFetchAiGovernanceOverview(...args),
    updateAiGovernancePolicy: (...args: any[]) => mockUpdateAiGovernancePolicy(...args),
    fetchPlacementSummary: vi.fn().mockResolvedValue(null),
    fetchGovernanceAuditLogs: (...args: any[]) => mockFetchGovernanceAuditLogs(...args),
    fetchGovernanceAuditLogDetail: (...args: any[]) => mockFetchGovernanceAuditLogDetail(...args),
    fetchGovernanceOverview: (...args: any[]) => mockFetchGovernanceOverview(...args),
    fetchGovernanceAnalytics: (...args: any[]) => mockFetchGovernanceAnalytics(...args),
    fetchGovernanceActivity: (...args: any[]) => mockFetchGovernanceActivity(...args),
    searchGovernance: (...args: any[]) => mockSearchGovernance(...args),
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

describe("Phase 8F: AI Governance, Audit Logs, Monitoring & Global Search UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders live platform health, error rates, masked AI provider status, actual vs estimated tokens, and policy controls", async () => {
    mockFetchOperationalHealth.mockResolvedValue({
      checkedAt: new Date().toISOString(),
      overallStatus: "healthy",
      errorRates: { notificationErrorRatePct24h: 1.2, aiErrorRatePct24h: 2.5, adminActionErrors24h: 0 },
      externalMonitoring: {
        configured: false,
        status: "not_configured",
        requirements: "Set SENTRY_DSN for multi-region APM traces.",
      },
      checks: [
        { id: "database", name: "MongoDB Primary Store", status: "healthy", mode: "verified_live", detail: "Connected (ping 4ms)" },
        { id: "email_smtp", name: "SMTP Outbound Email", status: "not_configured", mode: "not_configured", detail: "Mock mode" },
      ],
    });
    mockFetchAiGovernanceOverview.mockResolvedValue({
      canManageConfig: true,
      costNote: "Token metrics distinguish provider-reported counts from character-length estimates.",
      platformConfig: {
        provider: "gemini",
        model: "gemini-2.5-flash",
        maskedKey: "AIza****9876",
        hasKey: true,
        isEnabled: true,
        dailyLimitPerUser: 50,
        allowUserProvidedKeys: true,
      },
      providersSummary: [
        { id: "gemini", name: "Google Gemini", active: true, configured: true, model: "gemini-2.5-flash", status: "healthy" },
        { id: "openai_compatible", name: "OpenAI-Compatible Gateway", active: false, configured: false, model: "gpt-4o-mini", status: "not_configured" },
      ],
      telemetry: {
        totalRequests: 42,
        totalRequestsAllTime: 190,
        failedRequests: 1,
        rateLimitedRequests: 2,
        tokenSummary: { providerReportedTokens: 12000, estimatedTokens: 3400 },
        byFeature: [{ _id: "notes_summarizer", calls: 25, failed: 0, reportedTokens: 10000, estimatedTokens: 0 }],
        topUsers: [{ _id: "u1", userName: "Alice CSE", department: "CSE", calls: 15, reportedTokens: 6000, estimatedTokens: 500 }],
      },
    });
    mockUpdateAiGovernancePolicy.mockResolvedValue({ saved: true, platformConfig: {} });

    wrap(<GovernanceOperationsPanel hasPermission={() => true} />);

    expect(await screen.findByText("MongoDB Primary Store")).toBeTruthy();
    expect(screen.getByText(/Notifications 1.2%/i)).toBeTruthy();
    expect(screen.getByText(/12,000/)).toBeTruthy();
    expect(screen.getByText(/3,400/)).toBeTruthy();
    expect(screen.getByText(/Alice CSE \(CSE\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Save AI Policy/i }));
    await waitFor(() => {
      expect(mockUpdateAiGovernancePolicy).toHaveBeenCalled();
    });
  });

  it("renders audit log explorer with filters and opens read-only detail inspection modal", async () => {
    const record = {
      _id: "log1",
      createdAt: new Date().toISOString(),
      actorEmail: "super@studenthub.test",
      actorRole: "super_admin",
      category: "ai",
      action: "ai_governance_policy_updated",
      targetType: "ai_provider_config",
      targetLabel: "gemini:gemini-2.5-flash",
      targetId: "cfg1",
      outcome: "success",
      metadata: { dailyLimitPerUser: 75 },
    };
    mockFetchGovernanceAuditLogs.mockResolvedValue({ logs: [record], total: 1, page: 1, pages: 1 });
    mockFetchGovernanceAuditLogDetail.mockResolvedValue({ log: record });

    wrap(<GovernanceAuditLogsPanel />);

    expect(await screen.findByText("ai_governance_policy_updated")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /View/i }));
    expect(await screen.findByText(/Audit Record Detail \(Read-Only\)/i)).toBeTruthy();
    expect(screen.getByText(/"dailyLimitPerUser": 75/)).toBeTruthy();
  });

  it("surfaces operational alerts banner on overview when live health check reports degraded state", async () => {
    mockFetchGovernanceOverview.mockResolvedValue({
      range: "30d",
      generatedAt: new Date().toISOString(),
      users: { total: 10, active: 8, inactive: 2, suspended: 0, verified: 6, newRegistrations: 2, pendingHostVerifications: 0 },
      moderation: { pendingGovernanceReports: 0, pendingModuleReports: 0, totalPendingReports: 0 },
      contentApprovals: { notes: 0, resources: 0, events: 0, opportunities: 0, interviewExperiences: 0, totalPending: 0 },
      platformActivity: { publishedOpportunities: 3, upcomingEvents: 2, communitiesCount: 4, recentCommunityPosts: 5, notificationsSent: 20, notificationEmailFailures: 0, announcementsPublished: 1 },
      recentActivity: [],
      availability: {},
    });
    mockFetchGovernanceAnalytics.mockResolvedValue(null);
    mockFetchGovernanceActivity.mockResolvedValue({ logs: [], total: 0, page: 1, limit: 8, pages: 1, scope: "platform" });
    mockFetchOperationalHealth.mockResolvedValue({
      checkedAt: new Date().toISOString(),
      overallStatus: "degraded",
      checks: [{ id: "ai_provider", name: "AI Assistant Provider", status: "degraded", mode: "verified_live", detail: "Invalid key" }],
    });

    wrap(<GovernanceOverviewPanel onNavigateSection={vi.fn()} hasPermission={() => true} />);

    expect(await screen.findByText(/Operational Attention Required/i)).toBeTruthy();
    expect(screen.getByText(/AI Assistant Provider \(degraded\)/i)).toBeTruthy();
  });
});
