import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { JitsiMeeting } from "@jitsi/react-sdk";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Loader2, AlertTriangle, Video, Clock, Users, ShieldCheck } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { MeetingSidebar } from "@/components/virtual-classroom/MeetingSidebar";
import { io, Socket } from "socket.io-client";
import { API_ORIGIN } from "@/lib/api";
import { safeHref } from "@/lib/safeUrl";
import { SubjectSquircle } from "@/components/virtual-classroom/classroomTheme";

const API_URL = API_ORIGIN;
const JITSI_DOMAIN = import.meta.env.VITE_JITSI_DOMAIN || 'meet.jit.si';

const MeetingRoom = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const query = new URLSearchParams(window.location.search);
  const isSandbox = query.get('sandbox') === 'true';
  const { user, loading: authLoading } = useAuth();
  const [classroom, setClassroom] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [consentGiven, setConsentGiven] = useState(false);
  const [startWithVideo, setStartWithVideo] = useState(false);
  const [duplicateConnection, setDuplicateConnection] = useState(false);
  const [jitsiApi, setJitsiApi] = useState<any>(null);
  const jitsiApiRef = useRef<any>(null);
  const [focusMode, setFocusMode] = useState(() => localStorage.getItem("focusMode") === "true");
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [manualLowBandwidth, setManualLowBandwidth] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!consentGiven || duplicateConnection) return;
    if ('connection' in navigator) {
      const conn = (navigator as any).connection;
      if (conn && conn.downlink < 1.0) {
        setLowBandwidth(true);
        toast({ title: "Low Bandwidth Detected", description: "Video quality has been reduced to preserve stability." });
      }

      const updateConn = () => {
        if (conn.downlink < 1.0 && !lowBandwidth) {
          setLowBandwidth(true);
          toast({ title: "Low Bandwidth Detected", description: "Video quality has been reduced to preserve stability." });
        } else if (conn.downlink >= 1.0 && lowBandwidth) {
          setLowBandwidth(false);
          toast({ title: "Network Restored", description: "Normal video quality resumed." });
        }
      };

      conn.addEventListener('change', updateConn);
      return () => conn.removeEventListener('change', updateConn);
    }
  }, [lowBandwidth, consentGiven, duplicateConnection]);

  useEffect(() => {
    localStorage.setItem("focusMode", focusMode.toString());
  }, [focusMode]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      toast({ title: "Sign in required", description: "Please sign in to enter the classroom.", variant: "destructive" });
      navigate(`/auth?redirect=/classroom/${id}`);
      return;
    }
    const fetchClassroom = async () => {
      if (!id) return;
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/api/classrooms/${id}`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
          credentials: 'include'
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || "Classroom not found or access denied");
        }
        const data = await res.json();
        setClassroom(data);
      } catch (err: any) {
        toast({ title: "Unable to enter classroom", description: err.message, variant: "destructive" });
        navigate("/classrooms");
      } finally {
        setLoading(false);
      }
    };

    fetchClassroom();
  }, [id, user, authLoading, navigate]);

  const resolvedHostId = typeof classroom?.host_id === 'string' ? classroom.host_id : classroom?.host_id?._id;
  const isHost = Boolean(resolvedHostId && user?.id && resolvedHostId === user.id);

  // Connect single authenticated classroom socket after consent
  useEffect(() => {
    if (!consentGiven || duplicateConnection || !id || !classroom || isSandbox) return;

    const token = localStorage.getItem('token');
    const newSocket = io(API_URL, {
      auth: token ? { token } : undefined,
      withCredentials: true
    });
    setSocket(newSocket);

    newSocket.emit('join_classroom', id);
    newSocket.emit('participant_joined', { classroomId: id });

    // Record live attendance cleanly
    fetch(`${API_URL}/api/classrooms/${id}/attend`, {
      method: 'POST',
      headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      credentials: 'include'
    }).catch(() => {});

    newSocket.on('already_connected', () => {
      setDuplicateConnection(true);
    });

    newSocket.on('socket_error', (err: any) => {
      if (err?.message) {
        toast({ title: "Classroom Connection", description: err.message, variant: "destructive" });
      }
    });

    newSocket.on('settings_updated', (newSettings: any) => {
      try {
        const api = jitsiApiRef.current;
        if (api && newSettings.mute_all && isHost) {
          api.executeCommand('muteEveryone');
        }
        if (api && newSettings.is_locked !== undefined && isHost) {
          api.executeCommand('toggleLobby', newSettings.is_locked);
        }
      } catch (e) {
        console.error("Error executing Jitsi synced command", e);
      }
    });

    return () => {
      newSocket.emit('participant_left', { classroomId: id });
      newSocket.emit('leave_classroom', id);
      newSocket.disconnect();
      setSocket(null);
    };
  }, [id, classroom, consentGiven, duplicateConnection, isSandbox, isHost]);

  if (loading || !classroom) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const isWebinar = classroom.type === "webinar";
  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || "Student";
  const userEmail = user?.email || "";
  const jitsiRoomName = `studynexus-${classroom.join_code || classroom._id}${isSandbox ? '-sandbox' : ''}`;

  return (
    <div className="h-screen w-full flex flex-col lg:flex-row bg-black relative overflow-hidden">
      {isSandbox && (
        <div className="absolute top-0 left-0 w-full bg-orange-500/90 text-white text-center py-1 text-sm font-medium z-[100]">
          Sandbox Mode - Your actions here will not affect the live class data.
        </div>
      )}

      {!consentGiven && !duplicateConnection && (
        <div className="absolute inset-0 bg-slate-950/80 z-[150] flex items-center justify-center p-4 sm:p-6 backdrop-blur-md">
          <div className="w-full max-w-lg rounded-[28px] border border-white/15 bg-card text-foreground shadow-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <SubjectSquircle subject={classroom.subject} size="lg" featured={Boolean(classroom.is_featured)} />
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-0.5 text-[11px] font-semibold mb-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> Free {isWebinar ? "Webinar" : "Interactive"} Room
                </div>
                <h2 className="text-xl sm:text-2xl font-bold leading-snug">Join Free Session: {classroom.title}</h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-2">
                  <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {classroom.duration_minutes || 60} min</span>
                  <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> Up to {classroom.max_participants || 50} participants</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-muted/50 border border-border/80 p-4 text-xs sm:text-sm text-muted-foreground leading-relaxed">
              This session may be recorded by the host. By joining, you consent to StudentHub session guidelines. You can mute your microphone or toggle your camera at any time inside the room.
            </div>

            <label className="flex items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 cursor-pointer hover:bg-muted/40 transition-colors">
              <div className="flex items-center gap-2.5">
                <Video className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-sm font-medium">Join with camera enabled</p>
                  <p className="text-[11px] text-muted-foreground">Leave off for audio-only or low-bandwidth mode</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={startWithVideo}
                onChange={(e) => setStartWithVideo(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Button variant="outline" className="sm:flex-1 rounded-xl" onClick={() => navigate("/classrooms")}>
                Back to Classrooms
              </Button>
              <Button onClick={() => setConsentGiven(true)} size="lg" className="sm:flex-1 rounded-xl">
                I Understand, Join Session
              </Button>
            </div>
          </div>
        </div>
      )}

      {duplicateConnection && (
        <div className="absolute inset-0 bg-background/95 z-[200] flex flex-col items-center justify-center p-6 text-center backdrop-blur-sm">
          <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-2xl font-bold mb-2">Session Active Elsewhere</h2>
          <p className="text-muted-foreground max-w-md mb-6">
            You are already connected to this session in another tab or device.
            To prevent audio feedback and sync issues, this tab has been paused.
          </p>
          <Button onClick={() => navigate('/dashboard')}>Return to Dashboard</Button>
        </div>
      )}

      <div className="flex-1 min-w-0 min-h-0 h-full relative">
        {consentGiven && !duplicateConnection && (
        <JitsiMeeting
          domain={JITSI_DOMAIN}
          roomName={jitsiRoomName}
          configOverwrite={{
            startWithAudioMuted: !isHost,
            startWithVideoMuted: !startWithVideo || lowBandwidth || manualLowBandwidth,
            prejoinPageEnabled: false,
            prejoinConfig: { enabled: false },
            disableDeepLinking: true,
            disableThirdPartyRequests: true,
            analytics: { disabled: true },
            gravatar: { disabled: true },
            transcribingEnabled: false,
            faceLandmarks: {
              enableFaceCentering: false,
              enableFaceExpressionsDetection: false,
              enableDisplayFaceExpressions: false
            },
            resolution: (lowBandwidth || manualLowBandwidth) ? 180 : 720,
            constraints: {
              video: {
                height: { ideal: (lowBandwidth || manualLowBandwidth) ? 180 : 720, max: (lowBandwidth || manualLowBandwidth) ? 180 : 720, min: 180 }
              }
            },
            remoteVideoMenu: {
              disableKick: !isHost,
              disableGrantModerator: !isHost
            }
          }}
          interfaceConfigOverwrite={{
            DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
            TOOLBAR_BUTTONS: isWebinar && !isHost 
              ? ['microphone', 'camera', 'raisehand', 'tileview', 'hangup', 'closedcaptions']
              : ['microphone', 'camera', 'closedcaptions', 'desktop', 'embedmeeting', 'fullscreen',
                'fodeviceselection', 'profile', 'recording', 'livestreaming', 'etherpad', 'sharedvideo', 'settings', 'raisehand',
                'videoquality', 'filmstrip', 'invite', 'feedback', 'stats', 'shortcuts', 'tileview', 'videobackgroundblur', 'download', 'help', 'mute-everyone', 'security', 'whiteboard', 'participants-pane'
              ]
          }}
          userInfo={{
            displayName,
            email: userEmail
          }}
          onApiReady={(externalApi) => {
            jitsiApiRef.current = externalApi;
            setJitsiApi(externalApi);
            externalApi.addListener('videoConferenceLeft', async () => {
              navigate(`/classroom/${id}/recap`);
            });
            externalApi.addListener('conferenceFailed', (err: any) => {
              if (err?.error === 'conference.connectionError.membersOnly') {
                toast({
                  title: "Lobby / Moderator Authentication",
                  description: isHost
                    ? "Sign in on Jitsi if prompted to unlock moderator access for this room."
                    : "Waiting for the classroom host to open the room."
                });
              }
            });
            externalApi.addListener('cameraError', () => {
              toast({ title: "Camera Blocked", description: "Your camera is denied or unavailable. Joining in audio-only mode.", variant: "destructive" });
            });
            externalApi.addListener('micError', () => {
              toast({ title: "Microphone Blocked", description: "Your microphone is denied or unavailable. Joining in view-only mode.", variant: "destructive" });
            });
          }}
          getIFrameRef={(iframeRef) => {
            iframeRef.removeAttribute('allowfullscreen');
            iframeRef.style.height = '100%';
            iframeRef.style.width = '100%';
          }}
        />
        )}
        
        <div className="absolute bottom-4 left-4 z-50 flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-white/15 p-1.5 shadow-lg">
          <button 
            onClick={() => setFocusMode(!focusMode)}
            className="hover:bg-white/10 text-white px-3 py-1.5 rounded-xl text-xs sm:text-sm transition"
          >
            {focusMode ? "Show Sidebar" : "Focus Mode"}
          </button>
          <button 
            onClick={() => {
              setManualLowBandwidth(!manualLowBandwidth);
              toast({ title: manualLowBandwidth ? "Standard Quality Resumed" : "Low Bandwidth Mode Enabled", description: manualLowBandwidth ? "" : "Video is disabled and quality reduced." });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm transition ${manualLowBandwidth ? 'bg-orange-500 text-white' : 'text-white hover:bg-white/10'}`}
          >
            {manualLowBandwidth ? "Disable Low-Bandwidth" : "Enable Low-Bandwidth"}
          </button>
          {consentGiven && (
            <a
              href={safeHref(classroom.external_video_url && /^https?:\/\//i.test(classroom.external_video_url) ? classroom.external_video_url : `https://${JITSI_DOMAIN}/${jitsiRoomName}`, { allowRelative: false })}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:bg-white/10 text-white px-3 py-1.5 rounded-xl text-xs sm:text-sm transition"
            >
              Open Room Externally ↗
            </a>
          )}
        </div>
      </div>
      {!focusMode && (
        <MeetingSidebar
          classroomId={classroom._id || classroom.id}
          isHost={isHost}
          isWebinar={isWebinar}
          jitsiApi={jitsiApi}
          socket={socket}
          onDuplicate={() => setDuplicateConnection(true)}
        />
      )}
    </div>
  );
};

export default MeetingRoom;
