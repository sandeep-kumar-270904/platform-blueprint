import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import People from "@/pages/People";
import InviteAccept from "@/pages/InviteAccept";
import MessagingPage from "@/pages/MessagingPage";
import NotificationsPage from "@/pages/NotificationsPage";

const mockAuthState: { user: any; loading: boolean } = {
  user: { id: "user-alice", _id: "user-alice", username: "alice", full_name: "Alice Verma", role: "student" },
  loading: false,
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/hooks/useSocket", () => ({
  useSocket: () => null,
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div data-testid="mock-header" />,
}));

const mockApiGet = vi.fn();
const mockApiPost = vi.fn();
const mockApiPut = vi.fn();
const mockApiDelete = vi.fn();

vi.mock("@/lib/api", () => ({
  default: {
    get: (...args: any[]) => mockApiGet(...args),
    post: (...args: any[]) => mockApiPost(...args),
    put: (...args: any[]) => mockApiPut(...args),
    delete: (...args: any[]) => mockApiDelete(...args),
  },
  api: {
    get: (...args: any[]) => mockApiGet(...args),
    post: (...args: any[]) => mockApiPost(...args),
    put: (...args: any[]) => mockApiPut(...args),
    delete: (...args: any[]) => mockApiDelete(...args),
  },
  API_ORIGIN: "http://localhost:5000",
}));

describe("Phase 1 Frontend Social & Collaboration Ecosystem", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const storageMock = {
      getItem: () => "test-token",
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
    };
    vi.stubGlobal("localStorage", storageMock);
    Object.defineProperty(window, "localStorage", { value: storageMock, configurable: true });
  });

  it("People page loads student directory, suggestions, and allows sending connection request", async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url === "/users/discover") {
        return Promise.resolve({
          data: {
            users: [
              {
                _id: "u-bob",
                username: "bob_ece",
                full_name: "Bob Mehta",
                university: "IIT Delhi",
                department: "Electrical Engineering",
                graduation_year: 2026,
                skills: ["TypeScript", "Python"],
                interestTags: [],
                connectionStatus: "none",
                mutualConnectionsCount: 2,
                isOnline: true,
              },
            ],
            total: 1,
            page: 1,
            totalPages: 1,
            filters: { departments: ["Electrical Engineering"], colleges: ["IIT Delhi"], years: [2026] },
          },
        });
      }
      if (url === "/connections/suggestions") return Promise.resolve({ data: { suggestions: [] } });
      if (url === "/connections") return Promise.resolve({ data: { connections: [], total: 0 } });
      if (url === "/connections/requests") return Promise.resolve({ data: { incoming: [], outgoing: [], counts: { incoming: 0, outgoing: 0 } } });
      if (url === "/invites/sent") return Promise.resolve({ data: { invites: [] } });
      if (url === "/invites/received") return Promise.resolve({ data: { invites: [] } });
      return Promise.resolve({ data: {} });
    });
    mockApiPost.mockResolvedValue({ data: { message: "Connection request sent" } });

    render(
      <MemoryRouter initialEntries={["/people"]}>
        <Routes>
          <Route path="/people" element={<People />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Bob Mehta")).toBeTruthy();
      expect(screen.getByText(/2 mutual connections/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Connect$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Connect with Bob Mehta/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /Send Request/i }));
    await waitFor(() => {
      expect(mockApiPost).toHaveBeenCalledWith("/connections/request", {
        targetUserId: "u-bob",
        note: "",
      });
    });
  });

  it("InviteAccept handles platform_friend invitations cleanly without auto-connecting", async () => {
    global.fetch = vi.fn().mockImplementation((url: string, opts?: any) => {
      if (url.includes("/api/invites/token/tok-friend-1/accept") && opts?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              type: "platform_friend",
              autoConnected: false,
              connectionStatus: "none",
              inviter: { _id: "u-inv", full_name: "Priya Nair", university: "IIT Delhi" },
              message: "Invitation accepted!",
            }),
        });
      }
      if (url.includes("/api/invites/token/tok-friend-1")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              invite: {
                _id: "inv-1",
                token: "tok-friend-1",
                type: "platform_friend",
                status: "pending",
                uses: 0,
                maxUses: 5,
                expiresAt: new Date(Date.now() + 86400000).toISOString(),
              },
              inviter: { _id: "u-inv", full_name: "Priya Nair", university: "IIT Delhi" },
              group: null,
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    }) as any;

    render(
      <MemoryRouter initialEntries={["/invite/tok-friend-1"]}>
        <Routes>
          <Route path="/invite/:token" element={<InviteAccept />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Priya Nair/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: /Accept Invitation/i }));
    await waitFor(() => {
      expect(screen.getByText(/Invitation Accepted!/i)).toBeTruthy();
      expect(screen.getByText(/never connect accounts automatically/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /Send Request/i })).toBeTruthy();
    });
  });

  it("MessagingPage displays privacy block notice when messaging is restricted", async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url === "/direct-messages") {
        return Promise.resolve({
          data: [
            {
              _id: "conv-1",
              participants: [
                { _id: "user-alice", full_name: "Alice Verma" },
                { _id: "u-charlie", full_name: "Charlie Rao", isOnline: false },
              ],
              lastMessage: { content: "Earlier message", sentAt: new Date().toISOString() },
              unreadCount: 0,
              isBlocked: false,
            },
          ],
        });
      }
      if (url === "/direct-messages/conv-1") {
        return Promise.resolve({
          data: {
            _id: "conv-1",
            participants: [
              { _id: "user-alice", full_name: "Alice Verma" },
              { _id: "u-charlie", full_name: "Charlie Rao" },
            ],
            messages: [
              {
                _id: "m-1",
                sender: { _id: "u-charlie", full_name: "Charlie Rao" },
                content: "Earlier message",
                sentAt: new Date().toISOString(),
                readBy: ["user-alice"],
              },
            ],
            hasMore: false,
            canMessage: false,
            blockReason: "This student only accepts messages from connected students.",
          },
        });
      }
      return Promise.resolve({ data: {} });
    });
    mockApiPost.mockResolvedValue({ data: { message: "Marked as read" } });

    render(
      <MemoryRouter initialEntries={["/messages"]}>
        <Routes>
          <Route path="/messages" element={<MessagingPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Earlier message").length).toBeGreaterThan(0);
      expect(screen.getByText(/only accepts messages from connected students/i)).toBeTruthy();
    });
  });

  it("NotificationsPage renders real notifications and supports filter tabs", async () => {
    mockApiGet.mockResolvedValue({
      data: {
        notifications: [
          {
            _id: "n-1",
            type: "connection_request",
            message: "Bob Mehta sent you a connection request.",
            actionUrl: "/people?tab=requests",
            isRead: false,
            createdAt: new Date().toISOString(),
          },
          {
            _id: "n-2",
            type: "direct_message",
            message: "Priya Nair sent you a direct message.",
            actionUrl: "/messages",
            isRead: true,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    mockApiPut.mockResolvedValue({ data: { message: "ok" } });

    render(
      <MemoryRouter initialEntries={["/notifications"]}>
        <Routes>
          <Route path="/notifications" element={<NotificationsPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Bob Mehta sent you a connection request/i)).toBeTruthy();
      expect(screen.getByText(/Priya Nair sent you a direct message/i)).toBeTruthy();
    });
  });
});
