import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Volume2, FileVideo } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Slide } from "./ViewerMode";
import { isYoutubeSlide } from "@/lib/roomContent";
import { RoomYoutube } from "./RoomYoutube";

export const isVideoSlide = (s?: Slide | null) => !!s && s.media_type === "video";
export const slideMediaUrl = (s: Slide) => s.media_url || s.image_url;

interface VideoState {
  slideId: string;
  playing: boolean;
  currentTime: number;
  sentAt: number;
}

/** Static preview (thumbnail / next-slide) — never synced, always muted. */
export const SlidePreview = ({ slide, className, alt }: { slide: Slide; className?: string; alt?: string }) => {
  if (isVideoSlide(slide)) {
    return (
      <div className={cn("relative bg-black", className)}>
        <video src={`${slideMediaUrl(slide)}#t=0.1`} muted playsInline preload="metadata" className="w-full h-full object-contain pointer-events-none" />
        <FileVideo className="absolute top-1 right-1 w-4 h-4 text-white drop-shadow" />
      </div>
    );
  }
  return <img src={slide.image_url} alt={alt || "Slajd"} className={className} style={{ imageOrientation: "from-image" }} />;
};

interface SlideMediaProps {
  roomId: string;
  slide: Slide;
  isHost: boolean;
  className?: string;
  alt?: string;
}

/**
 * Live slide display. Images render as-is; video slides are a player the host
 * controls and every participant follows via a Realtime broadcast room.
 */
export const SlideMedia = ({ roomId, slide, isHost, className, alt }: SlideMediaProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [needsSound, setNeedsSound] = useState(!isHost);
  const isVideo = isVideoSlide(slide);

  useEffect(() => {
    if (!isVideo) return;
    const channel = supabase.channel(`slide_video:${roomId}`, { config: { broadcast: { self: false } } });
    channelRef.current = channel;

    const sendState = () => {
      const v = videoRef.current;
      if (!v || !isHost) return;
      channel.send({
        type: "broadcast",
        event: "video_state",
        payload: { slideId: slide.id, playing: !v.paused && !v.ended, currentTime: v.currentTime, sentAt: Date.now() } as VideoState,
      });
    };

    if (isHost) {
      channel.on("broadcast", { event: "request_state" }, () => sendState());
    } else {
      channel.on("broadcast", { event: "video_state" }, ({ payload }) => {
        const st = payload as VideoState;
        const v = videoRef.current;
        if (!v || st.slideId !== slide.id) return;
        const target = st.currentTime + (st.playing ? Math.max(0, (Date.now() - st.sentAt) / 1000) : 0);
        if (Math.abs(v.currentTime - target) > 1.5) v.currentTime = target;
        if (st.playing && v.paused) {
          v.play().catch(() => {
            v.muted = true;
            setNeedsSound(true);
            v.play().catch(() => {});
          });
        } else if (!st.playing && !v.paused) {
          v.pause();
        }
      });
    }

    let interval: number | undefined;
    channel.subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      if (isHost) {
        sendState();
        interval = window.setInterval(sendState, 3000);
      } else {
        channel.send({ type: "broadcast", event: "request_state", payload: {} });
      }
    });

    const v = videoRef.current;
    const onEvt = () => sendState();
    if (isHost && v) {
      v.addEventListener("play", onEvt);
      v.addEventListener("pause", onEvt);
      v.addEventListener("seeked", onEvt);
    }

    return () => {
      if (interval) window.clearInterval(interval);
      if (isHost && v) {
        v.removeEventListener("play", onEvt);
        v.removeEventListener("pause", onEvt);
        v.removeEventListener("seeked", onEvt);
      }
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [isVideo, roomId, slide.id, isHost]);

  if (isYoutubeSlide(slide)) return <RoomYoutube roomId={roomId} slide={slide} isHost={isHost} />;

  if (!isVideo) {
    return <img data-slide-media src={slide.image_url} alt={alt || "Slajd"} className={className} style={{ imageOrientation: "from-image" }} />;
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-black">
      <video
        key={slide.id}
        ref={videoRef}
        data-slide-media
        src={slideMediaUrl(slide)}
        playsInline
        preload="auto"
        muted={!isHost && needsSound}
        controls={isHost}
        className={cn("max-w-full max-h-full w-full h-full object-contain", !isHost && "pointer-events-none")}
      />
      {!isHost && needsSound && (
        <button
          type="button"
          onClick={() => {
            const v = videoRef.current;
            if (v) { v.muted = false; v.play().catch(() => {}); }
            setNeedsSound(false);
          }}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-lg"
        >
          <Volume2 className="w-4 h-4" /> Włącz dźwięk
        </button>
      )}
    </div>
  );
};

export default SlideMedia;
