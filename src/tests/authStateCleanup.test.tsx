import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

const AuthProbe = () => {
  const { user, token, loading, signOut } = useAuth();
  if (loading) return <div>loading</div>;
  return (
    <div>
      <span data-testid="user-id">{user ? user.id : "none"}</span>
      <span data-testid="token-val">{token || "none"}</span>
      <button onClick={() => signOut()}>Sign Out</button>
    </div>
  );
};

describe("AuthProvider Phase 1 Security", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    vi.restoreAllMocks();
    store = { token: "stale-user-a-token" };
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => { store[k] = v; },
        removeItem: (k: string) => { delete store[k]; },
        clear: () => { store = {}; }
      },
      configurable: true
    });
  });

  it("does not expose mock_id or mock_token when unauthenticated", async () => {
    store = {};
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ message: "No token" })
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe("none");
      expect(screen.getByTestId("token-val").textContent).toBe("none");
    });
  });

  it("clears stale localStorage token cleanly via /api/auth/session without calling /api/auth/me", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ authenticated: false, user: null })
    });
    global.fetch = fetchMock;

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe("none");
      expect(screen.getByTestId("token-val").textContent).toBe("none");
      expect(store.token).toBeUndefined();
    });

    const calledUrls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(calledUrls.some((u) => u.includes("/api/auth/session"))).toBe(true);
    expect(calledUrls.some((u) => u.includes("/api/auth/me"))).toBe(false);
  });

  it("clears token and offline user caches on signOut", async () => {
    const deleteCache = vi.fn().mockResolvedValue(true);
    Object.defineProperty(window, "caches", {
      value: {
        keys: vi.fn().mockResolvedValue(["upcoming-bookings-cache", "team-hunt-cache", "skill-swap-cache", "static-v1"]),
        delete: deleteCache
      },
      configurable: true
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/api/auth/session") || url.includes("/api/auth/me")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ authenticated: true, user: { _id: "user-a", email: "a@test.edu", role: "student" } })
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ message: "Logged out" })
      });
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe("user-a");
    });

    fireEvent.click(screen.getByText("Sign Out"));

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe("none");
      expect(screen.getByTestId("token-val").textContent).toBe("none");
      expect(store.token).toBeUndefined();
      expect(deleteCache).toHaveBeenCalledWith("upcoming-bookings-cache");
      expect(deleteCache).toHaveBeenCalledWith("team-hunt-cache");
      expect(deleteCache).toHaveBeenCalledWith("skill-swap-cache");
      expect(deleteCache).not.toHaveBeenCalledWith("static-v1");
    });
  });
});
