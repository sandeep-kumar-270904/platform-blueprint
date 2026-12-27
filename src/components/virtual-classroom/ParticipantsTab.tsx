import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "@/hooks/use-toast";
import {
  Hand,
  MicOff,
  Shield,
  UserCheck,
  UserX,
  UserPlus,
  Loader2,
  Check,
  X,
} from "lucide-react";
import type { Socket } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const getHeaders = (json = false): Record<string, string> => {
  const h: Record<string, string> = {};
  if (json) h["Content-Type"] = "application/json";
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  if (token && token !== "null" && token !== "undefined") h["Authorization"] = `Bearer ${token}`;
  return h;
};

interface ParticipantItem {
  _id: string;
  userId: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  role: string;
  status: string;
  handRaised: boolean;
  isMutedByHost: boolean;
}

interface ParticipantsTabProps {
  classroomId: string;
  isHost: boolean;
  socket: Socket | null;
}

function normalizeParticipant(raw: any): ParticipantItem {
  const u = raw?.user_id && typeof raw.user_id === "object" ? raw.user_id : null;
  const uid = String(raw?.userId || u?._id || raw?.user_id || raw?._id || "");
  const name = String(raw?.name || u?.full_name || u?.username || raw?.username || "Participant").trim() || "Participant";
  return {
    _id: String(raw?._id || uid || name),
    userId: uid,
    name,
    username: raw?.username || u?.username,
    avatarUrl: raw?.avatarUrl || u?.avatar_url,
    role: raw?.role || "participant",
    status: raw?.status || "attending",
    handRaised: Boolean(raw?.handRaised ?? raw?.hand_raised),
    isMutedByHost: Boolean(raw?.isMutedByHost ?? raw?.is_muted_by_host),
  };
}

export const ParticipantsTab: React.FC<ParticipantsTabProps> = ({ classroomId, isHost, socket }) => {
  const [participants, setParticipants] = useState<ParticipantItem[]>([]);
  const [waitingQueue, setWaitingQueue] = useState<ParticipantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [connections, setConnections] = useState<any[]>([]);
  const [showInviteBox, setShowInviteBox] = useState(false);

  const loadParticipants = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/participants`, {
        headers: getHeaders(),
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      setParticipants(
        Array.isArray(data.participants) ? data.participants.map(normalizeParticipant) : []
      );
      const rawWaiting = Array.isArray(data.waitingRoom)
        ? data.waitingRoom
        : Array.isArray(data.waitingAdmission)
        ? data.waitingAdmission
        : [];
      setWaitingQueue(rawWaiting.map(normalizeParticipant));
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, [classroomId]);

  useEffect(() => {
    loadParticipants();
  }, [loadParticipants]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadParticipants();
    socket.on("session:participant-joined", refresh);
    socket.on("session:participant-left", refresh);
    socket.on("session:participant-updated", refresh);
    socket.on("session:join-requested", refresh);
    socket.on("session:hand-updated", refresh);
    return () => {
      socket.off("session:participant-joined", refresh);
      socket.off("session:participant-left", refresh);
      socket.off("session:participant-updated", refresh);
      socket.off("session:join-requested", refresh);
      socket.off("session:hand-updated", refresh);
    };
  }, [socket, loadParticipants]);

  const handleAdmission = async (userId: string, decision: "admit" | "reject") => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/admission/${userId}`, {
        method: "POST",
        headers: getHeaders(true),
        credentials: "include",
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) throw new Error("Failed to update admission");
      toast({ title: decision === "admit" ? "Participant admitted" : "Request declined" });
      loadParticipants();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleManage = async (userId: string, action: "mute" | "unmute" | "remove" | "promote" | "demote") => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/participants/${userId}/manage`, {
        method: "POST",
        headers: getHeaders(true),
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Action failed");
      }
      toast({ title: `Participant ${action} applied` });
      loadParticipants();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const openInviteConnections = async () => {
    setShowInviteBox((v) => !v);
    if (connections.length === 0) {
      try {
        const res = await fetch(`${API_URL}/api/connections`, {
          headers: getHeaders(),
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          setConnections(Array.isArray(data.connections) ? data.connections : []);
        }
      } catch {
        // Ignore
      }
    }
  };

  const invitePeer = async (targetUserId: string, displayName: string) => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/invites`, {
        method: "POST",
        headers: getHeaders(true),
        credentials: "include",
        body: JSON.stringify({ targetUserId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Invite failed");
      }
      toast({ title: "Invite sent", description: `${displayName} has been invited to this room.` });
    } catch (err: any) {
      toast({ title: "Invite error", description: err.message, variant: "destructive" });
    }
  };

  const sortedParticipants = [...participants].sort((a, b) => {
    if (a.handRaised && !b.handRaised) return -1;
    if (!a.handRaised && b.handRaised) return 1;
    if (a.role === "host" && b.role !== "host") return -1;
    if (a.role !== "host" && b.role === "host") return 1;
    return (a.name || "Participant").localeCompare(b.name || "Participant");
  });

  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center text-muted-foreground text-sm">
        <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading participant roster...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          In Session ({sortedParticipants.length})
        </span>
        {isHost && (
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={openInviteConnections}>
            <UserPlus className="h-3.5 w-3.5 mr-1" /> Invite Peer
          </Button>
        )}
      </div>

      {showInviteBox && isHost && (
        <div className="rounded-lg border bg-muted/40 p-2.5 space-y-2">
          <p className="text-xs font-medium">Invite Connected Peers</p>
          {connections.length === 0 ? (
            <p className="text-xs text-muted-foreground">No connections found to invite.</p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {connections.slice(0, 8).map((c: any) => {
                const peer = c.user || c;
                const pid = peer._id || peer.id;
                const name = peer.full_name || peer.username || "Student";
                return (
                  <div key={pid} className="flex items-center justify-between text-xs bg-background rounded p-1.5 border">
                    <span className="truncate font-medium">{name}</span>
                    <Button type="button" size="sm" className="h-6 text-[11px]" onClick={() => invitePeer(pid, name)}>
                      Invite
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {isHost && waitingQueue.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Waiting Room ({waitingQueue.length})
            </span>
          </div>
          {waitingQueue.map((w) => (
            <div key={w._id} className="flex items-center justify-between gap-2 bg-background rounded p-2 border">
              <span className="text-xs font-medium truncate">{w.name}</span>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-emerald-600 hover:bg-emerald-50"
                  onClick={() => handleAdmission(w.userId, "admit")}
                  title="Admit"
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive hover:bg-destructive/10"
                  onClick={() => handleAdmission(w.userId, "reject")}
                  title="Decline"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        {sortedParticipants.map((p) => (
          <div key={p._id} className="flex items-center justify-between gap-2 p-2 rounded-lg border bg-card">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar className="h-8 w-8">
                <AvatarImage src={p.avatarUrl} alt={p.name} />
                <AvatarFallback className="text-xs">{(p.name || p.username || "P").slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-medium truncate">{p.name}</span>
                  {p.role === "host" && (
                    <Badge variant="secondary" className="text-[10px] h-4 px-1.5">Host</Badge>
                  )}
                  {p.role === "moderator" && (
                    <Badge variant="outline" className="text-[10px] h-4 px-1.5">Mod</Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  {p.handRaised && (
                    <span className="inline-flex items-center gap-0.5 text-amber-600 font-medium">
                      <Hand className="h-3 w-3" /> Hand Raised
                    </span>
                  )}
                  {p.isMutedByHost && (
                    <span className="inline-flex items-center gap-0.5 text-rose-500">
                      <MicOff className="h-3 w-3" /> Muted by Host
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isHost && p.role !== "host" && (
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title={p.isMutedByHost ? "Unmute participant" : "Mute participant"}
                  onClick={() => handleManage(p.userId, p.isMutedByHost ? "unmute" : "mute")}
                >
                  <MicOff className={`h-3.5 w-3.5 ${p.isMutedByHost ? "text-rose-500" : "text-muted-foreground"}`} />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title={p.role === "moderator" ? "Demote to participant" : "Promote to co-host/moderator"}
                  onClick={() => handleManage(p.userId, p.role === "moderator" ? "demote" : "promote")}
                >
                  {p.role === "moderator" ? (
                    <UserCheck className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive hover:bg-destructive/10"
                  title="Remove participant from room"
                  onClick={() => handleManage(p.userId, "remove")}
                >
                  <UserX className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
