import { useRef, useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Mic, MicOff, Video, VideoOff, Crown, MonitorUp } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import type { RoomParticipant } from "@/hooks/useRoomSignaling";

interface ParticipantVideoProps {
  stream: MediaStream | null;
  participant?: RoomParticipant;
  displayName: string;
  avatarUrl?: string | null;
  isMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing?: boolean;
  isHost?: boolean;
  isLocal?: boolean;
  isSpeaking?: boolean;
  useInitialsOnly?: boolean;
  fillContainer?: boolean;
  className?: string;
  onClick?: () => void;
  /** Host / camera actions shown in the tile corner. */
  actions?: ReactNode;
}

export const ParticipantVideo = ({
  stream,
  participant,
  displayName,
  avatarUrl,
  isMuted,
  isVideoOff,
  isScreenSharing = false,
  isHost = false,
  isLocal = false,
  isSpeaking = false,
  useInitialsOnly = false,
  fillContainer = false,
  className,
  onClick,
  actions,
}: ParticipantVideoProps) => {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  // Re-play video after returning from background (iOS/PWA pause playback)
  useEffect(() => {
    const handleVisibility = async () => {
      if (document.visibilityState === "visible" && videoRef.current && stream) {
        const el = videoRef.current;
        // Force re-attach to unfreeze white/frozen frames
        el.srcObject = null;
        await new Promise(r => setTimeout(r, 50));
        el.srcObject = stream;
        try { await el.play(); } catch (_) {}

        // Retry once if still no video dimensions (white screen)
        setTimeout(() => {
          if (el && stream && (el.paused || el.ended || el.videoWidth === 0)) {
            el.srcObject = stream;
            el.play().catch(() => {});
          }
        }, 600);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [stream]);

  const initials = displayName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div
      className={cn(
        "relative rounded-xl sm:rounded-2xl overflow-hidden bg-slate-800 flex items-center justify-center border-2 border-slate-700/50 shadow-xl transition-all duration-200 eq-person",
        isLocal && "eq-myself",
        !fillContainer && "aspect-video",
        isSpeaking && "ring-2 ring-emerald-500 ring-offset-2 ring-offset-slate-900",
        isScreenSharing && "ring-2 ring-green-500 ring-offset-2 ring-offset-slate-900",
        onClick && "cursor-pointer hover:ring-2 hover:ring-white/40",
        className
      )}
      onClick={onClick}
      data-speaking={isSpeaking || undefined}
    >
      {/* Video element - ALWAYS in DOM when stream exists */}
      {stream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={cn(
            "w-full h-full webrtc-no-mirror",
            "object-contain bg-black",
            isVideoOff && "hidden",
          )}
          style={undefined}
        />
      )}

      {/* Avatar overlay - shown when no stream OR video is off */}
      {(!stream || isVideoOff) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-800 eq-person-avatar">
          <Avatar className="w-12 h-12 sm:w-24 sm:h-24">
            <AvatarImage src={avatarUrl || undefined} alt={displayName} />
            <AvatarFallback className="text-2xl bg-slate-700 text-slate-200">
              {initials}
            </AvatarFallback>
          </Avatar>
          <span className="text-sm text-slate-400 eq-person-avatar-name">{useInitialsOnly ? initials : displayName}</span>
        </div>
      )}

      {actions && (
        <div className="eq-person-actions" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          {actions}
        </div>
      )}

      {/* Overlay with participant info */}
      <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent eq-person-caption">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {isHost && (
              <Crown className="w-4 h-4 text-emerald-400" />
            )}
            {isScreenSharing && (
              <MonitorUp className="w-4 h-4 text-green-400" />
            )}
            <span className="text-sm text-white font-medium truncate max-w-[150px]">
              {useInitialsOnly ? initials : displayName}
              {isLocal && ` (${t("videoRoom.you", "Ty")})`}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {isMuted ? (
              <MicOff className="w-4 h-4 text-red-400" />
            ) : (
              <Mic className="w-4 h-4 text-white" />
            )}
            {isVideoOff ? (
              <VideoOff className="w-4 h-4 text-red-400" />
            ) : (
              <Video className="w-4 h-4 text-white" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
