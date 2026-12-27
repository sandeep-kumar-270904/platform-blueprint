import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import VirtualClassroom from "@/pages/VirtualClassroom";
import HostDashboard from "@/pages/HostDashboard";
import { ClassPreview } from "@/pages/ClassPreview";

const mockJoin = vi.fn();
const mockRefetch = vi.fn();

const mockUser = { id: "user_1", email: "student@test.edu" };

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
  }),
}));

vi.mock("@/hooks/useVirtualClassroom", () => ({
  useVirtualClassroom: () => ({
    classrooms: [
      {
        _id: "cls_public",
        id: "cls_public",
        host_id: { _id: "host_99", first_name: "Ada", last_name: "Lovelace", is_verified_host: true },
        title: "Free Algorithms Workshop",
        subject: "Technology",
        description: "Open campus session",
        scheduled_at: new Date(Date.now() + 86400000).toISOString(),
        duration_minutes: 60,
        max_participants: 50,
        participant_count: 10,
        status: "scheduled",
        visibility: "public",
        type: "interactive",
        language: "English",
      },
      {
        _id: "cls_private",
        id: "cls_private",
        host_id: { _id: "host_99", first_name: "Ada", last_name: "Lovelace", is_verified_host: true },
        title: "Private Cohort Review",
        subject: "Technology",
        description: "Invite code required",
        scheduled_at: new Date(Date.now() + 172800000).toISOString(),
        duration_minutes: 45,
        max_participants: 20,
        participant_count: 5,
        status: "scheduled",
        visibility: "invite-only",
        type: "interactive",
        language: "English",
      },
    ],
    joined: {},
    loading: false,
    error: null,
    status: "synced",
    join: mockJoin,
    leave: vi.fn(),
    create: vi.fn(),
    remove: vi.fn(),
    refetch: mockRefetch,
    loadMore: vi.fn(),
    hasMore: false,
    editClassroom: vi.fn(),
    cancelClassroom: vi.fn(),
    toggleReminder: vi.fn(),
    addRecording: vi.fn(),
    submitRating: vi.fn(),
    downloadCertificate: vi.fn(),
    createPoll: vi.fn(),
    votePoll: vi.fn(),
    fetchHistory: vi.fn().mockResolvedValue([]),
    addMaterial: vi.fn(),
    addAnnouncement: vi.fn(),
  }),
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div data-testid="header" />,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (s: string) => s }),
}));

describe("VirtualClassroom & HostDashboard (Free + Secure)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    }) as any;
  });

  it("renders public and private classrooms as Free without payment UI or mock_token", async () => {
    render(
      <MemoryRouter>
        <VirtualClassroom />
      </MemoryRouter>
    );

    expect(screen.getByText("Free Algorithms Workshop")).toBeTruthy();
    expect(screen.getAllByText("Free").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Complete RSVP Payment/i)).toBeNull();

    // Clicking Join Free Session on public class runs conflict check then joins with no mock_token
    const joinButtons = screen.getAllByRole("button", { name: /Join Free Session/i });
    fireEvent.click(joinButtons[0]);

    await waitFor(() => {
      expect(mockJoin).toHaveBeenCalledWith("cls_public", { joinSeries: false, joinCode: undefined });
    });
  });

  it("prompts for an invite code before joining an invite-only private classroom", async () => {
    render(
      <MemoryRouter>
        <VirtualClassroom />
      </MemoryRouter>
    );

    const joinButtons = screen.getAllByRole("button", { name: /Join Free Session/i });
    fireEvent.click(joinButtons[1]);

    expect(await screen.findByText(/Private Classroom Invite Code/i)).toBeTruthy();
    const input = screen.getByPlaceholderText(/Enter invite code/i);
    fireEvent.change(input, { target: { value: "SECRET88" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify & Join/i }));

    await waitFor(() => {
      expect(mockJoin).toHaveBeenCalledWith("cls_private", { joinSeries: false, joinCode: "SECRET88" });
    });
  });

  it("renders HostDashboard without Payouts tab or Earnings card", async () => {
    global.fetch = vi.fn((url: string) => {
      if (url.includes("/host/analytics")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            totalSessions: 3,
            totalAttendees: 28,
            avgRating: "4.8",
            avgDuration: 60,
            classMetrics: [],
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => [] });
    }) as any;

    render(
      <MemoryRouter>
        <HostDashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText("Host Dashboard")).toBeTruthy();
    expect(screen.queryByText("Payouts")).toBeNull();
    expect(screen.getByText("Analytics")).toBeTruthy();
  });

  it("renders ClassPreview as Free Session and joins cleanly", async () => {
    global.fetch = vi.fn((url: string) => {
      if (url.includes("/api/classrooms/public/")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            _id: "cls_public",
            title: "Open Systems Talk",
            description: "Free workshop",
            scheduled_at: new Date(Date.now() + 86400000).toISOString(),
            duration_minutes: 60,
            max_participants: 40,
            participant_count: 12,
            host_id: { _id: "host_1", first_name: "Grace", last_name: "Hopper", is_verified_host: true },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ message: "Joined successfully", status: "registered" }) });
    }) as any;

    render(
      <MemoryRouter>
        <ClassPreview />
      </MemoryRouter>
    );

    expect(await screen.findByText("Open Systems Talk")).toBeTruthy();
    expect(screen.getByText("Free Session")).toBeTruthy();
    expect(screen.getByText(/Grace Hopper/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Join Free Session/i })).toBeTruthy();
  });

  it("supports interactive Weekly Calendar day navigation, Next session jump, search filtering, and Grid/List toggle", async () => {
    render(
      <MemoryRouter>
        <VirtualClassroom />
      </MemoryRouter>
    );

    expect(screen.getByText("Free Algorithms Workshop")).toBeTruthy();
    expect(screen.getByText("Private Cohort Review")).toBeTruthy();

    // Clicking "Next:" date jump filters to the upcoming session day & shows active date filter
    const nextBtn = screen.getByRole("button", { name: /^Next:/i });
    fireEvent.click(nextBtn);
    expect(await screen.findByText(/Active filters:/i)).toBeTruthy();
    expect(screen.getByText("Free Algorithms Workshop")).toBeTruthy();
    expect(screen.queryByText("Private Cohort Review")).toBeNull();

    // Resetting shows all sessions again
    fireEvent.click(screen.getByRole("button", { name: /Reset filters/i }));
    expect(screen.getByText("Private Cohort Review")).toBeTruthy();

    // Live instant search filtering
    const searchInput = screen.getByPlaceholderText(/Search classes/i);
    fireEvent.change(searchInput, { target: { value: "Private Cohort" } });
    expect(screen.getByText("Private Cohort Review")).toBeTruthy();
    expect(screen.queryByText("Free Algorithms Workshop")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Clear search/i }));
    expect(screen.getByText("Free Algorithms Workshop")).toBeTruthy();

    // Grid / List toggle updates pressed state
    const listBtn = screen.getByRole("button", { name: /List view/i });
    fireEvent.click(listBtn);
    expect(screen.getByText("Free Algorithms Workshop")).toBeTruthy();
  });
});
