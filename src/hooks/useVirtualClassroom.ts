import { useCallback, useState, useEffect, useRef } from "react";
import { useAuth } from "./useAuth";
import { toast } from "@/hooks/use-toast";
import type { SyncStatus } from "./useRealtimeSync";

export interface ClassroomHostRef {
  _id: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  avatar?: string;
  is_verified_host?: boolean;
}

export interface ClassroomRow {
  _id: string;
  id: string; // Map _id to id for backwards compatibility in UI
  host_id: string | ClassroomHostRef;
  title: string;
  subject: string | null;
  description: string;
  scheduled_at: string;
  duration_minutes: number;
  max_participants: number;
  participant_count: number;
  status: string;
  join_code?: string;
  visibility: string;
  type: string;
  sessionCategory?: 'classroom' | 'study_room' | 'community_session' | 'group_session' | 'team_meeting';
  studyRoomType?: 'silent' | 'group' | 'discussion' | 'subject' | 'exam_prep' | null;
  transportMode?: 'webrtc' | 'jitsi';
  waitingRoomEnabled?: boolean;
  timezone?: string;
  isInstant?: boolean;
  communityId?: any;
  studyGroupId?: any;
  teamId?: any;
  sharedNotes?: string;
  sharedTimer?: {
    durationSeconds: number;
    remainingSeconds: number;
    isRunning: boolean;
    startedAt?: string | null;
    label?: string;
  };
  room_settings?: Record<string, any>;
  is_paid?: boolean;
  price?: number;
  is_featured?: boolean;
  rating_avg?: number;
  rating_count?: number;
  language?: string;
  external_video_url?: string | null;
  recording_url?: string | null;
  parent_series_id?: string;
  series_index?: number;
  series_total?: number;
  tags?: string[];
  prerequisites?: string;
  co_hosts?: string[];
}

export interface ParticipantRow {
  classroom_id: string;
  user_id: string;
  role: string;
  status: string;
  reminders_opt_in?: boolean;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const getAuthHeaders = (withJson = false): Record<string, string> => {
  const headers: Record<string, string> = {};
  if (withJson) headers['Content-Type'] = 'application/json';
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
  if (token && token !== 'null' && token !== 'undefined') {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

export const useVirtualClassroom = () => {
  const { user } = useAuth();
  const [classrooms, setClassrooms] = useState<ClassroomRow[]>([]);
  const [joined, setJoined] = useState<Record<string, ParticipantRow>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const limit = 12;
  const pageRef = useRef(1);
  const joinedRef = useRef<Record<string, ParticipantRow>>({});

  const fetchAll = useCallback(async (isLoadMore = false, query = '', subject = 'All', tab = '', sessionCategory = '') => {
    const currentPage = isLoadMore ? pageRef.current + 1 : 1;
    if (!isLoadMore) setLoading(true);
    setError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        const cached = localStorage.getItem("virtual_classrooms_cache");
        if (cached) {
          const { classrooms: cachedClasses, joined: cachedJoined } = JSON.parse(cached);
          setClassrooms(cachedClasses);
          setJoined(cachedJoined);
          joinedRef.current = cachedJoined;
        }
      } catch (e) {
        console.error("Failed to load cached classrooms", e);
      }
      setLoading(false);
      return;
    }

    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(limit),
        subject: subject || 'All',
      });
      if (query) params.set('q', query);
      if (tab) params.set('tab', tab);
      if (sessionCategory) params.set('sessionCategory', sessionCategory);

      const res = await fetch(
        `${API_URL}/api/classrooms?${params.toString()}`,
        { headers: getAuthHeaders(), credentials: 'include' }
      );
      if (!res.ok) throw new Error('Failed to fetch classrooms');
      let data = await res.json();

      data = data.map((c: any) => ({ ...c, id: c._id }));
      setHasMore(data.length === limit);

      const joinedMap: Record<string, ParticipantRow> = isLoadMore ? { ...joinedRef.current } : {};

      if (user) {
        const pRes = await fetch(`${API_URL}/api/classrooms/my-participation`, {
          headers: getAuthHeaders(),
          credentials: 'include'
        });
        if (pRes.ok) {
          const participations = await pRes.json();
          participations.forEach((x: any) => {
            joinedMap[x.classroom_id] = x;
          });
        }
      }

      setClassrooms(prev => isLoadMore ? [...prev, ...data] : data);
      joinedRef.current = joinedMap;
      setJoined(joinedMap);
      pageRef.current = currentPage;
      setPage(currentPage);
      
      // Update cache
      if (!isLoadMore) {
        localStorage.setItem("virtual_classrooms_cache", JSON.stringify({
          classrooms: data,
          joined: joinedMap
        }));
      }
    } catch {
      setError("Backend classroom service is currently unreachable. Start the server or retry.");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const loadMore = (query = '', subject = 'All', tab = '', sessionCategory = '') => {
    if (!loading && hasMore) {
      fetchAll(true, query, subject, tab, sessionCategory);
    }
  };

  useEffect(() => {
    const handleOnline = () => { setIsOffline(false); fetchAll(); };
    const handleOffline = () => setIsOffline(true);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }
    fetchAll();
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }, [fetchAll]);

  const join = async (id: string, joinSeriesOrOpts: boolean | { joinSeries?: boolean; joinCode?: string } = false) => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    const joinSeries = typeof joinSeriesOrOpts === 'boolean' ? joinSeriesOrOpts : Boolean(joinSeriesOrOpts?.joinSeries);
    const joinCode = typeof joinSeriesOrOpts === 'object' ? joinSeriesOrOpts?.joinCode : undefined;

    setJoined(prev => ({
      ...prev,
      [id]: { classroom_id: id, user_id: user.id, role: 'participant', status: 'registered' }
    }));
    setClassrooms(prev => prev.map(c => c.id === id ? { ...c, participant_count: c.participant_count + 1 } : c));

    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/join${joinSeries ? '?join_series=true' : ''}`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(joinCode ? { join_code: joinCode } : {})
      });
      const data = await res.json();
      if (!res.ok) {
        fetchAll();
        throw new Error(data.message || 'Failed to join');
      }
      toast({ title: data.message });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const leave = async (id: string) => {
    if (!user) return;

    setJoined(prev => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setClassrooms(prev => prev.map(c => c.id === id ? { ...c, participant_count: Math.max(0, c.participant_count - 1) } : c));

    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/leave`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) {
        fetchAll();
        throw new Error('Failed to leave');
      }
      toast({ title: "Left classroom" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const create = async (payload: Partial<ClassroomRow> & { timerMinutes?: number }) => {
    if (!user) {
      toast({ title: "Sign in required", variant: "destructive" });
      return null;
    }
    try {
      const { is_paid: _paid, price: _price, ...safePayload } = payload as any;
      const res = await fetch(`${API_URL}/api/classrooms`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(safePayload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Failed to create');
      }
      const created = await res.json();
      toast({ title: payload.sessionCategory === 'study_room' ? "Study room created" : payload.isInstant ? "Instant classroom live" : "Classroom scheduled" });
      fetchAll();
      return { ...created, id: created._id || created.id };
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
      return null;
    }
  };

  const joinByCode = async (code: string) => {
    if (!user) {
      toast({ title: "Sign in required", variant: "destructive" });
      return null;
    }
    try {
      const res = await fetch(`${API_URL}/api/classrooms/join-by-code`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ code: code.trim().toUpperCase() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Invalid join code');
      toast({
        title: data.status === 'waiting_admission' ? 'Entered waiting room' : 'Joined session',
        description: data.classroom?.title || ''
      });
      fetchAll();
      return data;
    } catch (err: any) {
      toast({ title: "Unable to join by code", description: err.message, variant: "destructive" });
      return null;
    }
  };

  const endSession = async (id: string) => {
    if (!user) return false;
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/end`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to end session');
      toast({ title: 'Session ended' });
      fetchAll();
      return true;
    } catch (err: any) {
      toast({ title: 'Failed', description: err.message, variant: 'destructive' });
      return false;
    }
  };

  const remove = async (id: string) => {
    if (!user) return;
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to delete');
      toast({ title: "Classroom cancelled" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const editClassroom = async (id: string, updates: Partial<ClassroomRow>) => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(updates)
      });
      if (!res.ok) throw new Error('Failed to update classroom');
      toast({ title: "Classroom updated" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const cancelClassroom = async (id: string) => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/cancel`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to cancel classroom');
      toast({ title: "Classroom cancelled" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const toggleReminder = async (id: string) => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/reminders`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to toggle reminders');
      const data = await res.json();
      toast({ title: data.reminders_opt_in ? "Reminders enabled" : "Reminders disabled" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const addRecording = async (id: string, url: string) => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/recording`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ recording_url: url })
      });
      if (!res.ok) throw new Error('Failed to add recording');
      toast({ title: "Recording added" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const submitRating = async (id: string, rating: number, feedback: string, technical_issue: boolean = false, technical_issue_details: string = '') => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/rating`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ rating, feedback, technical_issue, technical_issue_details })
      });
      if (!res.ok) throw new Error('Failed to submit rating');
      toast({ title: "Rating submitted" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const downloadCertificate = async (id: string) => {
    if (!user) return toast({ title: "Sign in required", variant: "destructive" });
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/certificate`, {
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to generate certificate');

      const certText = [
        'STUDENTHUB CERTIFICATE OF PARTICIPATION',
        '========================================',
        `Certificate ID : ${data.certificate_id}`,
        `Course         : ${data.course_title}`,
        `Participant    : ${data.student_name}`,
        `Instructor     : ${data.host_name}`,
        `Issued Date    : ${new Date(data.issued_at).toLocaleDateString()}`,
      ].join('\n');
      const blob = new Blob([certText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${String(data.course_title || 'classroom').replace(/[^a-zA-Z0-9_-]+/g, '_')}_certificate.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast({ title: "Certificate Ready", description: `Certificate for ${data.course_title} downloaded!` });
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const createPoll = async (id: string, question: string, options: string[]) => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/polls`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ question, options })
      });
      if (!res.ok) throw new Error('Failed to create poll');
      toast({ title: "Poll created" });
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const votePoll = async (id: string, pollId: string, optionId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/polls/${pollId}/vote`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ optionId })
      });
      if (!res.ok) throw new Error('Failed to vote');
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const fetchHistory = async () => {
    if (!user) return [];
    try {
      const res = await fetch(`${API_URL}/api/classrooms/history`, {
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to fetch history');
      const data = await res.json();
      if (!Array.isArray(data)) return [];
      return data.map((entry: any) => {
        const cls = entry?.classroom || entry;
        return {
          ...cls,
          id: cls?._id || cls?.id,
          participation: entry?.participation || null
        };
      }).filter((cls: any) => cls?.id);
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
      return [];
    }
  };

  const addMaterial = async (id: string, title: string, url: string) => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/materials`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ title, url })
      });
      if (!res.ok) throw new Error('Failed to add material');
      toast({ title: "Material added" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  const addAnnouncement = async (id: string, message: string) => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${id}/announcements`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ message })
      });
      if (!res.ok) throw new Error('Failed to add announcement');
      toast({ title: "Announcement added" });
      fetchAll();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  return { 
    classrooms, joined, loading, error, status: (isOffline ? 'offline' : 'live') as SyncStatus, isOffline,
    join, joinByCode, leave, create, endSession, remove, refetch: fetchAll, loadMore, hasMore,
    editClassroom, cancelClassroom, toggleReminder, addRecording, submitRating,
    downloadCertificate, createPoll, votePoll, fetchHistory, addMaterial, addAnnouncement
  };
};
