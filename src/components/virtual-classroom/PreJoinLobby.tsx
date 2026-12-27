import React, { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  ShieldCheck,
  Users,
  RefreshCw,
  ArrowLeft,
  AlertTriangle,
  Wifi,
  Clock,
} from "lucide-react";
import { useWebRTCRoom, type PreJoinMediaConfig } from "@/hooks/useWebRTCRoom";

interface PreJoinLobbyProps {
  classroom: any;
  isHost: boolean;
  onJoin: (config: PreJoinMediaConfig) => Promise<void> | void;
  onBack: () => void;
  joining?: boolean;
  waitingRoomStatus?: "idle" | "waiting_admission" | "rejected";
}

export const PreJoinLobby: React.FC<PreJoinLobbyProps> = ({
  classroom,
  isHost,
  onJoin,
  onBack,
  joining = false,
  waitingRoomStatus = "idle",
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const allowMic = isHost || classroom?.room_settings?.allow_mic !== false;
  const allowCam = isHost || classroom?.room_settings?.allow_camera !== false;

  const {
    devices,
    selectedAudioIn,
    selectedVideoIn,
    selectedAudioOut,
    setSelectedAudioOut,
    switchAudioInput,
    switchVideoInput,
    refreshDevices,
    acquireLocalMedia,
    stopLocalMedia,
    micEnabled,
    camEnabled,
    toggleMic,
    toggleCam,
    localStream,
    audioLevel,
    permissionError,
    networkQuality,
  } = useWebRTCRoom({
    classroomId: classroom?._id || classroom?.id || "",
    socket: null,
    enabled: false,
    initialConfig: {
      micEnabled: false,
      camEnabled: allowCam && Boolean(classroom?.sessionCategory !== "study_room" || classroom?.studyRoomType !== "silent"),
      audioInputId: "",
      videoInputId: "",
      audioOutputId: "",
    },
    allowMic,
    allowCamera: allowCam,
  });

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (allowCam && classroom?.studyRoomType !== "silent") {
      acquireLocalMedia({ audio: false, video: true }).catch(() => {});
    }
    return () => {
      stopLocalMedia();
    };
    // Only on mount/unmount of pre-join preview
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmJoin = async () => {
    stopLocalMedia();
    await onJoin({
      micEnabled,
      camEnabled,
      audioInputId: selectedAudioIn,
      videoInputId: selectedVideoIn,
      audioOutputId: selectedAudioOut,
    });
  };

  if (waitingRoomStatus === "waiting_admission") {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <Card className="max-w-lg w-full bg-slate-900 border-slate-800 text-white p-8 text-center space-y-5">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
            <Clock className="h-7 w-7 text-amber-400 animate-pulse" />
          </div>
          <div className="space-y-2">
            <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30">Waiting Room</Badge>
            <h1 className="text-2xl font-bold">{classroom?.title}</h1>
            <p className="text-sm text-slate-300">
              You are in the waiting room. The host has been notified and you will enter the live room automatically once admitted.
            </p>
          </div>
          <Button variant="outline" className="border-slate-700 text-slate-200 hover:bg-slate-800" onClick={onBack}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Leave Waiting Room
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <header className="h-16 border-b border-slate-800 px-6 flex items-center justify-between">
        <Button variant="ghost" className="text-slate-300 hover:text-white hover:bg-slate-800" onClick={onBack}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Sessions
        </Button>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Wifi className={`h-3.5 w-3.5 ${networkQuality === "disconnected" ? "text-rose-400" : "text-emerald-400"}`} />
            {networkQuality === "disconnected" ? "Offline" : "Connection Ready"}
          </span>
          <Badge variant="outline" className="border-slate-700 text-slate-300">
            {classroom?.transportMode === "jitsi" ? "Jitsi Stage" : "StudentHub WebRTC"}
          </Badge>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xl flex items-center justify-center">
            {camEnabled && localStream && localStream.getVideoTracks().length > 0 ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover scale-x-[-1]"
              />
            ) : (
              <div className="text-center space-y-3 p-6">
                <div className="mx-auto h-16 w-16 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center">
                  <VideoOff className="h-7 w-7 text-slate-400" />
                </div>
                <p className="text-sm font-medium text-slate-200">
                  {allowCam ? "Camera is turned off" : "Camera disabled by host"}
                </p>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  You can join with audio only or preview your camera before entering.
                </p>
              </div>
            )}

            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-slate-950/80 backdrop-blur-md px-4 py-2 rounded-full border border-slate-700/80">
              <Button
                type="button"
                size="icon"
                variant={micEnabled ? "secondary" : "destructive"}
                className="rounded-full h-11 w-11"
                onClick={toggleMic}
                disabled={!allowMic}
                aria-label={micEnabled ? "Mute microphone" : "Unmute microphone"}
              >
                {micEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
              </Button>
              <Button
                type="button"
                size="icon"
                variant={camEnabled ? "secondary" : "destructive"}
                className="rounded-full h-11 w-11"
                onClick={toggleCam}
                disabled={!allowCam}
                aria-label={camEnabled ? "Turn off camera" : "Turn on camera"}
              >
                {camEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
              </Button>
            </div>
          </div>

          {permissionError && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium">{permissionError}</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs border-amber-500/40 text-amber-200 hover:bg-amber-500/20"
                onClick={() => refreshDevices()}
              >
                <RefreshCw className="h-3 w-3 mr-1" /> Retry
              </Button>
            </div>
          )}

          {/* Device selectors & live mic meter */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1"><Mic className="h-3.5 w-3.5" /> Microphone</span>
                <span className="text-[10px] text-emerald-400">{micEnabled ? `Level ${audioLevel}%` : "Muted"}</span>
              </div>
              <Select value={selectedAudioIn || "default"} onValueChange={(v) => v !== "default" && switchAudioInput(v)}>
                <SelectTrigger className="bg-slate-900 border-slate-800 text-xs h-9">
                  <SelectValue placeholder="Default microphone" />
                </SelectTrigger>
                <SelectContent>
                  {devices.audioInputs.length === 0 ? (
                    <SelectItem value="default">No microphone detected</SelectItem>
                  ) : (
                    devices.audioInputs.map((d) => (
                      <SelectItem key={d.deviceId} value={d.deviceId || "default"}>{d.label}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1"><Video className="h-3.5 w-3.5" /> Camera</span>
              </div>
              <Select value={selectedVideoIn || "default"} onValueChange={(v) => v !== "default" && switchVideoInput(v)}>
                <SelectTrigger className="bg-slate-900 border-slate-800 text-xs h-9">
                  <SelectValue placeholder="Default camera" />
                </SelectTrigger>
                <SelectContent>
                  {devices.videoInputs.length === 0 ? (
                    <SelectItem value="default">No camera detected</SelectItem>
                  ) : (
                    devices.videoInputs.map((d) => (
                      <SelectItem key={d.deviceId} value={d.deviceId || "default"}>{d.label}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1"><Volume2 className="h-3.5 w-3.5" /> Speaker</span>
              </div>
              <Select value={selectedAudioOut || "default"} onValueChange={(v) => v !== "default" && setSelectedAudioOut(v)}>
                <SelectTrigger className="bg-slate-900 border-slate-800 text-xs h-9">
                  <SelectValue placeholder="System default" />
                </SelectTrigger>
                <SelectContent>
                  {devices.audioOutputs.length === 0 ? (
                    <SelectItem value="default">System default output</SelectItem>
                  ) : (
                    devices.audioOutputs.map((d) => (
                      <SelectItem key={d.deviceId} value={d.deviceId || "default"}>{d.label}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <Card className="bg-slate-900 border-slate-800 text-white p-6 space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-primary/20 text-primary border-primary/30 capitalize">
                  {(classroom?.sessionCategory || "classroom").replace(/_/g, " ")}
                </Badge>
                {classroom?.subject && (
                  <Badge variant="outline" className="border-slate-700 text-slate-300">{classroom.subject}</Badge>
                )}
                {classroom?.waitingRoomEnabled && !isHost && (
                  <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30">
                    <ShieldCheck className="h-3 w-3 mr-1" /> Waiting Room Active
                  </Badge>
                )}
              </div>
              <h1 className="text-2xl font-bold leading-snug">{classroom?.title}</h1>
              {classroom?.description && (
                <p className="text-sm text-slate-300 line-clamp-3">{classroom.description}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
              <div>
                <p className="text-slate-400">Host</p>
                <p className="font-semibold text-white truncate">
                  {classroom?.host_id?.full_name || classroom?.host_id?.username || "Instructor"}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Participants</p>
                <p className="font-semibold text-white inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  {classroom?.participant_count ?? 0} / {classroom?.max_participants ?? 50}
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              className="w-full font-semibold"
              onClick={handleConfirmJoin}
              disabled={joining}
            >
              {joining
                ? "Entering Session..."
                : classroom?.waitingRoomEnabled && !isHost
                ? "Request Admission to Join"
                : "Join Live Room Now"}
            </Button>
          </Card>
        </div>
      </main>
    </div>
  );
};
