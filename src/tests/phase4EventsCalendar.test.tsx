import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import CalendarPage from "@/pages/CalendarPage";
import Events from "@/pages/Events";
import NotificationSettings from "@/pages/NotificationSettings";
import EventDetail from "@/pages/EventDetail";

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div data-testid="mock-header" />,
}));

vi.mock("@/pages/SettingsLayout", () => ({
  SettingsLayout: ({ children }: any) => <div data-testid="settings-layout">{children}</div>,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

vi.mock("react-qr-code", () => ({
  default: ({ value }: { value: string }) => <div data-testid="mock-qr" data-value={value} />,
}));

vi.mock("socket.io-client", () => ({
  io: () => ({
    on: vi.fn(),
    off: vi.fn(),
    disconnect: vi.fn(),
  }),
}));

const MOCK_AUTH = {
  user: { id: "stu-1", role: "student", full_name: "Test Student", email: "stu@university.edu" },
  loading: false,
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => MOCK_AUTH,
}));

describe("Phase 4 Frontend: Unified Calendar, Personal Reminders, Events & Notification Settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const store: Record<string, string> = { token: "test-jwt-token" };
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key in store ? store[key] : null),
      setItem: (key: string, val: string) => {
        store[key] = String(val);
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        Object.keys(store).forEach((k) => delete store[k]);
      },
    });
  });

  it("CalendarPage renders unified schedule entries and creates a private reminder via API", async () => {
    const todayIso = new Date().toISOString();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/calendar/entries")) {
        return new Response(
          JSON.stringify({
            entries: [
              {
                id: "event_e1",
                sourceId: "e1",
                sourceType: "event",
                title: "Campus Systems Hackathon",
                startAt: todayIso,
                location: "Auditorium",
                href: "/events/e1",
              },
              {
                id: "class_c1",
                sourceId: "c1",
                sourceType: "classroom",
                title: "Distributed Systems Live Lab",
                startAt: todayIso,
                location: "Live Session Room",
                href: "/class-preview/c1",
              },
            ],
            counts: { event: 1, classroom: 1 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/reminders") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            reminders: [
              {
                _id: "rem-1",
                title: "Finish OS Lab Report",
                category: "assignment",
                dueAt: todayIso,
                reminderMinutesBefore: 60,
                recurrence: "none",
                isCompleted: false,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/reminders") && init?.method === "POST") {
        const body = JSON.parse(String(init.body || "{}"));
        return new Response(
          JSON.stringify({
            reminder: {
              _id: "rem-2",
              ...body,
              isCompleted: false,
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/calendar/status")) {
        return new Response(JSON.stringify({ connected: false, configured: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/calendar"]}>
        <CalendarPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Campus Systems Hackathon").length).toBeGreaterThan(0);
    });
    expect(screen.getByText("Finish OS Lab Report")).toBeTruthy();

    // Switch to Agenda view to verify multi-source labels cleanly
    fireEvent.click(screen.getByRole("button", { name: /^agenda$/i }));
    await waitFor(() => {
      expect(screen.getByText("Distributed Systems Live Lab")).toBeTruthy();
    });

    // Open New Reminder modal & submit
    fireEvent.click(screen.getByRole("button", { name: /add reminder/i }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Review Graph Algorithms" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^add reminder$/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([u, opts]) => String(u).includes("/api/reminders") && (opts as any)?.method === "POST"
        )
      ).toBe(true);
    });
  });

  it("Events page renders My Events tabs and loads hybrid/category options from API", async () => {
    const tomorrowIso = new Date(Date.now() + 86400000).toISOString();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/events/categories")) {
        return new Response(
          JSON.stringify({ categories: [{ id: "tech_talk", label: "Tech Talks" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/events/bookmarks/me")) {
        return new Response(JSON.stringify({ bookmarks: ["ev-hyb"] }), { status: 200 });
      }
      if (url.includes("/api/events/mine")) {
        return new Response(
          JSON.stringify({
            created: [
              {
                _id: "ev-created",
                title: "My Hosted Hybrid Workshop",
                eventType: "workshop",
                eventMode: "hybrid",
                isVirtual: true,
                venue: "Innovation Lab",
                startDate: tomorrowIso,
                startTime: "15:00",
                registrationRequired: true,
                registrationCount: 4,
              },
            ],
            registered: [],
            saved: [],
            past: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/events")) {
        return new Response(
          JSON.stringify({
            events: [
              {
                _id: "ev-hyb",
                title: "Hybrid AI Engineering Summit",
                eventType: "tech_talk",
                eventMode: "hybrid",
                isVirtual: true,
                venue: "Main Hall",
                startDate: tomorrowIso,
                startTime: "11:00",
                hostName: "AI Society",
                registrationRequired: true,
                registrationCount: 12,
                capacity: 50,
              },
            ],
            total: 1,
            page: 1,
            pages: 1,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/events"]}>
        <Events />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Hybrid AI Engineering Summit").length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText("Hybrid").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /created by me/i }));
    await waitFor(() => {
      expect(screen.getByText("My Hosted Hybrid Workshop")).toBeTruthy();
    });
  });

  it("EventDetail displays agenda, speakers, announcements, and cryptographic QR pass", async () => {
    const tomorrowIso = new Date(Date.now() + 86400000).toISOString();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/ticket-qr")) {
        return new Response(
          JSON.stringify({ qrToken: "sh_evt.e9.r1.u1.1700000000.sig99", status: "registered" }),
          { status: 200 }
        );
      }
      if (url.includes("/discussions")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes("/api/events/ev-9")) {
        return new Response(
          JSON.stringify({
            _id: "ev-9",
            title: "Compiler Internals Deep Dive",
            description: "Detailed LLVM walkthrough",
            eventType: "tech_talk",
            eventMode: "hybrid",
            isVirtual: true,
            venue: "CS Seminar Room 101",
            meetingUrl: "https://meet.jit.si/compilers-101",
            hostName: "Compilers Club",
            hostedBy: { _id: "host-2", full_name: "Prof. Rao" },
            startDate: tomorrowIso,
            endDate: tomorrowIso,
            startTime: "16:00",
            endTime: "18:00",
            lifecycleStatus: "upcoming",
            status: "approved",
            registrationRequired: true,
            attendanceEnabled: true,
            myRegistration: { _id: "r1", status: "registered" },
            agenda: [{ time: "16:00", title: "SSA Form & IR Passes", speakerName: "Dr. Menon" }],
            speakers: [{ name: "Dr. Menon", role: "Compiler Lead" }],
            announcements: [{ message: "Bring laptop with LLVM 18 installed", authorName: "Compilers Club" }],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/events/ev-9"]}>
        <Routes>
          <Route path="/events/:id" element={<EventDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Compiler Internals Deep Dive")).toBeTruthy();
    });
    expect(screen.getByText("SSA Form & IR Passes")).toBeTruthy();
    expect(screen.getAllByText("Dr. Menon").length).toBeGreaterThan(0);
    expect(screen.getByText("Bring laptop with LLVM 18 installed")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByTestId("mock-qr").getAttribute("data-value")).toBe(
        "sh_evt.e9.r1.u1.1700000000.sig99"
      );
    });
  });

  it("NotificationSettings renders and persists Phase 4 Events & Personal Reminders toggles", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/settings/notifications") && init?.method === "PUT") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url.includes("/api/settings/notifications")) {
        return new Response(
          JSON.stringify({
            preferences: {
              toggles: {
                phase4: {
                  event_invites: true,
                  registration_updates: true,
                  event_reminders: true,
                  event_announcements: true,
                  personal_reminders: false,
                },
              },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter>
        <NotificationSettings />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Personal Calendar Reminders")).toBeTruthy();
    });
    fireEvent.click(screen.getByLabelText("Personal Calendar Reminders"));
    fireEvent.click(screen.getByRole("button", { name: /save preferences/i }));

    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(
        ([u, opts]) => String(u).includes("/api/settings/notifications") && (opts as any)?.method === "PUT"
      );
      expect(putCall).toBeTruthy();
      const body = JSON.parse(String((putCall?.[1] as any)?.body || "{}"));
      expect(body.preferences.toggles.phase4.personal_reminders).toBe(true);
    });
  });
});
