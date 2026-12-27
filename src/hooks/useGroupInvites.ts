import { toast } from "sonner";

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const redeemInvite = async (token: string): Promise<{
  ok: boolean;
  type?: 'study_group' | 'platform_friend' | 'community' | 'classroom' | 'event';
  groupId?: string | null;
  community?: { _id?: string; name?: string; slug?: string } | null;
  classroomId?: string | null;
  classroom?: { _id?: string; title?: string; sessionCategory?: string } | null;
  eventId?: string | null;
  event?: { _id?: string; title?: string; startDate?: string; startTime?: string; venue?: string; isVirtual?: boolean } | null;
  redirectTo?: string;
  inviter?: any;
  connectionStatus?: string;
  message?: string;
} | null> => {
  try {
    const authToken = localStorage.getItem('token') || localStorage.getItem('accessToken');
    const res = await fetch(`${API_URL}/api/invites/token/${token}/accept`, {
      method: 'POST',
      headers: {
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        'Content-Type': 'application/json'
      },
      credentials: 'include'
    });

    const data = await res.json();
    if (res.ok) {
      toast.success(data.message || "Invitation accepted!");
      return { ok: true, ...data };
    } else {
      toast.error(data.message || "Failed to accept invite.");
      return null;
    }
  } catch (err) {
    console.error("Error accepting invite:", err);
    toast.error("Network error while accepting invitation.");
    return null;
  }
};
