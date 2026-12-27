import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PreJoinLobby } from "@/components/virtual-classroom/PreJoinLobby";
import { WhiteboardStage } from "@/components/virtual-classroom/WhiteboardStage";
import { ParticipantsTab } from "@/components/virtual-classroom/ParticipantsTab";
import { SharedNotesTab } from "@/components/virtual-classroom/SharedNotesTab";
import { MeetingSidebar } from "@/components/virtual-classroom/MeetingSidebar";
import VirtualClassroom from "@/pages/VirtualClassroom";
import NotificationSettings from "@/pages/NotificationSettings";

const mockAuthState: { user: any; loading: boolean; fetchUser: () => Promise<void> } = {
  user: {
    id: "student-1",
    _id: "student-1",
    username: "alice_peer",
    full_name: "Alice Peer",
    email: "alice@university.edu",
    role: "student",
    is_verified_host: false,
  },
  loading: false,
  fetchUser: vi.fn().mockResolvedValue(undefined),
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div data-testid="mock-header" />,
}));

vi.mock("@/components/dashboard/SyncStatusIndicator", () => ({
  SyncStatusIndicator: () => <span data-testid="sync-indicator">live</span>,
}));

vi.mock("@/pages/SettingsLayout", () => ({
  SettingsLayout: ({ children }: any) => <div>{children}</div>,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe("Phase 3: Virtual Classroom, Study Rooms, WebRTC Pre-Join & Collaboration UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const store = new Map<string, string>([["token", "test-token"]]);
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      },
    });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    } as any);
  });

  it("PreJoinLobby handles camera/mic denial safely and renders waiting room state", async () => {
    const onJoin = vi.fn();
    const onBack = vi.fn();

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        enumerateDevices: vi.fn().mockResolvedValue([
          { deviceId: "mic1", kind: "audioinput", label: "Built-in Mic" },
        ]),
        getUserMedia: vi.fn().mockRejectedValue(Object.assign(new Error("Denied"), { name: "NotAllowedError" })),
      },
    });

    const { rerender } = render(
      <PreJoinLobby
        classroom={{
          _id: "cls1",
          title: "Distributed Systems Lecture",
          subject: "Systems",
          sessionCategory: "classroom",
          transportMode: "webrtc",
          waitingRoomEnabled: true,
          participant_count: 3,
          max_participants: 40,
          host_id: { full_name: "Prof. Host" },
        }}
        isHost={false}
        onJoin={onJoin}
        onBack={onBack}
      />
    );

    expect(screen.getByText("Distributed Systems Lecture")).toBeTruthy();
    expect(screen.getByText(/Waiting Room Active/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Request Admission to Join/i }));
    await waitFor(() => {
      expect(onJoin).toHaveBeenCalledTimes(1);
    });

    rerender(
      <PreJoinLobby
        classroom={{ _id: "cls1", title: "Distributed Systems Lecture" }}
        isHost={false}
        onJoin={onJoin}
        onBack={onBack}
        waitingRoomStatus="waiting_admission"
      />
    );
    expect(screen.getByText(/You are in the waiting room/i)).toBeTruthy();
  });

  it("ParticipantsTab renders Waiting Room admit/decline queue and host moderation controls", async () => {
    (global.fetch as any).mockImplementation((url: string, opts?: any) => {
      if (url.includes("/participants") && (!opts?.method || opts.method === "GET")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            participants: [
              { _id: "p1", userId: "student-2", name: "Bob Peer", role: "participant", status: "attending", handRaised: true, isMutedByHost: false },
            ],
            waitingRoom: [
              { _id: "w1", userId: "student-3", name: "Eve Waiting", role: "participant", status: "waiting_admission", handRaised: false, isMutedByHost: false },
            ],
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ message: "ok" }) });
    });

    render(<ParticipantsTab classroomId="cls1" isHost={true} socket={null} />);

    await waitFor(() => {
      expect(screen.getByText("Eve Waiting")).toBeTruthy();
      expect(screen.getByText("Bob Peer")).toBeTruthy();
      expect(screen.getByText(/Hand Raised/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByTitle("Admit"));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/classrooms/cls1/admission/student-3"),
        expect.objectContaining({ method: "POST" })
      );
    });

    fireEvent.click(screen.getByTitle("Mute participant"));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/classrooms/cls1/participants/student-2/manage"),
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("ParticipantsTab safely handles raw Mongoose user_id rows, waitingAdmission key, and missing names", async () => {
    (global.fetch as any).mockImplementation((url: string, opts?: any) => {
      if (url.includes("/participants") && (!opts?.method || opts.method === "GET")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            participants: [
              { _id: "raw-1", user_id: { _id: "u-9", full_name: "Dr. Rao" }, role: "host", status: "attending", hand_raised: false },
              { _id: "raw-2", user_id: "u-10", role: "participant", status: "attending" },
            ],
            waitingAdmission: [
              { _id: "raw-w1", user_id: { _id: "u-11", username: "sam_wait" }, role: "participant", status: "waiting_admission" },
            ],
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(<ParticipantsTab classroomId="cls1" isHost={true} socket={null} />);

    await waitFor(() => {
      expect(screen.getByText("Dr. Rao")).toBeTruthy();
      expect(screen.getByText("sam_wait")).toBeTruthy();
      expect(screen.getByText("Participant")).toBeTruthy();
    });
  });

  it("SharedNotesTab loads and persists session notes", async () => {
    (global.fetch as any).mockImplementation((url: string, opts?: any) => {
      if (url.endsWith("/notes") && (!opts?.method || opts.method === "GET")) {
        return Promise.resolve({ ok: true, json: async () => ({ sharedNotes: "# Initial Note" }) });
      }
      if (url.endsWith("/notes") && opts?.method === "PUT") {
        return Promise.resolve({ ok: true, json: async () => ({ sharedNotes: "# Updated Note" }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(<SharedNotesTab classroomId="cls1" socket={null} />);

    const textarea = await screen.findByDisplayValue("# Initial Note");
    fireEvent.change(textarea, { target: { value: "# Updated Note" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Notes/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/classrooms/cls1/notes"),
        expect.objectContaining({ method: "PUT" })
      );
    });
  });

  it("WhiteboardStage restricts Clear button to host and shows view-only badge when disabled", async () => {
    const { rerender } = render(
      <WhiteboardStage classroomId="cls1" socket={null} isHost={false} canDraw={false} />
    );

    expect(screen.getByText(/View-only mode/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Clear/i })).toBeNull();

    rerender(<WhiteboardStage classroomId="cls1" socket={null} isHost={true} canDraw={true} />);
    const clearBtn = screen.getByRole("button", { name: /Clear/i });
    fireEvent.click(clearBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/classrooms/cls1/whiteboard"),
        expect.objectContaining({ method: "DELETE" })
      );
    });
  });

  it("VirtualClassroom lets any student open a Study Room or Join by Code", async () => {
    (global.fetch as any).mockImplementation((url: string, opts?: any) => {
      if (url.includes("/api/classrooms?") || url.endsWith("/api/classrooms")) {
        if (opts?.method === "POST") {
          return Promise.resolve({
            ok: true,
            json: async () => ({ _id: "room_new_1", title: "Midnight OS Sprint", sessionCategory: "study_room" }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url.includes("/join-by-code")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ classroom: { _id: "room_code_1", title: "Code Session" }, status: "registered" }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => [] });
    });

    render(
      <MemoryRouter>
        <VirtualClassroom initialTab="study_rooms" />
      </MemoryRouter>
    );

    const openRoomBtn = await screen.findByRole("button", { name: /Open Study Room/i });
    fireEvent.click(openRoomBtn);

    const topicInput = await screen.findByPlaceholderText(/Operating Systems Midterm Prep/i);
    fireEvent.change(topicInput, { target: { value: "Midnight OS Sprint" } });
    fireEvent.click(screen.getByRole("button", { name: /Launch Study Room/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/classroom/room_new_1");
    });

    fireEvent.click(screen.getByRole("button", { name: /Join by Code/i }));
    const codeInput = await screen.findByPlaceholderText(/A1B2C3D4/i);
    fireEvent.change(codeInput, { target: { value: "CODE1234" } });
    fireEvent.click(screen.getByRole("button", { name: /Enter Session/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/classroom/room_code_1");
    });
  });

  it("NotificationSettings exposes and saves Phase 3 classroom & study room notification toggles", async () => {
    (global.fetch as any).mockImplementation((url: string, opts?: any) => {
      if (url.includes("/api/settings/notifications") && (!opts?.method || opts.method === "GET")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            preferences: {
              toggles: {
                phase3: {
                  classroom_invites: true,
                  study_room_invites: true,
                  session_reminders: true,
                  admission_updates: true,
                  session_updates: true,
                },
              },
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ message: "Saved" }) });
    });

    render(
      <MemoryRouter>
        <NotificationSettings />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Virtual Classrooms & Live Study Rooms/i)).toBeTruthy();
    const studyInviteSwitch = await screen.findByLabelText("Study Room Invitations");
    fireEvent.click(studyInviteSwitch);
    fireEvent.click(screen.getByRole("button", { name: /Save Preferences/i }));

    await waitFor(() => {
      const putCall = (global.fetch as any).mock.calls.find(
        (c: any[]) => String(c[0]).includes("/api/settings/notifications") && c[1]?.method === "PUT"
      );
      expect(putCall).toBeTruthy();
      const parsed = JSON.parse(putCall[1].body);
      expect(parsed.preferences.toggles.phase3.study_room_invites).toBe(false);
    });
  });

  it("MeetingSidebar exposes expand/restore width and collapse controls alongside Session & Chat tabs", () => {
    const onToggleExpand = vi.fn();
    const onCollapse = vi.fn();

    render(
      <MeetingSidebar
        classroomId="cls1"
        isHost={true}
        isWebinar={false}
        onToggleExpand={onToggleExpand}
        onCollapse={onCollapse}
        isExpanded={false}
      />
    );

    expect(screen.getByText("Session")).toBeTruthy();
    fireEvent.click(screen.getByTitle("Expand Session & Chat panel"));
    expect(onToggleExpand).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTitle("Collapse sidebar to expand video"));
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });
});
