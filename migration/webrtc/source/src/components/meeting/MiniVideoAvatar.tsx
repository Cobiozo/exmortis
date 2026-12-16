import { useRef, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface MiniVideoAvatarProps {
  stream: MediaStream | null;
  displayName: string;
  avatarUrl?: string | null;
  isVideoOff: boolean;
  isLocal?: boolean;
  className?: string;
}

const getInitials = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "?";

export const MiniVideoAvatar = ({
  stream,
  displayName,
  avatarUrl,
  isVideoOff,
  isLocal = false,
  className,
}: MiniVideoAvatarProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const showVideo = stream && !isVideoOff;

  return (
    <div className={cn("relative w-10 h-10 rounded-full overflow-hidden flex-shrink-0", className)}>
      {showVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover webrtc-no-mirror"
          style={undefined}
        />
      ) : (
        <>
          <Avatar className="w-full h-full">
            <AvatarImage src={avatarUrl || undefined} />
            <AvatarFallback className="bg-slate-700 text-slate-300 text-sm">
              {getInitials(displayName)}
            </AvatarFallback>
          </Avatar>
        </>
      )}
    </div>
  );
};
