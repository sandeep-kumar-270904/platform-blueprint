import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  getAuthorizedNavGroups,
  isNavItemActive,
  resolveRouteContext,
  isStandaloneRoute,
  PUBLIC_NAV_GROUPS,
} from "@/config/navigation";
import { Header } from "@/components/layout/Header";
import { ShellRouterWrapper } from "@/components/layout/AppShell";
import { DashboardOverview } from "@/components/dashboard/DashboardOverview";

// Mock useAuth for deterministic role & sign-out tests
let mockUser: any = null;
const mockSignOut = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: mockUser,
    token: mockUser ? "test-token" : null,
    loading: false,
    signOut: mockSignOut,
    signIn: vi.fn(),
    signUp: vi.fn(),
    fetchUser: vi.fn(),
  }),
}));

vi.mock("@/components/notifications/NotificationBell", () => ({
  NotificationBell: () => <button type="button">NotificationsMock</button>,
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

describe("Phase 4 Application Shell, Navigation & Role Gating", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    mockUser = null;
    mockSignOut.mockReset();
    store = {};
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
        key: (idx: number) => Object.keys(store)[idx] ?? null,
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
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
    // Mock fetch cleanly so background searches/command center calls do not throw in jsdom
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          notifications: [],
          sessions: [],
          upcoming: [],
          data: { status: "not_started" },
        }),
      })
    );
  });

  it("excludes disconnected routes (/jobs, /quiz/classes) and enforces role permissions", () => {
    const studentGroups = getAuthorizedNavGroups({
      id: "s1",
      email: "student@example.com",
      role: "student",
    });
    const studentHrefs = studentGroups.flatMap((g) => g.items.map((i) => i.href));

    expect(studentHrefs).not.toContain("/jobs");
    expect(studentHrefs).not.toContain("/quiz/classes");
    expect(studentHrefs).not.toContain("/admin");
    expect(studentHrefs).not.toContain("/host-dashboard");
    expect(studentHrefs).not.toContain("/recruiter/verify");

    const adminGroups = getAuthorizedNavGroups({
      id: "a1",
      email: "admin@example.com",
      role: "admin",
    });
    const adminHrefs = adminGroups.flatMap((g) => g.items.map((i) => i.href));
    expect(adminHrefs).toContain("/admin");
    expect(adminHrefs).toContain("/host-dashboard");
    expect(adminHrefs).toContain("/recruiter/verify");

    const publicHrefs = PUBLIC_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
    expect(publicHrefs).not.toContain("/jobs");
    expect(publicHrefs).not.toContain("/admin");
  });

  it("resolves active navigation items, contextual breadcrumbs, and standalone routes", () => {
    expect(isStandaloneRoute("/")).toBe(true);
    expect(isStandaloneRoute("/auth")).toBe(true);
    expect(isStandaloneRoute("/classroom/room-12")).toBe(true);
    expect(isStandaloneRoute("/dashboard")).toBe(false);
    expect(isStandaloneRoute("/events")).toBe(false);

    const dsaContext = resolveRouteContext("/placement/dsa");
    expect(dsaContext.groupLabel).toBe("Career & Placement");
    expect(dsaContext.pageLabel).toBe("DSA Practice");

    const placementHubItem = {
      id: "placement",
      label: "Placement Hub",
      href: "/placement",
      groupId: "career",
      icon: (() => null) as any,
    };
    expect(isNavItemActive(placementHubItem, "/placement")).toBe(true);
    expect(isNavItemActive(placementHubItem, "/placement/dsa")).toBe(false);
  });

  it("renders streamlined PublicHeader for unauthenticated users without workspace sidebar", () => {
    render(
      <MemoryRouter initialEntries={["/events"]}>
        <TooltipProvider>
          <ShellRouterWrapper>
            <Header />
            <div data-testid="events-body">Events Content</div>
          </ShellRouterWrapper>
        </TooltipProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("navigation", { name: /primary navigation/i })).toBeTruthy();
    expect(screen.getByText("Explore")).toBeTruthy();
    expect(screen.getByText("Career")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign In" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: /mobile quick navigation/i })).toBeNull();
  });

  it("renders AppShell sidebar + breadcrumbs and suppresses duplicate <Header /> for signed-in workspace routes", () => {
    mockUser = {
      id: "u1",
      email: "student@example.edu",
      full_name: "Asha Rao",
      role: "student",
      university: "NIT Demo",
    };

    render(
      <MemoryRouter initialEntries={["/events"]}>
        <TooltipProvider>
          <ShellRouterWrapper>
            <Header />
            <div data-testid="events-body">Events Workspace</div>
          </ShellRouterWrapper>
        </TooltipProvider>
      </MemoryRouter>
    );

    // Header returns null inside AppShell, so no Sign In or duplicate bar
    expect(screen.queryByRole("navigation", { name: /primary navigation/i })).toBeNull();
    // Workspace TopBar breadcrumb + Sidebar brand + active Events link rendered
    expect(screen.getByRole("button", { name: /toggle navigation sidebar/i })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toBeTruthy();
    expect(screen.getByText("Events Workspace")).toBeTruthy();
  });

  it("opens global CommandPalette and displays navigation groups for keyboard jump", () => {
    mockUser = {
      id: "u1",
      email: "student@example.edu",
      full_name: "Asha Rao",
      role: "student",
    };

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <TooltipProvider>
          <ShellRouterWrapper>
            <div>Dashboard Page</div>
          </ShellRouterWrapper>
        </TooltipProvider>
      </MemoryRouter>
    );

    const trigger = screen.getByRole("button", {
      name: /open global search and command palette/i,
    });
    fireEvent.click(trigger);

    const searchBox = screen.getByPlaceholderText(
      /jump to a module or search colleges, events, resources/i
    );
    expect(searchBox).toBeTruthy();
    fireEvent.change(searchBox, { target: { value: "DSA Practice" } });
    expect(screen.getAllByText("DSA Practice").length).toBeGreaterThan(0);
  });

  it("renders Command Center DashboardOverview with real zero-state defaults and explicit error recovery", async () => {
    mockUser = {
      id: "u1",
      email: "asha@example.edu",
      full_name: "Asha Rao",
      university: "NIT Demo",
      role: "student",
    };
    const onRetry = vi.fn();

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <TooltipProvider>
          <DashboardOverview
            stats={{
              notesCount: 0,
              notesViews: 0,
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
            isLoading={false}
            hasSummaryError={true}
            onRetrySummary={onRetry}
          />
        </TooltipProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Asha/)).toBeTruthy();
    expect(screen.getByText(/NIT Demo/)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText(/0 Teams · 0 Ideas/i)).toBeTruthy();
    });

    const retryBtn = screen.getByRole("button", { name: /retry/i });
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
