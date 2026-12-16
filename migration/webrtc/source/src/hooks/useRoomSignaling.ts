import { useEffect, useRef, useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

export interface RoomSignal {
  id: string;
  room_id: string;
  from_user_id: string;
  to_user_id: string | null;
  signal_type: "offer" | "answer" | "ice-candidate" | "join" | "leave" | "end_meeting";
  signal_data: Record<string, any>;
  created_at: string;
}

export interface RoomParticipant {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  is_host: boolean;
  is_muted: boolean;
  is_video_off: boolean;
  is_screen_sharing: boolean;
  joined_at: string;
  last_ping_at: string;
  is_speaker?: boolean | null;
  is_kicked?: boolean | null;
  chat_muted?: boolean | null;
  /** Raised hand, visible to the host and in the allowed people list. */
  hand_raised?: boolean | null;
  /** Partner side of the room (host, moderator, admin, leader, partner); set by the database. */
  is_staff?: boolean | null;
}

interface UseRoomSignalingOptions {
  roomId: string;
  userId: string;
  displayName: string;
  avatarUrl?: string;
  isHost: boolean;
  onSignal: (signal: RoomSignal) => void;
  onParticipantJoined: (participant: RoomParticipant) => void;
  onParticipantLeft: (participantId: string, participant?: RoomParticipant) => void;
  onParticipantUpdated: (participant: RoomParticipant) => void;
  /** Fired when the moderator changes MY own participant row (kick / force mute / speaker). */
  onSelfModerated?: (participant: RoomParticipant) => void;
  onEndMeeting?: () => void;
  /** The database refused the entry, e.g. an Edu room that is already full. */
  onJoinRejected?: (reason: string) => void;
}

/** Signal types delivered over Realtime Broadcast (ephemeral, never persisted). */
const EPHEMERAL_SIGNALS = new Set(["offer", "answer", "ice-candidate"]);

export const useRoomSignaling = ({
  roomId,
  userId,
  displayName,
  avatarUrl,
  isHost,
  onSignal,
  onParticipantJoined,
  onParticipantLeft,
  onParticipantUpdated,
  onSelfModerated,
  onEndMeeting,
  onJoinRejected,
}: UseRoomSignalingOptions) => {
  const signalChannelRef = useRef<RealtimeChannel | null>(null);
  const participantChannelRef = useRef<RealtimeChannel | null>(null);
  /** Broadcast + presence channel used for ephemeral WebRTC signaling and liveness. */
  const rtcChannelRef = useRef<RealtimeChannel | null>(null);
  const rtcReadyRef = useRef(false);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isLeavingRef = useRef(false);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  // Stabilize callbacks with refs to prevent subscription churn
  const onSignalRef = useRef(onSignal);
  const onParticipantJoinedRef = useRef(onParticipantJoined);
  const onParticipantLeftRef = useRef(onParticipantLeft);
  const onParticipantUpdatedRef = useRef(onParticipantUpdated);
  const onSelfModeratedRef = useRef(onSelfModerated);
  const onEndMeetingRef = useRef(onEndMeeting);
  const onJoinRejectedRef = useRef(onJoinRejected);
  useEffect(() => { onJoinRejectedRef.current = onJoinRejected; }, [onJoinRejected]);

  useEffect(() => { onSignalRef.current = onSignal; }, [onSignal]);
  useEffect(() => { onParticipantJoinedRef.current = onParticipantJoined; }, [onParticipantJoined]);
  useEffect(() => { onParticipantLeftRef.current = onParticipantLeft; }, [onParticipantLeft]);
  useEffect(() => { onParticipantUpdatedRef.current = onParticipantUpdated; }, [onParticipantUpdated]);
  useEffect(() => { onSelfModeratedRef.current = onSelfModerated; }, [onSelfModerated]);
  useEffect(() => { onEndMeetingRef.current = onEndMeeting; }, [onEndMeeting]);

  // Send a signal to other participants.
  // Ephemeral SDP/ICE traffic goes over Realtime Broadcast (no DB writes).
  // Durable signals (join / leave / end_meeting) are persisted so late joiners still see them.
  const sendSignal = useCallback(async (
    signalType: RoomSignal["signal_type"],
    signalData: Record<string, any>,
    targetUserId?: string
  ) => {
    if (EPHEMERAL_SIGNALS.has(signalType) && rtcChannelRef.current && rtcReadyRef.current) {
      try {
        const res = await rtcChannelRef.current.send({
          type: "broadcast",
          event: "signal",
          payload: {
            room_id: roomId,
            from_user_id: userId,
            to_user_id: targetUserId || null,
            signal_type: signalType,
            signal_data: signalData,
          },
        });
        if (res === "ok") return true;
        console.warn(`[sendSignal] Broadcast failed (${res}), falling back to DB`);
      } catch (err) {
        console.warn("[sendSignal] Broadcast threw, falling back to DB", err);
      }
    }

    try {
      const { error } = await supabase
        .from("video_room_signals")
        .insert({
          room_id: roomId,
          from_user_id: userId,
          to_user_id: targetUserId || null,
          signal_type: signalType,
          signal_data: signalData,
        });

      if (error) {
        console.error("Error sending signal:", error);
        return false;
      }
      return true;
    } catch (err) {
      console.error("Error in sendSignal:", err);
      return false;
    }
  }, [roomId, userId]);

  // Join room as participant
  const joinRoom = useCallback(async () => {
    try {
      // Clean up any stale signals from previous session of this user
      await supabase
        .from("video_room_signals")
        .delete()
        .eq("room_id", roomId)
        .eq("from_user_id", userId);

      const { data, error } = await supabase
        .from("video_room_participants")
        .upsert({
          room_id: roomId,
          user_id: userId,
          display_name: displayName,
          avatar_url: avatarUrl || null,
          is_host: isHost,
          is_muted: true,
          is_video_off: true,
          is_screen_sharing: false,
          joined_at: new Date().toISOString(),
          last_ping_at: new Date().toISOString(),
        }, {
          onConflict: "room_id,user_id",
        })
        .select()
        .single();

      if (error) {
        console.error("Error joining room:", error);
        if (error.message?.includes("EDU_ROOM_FULL")) onJoinRejectedRef.current?.("EDU_ROOM_FULL");
        if (error.message?.includes("PAIR_ROOM_FULL")) onJoinRejectedRef.current?.("PAIR_ROOM_FULL");
        return null;
      }

      // Send join signal
      await sendSignal("join", { joined: true, rejoin: true });

      return data as RoomParticipant;
    } catch (err) {
      console.error("Error in joinRoom:", err);
      return null;
    }
  }, [roomId, userId, displayName, avatarUrl, isHost, sendSignal]);

  // Debounced status update trigger (declared before leaveRoom so cleanup can clear it)
  const debouncedStatusTrigger = useRef<NodeJS.Timeout | null>(null);

  // Leave room
  const leaveRoom = useCallback(async () => {
    // Prevent duplicate cleanup calls
    if (isLeavingRef.current) {
      console.log("[leaveRoom] Already leaving, skipping duplicate call");
      return;
    }
    isLeavingRef.current = true;

    try {
      // Clear debounced status update to prevent post-leave DB writes
      if (debouncedStatusTrigger.current) {
        clearTimeout(debouncedStatusTrigger.current);
        debouncedStatusTrigger.current = null;
      }

      // Send leave signal with final flag so peers know it's definitive
      await sendSignal("leave", { left: true, final: true });

      // Remove participant record
      await supabase
        .from("video_room_participants")
        .delete()
        .eq("room_id", roomId)
        .eq("user_id", userId);

      // Clean up old signals to prevent stale data on rejoin
      await supabase
        .from("video_room_signals")
        .delete()
        .eq("room_id", roomId)
        .eq("from_user_id", userId);

      // Cleanup channels
      if (rtcChannelRef.current) {
        rtcReadyRef.current = false;
        await supabase.removeChannel(rtcChannelRef.current);
        rtcChannelRef.current = null;
      }
      if (signalChannelRef.current) {
        await supabase.removeChannel(signalChannelRef.current);
        signalChannelRef.current = null;
      }
      if (participantChannelRef.current) {
        await supabase.removeChannel(participantChannelRef.current);
        participantChannelRef.current = null;
      }
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }

      setIsConnected(false);
    } catch (err) {
      console.error("Error leaving room:", err);
    } finally {
      isLeavingRef.current = false;
    }
  }, [roomId, userId, sendSignal]);

  // Pending status updates - accumulated for debouncing
  const pendingStatusRef = useRef<{
    is_muted?: boolean;
    is_video_off?: boolean;
    is_screen_sharing?: boolean;
  } | null>(null);

  // Actual update function
  const performStatusUpdate = useCallback(async () => {
    if (!pendingStatusRef.current) return;
    
    const updates = pendingStatusRef.current;
    pendingStatusRef.current = null;
    
    try {
      const { error } = await supabase
        .from("video_room_participants")
        .update({
          ...updates,
          last_ping_at: new Date().toISOString(),
        })
        .eq("room_id", roomId)
        .eq("user_id", userId);

      if (error) {
        console.error("Error updating participant status:", error);
      }
    } catch (err) {
      console.error("Error in updateParticipantStatus:", err);
    }
  }, [roomId, userId]);
  
  // Update participant status - with debouncing to reduce DB load
  const updateParticipantStatus = useCallback((updates: {
    is_muted?: boolean;
    is_video_off?: boolean;
    is_screen_sharing?: boolean;
  }) => {
    // Accumulate updates
    pendingStatusRef.current = {
      ...pendingStatusRef.current,
      ...updates,
    };
    
    // Clear existing timeout
    if (debouncedStatusTrigger.current) {
      clearTimeout(debouncedStatusTrigger.current);
    }
    
    // Set new timeout - 300ms debounce
    debouncedStatusTrigger.current = setTimeout(() => {
      performStatusUpdate();
    }, 300);
  }, [performStatusUpdate]);

  // Fetch current participants (with stale cleanup)
  const fetchParticipants = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("video_room_participants")
        .select("*")
        .eq("room_id", roomId);

      if (error) {
        console.error("Error fetching participants:", error);
        return [];
      }

      if (!data) return [];

      // Clean up stale participants (>2 min without ping — presence handles fast exits)
      const now = Date.now();
      const STALE_THRESHOLD = 120_000;
      const staleIds = data
        .filter(p => p.user_id !== userId && now - new Date(p.last_ping_at).getTime() > STALE_THRESHOLD)
        .map(p => p.id);

      if (staleIds.length > 0) {
        console.log(`[fetchParticipants] Cleaning ${staleIds.length} stale participants`);
        await supabase
          .from("video_room_participants")
          .delete()
          .in("id", staleIds);
      }

      return data.filter(p => !staleIds.includes(p.id)) as RoomParticipant[];
    } catch (err) {
      console.error("Error in fetchParticipants:", err);
      return [];
    }
  }, [roomId, userId]);

  // Setup realtime subscriptions
  useEffect(() => {
    if (!roomId || !userId) return;

    const handleIncomingSignal = (signal: RoomSignal) => {
      // Only process signals meant for us or broadcast signals
      if (signal.from_user_id === userId) return;
      if (signal.to_user_id !== null && signal.to_user_id !== userId) return;

      if (signal.signal_type === "end_meeting" && onEndMeetingRef.current) {
        onEndMeetingRef.current();
      } else if (signal.signal_type === "leave") {
        setParticipants(prev => {
          const leavingParticipant = prev.find(p => p.user_id === signal.from_user_id);
          onParticipantLeftRef.current(signal.from_user_id, leavingParticipant);
          return prev.filter(p => p.user_id !== signal.from_user_id);
        });
      } else {
        onSignalRef.current(signal);
      }
    };

    // === Ephemeral signaling (broadcast) + presence (liveness) ===
    const rtcChannel = supabase.channel(`video_room_rtc:${roomId}`, {
      config: { broadcast: { self: false, ack: true }, presence: { key: userId } },
    });

    rtcChannel
      .on("broadcast", { event: "signal" }, ({ payload }) => {
        handleIncomingSignal(payload as RoomSignal);
      })
      .on("presence", { event: "leave" }, ({ key }: any) => {
        const leftUserId = key as string;
        if (!leftUserId || leftUserId === userId) return;
        setParticipants(prev => {
          const leaving = prev.find(p => p.user_id === leftUserId);
          if (!leaving) return prev;
          console.log(`[presence] ${leftUserId} left the room`);
          onParticipantLeftRef.current(leftUserId, leaving);
          return prev.filter(p => p.user_id !== leftUserId);
        });
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          rtcReadyRef.current = true;
          try {
            await rtcChannel.track({ user_id: userId, at: Date.now() });
          } catch (err) {
            console.warn("[presence] track failed", err);
          }
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          rtcReadyRef.current = false;
        }
      });

    rtcChannelRef.current = rtcChannel;

    // === Durable signals (join / leave / end_meeting) via postgres_changes ===
    const signalChannel = supabase
      .channel(`video_room_signals:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "video_room_signals",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => handleIncomingSignal(payload.new as RoomSignal)
      )
      .subscribe();

    signalChannelRef.current = signalChannel;

    // Subscribe to participants channel
    const participantChannel = supabase
      .channel(`video_room_participants:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "video_room_participants",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const participant = payload.new as RoomParticipant;
          if (participant.user_id !== userId) {
            setParticipants((prev) => [...prev.filter(p => p.user_id !== participant.user_id), participant]);
            onParticipantJoinedRef.current(participant);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "video_room_participants",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const participant = payload.new as RoomParticipant;
          if (participant.user_id === userId) {
            onSelfModeratedRef.current?.(participant);
            return; // Never track self in the participants list
          }
          setParticipants((prev) => 
            prev.map(p => p.user_id === participant.user_id ? participant : p)
          );
          onParticipantUpdatedRef.current(participant);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "video_room_participants",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const old = payload.old as any;
          const leftUserId = old.user_id;
          const leftId = old.id;

          if (leftUserId && leftUserId !== userId) {
            setParticipants((prev) => {
              const leaving = prev.find(p => p.user_id === leftUserId);
              onParticipantLeftRef.current(leftUserId, leaving);
              return prev.filter(p => p.user_id !== leftUserId);
            });
          } else if (leftId) {
            setParticipants((prev) => {
              const leaving = prev.find(p => p.id === leftId);
              if (leaving && leaving.user_id !== userId) {
                onParticipantLeftRef.current(leaving.user_id, leaving);
                return prev.filter(p => p.id !== leftId);
              }
              return prev;
            });
          }
        }
      )
      .subscribe();

    participantChannelRef.current = participantChannel;

    // Initial fetch of participants
    fetchParticipants().then((existingParticipants) => {
      setParticipants(existingParticipants.filter(p => p.user_id !== userId));
    });

    // Lightweight keepalive — presence handles liveness, this only refreshes the row
    pingIntervalRef.current = setInterval(async () => {
      await supabase
        .from("video_room_participants")
        .update({ last_ping_at: new Date().toISOString() })
        .eq("room_id", roomId)
        .eq("user_id", userId);
    }, 60000); // Every 60 seconds

    setIsConnected(true);

    return () => {
      rtcReadyRef.current = false;
      if (rtcChannelRef.current) {
        supabase.removeChannel(rtcChannelRef.current);
        rtcChannelRef.current = null;
      }
      if (signalChannelRef.current) {
        supabase.removeChannel(signalChannelRef.current);
      }
      if (participantChannelRef.current) {
        supabase.removeChannel(participantChannelRef.current);
      }
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
      }
      if (debouncedStatusTrigger.current) {
        clearTimeout(debouncedStatusTrigger.current);
        debouncedStatusTrigger.current = null;
      }
    };
  }, [roomId, userId, fetchParticipants]);

  return {
    participants,
    isConnected,
    joinRoom,
    leaveRoom,
    sendSignal,
    updateParticipantStatus,
    fetchParticipants,
  };
};
