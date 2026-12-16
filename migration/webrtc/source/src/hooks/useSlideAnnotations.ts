import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** "laser" only points (never saved); "eraser" is a stroke that removes what lies under it. */
export type AnnotationTool = "pointer" | "pen" | "marker" | "text" | "rect" | "line" | "arrow" | "eraser" | "laser";

type AnnotationDraft = Omit<RoomAnnotation, "id" | "room_id" | "slide_index">;

export interface RoomAnnotation {
  id: string;
  room_id: string;
  slide_index: number;
  tool: AnnotationTool;
  color: string;
  width: number;
  /** Normalized 0..1 coordinates relative to the presentation area. */
  points: { x: number; y: number }[] | null;
  text_value: string | null;
  created_by: string | null;
}

/**
 * Live annotations drawn by the presenter on top of the current slide.
 * Everyone in the room reads them; only moderators can write (enforced by RLS).
 */
export const useSlideAnnotations = (roomId: string, slideIndex: number, enabled = true) => {
  const [annotations, setAnnotations] = useState<RoomAnnotation[]>([]);
  // What "Cofnij" took away on this slide, newest last; "Ponów" puts it back
  const redoRef = useRef<AnnotationDraft[]>([]);
  const [canRedo, setCanRedo] = useState(false);
  const setRedo = useCallback((items: AnnotationDraft[]) => {
    redoRef.current = items;
    setCanRedo(items.length > 0);
  }, []);

  useEffect(() => { setRedo([]); }, [roomId, slideIndex, setRedo]);

  const fetchAnnotations = useCallback(async () => {
    if (!roomId || !enabled) return;
    const { data } = await supabase
      .from("video_room_annotations")
      .select("*")
      .eq("room_id", roomId)
      .eq("slide_index", slideIndex)
      .order("created_at", { ascending: true });
    setAnnotations((data as unknown as RoomAnnotation[]) || []);
  }, [roomId, slideIndex, enabled]);

  useEffect(() => {
    fetchAnnotations();
  }, [fetchAnnotations]);

  useEffect(() => {
    if (!roomId || !enabled) return;
    const channel = supabase
      .channel(`room-annotations:${roomId}:${slideIndex}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "video_room_annotations", filter: `room_id=eq.${roomId}` },
        () => {
          fetchAnnotations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, slideIndex, enabled, fetchAnnotations]);

  const addAnnotation = useCallback(
    async (annotation: AnnotationDraft, keepRedo = false) => {
      if (!keepRedo) setRedo([]);
      // Optimistic local render for the presenter
      const optimistic: RoomAnnotation = {
        ...annotation,
        id: `tmp-${Date.now()}-${Math.random()}`,
        room_id: roomId,
        slide_index: slideIndex,
      };
      setAnnotations((prev) => [...prev, optimistic]);

      const { error } = await supabase.from("video_room_annotations").insert({
        room_id: roomId,
        slide_index: slideIndex,
        tool: annotation.tool,
        color: annotation.color,
        width: annotation.width,
        points: annotation.points as any,
        text_value: annotation.text_value,
        created_by: annotation.created_by,
      });

      if (error) {
        setAnnotations((prev) => prev.filter((a) => a.id !== optimistic.id));
        throw error;
      }
      fetchAnnotations();
    },
    [roomId, slideIndex, fetchAnnotations, setRedo]
  );

  const undoLast = useCallback(async () => {
    const mine = [...annotations];
    const last = mine[mine.length - 1];
    if (!last) return;
    const { id: _id, room_id: _room, slide_index: _slide, ...draft } = last;
    setRedo([...redoRef.current, draft]);
    setAnnotations((prev) => prev.filter((a) => a.id !== last.id));
    if (!last.id.startsWith("tmp-")) {
      await supabase.from("video_room_annotations").delete().eq("id", last.id);
    }
  }, [annotations, setRedo]);

  const redoLast = useCallback(async () => {
    const draft = redoRef.current[redoRef.current.length - 1];
    if (!draft) return;
    setRedo(redoRef.current.slice(0, -1));
    await addAnnotation(draft, true);
  }, [addAnnotation, setRedo]);

  const clearAll = useCallback(async () => {
    // "Ponów" after clearing brings the drawing back piece by piece, first drawn first
    setRedo([...annotations].reverse().map(({ id: _id, room_id: _room, slide_index: _slide, ...draft }) => draft));
    setAnnotations([]);
    await supabase
      .from("video_room_annotations")
      .delete()
      .eq("room_id", roomId)
      .eq("slide_index", slideIndex);
  }, [roomId, slideIndex, annotations, setRedo]);

  return { annotations, addAnnotation, undoLast, redoLast, canRedo, clearAll, refetch: fetchAnnotations };
};
