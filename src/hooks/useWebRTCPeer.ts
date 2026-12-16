import { useState, useCallback, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { RoomSignal, RoomParticipant } from "./useRoomSignaling";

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
}

// No participant limit for mesh topology
export const MAX_MESH_PARTICIPANTS = 999;

// Default ICE servers (fallback when DB has no TURN config)
// Port 3478 = long-term credentials (username+password), Port 3480 = shared secret (HMAC)
const DEFAULT_TURN_URL = "relay18.expressturn.com:3478";
const DEFAULT_TURNS_URL = "relay18.expressturn.com:5349";
const DEFAULT_TURN_USERNAME = "000000002086949335";
const DEFAULT_TURN_CREDENTIAL = "WwT/SpAoErntiMuxtwh1Sljdcfw=";

// Fallback relay hosts — tested sequentially if primary fails
const TURN_RELAY_HOSTS = [
  "relay18.expressturn.com",
  "relay1.expressturn.com",
  "relay2.expressturn.com",
  "relay3.expressturn.com",
  "relay4.expressturn.com",
  "relay5.expressturn.com",
  "global.expressturn.com",
];

// Test a single TURN host for relay candidate availability (timeout 2.5s)
async function testTurnHost(
  host: string,
  port: string,
  username: string,
  credential: string
): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: `turn:${host}:${port}`, username, credential }],
        iceCandidatePoolSize: 0,
      });
      pc.addTransceiver("audio");
      let resolved = false;
      const finish = (result: boolean) => {
        if (resolved) return;
        resolved = true;
        pc.close();
        resolve(result);
      };
      const timeout = setTimeout(() => finish(false), 2500);
      pc.onicecandidate = (e) => {
        if (e.candidate && e.candidate.candidate.includes("typ relay")) {
          clearTimeout(timeout);
          finish(true);
        }
        if (!e.candidate) {
          clearTimeout(timeout);
          finish(false);
        }
      };
      pc.createOffer()
        .then((o) => pc.setLocalDescription(o))
        .catch(() => { clearTimeout(timeout); finish(false); });
    } catch {
      resolve(false);
    }
  });
}

// TURN cache key for sessionStorage — valid for the whole browser session
const TURN_CACHE_KEY = "webrtc_turn_active_host";

function getCachedTurnHost(): string | null {
  try {
    const raw = sessionStorage.getItem(TURN_CACHE_KEY);
    if (!raw) return null;
    const { host } = JSON.parse(raw);
    return host || null;
  } catch {}
  return null;
}

function setCachedTurnHost(host: string) {
  try {
    sessionStorage.setItem(TURN_CACHE_KEY, JSON.stringify({ host, ts: Date.now() }));
  } catch {}
}

// Find first active relay host — test ALL in parallel via Promise.race
async function findActiveRelayHost(
  hosts: string[],
  port: string,
  username: string,
  credential: string
): Promise<string | null> {
  if (hosts.length === 0) return null;
  console.log(`[ICE] Racing ${hosts.length} hosts in parallel...`);

  // Race all hosts — first successful one wins
  return new Promise<string | null>((resolve) => {
    let resolved = false;
    let failCount = 0;
    const total = hosts.length;

    hosts.forEach(async (host) => {
      const ok = await testTurnHost(host, port, username, credential);
      if (resolved) return;
      if (ok) {
        resolved = true;
        console.log(`[ICE] Winner: ${host}:${port} ✅`);
        resolve(host);
      } else {
        failCount++;
        if (failCount >= total) {
          console.log(`[ICE] All ${total} hosts failed ❌`);
          resolve(null);
        }
      }
    });
  });
}

// Generate ephemeral TURN credentials using HMAC-SHA1 (TURN REST API / RFC 7635)
async function generateTurnCredentials(
  sharedSecret: string,
  identifer: string
): Promise<{ username: string; credential: string }> {
  const ttl = 86400; // 24 hours
  const timestamp = Math.floor(Date.now() / 1000) + ttl;
  const turnUsername = `${timestamp}:${identifer}`;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(sharedSecret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(turnUsername)
  );
  const credential = btoa(
    String.fromCharCode(...new Uint8Array(signature))
  );

  return { username: turnUsername, credential };
}

// Diagnostic: simplified — runs after active host is chosen
let turnDiagRan = false;
async function runTurnDiagnostic(iceServers: RTCIceServer[]) {
  if (turnDiagRan) return;
  turnDiagRan = true;

  try {
    const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 0 });
    pc.addTransceiver("audio");
    const candidates: string[] = [];
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 5000);
      pc.onicecandidate = (e) => {
        if (e.candidate) candidates.push(e.candidate.candidate);
        if (!e.candidate) { clearTimeout(timeout); resolve(); }
      };
      pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => { clearTimeout(timeout); resolve(); });
    });
    const hasRelay = candidates.some((c) => c.includes("typ relay"));
    console.log(`[TURN Diag] Candidates: ${candidates.length}, Relay: ${hasRelay ? "✅ YES" : "❌ NO"}`);
    pc.close();
  } catch (e) {
    console.error("[TURN Diag] Error:", e);
  }
}

function buildIceServers(
  turnUrl: string,
  turnsUrl: string,
  username: string,
  credential: string
): RTCIceServer[] {
  // Extract hostname without port for additional firewall-friendly entries
  const host = turnUrl.split(":")[0];
  return [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    // Primary: UDP
    { urls: `turn:${turnUrl}`, username, credential },
    // TCP fallback on same port
    { urls: `turn:${turnUrl}?transport=tcp`, username, credential },
    // TURNS (TLS) fallback
    { urls: `turns:${turnsUrl}`, username, credential },
    // Additional: port 80 and 443 for restrictive firewalls (dynamic host)
    { urls: `turn:${host}:80?transport=tcp`, username, credential },
    { urls: `turns:${host}:443`, username, credential },
  ];
}

/**
 * ICE servers for a one-to-one chat call: the same TURN settings the meeting room uses
 * (shared secret → ephemeral credentials, saved static credentials, or the built-in defaults).
 */
export async function fetchIceServers(userId: string): Promise<RTCIceServer[]> {
  const map: Record<string, string> = {};
  try {
    const { data } = await supabase
      .from("app_settings")
      .select("setting_key, setting_value")
      .in("setting_key", ["TURN_SERVER_URL", "TURNS_SERVER_URL", "TURN_SHARED_SECRET", "TURN_USERNAME", "TURN_CREDENTIAL"]);
    (data || []).forEach((s) => { if (s.setting_value) map[s.setting_key] = s.setting_value; });
  } catch { /* defaults below */ }
  let url = map["TURN_SERVER_URL"] || DEFAULT_TURN_URL;
  const turnsUrl = map["TURNS_SERVER_URL"] || DEFAULT_TURNS_URL;
  if (map["TURN_SHARED_SECRET"]) {
    const creds = await generateTurnCredentials(map["TURN_SHARED_SECRET"], userId);
    url = url.replace(/:3478([^0-9]|$)/, ":3480$1");
    return buildIceServers(url, turnsUrl, creds.username, creds.credential);
  }
  if (map["TURN_USERNAME"] && map["TURN_CREDENTIAL"]) return buildIceServers(url, turnsUrl, map["TURN_USERNAME"], map["TURN_CREDENTIAL"]);
  return buildIceServers(DEFAULT_TURN_URL, DEFAULT_TURNS_URL, DEFAULT_TURN_USERNAME, DEFAULT_TURN_CREDENTIAL);
}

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
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ]);
  const iceServersFetchedRef = useRef(false);

  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidate[]>>(new Map());
  const disconnectTimersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  // "Tło kamery": a processed picture sent instead of the camera track (null = the camera itself)
  const videoOverrideRef = useRef<MediaStreamTrack | null>(null);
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
    return (videoHoldRef.current && blackTrack()) || track;
  };
  const screenStreamRef = useRef<MediaStream | null>(null);
  const isScreenSharingRef = useRef(false);
  // Track when we're making an offer - for polite peer pattern
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  // Queue for join signals that arrive before initialization
  const pendingJoinSignalsRef = useRef<RoomSignal[]>([]);
  const pendingJoinTimerRef = useRef<NodeJS.Timeout | null>(null);
  // Queue for offer signals that arrive before media is ready
  const pendingOfferSignalsRef = useRef<{ fromUserId: string; offer: RTCSessionDescriptionInit }[]>([]);
  // Track each peer's primary (camera) stream ID to distinguish from screen share streams
  const primaryStreamIdsRef = useRef<Map<string, string>>(new Map());

  // Fetch TURN credentials from app_settings and generate ephemeral credentials
  useEffect(() => {
    if (iceServersFetchedRef.current) return;
    iceServersFetchedRef.current = true;

    (async () => {
      try {
        const { data } = await supabase
          .from("app_settings")
          .select("setting_key, setting_value")
          .in("setting_key", [
            "TURN_SERVER_URL", "TURNS_SERVER_URL",
            "TURN_SHARED_SECRET", "TURN_USERNAME", "TURN_CREDENTIAL",
          ]);

        const map: Record<string, string> = {};
        if (data) {
          data.forEach((s) => { if (s.setting_value) map[s.setting_key] = s.setting_value; });
        }

        let url = map["TURN_SERVER_URL"] || DEFAULT_TURN_URL;
        let turnsUrl = map["TURNS_SERVER_URL"] || DEFAULT_TURNS_URL;

        let turnUser: string;
        let turnCred: string;

        if (map["TURN_SHARED_SECRET"]) {
          // Preferred: generate ephemeral credentials from shared secret
          const creds = await generateTurnCredentials(map["TURN_SHARED_SECRET"], userId);
          turnUser = creds.username;
          turnCred = creds.credential;
          // Shared Secret requires port 3480 on ExpressTURN (not 3478)
          url = url.replace(/:3478([^0-9]|$)/, ":3480$1");
          turnsUrl = turnsUrl.replace(/:5349([^0-9]|$)/, ":5349$1"); // TURNS port stays 5349
          console.log("[ICE] Ephemeral creds debug:",
            "username=", turnUser,
            "credential_len=", turnCred.length,
            "credential_prefix=", turnCred.substring(0, 8) + "...",
            "URL=", url
          );
        } else if (map["TURN_USERNAME"] && map["TURN_CREDENTIAL"]) {
          // Legacy: static credentials explicitly set in DB
          turnUser = map["TURN_USERNAME"];
          turnCred = map["TURN_CREDENTIAL"];
          console.log("[ICE] Using legacy static TURN credentials from DB");
        } else {
          // Fallback: use DEFAULTS entirely (URL + credentials together)
          // If custom URL was set but no credentials, revert URL too to avoid mismatch
          if (map["TURN_SERVER_URL"] && map["TURN_SERVER_URL"] !== DEFAULT_TURN_URL) {
            console.warn("[ICE] Custom TURN URL detected but no credentials — reverting to default URL+credentials");
          }
          turnUser = DEFAULT_TURN_USERNAME;
          turnCred = DEFAULT_TURN_CREDENTIAL;
          url = DEFAULT_TURN_URL;
          turnsUrl = DEFAULT_TURNS_URL;
          console.log("[ICE] Using default static TURN credentials with default URLs");
        }

        // === Start immediately on cached/primary host; probe alternatives in background ===
        const primaryHost = url.split(":")[0];
        const port = url.split(":")[1] || "3478";

        const cachedHost = getCachedTurnHost();
        const startHost = cachedHost || primaryHost;
        iceServersRef.current = buildIceServers(
          `${startHost}:${port}`,
          `${startHost}:5349`,
          turnUser,
          turnCred
        );
        console.log(`[ICE] TURN config ready (immediate): ${startHost}:${port}`);

        if (!cachedHost) {
          // Background probe — does not block joining the room
          const allHosts = [primaryHost, ...TURN_RELAY_HOSTS.filter((h) => h !== primaryHost)];
          findActiveRelayHost(allHosts, port, turnUser, turnCred)
            .then((activeHost) => {
              if (!activeHost) {
                console.warn("[ICE] No active TURN relay found in background probe");
                return;
              }
              setCachedTurnHost(activeHost);
              if (activeHost !== startHost) {
                iceServersRef.current = buildIceServers(
                  `${activeHost}:${port}`,
                  `${activeHost}:5349`,
                  turnUser,
                  turnCred
                );
                console.log(`[ICE] Switched to relay: ${activeHost}:${port}`);
              }
            })
            .catch((e) => console.warn("[ICE] Background relay probe failed", e));
        }
      } catch (err) {
        console.warn("[ICE] Failed to load TURN config, using STUN only", err);
      }
    })();
  }, [userId]);

  // Polite peer pattern - determines which peer yields in collision.
  // The peer that INITIATES the offer (host, or higher userId — see processJoinSignal)
  // must be IMPOLITE, so on collision exactly one side (the non-initiator) yields.
  const isPolite = useCallback(
    (otherUserId: string) => !(isHost || userId > otherUserId),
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

    console.log("Existing stream adopted (no re-request):", {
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
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: videoResolution.width }, height: { ideal: videoResolution.height } },
        audio: { echoCancellation: true, noiseSuppression: true },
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

      console.log("Media initialized successfully:", {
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
        console.log("Trying audio-only fallback...");
        const audioStream = await navigator.mediaDevices.getUserMedia({
          video: false,
          audio: { echoCancellation: true, noiseSuppression: true },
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
        console.log("Audio-only fallback successful");
        return audioStream;
      } catch (audioErr: any) {
        console.error("Audio-only fallback failed, trying video-only...");
        
        // Try video only as second fallback
        try {
          const videoStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user" },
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
          console.log("Video-only fallback successful");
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
    console.log(`[ICE] Creating peer for ${targetUserId} — ${servers.length} servers (${turnCount} TURN)`);
    runTurnDiagnostic(servers);
    const pc = new RTCPeerConnection({
      iceServers: servers,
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
      console.log(`[ICE] ${targetUserId}: ${state}`);
      
      // Update peer states for UI diagnostics
      setPeerStates(prev => {
        const m = new Map(prev);
        m.set(targetUserId, state);
        return m;
      });
      
      if (state === "connected" || state === "completed") {
        console.log(`[ICE] ✅ Successfully connected to ${targetUserId} via ${state}`);
        // Log selected ICE candidate pair for diagnostics
        try {
          pc.getStats().then(stats => {
            stats.forEach(report => {
              if (report.type === "candidate-pair" && report.state === "succeeded") {
                const localId = report.localCandidateId;
                const remoteId = report.remoteCandidateId;
                stats.forEach(candidateReport => {
                  if (candidateReport.id === localId || candidateReport.id === remoteId) {
                    console.log(`[ICE Candidate] ${targetUserId}: ${candidateReport.candidateType} ${candidateReport.protocol} ${candidateReport.address || candidateReport.ip}:${candidateReport.port}`);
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
        console.log(`[ICE] ❌ Connection failed to ${targetUserId}, attempting restart...`);
        // Log all gathered candidates for debugging relay availability
        try {
          pc.getStats().then(stats => {
            stats.forEach(report => {
              if (report.type === "local-candidate") {
                console.log(`[ICE Debug] Local candidate: ${report.candidateType} ${report.protocol} ${report.address || report.ip}:${report.port}`);
              }
            });
          });
        } catch (e) { /* stats not available */ }
        pc.restartIce();
      }
      if (state === "disconnected") {
        console.log(`[ICE] ⚠️ Disconnected from ${targetUserId}, waiting for recovery...`);
      }
    };

    // Handle ICE gathering state for debugging
    pc.onicegatheringstatechange = () => {
      console.log(`[ICE Gathering] ${targetUserId}: ${pc.iceGatheringState}`);
    };

    // Handle connection state changes
    pc.onconnectionstatechange = () => {
      const connState = pc.connectionState;
      console.log(`[Connection] ${targetUserId}: ${connState}`);
      
      if (connState === "failed") {
        console.log(`[Connection] Failed to ${targetUserId}, attempting ICE restart...`);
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
              console.log(`[Connection] ${targetUserId} still disconnected after 15s, removing stream`);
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
      console.log(`Received track from ${targetUserId}`, event.streams);
      if (event.streams && event.streams[0]) {
        const streamId = event.streams[0].id;
        const existingPrimaryId = primaryStreamIdsRef.current.get(targetUserId);

        if (!existingPrimaryId) {
          // First stream from this peer = camera
          primaryStreamIdsRef.current.set(targetUserId, streamId);
          onRemoteStream(targetUserId, event.streams[0]);
        } else if (streamId === existingPrimaryId) {
          // Same stream (track update) = camera
          onRemoteStream(targetUserId, event.streams[0]);
        } else {
          // Different stream = screen share
          console.log(`[ontrack] Screen stream from ${targetUserId}`);
          onRemoteScreenStream?.(targetUserId, event.streams[0]);
          // Listen for track end to clean up screen stream
          event.track.addEventListener('ended', () => {
            console.log(`[ontrack] Screen track ended from ${targetUserId}`);
            onRemoteScreenStreamRemoved?.(targetUserId);
          });
        }
      }
    };

    // Add local tracks to connection - use passed stream or ref
    const stream = streamToUse || localStreamRef.current;
    if (stream) {
      // Always add camera + audio tracks
      console.log(`Adding ${stream.getTracks().length} tracks to peer connection for ${targetUserId}`);
      stream.getTracks().forEach((track) => {
        pc.addTrack(outgoing(track), stream);
      });
      // If screen sharing is active, also add screen track as separate stream (dual-track)
      if (isScreenSharingRef.current && screenStreamRef.current) {
        const screenTrack = screenStreamRef.current.getVideoTracks()[0];
        if (screenTrack && screenTrack.readyState === 'live') {
          console.log(`[createPeerConnection] Also adding screen track to ${targetUserId}`);
          pc.addTrack(screenTrack, screenStreamRef.current);
        }
      }
    } else {
      console.log(`[createPeerConnection] No stream for ${targetUserId} (viewer/receive-only mode)`);
    }

    peerConnectionsRef.current.set(targetUserId, pc);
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
          console.log(`[createOffer] Skipping - already have active connection to ${targetUserId} (${state}/${sigState})`);
          return;
        }
      }
    }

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

      await sendSignal("offer", {
        sdp: offer.sdp,
        type: offer.type,
      }, targetUserId);

      console.log(`Sent offer to ${targetUserId}`);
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
      console.log(`[handleOffer] Received offer from ${fromUserId}`);
      console.log(`[handleOffer] Stream available: streamToUse=${!!streamToUse}, localStreamRef=${!!localStreamRef.current}, isInitialized=${isInitialized}`);
      
      // Queue offer if not initialized yet (viewer will be initialized via markAsViewer)
      if (!isInitialized) {
        console.log(`[handleOffer] Not initialized, queuing offer from ${fromUserId}`);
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
        console.log(`Ignoring colliding offer from ${fromUserId} (we are impolite)`);
        return;
      }
      
      // If we're "polite" and there's a collision, rollback our offer
      if (offerCollision && pc) {
        console.log(`Rolling back our offer for ${fromUserId} (we are polite)`);
        await pc.setLocalDescription({ type: "rollback" });
      }
      
      if (!pc) {
        pc = createPeerConnection(fromUserId, streamToUse);
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));

      // Process any pending ICE candidates
      const pendingCandidates = pendingCandidatesRef.current.get(fromUserId) || [];
      for (const candidate of pendingCandidates) {
        await pc.addIceCandidate(candidate);
      }
      pendingCandidatesRef.current.delete(fromUserId);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await sendSignal("answer", {
        sdp: answer.sdp,
        type: answer.type,
      }, fromUserId);

      console.log(`Sent answer to ${fromUserId}`);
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
        console.log(`[handleAnswer] Forcing renegotiation with ${fromUserId}`);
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
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      answerRetryRef.current.delete(fromUserId);

      // Process any pending ICE candidates
      const pendingCandidates = pendingCandidatesRef.current.get(fromUserId) || [];
      for (const candidate of pendingCandidates) {
        await pc.addIceCandidate(candidate);
      }
      pendingCandidatesRef.current.delete(fromUserId);

      console.log(`Processed answer from ${fromUserId}`);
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
      console.log(`[processJoinSignal] Not initialized for join from ${signal.from_user_id}, queuing for retry...`);
      pendingJoinSignalsRef.current = pendingJoinSignalsRef.current.filter(
        s => s.from_user_id !== signal.from_user_id
      );
      pendingJoinSignalsRef.current.push(signal);
      
      if (pendingJoinTimerRef.current) clearTimeout(pendingJoinTimerRef.current);
      pendingJoinTimerRef.current = setTimeout(() => {
        if (isInitialized) {
          const queued = [...pendingJoinSignalsRef.current];
          pendingJoinSignalsRef.current = [];
          console.log(`[pendingJoinTimer] Retrying ${queued.length} queued join signals`);
          queued.forEach(s => processJoinSignal(s));
        }
      }, 2000);
      return;
    }
    
    // Viewer (no local stream) should not create offers - only receive
    if (!currentStream) {
      console.log(`[processJoinSignal] No local stream (viewer mode), waiting for ${signal.from_user_id} to initiate`);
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
      if (state === "connected" && hasLiveTracks
          && !signal.signal_data?.retry && !signal.signal_data?.recovery && !signal.signal_data?.rejoin) {
        console.log(`[processJoinSignal] Keeping healthy connection to ${signal.from_user_id} (connected, has live tracks) — late join signal ignored`);
        return;
      }
      console.log(`[processJoinSignal] Closing existing connection to ${signal.from_user_id} (${state}, liveTracks: ${hasLiveTracks}, retry: ${!!signal.signal_data?.retry}) — peer re-joined`);
      existingPc.close();
      peerConnectionsRef.current.delete(signal.from_user_id);
      pendingCandidatesRef.current.delete(signal.from_user_id);
    }
    
    if (isHost || userId > signal.from_user_id) {
      console.log(`[processJoinSignal] Initiating connection to ${signal.from_user_id} (isHost: ${isHost}, userId: ${userId})`);
      await createOffer(signal.from_user_id, currentStream);
    } else {
      console.log(`[processJoinSignal] Waiting for ${signal.from_user_id} to initiate (they have higher userId)`);
    }
  }, [isInitialized, userId, isHost, createOffer]);

  // When isInitialized changes to true, process any queued join AND offer signals
  useEffect(() => {
    if (isInitialized) {
      // Process pending join signals
      if (pendingJoinSignalsRef.current.length > 0) {
        const queued = [...pendingJoinSignalsRef.current];
        pendingJoinSignalsRef.current = [];
        console.log(`[isInitialized effect] Processing ${queued.length} queued join signals`);
        queued.forEach(signal => processJoinSignal(signal));
      }
      // Process pending offer signals
      if (pendingOfferSignalsRef.current.length > 0) {
        const queuedOffers = [...pendingOfferSignalsRef.current];
        pendingOfferSignalsRef.current = [];
        console.log(`[isInitialized effect] Processing ${queuedOffers.length} queued offer signals`);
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
    console.log(`Connecting to ${participants.length} participants with stream:`, !!stream);
    
    for (const participant of participants) {
      if (participant.user_id !== userId) {
        console.log(`Creating offer for participant: ${participant.user_id}`);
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
      console.log("[toggleMute] No audio tracks found, requesting microphone dynamically...");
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
              console.log(`[toggleMute] Added audio track to peer ${peerId}`);
            } catch (err) {
              console.warn(`[toggleMute] Failed to add audio track to peer ${peerId}:`, err);
            }
          }
        });

        setIsMuted(false);
        console.log("[toggleMute] Microphone added dynamically");
      } catch (err) {
        console.error("[toggleMute] Failed to add audio track:", err);
        setError("Nie można włączyć mikrofonu. Sprawdź uprawnienia przeglądarki.");
      }
    }
  }, []);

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
      console.log("[toggleVideo] No video tracks found, requesting camera dynamically...");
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
              console.log(`[toggleVideo] Added video track to peer ${peerId}`);
            } catch (err) {
              console.warn(`[toggleVideo] Failed to add video track to peer ${peerId}:`, err);
            }
          }
        });

        setIsVideoOff(false);
        console.log("[toggleVideo] Camera added dynamically");
      } catch (err) {
        console.error("[toggleVideo] Failed to add video track:", err);
        setError("Nie można włączyć kamery. Sprawdź uprawnienia przeglądarki.");
      }
    }
  }, []);

  // Toggle screen share — dual-track: camera stays on sender 1, screen added as sender 2
  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharing) {
      // === STOP SCREEN SHARING ===
      const oldScreenStream = screenStreamRef.current;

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
              await sendSignal('offer', { sdp: offer.sdp, type: offer.type }, peerId);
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
              await sendSignal('offer', { sdp: offer.sdp, type: offer.type }, peerId);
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
                await sendSignal('offer', { sdp: offer.sdp, type: offer.type }, peerId);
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
      console.log("[useWebRTCPeer] Already cleaning up, skipping duplicate call");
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
      if (screenStream) {
        screenStream.getTracks().forEach((track) => track.stop());
      }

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

      setLocalStream(null);
      localStreamRef.current = null;
      setScreenStream(null);
      setIsInitialized(false);
    } finally {
      isCleaningUpRef.current = false;
    }
  }, [screenStream]);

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
              console.log(`[recovery:viewer] ${forceViewerRecovery ? 'Forced mobile' : 'Dead tracks'} recovery from ${peerId} (ice: ${iceState}), forcing full reconnect`);
              pc.close();
              peerConnectionsRef.current.delete(peerId);
              pendingCandidatesRef.current.delete(peerId);
              needsReconnect = true;
            } else if (iceState === "disconnected" || iceState === "failed") {
              console.log(`[recovery:viewer] Restarting ICE for ${peerId} (state: ${iceState})`);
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
          console.log("[recovery:viewer] Re-sending join signal to trigger reconnection");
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
        console.log("[recovery] Screen sharing active — skipping media re-acquisition, checking ICE only");
        for (const [peerId, pc] of peerConnectionsRef.current) {
          if (pc.connectionState === "closed") continue;
          if (pc.iceConnectionState === "disconnected" || pc.iceConnectionState === "failed") {
            console.log(`[recovery] Restarting ICE for ${peerId}`);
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
            console.log(`[recovery] Restarting ICE for ${peerId}`);
            pc.restartIce();
          }
        }
        console.log("[recovery] All tracks alive, no recovery needed");
        isRecovering = false;
        return;
      }

      console.log(`[recovery] ${deadTracks.length}/${allTracks.length} dead tracks, mutedByBrowser=${mutedByBrowser}, forceRecovery=${forceRecovery}`);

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
            console.log(`[recovery] Restarting ICE for ${peerId}`);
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
            console.log(`[recovery:p2p] Dead receiver tracks from ${peerId}, forcing reconnect`);
            pc.close();
            peerConnectionsRef.current.delete(peerId);
            pendingCandidatesRef.current.delete(peerId);
            needsReconnect = true;
          }
        }

        if (needsReconnect) {
          console.log("[recovery:p2p] Re-sending join signal");
          sendSignal("join", { joined: true, recovery: true }).catch(() => {});
        }

        // Stop old tracks
        allTracks.forEach(t => { try { t.stop(); } catch {} });

        setLocalStream(newStream);
        localStreamRef.current = newStream;
        setIsMuted(wasMuted);
        setIsVideoOff(wasVideoOff);

        console.log("[recovery] Media recovered successfully");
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
              console.log("[recovery:retry] Still missing streams after 3s, retrying...");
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
  const reconnectToPeer = useCallback(async (targetUserId: string) => {
    console.log(`[reconnectToPeer] Reconnecting to ${targetUserId}...`);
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
      await sendSignal("join", { joined: true, reconnect: true });
    }
  }, [userId, createOffer, sendSignal]);

  // Mark as viewer (receive-only) - sets initialized without media
  const markAsViewer = useCallback(() => {
    console.log("[markAsViewer] Setting initialized for receive-only mode");
    setIsInitialized(true);
  }, []);

  // Change video quality dynamically (host only) — replaces video track on all peers
  const changeVideoQuality = useCallback(async (newResolution: VideoResolution) => {
    const stream = localStreamRef.current;
    if (!stream) return;

    console.log(`[changeVideoQuality] Switching to ${newResolution.width}x${newResolution.height}`);

    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: newResolution.width }, height: { ideal: newResolution.height } },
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
      console.log(`[changeVideoQuality] Switched to ${newResolution.width}x${newResolution.height} successfully`);
    } catch (err) {
      console.error("[changeVideoQuality] Failed:", err);
      setError("Nie można zmienić jakości wideo.");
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
    closePeerConnection,
  };
};
