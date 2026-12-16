import { useState, useEffect, useRef, useCallback } from "react";
import { format } from "date-fns";
import { ChevronUp, Loader2, MessageCircle, MoreVertical, Pin, Send, Smile, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { RoomQuestions } from "./RoomQuestions";
import { mayUse, signedName } from "@/lib/roomExtras";
import { useStudioLook } from "./StudioEntry";

const EMOJI_LIST = [
  "😀", "😂", "😍", "🥰", "😎", "🤔", "😮", "😢",
  "👍", "👎", "👏", "🙌", "🔥", "❤️", "💯", "✅",
  "🎉", "🙏", "💪", "👀", "😅", "🤝", "⭐", "🚀",
];

interface RoomMessage {
  id: string;
  room_id: string;
  user_id: string;
  content: string;
  created_at: string;
  pinned_at?: string | null;
  author_name?: string | null;
}

interface RoomParticipantBasic {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  chat_muted?: boolean | null;
}

interface RoomChatProps {
  roomId: string;
  userId: string;
  displayName: string;
  avatarUrl?: string;
  hostUserId?: string;
  isOpen: boolean;
  onClose: () => void;
  className?: string;
  hideCloseButton?: boolean;
  overlay?: boolean;
  isHostUser?: boolean;
  canModerate?: boolean;
  fullNames?: boolean;
  roomParticipants?: RoomParticipantBasic[];
  onOpenParticipants?: () => void;
  raisedHandsCount?: number;
  /** Host switched the chat / questions off for participants (never for whoever runs the room). */
  chatOff?: boolean;
  questionsOff?: boolean;
  /** Host allows full signatures; signName = this person signs new messages with the full name. */
  chatNames?: boolean;
  signName?: boolean;
}

const messageTime = (message: RoomMessage) => new Date(message.created_at).getTime();
const mergeMessage = (messages: RoomMessage[], incoming: RoomMessage) => {
  const exists = messages.some((message) => message.id === incoming.id);
  const next = exists
    ? messages.map((message) => message.id === incoming.id ? { ...message, ...incoming } : message)
    : [...messages, incoming];
  return next.sort((a, b) => messageTime(a) - messageTime(b));
};

export const RoomChat = ({
  roomId,
  userId,
  displayName,
  avatarUrl,
  hostUserId,
  isOpen,
  onClose,
  className,
  hideCloseButton = false,
  overlay = false,
  isHostUser = false,
  canModerate: canModerateProp = false,
  fullNames = false,
  roomParticipants = [],
  onOpenParticipants,
  raisedHandsCount = 0,
  chatOff = false,
  questionsOff = false,
  chatNames = false,
  signName = false,
}: RoomChatProps) => {
  const MESSAGES_LIMIT = 200;
  const { t } = useTranslation();
  const studio = useStudioLook();
  const canModerate = isHostUser || canModerateProp;
  const [tab, setTab] = useState<"chat" | "questions">("chat");
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [pinnedMessage, setPinnedMessage] = useState<RoomMessage | null>(null);
  const [unansweredCount, setUnansweredCount] = useState(0);
  const [newMessage, setNewMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [oldestTimestamp, setOldestTimestamp] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const [userProfiles, setUserProfiles] = useState<Map<string, { email: string; avatar_url: string | null }>>(new Map());
  const userProfilesRef = useRef<Map<string, { email: string; avatar_url: string | null }>>(new Map());

  const handleUnansweredChange = useCallback((count: number) => setUnansweredCount(count), []);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      if (!chatContainerRef.current) return;
      const keyboardOffset = window.innerHeight - (vv.height + vv.offsetTop);
      chatContainerRef.current.style.paddingBottom = `${Math.max(0, keyboardOffset)}px`;
    };
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  const loadProfiles = useCallback(async (userIds: string[]) => {
    const missing = [...new Set(userIds)].filter((id) => !userProfilesRef.current.has(id));
    if (missing.length === 0) return;
    const { data: profiles } = await supabase
      .from("profiles")
      .select("user_id, display_name, avatar_url")
      .in("user_id", missing);
    if (!profiles) return;
    setUserProfiles((previous) => {
      const next = new Map(previous);
      profiles.forEach((profile) => next.set(profile.user_id, {
        email: profile.display_name || "",
        avatar_url: profile.avatar_url,
      }));
      userProfilesRef.current = next;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isOpen || !roomId) return;
    const fetchMessages = async () => {
      const [{ data, error }, { data: pinned }] = await Promise.all([
        supabase.from("video_room_messages").select("*")
          .eq("room_id", roomId).order("created_at", { ascending: false }).limit(MESSAGES_LIMIT),
        supabase.from("video_room_messages").select("*")
          .eq("room_id", roomId).not("pinned_at", "is", null).limit(1).maybeSingle(),
      ]);
      if (!error && data) {
        const sorted = [...data].reverse() as RoomMessage[];
        setMessages(sorted);
        setHasMore(data.length === MESSAGES_LIMIT);
        setOldestTimestamp(sorted[0]?.created_at || null);
        void loadProfiles(sorted.map((message) => message.user_id));
      }
      setPinnedMessage((pinned as RoomMessage | null) || null);
    };
    void fetchMessages();
  }, [isOpen, roomId, loadProfiles]);

  useEffect(() => {
    if (!isOpen || !roomId) return;
    const channel = supabase
      .channel(`room_chat:${roomId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "video_room_messages", filter: `room_id=eq.${roomId}`,
      }, (payload) => {
        const incoming = payload.new as RoomMessage;
        setMessages((previous) => mergeMessage(previous, incoming));
        void loadProfiles([incoming.user_id]);
      })
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "video_room_messages", filter: `room_id=eq.${roomId}`,
      }, (payload) => {
        const incoming = payload.new as RoomMessage;
        setMessages((previous) => mergeMessage(previous, incoming));
        setPinnedMessage((current) => {
          if (incoming.pinned_at) return incoming;
          return current?.id === incoming.id ? null : current;
        });
      })
      .on("postgres_changes", {
        event: "DELETE", schema: "public", table: "video_room_messages", filter: `room_id=eq.${roomId}`,
      }, (payload) => {
        const old = payload.old as Partial<RoomMessage>;
        if (old.id) {
          setMessages((previous) => previous.filter((message) => message.id !== old.id));
          setPinnedMessage((current) => current?.id === old.id ? null : current);
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [isOpen, roomId, loadProfiles]);

  useEffect(() => {
    if (tab === "chat" && scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages, tab]);

  const loadOlderMessages = useCallback(async () => {
    if (!oldestTimestamp || !hasMore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const { data } = await supabase.from("video_room_messages").select("*")
        .eq("room_id", roomId).lt("created_at", oldestTimestamp)
        .order("created_at", { ascending: false }).limit(MESSAGES_LIMIT);
      if (data) {
        const older = [...data].reverse() as RoomMessage[];
        setMessages((previous) => [...older, ...previous]);
        setHasMore(data.length === MESSAGES_LIMIT);
        if (older.length > 0) setOldestTimestamp(older[0].created_at);
        void loadProfiles(older.map((message) => message.user_id));
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [oldestTimestamp, hasMore, loadingOlder, roomId, loadProfiles]);

  const chatClosed = !mayUse(!chatOff, canModerate);
  const isChatMuted = chatClosed || roomParticipants.find((participant) => participant.user_id === userId)?.chat_muted === true;

  const deleteMessage = useCallback(async (messageId: string) => {
    const { error } = await supabase.from("video_room_messages").delete().eq("id", messageId);
    if (error) {
      toast.error("Nie udało się usunąć wiadomości.");
      return;
    }
    setMessages((previous) => previous.filter((message) => message.id !== messageId));
    setPinnedMessage((current) => current?.id === messageId ? null : current);
  }, []);

  const pinMessage = useCallback(async (message: RoomMessage, pin: boolean) => {
    const { error } = await supabase.rpc("set_room_message_pin", {
      p_room_id: roomId,
      p_message_id: message.id,
      p_pin: pin,
    });
    if (error) {
      toast.error("Nie udało się zmienić przypięcia.");
      return;
    }
    setPinnedMessage(pin ? { ...message, pinned_at: new Date().toISOString() } : null);
    setMessages((previous) => previous.map((item) => item.room_id === roomId
      ? { ...item, pinned_at: pin && item.id === message.id ? new Date().toISOString() : null }
      : item));
  }, [roomId]);

  const sendMessage = useCallback(async () => {
    if (!newMessage.trim() || isSending || isChatMuted) return;
    setIsSending(true);
    try {
      const { error } = await supabase.from("video_room_messages").insert({
        room_id: roomId,
        user_id: userId,
        content: newMessage.trim(),
        ...(chatNames && signName ? { show_name: true } : {}),
      });
      if (error) toast.error("Nie udało się wysłać wiadomości.");
      else setNewMessage("");
    } catch {
      toast.error("Nie udało się wysłać wiadomości.");
    } finally {
      setIsSending(false);
    }
  }, [newMessage, isSending, roomId, userId, isChatMuted, chatNames, signName]);

  if (!isOpen) return null;

  return (
    <div
      ref={chatContainerRef}
      className={cn(
        "eq-room-chat flex h-full flex-col",
        overlay ? "bg-transparent" : "bg-slate-900",
        "keyboard-avoiding",
        className,
      )}
    >
      {!overlay && (
        <div className="flex justify-center pb-1 pt-2 md:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-600" />
        </div>
      )}

      <div className="eq-room-chat-head">
        <div className="eq-room-tabs" role="tablist" aria-label="Rozmowa w pokoju">
          <button type="button" role="tab" aria-selected={tab === "chat"} className={cn(tab === "chat" && "active")} onClick={() => setTab("chat")}>
            <MessageCircle className="h-4 w-4" />
            {t("videoRoom.chat", "Czat")}
            <span>{messages.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "questions"} className={cn(tab === "questions" && "active")} onClick={() => setTab("questions")}>
            Pytania
            {unansweredCount > 0 && <b>{unansweredCount}</b>}
          </button>
          {onOpenParticipants && (
            <button type="button" onClick={onOpenParticipants}>
              <Users className="h-4 w-4" /> Osoby
              {raisedHandsCount > 0 && <b className="eq-hand-count">{raisedHandsCount}</b>}
            </button>
          )}
        </div>
        {!hideCloseButton && (
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Zamknij czat" className="eq-chat-close">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <div className={cn("min-h-0 flex-1 flex-col", tab === "chat" ? "flex" : "hidden")}>
        {pinnedMessage && (
          <div className="eq-pinned-message">
            <Pin className="h-4 w-4" />
            <span>{pinnedMessage.content}</span>
            {canModerate && (
              <button type="button" aria-label="Odepnij wiadomość" onClick={() => void pinMessage(pinnedMessage, false)}>
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        <div className="flex-1 overflow-y-auto p-3" ref={scrollAreaRef}>
          <div className="flex min-h-full flex-col space-y-3">
            {hasMore && (
              <button
                onClick={loadOlderMessages}
                disabled={loadingOlder}
                className="eq-load-older self-center"
              >
                {loadingOlder ? <Loader2 className="h-3 w-3 animate-spin" /> : <ChevronUp className="h-3 w-3" />}
                {t("videoRoom.loadEarlierMessages", "Załaduj wcześniejsze")}
              </button>
            )}
            <div className="flex-1" />
            {messages.map((message) => {
              const isOwnMessage = message.user_id === userId;
              const profile = userProfiles.get(message.user_id);
              const participantInfo = roomParticipants.find((participant) => participant.user_id === message.user_id);
              const senderName = isOwnMessage
                ? displayName
                : ((isHostUser || fullNames) && participantInfo?.display_name)
                  ? participantInfo.display_name
                  : (profile?.email || "Gość");
              const senderAvatar = isOwnMessage ? avatarUrl : profile?.avatar_url;
              const initials = senderName.split(/[\s@._-]+/).filter(Boolean).slice(0, 2)
                .map((part) => part[0]?.toUpperCase() || "").join("") || "??";
              return (
                <div key={message.id} className="eq-chat-message flex items-start gap-2">
                  <Avatar className="mt-0.5 h-7 w-7 flex-shrink-0">
                    <AvatarImage src={senderAvatar || undefined} />
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>
                  <div className="flex min-w-0 max-w-[calc(100%-40px)] flex-col">
                    <div className="flex items-baseline gap-2">
                      <span className="eq-chat-author">
                        {message.user_id === hostUserId
                          ? t("videoRoom.host", "Prowadzący")
                          : (isHostUser || (fullNames && !!participantInfo?.display_name)) ? senderName : (signedName(message.author_name, chatNames) ?? initials)}
                      </span>
                      <time>{format(new Date(message.created_at), "HH:mm")}</time>
                      {message.pinned_at && <Pin className="h-3 w-3" aria-label="Przypięta" />}
                    </div>
                    <div className={cn("eq-chat-bubble", isOwnMessage ? "own" : "other")}>
                      {message.content}
                    </div>
                  </div>
                  {canModerate && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className="eq-message-menu" aria-label="Opcje wiadomości">
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className={cn("z-[70] w-52", studio && "eq-studio eq-room-menu")}>
                        <DropdownMenuItem onClick={() => void pinMessage(message, !message.pinned_at)}>
                          <Pin className="mr-2 h-4 w-4" />
                          {message.pinned_at ? "Odepnij wiadomość" : "Przypnij wiadomość"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void deleteMessage(message.id)}>
                          <Trash2 className="mr-2 h-4 w-4" /> Usuń wiadomość
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              );
            })}
            {messages.length === 0 && <p className="eq-chat-empty">{t("videoRoom.noMessages", "Brak wiadomości")}</p>}
          </div>
        </div>
        <div className="eq-chat-compose p-2 pb-safe">
          <input
            type="text"
            value={newMessage}
            onChange={(event) => setNewMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={chatClosed
              ? "Prowadzący wyłączył czat"
              : isChatMuted
              ? t("videoRoom.chatMutedPlaceholder", "Czat zablokowany przez prowadzącego")
              : t("videoRoom.typeMessage", "Wiadomość...")}
            disabled={isSending || isChatMuted}
            className="video-room-input"
          />
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className="eq-emoji-button" aria-label="Dodaj emoji">
                <Smile className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="end" className={cn("w-auto p-2", studio && "eq-studio eq-room-menu")}>
              <div className="grid grid-cols-8 gap-1">
                {EMOJI_LIST.map((emoji) => (
                  <button key={emoji} type="button" onClick={() => setNewMessage((previous) => previous + emoji)} className="eq-emoji-choice">
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <Button size="icon" aria-label="Wyślij wiadomość" onClick={() => void sendMessage()} disabled={!newMessage.trim() || isSending || isChatMuted} className="eq-send-button">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className={cn("min-h-0 flex-1", tab === "questions" ? "block" : "hidden")}>
        <RoomQuestions
          roomId={roomId}
          userId={userId}
          displayName={displayName}
          avatarUrl={avatarUrl}
          hostUserId={hostUserId}
          canModerate={canModerate}
          fullNames={fullNames}
          participants={roomParticipants}
          isActive={tab === "questions"}
          askingOff={!mayUse(!questionsOff, canModerate)}
          onUnansweredChange={handleUnansweredChange}
        />
      </div>
    </div>
  );
};
