import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Communities from "@/pages/Communities";
import CommunityWorkspace from "@/pages/CommunityWorkspace";
import Search from "@/pages/Search";
import { NotificationBell } from "@/components/notifications/NotificationBell";

const mockAuthState: { user: any; loading: boolean } = {
  user: {
    id: "user-alice",
    _id: "user-alice",
    username: "alice_web",
    full_name: "Alice Verma",
    name: "Alice Verma",
    role: "student",
  },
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

describe("Phase 2 Frontend Communities, Spaces & Collaborative Workspaces", () => {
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
    if (typeof window.ResizeObserver === "undefined") {
      class ResizeObserverStub {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
      vi.stubGlobal("ResizeObserver", ResizeObserverStub);
      Object.defineProperty(window, "ResizeObserver", { value: ResizeObserverStub, configurable: true });
    }
  });

  it("Communities discovery page renders public communities and allows creating a new community", async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url.startsWith("/communities/categories")) {
        return Promise.resolve({
          data: { categories: [{ name: "Web Development", count: 1, members: 24 }] },
        });
      }
      if (url.startsWith("/communities/discover")) {
        return Promise.resolve({
          data: {
            communities: [
              {
                _id: "comm-1",
                name: "Web Development Guild",
                slug: "web-development-guild",
                category: "Web Development",
                subject: "React & Node",
                description: "Learn full-stack engineering.",
                visibility: "public",
                membershipPolicy: "open",
                memberCount: 24,
                spaceCount: 4,
                discussionCount: 18,
                tags: ["React", "TypeScript"],
                myMembership: null,
              },
            ],
            total: 1,
            filters: { departments: ["Computer Science"], subjects: ["React & Node"] },
          },
        });
      }
      if (url.startsWith("/communities/mine")) {
        return Promise.resolve({ data: { communities: [], pending: [] } });
      }
      if (url === "/invites/received") {
        return Promise.resolve({ data: { invites: [] } });
      }
      return Promise.resolve({ data: {} });
    });

    mockApiPost.mockResolvedValue({
      data: {
        community: { _id: "comm-new", name: "Systems Club", slug: "systems-club" },
      },
    });

    render(
      <MemoryRouter initialEntries={["/communities"]}>
        <Routes>
          <Route path="/communities" element={<Communities />} />
          <Route path="/communities/:idOrSlug" element={<div data-testid="workspace-route">Workspace</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Web Development Guild")).toBeTruthy();
    expect(screen.getByText(/24 members/i)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: /Create Community/i })[0]);
    fireEvent.change(screen.getByLabelText(/Community Name/i), {
      target: { value: "Systems Club" },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "Distributed systems and OS study group." },
    });
    const submitBtns = screen.getAllByRole("button", { name: /Create Community/i });
    fireEvent.click(submitBtns[submitBtns.length - 1]);

    await waitFor(() => {
      expect(mockApiPost).toHaveBeenCalledWith(
        "/communities",
        expect.objectContaining({
          name: "Systems Club",
          description: "Distributed systems and OS study group.",
        })
      );
    });
  });

  it("CommunityWorkspace renders spaces, Q&A thread with Accept Answer, and Moderator tools", async () => {
    mockApiGet.mockImplementation((url: string) => {
      if (url === "/communities/web-dev") {
        return Promise.resolve({
          data: {
            community: {
              _id: "comm-1",
              name: "Web Dev Guild",
              slug: "web-dev",
              category: "Web Development",
              description: "Full-stack peers",
              visibility: "public",
              membershipPolicy: "open",
              memberCount: 12,
              spaceCount: 2,
              discussionCount: 5,
              tags: ["React"],
              permissionsConfig: {
                membersCanCreatePosts: true,
                membersCanShareResources: true,
                membersCanInvite: false,
                moderatorsCanManageSpaces: true,
              },
            },
            spaces: [
              {
                _id: "space-qa",
                name: "Questions & Answers",
                slug: "qa",
                type: "qa",
                visibility: "all_members",
                postingPermission: "all_members",
                isPinned: true,
                postCount: 1,
                unreadCount: 1,
              },
            ],
            moderators: [{ _id: "user-alice", full_name: "Alice Verma", role: "owner" }],
            myMembership: { _id: "mem-1", role: "owner", status: "active" },
            myRole: "owner",
            isRestrictedPreview: false,
            pendingRequestsCount: 0,
            upcomingEvents: [],
            upcomingClassrooms: [],
            relatedStudyGroups: [],
          },
        });
      }
      if (url.endsWith("/discussions")) {
        return Promise.resolve({
          data: {
            discussions: [
              {
                _id: "post-1",
                title: "How does React fiber scheduling work?",
                content: "Looking for a concise breakdown.",
                postType: "question",
                isAnswered: false,
                user_id: { _id: "user-alice", full_name: "Alice Verma", username: "alice_web" },
                spaceId: { _id: "space-qa", name: "Questions & Answers", slug: "qa", type: "qa" },
                comment_count: 1,
                like_count: 0,
                reactions: [],
                tags: ["React"],
                createdAt: new Date().toISOString(),
              },
            ],
          },
        });
      }
      if (url.endsWith("/discussions/post-1")) {
        return Promise.resolve({
          data: {
            post: {
              _id: "post-1",
              title: "How does React fiber scheduling work?",
              content: "Looking for a concise breakdown.",
              postType: "question",
              isAnswered: false,
              user_id: { _id: "user-alice", full_name: "Alice Verma", username: "alice_web" },
              spaceId: { _id: "space-qa", name: "Questions & Answers", slug: "qa", type: "qa" },
              comment_count: 1,
              like_count: 0,
              reactions: [],
              tags: ["React"],
              createdAt: new Date().toISOString(),
            },
            comments: [
              {
                _id: "comment-1",
                post_id: "post-1",
                text: "Fiber breaks rendering into interruptible units of work.",
                user_id: { _id: "user-bob", full_name: "Bob Nair", username: "bob_react" },
                isAcceptedAnswer: false,
                createdAt: new Date().toISOString(),
              },
            ],
          },
        });
      }
      if (url.includes("/members")) {
        return Promise.resolve({
          data: {
            members: [
              { _id: "m-1", role: "member", user: { _id: "user-bob", full_name: "Bob Nair", username: "bob_react" } },
            ],
            pendingRequests: [],
            bannedMembers: [],
          },
        });
      }
      if (url.includes("/resources")) return Promise.resolve({ data: { resources: [] } });
      if (url.includes("/sessions")) return Promise.resolve({ data: { events: [], classrooms: [] } });
      if (url.includes("/moderation/")) return Promise.resolve({ data: { reports: [], actions: [] } });
      if (url.includes("/link-options")) return Promise.resolve({ data: { teams: [], groups: [], resources: [], notes: [], events: [], classrooms: [] } });
      return Promise.resolve({ data: {} });
    });

    mockApiPost.mockResolvedValue({ data: { message: "ok" } });
    mockApiPut.mockResolvedValue({
      data: {
        post: { _id: "post-1", isAnswered: true, acceptedAnswerId: "comment-1" },
        comment: { _id: "comment-1", isAcceptedAnswer: true },
      },
    });

    render(
      <MemoryRouter initialEntries={["/communities/web-dev"]}>
        <Routes>
          <Route path="/communities/:idOrSlug" element={<CommunityWorkspace />} />
        </Routes>
      </MemoryRouter>
    );

    expect((await screen.findAllByText("Web Dev Guild")).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Moderation/i })).toBeTruthy();
    expect(await screen.findByText("How does React fiber scheduling work?")).toBeTruthy();

    fireEvent.click(screen.getByText("How does React fiber scheduling work?"));
    expect(await screen.findByText("Fiber breaks rendering into interruptible units of work.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Lock Thread/i })).toBeTruthy();

    const acceptBtn = await screen.findByRole("button", { name: /Mark as Accepted Answer/i });
    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(mockApiPut).toHaveBeenCalledWith(
        "/communities/comm-1/discussions/post-1/accept-answer/comment-1"
      );
    });

    // Close thread dialog and verify Edit Post + Settings space reorder + Transfer Ownership UI
    const closeBtns = screen.getAllByRole("button", { name: /Close/i });
    fireEvent.click(closeBtns[closeBtns.length - 1]);

    const editPostBtn = await screen.findByTitle("Edit post");
    fireEvent.click(editPostBtn);
    const editTitleInput = screen.getByDisplayValue("How does React fiber scheduling work?");
    fireEvent.change(editTitleInput, { target: { value: "How does React fiber work internally?" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(mockApiPut).toHaveBeenCalledWith(
        "/communities/comm-1/discussions/post-1",
        expect.objectContaining({ title: "How does React fiber work internally?" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Settings/i }));
    expect(await screen.findByText(/Transfer Community Ownership/i)).toBeTruthy();
    expect(screen.getByText(/Space Management, Order & Archive/i)).toBeTruthy();
  });

  it("Search page renders Community, Space, Q&A, Discussion, and safe Resource results without executing unsafe links", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        colleges: [],
        events: [],
        courses: [],
        providers: [],
        roommateProfiles: [],
        roommateGroups: [],
        communities: [
          {
            _id: "c1",
            name: "TypeScript Wizards",
            slug: "ts-wizards",
            category: "Web Development",
            visibility: "public",
            memberCount: 40,
            spaceCount: 3,
          },
        ],
        spaces: [
          {
            _id: "s1",
            name: "Generics Deep Dive",
            slug: "generics",
            type: "qa",
            communityId: { _id: "c1", name: "TypeScript Wizards", slug: "ts-wizards" },
          },
        ],
        questions: [
          {
            _id: "q1",
            title: "How to type discriminated unions cleanly?",
            content: "Need best practices",
            isAnswered: true,
            communityId: { _id: "c1", name: "TypeScript Wizards", slug: "ts-wizards" },
            spaceId: { _id: "s1", slug: "generics" },
          },
        ],
        discussions: [
          {
            _id: "d1",
            title: "Strict mode migration notes",
            content: "Team migration lessons",
            postType: "discussion",
            communityId: { _id: "c1", name: "TypeScript Wizards", slug: "ts-wizards" },
            spaceId: { _id: "s1", slug: "generics" },
            author: { name: "Alice" },
          },
        ],
        resources: [
          {
            _id: "r1",
            title: "Safe Docs Link",
            resourceType: "link",
            url: "https://www.typescriptlang.org/docs/",
            communityId: { _id: "c1", name: "TypeScript Wizards", slug: "ts-wizards" },
          },
          {
            _id: "r2",
            title: "Blocked Unsafe Link",
            resourceType: "link",
            url: "javascript:alert(1)",
            communityId: { _id: "c1", name: "TypeScript Wizards", slug: "ts-wizards" },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    render(
      <MemoryRouter initialEntries={["/search?q=TypeScript"]}>
        <Routes>
          <Route path="/search" element={<Search />} />
        </Routes>
      </MemoryRouter>
    );

    expect((await screen.findAllByText("TypeScript Wizards", {}, { timeout: 3000 })).length).toBeGreaterThan(0);
    expect(screen.getByText("# Generics Deep Dive")).toBeTruthy();
    expect(screen.getByText("How to type discriminated unions cleanly?")).toBeTruthy();
    expect(screen.getByText("Strict mode migration notes")).toBeTruthy();
    expect(screen.getByText("Safe Docs Link")).toBeTruthy();

    const safeLinks = screen.getAllByRole("link", { name: /Open External Link/i });
    expect(safeLinks.length).toBe(1);
    expect(safeLinks[0].getAttribute("href")).toBe("https://www.typescriptlang.org/docs/");
  });

  it("NotificationBell resolves Phase 2 community deep links properly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          notifications: [
            {
              _id: "n-comm-1",
              type: "community_mention",
              message: "Alice mentioned you in Web Dev Guild",
              isRead: false,
              relatedContentId: "comm-1",
              createdAt: new Date().toISOString(),
            },
          ],
          unreadCount: 1,
        }),
      })
    );

    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );

    const bellBtn = screen.getByRole("button");
    fireEvent.click(bellBtn);

    const link = await screen.findByRole("link", { name: /Alice mentioned you in Web Dev Guild/i });
    expect(link.getAttribute("href")).toBe("/communities/comm-1");
  });
});
