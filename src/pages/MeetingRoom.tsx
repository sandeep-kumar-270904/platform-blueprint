import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { JitsiMeeting } from "@jitsi/react-sdk";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Loader2,
  AlertTriangle,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Hand,
  Smile,
  PenTool,
  Users,
  MessageSquare,
  PhoneOff,
  Timer as TimerIcon,
  Play,
  Pause,
  RotateCcw,
  Copy,
  Maximize2,
  Minimize2,
  Wifi,
  Shield,
  GripVertical,
  GripHorizontal,
  Expand,
  Shrink,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { MeetingSidebar } from "@/components/virtual-classroom/MeetingSidebar";
import { PreJoinLobby } from "@/components/virtual-classroom/PreJoinLobby";
import { WhiteboardStage } from "@/components/virtual-classroom/WhiteboardStage";
import { useWebRTCRoom, type PreJoinMediaConfig, type RemotePeerMedia } from "@/hooks/useWebRTCRoom";
import { io, Socket } from "socket.io-client";
import { API_ORIGIN } from "@/lib/api";
import { safeHref } from "@/lib/safeUrl";

const API_URL = API_ORIGIN;
const JITSI_DOMAIN = import.meta.env.VITE_JITSI_DOMAIN || "meet.jit.si";
const REACTIONS = ["👍", "👏", "🎉", "❤️", "🔥", "❓"];

interface VideoTileProps {
  stream: MediaStream | null;
  name: string;
  avatarUrl?: string;
  muted: boolean;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing?: boolean;
  handRaised?: boolean;
  isHostBadge?: boolean;
  isLocal?: boolean;
  speaking?: boolean;
  expanded?: boolean;
}

const StreamTile: React.FC<VideoTileProps> = ({
  stream,
  name,
  avatarUrl,
  muted,
  micEnabled,
  camEnabled,
  screenSharing,
  handRaised,
  isHostBadge,
  isLocal,
  speaking,
  expanded,
}) => {
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoElRef.current) {
      videoElRef.current.srcObject = stream;
    }
  }, [stream]);

  const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0 && (camEnabled || screenSharing));

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-slate-900 border transition-all flex items-center justify-center ${
        expanded ? "w-full h-full min-h-[260px]" : "aspect-video"
      } ${
        speaking ? "border-emerald-400 ring-2 ring-emerald-400/40" : "border-slate-800"
      }`}
    >
      {hasVideo ? (
        <video
          ref={videoElRef}
          autoPlay
          muted={muted}
          playsInline
          className={`w-full h-full ${screenSharing ? "object-contain bg-black" : "object-cover"} ${
            isLocal && !screenSharing ? "scale-x-[-1]" : ""
          }`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
          <Avatar className="h-16 w-16 border border-slate-700">
            <AvatarImage src={avatarUrl} alt={name} />
            <AvatarFallback className="bg-slate-800 text-slate-200 font-semibold">
              {(name || "P").slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <p className="text-sm font-medium text-slate-200">{name}</p>
        </div>
      )}

      {/* hidden audio element for remote audio-only streams */}
      {!hasVideo && stream && !muted && (
        <audio
          autoPlay
          ref={(el) => {
            if (el && el.srcObject !== stream) el.srcObject = stream;
          }}
        />
      )}

      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
        {handRaised && (
          <Badge className="bg-amber-500 text-slate-950 font-semibold text-xs shadow">
            <Hand className="h-3 w-3 mr-1" /> Hand
          </Badge>
        )}
        {screenSharing && (
          <Badge className="bg-blue-600 text-white text-xs shadow">Screen</Badge>
        )}
      </div>

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <div className="bg-slate-950/75 backdrop-blur-md text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5 border border-white/10 truncate max-w-[75%]">
          <span className="truncate font-medium">
            {name}
            {isLocal ? " (You)" : ""}
          </span>
          {isHostBadge && <span className="text-[10px] text-primary font-semibold">• Host</span>}
        </div>
        <div
          className={`h-7 w-7 rounded-full flex items-center justify-center border ${
            micEnabled
              ? "bg-slate-950/75 border-white/15 text-emerald-400"
              : "bg-rose-600/90 border-rose-500 text-white"
          }`}
        >
          {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
        </div>
      </div>
    </div>
  );
};

const MeetingRoom = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const query = new URLSearchParams(window.location.search);
  const isSandbox = query.get("sandbox") === "true";
  const { user, loading: authLoading } = useAuth();

  const [classroom, setClassroom] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [inLiveRoom, setInLiveRoom] = useState(false);
  const [waitingRoomStatus, setWaitingRoomStatus] = useState<"idle" | "waiting_admission" | "rejected">("idle");
  const [preJoinConfig, setPreJoinConfig] = useState<PreJoinMediaConfig | undefined>(undefined);

  const [duplicateConnection, setDuplicateConnection] = useState(false);
  const [jitsiApi, setJitsiApi] = useState<any>(null);
  const jitsiApiRef = useRef<any>(null);
  const [focusMode, setFocusMode] = useState(() => localStorage.getItem("focusMode") === "true");
  const [stageExpanded, setStageExpanded] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem("sh_classroom_sidebar_width"));
    return Number.isFinite(saved) && saved >= 280 && saved <= 760 ? saved : 360;
  });
  const [mobileSidebarVh, setMobileSidebarVh] = useState<number>(() => {
    const saved = Number(localStorage.getItem("sh_classroom_sidebar_vh"));
    return Number.isFinite(saved) && saved >= 25 && saved <= 78 ? saved : 44;
  });
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [sidebarTab, setSidebarTab] = useState("chat");
  const [stageMode, setStageMode] = useState<"video" | "whiteboard">("video");
  const [handRaised, setHandRaised] = useState(false);
  const [reactionMenuOpen, setReactionMenuOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<Array<{ id: string; emoji: string; name: string }>>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [timerDisplay, setTimerDisplay] = useState<number>(0);

  useEffect(() => {
    localStorage.setItem("focusMode", focusMode.toString());
  }, [focusMode]);

  useEffect(() => {
    localStorage.setItem("sh_classroom_sidebar_width", String(sidebarWidth));
  }, [sidebarWidth]);

  useEffect(() => {
    localStorage.setItem("sh_classroom_sidebar_vh", String(mobileSidebarVh));
  }, [mobileSidebarVh]);

  const startDesktopResize = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const onMove = (ev: MouseEvent | TouchEvent) => {
      const clientX = "touches" in ev ? ev.touches[0]?.clientX : ev.clientX;
      if (typeof clientX !== "number") return;
      const containerRect = containerRef.current?.getBoundingClientRect();
      const rightEdge = containerRect ? containerRect.right : window.innerWidth;
      const totalWidth = containerRect ? containerRect.width : window.innerWidth;
      const maxSidebar = Math.max(420, Math.floor(totalWidth * 0.65));
      const next = Math.round(Math.min(maxSidebar, Math.max(280, rightEdge - clientX)));
      setSidebarWidth(next);
    };
    const onEnd = () => {
      setIsResizing(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onEnd);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
  };

  const startMobileResize = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const onMove = (ev: MouseEvent | TouchEvent) => {
      const clientY = "touches" in ev ? ev.touches[0]?.clientY : ev.clientY;
      if (typeof clientY !== "number") return;
      const vh = window.innerHeight || 800;
      const pct = Math.round(Math.min(78, Math.max(25, ((vh - clientY) / vh) * 100)));
      setMobileSidebarVh(pct);
    };
    const onEnd = () => {
      setIsResizing(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onEnd);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
  };

  const loadClassroom = useCallback(async () => {
    if (!id) return;
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_URL}/api/classrooms/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Classroom not found or access denied");
      }
      const data = await res.json();
      setClassroom(data);
      if (data?.myParticipation?.status === "waiting_admission") {
        setWaitingRoomStatus("waiting_admission");
      } else if (data?.myParticipation?.status === "rejected") {
        setWaitingRoomStatus("rejected");
      }
    } catch (err: any) {
      toast({ title: "Unable to enter classroom", description: err.message, variant: "destructive" });
      navigate("/classrooms");
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      toast({ title: "Sign in required", description: "Please sign in to enter the classroom.", variant: "destructive" });
      navigate(`/auth?redirect=/classroom/${id}`);
      return;
    }
    loadClassroom();
  }, [id, user, authLoading, navigate, loadClassroom]);

  const resolvedHostId = typeof classroom?.host_id === "string" ? classroom.host_id : classroom?.host_id?._id;
  const isHost = Boolean(
    resolvedHostId && user?.id && (resolvedHostId === user.id || (classroom?.co_hosts || []).includes(user.id))
  );
  const roomSettings = classroom?.room_settings || {};

  // Dedicated personal notification listener while in Waiting Room so admission auto-enters immediately
  useEffect(() => {
    if (inLiveRoom || waitingRoomStatus !== "waiting_admission" || !user || !id) return;
    const token = localStorage.getItem("token");
    const waitSocket = io(API_URL, {
      auth: token ? { token } : undefined,
      withCredentials: true,
    });
    const onAdmitted = (payload: { classroomId: string }) => {
      if (payload.classroomId === id) {
        toast({ title: "Admitted to room!", description: "The host has admitted you into the session." });
        setWaitingRoomStatus("idle");
        setInLiveRoom(true);
      }
    };
    const onRejected = (payload: { classroomId: string }) => {
      if (payload.classroomId === id) {
        toast({ title: "Entry declined", description: "The host declined your request to join.", variant: "destructive" });
        navigate("/classrooms");
      }
    };
    waitSocket.on("session:participant-admitted", onAdmitted);
    waitSocket.on("session:participant-rejected", onRejected);
    return () => {
      waitSocket.off("session:participant-admitted", onAdmitted);
      waitSocket.off("session:participant-rejected", onRejected);
      waitSocket.disconnect();
    };
  }, [inLiveRoom, waitingRoomStatus, user, id, navigate]);

  const useNativeWebRTC = inLiveRoom && classroom?.transportMode !== "jitsi" && !isSandbox && !duplicateConnection;

  const webrtc = useWebRTCRoom({
    classroomId: id || "",
    socket,
    enabled: useNativeWebRTC,
    initialConfig: preJoinConfig,
    allowMic: isHost || roomSettings.allow_mic !== false,
    allowCamera: isHost || roomSettings.allow_camera !== false,
    allowScreenShare: isHost || roomSettings.allow_screen_share !== false,
  });

  // Acquire initial pre-join chosen local media tracks once entered into live WebRTC room
  useEffect(() => {
    if (!useNativeWebRTC || !preJoinConfig) return;
    if (preJoinConfig.micEnabled || preJoinConfig.camEnabled) {
      webrtc.acquireLocalMedia({
        audio: preJoinConfig.micEnabled,
        video: preJoinConfig.camEnabled,
        audioId: preJoinConfig.audioInputId,
        videoId: preJoinConfig.videoInputId,
      });
    }
    // Only on initial entry transition
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useNativeWebRTC]);

  // Connect live classroom socket
  useEffect(() => {
    if (!inLiveRoom || duplicateConnection || !id || !classroom || isSandbox) return;

    const token = localStorage.getItem("token");
    const newSocket = io(API_URL, {
      auth: token ? { token } : undefined,
      withCredentials: true,
    });
    setSocket(newSocket);

    newSocket.emit("join_classroom", id);
    newSocket.emit("participant_joined", { classroomId: id });

    fetch(`${API_URL}/api/classrooms/${id}/attend`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    }).catch(() => {});

    const onAlreadyConnected = () => setDuplicateConnection(true);
    const onSocketError = (err: any) => {
      if (err?.message) {
        toast({ title: "Classroom Connection", description: err.message, variant: "destructive" });
      }
    };
    const onSessionEnded = (payload: { classroomId: string }) => {
      if (!payload || payload.classroomId === id) {
        toast({ title: "Session ended", description: "Redirecting to post-session recap and shared notes." });
        navigate(`/classroom/${id}/recap`);
      }
    };
    const onRemoved = (payload: { classroomId: string }) => {
      if (payload?.classroomId === id) {
        toast({ title: "Removed by host", description: "You have been removed from this session.", variant: "destructive" });
        navigate("/classrooms");
      }
    };
    const onParticipantUpdated = (payload: { classroomId: string; userId: string; is_muted_by_host?: boolean; action?: string }) => {
      if (payload?.classroomId === id && payload.userId === user?.id) {
        if (payload.is_muted_by_host || payload.action === "mute") {
          webrtc.forceMuteByHost();
          toast({ title: "Muted by host" });
        }
      }
    };
    const onSettingsUpdated = (newSettings: any) => {
      setClassroom((prev: any) => (prev ? { ...prev, room_settings: { ...(prev.room_settings || {}), ...newSettings } } : prev));
      if (newSettings.mute_all && !isHost) {
        webrtc.forceMuteByHost();
      }
      try {
        const api = jitsiApiRef.current;
        if (api && newSettings.mute_all && isHost) api.executeCommand("muteEveryone");
        if (api && newSettings.is_locked !== undefined && isHost) api.executeCommand("toggleLobby", newSettings.is_locked);
      } catch {
        // Non-fatal
      }
    };
    const onReaction = (payload: { classroomId: string; id: string; emoji: string; name: string }) => {
      if (payload.classroomId !== id) return;
      setFloatingReactions((prev) => [...prev.slice(-6), { id: payload.id, emoji: payload.emoji, name: payload.name }]);
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== payload.id));
      }, 2600);
    };
    const onTimerUpdated = (payload: { classroomId: string; sharedTimer: any }) => {
      if (payload.classroomId !== id || !payload.sharedTimer) return;
      setClassroom((prev: any) => (prev ? { ...prev, sharedTimer: payload.sharedTimer } : prev));
    };

    newSocket.on("already_connected", onAlreadyConnected);
    newSocket.on("socket_error", onSocketError);
    newSocket.on("session_ended", onSessionEnded);
    newSocket.on("session:ended", onSessionEnded);
    newSocket.on("session:participant-removed", onRemoved);
    newSocket.on("session:participant-updated", onParticipantUpdated);
    newSocket.on("settings_updated", onSettingsUpdated);
    newSocket.on("session:settings-updated", onSettingsUpdated);
    newSocket.on("session:reaction", onReaction);
    newSocket.on("session:timer-updated", onTimerUpdated);

    return () => {
      newSocket.emit("participant_left", { classroomId: id });
      newSocket.emit("leave_classroom", id);
      newSocket.off("already_connected", onAlreadyConnected);
      newSocket.off("socket_error", onSocketError);
      newSocket.off("session_ended", onSessionEnded);
      newSocket.off("session:ended", onSessionEnded);
      newSocket.off("session:participant-removed", onRemoved);
      newSocket.off("session:participant-updated", onParticipantUpdated);
      newSocket.off("settings_updated", onSettingsUpdated);
      newSocket.off("session:settings-updated", onSettingsUpdated);
      newSocket.off("session:reaction", onReaction);
      newSocket.off("session:timer-updated", onTimerUpdated);
      newSocket.disconnect();
      setSocket(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, inLiveRoom, duplicateConnection, isSandbox, isHost, user?.id, navigate]);

  // Shared focus timer countdown ticker
  useEffect(() => {
    const timer = classroom?.sharedTimer;
    if (!timer) return;
    const computeRemaining = () => {
      if (!timer.isRunning || !timer.startedAt) return Number(timer.remainingSeconds ?? timer.durationSeconds ?? 1500);
      const elapsed = Math.floor((Date.now() - new Date(timer.startedAt).getTime()) / 1000);
      return Math.max(0, Number(timer.remainingSeconds ?? timer.durationSeconds ?? 1500) - elapsed);
    };
    setTimerDisplay(computeRemaining());
    if (!timer.isRunning) return;
    const iv = setInterval(() => setTimerDisplay(computeRemaining()), 1000);
    return () => clearInterval(iv);
  }, [classroom?.sharedTimer]);

  const handleJoinFromLobby = async (config: PreJoinMediaConfig) => {
    if (!id) return;
    setJoining(true);
    setPreJoinConfig(config);
    try {
      if (!isHost && (!classroom?.myParticipation || ["left", "rejected"].includes(classroom.myParticipation.status))) {
        const token = localStorage.getItem("token");
        const joinRes = await fetch(`${API_URL}/api/classrooms/${id}/join`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "include",
          body: JSON.stringify(classroom?.join_code ? { join_code: classroom.join_code } : {}),
        });
        const data = await joinRes.json().catch(() => ({}));
        if (!joinRes.ok) {
          throw new Error(data.message || "Unable to join room");
        }
        if (data.status === "waiting_admission") {
          setWaitingRoomStatus("waiting_admission");
          return;
        }
      }
      setInLiveRoom(true);
    } catch (err: any) {
      toast({ title: "Join blocked", description: err.message, variant: "destructive" });
    } finally {
      setJoining(false);
    }
  };

  const controlTimer = async (action: "start" | "pause" | "reset") => {
    if (!id) return;
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_URL}/api/classrooms/${id}/timer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("Timer action blocked");
      const data = await res.json();
      setClassroom((prev: any) => (prev ? { ...prev, sharedTimer: data.sharedTimer } : prev));
    } catch (err: any) {
      toast({ title: "Timer", description: err.message, variant: "destructive" });
    }
  };

  const toggleHandRaise = () => {
    const next = !handRaised;
    setHandRaised(next);
    socket?.emit("session:raise-hand", { classroomId: id, raised: next });
  };

  const sendReaction = (emoji: string) => {
    socket?.emit("session:reaction", { classroomId: id, emoji });
    setReactionMenuOpen(false);
  };

  const copyInviteCode = () => {
    const text = classroom?.join_code
      ? `Join "${classroom.title}" on StudentHub: ${window.location.origin}/classroom/${id} (Code: ${classroom.join_code})`
      : `${window.location.origin}/classroom/${id}`;
    navigator.clipboard?.writeText(text);
    toast({ title: "Invite details copied" });
  };

  const handleEndSession = async () => {
    if (!id || !isHost) return;
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_URL}/api/classrooms/${id}/end`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to end session");
      webrtc.stopLocalMedia();
      navigate(`/classroom/${id}/recap`);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleLeaveSession = () => {
    webrtc.stopLocalMedia();
    socket?.emit("leave_classroom", id);
    navigate("/classrooms");
  };

  const remoteScreenPeer: RemotePeerMedia | undefined = useMemo(
    () => webrtc.remotePeers.find((p) => p.screenSharing && p.stream),
    [webrtc.remotePeers]
  );

  if (loading || !classroom) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-white">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!inLiveRoom) {
    return (
      <PreJoinLobby
        classroom={classroom}
        isHost={isHost}
        onJoin={handleJoinFromLobby}
        onBack={() => navigate("/classrooms")}
        joining={joining}
        waitingRoomStatus={waitingRoomStatus}
      />
    );
  }

  const isWebinar = classroom.type === "webinar";
  const displayName = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Student";
  const userEmail = user?.email || "";
  const jitsiRoomName = `studynexus-${classroom.join_code || classroom._id}${isSandbox ? "-sandbox" : ""}`;
  const isStudyRoom = classroom.sessionCategory === "study_room";
  const canControlTimer = isHost || isStudyRoom;
  const mins = Math.floor(timerDisplay / 60).toString().padStart(2, "0");
  const secs = (timerDisplay % 60).toString().padStart(2, "0");

  return (
    <div
      ref={containerRef}
      className={`h-screen w-full flex flex-col lg:flex-row bg-slate-950 text-white relative overflow-hidden ${
        isResizing ? "select-none" : ""
      }`}
    >
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {/* Top Session Header */}
        <header className="h-14 px-4 border-b border-slate-800/80 bg-slate-950/90 flex items-center justify-between gap-3 shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 shrink-0">Live</Badge>
            <span className="font-semibold text-sm truncate">{classroom.title}</span>
            {classroom.join_code && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="hidden sm:inline-flex h-7 text-xs text-slate-300 hover:text-white hover:bg-slate-800 font-mono"
                onClick={copyInviteCode}
              >
                Code: {classroom.join_code} <Copy className="h-3 w-3 ml-1.5" />
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Shared Focus / Session Timer */}
            <div className="hidden md:flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-full px-3 py-1 text-xs">
              <TimerIcon className="h-3.5 w-3.5 text-primary" />
              <span className="font-mono font-semibold">{mins}:{secs}</span>
              {canControlTimer && (
                <>
                  <button
                    type="button"
                    onClick={() => controlTimer(classroom?.sharedTimer?.isRunning ? "pause" : "start")}
                    className="p-0.5 hover:text-primary"
                    title={classroom?.sharedTimer?.isRunning ? "Pause timer" : "Start timer"}
                  >
                    {classroom?.sharedTimer?.isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                  <button type="button" onClick={() => controlTimer("reset")} className="p-0.5 hover:text-primary" title="Reset timer">
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>

            {/* Stage Switcher: Video / Whiteboard */}
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5">
              <Button
                type="button"
                size="sm"
                variant={stageMode === "video" ? "secondary" : "ghost"}
                className="h-7 text-xs px-2.5"
                onClick={() => setStageMode("video")}
              >
                <Video className="h-3.5 w-3.5 mr-1" /> Stage
              </Button>
              <Button
                type="button"
                size="sm"
                variant={stageMode === "whiteboard" ? "secondary" : "ghost"}
                className="h-7 text-xs px-2.5"
                onClick={() => setStageMode("whiteboard")}
              >
                <PenTool className="h-3.5 w-3.5 mr-1" /> Whiteboard
              </Button>
            </div>

            <Badge
              variant="outline"
              className="hidden sm:inline-flex border-slate-800 text-slate-300 text-xs gap-1"
              title="Real-time connection status"
            >
              <Wifi className={`h-3 w-3 ${webrtc.networkQuality === "poor" || webrtc.networkQuality === "disconnected" ? "text-amber-400" : "text-emerald-400"}`} />
              {webrtc.networkQuality}
            </Badge>

            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-slate-300 hover:bg-slate-800"
              onClick={() => setStageExpanded((v) => !v)}
              title={stageExpanded ? "Restore compact video fit" : "Expand video to fill stage"}
            >
              {stageExpanded ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            </Button>

            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-slate-300 hover:bg-slate-800"
              onClick={() => setFocusMode((f) => !f)}
              title={focusMode ? "Show Session & Chat sidebar" : "Hide sidebar (Expand video fullscreen)"}
            >
              {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        {/* Main Center Stage */}
        <div className={`flex-1 min-h-0 relative flex flex-col ${stageExpanded ? "p-1 md:p-2" : "p-3 md:p-4"} ${isResizing ? "pointer-events-none" : ""}`}>
          {duplicateConnection ? (
            <div className="flex flex-col items-center justify-center flex-1 text-center p-6 space-y-4">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <h2 className="text-2xl font-bold">Already Connected Elsewhere</h2>
              <p className="text-slate-400 max-w-md text-sm">
                This account is already active in this classroom in another browser tab or window.
              </p>
              <Button variant="outline" onClick={() => navigate("/classrooms")}>Back to Classrooms</Button>
            </div>
          ) : stageMode === "whiteboard" ? (
            <WhiteboardStage
              classroomId={id!}
              socket={socket}
              isHost={isHost}
              canDraw={isHost || roomSettings.allow_whiteboard !== false}
            />
          ) : classroom.transportMode === "jitsi" ? (
            <div className="flex-1 rounded-2xl overflow-hidden border border-slate-800 relative">
              <JitsiMeeting
                domain={JITSI_DOMAIN}
                roomName={jitsiRoomName}
                configOverwrite={{
                  startWithAudioMuted: !preJoinConfig?.micEnabled,
                  startWithVideoMuted: !preJoinConfig?.camEnabled,
                  disableDeepLinking: true,
                }}
                userInfo={{ displayName, email: userEmail }}
                onApiReady={(externalApi) => {
                  setJitsiApi(externalApi);
                  jitsiApiRef.current = externalApi;
                }}
                getIFrameRef={(iframeRef) => {
                  iframeRef.style.height = "100%";
                  iframeRef.style.width = "100%";
                }}
              />
              <a
                href={safeHref(
                  classroom.external_video_url && /^https?:\/\//i.test(classroom.external_video_url)
                    ? classroom.external_video_url
                    : `https://${JITSI_DOMAIN}/${jitsiRoomName}`,
                  { allowRelative: false }
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute top-3 right-3 bg-slate-900/80 text-white text-xs px-3 py-1.5 rounded-full border border-slate-700"
              >
                Open Room Externally ↗
              </a>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto">
              {webrtc.permissionError && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-200 flex items-center justify-between gap-2 shrink-0">
                  <span>{webrtc.permissionError}</span>
                </div>
              )}

              {!webrtc.turnConfigured && webrtc.networkQuality === "poor" && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-200 flex items-center justify-between gap-2 shrink-0">
                  <span>
                    Direct P2P media connection is degraded and no TURN relay server is configured (VITE_ICE_SERVERS_JSON). Strict campus firewalls or symmetric NAT may block direct audio/video.
                  </span>
                </div>
              )}

              {/* Active Screen Share Stage if presenting locally or remotely */}
              {(webrtc.screenSharing && webrtc.screenStream) || remoteScreenPeer ? (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 flex-1 min-h-0">
                  <div className="lg:col-span-3 min-h-[260px]">
                    <StreamTile
                      stream={webrtc.screenSharing ? webrtc.screenStream : remoteScreenPeer?.stream || null}
                      name={webrtc.screenSharing ? `${displayName}'s Screen` : `${remoteScreenPeer?.name}'s Screen`}
                      muted={true}
                      micEnabled={true}
                      camEnabled={false}
                      screenSharing={true}
                      isLocal={webrtc.screenSharing}
                    />
                  </div>
                  <div className="flex lg:flex-col gap-3 overflow-auto">
                    <StreamTile
                      stream={webrtc.localStream}
                      name={displayName}
                      muted={true}
                      micEnabled={webrtc.micEnabled}
                      camEnabled={webrtc.camEnabled}
                      handRaised={handRaised}
                      isHostBadge={isHost}
                      isLocal={true}
                      speaking={webrtc.audioLevel > 22 && webrtc.micEnabled}
                    />
                    {webrtc.remotePeers.map((peer) => (
                      <StreamTile
                        key={peer.socketId}
                        stream={peer.stream}
                        name={peer.name}
                        avatarUrl={peer.avatarUrl}
                        muted={false}
                        micEnabled={peer.micEnabled}
                        camEnabled={peer.camEnabled}
                        handRaised={peer.handRaised}
                        isHostBadge={peer.isHost}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div
                  className={`grid gap-3 flex-1 ${
                    stageExpanded
                      ? "grid-cols-1 h-full content-stretch"
                      : webrtc.remotePeers.length === 0
                      ? "grid-cols-1 max-w-4xl w-full mx-auto content-center"
                      : webrtc.remotePeers.length === 1
                      ? "grid-cols-1 md:grid-cols-2 content-center"
                      : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 content-center"
                  }`}
                >
                  <StreamTile
                    stream={webrtc.localStream}
                    name={displayName}
                    muted={true}
                    micEnabled={webrtc.micEnabled}
                    camEnabled={webrtc.camEnabled}
                    handRaised={handRaised}
                    isHostBadge={isHost}
                    isLocal={true}
                    speaking={webrtc.audioLevel > 22 && webrtc.micEnabled}
                    expanded={stageExpanded}
                  />
                  {webrtc.remotePeers.map((peer) => (
                    <StreamTile
                      key={peer.socketId}
                      stream={peer.stream}
                      name={peer.name}
                      avatarUrl={peer.avatarUrl}
                      muted={false}
                      micEnabled={peer.micEnabled}
                      camEnabled={peer.camEnabled}
                      handRaised={peer.handRaised}
                      isHostBadge={peer.isHost}
                      expanded={stageExpanded}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Floating live reactions */}
          {floatingReactions.length > 0 && (
            <div className="pointer-events-none absolute bottom-6 left-6 flex flex-col gap-1.5 z-30">
              {floatingReactions.map((r) => (
                <div
                  key={r.id}
                  className="bg-slate-900/85 border border-slate-700 text-white px-3 py-1.5 rounded-full text-sm shadow-lg animate-bounce flex items-center gap-2"
                >
                  <span className="text-lg">{r.emoji}</span>
                  <span className="text-xs text-slate-300">{r.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Control Bar */}
        <footer className="h-18 py-2.5 px-4 border-t border-slate-800/90 bg-slate-950/95 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
            <Shield className="h-3.5 w-3.5 text-emerald-400" />
            <span>Free & Self-Hostable Session</span>
          </div>

          <div className="flex items-center gap-2 mx-auto">
            {classroom.transportMode !== "jitsi" && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant={webrtc.micEnabled ? "secondary" : "destructive"}
                  className="rounded-full h-11 w-11"
                  onClick={webrtc.toggleMic}
                  title={webrtc.micEnabled ? "Mute microphone" : "Unmute microphone"}
                >
                  {webrtc.micEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </Button>

                <Button
                  type="button"
                  size="icon"
                  variant={webrtc.camEnabled ? "secondary" : "destructive"}
                  className="rounded-full h-11 w-11"
                  onClick={webrtc.toggleCam}
                  title={webrtc.camEnabled ? "Turn off camera" : "Turn on camera"}
                >
                  {webrtc.camEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                </Button>

                <Button
                  type="button"
                  size="icon"
                  variant={webrtc.screenSharing ? "default" : "outline"}
                  className="rounded-full h-11 w-11 border-slate-700"
                  onClick={() => (webrtc.screenSharing ? webrtc.stopScreenShare() : webrtc.startScreenShare())}
                  title={webrtc.screenSharing ? "Stop sharing screen" : "Share screen"}
                >
                  {webrtc.screenSharing ? <MonitorOff className="h-5 w-5" /> : <Monitor className="h-5 w-5" />}
                </Button>
              </>
            )}

            <Button
              type="button"
              size="icon"
              variant={handRaised ? "default" : "outline"}
              className={`rounded-full h-11 w-11 border-slate-700 ${handRaised ? "bg-amber-500 hover:bg-amber-600 text-slate-950" : ""}`}
              onClick={toggleHandRaise}
              title={handRaised ? "Lower hand" : "Raise hand"}
            >
              <Hand className="h-5 w-5" />
            </Button>

            {roomSettings.allow_reactions !== false && (
              <div className="relative">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="rounded-full h-11 w-11 border-slate-700"
                  onClick={() => setReactionMenuOpen((v) => !v)}
                  title="Send reaction"
                >
                  <Smile className="h-5 w-5" />
                </Button>
                {reactionMenuOpen && (
                  <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-full px-2.5 py-1.5 shadow-xl z-40">
                    {REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => sendReaction(emoji)}
                        className="text-lg hover:scale-125 transition px-1"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <Button
              type="button"
              size="icon"
              variant={stageMode === "whiteboard" ? "default" : "outline"}
              className="rounded-full h-11 w-11 border-slate-700"
              onClick={() => setStageMode((m) => (m === "video" ? "whiteboard" : "video"))}
              title="Toggle collaborative whiteboard"
            >
              <PenTool className="h-5 w-5" />
            </Button>

            <Button
              type="button"
              size="icon"
              variant="outline"
              className="rounded-full h-11 w-11 border-slate-700"
              onClick={() => {
                setFocusMode(false);
                setSidebarTab("participants");
              }}
              title="Participants & Waiting Room"
            >
              <Users className="h-5 w-5" />
            </Button>

            <Button
              type="button"
              size="icon"
              variant="outline"
              className="rounded-full h-11 w-11 border-slate-700"
              onClick={() => {
                setFocusMode(false);
                setSidebarTab("chat");
              }}
              title="Room Chat"
            >
              <MessageSquare className="h-5 w-5" />
            </Button>
          </div>

          <div className="flex items-center gap-2 ml-auto sm:ml-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-slate-700 text-slate-200 hover:bg-slate-800"
              onClick={handleLeaveSession}
            >
              <PhoneOff className="h-4 w-4 mr-1.5" /> Leave
            </Button>
            {isHost && (
              <Button type="button" size="sm" variant="destructive" onClick={handleEndSession}>
                End Session
              </Button>
            )}
          </div>
        </footer>
      </div>

      {!focusMode && (
        <>
          {/* Desktop vertical drag resizer handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Drag to resize video stage and session sidebar"
            tabIndex={0}
            onMouseDown={startDesktopResize}
            onTouchStart={startDesktopResize}
            onDoubleClick={() => setSidebarWidth(360)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setSidebarWidth((w) => Math.min(720, w + 24));
              if (e.key === "ArrowRight") setSidebarWidth((w) => Math.max(280, w - 24));
            }}
            title="Drag left/right to resize Session & Video (Double-click to reset)"
            className="hidden lg:flex w-2 shrink-0 cursor-col-resize items-center justify-center bg-slate-900 hover:bg-primary/40 active:bg-primary border-l border-slate-800 transition-colors group z-30"
          >
            <GripVertical className="h-4 w-4 text-slate-500 group-hover:text-white" />
          </div>

          {/* Mobile horizontal drag resizer handle */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Drag to resize session drawer height"
            tabIndex={0}
            onMouseDown={startMobileResize}
            onTouchStart={startMobileResize}
            onDoubleClick={() => setMobileSidebarVh(44)}
            title="Drag up/down to resize Session drawer"
            className="flex lg:hidden h-3 w-full shrink-0 cursor-row-resize items-center justify-center bg-slate-900 hover:bg-primary/40 border-t border-slate-800 transition-colors z-30"
          >
            <GripHorizontal className="h-3.5 w-3.5 text-slate-500" />
          </div>

          <MeetingSidebar
            classroomId={classroom._id || classroom.id}
            isHost={isHost}
            isWebinar={isWebinar}
            jitsiApi={jitsiApi}
            socket={socket}
            onDuplicate={() => setDuplicateConnection(true)}
            activeTab={sidebarTab}
            onTabChange={setSidebarTab}
            style={
              {
                "--sidebar-width": `${sidebarWidth}px`,
                "--sidebar-vh": `${mobileSidebarVh}vh`,
              } as React.CSSProperties
            }
            isExpanded={sidebarWidth >= 500 || mobileSidebarVh >= 65}
            onToggleExpand={() => {
              if (sidebarWidth >= 500) {
                setSidebarWidth(360);
                setMobileSidebarVh(44);
              } else {
                setSidebarWidth(Math.min(600, Math.floor((window.innerWidth || 1280) * 0.48)));
                setMobileSidebarVh(68);
              }
            }}
            onCollapse={() => setFocusMode(true)}
          />
        </>
      )}
    </div>
  );
};

export default MeetingRoom;
