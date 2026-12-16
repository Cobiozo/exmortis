import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Mic, MicOff, Video, VideoOff, AlertCircle, Volume2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SPEAKER_STORAGE_KEY, deviceLabels, playTestTone } from "@/lib/meetingDevices";
import { cn } from "@/lib/utils";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { BackgroundPicker, BackgroundSettings } from "./BackgroundPicker";
import { CameraBackgroundPicker } from "./CameraBackgroundPicker";
import { useCameraBackground } from "@/hooks/useCameraBackground";

interface MediaSettings {
  startWithAudioMuted: boolean;
  startWithVideoMuted: boolean;
}

interface PreFlightCheckProps {
  onReady: (settings: MediaSettings, background?: BackgroundSettings, stream?: MediaStream | null, goLive?: boolean) => void;
  onCancel: () => void;
  roomName: string;
  roomId?: string;
  displayName: string;
  avatarUrl?: string;
  isHost?: boolean;
  hasExistingBackground?: boolean;
  /** Host entering a room that is not live yet: offer "prepare" and "go live" */
  canGoLive?: boolean;
  startWithAudioMuted?: boolean;
  startWithVideoMuted?: boolean;
  /** Account id (or a stable guest key): the own background picture is kept per person. */
  userKey?: string;
}

export const PreFlightCheck = ({
  onReady,
  onCancel,
  roomName,
  roomId,
  displayName,
  avatarUrl,
  isHost = false,
  hasExistingBackground = false,
  canGoLive = false,
  startWithAudioMuted = true,
  startWithVideoMuted = true,
  userKey = "guest",
}: PreFlightCheckProps) => {
  const { t } = useTranslation();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [hasCamera, setHasCamera] = useState<boolean | null>(null);
  const [hasMic, setHasMic] = useState<boolean | null>(null);
  const [isCameraOn, setIsCameraOn] = useState(!startWithVideoMuted);
  const [isMicOn, setIsMicOn] = useState(!startWithAudioMuted);
  const [error, setError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [backgroundSettings, setBackgroundSettings] = useState<BackgroundSettings>({ type: null, value: null });
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState<string>("");
  const [micId, setMicId] = useState<string>("");
  const [speakerId, setSpeakerId] = useState<string>(() => sessionStorage.getItem(SPEAKER_STORAGE_KEY) || "default");
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const fullStreamRef = useRef<MediaStream | null>(null);
  const hasJoinedRef = useRef(false);

  // Get initials for avatar
  const initials = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "??";

  // Check available devices
  useEffect(() => {
    const checkDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter((d) => d.kind === "videoinput");
        const audioDevices = devices.filter((d) => d.kind === "audioinput");
        setHasCamera(videoDevices.length > 0);
        setHasMic(audioDevices.length > 0);
      } catch (err) {
        console.error("Error enumerating devices:", err);
        setHasCamera(false);
        setHasMic(false);
      }
    };

    checkDevices();
  }, []);

  // Setup audio level monitoring for a stream
  const setupAudioMonitoring = useCallback((mediaStream: MediaStream) => {
    if (mediaStream.getAudioTracks().length === 0) return;

    try {
      if (!audioContextRef.current || audioContextRef.current.state === "closed") {
        audioContextRef.current = new AudioContext();
      }

      const audioContext = audioContextRef.current;
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      const source = audioContext.createMediaStreamSource(mediaStream);
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (analyserRef.current) {
          analyserRef.current.getByteFrequencyData(dataArray);
          const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
          setAudioLevel(Math.min(100, (average / 128) * 100));
          animationFrameRef.current = requestAnimationFrame(updateLevel);
        }
      };
      updateLevel();
    } catch (err) {
      console.error("Error setting up audio monitoring:", err);
    }
  }, []);

  // One-time full stream request on mount (when devices are detected)
  useEffect(() => {
    if (hasCamera === null || hasMic === null) return;

    let cancelled = false;

    const requestFullStream = async () => {
      try {
        setError(null);

        const constraints: MediaStreamConstraints = {};
        if (hasCamera) {
          constraints.video = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };
        }
        if (hasMic) {
          constraints.audio = { echoCancellation: true, noiseSuppression: true };
        }

        if (!hasCamera && !hasMic) {
          setIsInitializing(false);
          return;
        }

        // Single getUserMedia call for both audio + video
        let mediaStream: MediaStream;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err: any) {
          console.warn("Full getUserMedia failed, trying fallbacks:", err);
          // Fallback 1: audio only
          if (hasCamera && hasMic) {
            try {
              mediaStream = await navigator.mediaDevices.getUserMedia({
                video: false,
                audio: { echoCancellation: true, noiseSuppression: true },
              });
              setError(t("videoRoom.cameraUnavailable", "Kamera niedostępna - używam tylko mikrofonu"));
            } catch {
              // Fallback 2: video only
              try {
                mediaStream = await navigator.mediaDevices.getUserMedia({
                  video: { facingMode: "user" },
                  audio: false,
                });
                setError(t("videoRoom.micUnavailable", "Mikrofon niedostępny - używam tylko kamery"));
              } catch (finalErr: any) {
                console.error("All media fallbacks failed:", finalErr);
                setError(
                  t("videoRoom.preFlightMediaError", "Nie można uzyskać dostępu do kamery lub mikrofonu. Sprawdź uprawnienia przeglądarki.")
                );
                setIsInitializing(false);
                return;
              }
            }
          } else {
            setError(
              t("videoRoom.preFlightMediaError", "Nie można uzyskać dostępu do kamery lub mikrofonu. Sprawdź uprawnienia przeglądarki.")
            );
            setIsInitializing(false);
            return;
          }
        }

        if (cancelled) {
          mediaStream.getTracks().forEach(t => t.stop());
          return;
        }

        // Set initial track.enabled based on default mute states
        // Tracks exist but are disabled - this is the key difference!
        mediaStream.getVideoTracks().forEach(t => { t.enabled = !startWithVideoMuted; });
        mediaStream.getAudioTracks().forEach(t => { t.enabled = !startWithAudioMuted; });

        fullStreamRef.current = mediaStream;
        setStream(mediaStream);
        setCameraId(mediaStream.getVideoTracks()[0]?.getSettings().deviceId || "");
        setMicId(mediaStream.getAudioTracks()[0]?.getSettings().deviceId || "");
        try { setDevices(await navigator.mediaDevices.enumerateDevices()); } catch { /* list stays empty */ }

        if (videoRef.current && !startWithVideoMuted) {
          videoRef.current.srcObject = mediaStream;
        }

        // Setup audio monitoring
        setupAudioMonitoring(mediaStream);

        setIsInitializing(false);
      } catch (err: any) {
        console.error("Error in requestFullStream:", err);
        setError(
          t("videoRoom.preFlightMediaError", "Nie można uzyskać dostępu do kamery lub mikrofonu. Sprawdź uprawnienia przeglądarki.")
        );
        setIsInitializing(false);
      }
    };

    requestFullStream();

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCamera, hasMic]);

  // Toggle mic - just change track.enabled (no new getUserMedia!)
  useEffect(() => {
    const s = fullStreamRef.current;
    if (!s) return;
    s.getAudioTracks().forEach(t => { t.enabled = isMicOn; });
    // Update audio level display
    if (isMicOn) {
      setAudioLevel(0);
    } else {
      setAudioLevel(0);
    }
  }, [isMicOn]);

  // Toggle camera - just change track.enabled
  useEffect(() => {
    const s = fullStreamRef.current;
    if (!s) return;
    s.getVideoTracks().forEach(t => { t.enabled = isCameraOn; });
    if (videoRef.current) {
      videoRef.current.srcObject = isCameraOn && s.getVideoTracks().length > 0 ? s : null;
    }
  }, [isCameraOn]);

  // Keep the preview attached after a camera change
  useEffect(() => {
    if (videoRef.current && stream && isCameraOn && stream.getVideoTracks().length > 0) {
      videoRef.current.srcObject = stream;
    }
  }, [stream, isCameraOn]);

  // Swap one track for the chosen camera or microphone; the rest of the stream stays
  const switchDevice = async (kind: "video" | "audio", deviceId: string) => {
    const current = fullStreamRef.current;
    try {
      const fresh = await navigator.mediaDevices.getUserMedia(
        kind === "video"
          ? { video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } }
          : { audio: { deviceId: { exact: deviceId }, echoCancellation: true, noiseSuppression: true } }
      );
      const track = kind === "video" ? fresh.getVideoTracks()[0] : fresh.getAudioTracks()[0];
      if (!track) return;
      track.enabled = kind === "video" ? isCameraOn : isMicOn;
      const kept = (current?.getTracks() || []).filter(t => t.kind !== kind);
      (current?.getTracks() || []).filter(t => t.kind === kind).forEach(t => t.stop());
      const next = new MediaStream([...kept, track]);
      fullStreamRef.current = next;
      setStream(next);
      if (kind === "video") setCameraId(deviceId);
      else {
        setMicId(deviceId);
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        setupAudioMonitoring(next);
      }
      setError(null);
    } catch (err) {
      console.error("Device switch failed:", err);
      setError(kind === "video"
        ? "Nie udało się włączyć wybranej kamery."
        : "Nie udało się włączyć wybranego mikrofonu.");
    }
  };

  const chooseSpeaker = (id: string) => {
    setSpeakerId(id);
    sessionStorage.setItem(SPEAKER_STORAGE_KEY, id);
  };

  const cameras = devices.filter(d => d.kind === "videoinput" && d.deviceId);
  const mics = devices.filter(d => d.kind === "audioinput" && d.deviceId);
  const speakers = devices.filter(d => d.kind === "audiooutput" && d.deviceId);
  const cameraNames = deviceLabels(cameras);
  const micNames = deviceLabels(mics);
  const speakerNames = deviceLabels(speakers);

  // Cleanup on unmount - only stop stream if component unmounts without joining
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (audioContextRef.current) {
        try { audioContextRef.current.close(); } catch {}
      }
      // Only stop stream if user didn't join (cancel button)
      if (!hasJoinedRef.current && fullStreamRef.current) {
        fullStreamRef.current.getTracks().forEach(t => t.stop());
        fullStreamRef.current = null;
      }
    };
  }, []);

  // Handle ready - pass the FULL stream (with both track types) to parent
  const handleReady = (goLive = false) => {
    hasJoinedRef.current = true;
    
    // Stop audio monitoring but do NOT stop the media stream
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch {}
      audioContextRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    // Pass the full stream - it has both audio and video tracks (even if disabled)
    onReady({
      startWithAudioMuted: !isMicOn,
      startWithVideoMuted: !isCameraOn,
    }, isHost ? backgroundSettings : undefined, fullStreamRef.current, goLive);
  };

  const showBackground = isHost && !!roomId && !hasExistingBackground;

  // "Tło kamery": the preview shows exactly what others will see
  const cameraBackground = useCameraBackground({ stream, userKey });
  const previewStream = cameraBackground.viewStream;
  useEffect(() => {
    if (videoRef.current && previewStream && isCameraOn && previewStream.getVideoTracks().length > 0 && videoRef.current.srcObject !== previewStream) {
      videoRef.current.srcObject = previewStream;
    }
  }, [previewStream, isCameraOn]);

  return (
    <div className="flex h-full items-start md:items-center justify-center bg-background overflow-y-auto p-3 md:p-6 eq-preflight">
      <div className="w-full max-w-5xl rounded-2xl border bg-card shadow-xl p-4 md:p-6" data-testid="preflight-check">
        <h2 className="text-xl font-semibold">Sprawdź kamerę i mikrofon.</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Nie jesteś jeszcze na żywo. Obraz z kamery widzisz tylko Ty.
          <span className="block truncate">{roomName}</span>
        </p>

        <div className={cn("mt-4 grid gap-6", "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]")}>
          <div className="space-y-4 min-w-0">
            {/* Preview */}
            <div className="relative w-full aspect-[4/3] sm:aspect-video bg-slate-900 rounded-xl overflow-hidden">
              {isCameraOn && stream && stream.getVideoTracks().length > 0 ? (
                <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover webrtc-no-mirror" />
              ) : (
                <div className="flex flex-col items-center justify-center h-full gap-2 px-3 pb-[68px]">
                  <Avatar className="w-20 h-20">
                    <AvatarImage src={avatarUrl} />
                    <AvatarFallback className="text-2xl">{initials}</AvatarFallback>
                  </Avatar>
                  <span className="max-w-full truncate text-slate-300 text-sm">{displayName}</span>
                </div>
              )}
              <div className="absolute bottom-3 left-0 right-0 flex items-center justify-center gap-3">
                <Button
                  variant={isCameraOn ? "secondary" : "destructive"}
                  size="icon"
                  onClick={() => setIsCameraOn(!isCameraOn)}
                  disabled={hasCamera === false}
                  aria-label={isCameraOn ? "Wyłącz kamerę" : "Włącz kamerę"}
                  className="w-12 h-12 rounded-full"
                >
                  {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                </Button>
                <Button
                  variant={isMicOn ? "secondary" : "destructive"}
                  size="icon"
                  onClick={() => setIsMicOn(!isMicOn)}
                  disabled={hasMic === false}
                  aria-label={isMicOn ? "Wyłącz mikrofon" : "Włącz mikrofon"}
                  className="w-12 h-12 rounded-full"
                >
                  {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                </Button>
              </div>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {/* Devices */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm font-medium"><Video className="w-4 h-4" /> Urządzenia wideo</label>
              <Select value={cameraId} onValueChange={(v) => switchDevice("video", v)} disabled={cameras.length === 0}>
                <SelectTrigger aria-label="Urządzenia wideo">
                  <SelectValue placeholder={hasCamera === false ? "Brak kamery" : "Domyślna kamera"} />
                </SelectTrigger>
                <SelectContent className="eq-room-menu">
                  {cameras.map((d, i) => <SelectItem key={d.deviceId} value={d.deviceId}>{cameraNames[i]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 min-w-0">
                <label className="flex items-center gap-2 text-sm font-medium"><Mic className="w-4 h-4" /> Urządzenia audio</label>
                <Select value={micId} onValueChange={(v) => switchDevice("audio", v)} disabled={mics.length === 0}>
                  <SelectTrigger aria-label="Urządzenia audio">
                    <SelectValue placeholder={hasMic === false ? "Brak mikrofonu" : "Domyślny mikrofon"} />
                  </SelectTrigger>
                  <SelectContent className="eq-room-menu">
                    {mics.map((d, i) => <SelectItem key={d.deviceId} value={d.deviceId}>{micNames[i]}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Progress value={isMicOn ? audioLevel : 0} className="h-1.5" aria-label="Poziom mikrofonu" />
                {!isMicOn && <p className="text-xs text-muted-foreground">Włącz mikrofon, aby zobaczyć, czy działa.</p>}
              </div>
              <div className="space-y-1.5 min-w-0">
                <label className="flex items-center gap-2 text-sm font-medium"><Volume2 className="w-4 h-4" /> Głośniki</label>
                <Select value={speakerId} onValueChange={chooseSpeaker} disabled={speakers.length === 0}>
                  <SelectTrigger aria-label="Głośniki">
                    <SelectValue placeholder="Domyślny głośnik systemowy" />
                  </SelectTrigger>
                  <SelectContent className="eq-room-menu">
                    {speakers.map((d, i) => <SelectItem key={d.deviceId} value={d.deviceId}>{speakerNames[i]}</SelectItem>)}
                  </SelectContent>
                </Select>
                <button type="button" onClick={() => playTestTone(speakerId)} className="text-xs font-semibold text-primary">
                  Sprawdź głośnik
                </button>
              </div>
            </div>
          </div>

          <div className="min-w-0 space-y-6">
            {hasCamera !== false && <CameraBackgroundPicker state={cameraBackground} />}
            {showBackground && (
              <BackgroundPicker value={backgroundSettings} onChange={setBackgroundSettings} roomId={roomId!} />
            )}
          </div>
        </div>

        <div className="eq-preflight-actions mt-6 flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" onClick={onCancel}>Anuluj</Button>
          <div className="flex flex-wrap gap-2">
            {canGoLive ? (
              <>
                <Button variant="secondary" onClick={() => handleReady(false)} disabled={isInitializing}>
                  Przygotuj wydarzenie
                </Button>
                <Button onClick={() => handleReady(true)} disabled={isInitializing} className="bg-green-600 hover:bg-green-700 text-white">
                  Nadawaj na żywo
                </Button>
              </>
            ) : (
              <Button onClick={() => handleReady(false)} disabled={isInitializing}>
                {t("videoRoom.joinRoom", "Dołącz do spotkania")}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
