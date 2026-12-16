import React, { useRef, useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LogOut, Crown, Presentation, Users, MessageCircle, Mic, MicOff, Video, VideoOff, PhoneOff, MonitorUp, MonitorOff, ChevronLeft, ChevronRight, Upload, PictureInPicture2, AudioLines, Focus, LayoutGrid, Rows3, Link2, UserPlus, PanelRightClose, PanelRightOpen, MoreHorizontal, Maximize2, Hand, Smile } from "lucide-react";
import { RoomReactionLayer, RoomReactionMenu, useRoomReactions } from "./RoomReactions";
import { useRoomStageChannel } from "./roomStageChannel";
import { RoomPollChip, RoomPollPanel, useRoomPoll } from "./RoomPoll";
import { RoomSlideNotes } from "./RoomSlideNotes";
import { ChartNoAxesColumn, NotepadText, MousePointerClick, HandHeart, ShieldCheck } from "lucide-react";
import { RoomActionPanel, RoomPrivacyPanel, RoomStageChips, RoomTalkForm, RoomTalkInbox, useRoomExtras } from "./RoomExtras";
import { chatPresetFor, pairSwitchProblem } from "@/lib/roomExtras";
import { toast } from "sonner";
import { getAppUrl, useAppUrl } from "@/hooks/useAppUrl";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { VideoLayoutMode } from "./VideoControls";
import { cn } from "@/lib/utils";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { useIsMobile } from "@/hooks/use-mobile";
import { useStudioLook } from "./StudioEntry";
import { RoomChat } from "./RoomChat";
import { ParticipantVideo } from "./ParticipantVideo";
import { MiniVideoAvatar } from "./MiniVideoAvatar";
import { ParticipantsList, ParticipantModerationMenu } from "./ParticipantsList";
import { SlidePresenter } from "./SlidePresenter";
import { applySpeaker } from "@/lib/meetingDevices";
import { RoomHostMenu } from "./RoomHostMenu";
import { RoomCameraMenu } from "./RoomCameraMenu";
import type { CameraBackgroundState } from "@/hooks/useCameraBackground";
import { RoomMobileMenu } from "./RoomMobileMenu";
import { mirrorChosen, saveMirror } from "@/lib/meetingDevices";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EVENT_MODES, eventModesFor, PRIVATE_MODE, type EventMode, type ViewerPerson, type RoomHostSettings } from "@/lib/roomMode";
import { WHITEBOARD_IMAGE, addRoomSlide, isWhiteboardSlide, isYoutubeSlide, youtubeSlideFromLink } from "@/lib/roomContent";
import { RoomLiveBadge } from "./RoomLiveBadge";
import { SlideMedia } from "./SlideMedia";
import { useVoiceActivity, useMultiVoiceActivity } from "@/hooks/useVoiceActivity";
import type { RoomParticipant } from "@/hooks/useRoomSignaling";
import type { BackgroundSettings } from "./BackgroundPicker";
import { useLobbyConfig } from "@/hooks/useLobbyConfig";
import { LobbyRenderer } from "@/components/lobby/LobbyRenderer";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useSlideAnnotations, type AnnotationTool } from "@/hooks/useSlideAnnotations";
import { AnnotationLayer } from "./AnnotationLayer";
import { AnnotationToolbar } from "./AnnotationToolbar";
import { PresenterStudioPanel } from "./PresenterStudioPanel";
import { PresenterFilesDialog } from "./PresenterFilesDialog";
import { RecordingControls } from "./RecordingControls";
import { slideSwipeStep } from "./roomPhone";

export interface Slide {
  id: string;
  slide_index: number;
  image_url: string;
  media_type?: string | null;
  media_url?: string | null;
  source_name?: string | null;
}

// Helper to extract initials from a name
const getInitials = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() || "")
    .join("") || "?";

// ──── Persistent remote audio elements — always mounted for uninterrupted audio ────
const RemoteAudio = ({ stream }: { stream: MediaStream }) => {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.srcObject = stream;
    const el = ref.current;
    applySpeaker(el);
    const tryPlay = () => {
      el.play().catch(() => {
        // Autoplay blocked — retry on user gesture
        const retryOnGesture = () => {
          el.play().catch(() => {});
        };
        document.addEventListener('click', retryOnGesture, { once: true });
        document.addEventListener('touchstart', retryOnGesture, { once: true });
      });
    };
    tryPlay();
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
};

const RemoteAudioElements = React.memo(({
  remoteStreams,
}: {
  remoteStreams?: Map<string, MediaStream>;
}) => {
  if (!remoteStreams || remoteStreams.size === 0) return null;
  return (
    <>
      {Array.from(remoteStreams.entries()).map(([userId, stream]) => (
        <RemoteAudio key={userId} stream={stream} />
      ))}
    </>
  );
});
RemoteAudioElements.displayName = "RemoteAudioElements";

// ──── Memoized ThumbnailStrip — defined at module level to prevent video remounting ────
interface ThumbnailStripProps {
  hasThumbnails: boolean;
  showLocalInThumbnails: boolean;
  localStream?: MediaStream | null;
  localControls?: {
    isMuted: boolean;
    isVideoOff: boolean;
    onToggleMute: () => void;
    onToggleVideo: () => void;
  };
  displayName: string;
  avatarUrl?: string;
  localIsSpeaking: boolean;
  thumbnailParticipants: RoomParticipant[];
  remoteStreams?: Map<string, MediaStream>;
  remoteSpeakingStates: Map<string, boolean>;
  onSpotlightClick: (id: string | "local") => void;
  useInitialsOnly?: boolean;
  className?: string;
}

const MemoizedThumbnailStrip = React.memo(({
  hasThumbnails,
  showLocalInThumbnails,
  localStream,
  localControls,
  displayName,
  avatarUrl,
  localIsSpeaking,
  thumbnailParticipants,
  remoteStreams,
  remoteSpeakingStates,
  onSpotlightClick,
  useInitialsOnly,
  className,
}: ThumbnailStripProps) => {
  if (!hasThumbnails) return null;
  return (
    <div className={cn("flex gap-3 overflow-x-auto py-1.5 px-2 bg-gradient-to-r from-slate-800/60 via-slate-800/40 to-slate-800/60 flex-nowrap", className)} style={{ overscrollBehaviorX: 'contain', scrollSnapType: 'x mandatory' }}>
      {showLocalInThumbnails && localStream && localControls && (
        <div
          className={cn(
            "flex-shrink-0 flex flex-col items-center gap-0.5 cursor-pointer",
            !localControls.isMuted && localIsSpeaking && "ring-2 ring-emerald-500 rounded-full"
          )}
          onClick={() => onSpotlightClick("local")}
        >
          <MiniVideoAvatar
            stream={localStream}
            displayName={displayName}
            avatarUrl={avatarUrl}
            isVideoOff={localControls.isVideoOff}
            isLocal
            className="w-10 h-10 sm:w-12 sm:h-12"
          />
          <span className="text-[9px] text-white/70 truncate max-w-[48px]">{useInitialsOnly ? getInitials(displayName) : displayName.split(" ")[0]}</span>
        </div>
      )}
      {thumbnailParticipants.map(p => {
        const stream = remoteStreams?.get(p.user_id) || null;
        const speaking = !p.is_muted && (remoteSpeakingStates.get(p.user_id) || false);
        return (
          <div
            key={p.user_id}
            className={cn(
              "flex-shrink-0 flex flex-col items-center gap-0.5 cursor-pointer",
              speaking && "ring-2 ring-emerald-500 rounded-full"
            )}
            onClick={() => onSpotlightClick(p.user_id)}
          >
            <MiniVideoAvatar
              stream={stream}
              displayName={p.display_name}
              avatarUrl={p.avatar_url}
              isVideoOff={p.is_video_off}
              className="w-10 h-10 sm:w-12 sm:h-12"
            />
            <span className="text-[9px] text-white/70 truncate max-w-[48px]">{useInitialsOnly ? getInitials(p.display_name) : p.display_name.split(" ")[0]}</span>
          </div>
        );
      })}
    </div>
  );
});
MemoizedThumbnailStrip.displayName = "MemoizedThumbnailStrip";

interface ViewerModeProps {
  roomId: string;
  roomName: string;
  hostStream: MediaStream | null;
  screenShareStream: MediaStream | null;
  slides: Slide[];
  currentSlideIndex: number;
  isShowingSlides: boolean;
  displayName: string;
  avatarUrl?: string;
  userId: string;
  hostUserId?: string;
  hostDisplayName?: string;
  hostAvatarUrl?: string;
  participantsCount: number;
  roomBackground?: BackgroundSettings;
  onLeave: () => void;
  // Meeting mode: participant thumbnails
  remoteStreams?: Map<string, MediaStream>;
  participants?: RoomParticipant[];
  localStream?: MediaStream | null;
  // Meeting mode: local mic/cam controls
  localControls?: {
    isMuted: boolean;
    isVideoOff: boolean;
    onToggleMute: () => void;
    onToggleVideo: () => void;
  };
  // Host mode: full controls rendered externally (desktop only)
  isHostMode?: boolean;
  hostControls?: React.ReactNode;
  // Host mobile actions
  onEndMeeting?: () => void;
  onToggleScreenShare?: () => void;
  isScreenSharing?: boolean;
  supportsScreenShare?: boolean;
  onToggleSlides?: () => void;
  onPrevSlide?: () => void;
  onNextSlide?: () => void;
  // Slide management callbacks
  onSlidesUpdate?: (slides: Slide[]) => void;
  onSlideChange?: (index: number) => Promise<void>;
  // External signal to open slide manager (increment to trigger)
  openSlideManagerSignal?: number;
  // PIP request signal (increment to trigger)
  pipRequestSignal?: number;
  // Show only initials in participant list (webinar privacy)
  useInitialsOnly?: boolean;
  // Room type: "broadcast" = webinar (host-only media), "webinar" = P2P meeting
  roomType?: "broadcast" | "webinar";
  // Event info for join link
  eventId?: string;
  eventType?: "webinar" | "meeting";
  /** Scheduled start (ISO) — used by the lobby countdown / date placeholders. */
  eventScheduledDate?: string | null;
  /** Host: current "Typ wydarzenia" and its change. */
  eventMode?: EventMode;
  onChangeEventMode?: (mode: EventMode) => void;
  /** Host: "Tryb prywatny" (participants wait outside) and its switch. */
  isPrivate?: boolean;
  onTogglePrivate?: (on: boolean) => void;
  /** Host in a webinar: people list switched on for participants. */
  peopleVisible?: boolean;
  onTogglePeopleVisible?: (value: boolean) => void;
  onMuteAll?: () => void;
  /** Tryb Edu: a partner who is not the host may mute participants and give them voice. */
  canGiveVoice?: boolean;
  /** Host changes the room background from the camera menu. */
  onChangeBackground?: (settings: BackgroundSettings) => void;
  /** Webinar participant: people the host allowed to be seen (initials); empty = hidden. */
  viewerPeople?: ViewerPerson[];
  /** Webinar participant: number of people, only when the host switched the count on. */
  viewerCount?: number | null;
  /** Host: switches and one-click actions of the people list. */
  hostSettings?: RoomHostSettings;
  /** Co-hosts of the room, for the mark in the people list. */
  cohostIds?: string[];
  /** Own raised hand and its change; available to every non-host, including guests. */
  handRaised?: boolean;
  onToggleHand?: () => void;
  /** Recording stays with the host; a co-host gets false. */
  canRecord?: boolean;
  /** The camera stream itself (quality settings act on it); `localStream` may carry the changed background. */
  cameraStream?: MediaStream | null;
  /** "Tło kamery": blur or a picture behind the person. */
  cameraBackground?: CameraBackgroundState;
}

export const ViewerMode = ({
  roomId,
  roomName,
  hostStream,
  screenShareStream,
  slides,
  currentSlideIndex,
  isShowingSlides,
  displayName,
  avatarUrl,
  userId,
  hostUserId,
  hostDisplayName,
  hostAvatarUrl,
  participantsCount,
  roomBackground,
  onLeave,
  remoteStreams,
  participants,
  localStream,
  localControls,
  isHostMode = false,
  hostControls,
  onEndMeeting,
  onToggleScreenShare,
  isScreenSharing = false,
  supportsScreenShare = false,
  onToggleSlides,
  onPrevSlide,
  onNextSlide,
  onSlidesUpdate,
  onSlideChange,
  openSlideManagerSignal,
  pipRequestSignal,
  useInitialsOnly,
  roomType,
  eventId,
  eventType,
  eventScheduledDate,
  eventMode,
  onChangeEventMode,
  isPrivate,
  onTogglePrivate,
  peopleVisible,
  onTogglePeopleVisible,
  onMuteAll,
  canGiveVoice,
  onChangeBackground,
  viewerPeople,
  viewerCount,
  hostSettings,
  cohostIds,
  handRaised = false,
  onToggleHand,
  canRecord = true,
  cameraStream,
  cameraBackground,
}: ViewerModeProps) => {
  const { appUrl: configuredAppUrl } = useAppUrl();
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const studio = useStudioLook();
  const videoRef = useRef<HTMLVideoElement>(null);
  const screenRef = useRef<HTMLVideoElement>(null);
  const pipVideoRef = useRef<HTMLVideoElement>(null);
  const chatPipRef = useRef<HTMLVideoElement>(null);
  const bgAudioCtxRef = useRef<AudioContext | null>(null);
  const bgAudioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const pipWasActiveRef = useRef(false);
  const [activeView, setActiveView] = useState<"video" | "screen" | "slides">("video");
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isChatTyping, setIsChatTyping] = useState(false);
  const slideTouchStart = useRef<{ x: number; y: number } | null>(null);
  const [isLayoutOpen, setIsLayoutOpen] = useState(false);
  const [stageOnly, setStageOnly] = useState(false);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [isReactionMenuOpen, setIsReactionMenuOpen] = useState(false);
  const { reactions, sendReaction } = useRoomReactions(roomId, userId);
  // Stage signals (laser pointer, "the poll changed") and the poll itself — Studio look only
  const stage = useRoomStageChannel(roomId);
  const { poll, start: startPoll, end: endPoll, vote: votePoll } = useRoomPoll(roomId, userId, !!isHostMode, stage, studio);
  const [isPollOpen, setIsPollOpen] = useState(false);
  // Stage button, "Porozmawiajmy" and participant permissions — Studio look only
  const { extras, update: updateExtras, requestTalk, cancelTalk } = useRoomExtras(roomId, userId, !!isHostMode, stage, studio);
  const [isActionOpen, setIsActionOpen] = useState(false);
  const [isTalkOpen, setIsTalkOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  // Participant's own choice: sign new chat messages with the full name (only where the host allows it)
  const [signName, setSignName] = useState(() => { try { return localStorage.getItem("eq-room-sign-name") === "1"; } catch { return false; } });
  const changeSignName = (on: boolean) => { setSignName(on); try { localStorage.setItem("eq-room-sign-name", on ? "1" : "0"); } catch { /* private mode */ } };
  // Requests go to the room's host only; a co-host does not see them
  const isRoomOwner = !!isHostMode && !!hostUserId && hostUserId === userId;
  const chatOff = studio && !extras.chat;
  const questionsOff = studio && !extras.questions;
  const handsOff = studio && !extras.hands && !isHostMode;
  const changeEventMode = onChangeEventMode ? (mode: EventMode) => {
    const problem = mode === "pair" ? pairSwitchProblem(participantsCount) : null;
    if (problem) { toast.error(problem); return; }
    onChangeEventMode(mode);
    if (studio) void updateExtras({ chat: chatPresetFor(mode) });
  } : undefined;
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [layoutMode, setLayoutMode] = useState<VideoLayoutMode>(studio && roomType === "webinar" ? "grid" : "spotlight");
  const [isSideGridCollapsed, setIsSideGridCollapsed] = useState(false);
  const isChatOpenRef = useRef(false);

  // ===== Presenter studio (admin host only) =====
  const { isAdmin } = useIsAdmin();
  const isPresenterStudio = isHostMode && isAdmin;
  const presentationAreaRef = useRef<HTMLDivElement>(null);
  const [annotationTool, setAnnotationTool] = useState<AnnotationTool>("pointer");
  const [annotationColor, setAnnotationColor] = useState("#ef4444");
  const [annotationWidth, setAnnotationWidth] = useState(3);
  const [isStudioPanelOpen, setIsStudioPanelOpen] = useState(true);
  const [isPresenterFilesOpen, setIsPresenterFilesOpen] = useState(false);
  const { annotations, addAnnotation, undoLast, redoLast, canRedo, clearAll } = useSlideAnnotations(
    roomId,
    currentSlideIndex,
    true
  );

  const handleAnnotationCommit = useCallback(
    (a: { tool: AnnotationTool; color: string; width: number; points: { x: number; y: number }[] | null; text_value: string | null }) => {
      addAnnotation({ ...a, created_by: userId }).catch(() => {
        toast.error("Nie udało się zapisać adnotacji");
      });
    },
    [addAnnotation, userId]
  );

  // Presenter keyboard shortcuts: P marker, T tekst, Esc wskaźnik
  useEffect(() => {
    if (!isPresenterStudio) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      if (e.key === "Escape") setAnnotationTool("pointer");
      else if (e.key.toLowerCase() === "p") setAnnotationTool("marker");
      else if (e.key.toLowerCase() === "t") setAnnotationTool("text");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isPresenterStudio]);


  const cycleLayout = useCallback(() => {
    setLayoutMode(prev => prev === "spotlight" ? "grid" : prev === "grid" ? "stack" : "spotlight");
  }, []);

  const handleCopyJoinLink = useCallback(async () => {
    if (!eventId) return;
    const baseUrl = await getAppUrl();
    const path = eventType === "meeting"
      ? `/meeting-info/${eventId}`
      : `/webinars/${eventId}`;
    const url = `${baseUrl}${path}`;
    await navigator.clipboard.writeText(url);
    toast.success(t("videoRoom.linkCopied", "Link skopiowany do schowka"));
  }, [eventId, eventType, t]);

  const layoutIcon = layoutMode === "grid" ? LayoutGrid : layoutMode === "stack" ? Rows3 : Focus;
  const layoutLabel = layoutMode === "grid"
    ? t("videoRoom.layoutGrid", "Widok kafelków")
    : layoutMode === "stack"
      ? t("videoRoom.layoutStack", "Widok listy")
      : t("videoRoom.layoutSpotlight", "Widok główny mówcy");

  // Open chat on desktop after first render (isMobile is undefined initially)
  useEffect(() => {
    if (isMobile === false) {
      setIsChatOpen(true);
      isChatOpenRef.current = true;
      if (isHostMode) setIsParticipantsOpen(true);
    } else if (isMobile === true) {
      const chatVisible = studio && isHostMode;
      setIsChatOpen(chatVisible);
      isChatOpenRef.current = chatVisible;
      // the first render reports "desktop" for a moment; without this the list stayed open over the whole phone screen
      setIsParticipantsOpen(false);
    }
  }, [isMobile, isHostMode, studio]);
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  const [isEventModeOpen, setIsEventModeOpen] = useState(false);
  const [isSlideManagerOpen, setIsSlideManagerOpen] = useState(false);
  const [slideManagerWidth, setSlideManagerWidthState] = useState<number>(() => {
    const v = Number(typeof window !== 'undefined' ? localStorage.getItem('slide-manager-width') : 0);
    return v >= 300 ? v : 480;
  });
  const setSlideManagerWidth = (w: number) => {
    setSlideManagerWidthState(w);
    try { localStorage.setItem('slide-manager-width', String(Math.round(w))); } catch {}
  };

  // ──── Draggable PIP overlay state ────
  const [pipPosition, setPipPosition] = useState<{ x: number; y: number }>({ x: -1, y: -1 });
  const [isDraggingPip, setIsDraggingPip] = useState(false);
  const dragStartRef2 = useRef({ x: 0, y: 0, pipX: 0, pipY: 0 });
  const pipContainerRef = useRef<HTMLDivElement>(null);

  // Initialize default PIP position (top-right)
  useEffect(() => {
    if (pipPosition.x === -1 && pipContainerRef.current) {
      const parent = pipContainerRef.current.parentElement;
      if (parent) {
        const rect = parent.getBoundingClientRect();
        const pipW = isMobile ? 144 : 160; // w-36=144, sm:w-40=160
        setPipPosition({ x: rect.width - pipW - 16, y: 48 });
      }
    }
  }, [activeView, isMobile, pipPosition.x]);

  // Reset PIP position when activeView changes
  useEffect(() => {
    setPipPosition({ x: -1, y: -1 });
  }, [activeView]);

  const handlePipDragStart = useCallback((clientX: number, clientY: number) => {
    setIsDraggingPip(true);
    dragStartRef2.current = { x: clientX, y: clientY, pipX: pipPosition.x, pipY: pipPosition.y };
  }, [pipPosition]);

  const handlePipDragMove = useCallback((clientX: number, clientY: number) => {
    if (!isDraggingPip || !pipContainerRef.current) return;
    const parent = pipContainerRef.current.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const pipW = isMobile ? 144 : 160;
    const pipH = isMobile ? 96 : 112;
    const dx = clientX - dragStartRef2.current.x;
    const dy = clientY - dragStartRef2.current.y;
    const maxX = rect.width - pipW;
    const maxY = rect.height - pipH;
    setPipPosition({
      x: Math.min(Math.max(dragStartRef2.current.pipX + dx, 0), maxX),
      y: Math.min(Math.max(dragStartRef2.current.pipY + dy, 0), maxY),
    });
  }, [isDraggingPip, isMobile]);

  const handlePipDragEnd = useCallback(() => {
    setIsDraggingPip(false);
  }, []);

  // Global mouse/touch move+end listeners for dragging
  useEffect(() => {
    if (!isDraggingPip) return;
    const onMouseMove = (e: MouseEvent) => handlePipDragMove(e.clientX, e.clientY);
    const onMouseUp = () => handlePipDragEnd();
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      handlePipDragMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchEnd = () => handlePipDragEnd();
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [isDraggingPip, handlePipDragMove, handlePipDragEnd]);

  // ──── Voice-activated spotlight for meeting mode ────
  const isMeetingMode = roomType === "webinar" && !!(remoteStreams && participants) && (isHostMode || participants.length > 0);
  // Studio look, phone, webinar participant: stage, host and chat stacked instead of full-screen overlays
  const stackViewer = studio && !!isMobile && !isHostMode && !isMeetingMode;
  useEffect(() => { if (stackViewer) setIsChatOpen(true); }, [stackViewer]);
  const { isSpeaking: localIsSpeaking } = useVoiceActivity(isMeetingMode ? (localStream || null) : null);
  const remoteSpeakingStates = useMultiVoiceActivity(
    isMeetingMode ? (remoteStreams || new Map()) : new Map()
  );

  // Voice spotlight toggle
  const [voiceSpotlightEnabled, setVoiceSpotlightEnabled] = useState(true);
  const voiceSpotlightEnabledRef = useRef(voiceSpotlightEnabled);
  voiceSpotlightEnabledRef.current = voiceSpotlightEnabled;

  const [spotlightId, setSpotlightId] = useState<string | "local" | null>(null);
  const [voiceSpotlight, setVoiceSpotlight] = useState<string | "local" | null>(null);
  const lastSwitchRef = useRef<number>(0);
  const manualTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Refs for values read inside setInterval (avoid stale closures)
  const localIsSpeakingRef = useRef(localIsSpeaking);
  localIsSpeakingRef.current = localIsSpeaking;
  const remoteSpeakingRef = useRef(remoteSpeakingStates);
  remoteSpeakingRef.current = remoteSpeakingStates;
  const voiceSpotlightRef = useRef(voiceSpotlight);
  voiceSpotlightRef.current = voiceSpotlight;
  const participantsRef = useRef(participants);
  participantsRef.current = participants;
  const localControlsRef = useRef(localControls);
  localControlsRef.current = localControls;

  // Voice-activated spotlight detection — polling via setInterval for reliability
  useEffect(() => {
    if (!isMeetingMode) return;
    const interval = setInterval(() => {
      if (spotlightId !== null) return; // manual mode — skip
      if (!voiceSpotlightEnabledRef.current) return; // voice spotlight disabled
      const now = Date.now();
      if (now - lastSwitchRef.current < 400) return;

      const currentParticipants = participantsRef.current || [];
      const currentRemoteSpeaking = remoteSpeakingRef.current;
      const currentLocalControls = localControlsRef.current;

      let speakerId: string | "local" | null = null;
      for (const p of currentParticipants) {
        if (!p.is_muted && currentRemoteSpeaking.get(p.user_id)) {
          speakerId = p.user_id;
          break;
        }
      }
      if (!speakerId && currentLocalControls && !currentLocalControls.isMuted && localIsSpeakingRef.current) {
        speakerId = "local";
      }

      if (speakerId && speakerId !== voiceSpotlightRef.current) {
        setVoiceSpotlight(speakerId);
        lastSwitchRef.current = now;
      }
    }, 250);
    return () => clearInterval(interval);
  }, [isMeetingMode, spotlightId]); // Only these 2 deps — rest via refs

  // Manual spotlight: return to auto after 5s of silence
  useEffect(() => {
    if (spotlightId === null) return;
    const isSpeaking = spotlightId === "local"
      ? (localControls && !localControls.isMuted && localIsSpeaking)
      : (!participants?.find(p => p.user_id === spotlightId)?.is_muted && remoteSpeakingStates.get(spotlightId as string));

    if (isSpeaking) {
      if (manualTimeoutRef.current) { clearTimeout(manualTimeoutRef.current); manualTimeoutRef.current = null; }
    } else if (!manualTimeoutRef.current) {
      manualTimeoutRef.current = setTimeout(() => { setSpotlightId(null); manualTimeoutRef.current = null; }, 5000);
    }
    return () => { if (manualTimeoutRef.current) { clearTimeout(manualTimeoutRef.current); manualTimeoutRef.current = null; } };
  }, [spotlightId, localIsSpeaking, remoteSpeakingStates, localControls, participants]);

  // Determine effective spotlight
  const getEffectiveSpotlight = useCallback((): string | "local" => {
    if (spotlightId === "local") return "local";
    if (spotlightId && participants?.some(p => p.user_id === spotlightId)) return spotlightId;
    if (voiceSpotlight === "local") return "local";
    if (voiceSpotlight && participants?.some(p => p.user_id === voiceSpotlight)) return voiceSpotlight;
    // Default: if host mode, show first remote; if viewer, show host
    if (isHostMode) {
      return participants && participants.length > 0 ? participants[0].user_id : "local";
    }
    const remoteHost = participants?.find(p => p.is_host);
    if (remoteHost) return remoteHost.user_id;
    return participants && participants.length > 0 ? participants[0].user_id : "local";
  }, [spotlightId, voiceSpotlight, participants, isHostMode]);

  const effectiveSpotlight = isMeetingMode ? getEffectiveSpotlight() : null;

  // Determine the main stream based on spotlight
  const spotlightStream = (() => {
    if (!isMeetingMode || !effectiveSpotlight) return hostStream;
    if (effectiveSpotlight === "local") return localStream || null;
    return remoteStreams?.get(effectiveSpotlight) || hostStream;
  })();

  // Track video track mute/unmute for instant avatar fallback (viewer side)
  const [streamVideoActive, setStreamVideoActive] = useState(true);
  useEffect(() => {
    const stream = isMeetingMode ? spotlightStream : hostStream;
    if (!stream) { setStreamVideoActive(false); return; }
    const checkTracks = () => {
      const tracks = stream.getVideoTracks();
      setStreamVideoActive(tracks.length > 0 && tracks.some(t => t.enabled && t.readyState === 'live'));
    };
    checkTracks();
    const tracks = stream.getVideoTracks();
    tracks.forEach(t => {
      t.addEventListener('mute', checkTracks);
      t.addEventListener('unmute', checkTracks);
      t.addEventListener('ended', checkTracks);
    });
    return () => {
      tracks.forEach(t => {
        t.removeEventListener('mute', checkTracks);
        t.removeEventListener('unmute', checkTracks);
        t.removeEventListener('ended', checkTracks);
      });
    };
  }, [hostStream, spotlightStream, isMeetingMode]);

  // Determine if the main view video should show avatar fallback (camera off)
  const videoOffForMainView = (() => {
    if (isMeetingMode) {
      if (effectiveSpotlight === "local") return localControls?.isVideoOff ?? false;
      const spotP = participants?.find(p => p.user_id === effectiveSpotlight);
      const spotVideoOff = spotP?.is_video_off ?? false;
      if (spotVideoOff) return true;
      // Also check actual track state for instant detection
      if (effectiveSpotlight !== "local" && !streamVideoActive) return true;
      return false;
    }
    // Broadcast mode
    if (isHostMode) return localControls?.isVideoOff ?? false;
    const hostP = participants?.find(p => p.is_host);
    const hostVideoOff = hostP?.is_video_off ?? false;
    if (hostVideoOff) return true;
    // Also check actual track state for instant detection on viewer side
    if (!streamVideoActive) return true;
    return false;
  })();

  // Stream shown in the small PIP overlay during slides/screen share
  // Skip participants whose stream contains screen track (is_screen_sharing)
  const [cameraMirrored, setCameraMirrored] = useState(mirrorChosen);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pipOverlayStream = (() => {
    // Broadcast mode
    if (!isMeetingMode) {
      return hostStream;
    }
    
    // Meeting mode: during slides/screen, show PIP
    if (activeView === "slides" || activeView === "screen") {
      if (!isHostMode) {
        // Non-host: use hostStream prop (camera via dual-track, always available)
        if (hostStream) return hostStream;
        // Fallback: find host in participants
        const hostP = participants?.find(p => p.is_host);
        if (hostP) {
          const s = remoteStreams?.get(hostP.user_id);
          if (s) return s;
        }
        return null;
      }
      
      // Host: show a remote participant in PIP
      // Try spotlight first
      if (effectiveSpotlight && effectiveSpotlight !== "local") {
        const s = remoteStreams?.get(effectiveSpotlight as string);
        if (s) return s;
      }
      // Any remote participant with stream
      if (participants && participants.length > 0) {
        for (const p of participants) {
          if (p.is_screen_sharing) continue;
          const s = remoteStreams?.get(p.user_id);
          if (s) return s;
        }
      }
      // Fallback: local camera
      return localStream || null;
    }
    
    // Meeting mode video view: find a remote participant NOT screen sharing
    
    // Try spotlight first
    if (effectiveSpotlight && effectiveSpotlight !== "local") {
      const p = participants?.find(pp => pp.user_id === effectiveSpotlight);
      if (p && !p.is_screen_sharing) {
        return remoteStreams?.get(effectiveSpotlight) || null;
      }
    }
    
    // Try voice spotlight
    if (voiceSpotlight && voiceSpotlight !== "local") {
      const p = participants?.find(pp => pp.user_id === voiceSpotlight);
      if (p && !p.is_screen_sharing) {
        return remoteStreams?.get(voiceSpotlight) || null;
      }
    }
    
    // Fallback: first remote participant NOT screen sharing with a stream
    if (participants && participants.length > 0) {
      for (const p of participants) {
        if (p.is_screen_sharing) continue;
        const stream = remoteStreams?.get(p.user_id);
        if (stream) return stream;
      }
    }
    
    return null;
  })();

  // Spotlight participant info
  const spotlightParticipant = effectiveSpotlight && effectiveSpotlight !== "local"
    ? participants?.find(p => p.user_id === effectiveSpotlight)
    : null;

  // Sync isChatOpenRef and reset unread count when chat opens
  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
    if (isChatOpen) setChatUnreadCount(0);
  }, [isChatOpen]);

  // Realtime subscription for unread chat messages
  useEffect(() => {
    const channel = supabase
      .channel(`room_unread_viewer:${roomId}`)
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

  // Thumbnails: exclude spotlight person, include everyone else
  const thumbnailParticipants = (() => {
    if (!isMeetingMode) return participants?.filter(p => p.user_id !== hostUserId) || [];
    return (participants || []).filter(p => p.user_id !== effectiveSpotlight);
  })();
  const showLocalInThumbnails = isMeetingMode;
  const hasThumbnails = isMeetingMode && (thumbnailParticipants.length > 0 || showLocalInThumbnails);

  // Determine what to show
  useEffect(() => {
    if (isShowingSlides && slides.length > 0) {
      setActiveView("slides");
    } else if (screenShareStream) {
      setActiveView("screen");
    } else {
      setActiveView("video");
    }
  }, [isShowingSlides, slides.length, screenShareStream]);

  // Re-establish PIP when activeView changes (e.g., screen share ends while PIP was on screenRef)
  const prevActiveViewRef = useRef(activeView);
  useEffect(() => {
    if (prevActiveViewRef.current === activeView) return;
    const wasScreen = prevActiveViewRef.current === "screen";
    prevActiveViewRef.current = activeView;

    // If PIP was active on the old view element, it got unmounted — re-enter PIP on the new element
    if (!document.pictureInPictureEnabled) return;
    // Small delay to let the new video element mount and attach its stream
    const timer = setTimeout(async () => {
      // Only re-enter if PIP is NOT active (it was lost due to element unmount)
      if (document.pictureInPictureElement) return;
      // Only auto-re-enter if we were coming from screen share (most common case)
      if (!wasScreen || !isHostMode) return;
      const candidates = [videoRef.current, pipVideoRef.current, chatPipRef.current];
      const target = candidates.find(el => el?.srcObject);
      if (target) {
        try {
          await target.play();
          await target.requestPictureInPicture();
          console.log("[PIP] Re-established PIP after view change");
        } catch (e) {
          console.warn("[PIP] Failed to re-establish PIP:", e);
        }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [activeView]);

  // Auto-open slide manager when slides toggled on but no slides exist
  useEffect(() => {
    if (isShowingSlides && slides.length === 0 && isHostMode && onSlidesUpdate && onSlideChange) {
      setIsSlideManagerOpen(true);
      setIsChatOpen(false);
      setIsParticipantsOpen(false);
    }
  }, [isShowingSlides, slides.length, isHostMode, onSlidesUpdate, onSlideChange]);

  // External signal to open slide manager from VideoControls
  const openSlideManagerRef = useRef(0);
  useEffect(() => {
    if (openSlideManagerSignal && openSlideManagerSignal !== openSlideManagerRef.current) {
      openSlideManagerRef.current = openSlideManagerSignal;
      setIsSlideManagerOpen(true);
      setIsChatOpen(false);
      setIsParticipantsOpen(false);
    }
  }, [openSlideManagerSignal]);

  // Attach spotlight/host stream to video element
  useEffect(() => {
    const streamToShow = isMeetingMode ? spotlightStream : hostStream;
    if (videoRef.current && streamToShow) {
      videoRef.current.srcObject = streamToShow;
      videoRef.current.play().catch(() => {});
    }
  }, [hostStream, spotlightStream, isMeetingMode, activeView, layoutMode, videoOffForMainView]);

  // Re-attach video after PiP exit (guaranteed signal that PiP window closed)
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const handleEnterPip = () => {
      pipWasActiveRef.current = true;
    };

    const handleLeavePip = async () => {

      const streamToShow = isMeetingMode ? spotlightStream : hostStream;
      if (!streamToShow) {
        pipWasActiveRef.current = false;
        return;
      }
      // Step 1: Let Chrome try native restoration
      try { await el.play(); } catch (_) {}

      // Step 2: After 300ms force null+reassign.
      // Re-assigning same MediaStream reference is a no-op in Chrome,
      // so we must null first to force re-render. The 300ms delay ensures
      // Chrome has finished PiP exit processing, so null won't interfere.
      setTimeout(() => {
        if (el && streamToShow) {
          // A new MediaStream wrapper with the same tracks forces Chrome
          // to re-render, clearing the PiP overlay (same ref = no-op).
          el.srcObject = new MediaStream(streamToShow.getTracks());
          el.play().catch(() => {});
        }
        pipWasActiveRef.current = false;
      }, 300);
    };

    el.addEventListener('enterpictureinpicture', handleEnterPip);
    el.addEventListener('leavepictureinpicture', handleLeavePip);
    return () => {
      el.removeEventListener('enterpictureinpicture', handleEnterPip);
      el.removeEventListener('leavepictureinpicture', handleLeavePip);
    };
  }, [hostStream, spotlightStream, isMeetingMode]);

  // Host menu: put a slide-like item (whiteboard, YouTube film) on the stage for everyone
  const showOnStage = async (index: number) => {
    if (!isShowingSlides) await onToggleSlides?.();
    await onSlideChange?.(index);
  };
  const openWhiteboard = async () => {
    let board = slides.find(isWhiteboardSlide);
    if (!board) {
      const created = await addRoomSlide(roomId, slides, { image_url: WHITEBOARD_IMAGE, media_type: "whiteboard" });
      if (!created) { toast.error("Nie udało się otworzyć tablicy"); return; }
      board = created as Slide;
      onSlidesUpdate?.([...slides, board]);
    }
    await showOnStage(board.slide_index);
    setAnnotationTool("marker");
  };
  const showYoutube = async (link: string) => {
    const content = youtubeSlideFromLink(link);
    if (!content) return false;
    const created = await addRoomSlide(roomId, slides, content);
    if (!created) { toast.error("Nie udało się dodać filmu"); return true; }
    onSlidesUpdate?.([...slides, created as Slide]);
    await showOnStage(created.slide_index);
    return true;
  };
  const stageSlide = slides.find((s) => s.slide_index === currentSlideIndex) || null;
  // Drawing: presenter studio on every slide, any host on the whiteboard; never over a film
  // (Studio look: every host draws on every slide — owner's decision 14.12)
  const canDrawOnStage = (isPresenterStudio || (isHostMode && (studio || isWhiteboardSlide(stageSlide)))) && !isYoutubeSlide(stageSlide);
  // Private presenter notes: for a slide picture, not for the whiteboard or a film
  const notesSlide = studio && isHostMode && activeView === "slides" && stageSlide
    && !isYoutubeSlide(stageSlide) && !isWhiteboardSlide(stageSlide) ? stageSlide : null;

  // Desktop: the camera sits in the right column beside the slide, never on top of it
  const showCameraDock = activeView !== "video" &&
    !!(pipOverlayStream || !isHostMode || (isMeetingMode && isHostMode && (participants?.length || 0) <= 1));

  // Attach appropriate stream to PIP overlay video
  useEffect(() => {
    if (pipVideoRef.current && pipOverlayStream) {
      pipVideoRef.current.srcObject = pipOverlayStream;
      pipVideoRef.current.play().catch(() => {});
    }
  }, [pipOverlayStream, activeView, isMobile, showCameraDock]);

  // Attach screen share stream (re-run on activeView change since element remounts)
  useEffect(() => {
    if (screenRef.current && screenShareStream) {
      screenRef.current.srcObject = screenShareStream;
    }
  }, [screenShareStream, activeView]);

  // Re-play all video elements after returning from background (iOS/PWA freeze playback)
  useEffect(() => {
    const handleVisibility = async () => {
      if (document.visibilityState === "hidden") {
        // Keep audio alive via Web Audio API (bypasses browser freeze on video elements)
        const streamToShow = isMeetingMode ? spotlightStream : hostStream;
        if (streamToShow) {
          try {
            if (!bgAudioCtxRef.current || bgAudioCtxRef.current.state === "closed") {
              bgAudioCtxRef.current = new AudioContext();
            }
            await bgAudioCtxRef.current.resume();
            bgAudioSourceRef.current?.disconnect();
            // Don't connect local stream to speakers — prevents echo/feedback
            if (streamToShow !== localStream) {
              bgAudioSourceRef.current = bgAudioCtxRef.current.createMediaStreamSource(streamToShow);
              bgAudioSourceRef.current.connect(bgAudioCtxRef.current.destination);
            }
          } catch (_) {}
        }
      } else {
        // Disconnect background audio
        bgAudioSourceRef.current?.disconnect();
        bgAudioSourceRef.current = null;

        // If PiP was recently active, leavepictureinpicture handler manages reattach
        if (pipWasActiveRef.current) {
          // Don't close PiP automatically — let the user close it manually.
          // Manual PiP close triggers handleLeavePip which restores video correctly.
          return;
        } else {
          // No PiP was active — do full reattach
          const reattachVideo = async (attempt = 0) => {
            const streamToShow = isMeetingMode ? spotlightStream : hostStream;
            if (!videoRef.current || !streamToShow) return;

            videoRef.current.srcObject = null;
            videoRef.current.srcObject = streamToShow;
            try { await videoRef.current.play(); } catch (_) {}

            if (attempt < 2) {
              const vTrack = streamToShow.getVideoTracks()[0];
              const isTrackHealthy = vTrack && vTrack.readyState === 'live' && !vTrack.muted;
              const hasSize = videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0;
              if (!isTrackHealthy || !hasSize) {
                await new Promise(r => setTimeout(r, 500));
                await reattachVideo(attempt + 1);
                return;
              }
            }
          };

          await new Promise(r => setTimeout(r, 200));
          await reattachVideo();
        }

        // Resume other video elements
        [screenRef, pipVideoRef, chatPipRef].forEach(ref => {
          const el = ref.current;
          if (el && el.srcObject && (el.paused || el.ended)) {
            el.play().catch(() => {});
          }
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      bgAudioSourceRef.current?.disconnect();
    };
  }, [hostStream, spotlightStream, isMeetingMode]);

  // Media Session API — enables native PIP (like YouTube) on tab/app switch
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const streamToShow = isMeetingMode ? spotlightStream : hostStream;
    if (!streamToShow) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: roomName || 'EQApp Meeting',
      artist: hostDisplayName || 'EQApp',
      artwork: [{ src: hostAvatarUrl || '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    });

    // Tell Chrome this page is actively playing media — required for auto-PiP trigger
    navigator.mediaSession.playbackState = "playing";

    try {
      (navigator.mediaSession as any).setActionHandler('enterpictureinpicture', async () => {
        console.log("[PIP][mediaSession] enterpictureinpicture handler fired");
        if (document.pictureInPictureEnabled && !document.pictureInPictureElement) {
          const candidates = [videoRef.current, screenRef.current, pipVideoRef.current, chatPipRef.current];
          const target = candidates.find(el => el?.srcObject);
          if (target) {
            try {
              await target.play();
              await target.requestPictureInPicture();
              console.log("[PIP][mediaSession] PiP activated successfully");
            } catch (e) {
              console.warn("[PIP][mediaSession] Failed:", e);
            }
          }
        }
      });
    } catch (_) {
      // Browser doesn't support enterpictureinpicture action
    }

    // Set playback state without play/pause handlers to avoid Chrome showing
    // pause button and progress bar in PIP overlay
    navigator.mediaSession.playbackState = "playing";

    // Clear position state and seek handlers to remove progress bar from PIP
    try { navigator.mediaSession.setPositionState(); } catch (_) {}
    ['seekbackward', 'seekforward', 'seekto', 'stop'].forEach(action => {
      try { (navigator.mediaSession as any).setActionHandler(action, null); } catch (_) {}
    });

    return () => {
      try { (navigator.mediaSession as any).setActionHandler('enterpictureinpicture', null); } catch (_) {}
      navigator.mediaSession.playbackState = "none";
    };
  }, [hostStream, spotlightStream, isMeetingMode, roomName, hostDisplayName, hostAvatarUrl]);

  // Auto-PIP on app/tab switch — uses native autoPictureInPicture attribute + iOS fallback
  useEffect(() => {
    if (!document.pictureInPictureEnabled) return;

    const allVideos = [videoRef.current, screenRef.current, pipVideoRef.current, chatPipRef.current];

    // Determine which video element should get autoPictureInPicture
    let target: HTMLVideoElement | null = null;
    if (activeView === "screen" && screenRef.current?.srcObject) {
      target = screenRef.current;
    } else if (videoRef.current?.srcObject) {
      target = videoRef.current;
    } else {
      target = allVideos.find(el => el?.srcObject) || null;
    }

    // Set autoPictureInPicture only on the active target (Android Chrome 120+, desktop Chrome)
    allVideos.forEach(el => {
      if (el) (el as any).autoPictureInPicture = (el === target);
    });

    // iOS Safari fallback + desktop visibilitychange
    const handleVisibility = async () => {
      if (!target) return;
      if (document.hidden) {
        if (!document.pictureInPictureElement) {
          try {
            console.log("[PIP][auto] Attempting PiP on tab hide, target:", target?.tagName, "srcObject:", !!target?.srcObject, "readyState:", target?.readyState);
            console.log("[PIP][auto] pictureInPictureEnabled:", document.pictureInPictureEnabled, "disablePiP:", target.disablePictureInPicture);
            if (target.readyState < 1) {
              console.warn("[PIP][auto] Video not ready, waiting for loadedmetadata...");
              await new Promise<void>(resolve => {
                target.addEventListener('loadedmetadata', () => resolve(), { once: true });
                setTimeout(() => resolve(), 2000);
              });
            }
            if ('webkitSetPresentationMode' in target) {
              (target as any).webkitSetPresentationMode('picture-in-picture');
            } else {
              target.disablePictureInPicture = false;
              await target.requestPictureInPicture();
            }
          } catch (e) {
            console.warn("[PIP][auto] Failed to activate PiP on visibility change:", e);
          }
        }
      } else {
        // PiP exit handled by re-play handler + leavepictureinpicture listener
      }
    };

    // Desktop app-switch fallback: window.blur fires when switching apps (visibilitychange may not)
    // Use a 300ms delay to filter transient blur events (camera toggle, permission dialogs)
    let blurTimeout: ReturnType<typeof setTimeout> | null = null;
    const handleBlur = () => {
      if (isHostMode) return; // Host controls media; skip auto-PIP on blur (camera toggle causes transient blur)
      if (!target || document.hidden || document.pictureInPictureElement) return;
      blurTimeout = setTimeout(async () => {
        // After 300ms, check if the window truly lost focus (not a transient blur from button click)
        if (document.hasFocus() || document.hidden || document.pictureInPictureElement) return;
        try {
          console.log("[PIP][blur] Attempting PiP on window blur (app switch)");
          if ('webkitSetPresentationMode' in target) {
            (target as any).webkitSetPresentationMode('picture-in-picture');
          } else {
            target.disablePictureInPicture = false;
            await target.requestPictureInPicture();
          }
        } catch (e) {
          console.warn("[PIP][blur] Failed to activate PiP on window blur:", e);
        }
      }, 300);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      if (blurTimeout) clearTimeout(blurTimeout);
    };
  }, [activeView, hostStream, spotlightStream, screenShareStream, isMeetingMode, isHostMode]);

  // Manual PIP request (from button in VideoControls)
  const pipRequestRef = useRef(0);
  useEffect(() => {
    if (!pipRequestSignal || pipRequestSignal === pipRequestRef.current) return;
    pipRequestRef.current = pipRequestSignal;

    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    } else {
      const candidates = [videoRef.current, screenRef.current, pipVideoRef.current, chatPipRef.current];
      const target = candidates.find(el => el?.srcObject);
      if (target) {
        // Safari: check if already in PiP via webkit — toggle off
        if ((target as any).webkitPresentationMode === 'picture-in-picture') {
          (target as any).webkitSetPresentationMode('inline');
          return;
        }

        (async () => {
          try {
            console.log("[PIP][signal] Attempting PiP, target:", target?.tagName, "srcObject:", !!target?.srcObject, "readyState:", target?.readyState);
            if (target.readyState < 1) {
              console.warn("[PIP][signal] Video not ready, waiting for loadedmetadata...");
              await new Promise<void>(resolve => {
                target.addEventListener('loadedmetadata', () => resolve(), { once: true });
                setTimeout(() => resolve(), 2000);
              });
            }
            await target.play();

            if ('webkitSetPresentationMode' in target &&
                typeof (target as any).webkitSupportsPresentationMode === 'function' &&
                (target as any).webkitSupportsPresentationMode('picture-in-picture')) {
              // Safari / macOS Safari
              console.log("[PIP][signal] Using Safari WebKit PiP API");
              (target as any).webkitSetPresentationMode('picture-in-picture');
            } else if (document.pictureInPictureEnabled) {
              // Chrome / Firefox / Edge (standard API)
              target.disablePictureInPicture = false;
              await target.requestPictureInPicture();
            }
          } catch (e) {
            console.warn("[PIP][signal] Failed to activate PiP:", e);
          }
        })();
      }
    }
  }, [pipRequestSignal]);

  // Attach spotlight (or host) stream to chat PIP
  const chatPipStream = isMeetingMode ? spotlightStream : hostStream;
  useEffect(() => {
    if (chatPipRef.current && chatPipStream) {
      chatPipRef.current.srcObject = chatPipStream;
      chatPipRef.current.play().catch(() => {});
    }
  }, [chatPipStream, isChatOpen]);

  const currentSlide = slides.find(s => s.slide_index === currentSlideIndex);
  const hostInitials = hostDisplayName
    ?.split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || "")
    .join("") || "H";

  // Admin-configured lobby (used for the "waiting for host stream" placeholder)
  const { data: viewerLobbyConfig } = useLobbyConfig(eventType === "meeting" ? "meeting" : "webinar");
  const waitingLobby = !studio && !isHostMode && viewerLobbyConfig?.blocks?.length ? (
    <div className="w-full h-full overflow-auto flex items-center justify-center p-4">
      <LobbyRenderer
        blocks={viewerLobbyConfig.blocks}
        background={viewerLobbyConfig.background}
        context={{
          eventTitle: roomName,
          scheduledDate: eventScheduledDate || null,
          hostAvatarUrl,
          hostDisplayName,
          speakerName: hostDisplayName,
          fallbackLogo: "/icons/icon.svg",
          meetingDate: eventScheduledDate
            ? new Date(eventScheduledDate).toLocaleDateString("pl-PL")
            : null,
          meetingTime: eventScheduledDate
            ? new Date(eventScheduledDate).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
            : null,
          lobbyLink: typeof window !== "undefined" ? window.location.href : null,
          meetingRoomLink:
            `${configuredAppUrl}/meeting/${roomId}`,
          appUrl: configuredAppUrl,
          minutesToStart: eventScheduledDate
            ? Math.max(0, Math.round((new Date(eventScheduledDate).getTime() - Date.now()) / 60000))
            : null,
        }}
      />
    </div>
  ) : null;


  // ThumbnailStrip is now a stable memoized component defined at module level (below)

  const toggleMobilePip = () => {
                  if (document.pictureInPictureElement) {
                    document.exitPictureInPicture().catch(e => console.warn("[PIP][mobile] exitPiP failed:", e));
                  } else {
                    const candidates = [videoRef.current, screenRef.current, pipVideoRef.current, chatPipRef.current];
                    const target = candidates.find(el => el?.srcObject);
                    if (target) {
                      console.log("[PIP][mobile] Attempting PiP, target:", target?.tagName, "srcObject:", !!target?.srcObject, "readyState:", target?.readyState);
                      console.log("[PIP][mobile] pictureInPictureEnabled:", document.pictureInPictureEnabled, "disablePiP:", target.disablePictureInPicture);
                      const attemptPip = async () => {
                        if (target.readyState < 1) {
                          console.warn("[PIP][mobile] Video not ready, waiting for loadedmetadata...");
                          await new Promise<void>(resolve => {
                            target.addEventListener('loadedmetadata', () => resolve(), { once: true });
                            setTimeout(() => resolve(), 2000);
                          });
                        }
                        await target.play();
                        await target.requestPictureInPicture();
                      };
                      attemptPip().catch(e => console.warn("[PIP][mobile] Failed:", e));
                    } else {
                      console.warn("[PIP][mobile] No video target with srcObject found");
                    }
                  }
  };
  // Studio look, phone: a short bottom bar, the remaining room actions under "Więcej".
  const compactBar = studio && !isHostMode && isMeetingMode;
  const stackHost = studio && !!isMobile && !!isHostMode;
  const ownTileActions = localControls ? (
    <RoomCameraMenu
      roomId={roomId}
      localStream={cameraStream ?? localStream}
      cameraBackground={cameraBackground}
      isVideoOff={localControls.isVideoOff}
      onToggleVideo={localControls.onToggleVideo}
      mirrored={cameraMirrored}
      onMirrorChange={(on) => { setCameraMirrored(on); saveMirror(on); }}
      background={roomBackground}
      onBackgroundChange={isHostMode ? onChangeBackground : undefined}
      triggerClassName="eq-person-menu"
    />
  ) : undefined;
  const participantTileActions = (p: RoomParticipant) => (
    (isHostMode || canGiveVoice) && p.user_id !== hostUserId ? (
      <ParticipantModerationMenu
        participant={p}
        voiceOnly={!isHostMode}
        hostSettings={isHostMode ? hostSettings : undefined}
        triggerClassName="eq-person-menu"
      />
    ) : undefined
  );
  const LayoutIconForMenu = layoutIcon;
  const peopleItem = { key: "people", label: `Uczestnicy (${participantsCount})`, icon: <Users className="h-5 w-5" />, onClick: () => { setIsParticipantsOpen(true); setIsChatOpen(false); setIsSlideManagerOpen(false); } };
  const mobileExtraItems = compactBar ? [
    { key: "layout", label: t("videoRoom.switchLayout", "Układ"), icon: <LayoutIconForMenu className="h-5 w-5" />, onClick: cycleLayout },
    { key: "reactions", label: "Reakcje", icon: <Smile className="h-5 w-5" />, onClick: () => setIsReactionMenuOpen(true) },
    ...(typeof document !== "undefined" && document.pictureInPictureEnabled
      ? [{ key: "pip", label: "Obraz w okienku", icon: <PictureInPicture2 className="h-5 w-5" />, onClick: toggleMobilePip }] : []),
    peopleItem,
    { key: "privacy", label: "Prywatność", icon: <ShieldCheck className="h-5 w-5" />, onClick: () => setIsPrivacyOpen(true) },
  ] : stackHost ? [
    { key: "layout", label: t("videoRoom.switchLayout", "Układ"), icon: <LayoutIconForMenu className="h-5 w-5" />, onClick: cycleLayout },
    { key: "reactions", label: "Reakcje", icon: <Smile className="h-5 w-5" />, onClick: () => setIsReactionMenuOpen(true) },
    { key: "poll", label: "Ankieta", icon: <ChartNoAxesColumn className="h-5 w-5" />, onClick: () => setIsPollOpen(true) },
    { key: "action", label: "Przycisk", icon: <MousePointerClick className="h-5 w-5" />, onClick: () => setIsActionOpen(true) },
    ...(isRoomOwner ? [{ key: "talk", label: extras.talkCount ? `Rozmowy (${extras.talkCount})` : "Rozmowy", icon: <HandHeart className="h-5 w-5" />, onClick: () => setIsTalkOpen(true) }] : []),
    { key: "privacy", label: "Prywatność", icon: <ShieldCheck className="h-5 w-5" />, onClick: () => setIsPrivacyOpen(true) },
    ...(notesSlide ? [{ key: "notes", label: "Notatki", icon: <NotepadText className="h-5 w-5" />, onClick: () => setIsNotesOpen(true) }] : []),
    peopleItem,
    ...(isMeetingMode ? [{ key: "voice", label: "Automatyczny mówca", icon: <AudioLines className="h-5 w-5" />, onClick: () => setVoiceSpotlightEnabled((v) => !v) }] : []),
    ...(supportsScreenShare && onToggleScreenShare
      ? [{ key: "screen", label: "Ekran", icon: <MonitorUp className="h-5 w-5" />, onClick: onToggleScreenShare }] : []),
    ...(typeof document !== "undefined" && document.pictureInPictureEnabled
      ? [{ key: "pip", label: "Obraz w okienku", icon: <PictureInPicture2 className="h-5 w-5" />, onClick: toggleMobilePip }] : []),
    { key: "leave", label: "Opuść bez kończenia", icon: <LogOut className="h-5 w-5" />, onClick: onLeave },
  ] : undefined;

  const raisedHandsCount = (participants || []).filter((person) => person.hand_raised).length + (handRaised ? 1 : 0);
  const openPeopleFromChat = (isMeetingMode || isHostMode) ? () => {
    setIsParticipantsOpen(true);
    setIsChatOpen(false);
    setIsSlideManagerOpen(false);
  } : undefined;
  const reactionExtras = (
    <>
      <RoomReactionLayer reactions={reactions} />
      <RoomReactionMenu open={isReactionMenuOpen} onOpenChange={setIsReactionMenuOpen} onReaction={(emoji) => { void sendReaction(emoji); }} />
      {studio && (
        <>
          <RoomStageChips extras={extras} isModerator={!!isHostMode} live onOpenTalk={() => setIsTalkOpen(true)}>
            {!isPollOpen && <RoomPollChip poll={poll} isModerator={!!isHostMode} onOpen={() => setIsPollOpen(true)} />}
          </RoomStageChips>
          <RoomActionPanel open={isActionOpen} onOpenChange={setIsActionOpen} action={extras.action} onSave={(action) => updateExtras({ action })} />
          {isRoomOwner ? (
            <RoomTalkInbox open={isTalkOpen} onOpenChange={setIsTalkOpen} roomId={roomId} invite={extras.talkInvite} count={extras.talkCount} onToggleInvite={(on) => updateExtras({ talk_invite: on })} />
          ) : !isHostMode ? (
            <RoomTalkForm open={isTalkOpen} onOpenChange={setIsTalkOpen} extras={extras} hostName={hostDisplayName} onSubmit={requestTalk} onCancel={cancelTalk} />
          ) : null}
          <RoomPrivacyPanel
            open={isPrivacyOpen}
            onOpenChange={setIsPrivacyOpen}
            isModerator={!!isHostMode}
            extras={extras}
            onChange={updateExtras}
            webinar={roomType === "broadcast"}
            peopleVisible={peopleVisible}
            onTogglePeopleVisible={isHostMode ? onTogglePeopleVisible : undefined}
            hostSettings={isHostMode ? hostSettings : undefined}
            displayName={displayName}
            signName={signName}
            onSignName={changeSignName}
          />
          <RoomPollPanel
            open={isPollOpen}
            onOpenChange={setIsPollOpen}
            poll={poll}
            isModerator={!!isHostMode}
            onStart={startPoll}
            onEnd={endPoll}
            onVote={votePoll}
          />
          {notesSlide && (
            <RoomSlideNotes
              open={isNotesOpen}
              onOpenChange={setIsNotesOpen}
              slideKey={notesSlide.image_url}
              slideNumber={notesSlide.slide_index + 1}
              userId={userId}
              showTrigger={!isMobile}
            />
          )}
        </>
      )}
    </>
  );

  const handleStageTouchStart = (e: React.TouchEvent) => {
    if (!stackHost || !isShowingSlides || annotationTool !== "pointer" || e.touches.length !== 1) {
      slideTouchStart.current = null;
      return;
    }
    if ((e.target as HTMLElement).closest("button, input, textarea")) return;
    slideTouchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const handleStageTouchEnd = (e: React.TouchEvent) => {
    const start = slideTouchStart.current;
    slideTouchStart.current = null;
    if (!start || !stackHost || !isShowingSlides || annotationTool !== "pointer") return;
    const touch = e.changedTouches[0];
    const step = slideSwipeStep(start, { x: touch.clientX, y: touch.clientY });
    if (step > 0) onNextSlide?.();
    if (step < 0) onPrevSlide?.();
  };

  // "Układ sceny" (Studio look, host on a computer)
  const sideOpen = isChatOpen || isParticipantsOpen;
  const layoutRows: { key: string; label: string; hint?: string; icon: typeof LayoutGrid; active?: boolean; run: () => void }[] = [
    ...(onToggleSlides && slides.length > 0 ? [{
      key: "deck", label: "Slajdy i kamera", hint: "Kamera obok prezentacji.", icon: Presentation,
      active: !!isShowingSlides && !stageOnly,
      run: () => { setStageOnly(false); if (!isShowingSlides) onToggleSlides(); },
    }] : []),
    {
      key: "stageOnly", label: "Tylko prezentacja", hint: "Ukryj kamerę obok sceny i panel rozmowy.", icon: MonitorUp,
      active: stageOnly, run: () => setStageOnly((v) => !v),
    },
    ...(onToggleSlides ? [{
      key: "camera", label: "Duża kamera", hint: "Prowadzący na całej scenie.", icon: Video,
      active: !isShowingSlides && layoutMode === "spotlight" && !stageOnly,
      run: () => { setStageOnly(false); setLayoutMode("spotlight"); if (isShowingSlides) onToggleSlides(); },
    }] : []),
    ...(isMeetingMode ? [
      { key: "grid", label: "Galeria osób", hint: "Wszystkie kamery obok siebie.", icon: LayoutGrid, active: layoutMode === "grid", run: () => setLayoutMode("grid") },
      { key: "stack", label: "Lista osób", hint: "Kamery jedna pod drugą.", icon: Rows3, active: layoutMode === "stack", run: () => setLayoutMode("stack") },
    ] : []),
    {
      key: "side", label: sideOpen ? "Ukryj panel boczny" : "Pokaż panel boczny", icon: MessageCircle,
      run: () => { if (sideOpen) { setIsChatOpen(false); setIsParticipantsOpen(false); } else { setStageOnly(false); setIsChatOpen(true); } },
    },
    {
      key: "focus", label: "Tryb skupienia", hint: "Powiększ scenę. Wróć klawiszem Esc.", icon: Maximize2,
      run: () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {}); },
    },
  ];

  // ──────────────────── MOBILE: Zoom-style fullscreen layout ────────────────────
  if (isMobile) {
    return (
      <div
        className={cn("relative h-full w-full bg-black overflow-hidden eq-studio-root eq-m", stackViewer && "eq-mviewer", stackHost && "eq-mhost", compactBar && "eq-compact", stackHost && isChatTyping && "eq-typing")}
        style={{ overscrollBehavior: "none", touchAction: "pan-x pan-y" }}
        onFocusCapture={(e) => { if (stackHost && (e.target as HTMLElement).classList.contains("video-room-input")) setIsChatTyping(true); }}
        onBlurCapture={() => { if (stackHost) window.setTimeout(() => setIsChatTyping(document.activeElement?.classList.contains("video-room-input") ?? false), 60); }}
      >
        {/* Persistent audio elements for all remote streams — never unmounted */}
        {reactionExtras}
        <RemoteAudioElements remoteStreams={remoteStreams} />
        {/* Main content — fills entire screen */}
        <div className="absolute inset-0 eq-m-stage" onTouchStart={handleStageTouchStart} onTouchEnd={handleStageTouchEnd}>
          {/* Slides view */}
          {activeView === "slides" && currentSlide && (
            <div className="absolute inset-0 top-12 bottom-[100px] flex items-center justify-center">
              <SlideMedia
                roomId={roomId}
                slide={currentSlide}
                isHost={isHostMode}
                alt={`${t("videoRoom.slide", "Slajd")} ${currentSlideIndex + 1}`}
                className="w-full h-full object-contain"
              />
              {!isYoutubeSlide(stageSlide) && (annotations.length > 0 || canDrawOnStage || studio) && (
                <AnnotationLayer
                  annotations={annotations}
                  tool={canDrawOnStage ? annotationTool : "pointer"}
                  color={annotationColor}
                  width={annotationWidth}
                  canDraw={canDrawOnStage}
                  onCommit={canDrawOnStage ? handleAnnotationCommit : () => {}}
                  stage={studio ? stage : undefined}
                  slideIndex={currentSlideIndex}
                  studio={studio}
                />
              )}
              {canDrawOnStage && (
                <AnnotationToolbar
                  tool={annotationTool}
                  onToolChange={setAnnotationTool}
                  color={annotationColor}
                  onColorChange={setAnnotationColor}
                  width={annotationWidth}
                  onWidthChange={setAnnotationWidth}
                  onUndo={undoLast}
                  onClear={clearAll}
                  onRedo={redoLast}
                  canRedo={canRedo}
                  studio={studio}
                  className="absolute bottom-1 left-1/2 -translate-x-1/2 z-20 max-w-full scale-90"
                />
              )}
            </div>

          )}

          {/* Screen share view */}
          {activeView === "screen" && screenShareStream && (
            <video
              ref={screenRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
          )}

          {/* Hidden PIP source video — always mounted for PIP in grid/stack */}
          {(isMeetingMode ? spotlightStream : hostStream) && (layoutMode === "grid" || layoutMode === "stack") && (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="hidden"
            />
          )}

          {/* Main video view (spotlight or host) */}
          {activeView === "video" && isMeetingMode && layoutMode === "grid" ? (
            <div className="absolute inset-0 top-12 bottom-[100px] p-2 overflow-auto eq-gallery-wrap">
              <div className="grid gap-2 h-full eq-gallery" data-count={(participants?.length || 0) + 1} data-large={(participants?.length || 0) + 1 > 9 ? "true" : undefined}>
                {/* Local */}
                <ParticipantVideo
                  stream={localStream || null}
                  displayName={displayName}
                  avatarUrl={avatarUrl}
                  isMuted={localControls?.isMuted ?? true}
                  isVideoOff={localControls?.isVideoOff ?? true}
                  isHost={isHostMode}
                  isLocal
                  actions={ownTileActions}
                  isSpeaking={!localControls?.isMuted && localIsSpeaking}
                  useInitialsOnly={useInitialsOnly}
                  className="w-full"
                />
                {/* Remote */}
                {(participants || []).map(p => (
                  <ParticipantVideo
                    key={p.user_id}
                    stream={remoteStreams?.get(p.user_id) || null}
                    participant={p}
                    actions={participantTileActions(p)}
                    displayName={p.display_name}
                    avatarUrl={p.avatar_url}
                    isMuted={p.is_muted}
                    isVideoOff={p.is_video_off}
                    isHost={p.is_host}
                    isScreenSharing={p.is_screen_sharing}
                    isSpeaking={!p.is_muted && (remoteSpeakingStates.get(p.user_id) || false)}
                    useInitialsOnly={useInitialsOnly}
                    className="w-full"
                  />
                ))}
              </div>
            </div>
          ) : activeView === "video" && isMeetingMode && layoutMode === "stack" ? (
            <div className="absolute inset-0 top-12 bottom-[100px] p-2 overflow-y-auto eq-stack-wrap">
              <div className="flex flex-col gap-2">
                {/* Local */}
                <ParticipantVideo
                  stream={localStream || null}
                  displayName={displayName}
                  avatarUrl={avatarUrl}
                  isMuted={localControls?.isMuted ?? true}
                  isVideoOff={localControls?.isVideoOff ?? true}
                  isHost={isHostMode}
                  isLocal
                  actions={ownTileActions}
                  isSpeaking={!localControls?.isMuted && localIsSpeaking}
                  useInitialsOnly={useInitialsOnly}
                   className="w-full max-h-[180px]"
                />
                {/* Remote */}
                {(participants || []).map(p => (
                  <ParticipantVideo
                    key={p.user_id}
                    stream={remoteStreams?.get(p.user_id) || null}
                    participant={p}
                    actions={participantTileActions(p)}
                    displayName={p.display_name}
                    avatarUrl={p.avatar_url}
                    isMuted={p.is_muted}
                    isVideoOff={p.is_video_off}
                    isHost={p.is_host}
                    isScreenSharing={p.is_screen_sharing}
                    isSpeaking={!p.is_muted && (remoteSpeakingStates.get(p.user_id) || false)}
                    useInitialsOnly={useInitialsOnly}
                     className="w-full max-h-[180px]"
                  />
                ))}
              </div>
            </div>
          ) : (isMeetingMode ? spotlightStream : hostStream) && !videoOffForMainView ? (
            <div
              className={cn("w-full h-full", activeView !== "video" && "hidden")}
              style={undefined}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain bg-black eq-stage-cam"
              />
            </div>
          ) : (
            activeView === "video" && (waitingLobby ||
              <div className="w-full h-full flex flex-col items-center justify-center gap-4 text-slate-400 eq-stage-idle">
                <Avatar className="w-20 h-20">
                  <AvatarImage src={hostAvatarUrl} />
                  <AvatarFallback className="text-2xl bg-slate-700 text-slate-300">{hostInitials}</AvatarFallback>
                </Avatar>
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-emerald-400" />
                  <span className="font-medium text-white">{useInitialsOnly ? hostInitials : hostDisplayName}</span>
                </div>
                {!isHostMode && (
                  <p className="text-sm text-center px-4">
                    {t("videoRoom.waitingForHost", "Oczekiwanie na transmisję prowadzącego...")}
                  </p>
                )}
              </div>
            )
          )}
          {stackHost && isShowingSlides && slides.length > 0 && (
            <div className="eq-m-slide-nav">
              <button onClick={onPrevSlide} disabled={currentSlideIndex === 0} aria-label="Poprzedni slajd"><ChevronLeft className="w-5 h-5" /></button>
              <span>{currentSlideIndex + 1} / {slides.length}</span>
              <button onClick={onNextSlide} disabled={currentSlideIndex === slides.length - 1} aria-label="Następny slajd"><ChevronRight className="w-5 h-5" /></button>
            </div>
          )}
        </div>

        {/* Draggable PIP — host video when showing slides/screen (all modes, mobile) */}
        {activeView !== "video" && (pipOverlayStream || !isHostMode) && (
          <div
            ref={pipContainerRef}
            className={cn(
              "absolute z-30 w-36 h-24 rounded-xl overflow-hidden shadow-2xl border-2 border-white/20 select-none eq-m-pip",
              isDraggingPip ? "cursor-grabbing" : "cursor-grab"
            )}
            style={(stackViewer || stackHost) ? undefined : {
              left: pipPosition.x >= 0 ? pipPosition.x : undefined,
              top: pipPosition.x >= 0 ? pipPosition.y : undefined,
              right: pipPosition.x < 0 ? 12 : undefined,
              ...(pipPosition.x < 0 ? { top: 48 } : {}),
              touchAction: "none",
              transition: isDraggingPip ? "none" : "box-shadow 200ms",
            }}
            onMouseDown={(stackViewer || stackHost) ? undefined : (e) => { e.preventDefault(); handlePipDragStart(e.clientX, e.clientY); }}
            onTouchStart={(stackViewer || stackHost) ? undefined : (e) => { handlePipDragStart(e.touches[0].clientX, e.touches[0].clientY); }}
          >
            {pipOverlayStream ? (
              <video
                ref={pipVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-slate-800">
                <Avatar className="w-8 h-8">
                  <AvatarImage src={hostAvatarUrl} />
                  <AvatarFallback className="text-xs bg-slate-700 text-slate-300">{hostInitials}</AvatarFallback>
                </Avatar>
              </div>
            )}
            {(stackViewer || stackHost) && (
              <div className="eq-m-hostname min-w-0">
                <b className="truncate">{stackHost ? displayName : (useInitialsOnly ? hostInitials : hostDisplayName)}</b>
                <small>{t("videoRoom.host", "Prowadzący")}</small>
              </div>
            )}
          </div>
        )}

        {/* Overlay header — semi-transparent gradient */}
        <div className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/60 to-transparent p-3 pt-safe eq-m-head">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              {stackHost && <img src="/icons/icon-192.png" alt="EQApp" className="eq-m-logo" />}
              <div className={cn("contents", stackHost && "eq-m-titlewrap")}>
                <h2 className="text-white text-sm font-semibold truncate max-w-[120px] flex-shrink-0">{roomName}</h2>
                <RoomLiveBadge roomId={roomId} waiting={isHostMode && !!isPrivate} />
              </div>
              {eventId && isHostMode && (
                <button
                  onClick={handleCopyJoinLink}
                  className="rounded-full w-7 h-7 flex items-center justify-center bg-slate-700/80 text-slate-300 hover:text-white transition-all flex-shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>
              )}
              {/* Voice spotlight toggle — mobile */}
              {isMeetingMode && !stackHost && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => setVoiceSpotlightEnabled(prev => !prev)}
                        className={cn(
                          "rounded-full w-7 h-7 flex items-center justify-center transition-all duration-200 flex-shrink-0",
                          voiceSpotlightEnabled
                            ? "bg-emerald-600/80 text-white"
                            : "bg-slate-700/80 text-red-400"
                        )}
                      >
                        <AudioLines className={cn("w-3.5 h-3.5", !voiceSpotlightEnabled && "opacity-50")} />
                        {!voiceSpotlightEnabled && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="w-4 h-[2px] bg-red-400 rotate-45 rounded-full" />
                          </div>
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {voiceSpotlightEnabled
                        ? t("videoRoom.voiceSpotlightOn", "Automatyczne przełączanie na mówcę włączone")
                        : t("videoRoom.voiceSpotlightOff", "Automatyczne przełączanie na mówcę wyłączone")}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {/* Spotlight/host name next to title */}
              {activeView === "video" && !stackHost && (
                <div className="flex items-center gap-1 bg-black/40 rounded-full px-2 py-0.5 max-w-[140px] min-w-0">
                  {(spotlightParticipant?.is_host || (!isMeetingMode && hostDisplayName)) && <Crown className="w-3 h-3 text-emerald-400 flex-shrink-0" />}
                  {isHostMode && !spotlightParticipant?.is_host && effectiveSpotlight === "local" && <Crown className="w-3 h-3 text-emerald-400 flex-shrink-0" />}
                  <span className="text-white text-[11px] font-medium truncate">
                    {(useInitialsOnly && !isHostMode)
                      ? (effectiveSpotlight === "local" ? getInitials(displayName) : getInitials(spotlightParticipant?.display_name || hostDisplayName || ""))
                      : (effectiveSpotlight === "local" ? displayName : (spotlightParticipant?.display_name || hostDisplayName))}
                  </span>
                </div>
              )}
            </div>
            {isShowingSlides && slides.length > 0 && (
              <Badge variant="secondary" className="gap-1 text-xs bg-black/40 text-white border-0">
                <Presentation className="w-3 h-3" />
                {currentSlideIndex + 1}/{slides.length}
              </Badge>
            )}
          </div>
        </div>
        {stackHost && isChatTyping && (
          <button
            type="button"
            className="eq-chat-back"
            onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); setIsChatTyping(false); }}
          >
            <ChevronLeft className="h-5 w-5" /> Wróć do spotkania
          </button>
        )}

        {/* Spotlight name overlay removed from bottom — now in header */}

        {/* Thumbnail strip — above bottom controls (only in spotlight mode) */}
        <div className={cn("absolute left-0 right-0 z-25", hasThumbnails && layoutMode === "spotlight" ? "bottom-[100px]" : "hidden")}>
          <MemoizedThumbnailStrip
            hasThumbnails={hasThumbnails}
            showLocalInThumbnails={showLocalInThumbnails}
            localStream={localStream}
            localControls={localControls}
            displayName={displayName}
            avatarUrl={avatarUrl}
            localIsSpeaking={localIsSpeaking}
            thumbnailParticipants={thumbnailParticipants}
            remoteStreams={remoteStreams}
            remoteSpeakingStates={remoteSpeakingStates}
            onSpotlightClick={setSpotlightId}
            useInitialsOnly={useInitialsOnly && !isHostMode}
          />
        </div>

        {/* Bottom controls — unified Zoom-style for both host and viewer on mobile */}
        <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/80 via-black/40 to-transparent pb-safe pb-6 eq-mbar">
          {/* Host: slide navigation row (when showing slides) */}
          {isHostMode && !stackHost && isShowingSlides && slides.length > 0 && (
            <div className="flex items-center justify-center gap-3 px-4 py-1">
              <button onClick={onPrevSlide} disabled={currentSlideIndex === 0} className="rounded-full w-8 h-8 flex items-center justify-center bg-white/20 disabled:opacity-40">
                <ChevronLeft className="w-4 h-4 text-white" />
              </button>
              <span className="text-xs text-white/80">{currentSlideIndex + 1}/{slides.length}</span>
              <button onClick={onNextSlide} disabled={currentSlideIndex === slides.length - 1} className="rounded-full w-8 h-8 flex items-center justify-center bg-white/20 disabled:opacity-40">
                <ChevronRight className="w-4 h-4 text-white" />
              </button>
            </div>
          )}
          <div className="flex justify-around items-end px-2 py-3 eq-mbar-row">
            {/* Mic */}
            {localControls && (
              <button onClick={localControls.onToggleMute} className="flex flex-col items-center gap-0.5">
                <div className={cn("rounded-full w-11 h-11 flex items-center justify-center", localControls.isMuted ? "bg-red-600" : "bg-white/20")}>
                  {localControls.isMuted ? <MicOff className="w-5 h-5 text-white" /> : <Mic className="w-5 h-5 text-white" />}
                </div>
                <span className="text-[10px] text-white/80">{t("videoRoom.micLabel", "Mikrofon")}</span>
              </button>
            )}
            {/* Camera */}
            {localControls && (
              <button onClick={localControls.onToggleVideo} className="flex flex-col items-center gap-0.5">
                <div className={cn("rounded-full w-11 h-11 flex items-center justify-center", localControls.isVideoOff ? "bg-red-600" : "bg-white/20")}>
                  {localControls.isVideoOff ? <VideoOff className="w-5 h-5 text-white" /> : <Video className="w-5 h-5 text-white" />}
                </div>
                <span className="text-[10px] text-white/80">{t("videoRoom.camLabel", "Kamera")}</span>
              </button>
            )}
            {/* Participant: raise a hand; webinar viewers also have reactions in the bottom bar. */}
            {!isHostMode && onToggleHand && !handsOff && (
              <button type="button" onClick={onToggleHand} aria-pressed={handRaised} className="flex flex-col items-center gap-0.5 eq-hand-button">
                <div className={cn("rounded-full w-11 h-11 flex items-center justify-center", handRaised ? "bg-emerald-600" : "bg-white/20")}>
                  <Hand className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">{handRaised ? "Opuść rękę" : "Zgłoś się"}</span>
              </button>
            )}
            {!isHostMode && !localControls && (
              <button type="button" onClick={() => setIsReactionMenuOpen(true)} className="flex flex-col items-center gap-0.5">
                <div className="rounded-full w-11 h-11 flex items-center justify-center bg-white/20">
                  <Smile className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">Reakcje</span>
              </button>
            )}
            {/* Phone webinar viewer: the signature choice appears once the host allows full signatures */}
            {stackViewer && extras.chatNames && (
              <button type="button" onClick={() => setIsPrivacyOpen(true)} className="flex flex-col items-center gap-0.5">
                <div className={cn("rounded-full w-11 h-11 flex items-center justify-center", signName ? "bg-emerald-600" : "bg-white/20")}>
                  <ShieldCheck className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">Podpis</span>
              </button>
            )}
            {/* Host: Screen share */}
            {isHostMode && !stackHost && supportsScreenShare && onToggleScreenShare && (
              <button onClick={onToggleScreenShare} className="flex flex-col items-center gap-0.5">
                <div className={cn("rounded-full w-11 h-11 flex items-center justify-center", isScreenSharing ? "bg-emerald-600" : "bg-white/20")}>
                  {isScreenSharing ? <MonitorOff className="w-5 h-5 text-white" /> : <MonitorUp className="w-5 h-5 text-white" />}
                </div>
                <span className="text-[10px] text-white/80">{t("videoRoom.screenLabel", "Ekran")}</span>
              </button>
            )}
            {/* Host: Slides manager toggle */}
            {isHostMode && onToggleSlides && (
              <button
                onClick={() => {
                  const opening = !isSlideManagerOpen;
                  setIsSlideManagerOpen(opening);
                  if (opening) {
                    setIsChatOpen(false);
                    setIsParticipantsOpen(false);
                    if (stackHost && slides.length > 0 && !isShowingSlides) {
                      onToggleSlides();
                    } else if (slides.length > 0 && onSlideChange) {
                      onSlideChange(0);
                    }
                  }
                }}
                className="flex flex-col items-center gap-0.5"
              >
                <div className={cn("rounded-full w-11 h-11 flex items-center justify-center", isSlideManagerOpen ? "bg-emerald-600" : "bg-white/20")}>
                  <Presentation className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">{stackHost ? "Materiały" : t("videoRoom.slidesLabel", "Slajdy")}</span>
              </button>
            )}
            {/* Layout mode toggle — mobile */}
            {isMeetingMode && !compactBar && !stackHost && (
              <button onClick={cycleLayout} className="flex flex-col items-center gap-0.5">
                <div className="rounded-full w-11 h-11 flex items-center justify-center bg-white/20">
                  {(() => { const Icon = layoutIcon; return <Icon className="w-5 h-5 text-white" />; })()}
                </div>
                <span className="text-[10px] text-white/80">{t("videoRoom.switchLayout", "Układ")}</span>
              </button>
            )}
            {/* PIP */}
            {typeof document !== "undefined" && document.pictureInPictureEnabled && !compactBar && !stackHost && (
              <button
                onClick={toggleMobilePip}
                className="flex flex-col items-center gap-0.5"
              >
                <div className="rounded-full w-11 h-11 flex items-center justify-center bg-white/20">
                  <PictureInPicture2 className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">Okienko</span>
              </button>
            )}
            {/* Chat */}
            <button onClick={() => { setIsChatOpen(prev => !prev); setIsParticipantsOpen(false); setIsSlideManagerOpen(false); }} className="flex flex-col items-center gap-0.5">
              <div className={cn("rounded-full w-11 h-11 flex items-center justify-center relative", isChatOpen ? "bg-emerald-600" : "bg-white/20")}>
                <MessageCircle className="w-5 h-5 text-white" />
                {chatUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 pointer-events-none">
                    {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-white/80">{t("videoRoom.chatLabel", "Czat")}</span>
            </button>
            {/* Participants — hidden for viewers in broadcast */}
            {(isMeetingMode || isHostMode) && !compactBar && !stackHost && (
              <button onClick={() => { setIsParticipantsOpen(prev => !prev); setIsChatOpen(false); setIsSlideManagerOpen(false); }} className="flex flex-col items-center gap-0.5">
                <div className={cn("rounded-full w-11 h-11 flex items-center justify-center", isParticipantsOpen ? "bg-emerald-600" : "bg-white/20")}>
                  <Users className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">{participantsCount}</span>
              </button>
            )}
            {/* More: host stage extras, event type, camera quality */}
            {(localControls || isHostMode) && (
              <button onClick={() => setIsMobileMenuOpen(true)} className="flex flex-col items-center gap-0.5" data-testid="room-mobile-more">
                <div className="rounded-full w-11 h-11 flex items-center justify-center bg-white/20">
                  <MoreHorizontal className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">Więcej</span>
              </button>
            )}
            {/* Leave (host: available under "Więcej" so "Zakończ" stays distinct) */}
            {!stackHost && (
              <button onClick={onLeave} className="flex flex-col items-center gap-0.5 eq-leave">
                <div className="rounded-full w-11 h-11 flex items-center justify-center bg-red-600">
                  <LogOut className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">{t("videoRoom.leave", "Opuść")}</span>
              </button>
            )}
            {/* Host: End meeting */}
            {isHostMode && onEndMeeting && (
              <button onClick={onEndMeeting} className="flex flex-col items-center gap-0.5">
                <div className="rounded-full w-11 h-11 flex items-center justify-center bg-red-700">
                  <PhoneOff className="w-5 h-5 text-white" />
                </div>
                <span className="text-[10px] text-white/80">{stackHost ? "Zakończ" : t("videoRoom.end", "Koniec")}</span>
              </button>
            )}
          </div>
        </div>

        {/* Participants list — fullscreen overlay on mobile */}
        {isParticipantsOpen && (
          <div className="absolute inset-0 z-40">
            <ParticipantsList
              participants={participants || []}
              localUser={{
                displayName,
                avatarUrl,
                isMuted: localControls?.isMuted ?? true,
                isVideoOff: localControls?.isVideoOff ?? true,
                isHost: isHostMode,
                handRaised,
              }}
              hostUserId={hostUserId}
              onClose={() => { setIsParticipantsOpen(false); if (stackHost) setIsChatOpen(true); }}
              className="h-full"
              remoteStreams={remoteStreams}
              localStream={localStream}
              useInitialsOnly={useInitialsOnly && !isHostMode}
              hideLocalUser={isHostMode}
              hideMediaIcons={!isMeetingMode}
              canModerate={isHostMode || !!canGiveVoice}
                voiceOnly={!isHostMode}
                onMuteAll={isHostMode ? onMuteAll : undefined}
                visibleToParticipants={peopleVisible}
                onToggleVisibleToParticipants={isHostMode && roomType === "broadcast" ? onTogglePeopleVisible : undefined}
                hostSettings={isHostMode ? hostSettings : undefined}
                cohostIds={cohostIds ?? hostSettings?.cohostIds}
            />
          </div>
        )}

        <RoomMobileMenu
          open={isMobileMenuOpen}
          onOpenChange={setIsMobileMenuOpen}
          localStream={localControls ? (cameraStream ?? localStream) : null}
          cameraBackground={localControls ? cameraBackground : undefined}
          isVideoOff={localControls?.isVideoOff}
          onWhiteboard={isHostMode && onSlidesUpdate && onSlideChange ? openWhiteboard : undefined}
          onYoutube={isHostMode && onSlidesUpdate && onSlideChange ? showYoutube : undefined}
          eventMode={eventMode}
          onChangeEventMode={changeEventMode}
          isPrivate={isPrivate}
          onTogglePrivate={onTogglePrivate}
          extraItems={mobileExtraItems}
          title={stackHost ? "Narzędzia prowadzącego" : "Więcej"}
        />

        {/* Slide manager — fullscreen overlay on mobile (host only) */}
        {isSlideManagerOpen && isHostMode && onSlidesUpdate && onSlideChange && (
          <div className="absolute inset-0 z-40 bg-slate-900/95 backdrop-blur-sm">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
              <h3 className="font-semibold text-sm text-white">{t("videoRoom.manageSlides", "Zarządzaj slajdami")}</h3>
              <button onClick={() => { setIsSlideManagerOpen(false); if (stackHost) setIsChatOpen(true); }} className="rounded-full p-1.5 hover:bg-slate-700/60 transition-colors text-white">
                <LogOut className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 h-[calc(100%-52px)]">
              <SlidePresenter
                roomId={roomId}
                slides={slides}
                currentIndex={currentSlideIndex}
                isHost={true}
                onSlideChange={onSlideChange}
                onSlidesUpdate={onSlidesUpdate}
                className="h-full"
              />
            </div>
          </div>
        )}

        {isChatOpen && (
          <div className="absolute inset-0 z-40 bg-slate-900/95 backdrop-blur-sm eq-m-chat">
            {/* PIP inside chat overlay — shows spotlight speaker in meetings */}
            {(chatPipStream || hostAvatarUrl) && (
              <div className="absolute top-20 left-3 z-50 w-32 h-20 rounded-lg overflow-hidden shadow-lg border border-white/20">
                {chatPipStream ? (
                  <video ref={chatPipRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-800">
                    <Avatar className="w-10 h-10">
                      <AvatarImage src={hostAvatarUrl} />
                      <AvatarFallback className="text-xs bg-slate-700 text-slate-300">{hostInitials}</AvatarFallback>
                    </Avatar>
                  </div>
                )}
              </div>
            )}
            <RoomChat
              roomId={roomId}
              userId={userId}
              displayName={displayName}
              avatarUrl={avatarUrl}
              hostUserId={hostUserId}
              isOpen={true}
              onClose={() => setIsChatOpen(false)}
              className="h-full"
              isHostUser={isHostMode}
              hideCloseButton={stackHost}
                fullNames={roomType === "webinar"}
                chatOff={chatOff}
                questionsOff={questionsOff}
                chatNames={studio && extras.chatNames}
                signName={signName}
              roomParticipants={participants || []}
              onOpenParticipants={openPeopleFromChat}
              raisedHandsCount={raisedHandsCount}
            />
          </div>
        )}
      </div>
    );
  }

  // ──────────────────── DESKTOP: existing sidebar layout ────────────────────
  return (
    <div
      className={cn("relative flex flex-col h-full bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 eq-studio-root eq-d", !isHostMode && "eq-dviewer", stageOnly && "eq-stage-only")}
      style={
        roomBackground?.type && roomBackground?.value
          ? {
              background:
                roomBackground.type === "image"
                  ? `url(${roomBackground.value}) center/cover no-repeat`
                  : roomBackground.value,
            }
          : undefined
      }
    >
      {/* Persistent audio elements for all remote streams — never unmounted */}
      {reactionExtras}
        <RemoteAudioElements remoteStreams={remoteStreams} />
      {/* Header */}
      <div className="flex items-center justify-between p-3 bg-gradient-to-r from-slate-800 via-slate-800/95 to-slate-900 shadow-lg backdrop-blur-sm video-room-header" style={{ borderBottom: '1px solid transparent', borderImage: 'linear-gradient(to right, transparent, rgb(51 65 85 / 0.5), transparent) 1' }}>
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-semibold truncate max-w-[300px] text-base text-white">{roomName}</h2>
          <RoomLiveBadge roomId={roomId} waiting={isHostMode && !!isPrivate} />
          {isHostMode && (
            <Badge variant="secondary" className="gap-1 text-xs bg-emerald-600/20 text-emerald-400 border-emerald-600/40 shadow-emerald-500/20 shadow-md">
              <Crown className="w-3 h-3" />
              <span>{t("videoRoom.host", "Prowadzący")}</span>
            </Badge>
          )}
          {/* Voice spotlight toggle — desktop */}
          {isMeetingMode && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => setVoiceSpotlightEnabled(prev => !prev)}
                    className={cn(
                      "rounded-full w-8 h-8 flex items-center justify-center transition-all duration-200 relative",
                      voiceSpotlightEnabled
                        ? "bg-emerald-600/80 hover:bg-emerald-600 text-white"
                        : "bg-slate-700/80 hover:bg-slate-700 text-red-400"
                    )}
                  >
                    <AudioLines className={cn("w-4 h-4", !voiceSpotlightEnabled && "opacity-50")} />
                    {!voiceSpotlightEnabled && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-5 h-[2px] bg-red-400 rotate-45 rounded-full" />
                      </div>
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {voiceSpotlightEnabled
                    ? t("videoRoom.voiceSpotlightOn", "Automatyczne przełączanie na mówcę włączone")
                    : t("videoRoom.voiceSpotlightOff", "Automatyczne przełączanie na mówcę wyłączone")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          {eventId && isHostMode && (
            <button type="button" onClick={handleCopyJoinLink} className="eq-invite" title={t("videoRoom.copyJoinLink", "Kopiuj link do dołączenia")}>
              <UserPlus className="w-4 h-4" />
              Zaproś
            </button>
          )}
          {isPresenterStudio && canRecord && (
            <RecordingControls
              roomId={roomId}
              eventId={eventId}
              eventType={eventType}
              targetRef={presentationAreaRef}
              getAudioStreams={() => {
                const streams: MediaStream[] = [];
                if (localStream) streams.push(localStream);
                remoteStreams?.forEach((s) => streams.push(s));
                return streams;
              }}
            />
          )}

          {isShowingSlides && slides.length > 0 && (
            <Badge variant="secondary" className="gap-1 text-sm bg-slate-700 text-slate-300">
              <Presentation className="w-3 h-3" />
              {t("videoRoom.slide", "Slajd")} {currentSlideIndex + 1}/{slides.length}
            </Badge>
          )}
          {(isMeetingMode || isHostMode) && (
            <button
              onClick={() => { setIsParticipantsOpen(prev => !prev); setIsSlideManagerOpen(false); }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-full hover:bg-slate-700/60 transition-colors"
            >
              <Users className="w-4 h-4" />
              <span>{participantsCount}</span>
            </button>
          )}
        </div>
      </div>

      {/* Presenter file library — admin host only */}
      {isPresenterStudio && onSlidesUpdate && onSlideChange && (
        <PresenterFilesDialog
          open={isPresenterFilesOpen}
          onOpenChange={setIsPresenterFilesOpen}
          roomId={roomId}
          userId={userId}
          slides={slides}
          onSlidesUpdate={onSlidesUpdate}
          onSlideChange={onSlideChange}
        />
      )}

      {/* Main content area */}
      <div className="flex flex-1 min-h-0 relative overflow-hidden" style={isSlideManagerOpen && isHostMode ? { paddingRight: slideManagerWidth } : undefined}>

        {/* Host menu — left edge: presentation/video, whiteboard, screen share, YouTube */}
        {isHostMode && onSlidesUpdate && onSlideChange && (
          <RoomHostMenu
            onOpenPresentation={() => {
              if (isPresenterStudio) setIsPresenterFilesOpen(true);
              else { setIsSlideManagerOpen(true); }
            }}
            onWhiteboard={openWhiteboard}
            onScreenShare={supportsScreenShare ? onToggleScreenShare : undefined}
            isScreenSharing={isScreenSharing}
            onYoutube={showYoutube}
            onPoll={() => setIsPollOpen(true)}
            pollActive={!!poll?.is_active}
            onAction={() => setIsActionOpen(true)}
            actionActive={!!extras.action}
            onTalk={isRoomOwner ? () => setIsTalkOpen(true) : undefined}
            talkActive={extras.talkInvite}
            talkCount={extras.talkCount ?? 0}
            onPrivacy={() => setIsPrivacyOpen(true)}
          />
        )}

        {/* Participant side grid — LEFT side, desktop, during screen share / slides, 2+ remote participants */}
        {activeView !== "video" && isMeetingMode && (participants?.length || 0) >= 2 && (
          isSideGridCollapsed ? (
            <button
              onClick={() => setIsSideGridCollapsed(false)}
              className="flex-shrink-0 flex items-center justify-center w-8 bg-slate-800/80 hover:bg-slate-700 border-r border-slate-700/50 transition-colors"
              title={t("videoRoom.showParticipants", "Pokaż uczestników")}
            >
              <PanelRightOpen className="w-4 h-4 text-slate-400" />
            </button>
          ) : (
            <div className="w-[240px] flex flex-col gap-2 p-2 overflow-y-auto bg-slate-900/50 flex-shrink-0 border-r border-slate-700/50 relative">
              <button
                onClick={() => setIsSideGridCollapsed(true)}
                className="absolute top-1 right-1 z-10 w-6 h-6 flex items-center justify-center rounded hover:bg-slate-700/80 text-slate-400 hover:text-white transition-colors"
                title={t("videoRoom.hideParticipants", "Ukryj uczestników")}
              >
                <PanelRightClose className="w-3.5 h-3.5" />
              </button>
              {/* Local user */}
              <ParticipantVideo
                stream={localStream || null}
                displayName={displayName}
                avatarUrl={avatarUrl}
                isMuted={localControls?.isMuted ?? true}
                isVideoOff={localControls?.isVideoOff ?? true}
                isHost={isHostMode}
                isLocal
                actions={ownTileActions}
                isSpeaking={!localControls?.isMuted && localIsSpeaking}
                useInitialsOnly={useInitialsOnly}
                className="w-full"
                onClick={() => setSpotlightId("local")}
              />
              {/* Remote participants */}
              {(participants || []).map(p => (
                <ParticipantVideo
                  key={p.user_id}
                  stream={remoteStreams?.get(p.user_id) || null}
                  participant={p}
                  actions={participantTileActions(p)}
                  displayName={p.display_name}
                  avatarUrl={p.avatar_url}
                  isMuted={p.is_muted}
                  isVideoOff={p.is_video_off}
                  isHost={p.is_host}
                  isScreenSharing={p.is_screen_sharing}
                  isSpeaking={!p.is_muted && (remoteSpeakingStates.get(p.user_id) || false)}
                  useInitialsOnly={useInitialsOnly}
                  className="w-full"
                  onClick={() => setSpotlightId(p.user_id)}
                />
              ))}
            </div>
          )
        )}

        {/* Main viewing area */}
        <div className="flex-1 flex flex-col min-h-0 eq-d-stage">
          <div ref={presentationAreaRef} className="flex-1 flex items-center justify-center relative min-h-0 overflow-hidden">
            {/* Slides view */}
            {activeView === "slides" && currentSlide && (
              <div className="absolute inset-0 flex items-center justify-center">
                <SlideMedia
                  roomId={roomId}
                  slide={currentSlide}
                  isHost={isHostMode}
                  alt={`${t("videoRoom.slide", "Slajd")} ${currentSlideIndex + 1}`}
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            )}

            {/* Live annotations over the presentation (everyone sees, presenter draws) */}
            {activeView === "slides" && currentSlide && !isYoutubeSlide(stageSlide) && (annotations.length > 0 || canDrawOnStage || studio) && (
              <AnnotationLayer
                annotations={annotations}
                tool={canDrawOnStage ? annotationTool : "pointer"}
                color={annotationColor}
                width={annotationWidth}
                canDraw={canDrawOnStage}
                onCommit={handleAnnotationCommit}
                stage={studio ? stage : undefined}
                slideIndex={currentSlideIndex}
                studio={studio}
              />
            )}

            {/* Presenter drawing toolbar */}
            {canDrawOnStage && activeView === "slides" && (
              <AnnotationToolbar
                tool={annotationTool}
                onToolChange={setAnnotationTool}
                color={annotationColor}
                onColorChange={setAnnotationColor}
                width={annotationWidth}
                onWidthChange={setAnnotationWidth}
                onUndo={undoLast}
                onClear={clearAll}
                onRedo={redoLast}
                canRedo={canRedo}
                studio={studio}
                onOpenFiles={isPresenterStudio && onSlidesUpdate && onSlideChange ? () => setIsPresenterFilesOpen(true) : undefined}
                className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20"
              />
            )}


            {/* Screen share view */}
            {activeView === "screen" && screenShareStream && (
              <video
                ref={screenRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain"
              />
            )}

            {/* Hidden PIP source video — always mounted for PIP in grid/stack */}
            {(isMeetingMode ? spotlightStream : hostStream) && (layoutMode === "grid" || layoutMode === "stack") && (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="hidden"
              />
            )}

            {/* Main video view — layout-aware */}
            {activeView === "video" && isMeetingMode && layoutMode === "grid" ? (
              <div className="absolute inset-0 p-3 overflow-auto eq-gallery-wrap">
                <div className="grid gap-3 h-full eq-gallery" data-count={(participants?.length || 0) + 1} data-large={(participants?.length || 0) + 1 > 9 ? "true" : undefined}>
                  <ParticipantVideo
                    stream={localStream || null}
                    displayName={displayName}
                    avatarUrl={avatarUrl}
                    isMuted={localControls?.isMuted ?? true}
                    isVideoOff={localControls?.isVideoOff ?? true}
                    isHost={isHostMode}
                    isLocal
                    actions={ownTileActions}
                    isSpeaking={!localControls?.isMuted && localIsSpeaking}
                    useInitialsOnly={useInitialsOnly}
                    className="w-full"
                  />
                  {(participants || []).map(p => (
                    <ParticipantVideo
                      key={p.user_id}
                      stream={remoteStreams?.get(p.user_id) || null}
                      participant={p}
                          actions={participantTileActions(p)}
                      displayName={p.display_name}
                      avatarUrl={p.avatar_url}
                      isMuted={p.is_muted}
                      isVideoOff={p.is_video_off}
                      isHost={p.is_host}
                      isScreenSharing={p.is_screen_sharing}
                      isSpeaking={!p.is_muted && (remoteSpeakingStates.get(p.user_id) || false)}
                      useInitialsOnly={useInitialsOnly}
                      className="w-full"
                    />
                  ))}
                </div>
              </div>
            ) : activeView === "video" && isMeetingMode && layoutMode === "stack" ? (
            <div className="absolute inset-0 p-3 overflow-y-auto eq-stack-wrap">
              <div className="flex flex-col gap-3">
                  <ParticipantVideo
                    stream={localStream || null}
                    displayName={displayName}
                    avatarUrl={avatarUrl}
                    isMuted={localControls?.isMuted ?? true}
                    isVideoOff={localControls?.isVideoOff ?? true}
                    isHost={isHostMode}
                    isLocal
                    actions={ownTileActions}
                    isSpeaking={!localControls?.isMuted && localIsSpeaking}
                    useInitialsOnly={useInitialsOnly}
                     className="w-full max-h-[200px]"
                  />
                  {(participants || []).map(p => (
                    <ParticipantVideo
                      key={p.user_id}
                      stream={remoteStreams?.get(p.user_id) || null}
                      participant={p}
                          actions={participantTileActions(p)}
                      displayName={p.display_name}
                      avatarUrl={p.avatar_url}
                      isMuted={p.is_muted}
                      isVideoOff={p.is_video_off}
                      isHost={p.is_host}
                      isScreenSharing={p.is_screen_sharing}
                      isSpeaking={!p.is_muted && (remoteSpeakingStates.get(p.user_id) || false)}
                      useInitialsOnly={useInitialsOnly}
                       className="w-full max-h-[200px]"
                    />
                  ))}
                </div>
              </div>
            ) : (isMeetingMode ? spotlightStream : hostStream) && !videoOffForMainView ? (
              <div
                className={cn("absolute inset-0 w-full h-full", activeView !== "video" && "hidden")}
                style={undefined}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain bg-black"
                />
              </div>
            ) : (
              activeView === "video" && (waitingLobby ||
                <div className="flex flex-col items-center gap-4 text-slate-400">
                  <Avatar className="w-24 h-24">
                    <AvatarImage src={hostAvatarUrl} />
                    <AvatarFallback className="text-2xl bg-slate-700 text-slate-300">{hostInitials}</AvatarFallback>
                  </Avatar>
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-emerald-400" />
                    <span className="font-medium text-white">{useInitialsOnly ? hostInitials : hostDisplayName}</span>
                  </div>
                  {!isHostMode && (
                    <p className="text-sm text-center px-4">
                      {t("videoRoom.waitingForHost", "Oczekiwanie na transmisję prowadzącego...")}
                    </p>
                  )}
                </div>
              )
            )}

          </div>

          {/* Thumbnail strip — desktop: only in video view (screen/slides use side grid) */}
          {hasThumbnails && activeView === "video" && (!studio || layoutMode === "spotlight") && (
            <MemoizedThumbnailStrip
              hasThumbnails={hasThumbnails}
              showLocalInThumbnails={showLocalInThumbnails}
              localStream={localStream}
              localControls={localControls}
              displayName={displayName}
              avatarUrl={avatarUrl}
              localIsSpeaking={localIsSpeaking}
              thumbnailParticipants={thumbnailParticipants}
              remoteStreams={remoteStreams}
              remoteSpeakingStates={remoteSpeakingStates}
              onSpotlightClick={setSpotlightId}
              useInitialsOnly={useInitialsOnly}
              className="border-t border-slate-700"
            />
          )}
        </div>

        {/* Presenter studio side column — admin host only, never visible to viewers */}
        {isPresenterStudio && activeView === "slides" && !isSlideManagerOpen && (
          isStudioPanelOpen ? (
            <PresenterStudioPanel
              slides={slides}
              currentIndex={currentSlideIndex}
              onSelect={(i) => onSlideChange?.(i)}
              onPrev={onPrevSlide}
              onNext={onNextSlide}
              onOpenFiles={onSlidesUpdate && onSlideChange ? () => setIsPresenterFilesOpen(true) : undefined}
              onCollapse={() => setIsStudioPanelOpen(false)}
            />
          ) : (
            <button
              onClick={() => setIsStudioPanelOpen(true)}
              className="flex-shrink-0 flex items-center justify-center w-8 bg-slate-800/80 hover:bg-slate-700 border-l border-slate-700/50 transition-colors"
              title="Pokaż panel prezentera"
            >
              <PanelRightOpen className="w-4 h-4 text-slate-400" />
            </button>
          )
        )}

        {/* Side grid moved to LEFT side (before main viewing area) — see above */}

        {/* Broadcast mode: no side grid — PIP overlay is used instead (draggable, rendered inside main content area) */}

        {/* Right column — camera beside the slide (never on it), then people list and chat */}
        {(showCameraDock || isChatOpen || isParticipantsOpen || (!isHostMode && (!!viewerPeople?.length || viewerCount != null))) && (
          <div className="w-80 flex-shrink-0 flex flex-col min-h-0 border-l border-slate-700 bg-slate-900" data-testid="room-side-column">
            {showCameraDock && (
              <div className="relative flex-shrink-0 aspect-video bg-slate-800 border-b border-slate-700 overflow-hidden" data-testid="room-camera-dock">
                {isHostMode && localControls && (
                  <RoomCameraMenu
                    roomId={roomId}
                    localStream={cameraStream ?? localStream}
                    cameraBackground={cameraBackground}
                    isVideoOff={localControls.isVideoOff}
                    onToggleVideo={localControls.onToggleVideo}
                    mirrored={cameraMirrored}
                    onMirrorChange={(on) => { setCameraMirrored(on); saveMirror(on); }}
                    background={roomBackground}
                    onBackgroundChange={onChangeBackground}
                  />
                )}
                {pipOverlayStream ? (
                  <video
                    ref={pipVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                    style={isHostMode && cameraMirrored && (!isMeetingMode || pipOverlayStream === localStream) ? { transform: "scaleX(-1)" } : undefined}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Avatar className="w-16 h-16">
                      <AvatarImage src={hostAvatarUrl} />
                      <AvatarFallback className="text-lg bg-slate-700 text-slate-300">{hostInitials}</AvatarFallback>
                    </Avatar>
                  </div>
                )}
                {(!isMeetingMode || !isHostMode) && hostDisplayName && (
                  <span className="absolute bottom-1.5 left-2 max-w-[90%] truncate text-[11px] px-1.5 py-0.5 rounded bg-black/60 text-white">
                    {hostDisplayName}
                  </span>
                )}
              </div>
            )}
            {isParticipantsOpen && (
              <ParticipantsList
                participants={participants || []}
                localUser={{
                  displayName,
                  avatarUrl,
                  isMuted: localControls?.isMuted ?? true,
                  isVideoOff: localControls?.isVideoOff ?? true,
                  isHost: isHostMode,
                }}
                hostUserId={hostUserId}
                onClose={() => setIsParticipantsOpen(false)}
                className={cn("w-full min-h-0", isChatOpen ? "max-h-[40%] border-b border-slate-700" : "flex-1")}
                remoteStreams={remoteStreams}
                localStream={localStream}
                useInitialsOnly={useInitialsOnly && !isHostMode}
                hideLocalUser={isHostMode}
                hideMediaIcons={!isMeetingMode}
                canModerate={isHostMode || !!canGiveVoice}
                voiceOnly={!isHostMode}
                onMuteAll={isHostMode ? onMuteAll : undefined}
                visibleToParticipants={peopleVisible}
                onToggleVisibleToParticipants={isHostMode && roomType === "broadcast" ? onTogglePeopleVisible : undefined}
                hostSettings={isHostMode ? hostSettings : undefined}
                cohostIds={cohostIds ?? hostSettings?.cohostIds}
              />
            )}
            {!isHostMode && viewerCount != null && (
              <div className="flex-shrink-0 border-b border-slate-700 px-4 py-2 text-sm text-white" data-testid="room-viewer-count">
                Na wydarzeniu: <span className="font-semibold">{viewerCount}</span>
              </div>
            )}
            {!isHostMode && !!viewerPeople?.length && (
              <div className="flex-shrink-0 max-h-[35%] overflow-y-auto border-b border-slate-700 px-4 py-3 text-white" data-testid="room-viewer-people">
                <h3 className="font-semibold text-sm mb-2">Uczestnicy</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {viewerPeople.map((p) => (
                    <li key={p.id} className={cn("text-xs rounded-full px-2 py-1", p.isHost ? "bg-emerald-600/30 text-emerald-200" : "bg-slate-700 text-slate-200")}>
                      {p.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {isChatOpen && (
              <RoomChat
                roomId={roomId}
                userId={userId}
                displayName={displayName}
                avatarUrl={avatarUrl}
                hostUserId={hostUserId}
                isOpen={true}
                onClose={() => setIsChatOpen(false)}
                className="w-full h-auto flex-1 min-h-0"
                isHostUser={isHostMode}
                fullNames={roomType === "webinar"}
                chatOff={chatOff}
                questionsOff={questionsOff}
                chatNames={studio && extras.chatNames}
                signName={signName}
                roomParticipants={participants || []}
                onOpenParticipants={openPeopleFromChat}
                raisedHandsCount={raisedHandsCount}
              />
            )}
          </div>
        )}
      </div>

      {/* Controls — desktop */}
      {hostControls ? (
        /* Host mode: render full VideoControls + injected Participants button */
        <div className="flex items-stretch eq-hostbar">
          <div className="flex-1 min-w-0 eq-hostbar-main">{hostControls}</div>
          {/* Participants / Chat / Layout buttons — always visible on desktop */}
          <div className="hidden md:flex items-center gap-2 pr-3 bg-gradient-to-t from-slate-900 via-slate-800/95 to-slate-800/90 border-t border-slate-700/50 eq-bar">
            {eventMode && onChangeEventMode && (
              <Button
                variant="ghost"
                onClick={() => setIsEventModeOpen(true)}
                className="gap-2 rounded-full px-4 h-10 sm:h-12 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 shadow-lg eq-evtype"
                aria-label="Typ wydarzenia"
              >
                <Users className="w-4 h-4" />
                <span className="text-sm leading-tight text-left">
                  {EVENT_MODES.find((m) => m.id === eventMode)?.label}
                  <span className="block text-[10px] text-slate-300">(Typ wydarzenia)</span>
                </span>
              </Button>
            )}
            {/* "Układ sceny" — Studio look */}
            {studio && (
              <div className="relative">
                <Button
                  variant="ghost"
                  onClick={() => setIsLayoutOpen((v) => !v)}
                  aria-label="Układ sceny"
                  aria-expanded={isLayoutOpen}
                  className={cn("gap-2 rounded-full px-4 h-10 sm:h-12 text-white shadow-lg", isLayoutOpen ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-700 hover:bg-slate-600 border border-slate-600")}
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span className="eq-lbl">Układ</span>
                </Button>
                {isLayoutOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsLayoutOpen(false)} />
                    <div className="eq-pop" role="dialog" aria-label="Układ sceny" data-testid="room-layout-panel">
                      <h3>Układ sceny</h3>
                      {layoutRows.map((r) => (
                        <button key={r.key} type="button" aria-pressed={!!r.active} className={cn("eq-pop-row", r.active && "on")} onClick={() => { r.run(); setIsLayoutOpen(false); }}>
                          <r.icon className="h-5 w-5 flex-shrink-0" />
                          <span><b>{r.label}</b>{r.hint && <small>{r.hint}</small>}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {/* Layout mode toggle — desktop host (always visible for host) */}
            {isMeetingMode && !studio && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      onClick={cycleLayout}
                      className="gap-2 rounded-full px-4 h-10 sm:h-12 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 transition-all duration-200 hover:scale-105 shadow-lg"
                    >
                      {(() => { const Icon = layoutIcon; return <Icon className="w-4 h-4" />; })()}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{layoutLabel} — {t("videoRoom.switchLayout", "Zmień układ")}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {/* Slides manager — desktop host */}
            {isHostMode && onToggleSlides && (
              <Button
                variant="ghost"
                onClick={() => {
                  const opening = !isSlideManagerOpen;
                  setIsSlideManagerOpen(opening);
                  if (opening) {
                    setIsChatOpen(false);
                    setIsParticipantsOpen(false);
                    if (slides.length > 0 && onSlideChange) {
                      onSlideChange(0);
                    }
                  }
                }}
                className={cn(
                  "gap-2 rounded-full px-4 h-10 sm:h-12 transition-all duration-200 hover:scale-105 shadow-lg",
                  isSlideManagerOpen
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-slate-700 hover:bg-slate-600 text-white border border-slate-600"
                )}
              >
                <Presentation className="w-4 h-4" />
                <span className="eq-lbl">Slajdy</span>
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => { setIsChatOpen(prev => !prev); setIsSlideManagerOpen(false); }}
              className={cn(
                "gap-2 rounded-full px-4 h-10 sm:h-12 transition-all duration-200 hover:scale-105 shadow-lg relative",
                isChatOpen
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-slate-700 hover:bg-slate-600 text-white border border-slate-600"
              )}
            >
              <MessageCircle className="w-4 h-4" />
              <span className="eq-lbl">Czat</span>
              {!isChatOpen && chatUnreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-1">
                  {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                </span>
              )}
            </Button>
            <Button
              variant="ghost"
              onClick={() => { setIsParticipantsOpen(prev => !prev); setIsSlideManagerOpen(false); }}
              className={cn(
                "gap-2 rounded-full px-4 h-10 sm:h-12 transition-all duration-200 hover:scale-105 shadow-lg",
                isParticipantsOpen
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-slate-700 hover:bg-slate-600 text-white border border-slate-600"
              )}
            >
              <Users className="w-4 h-4" />
              {participantsCount}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setIsReactionMenuOpen(true)}
              className="gap-2 rounded-full px-4 h-10 sm:h-12 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 shadow-lg"
              aria-label="Reakcje"
            >
              <Smile className="w-4 h-4" />
              <span className="eq-lbl">Reakcje</span>
            </Button>
          </div>
        </div>
      ) : (
        /* Viewer/participant mode: simple controls */
        <div className="flex items-center justify-center gap-4 p-4 bg-gradient-to-t from-slate-900 via-slate-800/95 to-slate-800/90 backdrop-blur-sm border-t border-slate-700/50 shadow-2xl video-controls-bar">
          {/* Mic/Cam controls (meeting mode) */}
          {localControls && (
            <>
              <Button
                variant="ghost"
                onClick={localControls.onToggleMute}
                className={cn(
                  "gap-2 rounded-full px-4 transition-all duration-200 hover:scale-105",
                  localControls.isMuted
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-slate-700 hover:bg-slate-600 text-white"
                )}
              >
                {localControls.isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {localControls.isMuted
                  ? t("videoRoom.unmute", "Włącz mikrofon")
                  : t("videoRoom.mute", "Wycisz")}
              </Button>
              <Button
                variant="ghost"
                onClick={localControls.onToggleVideo}
                className={cn(
                  "gap-2 rounded-full px-4 transition-all duration-200 hover:scale-105",
                  localControls.isVideoOff
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-slate-700 hover:bg-slate-600 text-white"
                )}
              >
                {localControls.isVideoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                {localControls.isVideoOff
                  ? t("videoRoom.startVideo", "Włącz kamerę")
                  : t("videoRoom.stopVideo", "Wyłącz kamerę")}
              </Button>
              <RoomCameraMenu
                roomId={roomId}
                localStream={cameraStream ?? localStream}
                cameraBackground={cameraBackground}
                isVideoOff={localControls.isVideoOff}
                onToggleVideo={localControls.onToggleVideo}
                triggerClassName="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-slate-600"
              />
            </>
          )}
          {/* Layout mode toggle — desktop viewer */}
          {isMeetingMode && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    onClick={cycleLayout}
                    className="gap-2 rounded-full px-4 bg-slate-700 hover:bg-slate-600 text-white transition-all duration-200 hover:scale-105"
                  >
                    {(() => { const Icon = layoutIcon; return <Icon className="w-4 h-4" />; })()}
                    {layoutLabel}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("videoRoom.switchLayout", "Zmień układ")}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          <Button
            variant="ghost"
            onClick={() => { setIsChatOpen(prev => !prev); setIsSlideManagerOpen(false); }}
            className={cn(
              "gap-2 rounded-full px-4 transition-all duration-200 hover:scale-105 relative",
              isChatOpen
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-slate-700 hover:bg-slate-600 text-white"
            )}
          >
            <MessageCircle className="w-4 h-4" />
            <span className="eq-lbl">{t("videoRoom.chatLabel", "Czat")}</span>
            {!isChatOpen && chatUnreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-1">
                {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
              </span>
            )}
          </Button>
          {(isMeetingMode || isHostMode) && (
            <Button
              variant="ghost"
              onClick={() => { setIsParticipantsOpen(prev => !prev); setIsSlideManagerOpen(false); }}
              className={cn(
                "gap-2 rounded-full px-4 transition-all duration-200 hover:scale-105",
                isParticipantsOpen
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-slate-700 hover:bg-slate-600 text-white"
              )}
            >
              <Users className="w-4 h-4" />
              {participantsCount}
            </Button>
          )}
          {onToggleHand && !handsOff && (
            <Button
              variant="ghost"
              onClick={onToggleHand}
              aria-pressed={handRaised}
              className={cn("gap-2 rounded-full px-4 transition-all duration-200", handRaised ? "bg-emerald-600 text-white" : "bg-slate-700 hover:bg-slate-600 text-white")}
            >
              <Hand className="w-4 h-4" />
              <span className="eq-lbl">{handRaised ? "Opuść rękę" : "Zgłoś się"}</span>
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => setIsReactionMenuOpen(true)}
            className="gap-2 rounded-full px-4 bg-slate-700 hover:bg-slate-600 text-white transition-all duration-200"
          >
            <Smile className="w-4 h-4" />
            <span className="eq-lbl">Reakcje</span>
          </Button>
          {studio && (
            <Button
              variant="ghost"
              onClick={() => setIsPrivacyOpen(true)}
              className="gap-2 rounded-full px-4 bg-slate-700 hover:bg-slate-600 text-white transition-all duration-200"
            >
              <ShieldCheck className="w-4 h-4" />
              <span className="eq-lbl">Prywatność</span>
            </Button>
          )}
          {/* PIP button for participants */}
          {typeof document !== "undefined" && document.pictureInPictureEnabled && (
            <Button
              variant="ghost"
              onClick={() => {
                if (document.pictureInPictureElement) {
                  document.exitPictureInPicture().catch(e => console.warn("[PIP][desktop] exitPiP failed:", e));
                } else {
                  const candidates = [videoRef.current, screenRef.current, pipVideoRef.current, chatPipRef.current];
                  const target = candidates.find(el => el?.srcObject);
                  if (target) {
                    console.log("[PIP][desktop] Attempting PiP, target:", target?.tagName, "srcObject:", !!target?.srcObject, "readyState:", target?.readyState);
                    console.log("[PIP][desktop] pictureInPictureEnabled:", document.pictureInPictureEnabled, "disablePiP:", target.disablePictureInPicture);
                    const attemptPip = async () => {
                      if (target.readyState < 1) {
                        console.warn("[PIP][desktop] Video not ready, waiting for loadedmetadata...");
                        await new Promise<void>(resolve => {
                          target.addEventListener('loadedmetadata', () => resolve(), { once: true });
                          setTimeout(() => resolve(), 2000);
                        });
                      }
                      await target.play();
                      await target.requestPictureInPicture();
                    };
                    attemptPip().catch(e => console.warn("[PIP][desktop] Failed:", e));
                  } else {
                    console.warn("[PIP][desktop] No video target with srcObject found");
                  }
                }
              }}
              className="gap-2 rounded-full px-4 bg-slate-700 hover:bg-slate-600 text-white transition-all duration-200 hover:scale-105"
            >
              <PictureInPicture2 className="w-4 h-4" />
              PIP
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={onLeave}
            className="gap-2 bg-red-600 hover:bg-red-700 text-white rounded-full px-4 transition-all duration-200 hover:scale-105 eq-leave"
          >
            <LogOut className="w-4 h-4" />
            {t("videoRoom.leaveRoom", "Opuść spotkanie")}
          </Button>
        </div>
      )}

      {eventMode && onChangeEventMode && (
        <Dialog open={isEventModeOpen} onOpenChange={setIsEventModeOpen}>
          <DialogContent className={cn("max-w-md", studio && "eq-studio eq-mode-dialog")}>
            <DialogHeader>
              <DialogTitle>Typ wydarzenia</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              {onTogglePrivate && (
              <button
                type="button"
                data-testid="room-private-mode"
                aria-pressed={!!isPrivate}
                onClick={() => { onTogglePrivate(!isPrivate); setIsEventModeOpen(false); }}
                className={cn("w-full text-left rounded-xl border p-3 transition-colors", isPrivate ? "border-amber-500 bg-amber-500/10" : "hover:bg-muted")}
              >
                <span className="font-semibold">{PRIVATE_MODE.label}{isPrivate ? " — włączony (kliknij, aby wznowić)" : ""}</span>
                <span className="block text-sm text-muted-foreground">{PRIVATE_MODE.description}</span>
              </button>
              )}
              {eventModesFor(studio).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => { if (m.id !== eventMode) changeEventMode?.(m.id); setIsEventModeOpen(false); }}
                  aria-pressed={m.id === eventMode}
                  className={cn(
                    "w-full text-left rounded-xl border p-3 transition-colors",
                    m.id === eventMode ? "border-primary bg-primary/10" : "hover:bg-muted"
                  )}
                >
                  <span className="font-semibold">{m.label}</span>
                  <span className="block text-sm text-muted-foreground">{m.description}</span>
                  <span className="block text-xs font-medium mt-1" data-testid={`room-mode-limits-${m.id}`}>{m.limits}</span>
                </button>
              ))}
              <p className="text-xs text-muted-foreground">
                Po zmianie w trakcie wydarzenia uczestnicy zostaną na chwilę połączeni ponownie.
              </p>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Slide manager — desktop overlay (host only) */}
      {isSlideManagerOpen && isHostMode && onSlidesUpdate && onSlideChange && (
        <div className="absolute top-0 right-0 bottom-0 z-40 border-l border-slate-700 bg-slate-900/95 backdrop-blur-sm" style={{ width: slideManagerWidth }}>
          <div
            className="absolute left-0 top-0 bottom-0 w-2 -ml-1 cursor-col-resize z-50 hover:bg-emerald-500/40"
            title="Przeciągnij, aby zmienić szerokość"
            onPointerDown={(e) => {
              e.preventDefault();
              const startX = e.clientX; const startW = slideManagerWidth;
              const move = (ev: PointerEvent) => {
                const w = Math.min(Math.max(startW + (startX - ev.clientX), 300), Math.min(900, window.innerWidth * 0.7));
                setSlideManagerWidth(w);
              };
              const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
              window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
            }}
          />
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
            <h3 className="font-semibold text-sm text-white">{t("videoRoom.manageSlides", "Zarządzaj slajdami")}</h3>
            <button onClick={() => setIsSlideManagerOpen(false)} className="rounded-full p-1.5 hover:bg-slate-700/60 transition-colors text-white">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
          <div className="h-[calc(100%-52px)]">
            <SlidePresenter
              roomId={roomId}
              slides={slides}
              currentIndex={currentSlideIndex}
              isHost={true}
              onSlideChange={onSlideChange}
              onSlidesUpdate={onSlidesUpdate}
              className="h-full"
            />
          </div>
        </div>
      )}


    </div>
  );
};
