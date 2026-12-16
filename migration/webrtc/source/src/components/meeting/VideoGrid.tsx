import { useState, useRef, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { ParticipantVideo } from "./ParticipantVideo";
import type { RoomParticipant } from "@/hooks/useRoomSignaling";
import { useVoiceActivity, useMultiVoiceActivity } from "@/hooks/useVoiceActivity";
import { AudioLines } from "lucide-react";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface VideoGridProps {
  localStream: MediaStream | null;
  remoteStreams: Map<string, MediaStream>;
  participants: RoomParticipant[];
  localUser: {
    displayName: string;
    avatarUrl?: string;
    isMuted: boolean;
    isVideoOff: boolean;
    isScreenSharing: boolean;
    isHost: boolean;
  };
  screenShareStream?: MediaStream | null;
  useInitialsOnly?: boolean;
  className?: string;
}

export const VideoGrid = ({
  localStream,
  remoteStreams,
  participants,
  localUser,
  screenShareStream,
  useInitialsOnly = false,
  className,
}: VideoGridProps) => {
  const { t } = useTranslation();
  const { isSpeaking: localIsSpeaking } = useVoiceActivity(localStream);
  const remoteSpeakingStates = useMultiVoiceActivity(remoteStreams);

  // Voice spotlight toggle
  const [voiceSpotlightEnabled, setVoiceSpotlightEnabled] = useState(true);

  // Spotlight state: null = auto (voice or default), "local" = manual local, string = manual remote
  const [spotlightId, setSpotlightId] = useState<string | "local" | null>(null);
  // Voice-detected spotlight (used in auto mode)
  const [voiceSpotlight, setVoiceSpotlight] = useState<string | "local" | null>(null);

  const lastSwitchRef = useRef<number>(0);
  const manualTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalParticipants = participants.length + 1;

  // Refs for values read inside setInterval (avoid stale closures)
  const localIsSpeakingRef = useRef(localIsSpeaking);
  localIsSpeakingRef.current = localIsSpeaking;
  const remoteSpeakingRef = useRef(remoteSpeakingStates);
  remoteSpeakingRef.current = remoteSpeakingStates;
  const voiceSpotlightRef = useRef(voiceSpotlight);
  voiceSpotlightRef.current = voiceSpotlight;
  const participantsRef = useRef(participants);
  participantsRef.current = participants;
  const localUserRef = useRef(localUser);
  localUserRef.current = localUser;
  const voiceSpotlightEnabledRef = useRef(voiceSpotlightEnabled);
  voiceSpotlightEnabledRef.current = voiceSpotlightEnabled;

  // Voice-activated spotlight detection — polling via setInterval for reliability
  useEffect(() => {
    if (totalParticipants <= 1) return;
    const interval = setInterval(() => {
      if (spotlightId !== null) return; // manual mode — skip
      if (!voiceSpotlightEnabledRef.current) return; // voice spotlight disabled
      const now = Date.now();
      if (now - lastSwitchRef.current < 400) return;

      const currentParticipants = participantsRef.current;
      const currentRemoteSpeaking = remoteSpeakingRef.current;
      const currentLocalUser = localUserRef.current;

      let speakerId: string | "local" | null = null;
      for (const p of currentParticipants) {
        if (!p.is_muted && currentRemoteSpeaking.get(p.user_id)) {
          speakerId = p.user_id;
          break;
        }
      }
      if (!speakerId && !currentLocalUser.isMuted && localIsSpeakingRef.current) {
        speakerId = "local";
      }

      if (speakerId && speakerId !== voiceSpotlightRef.current) {
        setVoiceSpotlight(speakerId);
        lastSwitchRef.current = now;
      }
    }, 250);
    return () => clearInterval(interval);
  }, [spotlightId, totalParticipants]); // Only these deps — rest via refs

  // Manual spotlight: return to auto after 5s of silence from selected person
  useEffect(() => {
    if (spotlightId === null) return;

    const isSpeaking = spotlightId === "local"
      ? (!localUser.isMuted && localIsSpeaking)
      : (!participants.find(p => p.user_id === spotlightId)?.is_muted && remoteSpeakingStates.get(spotlightId as string));

    if (isSpeaking) {
      // Reset timeout while speaking
      if (manualTimeoutRef.current) {
        clearTimeout(manualTimeoutRef.current);
        manualTimeoutRef.current = null;
      }
    } else {
      // Start 5s countdown to return to auto
      if (!manualTimeoutRef.current) {
        manualTimeoutRef.current = setTimeout(() => {
          setSpotlightId(null);
          manualTimeoutRef.current = null;
        }, 5000);
      }
    }

    return () => {
      if (manualTimeoutRef.current) {
        clearTimeout(manualTimeoutRef.current);
        manualTimeoutRef.current = null;
      }
    };
  }, [spotlightId, localIsSpeaking, remoteSpeakingStates, localUser.isMuted, participants]);

  // Determine effective spotlight
  const getEffectiveSpotlight = useCallback((): string | "local" => {
    // Manual override
    if (spotlightId === "local") return "local";
    if (spotlightId && participants.some(p => p.user_id === spotlightId)) return spotlightId;

    // Voice-activated spotlight
    if (voiceSpotlight === "local") return "local";
    if (voiceSpotlight && participants.some(p => p.user_id === voiceSpotlight)) return voiceSpotlight;

    // Default fallback
    if (localUser.isHost) {
      return participants.length > 0 ? participants[0].user_id : "local";
    }
    const remoteHost = participants.find(p => p.is_host);
    if (remoteHost) return remoteHost.user_id;
    if (participants.length > 0) return participants[0].user_id;
    return "local";
  }, [spotlightId, voiceSpotlight, participants, localUser.isHost]);

  const effectiveSpotlight = getEffectiveSpotlight();

  // Helper to render a participant video
  const renderLocal = (cls: string, onClick?: () => void, fillContainer = false) => (
    <ParticipantVideo
      stream={localStream}
      displayName={localUser.displayName}
      avatarUrl={localUser.avatarUrl}
      isMuted={localUser.isMuted}
      isVideoOff={localUser.isVideoOff}
      isHost={localUser.isHost}
      isScreenSharing={localUser.isScreenSharing}
      isSpeaking={!localUser.isMuted && localIsSpeaking}
      isLocal
      useInitialsOnly={useInitialsOnly}
      fillContainer={fillContainer}
      className={cls}
      onClick={onClick}
    />
  );

  const renderRemote = (p: RoomParticipant, cls: string, onClick?: () => void, fillContainer = false) => (
    <ParticipantVideo
      key={p.user_id}
      stream={remoteStreams.get(p.user_id) || null}
      participant={p}
      displayName={p.display_name}
      avatarUrl={p.avatar_url}
      isMuted={p.is_muted}
      isVideoOff={p.is_video_off}
      isHost={p.is_host}
      isScreenSharing={p.is_screen_sharing}
      isSpeaking={!p.is_muted && (remoteSpeakingStates.get(p.user_id) || false)}
      useInitialsOnly={useInitialsOnly}
      fillContainer={fillContainer}
      className={cls}
      onClick={onClick}
    />
  );

  const thumbClass = "w-[120px] h-[80px] sm:w-[160px] sm:h-[108px] flex-shrink-0";

  // Screen share spotlight mode
  if (screenShareStream) {
    return (
      <div className={cn("flex h-full", className)}>
        {/* Screen share — main area */}
        <div className="flex-1 min-h-0 min-w-0">
          <ParticipantVideo
            stream={screenShareStream}
            displayName="Udostępnianie ekranu"
            isMuted={true}
            isVideoOff={false}
            isScreenSharing={true}
            className="w-full h-full"
          />
        </div>
        {/* Participant side grid */}
        <div className="w-[240px] flex flex-col gap-2 p-2 overflow-y-auto bg-slate-900/50 flex-shrink-0">
          {renderLocal("w-full")}
          {participants.map((p) => renderRemote(p, "w-full"))}
        </div>
      </div>
    );
  }

  // Single participant — constrained tile like multi-participant grid
  if (totalParticipants === 1) {
    return (
      <div className={cn("flex flex-col h-full items-center justify-center", className)}>
        <div className="w-full max-w-[640px]">
          {renderLocal("w-full")}
        </div>
      </div>
    );
  }

  // Gallery layout: up to 6 people, everyone gets an equal large tile
  // (click a tile to spotlight it). Prevents a guest with camera on from
  // being reduced to a small thumbnail next to the host.
  if (totalParticipants <= 6 && spotlightId === null) {
    const cols = totalParticipants <= 2 ? "grid-cols-1 sm:grid-cols-2" : totalParticipants <= 4 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3";
    return (
      <div className={cn("grid gap-2 h-full auto-rows-fr", cols, className)}>
        <div className="min-h-0 min-w-0">{renderLocal("w-full h-full", () => setSpotlightId("local"), true)}</div>
        {participants.map((p) => (
          <div key={p.user_id} className="min-h-0 min-w-0">{renderRemote(p, "w-full h-full", () => setSpotlightId(p.user_id), true)}</div>
        ))}
      </div>
    );
  }

  // Spotlight layout for 2+ participants
  const isSpotlightLocal = effectiveSpotlight === "local";
  const spotlightParticipant = !isSpotlightLocal
    ? participants.find(p => p.user_id === effectiveSpotlight)
    : null;

  return (
    <div className={cn("flex flex-col gap-2 h-full relative", className)}>
      {/* Voice spotlight toggle */}
      {totalParticipants > 1 && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setVoiceSpotlightEnabled(prev => !prev)}
                className={cn(
                  "absolute top-2 left-2 z-30 rounded-full w-8 h-8 flex items-center justify-center transition-all duration-200 backdrop-blur-sm",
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
            <TooltipContent side="right">
              {voiceSpotlightEnabled
                ? t("videoRoom.voiceSpotlightOn", "Automatyczne przełączanie na mówcę włączone")
                : t("videoRoom.voiceSpotlightOff", "Automatyczne przełączanie na mówcę wyłączone")}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
      {/* Main spotlight video */}
      <div className="flex-1 min-h-0">
        {isSpotlightLocal
          ? renderLocal("w-full h-full", () => setSpotlightId(null), true)
          : spotlightParticipant
            ? renderRemote(spotlightParticipant, "w-full h-full", () => setSpotlightId(null), true)
            : renderLocal("w-full h-full", undefined, true)
        }
      </div>

      {/* Thumbnail strip */}
      <div className="flex gap-3 overflow-x-auto py-1 px-1 bg-gradient-to-r from-slate-800/60 via-slate-800/40 to-slate-800/60">
        {/* Local user in strip (if not spotlight) */}
        {!isSpotlightLocal && renderLocal(thumbClass, () => setSpotlightId("local"))}

        {/* Remote participants in strip (excluding spotlight) */}
        {participants
          .filter(p => p.user_id !== effectiveSpotlight)
          .map((p) => renderRemote(p, thumbClass, () => setSpotlightId(p.user_id)))}
      </div>
    </div>
  );
};
