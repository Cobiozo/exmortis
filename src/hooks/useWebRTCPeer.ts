import { useState, useCallback, useRef, useEffect } from "react";
import { videoConstraint, audioConstraint } from "@/lib/mediaPrefs";
import type { RoomSignal, RoomParticipant } from "./useRoomSignaling";

// EXLIVE (19.12.2026): szczegółowe logi silnika tylko w trybie diagnostycznym (?debug=1 albo localStorage exm_rtc_debug=1).
// Wcześniej każdy kandydat ICE i obiekty strumieni szły do konsoli — przy otwartych narzędziach przeglądarki
// te obiekty nie były zwalniane (pamięć rosła w długiej rozmowie). Ostrzeżenia i błędy (warn/error) zostają.
const RTC_DEBUG = (() => {
  try { return /[?&]debug=1\b/.test(window.location.search) || localStorage.getItem("exm_rtc_debug") === "1"; } catch { return false; }
})();
const dlog = (...args: unknown[]) => { if (RTC_DEBUG) console.log(...args); };

interface DeviceInfoSubset {
  isIOS: boolean;
  isPWA: boolean;
  isMobile: boolean;
}

export interface VideoResolution {
  width: number;
  height: number;
}

export const DEFAULT_VIDEO_RESOLUTION: VideoResolution = { width: 1280, height: 720 };
export const HD_VIDEO_RESOLUTION: VideoResolution = { width: 1920, height: 1080 };

interface UseWebRTCPeerOptions {
  roomId: string;
  userId: string;
  displayName: string;
  isHost: boolean;
  onRemoteStream: (userId: string, stream: MediaStream) => void;
  onRemoteStreamRemoved: (userId: string) => void;
  onRemoteScreenStream?: (userId: string, stream: MediaStream) => void;
  onRemoteScreenStreamRemoved?: (userId: string) => void;
  sendSignal: (
    signalType: RoomSignal["signal_type"],
    signalData: Record<string, any>,
    targetUserId?: string
  ) => Promise<boolean>;
  deviceInfo?: DeviceInfoSubset;
  videoResolution?: VideoResolution;
  iceServers?: RTCIceServer[];
}

// No participant limit for mesh topology
export const MAX_MESH_PARTICIPANTS = 999;

// ICE configuration is issued by the authenticated Studio backend before mounting.
const STUN_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }
];
export const useWebRTCPeer = ({
  roomId,
  userId,
  displayName,
  isHost,
  onRemoteStream,
  onRemoteStreamRemoved,
  onRemoteScreenStream,
  onRemoteScreenStreamRemoved,
  sendSignal,
  deviceInfo,
  videoResolution = DEFAULT_VIDEO_RESOLUTION,
  iceServers = STUN_SERVERS,
}: UseWebRTCPeerOptions) => {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isVideoOff, setIsVideoOff] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [peerStates, setPeerStates] = useState<Map<string, string>>(new Map());
  const isCleaningUpRef = useRef(false);
  const iceServersRef = useRef<RTCIceServer[]>(iceServers);
  useEffect(() => {
    iceServersRef.current = iceServers;
    peerConnectionsRef.current.forEach(pc => {
      if (pc.signalingState !== "closed") pc.setConfiguration({ ...pc.getConfiguration(), iceServers });
    });
  }, [iceServers]);

  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidate[]>>(new Map());
  // TURN jako zapas (decyzja 19.12.2026): najpierw połączenie bezpośrednie (STUN), a dla osoby, z którą to się nie udało,
  // wymuszenie przekaźnika TURN (iceTransportPolicy "relay") — przy restarcie ICE i przy kolejnym połączeniu.
  const relayPeersRef = useRef<Set<string>>(new Set());
  const hasTurn = (servers: RTCIceServer[]) => servers.some(s => /^turns?:/.test(String(s.urls || "")));
  const disconnectTimersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  // "Tło kamery": a processed picture sent instead of the camera track (null = the camera itself)
  const videoOverrideRef = useRef<MediaStreamTrack | null>(null);
  // Kiedy powstało połączenie z daną osobą — świeżo zestawianego nie zamykamy przy spóźnionym „join” (19.12.2026).
  const pcCreatedAtRef = useRef<Map<string, number>>(new Map());
  // While a chosen background is still being prepared a black frame goes out, never the camera
  const videoHoldRef = useRef(false);
  const blackTrackRef = useRef<MediaStreamTrack | null>(null);
  const blackTrack = () => {
    if (blackTrackRef.current?.readyState === "live") return blackTrackRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext("2d");
    if (ctx) { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 320, 180); }
    blackTrackRef.current = ((canvas as any).captureStream?.(1)?.getVideoTracks?.()[0] as MediaStreamTrack) ?? null;
    return blackTrackRef.current;
  };
  const outgoing = (track: MediaStreamTrack) => {
    if (track.kind !== "video") return track;
    if (videoOverrideRef.current?.readyState === "live") return videoOverrideRef.current;
    if (videoHoldRef.current) { const black = blackTrack(); if (black) return black; track.enabled = false; }
    return track;
  };
  const screenStreamRef = useRef<MediaStream | null>(null);
  const isScreenSharingRef = useRef(false);
  const remoteScreenIds = useRef(new Map<string, string>());
  const descriptionData = (desc: RTCSessionDescriptionInit) => ({
    type: desc.type, sdp: desc.sdp,
    camera_stream_id: localStreamRef.current?.id ?? null,
    screen_stream_id: screenStreamRef.current?.id ?? null,
  });
  const registerRemoteStreams = (id: string, data: Record<string, any>) => {
    if (typeof data.camera_stream_id === "string") primaryStreamIdsRef.current.set(id, data.camera_stream_id);
    if ("screen_stream_id" in data) {
      if (typeof data.screen_stream_id === "string") remoteScreenIds.current.set(id, data.screen_stream_id);
      else {
        remoteScreenIds.current.delete(id);
        onRemoteScreenStreamRemoved?.(id);
      }
    }
  };
  // Track when we're making an offer - for polite peer pattern
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  // Queue for join signals that arrive before initialization
  const pendingJoinSignalsRef = useRef<RoomSignal[]>([]);
  const pendingJoinTimerRef = useRef<NodeJS.Timeout | null>(null);
  // Queue for offer signals that arrive before media is ready
  const pendingOfferSignalsRef = useRef<{ fromUserId: string; offer: RTCSessionDescriptionInit }[]>([]);
  // Track each peer's primary (camera) stream ID to distinguish from screen share streams
  const primaryStreamIdsRef = useRef<Map<string, string>>(new Map());

  // Polite peer pattern - determines which peer yields in collision.
  // The peer that INITIATES the offer (host, or higher userId — see processJoinSignal)
  // must be IMPOLITE, so on collision exactly one side (the non-initiator) yields.
  const isPolite = useCallback(
    (otherUserId: string) => userId < otherUserId,
    [userId, isHost]
  );

  // Keep refs in sync with state
  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);
  useEffect(() => {
    screenStreamRef.current = screenStream;
    isScreenSharingRef.current = isScreenSharing;
  }, [screenStream, isScreenSharing]);

  // Set existing stream from PreFlightCheck (avoids double getUserMedia on Android)
  const setExistingStream = useCallback((
    existingStream: MediaStream,
    startWithVideo = false,
    startWithAudio = false
  ) => {
    // Apply mute states to existing stream
    existingStream.getAudioTracks().forEach((track) => {
      track.enabled = startWithAudio;
    });
    existingStream.getVideoTracks().forEach((track) => {
      track.enabled = startWithVideo;
    });

    setLocalStream(existingStream);
    localStreamRef.current = existingStream;
    setIsMuted(!startWithAudio);
    setIsVideoOff(!startWithVideo);
    setIsInitialized(true);
    setError(null);

    dlog("Existing stream adopted (no re-request):", {
      video: startWithVideo,
      audio: startWithAudio,
      videoTracks: existingStream.getVideoTracks().length,
      audioTracks: existingStream.getAudioTracks().length,
    });

    return existingStream;
  }, []);

  // Initialize local media stream (fallback when no PreFlightCheck stream available)
  const initializeMedia = useCallback(async (
    startWithVideo = false,
    startWithAudio = false
  ) => {
    try {
      // Check HTTPS requirement for mobile browsers
      if (window.location.protocol !== "https:" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
        setError("Wideokonferencje wymagają bezpiecznego połączenia HTTPS. Otwórz stronę przez https://");
        return null;
      }

      // Check if API is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("Twoja przeglądarka nie obsługuje wideokonferencji. Użyj Chrome, Firefox lub Edge.");
        return null;
      }

      // Use better constraints for cross-browser compatibility
      // EXLIVE: urządzenia wybrane w poczekalni (mediaPrefs) — jako „ideal”, z powrotem do domyślnych.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint({ width: { ideal: videoResolution.width }, height: { ideal: videoResolution.height } }),
        audio: audioConstraint({ echoCancellation: true, noiseSuppression: true }),
      });

      // Set initial mute states
      stream.getAudioTracks().forEach((track) => {
        track.enabled = startWithAudio;
      });
      stream.getVideoTracks().forEach((track) => {
        track.enabled = startWithVideo;
      });

      setLocalStream(stream);
      localStreamRef.current = stream;
      setIsMuted(!startWithAudio);
      setIsVideoOff(!startWithVideo);
      setIsInitialized(true);
      setError(null);

      dlog("Media initialized successfully:", {
        video: startWithVideo,
        audio: startWithAudio,
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length,
      });

      return stream;
    } catch (err: any) {
      console.error("Error initializing media:", err);
      
      // Detailed error messages based on error type
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setError("Brak uprawnień do kamery/mikrofonu. Kliknij ikonę kłódki w pasku adresu i zezwól na dostęp.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setError("Nie znaleziono kamery lub mikrofonu. Sprawdź czy urządzenia są podłączone.");
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setError("Kamera lub mikrofon są używane przez inną aplikację. Zamknij inne programy i spróbuj ponownie.");
      } else if (err.name === "OverconstrainedError") {
        setError("Żądane parametry kamery nie są obsługiwane. Spróbuj z innymi ustawieniami.");
      } else if (err.name === "SecurityError") {
        setError("Dostęp do kamery został zablokowany ze względów bezpieczeństwa. Sprawdź ustawienia przeglądarki.");
      } else {
        setError(err.message || "Nie można uzyskać dostępu do kamery lub mikrofonu");
      }
      
      // Try audio only as fallback
      try {
        dlog("Trying audio-only fallback...");
        const audioStream = await navigator.mediaDevices.getUserMedia({
          video: false,
          audio: audioConstraint({ echoCancellation: true, noiseSuppression: true }),
        });
        audioStream.getAudioTracks().forEach((track) => {
          track.enabled = startWithAudio;
        });
        setLocalStream(audioStream);
        localStreamRef.current = audioStream;
        setIsMuted(!startWithAudio);
        setIsVideoOff(true);
        setIsInitialized(true);
        setError("Kamera niedostępna - używam tylko mikrofonu");
        dlog("Audio-only fallback successful");
        return audioStream;
      } catch (audioErr: any) {
        console.error("Audio-only fallback failed, trying video-only...");
        
        // Try video only as second fallback
        try {
          const videoStream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint(),
            audio: false,
          });
          videoStream.getVideoTracks().forEach((track) => {
            track.enabled = startWithVideo;
          });
          setLocalStream(videoStream);
          localStreamRef.current = videoStream;
          setIsMuted(true);
          setIsVideoOff(!startWithVideo);
          setIsInitialized(true);
          setError("Mikrofon niedostępny - używam tylko kamery");
          dlog("Video-only fallback successful");
          return videoStream;
        } catch (videoErr: any) {
          console.error("All media fallbacks failed:", videoErr);
          if (audioErr.name === "NotAllowedError" || audioErr.name === "PermissionDeniedError") {
            setError("Brak uprawnień do mikrofonu. Kliknij ikonę kłódki w pasku adresu i zezwól na dostęp.");
          } else {
            setError("Nie można uzyskać dostępu do kamery ani mikrofonu. Sprawdź uprawnienia przeglądarki.");
          }
          return null;
        }
      }
    }
  }, []);

  // Create RTCPeerConnection for a participant - accepts stream as parameter
  const createPeerConnection = useCallback((
    targetUserId: string,
    streamToUse?: MediaStream | null
  ): RTCPeerConnection => {
    const servers = iceServersRef.current;
    const turnCount = servers.filter(s => s.urls?.toString().includes("turn")).length;
    dlog(`[ICE] Creating peer for ${targetUserId} — ${servers.length} servers (${turnCount} TURN)`);
    const forceRelay = turnCount > 0 && relayPeersRef.current.has(targetUserId);
    if (forceRelay) dlog(`[ICE] ${targetUserId}: tylko TURN (bezpośrednie połączenie wcześniej się nie udało)`);
    const pc = new RTCPeerConnection({
      iceServers: servers,
      ...(forceRelay ? { iceTransportPolicy: "relay" as RTCIceTransportPolicy } : {}),
    });

    // Handle ICE candidates
    pc.onicecandidate = async (event) => {
      if (event.candidate) {
        await sendSignal("ice-candidate", {
          candidate: event.candidate.toJSON(),
        }, targetUserId);
      }
    };

    // Handle ICE connection state changes - with retry on failure + diagnostics
    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      dlog(`[ICE] ${targetUserId}: ${state}`);
      
      // Update peer states for UI diagnostics
      setPeerStates(prev => {
        const m = new Map(prev);
        m.set(targetUserId, state);
        return m;
      });
      
      if (state === "connected" || state === "completed") {
        dlog(`[ICE] ✅ Successfully connected to ${targetUserId} via ${state}`);
        // Log selected ICE candidate pair for diagnostics
        try {
          pc.getStats().then(stats => {
            stats.forEach(report => {
              if (report.type === "candidate-pair" && report.state === "succeeded") {
                const localId = report.localCandidateId;
                const remoteId = report.remoteCandidateId;
                stats.forEach(candidateReport => {
                  if (candidateReport.id === localId || candidateReport.id === remoteId) {
                    dlog(`[ICE Candidate] ${targetUserId}: ${candidateReport.candidateType} ${candidateReport.protocol} ${candidateReport.address || candidateReport.ip}:${candidateReport.port}`);
                  }
                });
              }
            });
          });
        } catch (e) {
          // Stats not available in all browsers
        }
      }
      if (state === "failed") {
        dlog(`[ICE] ❌ Connection failed to ${targetUserId}, attempting restart...`);
        // Log all gathered candidates for debugging relay availability
        try {
          pc.getStats().then(stats => {
            stats.forEach(report => {
              if (report.type === "local-candidate") {
                dlog(`[ICE Debug] Local candidate: ${report.candidateType} ${report.protocol} ${report.address || report.ip}:${report.port}`);
              }
            });
          });
        } catch (e) { /* stats not available */ }
        // STUN zawiódł: kolejna próba z tym połączeniem już przez TURN.
        if (hasTurn(iceServersRef.current) && !relayPeersRef.current.has(targetUserId)) {
          relayPeersRef.current.add(targetUserId);
          try {
            pc.setConfiguration({ ...pc.getConfiguration(), iceTransportPolicy: "relay" });
            dlog(`[ICE] ${targetUserId}: przełączenie na TURN`);
          } catch (e) { /* starsze przeglądarki: TURN przy kolejnym połączeniu */ }
        }
        pc.restartIce();
      }
      if (state === "disconnected") {
        dlog(`[ICE] ⚠️ Disconnected from ${targetUserId}, waiting for recovery...`);
      }
    };

    // Handle ICE gathering state for debugging
    pc.onicegatheringstatechange = () => {
      dlog(`[ICE Gathering] ${targetUserId}: ${pc.iceGatheringState}`);
    };

    // Handle connection state changes
    pc.onconnectionstatechange = () => {
      const connState = pc.connectionState;
      dlog(`[Connection] ${targetUserId}: ${connState}`);
      
      if (connState === "failed") {
        dlog(`[Connection] Failed to ${targetUserId}, attempting ICE restart...`);
        pc.restartIce();
      }
      
      // Only remove stream on terminal states, NOT on transient "disconnected"
      if (connState === "failed" || connState === "closed") {
        onRemoteStreamRemoved(targetUserId);
        onRemoteScreenStreamRemoved?.(targetUserId);
      }
      
      // Handle prolonged disconnected state with 15s grace period
      if (connState === "disconnected") {
        if (!disconnectTimersRef.current.has(targetUserId)) {
          const timer = setTimeout(() => {
            const currentPc = peerConnectionsRef.current.get(targetUserId);
            if (currentPc && currentPc.connectionState === "disconnected") {
              dlog(`[Connection] ${targetUserId} still disconnected after 15s, removing stream`);
              onRemoteStreamRemoved(targetUserId);
            }
            disconnectTimersRef.current.delete(targetUserId);
          }, 15000);
          disconnectTimersRef.current.set(targetUserId, timer);
        }
      } else {
        // Clear disconnect timer if state recovered
        const timer = disconnectTimersRef.current.get(targetUserId);
        if (timer) {
          clearTimeout(timer);
          disconnectTimersRef.current.delete(targetUserId);
        }
      }
    };

    // Handle remote stream
    pc.ontrack = (event) => {
      dlog(`Received track from ${targetUserId}`, event.streams);
      if (event.streams && event.streams[0]) {
        const streamId = event.streams[0].id;
        const existingPrimaryId = primaryStreamIdsRef.current.get(targetUserId);

        if (remoteScreenIds.current.get(targetUserId) === streamId) {
          onRemoteScreenStream?.(targetUserId, event.streams[0]);
          event.track.addEventListener("ended", () => { if (remoteScreenIds.current.get(targetUserId) === streamId) onRemoteScreenStreamRemoved?.(targetUserId); });
        } else if (!existingPrimaryId) {
          // First stream from this peer = camera
          primaryStreamIdsRef.current.set(targetUserId, streamId);
          onRemoteStream(targetUserId, event.streams[0]);
        } else if (streamId === existingPrimaryId) {
          // Same stream (track update) = camera
          onRemoteStream(targetUserId, event.streams[0]);
        } else {
          // Different stream = screen share
          dlog(`[ontrack] Screen stream from ${targetUserId}`);
          onRemoteScreenStream?.(targetUserId, event.streams[0]);
          // Listen for track end to clean up screen stream
          event.track.addEventListener('ended', () => {
            dlog(`[ontrack] Screen track ended from ${targetUserId}`);
            onRemoteScreenStreamRemoved?.(targetUserId);
          });
        }
      }
    };

    // Add local tracks to connection - use passed stream or ref
    const stream = streamToUse || localStreamRef.current;
    if (stream) {
      // Always add camera + audio tracks
      dlog(`Adding ${stream.getTracks().length} tracks to peer connection for ${targetUserId}`);
      stream.getTracks().forEach((track) => {
        pc.addTrack(outgoing(track), stream);
      });
      if (!stream.getAudioTracks().length) pc.addTransceiver("audio", { direction: "recvonly" });
      if (!stream.getVideoTracks().length) pc.addTransceiver("video", { direction: "recvonly" });
      // If screen sharing is active, also add screen track as separate stream (dual-track)
      if (isScreenSharingRef.current && screenStreamRef.current) {
        const screenTrack = screenStreamRef.current.getVideoTracks()[0];
        if (screenTrack && screenTrack.readyState === 'live') {
          dlog(`[createPeerConnection] Also adding screen track to ${targetUserId}`);
          pc.addTrack(screenTrack, screenStreamRef.current);
        }
      }
    } else {
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.addTransceiver("video", { direction: "recvonly" });
    }

    peerConnectionsRef.current.set(targetUserId, pc);
    pcCreatedAtRef.current.set(targetUserId, Date.now());
    return pc;
  }, [sendSignal, onRemoteStream, onRemoteStreamRemoved]);

  // Create and send offer to a participant
  const createOffer = useCallback(async (
    targetUserId: string,
    streamToUse?: MediaStream | null
  ) => {
    // Guard: skip if we already have an active/connecting connection
    const existingPc = peerConnectionsRef.current.get(targetUserId);
    if (existingPc) {
      const state = existingPc.connectionState;
      const sigState = existingPc.signalingState;
      if (state === "connected" || state === "connecting") {
        if (sigState === "have-local-offer" || sigState === "stable") {
          dlog(`[createOffer] Skipping - already have active connection to ${targetUserId} (${state}/${sigState})`);
          return;
        }
      }
    }

    if (makingOfferRef.current.get(targetUserId)) return;
    // Mark that we're making an offer (for polite peer pattern)
    makingOfferRef.current.set(targetUserId, true);
    
    try {
      let pc = peerConnectionsRef.current.get(targetUserId);
      if (!pc || pc.connectionState === "failed" || pc.connectionState === "closed") {
        // Close old failed/closed connection before creating new one
        if (pc) {
          pc.close();
          peerConnectionsRef.current.delete(targetUserId);
        }
        pc = createPeerConnection(targetUserId, streamToUse);
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await sendSignal("offer", descriptionData(offer), targetUserId);

      dlog(`Sent offer to ${targetUserId}`);
    } catch (err) {
      console.error("Error creating offer:", err);
    } finally {
      makingOfferRef.current.set(targetUserId, false);
    }
  }, [createPeerConnection, sendSignal]);

  // Handle incoming offer - with polite peer pattern for collision handling
  const handleOffer = useCallback(async (
    fromUserId: string,
    offer: RTCSessionDescriptionInit,
    streamToUse?: MediaStream | null
  ) => {
    try {
      dlog(`[handleOffer] Received offer from ${fromUserId}`);
      dlog(`[handleOffer] Stream available: streamToUse=${!!streamToUse}, localStreamRef=${!!localStreamRef.current}, isInitialized=${isInitialized}`);
      
      // Queue offer if not initialized yet (viewer will be initialized via markAsViewer)
      if (!isInitialized) {
        dlog(`[handleOffer] Not initialized, queuing offer from ${fromUserId}`);
        pendingOfferSignalsRef.current = pendingOfferSignalsRef.current.filter(
          s => s.fromUserId !== fromUserId
        );
        pendingOfferSignalsRef.current.push({ fromUserId, offer });
        return;
      }
      
      let pc = peerConnectionsRef.current.get(fromUserId);
      
      // Polite peer pattern - collision detection
      const isMakingOffer = makingOfferRef.current.get(fromUserId) || false;
      const offerCollision = isMakingOffer || (pc && pc.signalingState !== "stable");
      
      // If we're "impolite" and there's a collision, ignore the incoming offer
      if (offerCollision && !isPolite(fromUserId)) {
        dlog(`Ignoring colliding offer from ${fromUserId} (we are impolite)`);
        return;
      }
      
      // If we're "polite" and there's a collision, rollback our offer
      if (offerCollision && pc) {
        dlog(`Rolling back our offer for ${fromUserId} (we are polite)`);
        await pc.setLocalDescription({ type: "rollback" });
      }
      
      if (!pc) {
        pc = createPeerConnection(fromUserId, streamToUse);
      }

      registerRemoteStreams(fromUserId, offer as any);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));

      // Process any pending ICE candidates
      const pendingCandidates = pendingCandidatesRef.current.get(fromUserId) || [];
      for (const candidate of pendingCandidates) {
        await pc.addIceCandidate(candidate);
      }
      pendingCandidatesRef.current.delete(fromUserId);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await sendSignal("answer", descriptionData(answer), fromUserId);

      dlog(`Sent answer to ${fromUserId}`);
    } catch (err) {
      console.error("Error handling offer:", err);
    }
  }, [createPeerConnection, sendSignal, isPolite, isInitialized]);

  // Tracks one-shot renegotiation retries per peer (prevents loops)
  const answerRetryRef = useRef<Map<string, boolean>>(new Map());

  // Handle incoming answer
  const handleAnswer = useCallback(async (
    fromUserId: string,
    answer: RTCSessionDescriptionInit
  ) => {
    const pc = peerConnectionsRef.current.get(fromUserId);
    if (!pc) {
      console.error("No peer connection for answer from", fromUserId);
      return;
    }

    // Guard: an answer is only valid while we have a local offer outstanding.
    if (pc.signalingState !== "have-local-offer") {
      console.warn(
        `[handleAnswer] Ignoring answer from ${fromUserId} in state "${pc.signalingState}"`
      );
      // If we ended up stable without media, force one clean renegotiation.
      const alreadyRetried = answerRetryRef.current.get(fromUserId);
      if (!alreadyRetried && pc.signalingState === "stable" && pc.connectionState !== "connected") {
        answerRetryRef.current.set(fromUserId, true);
        dlog(`[handleAnswer] Forcing renegotiation with ${fromUserId}`);
        pc.close();
        peerConnectionsRef.current.delete(fromUserId);
        pendingCandidatesRef.current.delete(fromUserId);
        makingOfferRef.current.delete(fromUserId);
        setTimeout(() => {
          createOffer(fromUserId, localStreamRef.current).catch((e) =>
            console.error("[handleAnswer] Renegotiation failed", e)
          );
        }, 300);
      }
      return;
    }

    try {
      registerRemoteStreams(fromUserId, answer as any);
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      answerRetryRef.current.delete(fromUserId);

      // Process any pending ICE candidates
      const pendingCandidates = pendingCandidatesRef.current.get(fromUserId) || [];
      for (const candidate of pendingCandidates) {
        await pc.addIceCandidate(candidate);
      }
      pendingCandidatesRef.current.delete(fromUserId);

      dlog(`Processed answer from ${fromUserId}`);
    } catch (err) {
      console.error("Error handling answer:", err);
    }
  }, [createOffer]);

  // Handle incoming ICE candidate
  const handleIceCandidate = useCallback(async (
    fromUserId: string,
    candidate: RTCIceCandidateInit
  ) => {
    try {
      const pc = peerConnectionsRef.current.get(fromUserId);
      const iceCandidate = new RTCIceCandidate(candidate);

      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(iceCandidate);
      } else {
        // Queue candidate for later
        const pending = pendingCandidatesRef.current.get(fromUserId) || [];
        pending.push(iceCandidate);
        pendingCandidatesRef.current.set(fromUserId, pending);
      }
    } catch (err) {
      console.error("Error handling ICE candidate:", err);
    }
  }, []);

  // Process a join signal - extracted for reuse in re-queue logic
  const processJoinSignal = useCallback(async (signal: RoomSignal) => {
    const currentStream = localStreamRef.current;
    
    if (!isInitialized) {
      dlog(`[processJoinSignal] Not initialized for join from ${signal.from_user_id}, queuing for retry...`);
      pendingJoinSignalsRef.current = pendingJoinSignalsRef.current.filter(
        s => s.from_user_id !== signal.from_user_id
      );
      pendingJoinSignalsRef.current.push(signal);
      
      if (pendingJoinTimerRef.current) clearTimeout(pendingJoinTimerRef.current);
      pendingJoinTimerRef.current = setTimeout(() => {
        if (isInitialized) {
          const queued = [...pendingJoinSignalsRef.current];
          pendingJoinSignalsRef.current = [];
          dlog(`[pendingJoinTimer] Retrying ${queued.length} queued join signals`);
          queued.forEach(s => processJoinSignal(s));
        }
      }, 2000);
      return;
    }
    
    // Viewer (no local stream) should not create offers - only receive
    if (!currentStream) {
      dlog(`[processJoinSignal] No local stream (viewer mode), waiting for ${signal.from_user_id} to initiate`);
      return;
    }
    
    // Check existing connection before closing — don't destroy healthy ones
    const existingPc = peerConnectionsRef.current.get(signal.from_user_id);
    if (existingPc) {
      const state = existingPc.connectionState;
      const hasLiveTracks = existingPc.getReceivers().some(r =>
        r.track && r.track.readyState === "live"
      );
      // Keep healthy connection with active tracks (unless it's a retry/recovery)
      const explicit = !!(signal.signal_data?.retry || signal.signal_data?.recovery || signal.signal_data?.rejoin || signal.signal_data?.reconnect);
      // EXLIVE (19.12.2026): połączenie właśnie się zestawia (oferta/odpowiedź, ICE) — „join” przychodzący w tej samej
      // chwili nie może go zamykać. Wcześniej przy wejściu gościa obie strony zaczynały, „join” zrywał świeże połączenie
      // i wszystko startowało od nowa (z odpytywaniem co 0,75 s potrafiło to trwać minutę i dłużej).
      const age = Date.now() - (pcCreatedAtRef.current.get(signal.from_user_id) || 0);
      const inProgress = (state === "new" || state === "connecting") || existingPc.signalingState !== "stable";
      if (!explicit && inProgress && age < 12000) {
        dlog(`[processJoinSignal] Keeping in-progress connection to ${signal.from_user_id} (${state}, ${existingPc.signalingState}, ${age} ms)`);
        return;
      }
      if (state === "connected" && hasLiveTracks && !explicit) {
        dlog(`[processJoinSignal] Keeping healthy connection to ${signal.from_user_id} (connected, has live tracks) — late join signal ignored`);
        return;
      }
      dlog(`[processJoinSignal] Closing existing connection to ${signal.from_user_id} (${state}, liveTracks: ${hasLiveTracks}, retry: ${!!signal.signal_data?.retry}) — peer re-joined`);
      existingPc.close();
      peerConnectionsRef.current.delete(signal.from_user_id);
      pendingCandidatesRef.current.delete(signal.from_user_id);
    }
    
    if (isHost || userId > signal.from_user_id) {
      dlog(`[processJoinSignal] Initiating connection to ${signal.from_user_id} (isHost: ${isHost}, userId: ${userId})`);
      await createOffer(signal.from_user_id, currentStream);
    } else {
      dlog(`[processJoinSignal] Waiting for ${signal.from_user_id} to initiate (they have higher userId)`);
    }
  }, [isInitialized, userId, isHost, createOffer]);

  // When isInitialized changes to true, process any queued join AND offer signals
  useEffect(() => {
    if (isInitialized) {
      // Process pending join signals
      if (pendingJoinSignalsRef.current.length > 0) {
        const queued = [...pendingJoinSignalsRef.current];
        pendingJoinSignalsRef.current = [];
        dlog(`[isInitialized effect] Processing ${queued.length} queued join signals`);
        queued.forEach(signal => processJoinSignal(signal));
      }
      // Process pending offer signals
      if (pendingOfferSignalsRef.current.length > 0) {
        const queuedOffers = [...pendingOfferSignalsRef.current];
        pendingOfferSignalsRef.current = [];
        dlog(`[isInitialized effect] Processing ${queuedOffers.length} queued offer signals`);
        queuedOffers.forEach(({ fromUserId, offer }) => handleOffer(fromUserId, offer));
      }
    }
  }, [isInitialized, processJoinSignal, handleOffer]);

  // Handle signal from signaling server
  const handleSignal = useCallback(async (signal: RoomSignal) => {
    const currentStream = localStreamRef.current;
    
    switch (signal.signal_type) {
      case "offer":
        await handleOffer(signal.from_user_id, signal.signal_data as RTCSessionDescriptionInit, currentStream);
        break;
      case "answer":
        await handleAnswer(signal.from_user_id, signal.signal_data as RTCSessionDescriptionInit);
        break;
      case "ice-candidate":
        await handleIceCandidate(signal.from_user_id, signal.signal_data.candidate);
        break;
      case "join":
        await processJoinSignal(signal);
        break;
      case "leave":
        // Participant left - cleanup
        const pcLeave = peerConnectionsRef.current.get(signal.from_user_id);
        if (pcLeave) {
          pcLeave.close();
          peerConnectionsRef.current.delete(signal.from_user_id);
        }
        primaryStreamIdsRef.current.delete(signal.from_user_id);
        remoteScreenIds.current.delete(signal.from_user_id);
        onRemoteStreamRemoved(signal.from_user_id);
        onRemoteScreenStreamRemoved?.(signal.from_user_id);
        break;
    }
  }, [handleOffer, handleAnswer, handleIceCandidate, processJoinSignal, onRemoteStreamRemoved]);

  // Connect to existing participants - accepts stream as parameter
  const connectToParticipants = useCallback(async (
    participants: RoomParticipant[],
    streamToUse?: MediaStream | null
  ) => {
    const stream = streamToUse || localStreamRef.current;
    dlog(`Connecting to ${participants.length} participants with stream:`, !!stream);
    
    for (const participant of participants) {
      if (participant.user_id !== userId) {
        dlog(`Creating offer for participant: ${participant.user_id}`);
        await createOffer(participant.user_id, stream);
      }
    }
  }, [userId, createOffer]);

  // Toggle mute - with dynamic audio track addition if missing
  const toggleMute = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream) return;

    const audioTracks = stream.getAudioTracks();

    if (audioTracks.length > 0) {
      // Normal toggle - tracks exist
      const newEnabled = !audioTracks[0].enabled;
      audioTracks.forEach((track) => {
        track.enabled = newEnabled;
      });
      setIsMuted(!newEnabled);
    } else {
      // No audio tracks in stream - dynamically request microphone
      dlog("[toggleMute] No audio tracks found, requesting microphone dynamically...");
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        const newTrack = audioStream.getAudioTracks()[0];
        if (!newTrack) {
          throw new Error("No audio track obtained");
        }

        // Add to local stream
        stream.addTrack(newTrack);

        // Add to all active peer connections
        peerConnectionsRef.current.forEach((pc, peerId) => {
          if (pc.connectionState !== "closed") {
            try {
              pc.addTrack(newTrack, stream);
              if (pc.signalingState === "stable") {
                pc.createOffer().then(async offer => {
                  await pc.setLocalDescription(offer);
                  await sendSignal("offer", descriptionData(offer), peerId);
                }).catch(console.warn);
              }
              dlog(`[toggleMute] Added audio track to peer ${peerId}`);
            } catch (err) {
              console.warn(`[toggleMute] Failed to add audio track to peer ${peerId}:`, err);
            }
          }
        });

        setIsMuted(false);
        dlog("[toggleMute] Microphone added dynamically");
      } catch (err) {
        console.error("[toggleMute] Failed to add audio track:", err);
        setError("Nie można włączyć mikrofonu. Sprawdź uprawnienia przeglądarki.");
      }
    }
  }, [sendSignal]);

  // Toggle video - with dynamic video track addition if missing
  const toggleVideo = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream) return;

    const videoTracks = stream.getVideoTracks();

    if (videoTracks.length > 0) {
      // Normal toggle - tracks exist
      const newEnabled = !videoTracks[0].enabled;
      videoTracks.forEach((track) => {
        track.enabled = newEnabled;
      });
      setIsVideoOff(!newEnabled);
    } else {
      // No video tracks in stream - dynamically request camera
      dlog("[toggleVideo] No video tracks found, requesting camera dynamically...");
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: videoResolution.width }, height: { ideal: videoResolution.height } },
        });
        const newTrack = videoStream.getVideoTracks()[0];
        if (!newTrack) {
          throw new Error("No video track obtained");
        }

        // Add to local stream
        stream.addTrack(newTrack);

        // Add to all active peer connections
        peerConnectionsRef.current.forEach((pc, peerId) => {
          if (pc.connectionState !== "closed") {
            try {
              pc.addTrack(outgoing(newTrack), stream);
              if (pc.signalingState === "stable") {
                pc.createOffer().then(async offer => {
                  await pc.setLocalDescription(offer);
                  await sendSignal("offer", descriptionData(offer), peerId);
                }).catch(console.warn);
              }
              dlog(`[toggleVideo] Added video track to peer ${peerId}`);
            } catch (err) {
              console.warn(`[toggleVideo] Failed to add video track to peer ${peerId}:`, err);
            }
          }
        });

        setIsVideoOff(false);
        dlog("[toggleVideo] Camera added dynamically");
      } catch (err) {
        console.error("[toggleVideo] Failed to add video track:", err);
        setError("Nie można włączyć kamery. Sprawdź uprawnienia przeglądarki.");
      }
    }
  }, [sendSignal]);

  // Toggle screen share — dual-track: camera stays on sender 1, screen added as sender 2
  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharing) {
      // === STOP SCREEN SHARING ===
      const oldScreenStream = screenStreamRef.current;
      screenStreamRef.current = null;
      isScreenSharingRef.current = false;

      if (oldScreenStream) {
        const screenTrack = oldScreenStream.getVideoTracks()[0];
        const renegotiatePromises: Promise<void>[] = [];

        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === 'closed') continue;
          // Find the sender holding the screen track
          const screenSender = pc.getSenders().find(s => s.track === screenTrack);
          if (screenSender) {
            pc.removeTrack(screenSender);
          }
          // Renegotiate so receiver drops the screen stream
          renegotiatePromises.push((async () => {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              await sendSignal('offer', descriptionData(offer), peerId);
            } catch (err) {
              console.warn(`[toggleScreenShare:stop] Renegotiation failed for ${peerId}:`, err);
            }
          })());
        }
        await Promise.all(renegotiatePromises);

        // Stop screen tracks after renegotiation
        oldScreenStream.getTracks().forEach(t => t.stop());
      }

      setScreenStream(null);
      screenStreamRef.current = null;
      setIsScreenSharing(false);
      isScreenSharingRef.current = false;
    } else {
      // === START SCREEN SHARING ===
      try {
        const screenMediaStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });

        setScreenStream(screenMediaStream);
        screenStreamRef.current = screenMediaStream;
        isScreenSharingRef.current = true;

        const screenTrack = screenMediaStream.getVideoTracks()[0];

        // Add screen track as second video sender to all peers (camera stays)
        const renegotiatePromises: Promise<void>[] = [];
        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === 'closed') continue;
          pc.addTrack(screenTrack, screenMediaStream);
          // Renegotiate so receiver picks up the new stream
          renegotiatePromises.push((async () => {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              await sendSignal('offer', descriptionData(offer), peerId);
            } catch (err) {
              console.warn(`[toggleScreenShare:start] Renegotiation failed for ${peerId}:`, err);
            }
          })());
        }
        await Promise.all(renegotiatePromises);

        // Handle browser "stop sharing" button
        screenTrack.onended = () => {
          if (!isScreenSharingRef.current) return;

          const oldScreen = screenStreamRef.current;
          screenStreamRef.current = null;
          isScreenSharingRef.current = false;

          // Remove screen senders from all peers + renegotiate
          const promises: Promise<void>[] = [];
          for (const [peerId, pc] of peerConnectionsRef.current) {
            if (pc.connectionState === 'closed') continue;
            const sender = pc.getSenders().find(s => s.track === screenTrack);
            if (sender) {
              pc.removeTrack(sender);
            }
            promises.push((async () => {
              try {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                await sendSignal('offer', descriptionData(offer), peerId);
              } catch (err) {
                console.warn('[screenTrack.onended] Renegotiation failed:', err);
              }
            })());
          }
          Promise.all(promises).then(() => {
            if (oldScreen) oldScreen.getTracks().forEach(t => t.stop());
            setScreenStream(null);
            screenStreamRef.current = null;
            setIsScreenSharing(false);
            isScreenSharingRef.current = false;
          });
        };

        setIsScreenSharing(true);
        isScreenSharingRef.current = true;
      } catch (err) {
        console.error("Error sharing screen:", err);
      }
    }
  }, [isScreenSharing, sendSignal]);

  // Cleanup
  const cleanup = useCallback(() => {
    // Prevent duplicate cleanup calls
    if (isCleaningUpRef.current) {
      dlog("[useWebRTCPeer] Already cleaning up, skipping duplicate call");
      return;
    }
    isCleaningUpRef.current = true;

    try {
      // Exit PiP before stopping tracks
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      }

      // Clear pending join timer to prevent state updates after unmount
      if (pendingJoinTimerRef.current) {
        clearTimeout(pendingJoinTimerRef.current);
        pendingJoinTimerRef.current = null;
      }
      pendingJoinSignalsRef.current = [];

      // Stop all local media
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      screenStreamRef.current?.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
      blackTrackRef.current?.stop();
      blackTrackRef.current = null;
      pendingOfferSignalsRef.current = [];
      makingOfferRef.current.clear();

      // Clear all disconnect timers
      disconnectTimersRef.current.forEach(timer => clearTimeout(timer));
      disconnectTimersRef.current.clear();

      // Close all peer connections
      peerConnectionsRef.current.forEach((pc) => {
        pc.close();
      });
      peerConnectionsRef.current.clear();
      pendingCandidatesRef.current.clear();
      primaryStreamIdsRef.current.clear();
    remoteScreenIds.current.clear();

      setLocalStream(null);
      localStreamRef.current = null;
      setScreenStream(null);
      setIsInitialized(false);
    } finally {
      isCleaningUpRef.current = false;
    }
  }, []);

  // Recover media tracks when returning from background (browser tab/app switch)
  // On iOS/PWA, tracks may report "live" but actually be frozen after backgrounding
  useEffect(() => {
    let recoveryTimeout: NodeJS.Timeout | null = null;
    let isRecovering = false;
    let backgroundStartTime = Date.now();

    const recoverMedia = async () => {
      if (isRecovering || !isInitialized || isCleaningUpRef.current) return;
      isRecovering = true;

      // === VIEWER RECOVERY (no local media) ===
      const stream = localStreamRef.current;
      if (!stream) {
        const isIOSorPWAorMobile = !!(deviceInfo?.isIOS || deviceInfo?.isPWA || deviceInfo?.isMobile);
        const bgDuration = Date.now() - backgroundStartTime;
        // On mobile/PWA, tracks often report "live" but are frozen — force reconnect
        const forceViewerRecovery = isIOSorPWAorMobile || bgDuration > 30000;
        let needsReconnect = false;
        
        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === "closed") continue;
          const iceState = pc.iceConnectionState;
          
          // Check if receiver tracks are dead (frozen after long background)
          const receivers = pc.getReceivers();
          const hasDeadTracks = receivers.length > 0 && receivers.every(r => 
            !r.track || r.track.readyState === "ended"
          );
          
          if (iceState === "disconnected" || iceState === "failed" || hasDeadTracks || forceViewerRecovery) {
            if ((hasDeadTracks || forceViewerRecovery) && (iceState === "connected" || iceState === "completed")) {
              // Connection reports OK but tracks are dead/frozen — need full reconnect
              dlog(`[recovery:viewer] ${forceViewerRecovery ? 'Forced mobile' : 'Dead tracks'} recovery from ${peerId} (ice: ${iceState}), forcing full reconnect`);
              pc.close();
              peerConnectionsRef.current.delete(peerId);
              pendingCandidatesRef.current.delete(peerId);
              needsReconnect = true;
            } else if (iceState === "disconnected" || iceState === "failed") {
              dlog(`[recovery:viewer] Restarting ICE for ${peerId} (state: ${iceState})`);
              pc.restartIce();
            }
          } else if (iceState === "connected" || iceState === "completed") {
            // Force re-request of keyframe to unfreeze video faster
            for (const receiver of receivers) {
              if (receiver.track?.kind === "video") {
                try {
                  await pc.getStats(receiver.track);
                } catch {}
              }
            }
          }
        }
        
        // If we closed dead connections, re-send join signal to trigger host to reconnect
        if (needsReconnect) {
          dlog("[recovery:viewer] Re-sending join signal to trigger reconnection");
          sendSignal("join", { joined: true, recovery: true }).catch(() => {});
        }
        
        isRecovering = false;
        return;
      }

      // === HOST RECOVERY (has local media) ===
      const allTracks = stream.getTracks();
      const deadTracks = allTracks.filter(t => t.readyState === "ended");
      // Check for muted tracks (Chrome/Firefox set muted=true when tab is backgrounded)
      const mutedByBrowser = allTracks.some(t => t.readyState === "live" && t.muted);

      // If screen sharing is active, DON'T force re-acquire getUserMedia — it would kill the screen track
      // Only restart ICE for degraded connections and check receiver health
      if (isScreenSharingRef.current) {
        dlog("[recovery] Screen sharing active — skipping media re-acquisition, checking ICE only");
        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === "closed") continue;
          if (pc.iceConnectionState === "disconnected" || pc.iceConnectionState === "failed") {
            dlog(`[recovery] Restarting ICE for ${peerId}`);
            pc.restartIce();
          }
        }
        isRecovering = false;
        return;
      }

      // Force recovery conditionally: always on iOS/PWA, on desktop only after 30s+ in background
      const isIOSorPWAorMobile = !!(deviceInfo?.isIOS || deviceInfo?.isPWA || deviceInfo?.isMobile);
      const bgDuration = Date.now() - backgroundStartTime;
      const forceRecovery = isIOSorPWAorMobile || bgDuration > 30000;

      if (deadTracks.length === 0 && !mutedByBrowser && !forceRecovery) {
        // Even if tracks are alive, restart ICE on degraded connections
        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === "closed") continue;
          if (pc.iceConnectionState === "disconnected" || pc.iceConnectionState === "failed") {
            dlog(`[recovery] Restarting ICE for ${peerId}`);
            pc.restartIce();
          }
        }
        dlog("[recovery] All tracks alive, no recovery needed");
        isRecovering = false;
        return;
      }

      dlog(`[recovery] ${deadTracks.length}/${allTracks.length} dead tracks, mutedByBrowser=${mutedByBrowser}, forceRecovery=${forceRecovery}`);

      try {
        // Use React state for mute/video - track inspection lies on iOS
        const wasVideoOff = isVideoOff;
        const wasMuted = isMuted;

        const newStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: videoResolution.width }, height: { ideal: videoResolution.height } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });

        newStream.getAudioTracks().forEach(t => { t.enabled = !wasMuted; });
        newStream.getVideoTracks().forEach(t => { t.enabled = !wasVideoOff; });

        const newVideoTrack = newStream.getVideoTracks()[0];
        const newAudioTrack = newStream.getAudioTracks()[0];

        // Replace tracks in all peer connections AND restart ICE if degraded
        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === "closed") continue;

          for (const sender of pc.getSenders()) {
            try {
              if (sender.track?.kind === "video" && newVideoTrack) {
                await sender.replaceTrack(outgoing(newVideoTrack));
              } else if (sender.track?.kind === "audio" && newAudioTrack) {
                await sender.replaceTrack(newAudioTrack);
              }
            } catch (err) {
              console.warn(`[recovery] replaceTrack failed for ${peerId}:`, err);
            }
          }

          // Restart ICE if connection degraded after backgrounding
          if (pc.iceConnectionState === "disconnected" || pc.iceConnectionState === "failed") {
            dlog(`[recovery] Restarting ICE for ${peerId}`);
            pc.restartIce();
          }
        }

        // === P2P: Check if RECEIVER tracks from peers are dead ===
        let needsReconnect = false;
        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === "closed") continue;
          const iceState = pc.iceConnectionState;
          const receivers = pc.getReceivers();
          const hasDeadReceiverTracks = receivers.length > 0 && receivers.every(r =>
            !r.track || r.track.readyState === "ended"
          );

          if (hasDeadReceiverTracks && (iceState === "connected" || iceState === "completed")) {
            dlog(`[recovery:p2p] Dead receiver tracks from ${peerId}, forcing reconnect`);
            pc.close();
            peerConnectionsRef.current.delete(peerId);
            pendingCandidatesRef.current.delete(peerId);
            needsReconnect = true;
          }
        }

        if (needsReconnect) {
          dlog("[recovery:p2p] Re-sending join signal");
          sendSignal("join", { joined: true, recovery: true }).catch(() => {});
        }

        // Stop old tracks
        allTracks.forEach(t => { try { t.stop(); } catch {} });

        setLocalStream(newStream);
        localStreamRef.current = newStream;
        setIsMuted(wasMuted);
        setIsVideoOff(wasVideoOff);

        dlog("[recovery] Media recovered successfully");
      } catch (err) {
        console.error("[recovery] Failed to recover media:", err);
        setError("Kamera/mikrofon przestały działać po powrocie do aplikacji. Spróbuj ponownie włączyć kamerę lub mikrofon.");
      } finally {
        isRecovering = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") {
        backgroundStartTime = Date.now();
        return;
      }
      const backgroundDuration = Date.now() - backgroundStartTime;
      // Longer delay — iOS needs 1.5s+ to unfreeze hardware after backgrounding
      if (recoveryTimeout) clearTimeout(recoveryTimeout);
      recoveryTimeout = setTimeout(() => {
        recoverMedia().then(() => {
          // Retry after 3s if streams are still missing (iOS PWA needs longer)
          setTimeout(() => {
            if (isCleaningUpRef.current) return;
            let hasMissingStreams = false;
            for (const [peerId, pc] of peerConnectionsRef.current) {
              if (pc.connectionState === "closed") continue;
              const receivers = pc.getReceivers();
              const hasDeadTracks = receivers.length > 0 && receivers.every(r =>
                !r.track || r.track.readyState === "ended"
              );
              if (hasDeadTracks) {
                hasMissingStreams = true;
                break;
              }
            }
            if (hasMissingStreams) {
              dlog("[recovery:retry] Still missing streams after 3s, retrying...");
              recoverMedia();
            }
          }, 3000);
        });
      }, 1500);
    };

    // pageshow fires for bfcache AND normal navigations on iOS
    const handlePageShow = (e: PageTransitionEvent) => {
      // Always recover on pageshow for iOS/PWA, not just persisted
      if (recoveryTimeout) clearTimeout(recoveryTimeout);
      recoveryTimeout = setTimeout(recoverMedia, 1500);
    };

    // resume() suspended AudioContext on focus — browsers pause audio when backgrounded
    const handleFocus = () => {
      try {
        const audioCtx = (window as any).__audioContext;
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      } catch {}
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("focus", handleFocus);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("focus", handleFocus);
      if (recoveryTimeout) clearTimeout(recoveryTimeout);
    };
  }, [isInitialized, isMuted, isVideoOff]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  // Reconnect to a specific peer - close existing connection and create fresh one
  const reconnectToPeer = useCallback(async (targetUserId: string, opts?: { relay?: boolean }) => {
    dlog(`[reconnectToPeer] Reconnecting to ${targetUserId}...`);
    if (opts?.relay && hasTurn(iceServersRef.current)) relayPeersRef.current.add(targetUserId);
    const existingPc = peerConnectionsRef.current.get(targetUserId);
    if (existingPc) {
      existingPc.close();
      peerConnectionsRef.current.delete(targetUserId);
    }
    pendingCandidatesRef.current.delete(targetUserId);
    // Clear primary stream ID so new stream is treated as camera, not screen share
    primaryStreamIdsRef.current.delete(targetUserId);
    
    // Clear peer state
    setPeerStates(prev => {
      const m = new Map(prev);
      m.delete(targetUserId);
      return m;
    });

    const stream = localStreamRef.current;
    if (stream && userId > targetUserId) {
      await createOffer(targetUserId, stream);
    } else {
      // Send join signal to trigger the other side to create an offer
      await sendSignal("join", { joined: true, reconnect: true }, targetUserId);
    }
  }, [userId, createOffer, sendSignal]);

  // Mark as viewer (receive-only) - sets initialized without media
  const markAsViewer = useCallback(() => {
    dlog("[markAsViewer] Setting initialized for receive-only mode");
    setIsInitialized(true);
  }, []);

  // Change video quality dynamically (host only) — replaces video track on all peers
  const changeVideoQuality = useCallback(async (newResolution: VideoResolution) => {
    const stream = localStreamRef.current;
    if (!stream) return;

    dlog(`[changeVideoQuality] Switching to ${newResolution.width}x${newResolution.height}`);

    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        // Kamera wybrana w poczekalni albo w ustawieniach pokoju (wcześniej zawsze domyślna „user”).
        video: videoConstraint({ width: { ideal: newResolution.width }, height: { ideal: newResolution.height } }),
      });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) throw new Error("No video track obtained");

      // Preserve enabled state
      const oldVideoTrack = stream.getVideoTracks()[0];
      const wasEnabled = oldVideoTrack?.enabled ?? true;
      newVideoTrack.enabled = wasEnabled;

      // Replace in local stream
      if (oldVideoTrack) stream.removeTrack(oldVideoTrack);
      stream.addTrack(newVideoTrack);

      // Replace in all peer connections
      const promises: Promise<void>[] = [];
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find(s => s.track?.kind === "video");
        if (sender) {
          promises.push(sender.replaceTrack(outgoing(newVideoTrack)).catch(err => {
            console.warn("[changeVideoQuality] replaceTrack failed:", err);
          }));
        }
      });
      await Promise.all(promises);

      // Stop old track
      if (oldVideoTrack) oldVideoTrack.stop();

      setLocalStream(stream);
      localStreamRef.current = stream;
      dlog(`[changeVideoQuality] Switched to ${newResolution.width}x${newResolution.height} successfully`);
    } catch (err) {
      console.error("[changeVideoQuality] Failed:", err);
      setError("Nie można zmienić jakości wideo.");
    }
  }, []);

  // EXLIVE (19.12.2026): zmiana kamery albo mikrofonu w trakcie rozmowy — nowa ścieżka z wybranego urządzenia
  // i replaceTrack u wszystkich połączeń, bez ponownego łączenia. Stan wyciszenia / wyłączenia obrazu zostaje.
  const switchDevice = useCallback(async ({ cam, mic }: { cam?: string; mic?: string }) => {
    const stream = localStreamRef.current;
    if (!stream) return false;
    const swap = async (kind: "video" | "audio", deviceId: string) => {
      const constraint = kind === "video"
        ? { ...videoConstraint(), deviceId: { exact: deviceId } }
        : { ...audioConstraint({ echoCancellation: true, noiseSuppression: true }), deviceId: { exact: deviceId } };
      const fresh = await navigator.mediaDevices.getUserMedia(kind === "video" ? { video: constraint } : { audio: constraint });
      const next = kind === "video" ? fresh.getVideoTracks()[0] : fresh.getAudioTracks()[0];
      if (!next) throw new Error("Brak ścieżki z wybranego urządzenia");
      const old = kind === "video" ? stream.getVideoTracks()[0] : stream.getAudioTracks()[0];
      next.enabled = old?.enabled ?? true;
      const screen = screenStreamRef.current?.getVideoTracks()[0] ?? null;
      const tasks: Promise<void>[] = [];
      peerConnectionsRef.current.forEach((pc, peerId) => {
        if (pc.connectionState === "closed") return;
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === kind && s.track !== screen
          && (kind === "audio" || (!!old && (s.track === old || s.track === outgoing(old))) || s.track === videoOverrideRef.current || s.track === blackTrackRef.current));
        if (!sender) return;
        // Obraz: z tłem kamery wysyłany jest obraz przetworzony — silnik tła sam przejdzie na nową kamerę.
        const send = kind === "video" ? outgoing(next) : next;
        if (sender.track !== send) tasks.push(sender.replaceTrack(send).catch((err) => console.warn(`[switchDevice] replaceTrack failed for ${peerId}:`, err)));
      });
      if (old) stream.removeTrack(old);
      stream.addTrack(next);
      await Promise.all(tasks);
      old?.stop();
    };
    try {
      if (cam) await swap("video", cam);
      if (mic) await swap("audio", mic);
      setLocalStream(stream);
      localStreamRef.current = stream;
      return true;
    } catch (err) {
      console.error("[switchDevice] Failed:", err);
      setError("Nie udało się przełączyć urządzenia. Sprawdź, czy nie jest zajęte przez inny program.");
      return false;
    }
  }, []);

  // Close a specific peer connection and clean up associated state
  const closePeerConnection = useCallback((peerId: string) => {
    const pc = peerConnectionsRef.current.get(peerId);
    if (pc) {
      pc.close();
      peerConnectionsRef.current.delete(peerId);
    }
    pendingCandidatesRef.current.delete(peerId);
    primaryStreamIdsRef.current.delete(peerId);
    remoteScreenIds.current.delete(peerId);
  }, []);

  /** Sends a processed picture instead of the camera (or the camera again with null), without renegotiating. */
  const setVideoOverride = useCallback((track: MediaStreamTrack | null, hold = false) => {
    const previous = videoOverrideRef.current;
    videoOverrideRef.current = track;
    videoHoldRef.current = hold;
    const camera = localStreamRef.current?.getVideoTracks()[0] ?? null;
    const black = blackTrackRef.current;
    const next = track ?? (hold ? blackTrack() : camera);
    const screen = screenStreamRef.current?.getVideoTracks()[0] ?? null;
    if (!next) return;
    peerConnectionsRef.current.forEach((pc, peerId) => {
      if (pc.connectionState === "closed") return;
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === "video" && s.track !== screen && (s.track === camera || s.track === previous || s.track === track || s.track === black));
      if (sender && sender.track !== next) {
        sender.replaceTrack(next).catch((err) => console.warn(`[camera background] replaceTrack failed for ${peerId}:`, err));
      }
    });
  }, []);

  return {
    setVideoOverride,
    localStream,
    screenStream,
    isMuted,
    isVideoOff,
    isScreenSharing,
    isInitialized,
    error,
    peerStates,
    initializeMedia,
    setExistingStream,
    markAsViewer,
    handleSignal,
    connectToParticipants,
    toggleMute,
    toggleVideo,
    toggleScreenShare,
    cleanup,
    reconnectToPeer,
    changeVideoQuality,
    switchDevice,
    closePeerConnection,
  };
};
