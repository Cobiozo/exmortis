// Extra content a host can put on the room stage next to uploaded slides:
// a blank whiteboard and a YouTube film. Both are rows of video_room_slides,
// so every participant receives them the same way as a slide.
import { supabase } from "@/integrations/supabase/client";
import { ytId } from "@/components/video/AppYouTube";

export interface RoomSlide {
  id: string;
  slide_index: number;
  image_url: string;
  media_type?: string | null;
  media_url?: string | null;
  /** Name of the file the slide came from; slides of one presentation share it. */
  source_name?: string | null;
}

export const WHITEBOARD_IMAGE = "/v2/room/tablica.png";

export const isWhiteboardSlide = (s?: RoomSlide | null) => !!s && s.media_type === "whiteboard";
export const isYoutubeSlide = (s?: RoomSlide | null) => !!s && s.media_type === "youtube";

/** Position for a new item: after the last one, also when indexes have gaps. */
export const nextSlideIndex = (slides: RoomSlide[]) =>
  slides.length > 0 ? Math.max(...slides.map((s) => s.slide_index)) + 1 : 0;

/** Row content for a pasted YouTube link; null when the link is not a YouTube film. */
export const youtubeSlideFromLink = (link: string) => {
  const text = link.trim();
  if (!/youtube\.com|youtu\.be/.test(text)) return null;
  const id = ytId(text);
  if (!id) return null;
  return {
    image_url: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
    media_type: "youtube",
    media_url: `https://www.youtube.com/watch?v=${id}`,
  };
};

/** Address of the in-app player for a YouTube slide. */
export const youtubeEmbedUrl = (slide: RoomSlide, withControls: boolean) => {
  const id = ytId(slide.media_url || "");
  if (!id) return null;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&controls=${withControls ? 1 : 0}`;
};

/** What the host's YouTube player is doing, sent to participants. */
export interface YtState { slideId: string; playing: boolean; currentTime: number; sentAt: number }

/**
 * What a participant's player must do to follow the host: jump when it is more
 * than 2 seconds away from the host's place, and start or stop like the host.
 */
export const ytFollow = (
  host: YtState,
  local: { playing: boolean; currentTime: number },
  now: number,
): { seekTo?: number; play?: boolean } => {
  const target = host.currentTime + (host.playing ? Math.max(0, (now - host.sentAt) / 1000) : 0);
  const step: { seekTo?: number; play?: boolean } = {};
  if (Math.abs(local.currentTime - target) > 2) step.seekTo = Math.max(0, target);
  if (host.playing !== local.playing) step.play = host.playing;
  return step;
};

/** Adds one item to the room and returns it; null when the save was refused. */
export const addRoomSlide = async (
  roomId: string,
  slides: RoomSlide[],
  content: { image_url: string; media_type: string; media_url?: string | null },
): Promise<RoomSlide | null> => {
  const { data, error } = await supabase
    .from("video_room_slides")
    .insert({
      room_id: roomId,
      slide_index: nextSlideIndex(slides),
      image_url: content.image_url,
      media_type: content.media_type,
      media_url: content.media_url ?? null,
    })
    .select()
    .single();
  if (error) {
    console.error("[room] adding stage content failed", error);
    return null;
  }
  return data as RoomSlide;
};


// ── Materiały spotkania ──
// Everything put into the room, grouped the way the host prepared it: one
// card per presentation (all its pages), film, YouTube film or whiteboard.
export type RoomMaterialKind = "presentation" | "image" | "video" | "youtube" | "whiteboard";
export interface RoomMaterial {
  key: string;
  name: string;
  kind: RoomMaterialKind;
  /** slide_index of the first page — where "Pokaż" jumps to. */
  firstIndex: number;
  count: number;
  cover: RoomSlide;
}

const kindOfSlide = (s: RoomSlide): RoomMaterialKind =>
  s.media_type === "youtube" ? "youtube" : s.media_type === "whiteboard" ? "whiteboard" : s.media_type === "video" ? "video" : "image";

const DEFAULT_NAMES: Record<RoomMaterialKind, string> = {
  presentation: "Prezentacja", image: "Slajdy", video: "Film", youtube: "Film z YouTube", whiteboard: "Tablica",
};

export const roomMaterials = (slides: RoomSlide[]): RoomMaterial[] => {
  const out: RoomMaterial[] = [];
  for (const slide of [...slides].sort((a, b) => a.slide_index - b.slide_index)) {
    const kind = kindOfSlide(slide);
    const name = (slide.source_name || "").trim();
    const last = out[out.length - 1];
    // Pages of one file stay together; unnamed pictures added one after another form one set
    const sameSet = !!last && kind === "image" && (last.kind === "image" || last.kind === "presentation")
      && (name ? last.name === name : last.name === DEFAULT_NAMES.image);
    if (sameSet) {
      last.count++;
      if (name) last.kind = "presentation";
      continue;
    }
    out.push({ key: slide.id, name: name || DEFAULT_NAMES[kind], kind, firstIndex: slide.slide_index, count: 1, cover: slide });
  }
  return out;
};

const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
/** Search in the room's materials: every typed word must occur in the name; case and Polish marks do not matter. */
export const matchesFileSearch = (name: string, query: string): boolean => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const target = plain(name || "");
  return words.every((word) => target.includes(word));
};
