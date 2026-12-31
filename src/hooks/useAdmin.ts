import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export interface AdminNote {
  id: string;
  title: string;
  subject: string;
  category: string | null;
  rating: number;
  views: number;
  downloads: number;
  report_count: number;
  created_at: string;
  user_id: string;
  profile?: { username: string | null; full_name: string | null };
  quality_score?: number;
}

export interface AdminComment {
  id: string;
  content: string;
  note_id: string;
  user_id: string;
  upvotes: number;
  downvotes: number;
  is_reported: boolean;
  is_helpful: boolean;
  created_at: string;
  profile?: { username: string | null; full_name: string | null };
  note_title?: string;
}

export interface AdminReport {
  id: string;
  content_type: string;
  content_id: string;
  reported_by: string;
  reason: string;
  status: string;
  admin_note: string | null;
  created_at: string;
  reporter_profile?: { username: string | null; full_name: string | null };
}

export interface AdminUser {
  id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  notes_count: number;
  avg_rating: number;
}

export const useAdmin = () => {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [governanceRole, setGovernanceRole] = useState<string>("student");
  const [governanceLabel, setGovernanceLabel] = useState<string>("Student");
  const [roleRank, setRoleRank] = useState<number>(0);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<AdminNote[]>([]);
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState({ totalNotes: 0, totalUsers: 0, pendingReports: 0, flaggedNotes: 0 });

  const getAuthHeaders = (withJson = false): Record<string, string> => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
    return {
      ...(withJson ? { 'Content-Type': 'application/json' } : {}),
      ...(token && token !== 'null' && token !== 'undefined' ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const checkAdmin = useCallback(async () => {
    if (!user) {
      setIsAdmin(false);
      setGovernanceRole("student");
      setGovernanceLabel("Student");
      setRoleRank(0);
      setPermissions([]);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/admin/check`, {
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setIsAdmin(Boolean(data.isAdmin));
        setGovernanceRole(data.governanceRole || (data.isAdmin ? "platform_admin" : "student"));
        setGovernanceLabel(data.governanceLabel || (data.isAdmin ? "Platform Admin" : "Student"));
        setRoleRank(typeof data.roleRank === "number" ? data.roleRank : data.isAdmin ? 80 : 0);
        setPermissions(Array.isArray(data.permissions) ? data.permissions : []);
      } else {
        setIsAdmin(false);
        setPermissions([]);
      }
    } catch {
      setIsAdmin(false);
      setPermissions([]);
    }
    setLoading(false);
  }, [user]);

  const hasPermission = useCallback(
    (perm: string) => {
      if (!isAdmin) return false;
      if (governanceRole === "super_admin") return true;
      return permissions.includes(perm);
    },
    [isAdmin, governanceRole, permissions]
  );

  const loadDashboard = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await fetch(`${API_URL}/api/admin/dashboard`, {
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setNotes(data.notes);
        setComments(data.comments);
        setReports(data.reports);
        setUsers(data.users);
        setStats(data.stats);
      }
    } catch (err) {
      console.error('Failed to load admin dashboard', err);
    }
  }, [isAdmin]);

  useEffect(() => { checkAdmin(); }, [checkAdmin]);
  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const deleteNote = async (noteId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/notes/${noteId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) throw new Error();
      toast.success("Note deleted");
      loadDashboard();
    } catch {
      toast.error("Failed to delete note");
    }
  };

  const deleteComment = async (commentId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/comments/${commentId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) throw new Error();
      toast.success("Comment deleted");
      loadDashboard();
    } catch {
      toast.error("Failed to delete comment");
    }
  };

  const updateReportStatus = async (reportId: string, status: string, adminNote?: string) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/reports/${reportId}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ status, admin_note: adminNote })
      });
      if (!res.ok) throw new Error();
      toast.success(`Report ${status}`);
      loadDashboard();
    } catch {
      toast.error("Failed to update report");
    }
  };

  const deleteReportedContent = async (report: AdminReport) => {
    if (report.content_type === "note") {
      await deleteNote(report.content_id);
    } else {
      await deleteComment(report.content_id);
    }
    await updateReportStatus(report.id, "reviewed", "Content deleted by admin");
  };

  return {
    isAdmin,
    governanceRole,
    governanceLabel,
    roleRank,
    permissions,
    hasPermission,
    loading,
    notes,
    comments,
    reports,
    users,
    stats,
    deleteNote,
    deleteComment,
    updateReportStatus,
    deleteReportedContent,
    refresh: loadDashboard,
  };
};
