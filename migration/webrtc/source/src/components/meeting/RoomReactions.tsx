import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isRoomReaction, ROOM_REACTIONS, type RoomReaction } from "@/lib/roomInteractions";

export interface FlyingReaction {
  id: string;
  emoji: RoomReaction;
  left: number;
}

/** Reactions are broadcast only: they disappear after the animation and are never stored. */
export const useRoomReactions = (roomId: string, userId: string) => {
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [reactions, setReactions] = useState<FlyingReaction[]>([]);

  const showReaction = useCallback((emoji: RoomReaction) => {
    const id = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
    const left = 12 + Math.floor(Math.random() * 68);
    setReactions((current) => [...current.slice(-11), { id, emoji, left }]);
    const timer = setTimeout(() => {
      setReactions((current) => current.filter((reaction) => reaction.id !== id));
    }, 2400);
    timersRef.current.push(timer);
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel(`room_reactions:${roomId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "reaction" }, ({ payload }) => {
        if (payload?.from === userId || !isRoomReaction(payload?.emoji)) return;
        showReaction(payload.emoji);
      })
      .subscribe();
    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [roomId, showReaction, userId]);

  const sendReaction = useCallback(async (emoji: RoomReaction) => {
    if (!isRoomReaction(emoji)) return;
    showReaction(emoji);
    await channelRef.current?.send({
      type: "broadcast",
      event: "reaction",
      payload: { emoji, from: userId },
    });
  }, [showReaction, userId]);

  return { reactions, sendReaction };
};

export const RoomReactionLayer = ({ reactions }: { reactions: FlyingReaction[] }) => (
  <div className="eq-reaction-layer" aria-hidden="true">
    {reactions.map((reaction) => (
      <span
        key={reaction.id}
        className="eq-reaction-fly"
        style={{ left: `${reaction.left}%` }}
      >
        {reaction.emoji}
      </span>
    ))}
  </div>
);

export const RoomReactionMenu = ({
  open,
  onOpenChange,
  onReaction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReaction: (emoji: RoomReaction) => void;
}) => {
  if (!open) return null;
  return (
    <>
      <button
        type="button"
        className="eq-reaction-backdrop"
        aria-label="Zamknij reakcje"
        onClick={() => onOpenChange(false)}
      />
      <div className="eq-reaction-menu" role="dialog" aria-label="Reakcje">
        <div className="eq-reaction-menu-head">
          <b>Reakcje</b>
          <button type="button" aria-label="Zamknij reakcje" onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="eq-reaction-choices">
          {ROOM_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Wyślij reakcję ${emoji}`}
              onClick={() => { onReaction(emoji); onOpenChange(false); }}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </>
  );
};
