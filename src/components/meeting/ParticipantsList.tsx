import { X, Crown, Mic, MicOff, Video, VideoOff, MoreVertical, Settings, UserMinus, MessageSquareOff, MessageSquare, Star, StarOff, Download, Lock, UserCog, UserX, Hand } from "lucide-react";
import { raisedHandsFirst } from "@/lib/roomInteractions";
import type { RoomHostSettings } from "@/lib/roomMode";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { MiniVideoAvatar } from "./MiniVideoAvatar";
import type { RoomParticipant } from "@/hooks/useRoomSignaling";
import { useStudioLook } from "./StudioEntry";

interface LocalUser {
  displayName: string;
  avatarUrl?: string;
  isMuted: boolean;
  isVideoOff: boolean;
  isHost: boolean;
  handRaised?: boolean;
}

interface ParticipantsListProps {
  participants: RoomParticipant[];
  localUser: LocalUser;
  hostUserId?: string;
  onClose: () => void;
  className?: string;
  remoteStreams?: Map<string, MediaStream>;
  localStream?: MediaStream | null;
  useInitialsOnly?: boolean;
  hideLocalUser?: boolean;
  hideMediaIcons?: boolean;
  /** Host / moderator actions (mute, kick, chat block, promote to speaker). */
  canModerate?: boolean;
  /** Partner who is not the host (Tryb Edu): only mute and voice, no chat block or removal. */
  voiceOnly?: boolean;
  /** Host: mute every participant with one click. */
  onMuteAll?: () => void;
  /** Host in a webinar: whether participants see the list and count; undefined hides the switch. */
  visibleToParticipants?: boolean;
  onToggleVisibleToParticipants?: (value: boolean) => void;
  /** Host: count switch, microphone and camera locks, cameras off for all, attendance list. */
  hostSettings?: RoomHostSettings;
  /** People holding the co-host role (shown with a mark to everyone who sees the list). */
  cohostIds?: string[];
}

interface ParticipantModerationMenuProps {
  participant: RoomParticipant;
  voiceOnly?: boolean;
  hideMediaIcons?: boolean;
  hostSettings?: RoomHostSettings;
  triggerClassName?: string;
}

/** The same person actions in the people list and on a camera tile. */
export const ParticipantModerationMenu = ({
  participant: p,
  voiceOnly,
  hideMediaIcons,
  hostSettings,
  triggerClassName,
}: ParticipantModerationMenuProps) => {
  const { t } = useTranslation();
  const studio = useStudioLook();

  const moderate = async (patch: Record<string, boolean>, successMessage: string) => {
    const { error } = await supabase
      .from("video_room_participants")
      .update(patch)
      .eq("id", p.id);

    if (error) {
      console.error("Moderation failed:", error);
      toast.error(t("videoRoom.moderationError", "Nie udało się wykonać akcji"));
      return;
    }
    toast.success(successMessage);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Opcje osoby: ${p.display_name}`}
          className={triggerClassName ?? "rounded-full p-1.5 hover:bg-slate-700/60 transition-colors flex-shrink-0"}
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("z-[60] w-60", studio && "eq-studio eq-room-menu")}>
        {p.hand_raised && (
          <DropdownMenuItem onClick={() => moderate({ hand_raised: false }, "Opuszczono zgłoszoną rękę")}>
            <Hand className="w-4 h-4 mr-2" /> Opuść zgłoszoną rękę
          </DropdownMenuItem>
        )}
        {!p.is_muted && (
          <DropdownMenuItem onClick={() => moderate({ is_muted: true }, t("videoRoom.participantMuted", "Wyciszono uczestnika"))}>
            <MicOff className="w-4 h-4 mr-2" />
            {t("videoRoom.muteParticipant", "Wycisz")}
          </DropdownMenuItem>
        )}
        {!voiceOnly && !hideMediaIcons && !p.is_video_off && (
          <DropdownMenuItem onClick={() => moderate({ is_video_off: true }, "Wyłączono kamerę uczestnika")}>
            <VideoOff className="w-4 h-4 mr-2" />
            Wyłącz kamerę
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => moderate(
            p.is_speaker ? { is_speaker: false, is_muted: true, hand_raised: false } : { is_speaker: true, hand_raised: false },
            p.is_speaker ? t("videoRoom.speakerRevoked", "Odebrano głos") : t("videoRoom.speakerGranted", "Nadano głos")
          )}
        >
          {p.is_speaker ? <StarOff className="w-4 h-4 mr-2" /> : <Star className="w-4 h-4 mr-2" />}
          {p.is_speaker ? t("videoRoom.revokeSpeaker", "Odbierz głos") : t("videoRoom.grantSpeaker", "Nadaj głos")}
        </DropdownMenuItem>
        {hostSettings?.onSetCohost && (() => {
          const isCo = !!hostSettings.cohostIds?.includes(p.user_id);
          return (
            <DropdownMenuItem onClick={() => hostSettings.onSetCohost?.(p.user_id, !isCo)}>
              {isCo ? <UserX className="w-4 h-4 mr-2" /> : <UserCog className="w-4 h-4 mr-2" />}
              {isCo ? "Odbierz rolę współprowadzącego" : "Ustaw jako współprowadzącego"}
            </DropdownMenuItem>
          );
        })()}
        {!voiceOnly && (
          <>
            <DropdownMenuItem
              onClick={() => moderate(
                { chat_muted: !p.chat_muted },
                p.chat_muted ? t("videoRoom.chatUnblocked", "Odblokowano czat") : t("videoRoom.chatBlocked", "Zablokowano czat")
              )}
            >
              {p.chat_muted ? <MessageSquare className="w-4 h-4 mr-2" /> : <MessageSquareOff className="w-4 h-4 mr-2" />}
              {p.chat_muted ? t("videoRoom.unblockChat", "Odblokuj czat") : t("videoRoom.blockChat", "Zablokuj czat")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-red-500 focus:text-red-500"
              onClick={() => moderate({ is_kicked: true }, t("videoRoom.participantKicked", "Usunięto uczestnika"))}
            >
              <UserMinus className="w-4 h-4 mr-2" />
              {t("videoRoom.kickParticipant", "Usuń z pokoju")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const ParticipantRow = ({
  name,
  avatarUrl,
  isMuted,
  isVideoOff,
  isHost,
  isCohost,
  isSelf,
  handRaised,
  stream,
  isLocal,
  useInitialsOnly,
  hideMediaIcons,
  actions,
  t,
}: {
  isCohost?: boolean;
  name: string;
  avatarUrl?: string | null;
  isMuted: boolean;
  isVideoOff: boolean;
  isHost: boolean;
  isSelf: boolean;
  handRaised?: boolean;
  stream: MediaStream | null;
  isLocal: boolean;
  useInitialsOnly?: boolean;
  hideMediaIcons?: boolean;
  actions?: React.ReactNode;
  t: any;
}) => (
  <div className="flex items-center gap-3 px-4 py-2.5 eq-person-row">
    <MiniVideoAvatar
      stream={stream}
      displayName={name}
      avatarUrl={avatarUrl}
      isVideoOff={isVideoOff}
      isLocal={isLocal}
    />

    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="text-white text-sm font-medium truncate">
          {useInitialsOnly
            ? isSelf
              ? `${name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() || "").join("")} (${t("videoRoom.you", "Ty")})`
              : name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() || "").join("") || "?"
            : isSelf ? `${name} (${t("videoRoom.you", "Ty")})` : name}
        </span>
        {handRaised && (
          <span className="eq-raised-hand" title="Zgłaszony głos" aria-label="Zgłaszony głos">
            <Hand className="h-4 w-4" />
          </span>
        )}
        {isHost && (
          <Badge
            variant="secondary"
            className="gap-0.5 text-[10px] px-1.5 py-0 bg-emerald-600/20 text-emerald-400 border-emerald-600/40"
          >
            <Crown className="w-3 h-3" />
          </Badge>
        )}
        {isCohost && !isHost && (
          <Badge
            variant="secondary"
            data-testid="room-cohost-mark"
            className="text-[10px] px-1.5 py-0 bg-sky-600/20 text-sky-300 border-sky-600/40 whitespace-nowrap"
          >
            Współprowadzący
          </Badge>
        )}
      </div>
    </div>

    {!hideMediaIcons && (
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {isMuted ? (
          <MicOff className="w-4 h-4 text-red-400" />
        ) : (
          <Mic className="w-4 h-4 text-emerald-400" />
        )}
        {isVideoOff ? (
          <VideoOff className="w-4 h-4 text-red-400" />
        ) : (
          <Video className="w-4 h-4 text-emerald-400" />
        )}
      </div>
    )}

    {actions}
  </div>
);

export const ParticipantsList = ({
  participants,
  localUser,
  hostUserId,
  onClose,
  className,
  remoteStreams,
  localStream,
  useInitialsOnly,
  hideLocalUser,
  hideMediaIcons,
  canModerate,
  voiceOnly,
  onMuteAll,
  visibleToParticipants,
  onToggleVisibleToParticipants,
  hostSettings,
  cohostIds,
}: ParticipantsListProps) => {
  const { t } = useTranslation();
  const total = participants.length + (hideLocalUser ? 0 : 1);

  return (
    <div
      className={cn(
        "flex flex-col bg-slate-900/95 backdrop-blur-sm text-white eq-people",
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
        <h3 className="font-semibold text-sm text-white">
          {t("videoRoom.participants", "Uczestnicy")} ({total})
        </h3>
        <div className="flex items-center gap-1">
          {canModerate && (onMuteAll || onToggleVisibleToParticipants || hostSettings) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded-full p-1.5 hover:bg-slate-700/60 transition-colors" aria-label="Ustawienia listy uczestników">
                  <Settings className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="z-[60] w-72" data-testid="room-people-settings">
                {onToggleVisibleToParticipants && (
                  <DropdownMenuCheckboxItem
                    checked={!!visibleToParticipants}
                    onCheckedChange={(v) => onToggleVisibleToParticipants(!!v)}
                    onSelect={(e) => e.preventDefault()}
                  >
                    Pokaż uczestnikom listę osób
                  </DropdownMenuCheckboxItem>
                )}
                {hostSettings?.showCountSwitch && (
                  <DropdownMenuCheckboxItem
                    checked={hostSettings.countVisible}
                    onCheckedChange={(v) => hostSettings.onChange("count_visible", !!v)}
                    onSelect={(e) => e.preventDefault()}
                  >
                    Pokaż uczestnikom liczbę osób
                  </DropdownMenuCheckboxItem>
                )}
                {hostSettings && (
                  <>
                    <DropdownMenuCheckboxItem
                      checked={hostSettings.micsLocked}
                      onCheckedChange={(v) => hostSettings.onChange("mics_locked", !!v)}
                      onSelect={(e) => e.preventDefault()}
                    >
                      Zablokuj mikrofony uczestników
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem
                      checked={hostSettings.camerasLocked}
                      onCheckedChange={(v) => hostSettings.onChange("cameras_locked", !!v)}
                      onSelect={(e) => e.preventDefault()}
                    >
                      Zablokuj kamery uczestników
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                {onMuteAll && (
                  <DropdownMenuItem onClick={onMuteAll}>
                    <MicOff className="w-4 h-4 mr-2" />
                    Wycisz wszystkich
                  </DropdownMenuItem>
                )}
                {hostSettings && (
                  <>
                    <DropdownMenuItem onClick={hostSettings.onCamerasOffAll}>
                      <VideoOff className="w-4 h-4 mr-2" />
                      Wyłącz kamery wszystkim
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={hostSettings.onDownloadAttendance}>
                      <Download className="w-4 h-4 mr-2" />
                      Pobierz listę obecności
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <button
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-slate-700/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* List */}
      <ScrollArea className="flex-1">
        {/* Local user always first (unless hidden) */}
        {!hideLocalUser && (
          <ParticipantRow
            name={localUser.displayName}
            avatarUrl={localUser.avatarUrl}
            isMuted={localUser.isMuted}
            isVideoOff={localUser.isVideoOff}
            isHost={localUser.isHost}
            isSelf
            handRaised={localUser.handRaised}
            stream={localStream || null}
            isLocal
            useInitialsOnly={useInitialsOnly}
            hideMediaIcons={hideMediaIcons}
            t={t}
          />
        )}

        {raisedHandsFirst(participants).map((p) => (
          <ParticipantRow
            key={p.user_id}
            name={p.display_name}
            avatarUrl={p.avatar_url}
            isMuted={p.is_muted}
            isVideoOff={p.is_video_off}
            isHost={p.user_id === hostUserId}
            isCohost={!!(cohostIds ?? hostSettings?.cohostIds)?.includes(p.user_id)}
            isSelf={false}
            handRaised={!!p.hand_raised}
            stream={remoteStreams?.get(p.user_id) || null}
            isLocal={false}
            useInitialsOnly={useInitialsOnly}
            hideMediaIcons={hideMediaIcons}
            actions={
              canModerate && p.user_id !== hostUserId ? (
                <ParticipantModerationMenu
                  participant={p}
                  voiceOnly={voiceOnly}
                  hideMediaIcons={hideMediaIcons}
                  hostSettings={hostSettings}
                />
              ) : undefined
            }
            t={t}
          />
        ))}
      </ScrollArea>
    </div>
  );
};
