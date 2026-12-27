import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export type CalendarSourceType =
  | "event"
  | "community"
  | "classroom"
  | "study_room"
  | "study_group"
  | "team"
  | "reminder";

export interface UnifiedCalendarEntry {
  id: string;
  sourceId: string;
  sourceType: CalendarSourceType;
  title: string;
  description?: string;
  category?: string;
  startAt: string;
  endAt?: string;
  timezone?: string;
  location?: string;
  eventMode?: "online" | "in_person" | "hybrid" | string;
  status?: string;
  href?: string | null;
  parentLabel?: string | null;
  isPersonalParticipation?: boolean;
  registrationStatus?: string | null;
  isCompleted?: boolean;
  reminderMinutesBefore?: number;
}

export type ReminderCategory =
  | "assignment"
  | "exam"
  | "deadline"
  | "interview"
  | "study_session"
  | "personal"
  | "event_prep";

export type ReminderRecurrence = "none" | "daily" | "weekly" | "monthly";

export interface PersonalReminderItem {
  _id: string;
  title: string;
  description?: string;
  category: ReminderCategory;
  dueAt: string;
  reminderMinutesBefore: number;
  reminderAt?: string;
  recurrence: ReminderRecurrence;
  isCompleted: boolean;
  completedAt?: string | null;
  linkedEntity?: {
    kind?: "event" | "classroom" | "study_group" | "team" | null;
    entityId?: string | null;
  };
  createdAt?: string;
}

export interface UnifiedCalendarParams {
  start: Date;
  end: Date;
  sources?: CalendarSourceType[];
  category?: string;
  scope?: "all" | "mine" | "group";
  q?: string;
}

export const useUnifiedCalendar = ({
  start,
  end,
  sources,
  category,
  scope = "all",
  q,
}: UnifiedCalendarParams) => {
  const [entries, setEntries] = useState<UnifiedCalendarEntry[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const startIso = start.toISOString();
  const endIso = end.toISOString();
  const sourcesKey = sources && sources.length > 0 ? sources.join(",") : "";

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        start: startIso,
        end: endIso,
        scope,
      });
      if (sourcesKey) qs.set("sources", sourcesKey);
      if (category && category !== "all") qs.set("category", category);
      if (q && q.trim()) qs.set("q", q.trim());

      const res = await fetch(`${API_URL}/api/calendar/entries?${qs.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to load calendar entries");
      }
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setCounts(data.counts && typeof data.counts === "object" ? data.counts : {});
    } catch (err: any) {
      setError(err?.message || "Failed to load calendar");
    } finally {
      setLoading(false);
    }
  }, [startIso, endIso, sourcesKey, category, scope, q]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  return { entries, counts, loading, error, refetch: fetchEntries };
};

export const usePersonalReminders = (statusFilter: "all" | "pending" | "completed" = "all") => {
  const [reminders, setReminders] = useState<PersonalReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReminders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "all") qs.set("status", statusFilter);
      const res = await fetch(`${API_URL}/api/reminders?${qs.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to load reminders");
      }
      setReminders(Array.isArray(data.reminders) ? data.reminders : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load reminders");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchReminders();
  }, [fetchReminders]);

  const createReminder = async (payload: {
    title: string;
    description?: string;
    category?: ReminderCategory;
    dueAt: string;
    reminderMinutesBefore?: number;
    recurrence?: ReminderRecurrence;
    linkedEntity?: { kind?: "event" | "classroom" | "study_group" | "team" | null; entityId?: string | null };
  }) => {
    const res = await fetch(`${API_URL}/api/reminders`, {
      method: "POST",
      headers: {
        ...getAuthHeaders(),
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.message || "Failed to create reminder");
      return null;
    }
    toast.success("Personal reminder added");
    await fetchReminders();
    return data.reminder as PersonalReminderItem;
  };

  const updateReminder = async (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      category: ReminderCategory;
      dueAt: string;
      reminderMinutesBefore: number;
      recurrence: ReminderRecurrence;
      isCompleted: boolean;
    }>
  ) => {
    const res = await fetch(`${API_URL}/api/reminders/${id}`, {
      method: "PATCH",
      headers: {
        ...getAuthHeaders(),
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.message || "Failed to update reminder");
      return null;
    }
    toast.success(
      typeof payload.isCompleted === "boolean"
        ? payload.isCompleted
          ? "Reminder marked done"
          : "Reminder reopened"
        : "Reminder updated"
    );
    await fetchReminders();
    return data.reminder as PersonalReminderItem;
  };

  const deleteReminder = async (id: string) => {
    const res = await fetch(`${API_URL}/api/reminders/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
      credentials: "include",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message || "Failed to delete reminder");
      return false;
    }
    toast.success("Reminder deleted");
    await fetchReminders();
    return true;
  };

  return {
    reminders,
    loading,
    error,
    refetch: fetchReminders,
    createReminder,
    updateReminder,
    deleteReminder,
  };
};

export async function exportCalendarIcs(start?: Date, end?: Date): Promise<boolean> {
  try {
    const qs = new URLSearchParams();
    if (start) qs.set("start", start.toISOString());
    if (end) qs.set("end", end.toISOString());
    const res = await fetch(`${API_URL}/api/calendar/export.ics?${qs.toString()}`, {
      headers: getAuthHeaders(),
      credentials: "include",
    });
    if (!res.ok) {
      toast.error("Failed to export calendar feed");
      return false;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "studenthub-calendar.ics";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Calendar (.ics) downloaded");
    return true;
  } catch {
    toast.error("Failed to export calendar");
    return false;
  }
}

export async function fetchGoogleCalendarStatus(): Promise<{ connected: boolean; configured: boolean }> {
  try {
    const res = await fetch(`${API_URL}/api/calendar/status`, {
      headers: getAuthHeaders(),
      credentials: "include",
    });
    if (!res.ok) return { connected: false, configured: false };
    const data = await res.json();
    return {
      connected: Boolean(data.connected),
      configured: Boolean(data.configured),
    };
  } catch {
    return { connected: false, configured: false };
  }
}
