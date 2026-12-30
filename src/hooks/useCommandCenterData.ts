import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export interface CommandCenterTimelineItem {
  id: string;
  title: string;
  date: string;
  type: "event" | "classroom" | "mentor" | "placement";
  badge: string;
  href: string;
  meta?: string;
}

export interface CommandCenterData {
  learning: {
    quizAttempts: number;
    avgQuizScore: number;
    bestQuizScore: number;
    totalQuizMinutes: number;
    roadmapStepsDone: number;
    studyGroups: number;
    classroomsJoined: number;
    eventsAttended: number;
    sessionsRsvp: number;
  };
  placement: {
    status: "not_started" | "active";
    readinessScore: number;
    dsaSolved: number;
    companiesReviewed: number;
    mocksCompleted: number;
    nextEvent: { title: string; time: string; type: string } | null;
  } | null;
  resumes: Array<{
    _id: string;
    title: string;
    updated_at?: string;
    atsScore?: { score?: number };
  }>;
  upcomingTimeline: CommandCenterTimelineItem[];
  notifications: Array<{
    _id: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;
  social: {
    suggestions: Array<any>;
    connectionStats: {
      acceptedCount: number;
      incomingCount: number;
      outgoingCount: number;
    };
    incomingRequests: Array<any>;
    recentConnections: Array<any>;
    messagingSummary: {
      unreadCount: number;
      recentConversations: Array<any>;
    };
    invitations: {
      receivedPending: Array<any>;
      sentRecent: Array<any>;
    };
    studyGroups: Array<any>;
    upcomingGroupSessions: Array<any>;
    communities?: {
      myCommunities: Array<any>;
      recommended: Array<any>;
      recentDiscussions: Array<any>;
      unansweredQuestions: Array<any>;
      invitations: Array<any>;
      pendingJoinRequestsCount: number;
      upcomingSessions: Array<any>;
    };
    learningLive?: {
      liveNow: Array<any>;
      upcomingClasses: Array<any>;
      myStudyRooms: Array<any>;
      recentLearningActivity: Array<any>;
      classroomInvitations: Array<any>;
    };
    eventsOverview?: {
      upcomingRegistered: Array<any>;
      createdEvents: Array<any>;
      recommended: Array<any>;
      invitations: Array<any>;
      todayReminders: Array<any>;
      communityActivities: Array<any>;
    };
    careerOverview?: any;
    learningWorkspaceOverview?: any;
    aiAssistantOverview?: any;
  } | null;
  activityFeed: Array<{
    id: string;
    kind: string;
    title: string;
    subtitle: string;
    href: string;
    timestamp: string | null;
  }>;
}

const DEFAULT_LEARNING = {
  quizAttempts: 0,
  avgQuizScore: 0,
  bestQuizScore: 0,
  totalQuizMinutes: 0,
  roadmapStepsDone: 0,
  studyGroups: 0,
  classroomsJoined: 0,
  eventsAttended: 0,
  sessionsRsvp: 0,
};

export function useCommandCenterData(targetUserId?: string) {
  const { user, token } = useAuth();
  const [data, setData] = useState<CommandCenterData>({
    learning: DEFAULT_LEARNING,
    placement: null,
    resumes: [],
    upcomingTimeline: [],
    notifications: [],
    social: null,
    activityFeed: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    const authToken = token || (typeof window !== "undefined" ? localStorage.getItem("token") : null);
    if (!user && !targetUserId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const headers: HeadersInit = authToken
      ? { Authorization: `Bearer ${authToken}` }
      : {};

    try {
      const results = await Promise.allSettled([
        fetch(`${API_URL}/api/learning-progress`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/dashboard/placement-summary`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/dashboard/upcoming-sessions`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/users/me/events/registered`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/mentors/bookings/me`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/resumes`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/notifications?limit=4`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/dashboard/social-overview`, { headers, credentials: "include" }),
        fetch(`${API_URL}/api/dashboard/activity-feed?limit=8`, { headers, credentials: "include" }),
      ]);

      const allNetworkFailed = results.every(
        (r) => r.status === "rejected"
      );
      if (allNetworkFailed) {
        setError("Unable to reach StudentHub API. Please check your connection.");
        setLoading(false);
        return;
      }

      const parseJson = async (idx: number) => {
        const res = results[idx];
        if (res.status === "fulfilled" && res.value.ok) {
          return await res.value.json();
        }
        return null;
      };

      const [
        learningJson,
        placementJson,
        sessionsJson,
        eventsJson,
        bookingsJson,
        resumesJson,
        notifsJson,
        socialJson,
        activityJson,
      ] = await Promise.all([
        parseJson(0),
        parseJson(1),
        parseJson(2),
        parseJson(3),
        parseJson(4),
        parseJson(5),
        parseJson(6),
        parseJson(7),
        parseJson(8),
      ]);

      const timeline: CommandCenterTimelineItem[] = [];

      // Scheduled virtual classrooms
      if (sessionsJson?.sessions && Array.isArray(sessionsJson.sessions)) {
        for (const s of sessionsJson.sessions) {
          if (s.scheduled_at) {
            timeline.push({
              id: `class-${s.id || s._id}`,
              title: s.title || "Virtual Classroom",
              date: s.scheduled_at,
              type: "classroom",
              badge: "Classroom",
              href: "/classrooms",
              meta: s.subject || undefined,
            });
          }
        }
      }

      // Upcoming registered events
      if (eventsJson?.upcoming && Array.isArray(eventsJson.upcoming)) {
        for (const reg of eventsJson.upcoming) {
          const ev = reg.event || reg;
          const dateVal = ev.startDate || ev.date;
          if (ev._id && dateVal) {
            timeline.push({
              id: `event-${ev._id}`,
              title: ev.title || "Campus Event",
              date: dateVal,
              type: "event",
              badge: ev.eventType ? `${String(ev.eventType).charAt(0).toUpperCase()}${String(ev.eventType).slice(1)}` : "Event",
              href: `/events/${ev._id}`,
              meta: ev.location || undefined,
            });
          }
        }
      }

      // Confirmed upcoming mentor bookings
      if (Array.isArray(bookingsJson)) {
        const now = Date.now();
        for (const b of bookingsJson) {
          const dt = b.slotId?.starts_at || b.scheduledAt || b.scheduled_at;
          if (
            dt &&
            new Date(dt).getTime() >= now &&
            ["confirmed", "pending"].includes(String(b.status || "").toLowerCase())
          ) {
            timeline.push({
              id: `mentor-${b._id || b.id}`,
              title: b.mentor?.title
                ? `Mentor Session: ${b.mentor.title}`
                : "1:1 Mentor Session",
              date: dt,
              type: "mentor",
              badge: "Mentorship",
              href: "/dashboard?section=mentor-bookings",
              meta: b.status === "pending" ? "Pending confirmation" : "Confirmed",
            });
          }
        }
      }

      // Placement next upcoming milestone
      const pData = placementJson?.data;
      if (pData?.status === "active" && pData.nextEvent?.time) {
        timeline.push({
          id: `placement-next`,
          title: pData.nextEvent.title || "Placement Session",
          date: pData.nextEvent.time,
          type: "placement",
          badge: "Placement",
          href: "/placement",
        });
      }

      // Personal reminders due soon from socialOverview
      if (Array.isArray(socialJson?.eventsOverview?.todayReminders)) {
        for (const rem of socialJson.eventsOverview.todayReminders) {
          if (rem._id && rem.dueAt) {
            timeline.push({
              id: `rem-${rem._id}`,
              title: rem.title || "Reminder",
              date: rem.dueAt,
              type: "event",
              badge: "Reminder",
              href: "/calendar",
              meta: rem.category || "personal",
            });
          }
        }
      }

      timeline.sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );

      setData({
        learning: learningJson
          ? {
              quizAttempts: learningJson.quizAttempts ?? 0,
              avgQuizScore: learningJson.avgQuizScore ?? 0,
              bestQuizScore: learningJson.bestQuizScore ?? 0,
              totalQuizMinutes: learningJson.totalQuizMinutes ?? 0,
              roadmapStepsDone: learningJson.roadmapStepsDone ?? 0,
              studyGroups: learningJson.studyGroups ?? 0,
              classroomsJoined: learningJson.classroomsJoined ?? 0,
              eventsAttended: learningJson.eventsAttended ?? 0,
              sessionsRsvp: learningJson.sessionsRsvp ?? 0,
            }
          : DEFAULT_LEARNING,
        placement: pData
          ? pData.status === "active"
            ? {
                status: "active",
                readinessScore: pData.readinessScore ?? 0,
                dsaSolved: pData.stats?.dsaSolved ?? 0,
                companiesReviewed: pData.stats?.companiesReviewed ?? 0,
                mocksCompleted: pData.stats?.mocksCompleted ?? 0,
                nextEvent: pData.nextEvent ?? null,
              }
            : {
                status: "not_started",
                readinessScore: 0,
                dsaSolved: 0,
                companiesReviewed: 0,
                mocksCompleted: 0,
                nextEvent: null,
              }
          : null,
        resumes: Array.isArray(resumesJson) ? resumesJson : [],
        upcomingTimeline: timeline.slice(0, 6),
        notifications: Array.isArray(notifsJson?.notifications)
          ? notifsJson.notifications.slice(0, 4)
          : [],
        social: socialJson || null,
        activityFeed: Array.isArray(activityJson?.items) ? activityJson.items : [],
      });
    } catch (err) {
      console.error("CommandCenter fetch error:", err);
      setError("Failed to load command center data.");
    } finally {
      setLoading(false);
    }
  }, [user, token, targetUserId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return { data, loading, error, refetch: fetchAll };
}
