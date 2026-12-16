import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

interface VideoRoom {
  id: string;
  room_name: string;
  room_password: string | null;
  status: string;
  host_user_id: string | null;
  background_type: string | null;
  background_value: string | null;
  moderator_ids: string[];
  max_participants: number;
  enable_recording: boolean;
  enable_lobby: boolean;
  enable_chat: boolean;
  enable_screen_share: boolean;
  start_video_muted: boolean;
  start_audio_muted: boolean;
  started_at: string | null;
  ended_at: string | null;
  meeting_id: string | null;
  webinar_id: string | null;
}

interface CreateVideoRoomParams {
  meetingId?: string;
  webinarId?: string;
  hostUserId: string;
  roomPassword?: string;
  enableRecording?: boolean;
  enableLobby?: boolean;
  enableChat?: boolean;
  enableScreenShare?: boolean;
  startVideoMuted?: boolean;
  startAudioMuted?: boolean;
}

export const useVideoRoom = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Generate a unique room name for video meetings
   */
  const generateRoomName = useCallback((prefix: string = "eq") => {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `${prefix}-${timestamp}-${random}`;
  }, []);
 
  /**
   * Create a new video room in the database
   */
  const createRoom = useCallback(async (params: CreateVideoRoomParams & { roomType?: "broadcast" | "webinar" }): Promise<VideoRoom | null> => {
    setLoading(true);
    setError(null);

    try {
      const roomName = generateRoomName(params.meetingId ? "meeting" : "webinar");

      const { data, error: dbError } = await supabase
        .from("video_rooms")
        .insert({
          room_name: roomName,
          meeting_id: params.meetingId || null,
          webinar_id: params.webinarId || null,
          host_user_id: params.hostUserId,
          room_password: params.roomPassword || null,
          enable_recording: params.enableRecording ?? false,
          enable_lobby: params.enableLobby ?? true,
          enable_chat: params.enableChat ?? true,
          enable_screen_share: params.enableScreenShare ?? true,
           start_video_muted: params.startVideoMuted ?? false,
           start_audio_muted: params.startAudioMuted ?? false,
          status: "waiting",
          room_type: params.roomType || (params.webinarId ? "broadcast" : "webinar"),
        })
        .select()
        .single();

      if (dbError) {
        throw dbError;
      }

      return data as VideoRoom;
    } catch (err: any) {
      console.error("Error creating video room:", err);
      setError(err.message || "Failed to create room");
      return null;
    } finally {
      setLoading(false);
    }
  }, [generateRoomName]);

  /**
   * Get a video room by ID
   */
  const getRoom = useCallback(async (roomId: string): Promise<VideoRoom | null> => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: dbError } = await supabase
        .from("video_rooms")
        .select("*")
        .eq("id", roomId)
        .single();

      if (dbError) {
        throw dbError;
      }

      return data as VideoRoom;
    } catch (err: any) {
      console.error("Error fetching video room:", err);
      setError(err.message || "Failed to fetch room");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Get a video room by meeting ID
   */
  const getRoomByMeetingId = useCallback(async (meetingId: string): Promise<VideoRoom | null> => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: dbError } = await supabase
        .from("video_rooms")
        .select("*")
        .eq("meeting_id", meetingId)
        .single();

      if (dbError && dbError.code !== "PGRST116") {
        throw dbError;
      }

      return data as VideoRoom | null;
    } catch (err: any) {
      console.error("Error fetching video room by meeting:", err);
      setError(err.message || "Failed to fetch room");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Get a video room by webinar ID
   */
  const getRoomByWebinarId = useCallback(async (webinarId: string): Promise<VideoRoom | null> => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: dbError } = await supabase
        .from("video_rooms")
        .select("*")
        .eq("webinar_id", webinarId)
        .single();

      if (dbError && dbError.code !== "PGRST116") {
        throw dbError;
      }

      return data as VideoRoom | null;
    } catch (err: any) {
      console.error("Error fetching video room by webinar:", err);
      setError(err.message || "Failed to fetch room");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Update room status
   */
  const updateRoomStatus = useCallback(async (
    roomId: string,
    status: "waiting" | "live" | "ended"
  ): Promise<boolean> => {
    try {
      const updateData: Record<string, any> = { status };

      if (status === "live") {
        updateData.started_at = new Date().toISOString();
      } else if (status === "ended") {
        updateData.ended_at = new Date().toISOString();
      }

      const { error: dbError } = await supabase
        .from("video_rooms")
        .update(updateData)
        .eq("id", roomId);

      if (dbError) {
        throw dbError;
      }

      return true;
    } catch (err: any) {
      console.error("Error updating room status:", err);
      return false;
    }
  }, []);

  /**
   * Delete a video room
   */
  const deleteRoom = useCallback(async (roomId: string): Promise<boolean> => {
    try {
      const { error: dbError } = await supabase
        .from("video_rooms")
        .delete()
        .eq("id", roomId);

      if (dbError) {
        throw dbError;
      }

      return true;
    } catch (err: any) {
      console.error("Error deleting video room:", err);
      return false;
    }
  }, []);

  return {
    loading,
    error,
    createRoom,
    getRoom,
    getRoomByMeetingId,
    getRoomByWebinarId,
    updateRoomStatus,
    deleteRoom,
    generateRoomName,
  };
};