import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import axios from "axios";
import api from "@/lib/api";

import PlacementCell from "@/pages/PlacementCell";
import InterviewPrep from "@/pages/InterviewPrep";
import MockInterviews from "@/pages/MockInterviews";
import CareerInsightsPage from "@/pages/CareerInsightsPage";
import CampaignTracker from "@/pages/CampaignTracker";
import JobsPortal from "@/pages/JobsPortal";
import ApplicationTracker from "@/pages/ApplicationTracker";
import CareerPath from "@/pages/CareerPath";
import { useInterviewCompanies } from "@/hooks/useInterviewPrep";

const mockUser: any = {
  id: "u1",
  name: "Asha Student",
  email: "asha@studenthub.edu",
  role: "student",
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: mockUser,
    token: mockUser ? "test-token" : null,
    loading: false,
    signOut: vi.fn(),
    signIn: vi.fn(),
    signUp: vi.fn(),
    fetchUser: vi.fn(),
  }),
}));

vi.mock("@/components/notifications/NotificationBell", () => ({
  NotificationBell: () => <button type="button">NotificationsMock</button>,
}));

vi.mock("@/hooks/useDSA", () => ({
  useDSAProgress: () => ({
    data: { solved_problems: ["p1", "p2"], totalProblems: 40 },
    isLoading: false,
  }),
  useDSAProblems: () => ({
    data: { problems: [], totalPages: 1, currentPage: 1, total: 40 },
    isLoading: false,
  }),
  useDSAMetadata: () => ({ data: { topics: [], companies: [] } }),
  useToggleSolve: () => ({ mutate: vi.fn() }),
  useResetDSAProgress: () => ({ mutate: vi.fn(), isPending: false }),
}));

let mockInterviewState: { data: any; isLoading: boolean; isError: boolean; refetch: any } = {
  data: [{ _id: "c1", name: "Acme Corp", companyType: "Product-based", experienceCount: 3, guideCount: 2 }],
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
};

vi.mock("@/hooks/useInterviewPrep", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useInterviewPrep")>();
  return {
    ...actual,
    useInterviewCompanies: () => mockInterviewState,
  };
});

vi.mock("@/hooks/useMockInterviews", () => ({
  useMentors: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useMyMockBookings: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useMentorAvailability: () => ({ data: [], isLoading: false }),
  useBookMockInterview: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelMockBooking: () => ({ mutate: vi.fn(), isPending: false }),
}));

function renderWithProviders(ui: React.ReactElement, initialRoute = "/") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("Phase 5 Career & Placement Modules", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = { token: "test-token" };
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => {
          store[k] = v;
        },
        removeItem: (k: string) => {
          delete store[k];
        },
        clear: () => {
          store = {};
        },
        key: (i: number) => Object.keys(store)[i] ?? null,
        get length() {
          return Object.keys(store).length;
        },
      },
      configurable: true,
    });

    if (!window.ResizeObserver) {
      window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as any;
    }

    mockInterviewState = {
      data: [{ _id: "c1", name: "Acme Corp", companyType: "Product-based", experienceCount: 3, guideCount: 2 }],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    };
  });

  it("PlacementCell uses live counts and valid routes with zero 404 targets", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    const { container } = renderWithProviders(<PlacementCell />, "/placement");

    expect(screen.getByText("Placement Preparation Hub")).toBeTruthy();
    expect(screen.getByText("2/40")).toBeTruthy();
    expect(screen.queryByText("250 Problems")).toBeNull();
    expect(screen.queryByText("50+ Guides")).toBeNull();
    expect(screen.queryByText("12 Available")).toBeNull();

    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).not.toContain("/placement/resume-tools");
    expect(hrefs).not.toContain("/placement/study-groups");
    expect(hrefs).toContain("/resume-builder");
    expect(hrefs).toContain("/study-groups");
    expect(hrefs).toContain("/placement/dashboard");
  });

  it("InterviewPrep shows ErrorState on API error and EmptyState when no companies match", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));

    mockInterviewState = {
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    };
    const { rerender } = renderWithProviders(<InterviewPrep />, "/placement/interview-prep");
    expect(screen.getByText("Unable to load company guides")).toBeTruthy();

    mockInterviewState = {
      data: [],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    rerender(
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <MemoryRouter initialEntries={["/placement/interview-prep"]}>
            <InterviewPrep />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByText("No companies match your filters")).toBeTruthy();
  });

  it("useInterviewCompanies reads primary token from localStorage.getItem('token')", async () => {
    const getSpy = vi.spyOn(axios, "get").mockResolvedValue({ data: [] } as any);

    const actualHookMod = await vi.importActual<typeof import("@/hooks/useInterviewPrep")>("@/hooks/useInterviewPrep");
    const Probe = () => {
      actualHookMod.useInterviewCompanies("", "all");
      return <div>probe</div>;
    };
    renderWithProviders(<Probe />);

    await waitFor(() => {
      const authHeader = getSpy.mock.calls.find((c) => String(c[0]).includes("/api/interview-prep/companies"))?.[1]
        ?.headers?.Authorization;
      expect(authHeader).toBe("Bearer test-token");
    });
    getSpy.mockRestore();
    expect(useInterviewCompanies).toBeDefined();
  });

  it("MockInterviews renders unified Header and semantic theme tokens", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    const { container } = renderWithProviders(<MockInterviews />, "/placement/mock-interviews");

    expect(screen.getByRole("heading", { name: "Mock Interviews" })).toBeTruthy();
    expect(screen.getByText("No mentors found")).toBeTruthy();
    expect(container.querySelector("header")).toBeTruthy();
    expect(container.innerHTML.includes("bg-zinc-900")).toBe(false);
  });

  it("JobsPortal shows honest unavailable EmptyState when /api/jobs returns 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({}),
      }),
    );

    renderWithProviders(<JobsPortal />, "/jobs");

    await waitFor(() => {
      expect(screen.getByText("Jobs Portal Temporarily Unavailable")).toBeTruthy();
    });
  });

  it("CampaignTracker displays honest unavailable state instead of mock campaign cards", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    renderWithProviders(<CampaignTracker />, "/resume-builder/campaigns");

    expect(screen.getByText("Job Campaign Tracking Not Yet Available")).toBeTruthy();
    expect(screen.queryByText("Summer 2026 Internships")).toBeNull();
  });

  it("CareerInsightsPage renders safely with real ATS score and benchmark without crashing", async () => {
    const apiGetSpy = vi.spyOn(api, "get").mockImplementation((url: string) => {
      if (url === "/resumes/insights") {
        return Promise.resolve({
          data: {
            atsTrend: [{ title: "SDE Resume", score: 84 }],
            skillGaps: [{ skill: "docker", demand: 3 }],
            nextSteps: ["Quantify internship impact metrics."],
            tailoringEffectiveness: null,
          },
        } as any);
      }
      if (url === "/resumes") {
        return Promise.resolve({
          data: [{ _id: "r1", title: "SDE Resume", isDefault: true, targetRole: "developer" }],
        } as any);
      }
      return Promise.resolve({ data: {} } as any);
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: any) => {
        if (String(url).includes("/api/resumes/insights/benchmark")) {
          return Promise.resolve({ ok: true, json: async () => ({ available: true, averageScore: 78 }) });
        }
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }),
    );

    renderWithProviders(<CareerInsightsPage />, "/resume-builder/insights");

    await waitFor(() => {
      expect(screen.getByText("ATS Score Trend")).toBeTruthy();
    });
    expect(screen.getAllByText("Role Benchmark").length).toBeGreaterThan(0);
    expect(screen.getByText("78")).toBeTruthy();
    apiGetSpy.mockRestore();
  });

  it("ApplicationTracker explicitly labels College Application Tracker", async () => {
    const apiGetSpy = vi.spyOn(api, "get").mockResolvedValue({ data: [] } as any);
    renderWithProviders(<ApplicationTracker />, "/tracker");

    await waitFor(() => {
      expect(screen.getByText("College Application Tracker")).toBeTruthy();
    });
    apiGetSpy.mockRestore();
  });

  it("CareerPath shows Set Your Career Goal form when careerGoal is empty object", async () => {
    mockUser.careerGoal = {};
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: any) => {
        const s = String(url);
        if (s.includes("/api/career/roles")) {
          return Promise.resolve({ ok: true, json: async () => [] });
        }
        if (s.includes("/api/career/path")) {
          return Promise.resolve({ ok: false, status: 400, json: async () => ({ message: "No career goal set" }) });
        }
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }),
    );

    renderWithProviders(<CareerPath />, "/career-path");

    await waitFor(() => {
      expect(screen.getByText("Set Your Career Goal")).toBeTruthy();
    });
    delete mockUser.careerGoal;
  });
});
