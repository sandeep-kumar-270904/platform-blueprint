import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TechNews from "@/pages/TechNews";
import api from "@/lib/api";

const MOCK_AUTH = {
  user: { id: "stu-1", role: "student", full_name: "Test Student" },
  loading: false,
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => MOCK_AUTH,
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div data-testid="mock-header" />,
}));

vi.mock("@/components/animations/ScrollReveal", () => ({
  ScrollReveal: ({ children }: any) => <div>{children}</div>,
}));

const mockSocketDisconnect = vi.fn();
const mockIo = vi.fn((..._args: any[]) => ({
  on: vi.fn(),
  off: vi.fn(),
  disconnect: mockSocketDisconnect,
}));

vi.mock("socket.io-client", () => ({
  io: (...args: any[]) => mockIo(...args),
}));

vi.mock("react-intersection-observer", () => ({
  useInView: () => ({ ref: vi.fn(), inView: false }),
}));

vi.mock("embla-carousel-react", () => ({
  default: () => [vi.fn()],
}));

describe("TechNews & useNews stability (no loop, no /api/api double-prefix, lazy collections)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const store: Record<string, string> = { token: "jwt-news-test" };
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = String(v);
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      clear: () => {
        Object.keys(store).forEach((k) => delete store[k]);
      },
    });
  });

  it("loads feed once without re-render loop, socket churn, or eager /collections 404 storm", async () => {
    const sampleArticles = Array.from({ length: 5 }, (_, idx) => ({
      _id: `art-${idx + 1}`,
      title: `AI Breakthrough Article ${idx + 1}`,
      summary: "Deep dive into open weights and systems.",
      sourceLink: "https://example.com/article",
      sourceName: "TechWire",
      category: "AI",
      tags: ["AI", "LLM"],
      publishedAt: new Date().toISOString(),
      status: "live",
      submissionType: "automatic",
      viewCount: 10,
      saveCount: 2,
      shareCount: 1,
      isFeatured: false,
      createdAt: new Date().toISOString(),
    }));

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/news/morning-brief")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes("/api/news/trending")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes("/api/news/saved/ids")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes("/api/news")) {
        return new Response(
          JSON.stringify({
            articles: sampleArticles,
            currentPage: 1,
            totalPages: 1,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const apiGetSpy = vi.spyOn(api, "get").mockImplementation(async (url: string) => {
      if (url === "/news/trending-tags") {
        return { data: ["AI", "Systems"] } as any;
      }
      if (url === "/news/collections") {
        return { data: [{ _id: "col-1", name: "Reading List", collaborators: [] }] } as any;
      }
      return { data: [] } as any;
    });

    render(
      <MemoryRouter initialEntries={["/news"]}>
        <TechNews />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("AI Breakthrough Article 1")).toBeTruthy();
    });

    // Give effects a tick to prove no looping happens
    await new Promise((r) => setTimeout(r, 120));

    const feedCalls = fetchMock.mock.calls.filter(
      ([u]) => String(u).includes("/api/news?") || String(u).endsWith("/api/news")
    );
    expect(feedCalls.length).toBe(1);

    // Single socket connection (never recreated on initial render)
    expect(mockIo).toHaveBeenCalledTimes(1);

    // Zero eager /collections calls while all 5 cards' modals are closed, and zero /api/api/ paths
    expect(apiGetSpy).not.toHaveBeenCalledWith("/api/news/collections");
    expect(apiGetSpy).not.toHaveBeenCalledWith("/news/collections");
    expect(apiGetSpy).toHaveBeenCalledWith("/news/trending-tags");

    // Opening Save to Collection on card 1 fetches /news/collections (without double /api prefix)
    const saveBtns = screen.getAllByTitle("Save to Collection");
    fireEvent.click(saveBtns[0]);

    await waitFor(() => {
      expect(apiGetSpy).toHaveBeenCalledWith("/news/collections");
    });
    expect(screen.getByText("Reading List")).toBeTruthy();
  });
});
