import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useRoomSignaling, RoomSignal, RoomParticipant } from "@/hooks/useRoomSignaling";
import { useEventAttendance } from "@/hooks/useEventAttendance";
import { useWebRTCPeer, MAX_MESH_PARTICIPANTS, DEFAULT_VIDEO_RESOLUTION, HD_VIDEO_RESOLUTION, type VideoResolution } from "@/hooks/useWebRTCPeer";
// VideoGrid no longer used — host now uses ViewerMode layout
import { VideoControls } from "./VideoControls";
import { RoomChat } from "./RoomChat";
import { ViewerMode, Slide } from "./ViewerMode";
import { SlidePresenter } from "./SlidePresenter";
import { roomKindFor, micLockedFor, cameraLockedFor, countForViewer, roomPowers, isCohostOf, screenSharerId, cohostErrorText, type RoomSettingKey, eventModeOf, peopleForViewer, initialsOf, EVENT_MODES, EDU_MAX_PARTICIPANTS, canUnmute, forcedMute, eduPeerAllowed, eduVisiblePeople, isStaffRole, heldOutside, PRIVATE_MODE, type EventMode } from "@/lib/roomMode";
import { downloadAttendance } from "@/lib/roomAttendance";
import { BROWSER_WARNING_PHONE_MS, browserWarningClosed, saveBrowserWarningClosed } from "@/lib/roomNotice";
import { useCameraBackground } from "@/hooks/useCameraBackground";
import { fetchUserRoles } from "@/lib/userRolesCache";
import { PreFlightCheck } from "./PreFlightCheck";
import { StudioPrivateWait } from "./StudioEntry";
import type { BackgroundSettings } from "./BackgroundPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, AlertCircle, Crown, Info, Users, Lock, RefreshCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { toast } from "sonner";
import { useDeviceInfo } from "@/hooks/useDeviceInfo";

export type RoomType = "broadcast" | "webinar";

interface WebRTCVideoRoomProps {
  roomId: string;
  roomName: string;
  displayName: string;
  avatarUrl?: string;
  /** E-mail gościa bez konta — potrzebny do zapisu obecności. */
  guestEmail?: string;
  userId: string;
  isHost: boolean;
  roomType?: RoomType;
  roomPassword?: string;
  eventId?: string;
  eventType?: "webinar" | "meeting";
  initialRoomStatus?: string;
  scheduledDate?: string;
  durationMinutes?: number;
  onGoLive?: () => Promise<void> | void;
  config: {
    enableChat: boolean;
    enableScreenShare: boolean;
    startWithAudioMuted: boolean;
    startWithVideoMuted: boolean;
  };
  onClose: () => void;
  onEndMeeting?: () => void;
}

/** Small PIP video component for host during slide presentation */
const HostPipVideo = ({ stream }: { stream: MediaStream }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted className="w-full h-full object-cover webrtc-no-mirror" />;
};

export const WebRTCVideoRoom = ({
  roomId,
  roomName,
  displayName,
  avatarUrl,
  guestEmail,
  userId,
  isHost,
  roomType: initialRoomType = "webinar",
  roomPassword,
  eventId,
  eventType,
  initialRoomStatus,
  scheduledDate,
  durationMinutes,
  onGoLive,
  config,
  onClose,
  onEndMeeting,
}: WebRTCVideoRoomProps) => {
  const { t } = useTranslation();
  const deviceInfo = useDeviceInfo();
  const preFlightStreamRef = useRef<MediaStream | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false); // mobile only; desktop chat always visible
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [selfHandRaised, setSelfHandRaised] = useState(false);
  const isChatOpenRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Map<string, MediaStream>>(new Map());
  const remoteScreenStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const hasJoinedRef = useRef(false);
  
  // Pre-flight check state - skip for host if they already configured this room
  const preFlightSessionKey = `preflight_${roomId}_${userId}`;
  const [showPreFlight, setShowPreFlight] = useState(() => {
    if (isHost) {
      const saved = sessionStorage.getItem(preFlightSessionKey);
      return saved !== "done";
    }
    return true;
  });
  const [mediaSettings, setMediaSettings] = useState(() => {
    // Restore from sessionStorage if available (after page refresh)
    const saved = sessionStorage.getItem(`mediaSettings_${roomId}_${userId}`);
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return {
      startWithAudioMuted: config.startWithAudioMuted,
      startWithVideoMuted: config.startWithVideoMuted,
    };
  });

  // 10-minute warning before planned end time
  useEffect(() => {
    if (!scheduledDate || !durationMinutes) return;
    const endTime = new Date(scheduledDate).getTime() + durationMinutes * 60000;
    const warningTime = endTime - 10 * 60000;
    const delay = warningTime - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => {
      toast.error(
        t("videoRoom.endingSoon", "Planowany czas zakończenia jest za 10 minut"),
        { duration: 15000 }
      );
    }, delay);
    return () => clearTimeout(timer);
  }, [scheduledDate, durationMinutes, t]);

  // Attendance tracking moved below passwordVerified & isViewer declarations

  // Sync isChatOpenRef and reset unread count when chat opens
  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
    if (isChatOpen) setChatUnreadCount(0);
  }, [isChatOpen]);

  // Realtime subscription for unread chat messages (mobile badge)
  useEffect(() => {
    const channel = supabase
      .channel(`room_unread_host:${roomId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "video_room_messages",
        filter: `room_id=eq.${roomId}`,
      }, (payload: any) => {
        const msg = payload.new;
        if (msg.user_id !== userId && !isChatOpenRef.current) {
          setChatUnreadCount(prev => prev + 1);
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [roomId, userId]);

  // Password gate state (for non-host users when room has a password)
  const [passwordVerified, setPasswordVerified] = useState(() => {
    if (isHost || !roomPassword) return true;
    const saved = sessionStorage.getItem(`room_pwd_${roomId}_${userId}`);
    return saved === "verified";
  });
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState(false);

  // Background settings
  const [roomBackground, setRoomBackground] = useState<BackgroundSettings>({ type: null, value: null });

  // Broadcast mode state
  const [roomType, setRoomType] = useState<RoomType>(initialRoomType);
  // The host may have chosen another "Typ wydarzenia" than the page default; wait for it before joining
  const [roomTypeReady, setRoomTypeReady] = useState(false);
  const roomTypeRef = useRef<RoomType>(initialRoomType);
  roomTypeRef.current = roomType;
  // Saved "Typ wydarzenia" (webinar / meeting / edu); null = the page default
  const [eventModeRaw, setEventModeRaw] = useState<string | null>(null);
  const eventModeRawRef = useRef<string | null>(null);
  eventModeRawRef.current = eventModeRaw;
  const isEdu = eventModeRaw === "edu";
  // Tryb Edu: partner side (host, admin, leader, partner) and whether a partner gave me voice
  const [hasStaffRole, setHasStaffRole] = useState(false);
  // Współprowadzący: ids saved in the room; the host is never counted among them
  const [cohostIds, setCohostIds] = useState<string[]>([]);
  const cohostIdsRef = useRef<string[]>([]);
  cohostIdsRef.current = cohostIds;
  const isCohost = !isHost && cohostIds.includes(userId);
  const powers = roomPowers({ isHost, isCohost });
  /** Host or co-host: runs the show and manages people. */
  const manages = powers.canPresent;
  const isStaff = manages || hasStaffRole;
  const [givenVoice, setGivenVoice] = useState(false);
  const givenVoiceRef = useRef(false);
  /** Last "muted" value seen in my own saved row (null until the first change arrives). */
  const selfSavedMutedRef = useRef<boolean | null>(null);
  const micAllowedRef = useRef(true);
  const updateParticipantStatusRef = useRef<((u: { is_muted?: boolean }) => void) | null>(null);
  const participantsRef = useRef<RoomParticipant[]>([]);
  const peerAllowedRef = useRef<(peerId: string) => boolean>(() => true);
  useEffect(() => {
    let active = true;
    fetchUserRoles(userId).then((roles) => { if (active) setHasStaffRole(isStaffRole(roles)); }).catch(() => {});
    return () => { active = false; };
  }, [userId]);
  // Webinar: people list switched on for participants by the host
  const [peopleVisible, setPeopleVisible] = useState(false);
  // Host switches: count shown to participants, microphone lock, camera lock
  const [countVisible, setCountVisible] = useState(false);
  const [micsLocked, setMicsLocked] = useState(false);
  const [camsLocked, setCamsLocked] = useState(false);
  const selfSavedVideoOffRef = useRef<boolean | null>(null);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isShowingSlides, setIsShowingSlides] = useState(false);
  const [openSlideManagerSignal, setOpenSlideManagerSignal] = useState(0);
  const [pipRequestSignal, setPipRequestSignal] = useState(0);
  
  // Video quality state (host only)
  const [videoQuality, setVideoQuality] = useState<"720p" | "1080p">("720p");
  const videoResolution: VideoResolution = isHost && videoQuality === "1080p" ? HD_VIDEO_RESOLUTION : DEFAULT_VIDEO_RESOLUTION;
  
  // Room status / preparation mode
  const [roomStatus, setRoomStatus] = useState<string>(initialRoomStatus || "live");
  const isPreparationMode = isHost && roomStatus === "waiting";
  
  const handleGoLive = useCallback(async () => {
    try {
      // Resuming after "Tryb prywatny": the event already started, so only reopen the room
      const { data: current } = await supabase.from("video_rooms").select("started_at").eq("id", roomId).maybeSingle();
      if (current?.started_at) {
        await supabase.from("video_rooms").update({ status: "live" }).eq("id", roomId);
        setRoomStatus("live");
        return;
      }
      await supabase
        .from("video_rooms")
        .update({ status: "live", started_at: new Date().toISOString() })
        .eq("id", roomId);
      setRoomStatus("live");
      if (onGoLive) await onGoLive();
    } catch (err) {
      console.error("Error going live:", err);
    }
  }, [roomId, onGoLive]);
  // Host: "Tryb prywatny" — participants go back to waiting until the host resumes
  const handleTogglePrivate = useCallback(async (on: boolean) => {
    if (!on) { await handleGoLive(); toast.success("Wydarzenie wznowione — uczestnicy wracają."); return; }
    const { error } = await supabase.from("video_rooms").update({ status: "waiting" }).eq("id", roomId);
    if (error) { toast.error("Nie udało się włączyć trybu prywatnego"); return; }
    setRoomStatus("waiting");
    toast.success("Tryb prywatny — uczestnicy czekają w poczekalni.");
  }, [roomId, handleGoLive]);
  const roomStatusRef = useRef(roomStatus);
  roomStatusRef.current = roomStatus;
  const isHeldOutside = heldOutside(isHost, roomStatus);

  // Host: "Typ wydarzenia" (webinar / meeting); participants rejoin in the new mode
  const handleChangeEventMode = useCallback(async (mode: EventMode) => {
    const { error } = await supabase.from("video_rooms").update({ event_mode: mode } as any).eq("id", roomId);
    if (error) { toast.error("Nie udało się zmienić typu wydarzenia"); return; }
    setEventModeRaw(mode);
    setRoomType(roomKindFor(mode, initialRoomType));
    if (mode === "edu") {
      // Edu starts with every participant muted and nobody holding the voice
      await (supabase.from("video_room_participants") as any)
        .update({ is_muted: true, is_speaker: false })
        .eq("room_id", roomId)
        .eq("is_staff", false);
    }
    toast.success(`Typ wydarzenia: ${EVENT_MODES.find((m) => m.id === mode)?.label ?? mode}`);
  }, [roomId, initialRoomType]);

  const handleTogglePeopleVisible = useCallback(async (value: boolean) => {
    const { error } = await supabase.from("video_rooms").update({ participants_visible: value } as any).eq("id", roomId);
    if (error) { toast.error("Nie udało się zmienić ustawienia listy"); return; }
    setPeopleVisible(value);
  }, [roomId]);

  // Host: count switch and the microphone / camera locks. A lock also switches off what is on now.
  const handleRoomSetting = useCallback(async (key: RoomSettingKey, value: boolean) => {
    const { error } = await supabase.from("video_rooms").update({ [key]: value } as any).eq("id", roomId);
    if (error) { toast.error("Nie udało się zmienić ustawienia"); return; }
    if (key === "count_visible") setCountVisible(value);
    if (key === "mics_locked") {
      setMicsLocked(value);
      if (value) await (supabase.from("video_room_participants") as any).update({ is_muted: true }).eq("room_id", roomId).eq("is_host", false).eq("is_speaker", false);
      toast.success(value ? "Mikrofony uczestników zablokowane" : "Uczestnicy mogą włączać mikrofony");
    }
    if (key === "cameras_locked") {
      setCamsLocked(value);
      if (value) await supabase.from("video_room_participants").update({ is_video_off: true }).eq("room_id", roomId).eq("is_host", false);
      toast.success(value ? "Kamery uczestników zablokowane" : "Uczestnicy mogą włączać kamery");
    }
  }, [roomId]);

  const handleCamerasOffAll = useCallback(async () => {
    const { error } = await supabase.from("video_room_participants").update({ is_video_off: true }).eq("room_id", roomId).eq("is_host", false);
    if (error) { toast.error("Nie udało się wyłączyć kamer"); return; }
    toast.success("Wyłączono kamery wszystkich uczestników");
  }, [roomId]);

  // Host: appoint or remove a co-host
  const handleSetCohost = useCallback(async (personId: string, on: boolean) => {
    const { data, error } = await (supabase.rpc as any)("set_room_cohost", { _room_id: roomId, _user_id: personId, _on: on });
    if (error) { toast.error(cohostErrorText(error.message)); return; }
    setCohostIds((data || []) as string[]);
    toast.success(on ? "Ustawiono współprowadzącego" : "Odebrano rolę współprowadzącego");
  }, [roomId]);

  const handleDownloadAttendance = useCallback(async () => {
    const result = await downloadAttendance(roomId, roomName);
    if (result === "error") toast.error("Nie udało się pobrać listy obecności");
    else if (result === "empty") toast.info("Lista obecności jest pusta");
  }, [roomId, roomName]);

  const handleChangeBackground = useCallback(async (background: BackgroundSettings) => {
    setRoomBackground(background);
    const { error } = await supabase
      .from("video_rooms")
      .update({ background_type: background.type, background_value: background.value })
      .eq("id", roomId);
    if (error) toast.error("Nie udało się zapisać tła.");
  }, [roomId]);

  const handleMuteAll = useCallback(async () => {
    const { error } = await supabase
      .from("video_room_participants")
      .update({ is_muted: true })
      .eq("room_id", roomId)
      .eq("is_host", false);
    if (error) { toast.error("Nie udało się wyciszyć uczestników"); return; }
    toast.success("Wyciszono wszystkich uczestników");
  }, [roomId]);
  const [hostUserId, setHostUserId] = useState<string | null>(null);
  const [hostDisplayName, setHostDisplayName] = useState<string | undefined>();
  const [hostAvatarUrl, setHostAvatarUrl] = useState<string | undefined>();

  // Determine if current user is a viewer (broadcast mode, not host)
  const isViewer = roomType === "broadcast" && !manages;

  // Track attendance for webinars and meetings
  // Viewers skip pre-flight, so use passwordVerified + isViewer to enable tracking
  const attendanceEnabled = !!eventId && !!eventType && passwordVerified && (isViewer || !showPreFlight);
  useEventAttendance({
    eventId,
    eventType: eventType || "webinar",
    userEmail: guestEmail,
    enabled: attendanceEnabled,
  });

  // Detect screen share support based on actual API, not screen width
  const supportsScreenShare = useMemo(() => {
    if (typeof navigator === "undefined") return false;
    const hasAPI = typeof navigator.mediaDevices?.getDisplayMedia === "function";
    // Block only iOS - Android Chrome/Brave/Edge support getDisplayMedia
    return hasAPI && !deviceInfo.isIOS;
  }, [deviceInfo.isIOS]);

  // Detect browser compatibility issues - expanded warnings
  const browserWarning = useMemo<{ text: string; short: string } | null>(() => {
    if (typeof navigator === "undefined") return null;

    // Brave - Shields may block WebRTC
    if (deviceInfo.isBrave) {
      return {
        text: t("videoRoom.browserWarningBrave", "Przeglądarka Brave może blokować połączenia wideo przez Shields. Jeśli wystąpi problem z kamerą lub dźwiękiem, wyłącz Shields dla tej strony (ikona lwa w pasku adresu)."),
        short: "Brave może blokować kamerę i dźwięk. W razie problemu wyłącz Shields (ikona lwa przy adresie).",
      };
    }
    // iOS Chrome/Firefox/Edge - recommend Safari
    if (deviceInfo.isIOS && !deviceInfo.isIOSSafari) {
      return {
        text: t("videoRoom.browserWarningIOSChrome", "Safari jest zalecana na urządzeniach iOS. Inne przeglądarki mogą mieć ograniczoną funkcjonalność wideokonferencji."),
        short: "Na iPhonie i iPadzie pokój działa najlepiej w Safari.",
      };
    }
    // Samsung Internet
    if (deviceInfo.isSamsungInternet) {
      return {
        text: t("videoRoom.browserWarningSamsung", "Przeglądarka Samsung Internet może mieć problemy z wideokonferencjami. Zalecamy Chrome lub Firefox."),
        short: "Samsung Internet może sprawiać problemy. Zalecamy Chrome lub Firefox.",
      };
    }
    // Opera on Android
    if (deviceInfo.isAndroid && deviceInfo.isOpera) {
      return {
        text: t("videoRoom.browserWarningOpera", "Opera na Androidzie może mieć problemy z kamerą. W razie problemów spróbuj Chrome lub Firefox."),
        short: "Opera może mieć problemy z kamerą. W razie kłopotów użyj Chrome lub Firefox.",
      };
    }
    // Android non-Firefox - general hint
    if (deviceInfo.isAndroid && !deviceInfo.isFirefox && !deviceInfo.isChrome && !deviceInfo.isOpera && !deviceInfo.isSamsungInternet) {
      const text = t("videoRoom.browserWarningAndroid", "Jeśli wystąpią problemy z kamerą lub mikrofonem, spróbuj Chrome lub Firefox.");
      return { text, short: text };
    }
    // macOS Safari 16+ fully supports WebRTC + getDisplayMedia — no warning needed
    return null;
  }, [t, deviceInfo]);

  // The warning can be closed for good on this device; on a phone it also folds by itself.
  const [warningClosed, setWarningClosed] = useState(browserWarningClosed);
  const closeWarning = useCallback(() => { saveBrowserWarningClosed(); setWarningClosed(true); }, []);
  useEffect(() => {
    if (!browserWarning || warningClosed || window.innerWidth >= 768) return;
    const timer = window.setTimeout(() => setWarningClosed(true), BROWSER_WARNING_PHONE_MS);
    return () => window.clearTimeout(timer);
  }, [browserWarning, warningClosed]);
  
  // Ref dla handleSignal - rozwiązuje cykliczną zależność między hookami
  const handleSignalRef = useRef<((signal: RoomSignal) => Promise<void>) | null>(null);
  
  // Ref dla webrtcPeer - potrzebny do onParticipantJoined callback
  const webrtcPeerRef = useRef<ReturnType<typeof useWebRTCPeer> | null>(null);
  const handleLeaveRef = useRef<(() => void) | null>(null);
  
  // Signal queue for buffering signals that arrive before handler is ready
  const signalQueueRef = useRef<RoomSignal[]>([]);
  const isHandlerReadyRef = useRef(false);
  // Throttle map for onParticipantUpdated reconnections
  const lastReconnectTimeRef = useRef<Map<string, number>>(new Map());

  // Fetch room data (type, slides, host)
  useEffect(() => {
    const fetchRoomData = async () => {
      // Fetch room details
      const { data: room, error: roomError } = await supabase
        .from("video_rooms")
        .select("room_type, current_slide_index, host_user_id, moderator_ids, background_type, background_value, is_showing_slides, event_mode, participants_visible, count_visible, mics_locked, cameras_locked, status")
        .eq("id", roomId)
        .single();

      setRoomTypeReady(true);
      if (!roomError && room) {
        // Host's chosen event type wins; without one the page default (prop) is the source of truth
        setEventModeRaw((room as any).event_mode ?? null);
        if (!isHost && (room as any).status === "waiting") setRoomStatus("waiting");
        setRoomType(roomKindFor((room as any).event_mode, initialRoomType));
        setPeopleVisible(!!(room as any).participants_visible);
        setCountVisible(!!(room as any).count_visible);
        setMicsLocked(!!(room as any).mics_locked);
        setCamsLocked(!!(room as any).cameras_locked);
        setCohostIds(((room as any).moderator_ids || []) as string[]);
        setCurrentSlideIndex(room.current_slide_index || 0);
        setHostUserId(room.host_user_id);
        setIsShowingSlides((room as any).is_showing_slides || false);

        // Load background settings
        if (room.background_type && room.background_value) {
          setRoomBackground({
            type: room.background_type as BackgroundSettings["type"],
            value: room.background_value,
          });
        }

        // Fetch host profile
        if (room.host_user_id) {
          const { data: hostProfile } = await supabase
            .from("profiles")
            .select("display_name, avatar_url")
            .eq("user_id", room.host_user_id)
            .single();

          if (hostProfile) {
            setHostDisplayName(hostProfile.display_name || undefined);
            setHostAvatarUrl(hostProfile.avatar_url || undefined);
          }
        }
      }

      // Fetch slides
      const { data: slidesData } = await supabase
        .from("video_room_slides")
        .select("*")
        .eq("room_id", roomId)
        .order("slide_index", { ascending: true });

      if (slidesData) {
        setSlides(slidesData as Slide[]);
      }
    };

    fetchRoomData();
  }, [roomId]);

  // Subscribe to slide index changes (for viewers and non-host meeting participants)
  const isNonHostParticipant = !isHost;
  useEffect(() => {
    const channel = supabase
      .channel(`room-slides:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "video_rooms",
          filter: `id=eq.${roomId}`,
        },
        async (payload: any) => {
          // Co-hosts appointed or removed by the host
          if (payload.new.moderator_ids !== undefined) {
            const next = (payload.new.moderator_ids || []) as string[];
            const was = cohostIdsRef.current.includes(userId);
            const now = next.includes(userId);
            setCohostIds(next);
            if (!isHost && was !== now) {
              // In a webinar the role decides whether my camera and microphone are sent at all: rejoin
              if (roomTypeRef.current === "broadcast") { window.location.reload(); return; }
              toast.info(now ? "Prowadzący ustawił Cię jako współprowadzącego." : "Prowadzący odebrał Ci rolę współprowadzącego.");
            }
          }
          // The host's own changes come back here too: only what a co-host may have changed is applied
          if (isHost) {
            if (cohostIdsRef.current.length === 0 && !(payload.new.moderator_ids || []).length) return;
            if (payload.new.count_visible !== undefined) setCountVisible(!!payload.new.count_visible);
            if (payload.new.mics_locked !== undefined) setMicsLocked(!!payload.new.mics_locked);
            if (payload.new.cameras_locked !== undefined) setCamsLocked(!!payload.new.cameras_locked);
            if (payload.new.participants_visible !== undefined) setPeopleVisible(!!payload.new.participants_visible);
            if (payload.new.current_slide_index !== undefined) setCurrentSlideIndex(payload.new.current_slide_index);
            if (payload.new.is_showing_slides !== undefined) setIsShowingSlides(payload.new.is_showing_slides);
            return;
          }
          // "Tryb prywatny": leave when the host goes private, come back when the host resumes
          if (payload.new.status === "waiting" && roomStatusRef.current !== "waiting") {
            setRoomStatus("waiting");
          } else if (payload.new.status === "live" && roomStatusRef.current === "waiting") {
            window.location.reload();
            return;
          }
          if (payload.new.count_visible !== undefined) setCountVisible(!!payload.new.count_visible);
          if (payload.new.mics_locked !== undefined) setMicsLocked(!!payload.new.mics_locked);
          if (payload.new.cameras_locked !== undefined) setCamsLocked(!!payload.new.cameras_locked);
          if (payload.new.participants_visible !== undefined) {
            setPeopleVisible(!!payload.new.participants_visible);
          }
          // Host changed the event type: rejoin in the new mode
          if (payload.new.event_mode !== undefined && (payload.new.event_mode ?? null) !== eventModeRawRef.current
            && (roomKindFor(payload.new.event_mode, initialRoomType) !== roomTypeRef.current || payload.new.event_mode === "edu" || eventModeRawRef.current === "edu")) {
            window.location.reload();
            return;
          }
          if (payload.new.current_slide_index !== undefined) {
            setCurrentSlideIndex(payload.new.current_slide_index);
          }
          if (payload.new.is_showing_slides !== undefined) {
            setIsShowingSlides(payload.new.is_showing_slides);
            // When slides become visible, refetch slides list as safety net
            // (the INSERT event on video_room_slides may have been missed)
            if (payload.new.is_showing_slides) {
              const { data } = await supabase
                .from("video_room_slides")
                .select("*")
                .eq("room_id", roomId)
                .order("slide_index", { ascending: true });
              if (data) {
                setSlides(data as Slide[]);
              }
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, isViewer, isHost, userId]);

  // Subscribe to slides changes
  useEffect(() => {
    const channel = supabase
      .channel(`room-slides-list:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "video_room_slides",
          filter: `room_id=eq.${roomId}`,
        },
        async () => {
          // Refetch slides on any change
          const { data } = await supabase
            .from("video_room_slides")
            .select("*")
            .eq("room_id", roomId)
            .order("slide_index", { ascending: true });

          if (data) {
            setSlides(data as Slide[]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // Polling fallback for non-host participants — ensures slide state syncs
  // even if Realtime WebSocket events are dropped (common on Safari)
  useEffect(() => {
    if (isHost) return;

    // Safety refetch 3s after mount
    const delayTimer = setTimeout(async () => {
      const { data: room } = await supabase
        .from("video_rooms")
        .select("is_showing_slides, current_slide_index")
        .eq("id", roomId)
        .single();
      if (room) {
        setIsShowingSlides((room as any).is_showing_slides || false);
        setCurrentSlideIndex(room.current_slide_index || 0);
      }
      const { data: slidesData } = await supabase
        .from("video_room_slides")
        .select("*")
        .eq("room_id", roomId)
        .order("slide_index", { ascending: true });
      if (slidesData) setSlides(slidesData as Slide[]);
      // Also refresh participant statuses (covers is_screen_sharing missed by Realtime)
      await fetchParticipants().then((fresh) => {
        // fetchParticipants already handles stale cleanup
      });
    }, 3000);

    // Periodic polling every 15s
    const interval = setInterval(async () => {
      const { data: room } = await supabase
        .from("video_rooms")
        .select("is_showing_slides, current_slide_index")
        .eq("id", roomId)
        .single();
      if (room) {
        setIsShowingSlides((prev) => {
          const next = (room as any).is_showing_slides || false;
          return prev !== next ? next : prev;
        });
        setCurrentSlideIndex((prev) => {
          const next = room.current_slide_index || 0;
          return prev !== next ? next : prev;
        });
      }
      const { data: slidesData } = await supabase
        .from("video_room_slides")
        .select("*")
        .eq("room_id", roomId)
        .order("slide_index", { ascending: true });
      if (slidesData) {
        setSlides((prev) => {
          if (prev.length !== slidesData.length) return slidesData as Slide[];
          const changed = prev.some((s, i) => s.id !== (slidesData[i] as any)?.id);
          return changed ? (slidesData as Slide[]) : prev;
        });
      }
    }, 15000);

    return () => {
      clearTimeout(delayTimer);
      clearInterval(interval);
    };
  }, [roomId, isHost]);

  // Handle remote stream arrival
  const handleRemoteStream = useCallback((participantUserId: string, stream: MediaStream) => {
    console.log("Remote stream received from:", participantUserId);
    setRemoteStreams((prev) => {
      const newMap = new Map(prev);
      newMap.set(participantUserId, stream);
      remoteStreamsRef.current = newMap;
      return newMap;
    });
  }, []);

  // Handle remote stream removal
  const handleRemoteStreamRemoved = useCallback((participantUserId: string) => {
    console.log("Remote stream removed:", participantUserId);
    setRemoteStreams((prev) => {
      const newMap = new Map(prev);
      newMap.delete(participantUserId);
      remoteStreamsRef.current = newMap;
      return newMap;
    });
  }, []);

  // Handle remote SCREEN stream arrival (dual-track screen sharing)
  const handleRemoteScreenStream = useCallback((participantUserId: string, stream: MediaStream) => {
    console.log("Remote SCREEN stream received from:", participantUserId);
    setRemoteScreenStreams((prev) => {
      const newMap = new Map(prev);
      newMap.set(participantUserId, stream);
      remoteScreenStreamsRef.current = newMap;
      return newMap;
    });
  }, []);

  // Handle remote SCREEN stream removal
  const handleRemoteScreenStreamRemoved = useCallback((participantUserId: string) => {
    console.log("Remote SCREEN stream removed:", participantUserId);
    setRemoteScreenStreams((prev) => {
      const newMap = new Map(prev);
      newMap.delete(participantUserId);
      remoteScreenStreamsRef.current = newMap;
      return newMap;
    });
  }, []);

  // Signaling hook - używa ref zamiast bezpośredniej referencji do webrtcPeer
  const {
    participants,
    isConnected: isSignalingConnected,
    joinRoom,
    leaveRoom,
    sendSignal,
    updateParticipantStatus,
    fetchParticipants,
  } = useRoomSignaling({
    roomId,
    userId,
    displayName,
    avatarUrl,
    isHost,
    onSignal: (signal) => {
      // Use ref - if handler is ready, process immediately, otherwise queue
      if (isHandlerReadyRef.current && handleSignalRef.current) {
        console.log(`[onSignal] Processing signal immediately: ${signal.signal_type} from ${signal.from_user_id}`);
        handleSignalRef.current(signal);
      } else {
        console.log(`[onSignal] Queueing signal (handler not ready): ${signal.signal_type} from ${signal.from_user_id}`);
        signalQueueRef.current.push(signal);
      }
    },
    onParticipantJoined: (participant) => {
      if (isHost) {
        toast.info(`${participant.display_name} ${t("videoRoom.joined", "dołączył/a")}`);
      }
      // Reset reconnect attempts for this participant
      reconnectAttemptsRef.current.delete(participant.user_id);
      // Close stale PC and initiate fresh connection
      const existingPc = webrtcPeerRef.current ? (webrtcPeerRef.current as any).peerConnectionsRef?.current?.get(participant.user_id) : null;
      if (existingPc) {
        console.log(`[onParticipantJoined] Closing stale PC for ${participant.user_id}`);
      }
      // Trigger connection via join signal processing
      if (webrtcPeerRef.current && handleSignalRef.current) {
        handleSignalRef.current({
          id: '',
          room_id: roomId,
          from_user_id: participant.user_id,
          to_user_id: null,
          signal_type: 'join',
          signal_data: { joined: true, rejoin: true },
          created_at: new Date().toISOString(),
        });
      }
    },
    onParticipantLeft: (participantId, participant) => {
      handleRemoteStreamRemoved(participantId);
      handleRemoteScreenStreamRemoved(participantId);
      // Clean up peer connection state to prevent ghost reconnections
      reconnectAttemptsRef.current.delete(participantId);
      if (webrtcPeerRef.current) {
        webrtcPeerRef.current.closePeerConnection?.(participantId);
      }
      if (isHost && participant) {
        toast.info(`${participant.display_name} ${t("videoRoom.left", "opuścił/a")}`);
      }
    },
    onParticipantUpdated: (participant) => {
      // Keep the Edu connection rule current before deciding whether to connect
      participantsRef.current = participantsRef.current.map((x) => (x.user_id === participant.user_id ? participant : x));
      // Guard: don't trigger reconnection if participant is leaving
      // (debounced status updates can arrive after leave signal)
      const stillPresent = participants.some(p => p.user_id === participant.user_id);
      if (!stillPresent) {
        console.log(`[onParticipantUpdated] ${participant.user_id} not in participants list, skipping`);
        return;
      }
      // Only trigger reconnection if we genuinely have no stream AND enough time has passed
      const lastReconnectTime = lastReconnectTimeRef.current.get(participant.user_id) || 0;
      const now = Date.now();
      if (now - lastReconnectTime < 3000) {
        console.log(`[onParticipantUpdated] Throttled reconnect for ${participant.user_id} (too recent)`);
        return;
      }
      reconnectAttemptsRef.current.delete(participant.user_id);
      if (!remoteStreamsRef.current.has(participant.user_id) && handleSignalRef.current) {
        console.log(`[onParticipantUpdated] No stream from ${participant.user_id} after update, triggering connection`);
        lastReconnectTimeRef.current.set(participant.user_id, now);
        handleSignalRef.current({
          id: '',
          room_id: roomId,
          from_user_id: participant.user_id,
          to_user_id: null,
          signal_type: 'join',
          signal_data: { joined: true, rejoin: true },
          created_at: new Date().toISOString(),
        });
      }
    },
    onSelfModerated: (participant) => {
      setSelfHandRaised(!!participant.hand_raised);
      // Tryb Edu: a partner gave me the voice or took it back
      const voice = !!participant.is_speaker;
      if (voice !== givenVoiceRef.current) {
        givenVoiceRef.current = voice;
        setGivenVoice(voice);
        if (voice) toast.success("Udzielono Ci głosu — możesz włączyć mikrofon.", { duration: 8000 });
        else toast.info("Odebrano Ci głos.");
      }
      // Kicked out by the host / moderator
      if (participant.is_kicked) {
        toast.error(t("videoRoom.youWereRemoved", "Prowadzący usunął Cię z pokoju"), { duration: 8000 });
        handleLeaveRef.current?.();
        return;
      }
      // Force-muted by the host / moderator: only a change from "unmuted" to "muted" in my saved row counts.
      // Entering the room saves the row as muted first, so a saved "muted" that was never "unmuted" is stale:
      // it is corrected to the real microphone state instead of silencing the person.
      const wasSavedMuted = selfSavedMutedRef.current;
      selfSavedMutedRef.current = !!participant.is_muted;
      if (participant.is_muted && webrtcPeerRef.current && !webrtcPeerRef.current.isMuted) {
        if (forcedMute(wasSavedMuted, true)) {
          webrtcPeerRef.current.toggleMute?.();
          toast.info(t("videoRoom.youWereMuted", "Prowadzący wyciszył Twój mikrofon"));
        } else if (micAllowedRef.current) {
          updateParticipantStatusRef.current?.({ is_muted: false });
        }
      }
      // Camera switched off by the host: same rule, only a change from "on" to "off" in my saved row counts
      const wasSavedVideoOff = selfSavedVideoOffRef.current;
      selfSavedVideoOffRef.current = !!participant.is_video_off;
      if (participant.is_video_off && webrtcPeerRef.current && !webrtcPeerRef.current.isVideoOff && forcedMute(wasSavedVideoOff, true)) {
        webrtcPeerRef.current.toggleVideo?.();
        toast.info("Prowadzący wyłączył Twoją kamerę");
      }
    },
    onJoinRejected: (reason) => {
      if (reason === "EDU_ROOM_FULL" || reason === "PAIR_ROOM_FULL") {
        setConnectionError(reason === "PAIR_ROOM_FULL"
          ? "To rozmowa 1:1 — w pokoju są już dwie osoby."
          : `Pokój jest pełny — w Trybie Edu mieści się ${EDU_MAX_PARTICIPANTS} uczestników.`);
        setIsConnecting(false);
        webrtcPeerRef.current?.cleanup();
      }
    },
    onEndMeeting: async () => {
      // Clear webinars cache so listing page shows fresh data
      localStorage.removeItem('webinars_page_cache');
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith('shortcode_webinars_cache_')) localStorage.removeItem(key);
      });
      toast.error(t("videoRoom.meetingEndedByHost", "Prowadzący zakończył spotkanie"), { duration: 8000 });
      webrtcPeerRef.current?.cleanup();
      // Delay navigation so the toast is visible to the participant
      setTimeout(() => {
        onClose();
      }, 3000);
    },
  });
  updateParticipantStatusRef.current = updateParticipantStatus;

  const handleToggleHand = useCallback(async () => {
    const next = !selfHandRaised;
    const { error } = await supabase.rpc("set_room_hand", {
      p_room_id: roomId,
      p_user_id: userId,
      p_raised: next,
    });
    if (error) {
      toast.error("Nie udało się zmienić zgłoszenia. Spróbuj ponownie.");
      return;
    }
    setSelfHandRaised(next);
    toast.success(next ? "Zgłoszenie widoczne u prowadzącego." : "Zgłoszenie wycofane.");
  }, [roomId, selfHandRaised, userId]);

  // Check participant limit - must be after useRoomSignaling hook
  const isRoomFull = useMemo(() => {
    return participants.length >= MAX_MESH_PARTICIPANTS - 1;
  }, [participants.length]);

  // WebRTC peer hook
  const webrtcPeer = useWebRTCPeer({
    roomId,
    userId,
    displayName,
    isHost,
    onRemoteStream: handleRemoteStream,
    onRemoteStreamRemoved: handleRemoteStreamRemoved,
    onRemoteScreenStream: handleRemoteScreenStream,
    onRemoteScreenStreamRemoved: handleRemoteScreenStreamRemoved,
    sendSignal,
    deviceInfo,
    videoResolution,
  });

  // "Tło kamery": blur or a picture behind me; the processed picture replaces the camera in what is sent and shown
  const cameraBackground = useCameraBackground({ stream: webrtcPeer.localStream, userKey: userId, onTrack: webrtcPeer.setVideoOverride });
  const myViewStream = cameraBackground.viewStream;

  // Tryb Edu: who I may be connected with, and the microphone rule
  participantsRef.current = participants;
  peerAllowedRef.current = (peerId: string) =>
    !isEdu || eduPeerAllowed({ staff: isStaff, givenVoice }, participantsRef.current.find((p) => p.user_id === peerId));
  const micAllowed = canUnmute(isEdu, isStaff, givenVoice) && !micLockedFor(micsLocked, manages, givenVoice);
  const camAllowed = !cameraLockedFor(camsLocked, manages);
  micAllowedRef.current = micAllowed;
  const toggleMuteGuarded = useCallback(() => {
    if (!micAllowed && webrtcPeer.isMuted) {
      toast.info(isEdu ? "W Trybie Edu głos udziela partner. Poczekaj, aż udzieli go Tobie." : "Prowadzący zablokował mikrofony uczestników.");
      return;
    }
    webrtcPeer.toggleMute();
  }, [micAllowed, webrtcPeer.isMuted, webrtcPeer.toggleMute]);
  useEffect(() => {
    if (!micAllowed && webrtcPeer.localStream && !webrtcPeer.isMuted) webrtcPeer.toggleMute();
  }, [micAllowed, webrtcPeer.localStream, webrtcPeer.isMuted, webrtcPeer.toggleMute]);
  const toggleVideoGuarded = useCallback(() => {
    if (!camAllowed && webrtcPeer.isVideoOff) {
      toast.info("Prowadzący zablokował kamery uczestników.");
      return;
    }
    webrtcPeer.toggleVideo();
  }, [camAllowed, webrtcPeer.isVideoOff, webrtcPeer.toggleVideo]);
  useEffect(() => {
    if (!camAllowed && webrtcPeer.localStream && !webrtcPeer.isVideoOff) webrtcPeer.toggleVideo();
  }, [camAllowed, webrtcPeer.localStream, webrtcPeer.isVideoOff, webrtcPeer.toggleVideo]);

  // Synchronizuj ref z aktualnym handleSignal po inicjalizacji webrtcPeer
  useEffect(() => {
    // Tryb Edu: signals between two silent participants are dropped, so they never connect
    handleSignalRef.current = async (signal: RoomSignal) => {
      if (peerAllowedRef.current(signal.from_user_id)) await webrtcPeer.handleSignal(signal);
    };
    isHandlerReadyRef.current = true;
    
    // Process any queued signals
    if (signalQueueRef.current.length > 0) {
      console.log(`[handleSignalRef sync] Processing ${signalQueueRef.current.length} queued signals`);
      const queue = [...signalQueueRef.current];
      signalQueueRef.current = [];
      
      queue.forEach(signal => {
        console.log(`[handleSignalRef sync] Processing queued signal: ${signal.signal_type} from ${signal.from_user_id}`);
        webrtcPeer.handleSignal(signal);
      });
    }
  }, [webrtcPeer.handleSignal]);

  // Synchronizuj webrtcPeerRef z webrtcPeer
  useEffect(() => {
    webrtcPeerRef.current = webrtcPeer;
  }, [webrtcPeer]);

  // Diagnostic logging for debugging host/end meeting issues
  useEffect(() => {
    console.log("[WebRTCVideoRoom] Props debug:", {
      userId,
      isHost,
      hasOnEndMeeting: !!onEndMeeting,
      roomType,
      roomId,
    });
  }, [userId, isHost, onEndMeeting, roomType, roomId]);

  // Track previous peer states to only toast on actual changes
  const prevPeerStatesRef = useRef<Map<string, string>>(new Map());

  // Helper to get display name or initials based on room type
  const getParticipantLabel = useCallback((participant: RoomParticipant | undefined, peerId: string) => {
    const fullName = participant?.display_name || peerId.slice(0, 8);
    if (roomType === "broadcast") return initialsOf(fullName);
    return fullName;
  }, [roomType]);

  // ICE connection state diagnostics - show toasts only on state CHANGES
  useEffect(() => {
    webrtcPeer.peerStates.forEach((state, peerId) => {
      const prevState = prevPeerStatesRef.current.get(peerId);
      if (prevState === state) return; // No change, skip

      const participant = participants.find(p => p.user_id === peerId);
      const name = getParticipantLabel(participant, peerId);

      if (state === "connected" || state === "completed") {
        // Silent — no toast for successful connections (cleaner UX)
      } else if (state === "failed") {
        toast.error(t("videoRoom.connectionFailed", { name, defaultValue: `Połączenie z ${name} nie powiodło się` }));
      }
      // "disconnected" is transient - ICE auto-recovers, no toast
    });

    prevPeerStatesRef.current = new Map(webrtcPeer.peerStates);
  }, [webrtcPeer.peerStates, participants, getParticipantLabel, t]);

  // Reconnect button only for terminal "failed" state, not transient "disconnected"
  const hasFailedPeers = useMemo(() => {
    for (const [, state] of webrtcPeer.peerStates) {
      if (state === "failed") return true;
    }
    return false;
  }, [webrtcPeer.peerStates]);

  const handleReconnectAll = useCallback(async () => {
    for (const [peerId, state] of webrtcPeer.peerStates) {
      if (state === "failed" || state === "disconnected") {
        await webrtcPeer.reconnectToPeer(peerId);
      }
    }
    toast.info(t("videoRoom.reconnecting", "Ponowne łączenie..."));
  }, [webrtcPeer]);

  // Post-init reconnection timers ref
  const reconnectTimersRef = useRef<NodeJS.Timeout[]>([]);

  // Initialize room - only after pre-flight check is complete
  useEffect(() => {
    // Don't start if pre-flight hasn't been completed (for non-viewers)
    if (!roomTypeReady) return;
    if (isHeldOutside) return;
    if (!isViewer && showPreFlight) return;
    if (hasJoinedRef.current) return;

    const initialize = async () => {
      try {
        setIsConnecting(true);
        setConnectionError(null);

        // BROADCAST MODE: Viewers don't initialize media
        if (isViewer) {
          console.log("Broadcast mode: viewer - skipping media initialization");
          webrtcPeer.markAsViewer();
          setIsConnecting(false);
          
          // Join room via signaling (to receive host stream)
          const joined = await joinRoom();
          setSelfHandRaised(!!joined?.hand_raised);
          hasJoinedRef.current = true;
          return;
        }

        // Initialize local media for hosts and webinar participants
        // Reuse stream from PreFlightCheck if available (avoids double getUserMedia on Android)
        let stream: MediaStream | null = null;
        const preFlightStream = preFlightStreamRef.current;
        
        if (preFlightStream && preFlightStream.active) {
          console.log("Reusing PreFlightCheck stream (avoiding double getUserMedia)");
          stream = webrtcPeer.setExistingStream(
            preFlightStream,
            !mediaSettings.startWithVideoMuted,
            !mediaSettings.startWithAudioMuted
          );
        } else {
          console.log("No PreFlightCheck stream available, requesting new one");
          stream = await webrtcPeer.initializeMedia(
            !mediaSettings.startWithVideoMuted,
            !mediaSettings.startWithAudioMuted
          );
        }

        if (!stream) {
          setConnectionError(webrtcPeer.error || t("videoRoom.mediaError", "Nie można uzyskać dostępu do kamery lub mikrofonu"));
          setIsConnecting(false);
          return;
        }

        console.log("Media initialized, joining room...");

        // Join room via signaling
        const joined = await joinRoom();
        setSelfHandRaised(!!joined?.hand_raised);
        hasJoinedRef.current = true;

        // Existing participants will connect via join signal (sent by joinRoom above)
        // Don't create offers here — it races with the join signal processing
        const existingParticipants = await fetchParticipants();
        const otherParticipants = existingParticipants.filter(p => p.user_id !== userId);
        console.log(`Found ${otherParticipants.length} other participants (connection via join signal)`);


        setIsConnecting(false);

        // === POST-INIT RECONNECTION ===
        // After 3 seconds, check for unconnected participants and force connection
        const timer3s = setTimeout(async () => {
          console.log("[Post-init 3s] Checking for unconnected participants...");
          const currentParticipants = await fetchParticipants();
          const unconnected = currentParticipants.filter(p => 
            p.user_id !== userId && (!remoteStreamsRef.current.has(p.user_id) && peerAllowedRef.current(p.user_id))
          );
          
          if (unconnected.length > 0) {
            console.log(`[Post-init 3s] ${unconnected.length} unconnected participants, forcing connection`);
            await webrtcPeer.connectToParticipants(unconnected, stream);
          }
        }, 3000);
        reconnectTimersRef.current.push(timer3s);

        // After 8 seconds, if still not connected, re-send join signal to trigger fresh negotiation
        const timer8s = setTimeout(async () => {
          console.log("[Post-init 8s] Final reconnection check...");
          const currentParticipants = await fetchParticipants();
          const others = currentParticipants.filter(p => p.user_id !== userId);
          
          for (const p of others) {
            if ((!remoteStreamsRef.current.has(p.user_id) && peerAllowedRef.current(p.user_id))) {
              console.log(`[Post-init 8s] Still no stream from ${p.user_id}, re-sending join signal`);
              await sendSignal("join", { joined: true, retry: true });
              break; // One join signal is enough - it's broadcast
            }
          }
        }, 8000);
        reconnectTimersRef.current.push(timer8s);

        // After 15 seconds, extended reconnection check
        const timer15s = setTimeout(async () => {
          console.log("[Post-init 15s] Extended reconnection check...");
          const currentParticipants = await fetchParticipants();
          const others = currentParticipants.filter(p => p.user_id !== userId);
          
          for (const p of others) {
            if ((!remoteStreamsRef.current.has(p.user_id) && peerAllowedRef.current(p.user_id))) {
              console.log(`[Post-init 15s] Still no stream from ${p.user_id}, forcing reconnect`);
              if (isHost || userId > p.user_id) {
                await webrtcPeer.connectToParticipants([p], stream);
              } else {
                await sendSignal("join", { joined: true, retry: true });
                break;
              }
            }
          }
        }, 15000);
        reconnectTimersRef.current.push(timer15s);

      } catch (err: any) {
        console.error("Error initializing room:", err);
        setConnectionError(err.message || t("videoRoom.connectionError", "Błąd połączenia"));
        setIsConnecting(false);
      }
    };

    initialize();

    // Cleanup on unmount
    return () => {
      reconnectTimersRef.current.forEach(t => clearTimeout(t));
      reconnectTimersRef.current = [];
      if (hasJoinedRef.current) {
        hasJoinedRef.current = false;
        leaveRoom();
        webrtcPeer.cleanup();
      }
    };
  }, [isViewer, showPreFlight, mediaSettings, roomTypeReady, isHeldOutside]);

  // Store session access token for beforeunload cleanup (RLS requires user token)
  const accessTokenRef = useRef<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      accessTokenRef.current = data.session?.access_token || null;
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token || null;
    });
    return () => subscription.unsubscribe();
  }, []);

  // Warn before accidental page refresh + synchronous cleanup via beacon
  useEffect(() => {
    if (!hasJoinedRef.current && !isSignalingConnected) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
      
      // Synchronous cleanup: delete participant record via fetch keepalive
      // Uses user's session token (not anon key) so RLS allows the DELETE
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      const token = accessTokenRef.current;
      if (supabaseUrl && supabaseKey) {
        try {
          // For authenticated users use their session token; for guests use the anon key.
          const headers: Record<string, string> = {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${token || supabaseKey}`,
            'Content-Type': 'application/json',
          };
          const deleteUrl = `${supabaseUrl}/rest/v1/video_room_participants?room_id=eq.${roomId}&user_id=eq.${userId}`;
          fetch(deleteUrl, { method: 'DELETE', headers, keepalive: true });
          // Also clean stale signals
          const signalUrl = `${supabaseUrl}/rest/v1/video_room_signals?room_id=eq.${roomId}&from_user_id=eq.${userId}`;
          fetch(signalUrl, { method: 'DELETE', headers, keepalive: true });
        } catch (e) {
          // Best-effort — if fetch fails, health-check fallback handles it
        }
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isSignalingConnected, roomId, userId]);

  // Periodic dead stream health check - remove ghost streams every 15s
  // AND reconnect to participants with no stream
  const reconnectAttemptsRef = useRef<Map<string, number>>(new Map());
  
  useEffect(() => {
    const interval = setInterval(async () => {
      // 1. Remove dead streams
      remoteStreamsRef.current.forEach((stream, peerId) => {
        const tracks = stream.getTracks();
        const allEnded = tracks.length === 0 || tracks.every(t => t.readyState === "ended");
        if (allEnded) {
          console.log(`[Stream health] Dead stream from ${peerId}, removing`);
          handleRemoteStreamRemoved(peerId);
        }
      });

      // 2. Reconnect to participants missing from remoteStreams
      if (!hasJoinedRef.current) return;
      
      const currentParticipants = await fetchParticipants();
      const missing = currentParticipants.filter(p => 
        p.user_id !== userId && (!remoteStreamsRef.current.has(p.user_id) && peerAllowedRef.current(p.user_id))
      );

      for (const p of missing) {
        const attempts = reconnectAttemptsRef.current.get(p.user_id) || 0;
        // No hard limit — keep trying with jitter to avoid sync bombardment
        reconnectAttemptsRef.current.set(p.user_id, attempts + 1);
        console.log(`[Health-check] No stream from ${p.user_id}, attempt ${attempts + 1}`);
        
        // Add random jitter (0-3s) to avoid synchronized reconnection storms
        await new Promise(r => setTimeout(r, Math.random() * 3000));
        
        if (isViewer) {
          // Viewer has no local stream — re-send join signal to prompt host to re-offer
          console.log(`[Health-check] Viewer re-requesting stream from host`);
          await sendSignal("join", { joined: true, retry: true });
          break; // One broadcast join is enough
        } else if (isHost || userId > p.user_id) {
          const stream = webrtcPeer.localStream;
          if (stream) {
            await webrtcPeer.connectToParticipants([p], stream);
          }
        } else {
          await sendSignal("join", { joined: true, retry: true });
          break; // One broadcast join is enough
        }
      }

      // Reset retry counts for participants that now have streams
      reconnectAttemptsRef.current.forEach((_, peerId) => {
        if (remoteStreamsRef.current.has(peerId)) {
          reconnectAttemptsRef.current.delete(peerId);
        }
      });
    }, 10000);

    return () => clearInterval(interval);
  }, [handleRemoteStreamRemoved, fetchParticipants, userId, isHost, isViewer, sendSignal, webrtcPeer]);

  // Sync mute/video state with signaling
  useEffect(() => {
    if (isSignalingConnected && !isViewer) {
      updateParticipantStatus({
        is_muted: webrtcPeer.isMuted,
        is_video_off: webrtcPeer.isVideoOff,
        is_screen_sharing: webrtcPeer.isScreenSharing,
      });
    }
  }, [webrtcPeer.isMuted, webrtcPeer.isVideoOff, webrtcPeer.isScreenSharing, isSignalingConnected, updateParticipantStatus, isViewer]);

  // Handle leave
  const handleLeave = useCallback(async () => {
    await leaveRoom();
    webrtcPeer.cleanup();
    onClose();
  }, [leaveRoom, webrtcPeer, onClose]);

  useEffect(() => {
    handleLeaveRef.current = handleLeave;
  }, [handleLeave]);

  // Handle end meeting (host only)
  const handleEndMeeting = useCallback(async () => {
    if (!isHost) {
      console.warn("[handleEndMeeting] Only host can end the meeting");
      return;
    }
    
    console.log("[handleEndMeeting] Host ending meeting...");
    
    // Wyślij sygnał zakończenia do wszystkich uczestników
    await sendSignal("end_meeting", { ended_by: userId });
    
    // Zaktualizuj status pokoju w bazie
    await supabase
      .from("video_rooms")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("id", roomId);
    
    // Zaktualizuj meetings.ended_at żeby status spotkania zmienił się na "zakończone"
    await supabase
      .from("meetings")
      .update({ ended_at: new Date().toISOString() })
      .eq("video_room_id", roomId);
    
    // Zamknij obecność WSZYSTKICH uczestników (zapobiega race condition z visibilitychange)
    try {
      const attTable = eventType === "webinar" ? "webinar_attendance" : "meeting_attendance";
      const attFk = eventType === "webinar" ? "webinar_id" : "meeting_id";
      const attEventId = eventId || roomId;
      await (supabase as any)
        .from(attTable)
        .update({ is_present: false, left_at: new Date().toISOString() })
        .eq(attFk, attEventId)
        .eq("is_present", true);
      console.log("[handleEndMeeting] All attendance records closed");
    } catch (err) {
      console.warn("[handleEndMeeting] Attendance cleanup error:", err);
    }

    // Czyszczenie slajdów prezentacji (pliki storage + rekordy DB)
    try {
      const { data: roomSlides } = await supabase
        .from("video_room_slides")
        .select("image_url")
        .eq("room_id", roomId);

      if (roomSlides && roomSlides.length > 0) {
        const filePaths = roomSlides.map(s => {
          try {
            const url = new URL(s.image_url);
            return url.pathname.split("/").slice(-2).join("/");
          } catch {
            return null;
          }
        }).filter(Boolean) as string[];

        if (filePaths.length > 0) {
          await supabase.storage.from("presentation-slides").remove(filePaths);
        }

        await supabase
          .from("video_room_slides")
          .delete()
          .eq("room_id", roomId);

        console.log(`[handleEndMeeting] Cleaned up ${roomSlides.length} slides`);
      }
    } catch (err) {
      console.warn("[handleEndMeeting] Slide cleanup error:", err);
    }
    
    // Opuść pokój i wyczyść WebRTC
    await leaveRoom();
    webrtcPeer.cleanup();
    
    // Wywołaj callback nawigacji (opcjonalny)
    if (onEndMeeting) {
      onEndMeeting();
    } else {
      // Fallback - zamknij pokój bez nawigacji
      onClose();
    }
  }, [isHost, sendSignal, userId, roomId, leaveRoom, webrtcPeer, onEndMeeting, onClose]);

  // Handle slide change (host only)
  const handleSlideChange = useCallback(async (index: number) => {
    if (!manages) return;
    
    setCurrentSlideIndex(index);
    
    await supabase
      .from("video_rooms")
      .update({ current_slide_index: index })
      .eq("id", roomId);
  }, [manages, roomId]);

  // Toggle slide mode - persist to DB so viewers see it
  const handleToggleSlides = useCallback(async () => {
    const newValue = !isShowingSlides;
    setIsShowingSlides(newValue);
    if (newValue) {
      setCurrentSlideIndex(0);
    }
    await supabase
      .from("video_rooms")
      .update({ is_showing_slides: newValue, ...(newValue ? { current_slide_index: 0 } : {}) } as any)
      .eq("id", roomId);
  }, [isShowingSlides, roomId]);

  // Auto-disable slides when screen sharing stops (e.g. user clicks Chrome's "Stop sharing")
  const prevScreenSharingRef = useRef(webrtcPeer.isScreenSharing);
  useEffect(() => {
    const wasSharing = prevScreenSharingRef.current;
    const isSharing = webrtcPeer.isScreenSharing;
    prevScreenSharingRef.current = isSharing;

    if (wasSharing && !isSharing && isShowingSlides && manages) {
      // Screen share just stopped — turn off slides too
      setIsShowingSlides(false);
      supabase
        .from("video_rooms")
        .update({ is_showing_slides: false } as any)
        .eq("id", roomId)
        .then(() => {});
    }
  }, [webrtcPeer.isScreenSharing, isShowingSlides, manages, roomId]);

  // Fullscreen toggle
  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, []);

  // Listen for fullscreen changes
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

   // Detect if host is screen sharing (must be before conditional returns for React hooks rules)
   // Whose shared screen is on the stage: the host's, otherwise a co-host's
   const sharerId = useMemo(() => screenSharerId(participants, hostUserId, cohostIds), [participants, hostUserId, cohostIds]);
   const hostIsScreenSharing = !!sharerId;

   // PASSWORD GATE (for non-host users when room has a password)
  if (!passwordVerified) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-background">
        <Card className="w-full max-w-sm mx-4">
          <CardContent className="pt-6 space-y-4">
            <div className="text-center">
              <Lock className="w-12 h-12 mx-auto text-primary mb-3" />
              <h2 className="text-lg font-semibold">
                {t("videoRoom.passwordRequired", "Wymagane hasło")}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {t("videoRoom.enterRoomPassword", "Wprowadź hasło aby dołączyć do pokoju")}
              </p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="room-password">{t("videoRoom.password", "Hasło")}</Label>
              <Input
                id="room-password"
                type="password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setPasswordError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (passwordInput === roomPassword) {
                      setPasswordVerified(true);
                      sessionStorage.setItem(`room_pwd_${roomId}_${userId}`, "verified");
                    } else {
                      setPasswordError(true);
                    }
                  }
                }}
                placeholder="••••••"
                autoFocus
              />
              {passwordError && (
                <p className="text-sm text-destructive">
                  {t("videoRoom.wrongPassword", "Nieprawidłowe hasło")}
                </p>
              )}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} className="flex-1">
                {t("common.cancel", "Anuluj")}
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  if (passwordInput === roomPassword) {
                    setPasswordVerified(true);
                    sessionStorage.setItem(`room_pwd_${roomId}_${userId}`, "verified");
                  } else {
                    setPasswordError(true);
                  }
                }}
              >
                {t("videoRoom.joinRoom", "Dołącz")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!roomTypeReady) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // "Tryb prywatny": a participant is disconnected and waits here until the host resumes
  if (isHeldOutside) return <StudioPrivateWait onClose={onClose} />;

  // PRE-FLIGHT CHECK (for non-viewers only)
  if (showPreFlight && !isViewer) {
    return (
      <PreFlightCheck
        roomName={roomName}
        roomId={roomId}
        displayName={displayName}
        avatarUrl={avatarUrl}
        isHost={isHost}
        userKey={userId}
        hasExistingBackground={!!roomBackground?.type && !!roomBackground?.value}
        canGoLive={isPreparationMode}
        startWithAudioMuted={config.startWithAudioMuted}
        startWithVideoMuted={config.startWithVideoMuted}
        onReady={async (settings, background, existingStream, goLive) => {
          // Store the PreFlightCheck stream for reuse
          preFlightStreamRef.current = existingStream || null;
          setMediaSettings(settings);
          // Save background to DB if host set one
          if (isHost && background?.type && background?.value) {
            setRoomBackground(background);
            await supabase
              .from("video_rooms")
              .update({
                background_type: background.type,
                background_value: background.value,
              })
              .eq("id", roomId);
          }
          // Remember that PreFlightCheck was completed for this session
          sessionStorage.setItem(preFlightSessionKey, "done");
          sessionStorage.setItem(`mediaSettings_${roomId}_${userId}`, JSON.stringify(settings));
          setShowPreFlight(false);
          if (goLive && isPreparationMode) await handleGoLive();
        }}
        onCancel={onClose}
      />
    );
  }

  // Loading state
  if (isConnecting) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-muted-foreground">{t("videoRoom.connecting", "Łączenie...")}</p>
      </div>
    );
  }

  // Error state
  if (connectionError) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 bg-background">
        <AlertCircle className="w-12 h-12 text-destructive" />
        <p className="text-destructive font-medium">{connectionError}</p>
        <Button onClick={onClose} variant="outline">
          {t("common.back", "Wróć")}
        </Button>
      </div>
    );
  }

  // VIEWER MODE (broadcast - non-host)
  if (isViewer) {
    // Dual-track: camera stream stays in remoteStreams, screen in remoteScreenStreams
    const hostCameraStream = hostUserId ? remoteStreams.get(hostUserId) : null;
    const hostScreenStream = sharerId ? remoteScreenStreams.get(sharerId) : null;
    
    return (
      <ViewerMode
        roomId={roomId}
        roomName={roomName}
        hostStream={hostCameraStream || null}
        screenShareStream={hostIsScreenSharing ? (hostScreenStream || null) : null}
        slides={slides}
        currentSlideIndex={currentSlideIndex}
        isShowingSlides={isShowingSlides}
        displayName={displayName}
        avatarUrl={avatarUrl}
        userId={userId}
        hostUserId={hostUserId || undefined}
        hostDisplayName={hostDisplayName}
        hostAvatarUrl={hostAvatarUrl}
        participantsCount={participants.length + 1}
        roomBackground={roomBackground}
        remoteStreams={remoteStreams}
        onLeave={handleLeave}
        cohostIds={cohostIds}
        handRaised={selfHandRaised}
        onToggleHand={handleToggleHand}
        viewerPeople={peopleForViewer(participants, peopleVisible)}
        viewerCount={countForViewer(participants.length + 1, countVisible)}
        useInitialsOnly={roomType === "broadcast"}
        roomType={roomType}
        eventId={eventId}
        eventType={eventType}
        eventScheduledDate={scheduledDate}
      />
    );
  }

  // MEETING VIEWER MODE: non-host in webinar (meeting) mode → use ViewerMode with thumbnails + local controls
  if (!manages && roomType === "webinar") {
    const hostCameraStream = hostUserId ? remoteStreams.get(hostUserId) : null;
    const hostScreenStream = sharerId ? remoteScreenStreams.get(sharerId) : null;

    return (
      <ViewerMode
        roomId={roomId}
        roomName={roomName}
        hostStream={hostCameraStream || null}
        screenShareStream={hostIsScreenSharing ? (hostScreenStream || null) : null}
        slides={slides}
        currentSlideIndex={currentSlideIndex}
        isShowingSlides={isShowingSlides}
        displayName={displayName}
        avatarUrl={avatarUrl}
        userId={userId}
        hostUserId={hostUserId || undefined}
        hostDisplayName={hostDisplayName}
        hostAvatarUrl={hostAvatarUrl}
        participants={isEdu ? eduVisiblePeople(participants, isStaff) : participants}
        canGiveVoice={isEdu && isStaff}
        cohostIds={cohostIds}
        handRaised={selfHandRaised}
        onToggleHand={handleToggleHand}
        remoteStreams={remoteStreams}
        localStream={myViewStream}
        cameraStream={webrtcPeer.localStream}
        cameraBackground={cameraBackground}
        participantsCount={(isEdu ? eduVisiblePeople(participants, isStaff) : participants).length + 1}
        roomBackground={roomBackground}
        onLeave={handleLeave}
        localControls={{
          isMuted: webrtcPeer.isMuted,
          isVideoOff: webrtcPeer.isVideoOff,
          onToggleMute: toggleMuteGuarded,
          onToggleVideo: toggleVideoGuarded,
        }}
        useInitialsOnly={false}
        roomType={roomType}
        eventId={eventId}
        eventType={eventType}
        eventScheduledDate={scheduledDate}
      />
    );
  }

  // FULL MODE (host in broadcast, or host in webinar) — unified with ViewerMode
  // For the host, we treat their own local stream as the "host stream" when alone,
  // or show the spotlight participant's stream as the main video.
  // The host's local stream goes into the thumbnail strip alongside other participants.

  // Determine host stream for ViewerMode: spotlight logic is handled inside ViewerMode
  const hostStreamForView = hostUserId
    ? remoteStreams.get(hostUserId) || myViewStream
    : myViewStream;

  // Build the VideoControls as a node to pass to ViewerMode
  const hostControlsNode = (
    <>
      <VideoControls
        isMuted={webrtcPeer.isMuted}
        isVideoOff={webrtcPeer.isVideoOff}
        isScreenSharing={webrtcPeer.isScreenSharing}
        isChatOpen={isChatOpen}
        isHost={isHost}
        onToggleMute={webrtcPeer.toggleMute}
        onToggleVideo={webrtcPeer.toggleVideo}
        cameraBackground={cameraBackground}
        onToggleScreenShare={config.enableScreenShare && supportsScreenShare ? webrtcPeer.toggleScreenShare : () => {}}
        supportsScreenShare={config.enableScreenShare && supportsScreenShare}
        onToggleChat={() => setIsChatOpen((prev) => !prev)}
        chatUnreadCount={chatUnreadCount}
        onLeave={handleLeave}
        onEndMeeting={isHost ? handleEndMeeting : undefined}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        showSlideControls={manages}
        isShowingSlides={isShowingSlides}
        onToggleSlides={handleToggleSlides}
        currentSlide={currentSlideIndex}
        totalSlides={slides.length}
        onPrevSlide={() => handleSlideChange(Math.max(0, currentSlideIndex - 1))}
        onNextSlide={() => handleSlideChange(Math.min(slides.length - 1, currentSlideIndex + 1))}
        onOpenSlideManager={() => setOpenSlideManagerSignal(prev => prev + 1)}
        onTogglePIP={() => setPipRequestSignal(prev => prev + 1)}
        currentQuality={isHost ? videoQuality : undefined}
        onToggleQuality={isHost ? () => {
          const newQuality = videoQuality === "720p" ? "1080p" : "720p";
          const newRes = newQuality === "1080p" ? HD_VIDEO_RESOLUTION : DEFAULT_VIDEO_RESOLUTION;
          setVideoQuality(newQuality);
          webrtcPeer.changeVideoQuality(newRes);
        } : undefined}
        isPreparationMode={isPreparationMode}
        onGoLive={isPreparationMode ? handleGoLive : undefined}
      />

      {/* Mobile: fullscreen overlay chat (Zoom-style) */}
      {config.enableChat && isChatOpen && (
        <div className="md:hidden absolute inset-0 z-40 bg-slate-900/95 backdrop-blur-sm">
          {myViewStream && !webrtcPeer.isVideoOff && (
            <div className="absolute top-14 left-3 z-50 w-32 h-20 rounded-lg overflow-hidden shadow-lg border border-white/20">
              <HostPipVideo stream={myViewStream} />
            </div>
          )}
          <RoomChat
            roomId={roomId}
            userId={userId}
            displayName={displayName}
            avatarUrl={avatarUrl}
            hostUserId={hostUserId || undefined}
            isOpen={true}
            onClose={() => setIsChatOpen(false)}
            className="h-full"
            isHostUser={manages}
          />
        </div>
      )}
    </>
  );

  return (
    <div ref={containerRef} className="flex flex-col h-full" style={{ overscrollBehavior: "none", touchAction: "none" }}>
      {/* Preparation mode banner */}
      {isPreparationMode && (
        <div className="eq-room-prep bg-amber-600/90 backdrop-blur-sm text-white text-center py-2 px-4 text-sm font-medium flex items-center justify-center gap-2 flex-shrink-0 relative z-10">
          <span className="relative flex h-2 w-2 flex-none">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
          <span className="eq-prep-long">{t("videoRoom.preparationMode", "Tryb przygotowania — uczestnicy czekają w poczekalni")}</span>
          <span className="eq-prep-short">Przygotowanie — uczestnicy czekają</span>
        </div>
      )}
      {browserWarning && !warningClosed && (
        <div role="status" data-testid="room-browser-warning" className="eq-room-notice mx-2 my-2 flex flex-shrink-0 items-start gap-2 rounded-lg border border-slate-700 bg-slate-800 py-2 pl-3 pr-1 text-sm text-slate-200">
          <Info className="mt-0.5 h-4 w-4 flex-none" />
          <p className="min-w-0 flex-1 leading-snug">
            <span className="eq-notice-long">{browserWarning.text}</span>
            <span className="eq-notice-short">{browserWarning.short}</span>
          </p>
          <button type="button" onClick={closeWarning} aria-label="Zamknij ostrzeżenie" className="-my-1 flex h-10 w-10 flex-none items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="flex-1 min-h-0 relative overflow-hidden">
      <ViewerMode
        roomId={roomId}
        roomName={roomName}
        hostStream={hostStreamForView}
        screenShareStream={webrtcPeer.isScreenSharing ? webrtcPeer.screenStream : (sharerId ? remoteScreenStreams.get(sharerId) || null : null)}
        slides={slides}
        currentSlideIndex={currentSlideIndex}
        isShowingSlides={isShowingSlides}
        displayName={displayName}
        avatarUrl={avatarUrl}
        userId={userId}
        hostUserId={hostUserId || undefined}
        hostDisplayName={displayName}
        hostAvatarUrl={avatarUrl}
        participantsCount={participants.length}
        roomBackground={roomBackground}
        onLeave={handleLeave}
        remoteStreams={remoteStreams}
        participants={participants}
        localStream={myViewStream}
        cameraStream={webrtcPeer.localStream}
        cameraBackground={cameraBackground}
        localControls={{
          isMuted: webrtcPeer.isMuted,
          isVideoOff: webrtcPeer.isVideoOff,
          onToggleMute: webrtcPeer.toggleMute,
          onToggleVideo: webrtcPeer.toggleVideo,
        }}
        isHostMode
        onChangeBackground={isHost ? handleChangeBackground : undefined}
        hostControls={hostControlsNode}
        onEndMeeting={isHost ? handleEndMeeting : undefined}
        onToggleScreenShare={config.enableScreenShare && supportsScreenShare ? webrtcPeer.toggleScreenShare : undefined}
        isScreenSharing={webrtcPeer.isScreenSharing}
        supportsScreenShare={config.enableScreenShare && supportsScreenShare}
        onToggleSlides={manages ? handleToggleSlides : undefined}
        onPrevSlide={() => handleSlideChange(Math.max(0, currentSlideIndex - 1))}
        onNextSlide={() => handleSlideChange(Math.min(slides.length - 1, currentSlideIndex + 1))}
        onSlidesUpdate={setSlides}
        onSlideChange={handleSlideChange}
        openSlideManagerSignal={openSlideManagerSignal}
        pipRequestSignal={pipRequestSignal}
        eventMode={isHost ? eventModeOf(eventModeRaw, roomType) : undefined}
        onChangeEventMode={isHost ? handleChangeEventMode : undefined}
        isPrivate={isHost ? isPreparationMode : undefined}
        onTogglePrivate={isHost ? handleTogglePrivate : undefined}
        peopleVisible={peopleVisible}
        onTogglePeopleVisible={manages ? handleTogglePeopleVisible : undefined}
        onMuteAll={manages ? handleMuteAll : undefined}
        canRecord={powers.canRecord}
        hostSettings={manages ? {
          cohostIds,
          onSetCohost: powers.canAppointCohost ? handleSetCohost : undefined,
          countVisible, micsLocked, camerasLocked: camsLocked,
          showCountSwitch: roomType === "broadcast",
          onChange: handleRoomSetting,
          onCamerasOffAll: handleCamerasOffAll,
          onDownloadAttendance: handleDownloadAttendance,
        } : undefined}
        useInitialsOnly={roomType === "broadcast"}
        roomType={roomType}
        eventId={eventId}
        eventType={eventType}
        eventScheduledDate={scheduledDate}
      />
      </div>
    </div>
  );
};
