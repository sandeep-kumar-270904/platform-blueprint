import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "@/pages/Index";
import PilotProgramPage from "@/pages/PilotProgramPage";

const mockFetchUser = vi.fn().mockResolvedValue(undefined);
let mockUser: any = null;

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: mockUser,
    token: mockUser ? "test-token" : null,
    loading: false,
    signOut: vi.fn(),
    fetchUser: mockFetchUser,
  }),
}));

describe("Phase 11A/11B/11F: Honest Public Website & Pilot Programme", () => {
  beforeEach(() => {
    mockUser = null;
    if (!window.IntersectionObserver) {
      window.IntersectionObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as any;
    }
    if (!window.ResizeObserver) {
      window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as any;
    }
  });

  it("renders Index without fabricated student testimonials and links cleanly to /pilot", () => {
    render(
      <TooltipProvider>
        <MemoryRouter>
          <Index />
        </MemoryRouter>
      </TooltipProvider>
    );

    expect(screen.queryByText(/Ananya R\./i)).toBeNull();
    expect(screen.queryByText(/Rohan V\./i)).toBeNull();
    expect(screen.getByText(/Built for real campus workflows/i)).toBeTruthy();
    expect(screen.getByText(/Academic Learning Workspace/i)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Pilot/i }).length).toBeGreaterThan(0);
  });

  it("renders PilotProgramPage and submits an institutional inquiry cleanly", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        inquiry: { _id: "inq_11a", institutionName: "Pilot College", status: "new" },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <TooltipProvider>
        <MemoryRouter>
          <PilotProgramPage />
        </MemoryRouter>
      </TooltipProvider>
    );

    expect(screen.getByText(/StudentHub Pilot, Peer Invites & Campus Onboarding/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Report Usability Issue or Bug/i }).getAttribute("href")).toBe(
      "/support?tab=feedback"
    );

    fireEvent.change(screen.getByLabelText(/Institution \/ College Name/i), {
      target: { value: "Pilot College" },
    });
    fireEvent.change(screen.getByLabelText(/Coordinator Name/i), {
      target: { value: "Prof. Rao" },
    });
    fireEvent.change(screen.getByLabelText(/Coordinator Email/i), {
      target: { value: "rao@pilotcollege.edu" },
    });
    fireEvent.change(screen.getByLabelText(/Pilot Objectives/i), {
      target: { value: "Controlled 200-student pilot across CSE & Placement prep." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Institutional Inquiry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Institutional inquiry logged \(Ref: inq_11a\)/i)).toBeTruthy();
    });
  });
});
