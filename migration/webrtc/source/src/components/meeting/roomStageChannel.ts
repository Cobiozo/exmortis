import { useCallback, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

type SentEvent = "laser" | "poll" | "extras" | "talk";
type StageEvent = SentEvent | "ready";
type Handler = (payload: unknown) => void;

export interface RoomStageChannel {
  /** Sends to everyone else in the room; nothing is stored. */
  send: (event: SentEvent, payload: Record<string, unknown>) => void;
  /** Listens to an event ("ready" = the connection was (re)established); returns the unsubscribe function. */
  on: (event: StageEvent, handler: Handler) => () => void;
}

/**
 * One live channel per room for short-lived stage signals: the laser pointer,
 * "the poll changed", "room extras changed" and "someone asked for a talk". Broadcast only, like reactions — never a table.
 */
export const useRoomStageChannel = (roomId: string): RoomStageChannel => {
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const handlersRef = useRef(new Map<StageEvent, Set<Handler>>());

  useEffect(() => {
    const emit = (event: StageEvent, payload: unknown) => {
      handlersRef.current.get(event)?.forEach((handler) => handler(payload));
    };
    const channel = supabase
      .channel(`room_stage:${roomId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "laser" }, ({ payload }) => emit("laser", payload))
      .on("broadcast", { event: "poll" }, ({ payload }) => emit("poll", payload))
      .on("broadcast", { event: "extras" }, ({ payload }) => emit("extras", payload))
      .on("broadcast", { event: "talk" }, ({ payload }) => emit("talk", payload))
      .subscribe((status) => { if (status === "SUBSCRIBED") emit("ready", null); });
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  const send = useCallback((event: SentEvent, payload: Record<string, unknown>) => {
    void channelRef.current?.send({ type: "broadcast", event, payload });
  }, []);

  const on = useCallback((event: StageEvent, handler: Handler) => {
    const map = handlersRef.current;
    if (!map.has(event)) map.set(event, new Set());
    map.get(event)!.add(handler);
    return () => { map.get(event)?.delete(handler); };
  }, []);

  return useMemo(() => ({ send, on }), [send, on]);
};
