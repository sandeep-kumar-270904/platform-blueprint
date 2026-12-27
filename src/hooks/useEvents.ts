import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const getToken = () => localStorage.getItem('token') || localStorage.getItem('accessToken');

const authHeaders = (json = false): Record<string, string> => {
  const token = getToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
};

export type EventRow = any;

export interface EventCategoryOption {
  id: string;
  label: string;
  description?: string;
}

export interface UseEventsParams {
  search?: string;
  eventType?: string;
  isVirtual?: string;
  eventMode?: string;
  timeFilter?: string;
  sort?: string;
  page?: number;
  limit?: number;
  communityId?: string;
  studyGroupId?: string;
  department?: string;
  scope?: string;
}

export const useEvents = ({
  search = '',
  eventType = 'all',
  isVirtual = 'all',
  eventMode = 'all',
  timeFilter = 'upcoming',
  sort = 'upcoming',
  page = 1,
  limit = 12,
  communityId = '',
  studyGroupId = '',
  department = '',
  scope = '',
}: UseEventsParams = {}) => {
  const [events, setEvents] = useState<any[]>([]);
  const [thisWeekEvents, setThisWeekEvents] = useState<any[]>([]);
  const [categories, setCategories] = useState<EventCategoryOption[]>([
    { id: 'all', label: 'All Opportunities' },
    { id: 'hackathon', label: 'Hackathons' },
    { id: 'competition', label: 'Competitions' },
    { id: 'coding_contest', label: 'Coding Contests' },
    { id: 'workshop', label: 'Workshops' },
    { id: 'seminar', label: 'Seminars' },
    { id: 'tech_talk', label: 'Tech Talks' },
    { id: 'career_fair', label: 'Career Fairs' },
    { id: 'campus_meetup', label: 'Campus Meetups' },
    { id: 'club_activity', label: 'Club Activities' },
    { id: 'bootcamp', label: 'Bootcamps' },
    { id: 'webinar', label: 'Webinars' },
  ]);
  const [myEvents, setMyEvents] = useState<{
    created: any[];
    registered: any[];
    saved: any[];
    past: any[];
  }>({ created: [], registered: [], saved: [], past: [] });
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [myRegistrations, setMyRegistrations] = useState<Set<string>>(new Set());
  const [myRegistrationStatusMap, setMyRegistrationStatusMap] = useState<Record<string, string>>({});
  const [myBookmarks, setMyBookmarks] = useState<Set<string>>(new Set());

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        eventType: eventType === 'all' ? '' : eventType,
        search,
        isVirtual: isVirtual === 'all' ? '' : isVirtual,
        eventMode: eventMode === 'all' ? '' : eventMode,
        timeFilter,
        sort,
      });
      if (communityId) qs.set('communityId', communityId);
      if (studyGroupId) qs.set('studyGroupId', studyGroupId);
      if (department) qs.set('department', department);
      if (scope) qs.set('scope', scope);

      const res = await fetch(`${API_URL}/api/events?${qs.toString()}`, {
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to load events');
      }
      const list = Array.isArray(data) ? data : data.events || [];
      setEvents(list);
      const weekEnd = Date.now() + 7 * 86400000;
      setThisWeekEvents(
        list.filter((ev: any) => {
          const ts = new Date(ev.startDate).getTime();
          return !Number.isNaN(ts) && ts >= Date.now() - 3600000 && ts <= weekEnd;
        })
      );
      setPagination({
        total: data.total ?? list.length,
        page: data.page ?? page,
        pages: data.pages ?? 1,
      });

      fetch(`${API_URL}/api/events/categories`)
        .then((r) => (r.ok ? r.json() : null))
        .then((catData) => {
          if (Array.isArray(catData?.categories) && catData.categories.length > 0) {
            setCategories([{ id: 'all', label: 'All Opportunities' }, ...catData.categories]);
          }
        })
        .catch(() => {});

      const token = getToken();
      if (token) {
        const [bRes, rRes] = await Promise.all([
          fetch(`${API_URL}/api/events/bookmarks/me`, {
            headers: authHeaders(),
            credentials: 'include',
          }),
          fetch(`${API_URL}/api/events/mine`, {
            headers: authHeaders(),
            credentials: 'include',
          }),
        ]);

        if (bRes.ok) {
          const bData = await bRes.json();
          setMyBookmarks(new Set(bData.bookmarks || []));
        }

        if (rRes.ok) {
          const rData = await rRes.json();
          setMyEvents({
            created: Array.isArray(rData.created) ? rData.created : [],
            registered: Array.isArray(rData.registered) ? rData.registered : [],
            saved: Array.isArray(rData.saved) ? rData.saved : [],
            past: Array.isArray(rData.past) ? rData.past : [],
          });
          const regs = Array.isArray(rData.registered) ? rData.registered : [];
          const regSet = new Set<string>();
          const statusMap: Record<string, string> = {};
          for (const ev of regs) {
            const eid = String(ev._id || ev.id);
            if (ev.registrationStatus && ev.registrationStatus !== 'cancelled' && ev.registrationStatus !== 'rejected') {
              regSet.add(eid);
            }
            if (ev.registrationStatus) statusMap[eid] = ev.registrationStatus;
          }
          setMyRegistrations(regSet);
          setMyRegistrationStatusMap(statusMap);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Error loading events');
    } finally {
      setLoading(false);
    }
  }, [search, eventType, isVirtual, eventMode, timeFilter, sort, page, limit, communityId, studyGroupId, department, scope]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const register = async (eventId: string, answers: Array<{ question: string; answer: string }> = []) => {
    try {
      const token = getToken();
      if (!token) {
        toast.error('Please log in to register');
        return false;
      }
      const res = await fetch(`${API_URL}/api/events/${eventId}/register`, {
        method: 'POST',
        headers: authHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ answers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || 'Registration failed');
        return false;
      }
      toast.success(data.message || (data.status === 'waitlisted' ? 'Added to waitlist!' : 'Successfully registered!'));
      setMyRegistrations((prev) => new Set(prev).add(eventId));
      if (data.status) {
        setMyRegistrationStatusMap((prev) => ({ ...prev, [eventId]: data.status }));
      }
      await fetchEvents();
      return data;
    } catch (err: any) {
      toast.error(err?.message || 'Error registering');
      return false;
    }
  };

  const cancel = async (eventId: string) => {
    try {
      const token = getToken();
      if (!token) return false;
      const res = await fetch(`${API_URL}/api/events/${eventId}/register`, {
        method: 'DELETE',
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || 'Cancellation failed');
        return false;
      }
      toast.success('Registration cancelled');
      setMyRegistrations((prev) => {
        const next = new Set(prev);
        next.delete(eventId);
        return next;
      });
      await fetchEvents();
      return true;
    } catch (err: any) {
      toast.error(err?.message || 'Error cancelling registration');
      return false;
    }
  };

  const toggleBookmark = async (eventId: string) => {
    try {
      const token = getToken();
      if (!token) {
        toast.error('Please sign in to save events');
        return;
      }
      const isBookmarked = myBookmarks.has(eventId);
      const method = isBookmarked ? 'DELETE' : 'POST';
      const res = await fetch(`${API_URL}/api/events/${eventId}/bookmark`, {
        method,
        headers: authHeaders(),
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to toggle bookmark');
      setMyBookmarks((prev) => {
        const next = new Set(prev);
        if (isBookmarked) next.delete(eventId);
        else next.add(eventId);
        return next;
      });
      toast.success(isBookmarked ? 'Removed from saved events' : 'Event saved!');
    } catch {
      toast.error('Failed to toggle bookmark');
    }
  };

  const syncOuterSpace = async () => {
    try {
      const res = await fetch(`${API_URL}/api/events/sync`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Sync failed');
      toast.success(data.message || 'Synchronized external events');
      await fetchEvents();
      return true;
    } catch (err: any) {
      toast.error(err?.message || 'Sync error');
      return false;
    }
  };

  const createEvent = async (eventData: any) => {
    try {
      const res = await fetch(`${API_URL}/api/events`, {
        method: 'POST',
        headers: authHeaders(true),
        credentials: 'include',
        body: JSON.stringify(eventData),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || 'Failed to create event');
        return false;
      }
      toast.success('Event created successfully!');
      await fetchEvents();
      return data;
    } catch (err: any) {
      toast.error(err?.message || 'Network error creating event');
      return false;
    }
  };

  const typeColorClass = (type: string) => {
    switch (type) {
      case 'hackathon':
      case 'coding_contest':
        return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
      case 'workshop':
      case 'bootcamp':
        return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20';
      case 'seminar':
      case 'webinar':
      case 'conference':
      case 'tech_talk':
      case 'study_session':
        return 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20';
      case 'competition':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
      case 'career_event':
      case 'career_fair':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
      case 'campus_meetup':
      case 'club_activity':
      case 'cultural_event':
      case 'student_meetup':
      case 'team_meeting':
        return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
      default:
        return 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20';
    }
  };

  return {
    events,
    thisWeekEvents,
    categories,
    myEvents,
    pagination,
    loading,
    error,
    myRegistrations,
    myRegistrationStatusMap,
    myBookmarks,
    typeColorClass,
    register,
    cancel,
    toggleBookmark,
    syncOuterSpace,
    createEvent,
    refetch: fetchEvents,
  };
};

export const useEventCategories = () => {
  const [categories, setCategories] = useState<EventCategoryOption[]>([
    { id: 'all', label: 'All Events' },
    { id: 'hackathon', label: 'Hackathons' },
    { id: 'workshop', label: 'Workshops' },
    { id: 'tech_talk', label: 'Tech Talks' },
    { id: 'career_fair', label: 'Career Fairs' },
    { id: 'campus_meetup', label: 'Campus Meetups' },
    { id: 'competition', label: 'Competitions' },
    { id: 'seminar', label: 'Seminars' },
  ]);

  useEffect(() => {
    fetch(`${API_URL}/api/events/categories`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.categories) && data.categories.length > 0) {
          setCategories([{ id: 'all', label: 'All Events' }, ...data.categories]);
        }
      })
      .catch(() => {});
  }, []);

  return categories;
};

export const useMyEvents = (enabled = true) => {
  const [data, setData] = useState<{
    created: any[];
    registered: any[];
    saved: any[];
    past: any[];
  }>({ created: [], registered: [], saved: [], past: [] });
  const [loading, setLoading] = useState(false);

  const refetch = useCallback(async () => {
    const token = getToken();
    if (!enabled || !token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/events/mine`, {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const json = await res.json();
        setData({
          created: json.created || [],
          registered: json.registered || [],
          saved: json.saved || [],
          past: json.past || [],
        });
      }
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { ...data, loading, refetch };
};

export async function publishEvent(eventId: string) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/publish`, {
    method: 'POST',
    headers: authHeaders(true),
    credentials: 'include',
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to publish event');
  return data;
}

export async function cancelEventByOrganizer(eventId: string, reason: string) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/cancel`, {
    method: 'POST',
    headers: authHeaders(true),
    credentials: 'include',
    body: JSON.stringify({ reason }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to cancel event');
  return data;
}

export async function postponeEventSchedule(
  eventId: string,
  payload: { mode: 'postponed' | 'rescheduled'; startDate?: string; endDate?: string; startTime?: string; endTime?: string }
) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/postpone`, {
    method: 'POST',
    headers: authHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to reschedule event');
  return data;
}

export async function postEventAnnouncement(eventId: string, message: string, pinned = false) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/announcements`, {
    method: 'POST',
    headers: authHeaders(true),
    credentials: 'include',
    body: JSON.stringify({ message, pinned }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to post announcement');
  return data;
}

export async function reviewEventRegistration(
  eventId: string,
  regId: string,
  action: 'approve' | 'reject' | 'promote' | 'mark_no_show',
  rejectionReason?: string
) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/registrations/${regId}/review`, {
    method: 'POST',
    headers: authHeaders(true),
    credentials: 'include',
    body: JSON.stringify({ action, rejectionReason }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to update registration');
  return data;
}

export async function fetchEventTicketQr(eventId: string) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/ticket-qr`, {
    headers: authHeaders(),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to load event ticket');
  return data;
}

export async function checkInEventAttendee(
  eventId: string,
  payload: { qrToken?: string; registrationId?: string; userId?: string }
) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/checkin`, {
    method: 'POST',
    headers: authHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Check-in failed');
  return data;
}

export async function inviteUserToEvent(
  eventId: string,
  payload: { targetUserId?: string; inviteeEmail?: string; note?: string }
) {
  const res = await fetch(`${API_URL}/api/events/${eventId}/invites`, {
    method: 'POST',
    headers: authHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to create event invite');
  return data;
}
