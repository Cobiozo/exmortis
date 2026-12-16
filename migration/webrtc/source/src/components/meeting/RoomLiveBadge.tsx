import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatRoomClock } from "@/lib/roomClock";

/** Top bar of the room: "Na żywo" with the time since the start, or "Przygotowanie" before the host starts. */
export const RoomLiveBadge = ({ roomId, waiting }: { roomId: string; waiting: boolean }) => {
  const { data: startedAt } = useQuery({
    queryKey: ["room-started-at", roomId, waiting],
    enabled: !waiting,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("video_rooms").select("started_at").eq("id", roomId).maybeSingle();
      return data?.started_at ?? null;
    },
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (waiting || !startedAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [waiting, startedAt]);

  return (
    <>
      <span className={waiting ? "eq-live wait" : "eq-live"} data-testid="room-live-state">
        <i />
        {waiting ? "Przygotowanie" : "Na żywo"}
      </span>
      {!waiting && startedAt && (
        <span className="eq-elapsed" data-testid="room-elapsed">{formatRoomClock(now - new Date(startedAt).getTime())}</span>
      )}
    </>
  );
};
