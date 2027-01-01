import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
  kind: MediaDeviceKind;
}

export interface RemotePeerMedia {
  socketId: string;
  userId: string;
  name: string;
  avatarUrl?: string;
  isHost?: boolean;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  stream: MediaStream | null;
  connectionState: RTCPeerConnectionState | "new";
}

export interface PreJoinMediaConfig {
  micEnabled: boolean;
  camEnabled: boolean;
  audioInputId: string;
  videoInputId: string;
  audioOutputId: string;
}

export interface UseWebRTCRoomOptions {
  classroomId: string;
  socket: Socket | null;
  enabled: boolean;
  initialConfig?: PreJoinMediaConfig;
  allowMic?: boolean;
  allowCamera?: boolean;
  allowScreenShare?: boolean;
}

const getIceServers = (): RTCIceServer[] => {
  const raw = import.meta.env.VITE_ICE_SERVERS_JSON;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch {
      // Ignore invalid JSON and fall back to STUN
    }
  }
  return [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
};

const isTurnServerConfigured = (servers: RTCIceServer[]): boolean =>
  servers.some((entry) => {
    const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
    return urls.some((u) => typeof u === "string" && /^turns?:/i.test(u.trim()));
  });

export const useWebRTCRoom = ({
  classroomId,
  socket,
  enabled,
  initialConfig,
  allowMic = true,
  allowCamera = true,
  allowScreenShare = true,
}: UseWebRTCRoomOptions) => {
  const [devices, setDevices] = useState<{
    audioInputs: MediaDeviceOption[];
    videoInputs: MediaDeviceOption[];
    audioOutputs: MediaDeviceOption[];
  }>({ audioInputs: [], videoInputs: [], audioOutputs: [] });

  const [selectedAudioIn, setSelectedAudioIn] = useState(initialConfig?.audioInputId || "");
  const [selectedVideoIn, setSelectedVideoIn] = useState(initialConfig?.videoInputId || "");
  const [selectedAudioOut, setSelectedAudioOut] = useState(initialConfig?.audioOutputId || "");

  const [micEnabled, setMicEnabled] = useState(Boolean(initialConfig?.micEnabled && allowMic));
  const [camEnabled, setCamEnabled] = useState(Boolean(initialConfig?.camEnabled && allowCamera));
  const [screenSharing, setScreenSharing] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remotePeers, setRemotePeers] = useState<RemotePeerMedia[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [networkQuality, setNetworkQuality] = useState<"good" | "fair" | "poor" | "disconnected">("good");

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const peerMetaRef = useRef<Map<string, Omit<RemotePeerMedia, "stream" | "connectionState">>>(new Map());
  const peerStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const micEnabledRef = useRef(micEnabled);
  const camEnabledRef = useRef(camEnabled);
  const screenSharingRef = useRef(screenSharing);

  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  useEffect(() => {
    camEnabledRef.current = camEnabled;
  }, [camEnabled]);

  useEffect(() => {
    screenSharingRef.current = screenSharing;
  }, [screenSharing]);

  const syncRemotePeersState = useCallback(() => {
    const next: RemotePeerMedia[] = [];
    for (const [socketId, meta] of peerMetaRef.current.entries()) {
      const pc = peersRef.current.get(socketId);
      next.push({
        ...meta,
        stream: peerStreamsRef.current.get(socketId) || null,
        connectionState: pc ? pc.connectionState : "new",
      });
    }
    setRemotePeers(next);

    // Derive simple room network indicator from RTCPeerConnection states
    const states = next.map((p) => p.connectionState);
    if (states.some((s) => s === "failed" || s === "disconnected")) {
      setNetworkQuality("poor");
    } else if (states.some((s) => s === "connecting" || s === "new")) {
      setNetworkQuality("fair");
    } else {
      setNetworkQuality(typeof navigator !== "undefined" && navigator.onLine === false ? "disconnected" : "good");
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mapKind = (kind: MediaDeviceKind, fallbackPrefix: string) =>
        list
          .filter((d) => d.kind === kind)
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label: d.label || `${fallbackPrefix} ${idx + 1}`,
            kind: d.kind,
          }));

      const audioInputs = mapKind("audioinput", "Microphone");
      const videoInputs = mapKind("videoinput", "Camera");
      const audioOutputs = mapKind("audiooutput", "Speaker");
      setDevices({ audioInputs, videoInputs, audioOutputs });

      if (!selectedAudioIn && audioInputs[0]) setSelectedAudioIn(audioInputs[0].deviceId);
      if (!selectedVideoIn && videoInputs[0]) setSelectedVideoIn(videoInputs[0].deviceId);
      if (!selectedAudioOut && audioOutputs[0]) setSelectedAudioOut(audioOutputs[0].deviceId);
    } catch {
      // Enumeration blocked until permission granted
    }
  }, [selectedAudioIn, selectedVideoIn, selectedAudioOut]);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
    }
  }, []);

  const acquireLocalMedia = useCallback(
    async (opts?: { audio?: boolean; video?: boolean; audioId?: string; videoId?: string }) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setPermissionError("Camera/microphone access requires a modern HTTPS or localhost browser.");
        return null;
      }

      const wantAudio = opts?.audio ?? micEnabledRef.current;
      const wantVideo = opts?.video ?? camEnabledRef.current;
      if (!wantAudio && !wantVideo) {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
          localStreamRef.current = null;
          setLocalStream(null);
        }
        return null;
      }

      try {
        setPermissionError(null);
        const audioId = opts?.audioId ?? selectedAudioIn;
        const videoId = opts?.videoId ?? selectedVideoIn;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: wantAudio ? (audioId ? { deviceId: { exact: audioId } } : true) : false,
          video: wantVideo ? (videoId ? { deviceId: { exact: videoId }, width: { ideal: 1280 }, height: { ideal: 720 } } : { width: { ideal: 1280 }, height: { ideal: 720 } }) : false,
        });

        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        localStreamRef.current = stream;
        setLocalStream(stream);

        // Replace tracks on active peer connections
        for (const pc of peersRef.current.values()) {
          const senders = pc.getSenders();
          for (const track of stream.getTracks()) {
            const existing = senders.find((s) => s.track?.kind === track.kind);
            if (existing) {
              existing.replaceTrack(track).catch(() => {});
            } else {
              pc.addTrack(track, stream);
            }
          }
        }

        await refreshDevices();
        return stream;
      } catch (err: any) {
        const msg =
          err?.name === "NotAllowedError"
            ? "Microphone/Camera permission denied. Allow browser permissions in your address bar to speak or share video."
            : err?.name === "NotFoundError"
            ? "No microphone or camera hardware was detected on this device."
            : err?.message || "Unable to access camera or microphone.";
        setPermissionError(msg);
        if (wantAudio && !wantVideo) setMicEnabled(false);
        if (wantVideo && !wantAudio) setCamEnabled(false);
        return null;
      }
    },
    [selectedAudioIn, selectedVideoIn, refreshDevices]
  );

  // Audio level meter via Web Audio API when local audio track is active
  useEffect(() => {
    if (!localStream || localStream.getAudioTracks().length === 0 || typeof AudioContext === "undefined") {
      setAudioLevel(0);
      return;
    }

    let ctx: AudioContext | null = null;
    let rafId = 0;
    try {
      ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, val) => sum + val, 0) / (data.length || 1);
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafId = requestAnimationFrame(sample);
      };
      rafId = requestAnimationFrame(sample);
    } catch {
      setAudioLevel(0);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [localStream]);

  // Toggle mic cleanly (also releases/re-enables hardware track)
  const toggleMic = useCallback(async () => {
    if (!allowMic) {
      setPermissionError("Host disabled participant microphones for this session.");
      return false;
    }
    const next = !micEnabledRef.current;
    setMicEnabled(next);
    if (next) {
      const existingAudio = localStreamRef.current?.getAudioTracks() || [];
      if (existingAudio.length > 0) {
        existingAudio.forEach((t) => {
          t.enabled = true;
        });
      } else {
        await acquireLocalMedia({ audio: true, video: camEnabledRef.current });
      }
    } else {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    if (enabled && socket) {
      socket.emit("webrtc:media-state", {
        classroomId,
        micEnabled: next,
        camEnabled: camEnabledRef.current,
        screenSharing: screenSharingRef.current,
      });
    }
    return next;
  }, [allowMic, acquireLocalMedia, classroomId, enabled, socket]);

  const toggleCam = useCallback(async () => {
    if (!allowCamera) {
      setPermissionError("Host disabled participant cameras for this session.");
      return false;
    }
    const next = !camEnabledRef.current;
    setCamEnabled(next);
    if (next) {
      await acquireLocalMedia({ audio: micEnabledRef.current, video: true });
    } else {
      const videoTracks = localStreamRef.current?.getVideoTracks() || [];
      videoTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      if (!micEnabledRef.current) {
        setLocalStream(null);
        localStreamRef.current = null;
      } else if (localStreamRef.current) {
        setLocalStream(new MediaStream(localStreamRef.current.getAudioTracks()));
      }
    }
    if (enabled && socket) {
      socket.emit("webrtc:media-state", {
        classroomId,
        micEnabled: micEnabledRef.current,
        camEnabled: next,
        screenSharing: screenSharingRef.current,
      });
    }
    return next;
  }, [allowCamera, acquireLocalMedia, classroomId, enabled, socket]);

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
    }
    setScreenSharing(false);
    if (socket && enabled) {
      socket.emit("session:screen-share-stopped", { classroomId });
      socket.emit("webrtc:media-state", {
        classroomId,
        micEnabled: micEnabledRef.current,
        camEnabled: camEnabledRef.current,
        screenSharing: false,
      });
    }
  }, [classroomId, enabled, socket]);

  const startScreenShare = useCallback(async () => {
    if (!allowScreenShare) {
      setPermissionError("Host disabled screen sharing for participants.");
      return false;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
      setPermissionError("Screen sharing is not supported in this browser.");
      return false;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" } as MediaTrackConstraints,
        audio: false,
      });
      screenStreamRef.current = displayStream;
      setScreenStream(displayStream);
      setScreenSharing(true);

      const videoTrack = displayStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare();
        };
        for (const pc of peersRef.current.values()) {
          pc.addTrack(videoTrack, displayStream);
        }
      }

      if (socket && enabled) {
        socket.emit("session:screen-share-started", { classroomId });
        socket.emit("webrtc:media-state", {
          classroomId,
          micEnabled: micEnabledRef.current,
          camEnabled: camEnabledRef.current,
          screenSharing: true,
        });
      }
      return true;
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setPermissionError(err?.message || "Screen share permission declined.");
      }
      return false;
    }
  }, [allowScreenShare, classroomId, enabled, socket, stopScreenShare]);

  // Switch active input device
  const switchAudioInput = useCallback(
    async (deviceId: string) => {
      setSelectedAudioIn(deviceId);
      if (micEnabledRef.current) {
        await acquireLocalMedia({ audio: true, video: camEnabledRef.current, audioId: deviceId });
      }
    },
    [acquireLocalMedia]
  );

  const switchVideoInput = useCallback(
    async (deviceId: string) => {
      setSelectedVideoIn(deviceId);
      if (camEnabledRef.current) {
        await acquireLocalMedia({ audio: micEnabledRef.current, video: true, videoId: deviceId });
      }
    },
    [acquireLocalMedia]
  );

  const forceMuteByHost = useCallback(() => {
    setMicEnabled(false);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = false;
    });
    if (enabled && socket) {
      socket.emit("webrtc:media-state", {
        classroomId,
        micEnabled: false,
        camEnabled: camEnabledRef.current,
        screenSharing: screenSharingRef.current,
      });
    }
  }, [classroomId, enabled, socket]);

  // Establish & maintain RTCPeerConnection mesh once enabled + socket connected
  useEffect(() => {
    refreshDevices();
  }, [refreshDevices]);

  useEffect(() => {
    if (!enabled || !socket || !classroomId) return;

    const createPeerConnection = (remoteSocketId: string) => {
      const existing = peersRef.current.get(remoteSocketId);
      if (existing) return existing;

      if (typeof RTCPeerConnection === "undefined") {
        return null;
      }

      const pc = new RTCPeerConnection({ iceServers: getIceServers() });
      peersRef.current.set(remoteSocketId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => pc.addTrack(t, localStreamRef.current!));
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => pc.addTrack(t, screenStreamRef.current!));
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit("webrtc:ice-candidate", {
            classroomId,
            targetSocketId: remoteSocketId,
            candidate: e.candidate,
          });
        }
      };

      pc.ontrack = (e) => {
        const stream = e.streams[0] || new MediaStream([e.track]);
        peerStreamsRef.current.set(remoteSocketId, stream);
        syncRemotePeersState();
      };

      pc.onconnectionstatechange = () => {
        syncRemotePeersState();
      };

      return pc;
    };

    const handlePeersList = async (payload: { classroomId: string; peers: any[] }) => {
      if (payload.classroomId !== classroomId) return;
      for (const peer of payload.peers || []) {
        peerMetaRef.current.set(peer.socketId, peer);
        const pc = createPeerConnection(peer.socketId);
        if (pc) {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket.emit("webrtc:offer", {
              classroomId,
              targetSocketId: peer.socketId,
              sdp: pc.localDescription,
            });
          } catch {
            // Non-fatal negotiation error
          }
        }
      }
      syncRemotePeersState();
    };

    const handlePeerJoined = (payload: { classroomId: string; peer: any }) => {
      if (payload.classroomId !== classroomId || !payload.peer) return;
      peerMetaRef.current.set(payload.peer.socketId, payload.peer);
      createPeerConnection(payload.peer.socketId);
      syncRemotePeersState();
    };

    const handleOffer = async (payload: { classroomId: string; fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
      if (payload.classroomId !== classroomId) return;
      const pc = createPeerConnection(payload.fromSocketId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc:answer", {
          classroomId,
          targetSocketId: payload.fromSocketId,
          sdp: pc.localDescription,
        });
      } catch {
        // Non-fatal offer error
      }
    };

    const handleAnswer = async (payload: { classroomId: string; fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
      if (payload.classroomId !== classroomId) return;
      const pc = peersRef.current.get(payload.fromSocketId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      } catch {
        // Non-fatal answer error
      }
    };

    const handleIceCandidate = async (payload: { classroomId: string; fromSocketId: string; candidate: RTCIceCandidateInit }) => {
      if (payload.classroomId !== classroomId) return;
      const pc = peersRef.current.get(payload.fromSocketId);
      if (!pc || !payload.candidate) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // Non-fatal ICE error
      }
    };

    const handleMediaState = (payload: { classroomId: string; socketId: string; micEnabled: boolean; camEnabled: boolean; screenSharing: boolean }) => {
      if (payload.classroomId !== classroomId) return;
      const existing = peerMetaRef.current.get(payload.socketId);
      if (existing) {
        peerMetaRef.current.set(payload.socketId, {
          ...existing,
          micEnabled: payload.micEnabled,
          camEnabled: payload.camEnabled,
          screenSharing: payload.screenSharing,
        });
        syncRemotePeersState();
      }
    };

    const handleHandUpdated = (payload: { classroomId: string; socketId?: string; userId: string; handRaised: boolean }) => {
      if (payload.classroomId !== classroomId) return;
      for (const [sid, meta] of peerMetaRef.current.entries()) {
        if (meta.socketId === payload.socketId || meta.userId === payload.userId) {
          peerMetaRef.current.set(sid, { ...meta, handRaised: payload.handRaised });
        }
      }
      syncRemotePeersState();
    };

    const handlePeerLeft = (payload: { classroomId: string; socketId: string }) => {
      if (payload.classroomId !== classroomId) return;
      const pc = peersRef.current.get(payload.socketId);
      if (pc) {
        pc.close();
        peersRef.current.delete(payload.socketId);
      }
      peerStreamsRef.current.delete(payload.socketId);
      peerMetaRef.current.delete(payload.socketId);
      syncRemotePeersState();
    };

    socket.on("webrtc:peers", handlePeersList);
    socket.on("webrtc:peer-joined", handlePeerJoined);
    socket.on("webrtc:offer", handleOffer);
    socket.on("webrtc:answer", handleAnswer);
    socket.on("webrtc:ice-candidate", handleIceCandidate);
    socket.on("webrtc:media-state", handleMediaState);
    socket.on("session:hand-updated", handleHandUpdated);
    socket.on("webrtc:peer-left", handlePeerLeft);

    socket.emit("webrtc:join", {
      classroomId,
      micEnabled: micEnabledRef.current,
      camEnabled: camEnabledRef.current,
    });

    return () => {
      socket.emit("webrtc:leave", { classroomId });
      socket.off("webrtc:peers", handlePeersList);
      socket.off("webrtc:peer-joined", handlePeerJoined);
      socket.off("webrtc:offer", handleOffer);
      socket.off("webrtc:answer", handleAnswer);
      socket.off("webrtc:ice-candidate", handleIceCandidate);
      socket.off("webrtc:media-state", handleMediaState);
      socket.off("session:hand-updated", handleHandUpdated);
      socket.off("webrtc:peer-left", handlePeerLeft);
      for (const pc of peersRef.current.values()) {
        pc.close();
      }
      peersRef.current.clear();
      peerStreamsRef.current.clear();
      peerMetaRef.current.clear();
      setRemotePeers([]);
    };
  }, [classroomId, enabled, socket, syncRemotePeersState]);

  useEffect(() => {
    return () => {
      stopLocalMedia();
    };
  }, [stopLocalMedia]);

  return {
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
    screenSharing,
    toggleMic,
    toggleCam,
    startScreenShare,
    stopScreenShare,
    forceMuteByHost,
    localStream,
    screenStream,
    remotePeers,
    audioLevel,
    permissionError,
    networkQuality,
    turnConfigured: isTurnServerConfigured(getIceServers()),
  };
};
