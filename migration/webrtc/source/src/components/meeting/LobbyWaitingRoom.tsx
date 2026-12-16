import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CountdownTimer } from "@/components/CountdownTimer";
import { Loader2, Video, LogOut, CirclePlay } from "lucide-react";
import { StudioEntryShell, StudioSoundButton, StudioWave, useStudioLook } from "./StudioEntry";
import { useLobbyConfig, type LobbyKind } from "@/hooks/useLobbyConfig";
import { LobbyRenderer } from "@/components/lobby/LobbyRenderer";
import { formatEventTime } from "@/lib/dateUtils";
import { useUserTimezone } from "@/hooks/useUserTimezone";
import { useAppUrl } from "@/hooks/useAppUrl";

interface LobbyWaitingRoomProps {
  roomId?: string;
  meetingId?: string;
  webinarId?: string;
  eventTitle: string;
  scheduledDate?: string;
  lobbyMessage?: string | null;
  lobbyVideoUrl?: string | null;
  hostAvatarUrl?: string | null;
  hostDisplayName?: string | null;
  eventThumbnailUrl?: string | null;
  onRoomLive?: () => void;
  lobbyKind?: LobbyKind;
  /** Studio look only: cover the whole screen (with a "Wyjdź" button) instead of a card inside the page. */
  fullScreen?: boolean;
  onLeave?: () => void;
}

export const LobbyWaitingRoom = ({
  roomId,
  meetingId,
  webinarId,
  eventTitle,
  scheduledDate,
  lobbyMessage,
  lobbyVideoUrl,
  hostAvatarUrl,
  hostDisplayName,
  eventThumbnailUrl,
  onRoomLive,
  lobbyKind = 'meeting',
  fullScreen = false,
  onLeave,
}: LobbyWaitingRoomProps) => {
  const studio = useStudioLook();
  const { appUrl: configuredAppUrl } = useAppUrl();
  const { t } = useTranslation();
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [discoveredRoomId, setDiscoveredRoomId] = useState<string | null>(null);
  const [isLive, setIsLive] = useState(false);
  const liveFiredRef = useRef(false);
  const [adminLogoUrl, setAdminLogoUrl] = useState<string | null>(null);
  const { data: lobbyConfig } = useLobbyConfig(lobbyKind);
  const userTimezone = useUserTimezone();

  /** Poland time first, viewer's local time in brackets when it differs. */
  const lobbyTimeLabel = (() => {
    if (!scheduledDate) return null;
    const info = formatEventTime(scheduledDate, userTimezone);
    return info.isDifferentZone
      ? `${info.primaryTime} ${info.primaryLabel} (${info.localTime} ${info.localLabel})`
      : info.primaryTime;
  })();

  const lobbyDateLabel = scheduledDate
    ? new Date(scheduledDate).toLocaleDateString('pl-PL', { timeZone: 'Europe/Warsaw' })
    : null;

  const effectiveRoomId = roomId || discoveredRoomId;

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("setting_value")
      .eq("setting_key", "PUSH_ICON_URL")
      .maybeSingle()
      .then(({ data }) => {
        if (data?.setting_value) setAdminLogoUrl(data.setting_value);
      });
  }, []);

  // Signal "host started" once: show the join button and auto-enter
  const markLive = useCallback(() => {
    if (liveFiredRef.current) return;
    liveFiredRef.current = true;
    setIsLive(true);
    setIsTransitioning(true);
    setTimeout(() => {
      setIsTransitioning(false);
      onRoomLive?.();
    }, 800);
  }, [onRoomLive]);

  // Poll room status every 5s through a safe server function — works for guests
  // without an account (they cannot read the rooms table directly).
  useEffect(() => {
    const eventKind = meetingId ? "meeting" : webinarId ? "webinar" : null;
    const eventId = meetingId || webinarId;

    const poll = async () => {
      if (eventKind && eventId) {
        const { data } = await supabase.rpc("get_event_room_status", { p_kind: eventKind, p_event_id: eventId });
        const row = Array.isArray(data) ? data[0] : data;
        if (row?.room_id) {
          setDiscoveredRoomId(row.room_id);
          if (row.status === "live") markLive();
        }
        return;
      }
      if (effectiveRoomId) {
        const { data } = await supabase
          .from("video_rooms")
          .select("status")
          .eq("id", effectiveRoomId)
          .maybeSingle();
        if (data?.status === "live") markLive();
      }
    };

    poll();
    const interval = setInterval(poll, 5000);
    return () => clearInterval(interval);
  }, [meetingId, webinarId, effectiveRoomId, markLive]);

  // Realtime subscription for room status changes (faster for signed-in users)
  useEffect(() => {
    if (!effectiveRoomId) return;

    const channel = supabase
      .channel(`lobby-room-status:${effectiveRoomId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "video_rooms",
          filter: `id=eq.${effectiveRoomId}`,
        },
        (payload: any) => {
          if (payload.new.status === "live") markLive();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [effectiveRoomId, markLive]);

  const joinNowButton = isLive && onRoomLive ? (
    <div className="flex justify-center pt-2">
      <Button size="lg" className="gap-2" onClick={() => onRoomLive()}>
        <Video className="w-5 h-5" />
        {t("lobby.joinNow", "Dołącz teraz")}
      </Button>
    </div>
  ) : null;

  const displayImage = eventThumbnailUrl || adminLogoUrl || "/icons/icon.svg";
  const fallbackLogo = adminLogoUrl || "/icons/icon.svg";

  // If admin configured custom lobby blocks, render them instead of the hardcoded layout.
  const hasCustomBackground = !!(
    lobbyConfig?.background &&
    Object.values(lobbyConfig.background).some((v) => v !== undefined && v !== null && v !== '')
  );

  const hasCustomLobby = (lobbyConfig?.blocks && lobbyConfig.blocks.length > 0) || hasCustomBackground;
  const customLobby = hasCustomLobby ? (
    <>
        <LobbyRenderer
          blocks={lobbyConfig?.blocks || []}
          background={lobbyConfig?.background}
          context={{
            eventTitle,
            scheduledDate,
            hostAvatarUrl,
            hostDisplayName,
            eventThumbnailUrl,
            fallbackLogo,
            speakerName: hostDisplayName,
            meetingDescription: lobbyMessage || null,
            meetingDate: lobbyDateLabel,
            meetingTime: lobbyTimeLabel,
            lobbyLink: typeof window !== 'undefined' ? window.location.href : null,
            meetingRoomLink: effectiveRoomId ? `${configuredAppUrl}/meeting/${effectiveRoomId}` : null,
            appUrl: configuredAppUrl,
            minutesToStart: scheduledDate ? Math.max(0, Math.round((new Date(scheduledDate).getTime() - Date.now()) / 60000)) : null,
          }}

        />
    </>
  ) : null;

  // "EQApp Studio" look: the package's wait screen; the admin's lobby blocks are not used here (owner's choice)
  if (studio) {
    const leave = fullScreen && onLeave ? (
      <button type="button" className="eq-aux" onClick={onLeave}><LogOut className="h-[18px] w-[18px]" />Wyjdź</button>
    ) : null;
    const joinNow = isLive && onRoomLive ? (
      <button type="button" className="eq-go" style={{ marginTop: 16 }} onClick={() => onRoomLive()}>
        <CirclePlay className="h-[23px] w-[23px]" /><span>{t("lobby.joinNow", "Dołącz teraz")}</span>
      </button>
    ) : null;
    return (
      <div className={`transition-opacity duration-700 ${fullScreen ? "" : "w-full"} ${isTransitioning ? "opacity-0" : "opacity-100"}`}>
        <StudioEntryShell
          inline={!fullScreen}
          kind="Poczekalnia"
          title={eventTitle}
          hostName={hostDisplayName}
          hostAvatar={hostAvatarUrl}
          actions={leave}
          logoUrl={adminLogoUrl}
          testId="lobby-studio"
        >
          <div className="eq-entry-wait" role="status">
            <StudioWave />
            <h2>Jesteś w poczekalni</h2>
            {!fullScreen && <p><b>{eventTitle}</b></p>}
            <p>{t("lobby.autoJoin", "Dołączysz automatycznie po rozpoczęciu")}.</p>
            {scheduledDate && (
              <CountdownTimer targetDate={scheduledDate} prefix={t("lobby.startsIn", "Rozpoczęcie za")} className="eq-entry-count flex items-center justify-center gap-1.5" />
            )}
            {lobbyMessage && <div className="eq-entry-note">{lobbyMessage}</div>}
            {lobbyVideoUrl && (
              <div className="aspect-video rounded-2xl overflow-hidden bg-black mt-3">
                <iframe src={lobbyVideoUrl} className="w-full h-full" allow="autoplay; encrypted-media" allowFullScreen />
              </div>
            )}
            {joinNow}
            <StudioSoundButton />
          </div>
        </StudioEntryShell>
      </div>
    );
  }

  if (customLobby) {
    return (
      <div
        className={`flex-1 flex flex-col items-center justify-center gap-4 min-h-[400px] transition-opacity duration-700 ${
          isTransitioning ? "opacity-0 scale-95" : "opacity-100"
        }`}
      >
        {customLobby}
        {joinNowButton}
      </div>
    );
  }

  return (
    <div
      className={`flex-1 flex items-center justify-center min-h-[400px] transition-opacity duration-700 ${
        isTransitioning ? "opacity-0 scale-95" : "opacity-100"
      }`}
    >
      <Card className="bg-card-elevated border-border max-w-lg w-full mx-4">
        <CardContent className="pt-8 pb-8 text-center space-y-6">
          {/* Event image with pulsing ring */}
          <div className="flex justify-center">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" style={{ animationDuration: "2s" }} />
              <Avatar className="w-20 h-20 border-2 border-primary/30 relative">
                <AvatarImage src={displayImage} alt={eventTitle} className="object-cover" />
                <AvatarFallback className="text-lg font-semibold bg-primary/10 text-primary">
                  <img src={fallbackLogo} alt="Logo" className="w-12 h-12" />
                </AvatarFallback>
              </Avatar>
            </div>
          </div>

          {/* Event title */}
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-heading">{eventTitle}</h2>
            <p className="text-muted-foreground text-sm">
              {t("lobby.hostPreparing", "Prowadzący przygotowuje spotkanie...")}
            </p>
          </div>

          {/* Countdown */}
          {scheduledDate && (
            <CountdownTimer
              targetDate={scheduledDate}
              prefix={t("lobby.startsIn", "Rozpoczęcie za")}
              className="flex items-center justify-center gap-1.5 text-sm text-primary font-medium"
            />
          )}

          {/* Custom lobby message */}
          {lobbyMessage && (
            <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground">
              {lobbyMessage}
            </div>
          )}

          {/* Optional video */}
          {lobbyVideoUrl && (
            <div className="aspect-video rounded-lg overflow-hidden bg-black">
              <iframe
                src={lobbyVideoUrl}
                className="w-full h-full"
                allow="autoplay; encrypted-media"
                allowFullScreen
              />
            </div>
          )}

          {/* Loading indicator */}
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t("lobby.autoJoin", "Dołączysz automatycznie po rozpoczęciu")}
          </div>
          {joinNowButton}
        </CardContent>
      </Card>
    </div>
  );
};
