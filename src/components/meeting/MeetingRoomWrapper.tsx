import { WebRTCVideoRoom, RoomType } from "./WebRTCVideoRoom";

export type MeetingPlatform = "webrtc";

interface RoomConfig {
  startWithAudioMuted?: boolean;
  startWithVideoMuted?: boolean;
  enableLobby?: boolean;
  roomPassword?: string;
  enableChat?: boolean;
  enableScreenShare?: boolean;
  roomSubject?: string;
}

interface MeetingRoomWrapperProps {
  platform: MeetingPlatform | string;
  roomId: string;
  roomName: string;
  displayName: string;
  avatarUrl?: string;
  email?: string;
  participantId: string;
  isModerator?: boolean;
  videoRoomId?: string;
  password?: string;
  roomType?: RoomType;
  eventId?: string;
  eventType?: "webinar" | "meeting";
  initialRoomStatus?: string;
  scheduledDate?: string;
  durationMinutes?: number;
  onGoLive?: () => Promise<void> | void;
  onClose?: () => void;
  onEndMeeting?: () => void;
  config?: RoomConfig;
}

/**
 * Wrapper component that renders WebRTC video room.
 * All internal meetings now use custom WebRTC implementation with PeerJS + Supabase Realtime.
 * 
 * Room types:
 * - "broadcast": Only host can use camera/mic/screen. Viewers only watch + chat.
 * - "webinar": P2P mesh, up to 5 participants with camera/mic.
 */
export const MeetingRoomWrapper = ({
  roomId,
  roomName,
  displayName,
  avatarUrl,
  email,
  participantId,
  isModerator = false,
  roomType = "webinar",
  eventId,
  eventType,
  initialRoomStatus,
  scheduledDate,
  durationMinutes,
  onGoLive,
  onClose,
  onEndMeeting,
  config = {},
}: MeetingRoomWrapperProps) => {
  return (
    <WebRTCVideoRoom
      roomId={roomId}
      roomName={roomName}
      displayName={displayName}
      avatarUrl={avatarUrl}
      guestEmail={email}
      userId={participantId}
      isHost={isModerator}
      roomType={roomType}
      roomPassword={config.roomPassword}
      eventId={eventId}
      eventType={eventType}
      initialRoomStatus={initialRoomStatus}
      scheduledDate={scheduledDate}
      durationMinutes={durationMinutes}
      onGoLive={onGoLive}
      onClose={onClose || (() => {})}
      onEndMeeting={onEndMeeting}
      config={{
        startWithAudioMuted: config.startWithAudioMuted ?? true,
        startWithVideoMuted: config.startWithVideoMuted ?? true,
        enableChat: config.enableChat ?? true,
        enableScreenShare: config.enableScreenShare ?? true,
      }}
    />
  );
};

export default MeetingRoomWrapper;
