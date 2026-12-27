import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RoommateConnectionsView } from "@/components/roommates/RoommateConnectionsView";
import { QnAFeed } from "@/components/placement/QnAFeed";
import QuestionDetail from "@/pages/QuestionDetail";
import DailyHacks from "@/pages/DailyHacks";
import { resolveMediaUrl, API_ORIGIN, api } from "@/lib/api";

let mockAuthState: { user: any; loading: boolean } = {
  user: null,
  loading: false,
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div data-testid="mock-header" />,
}));

describe("Phase 5 Frontend Engineering & Repair Verification", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState = { user: { id: "user-1", role: "student" }, loading: false };
    const storageMock = {
      getItem: () => "test-token",
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
    };
    vi.stubGlobal("localStorage", storageMock);
    Object.defineProperty(window, "localStorage", { value: storageMock, configurable: true });
  });

  it("PH0-006: ProtectedRoute blocks unauthenticated users and enforces allowedRoles", () => {
    mockAuthState = { user: null, loading: false };
    const { unmount } = render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/auth" element={<div>Sign In Page</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <div>Secret Admin Console</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("Sign In Page")).toBeTruthy();
    unmount();

    // Signed-in regular student cannot access admin console
    mockAuthState = { user: { id: "stu-1", role: "student" }, loading: false };
    const { unmount: unmountStudent } = render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/auth" element={<div>Sign In Page</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <div>Secret Admin Console</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("Access Restricted")).toBeTruthy();
    expect(screen.queryByText("Secret Admin Console")).toBeNull();
    unmountStudent();

    // Signed-in admin can access console
    mockAuthState = { user: { id: "adm-1", role: "admin" }, loading: false };
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <div>Secret Admin Console</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("Secret Admin Console")).toBeTruthy();
  });

  it("PH1-FE-01: RoommateConnectionsView handles null-to-populated myProfile transition without hook crashes", () => {
    const noop = vi.fn();
    const { rerender, container } = render(
      <RoommateConnectionsView
        connections={[]}
        myProfile={null}
        onRespond={noop}
        onWithdraw={noop}
        onUnmatch={noop}
        onProfileSelect={noop}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <RoommateConnectionsView
        connections={[]}
        myProfile={{ user: { _id: "user-1" } }}
        onRespond={noop}
        onWithdraw={noop}
        onUnmatch={noop}
        onProfileSelect={noop}
      />
    );
    expect(screen.getByText(/No Connections Yet/i)).toBeTruthy();
  });

  it("PH0-004: resolveMediaUrl builds environment-aware URLs without hardcoding external assets", () => {
    expect(resolveMediaUrl("/uploads/poster.png")).toBe(`${API_ORIGIN}/uploads/poster.png`);
    expect(resolveMediaUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(resolveMediaUrl("")).toBe("");
  });

  it("SH-006: QnAFeed fetches live /api/qa/questions and posts votes", async () => {
    vi.spyOn(api, "get").mockResolvedValueOnce({
      data: [
        {
          _id: "q-101",
          user_id: "user-2",
          title: "How to optimize BFS on grid problems?",
          body: "Keep track of visited nodes prior to queue push.",
          category: "DSA",
          company: "Google",
          upvotes: 12,
          answer_count: 1,
          status: "Answered",
          createdAt: new Date().toISOString(),
          author: { full_name: "Priya N." },
        },
      ],
    });
    const postSpy = vi.spyOn(api, "post").mockResolvedValueOnce({ data: { message: "Vote processed" } });

    render(
      <MemoryRouter>
        <QnAFeed mode="feed" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("How to optimize BFS on grid problems?")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Upvote How to optimize BFS on grid problems/i }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/qa/questions/q-101/vote", { vote: 1 });
    });
  });

  it("SH-006: QuestionDetail hides Accept Answer button for non-asker and shows it only for asker", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (url: string) => {
      if (url === "/qa/questions/q-202") {
        return {
          data: {
            _id: "q-202",
            user_id: "asker-99",
            title: "Backend Caching Question",
            body: "Redis vs Memory cache?",
            category: "General",
            upvotes: 4,
            createdAt: new Date().toISOString(),
            author: { full_name: "Asker User" },
          },
        };
      }
      if (url === "/qa/questions/q-202/answers") {
        return {
          data: [
            {
              _id: "ans-1",
              user_id: "helper-5",
              body: "Use Redis when scaling multiple instances.",
              upvotes: 7,
              is_accepted: false,
              createdAt: new Date().toISOString(),
              author: { full_name: "Helper Senior", isSenior: true },
            },
          ],
        };
      }
      return { data: [] };
    });
    vi.spyOn(api, "post").mockResolvedValue({ data: {} });

    // 1) Logged in as someone other than asker-99
    mockAuthState = { user: { id: "visitor-1", role: "student" }, loading: false };
    const { rerender } = render(
      <MemoryRouter initialEntries={["/placement/doubt-solving/q-202"]}>
        <Routes>
          <Route path="/placement/doubt-solving/:id" element={<QuestionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Backend Caching Question")).toBeTruthy();
      expect(screen.getByText("Use Redis when scaling multiple instances.")).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: /Accept Answer/i })).toBeNull();

    // 2) Logged in as real asker-99
    mockAuthState = { user: { id: "asker-99", role: "student" }, loading: false };
    rerender(
      <MemoryRouter initialEntries={["/placement/doubt-solving/q-202"]}>
        <Routes>
          <Route path="/placement/doubt-solving/:id" element={<QuestionDetail />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Accept Answer/i })).toBeTruthy();
    });
    expect(getSpy).toHaveBeenCalled();
  });

  it("PH2-FE-01: DailyHacks fetches live community posts and submits new hacks via API", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: [] });
    const postSpy = vi.spyOn(api, "post").mockResolvedValueOnce({ data: { _id: "hack-1" } });

    render(
      <MemoryRouter>
        <DailyHacks />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No daily hacks posted yet/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Share Your Hack/i }));
    expect(screen.getByText(/Publish a practical workflow tip or learning milestone/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Details/i), {
      target: { value: "Review flashcards for 15 minutes right after lecture." },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Publish$/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/community/posts",
        expect.objectContaining({
          tags: ["daily-hack"],
          privacy: "public",
        })
      );
    });
  });
});
