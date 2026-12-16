import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  MessageSquare,
  PhoneOff,
  LogOut,
  Presentation,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Focus,
  LayoutGrid,
  Rows3,
  Upload,
} from "lucide-react";

import { useState } from "react";
import { Droplets } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CameraBackgroundPicker } from "./CameraBackgroundPicker";
import type { CameraBackgroundState } from "@/hooks/useCameraBackground";

export type VideoLayoutMode = "spotlight" | "grid" | "stack";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";

interface VideoControlsProps {
  isMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing: boolean;
  isChatOpen: boolean;
  isHost: boolean;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  /** "Tło kamery" for the person at these controls. */
  cameraBackground?: CameraBackgroundState;
  onToggleScreenShare: () => void;
  onToggleChat: () => void;
  onLeave: () => void;
  onEndMeeting?: () => void;
  className?: string;
  supportsScreenShare?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  chatUnreadCount?: number;
  // Layout mode
  layoutMode?: VideoLayoutMode;
  onCycleLayout?: () => void;
  // Slide controls (broadcast mode)
  showSlideControls?: boolean;
  isShowingSlides?: boolean;
  onToggleSlides?: () => void;
  currentSlide?: number;
  totalSlides?: number;
  onPrevSlide?: () => void;
  onNextSlide?: () => void;
  onOpenSlideManager?: () => void;
  onTogglePIP?: () => void;
  // Video quality (host only)
  currentQuality?: "720p" | "1080p";
  onToggleQuality?: () => void;
  // Go Live button (preparation mode, host only)
  isPreparationMode?: boolean;
  onGoLive?: () => void;
}

export const VideoControls = ({
  isMuted,
  isVideoOff,
  isScreenSharing,
  isChatOpen,
  isHost,
  onToggleMute,
  onToggleVideo,
  cameraBackground,
  onToggleScreenShare,
  onToggleChat,
  onLeave,
  onEndMeeting,
  className,
  supportsScreenShare = true,
  isFullscreen = false,
  onToggleFullscreen,
  chatUnreadCount = 0,
  layoutMode,
  onCycleLayout,
  showSlideControls = false,
  isShowingSlides = false,
  onToggleSlides,
  currentSlide = 0,
  totalSlides = 0,
  onPrevSlide,
  onNextSlide,
  onOpenSlideManager,
  onTogglePIP,
  currentQuality,
  onToggleQuality,
  isPreparationMode,
  onGoLive,
}: VideoControlsProps) => {
  const { t } = useTranslation();
  const [cameraBackgroundOpen, setCameraBackgroundOpen] = useState(false);

  const showScreenShare = supportsScreenShare;

  const layoutIcon = layoutMode === "grid" ? LayoutGrid : layoutMode === "stack" ? Rows3 : Focus;
  const layoutLabel = layoutMode === "grid"
    ? t("videoRoom.layoutGrid", "Widok kafelków")
    : layoutMode === "stack"
      ? t("videoRoom.layoutStack", "Widok listy")
      : t("videoRoom.layoutSpotlight", "Widok główny mówcy");

  // Base button style for dark ClickMeeting theme
  const controlBtn = "rounded-full w-10 h-10 sm:w-12 sm:h-12 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 shadow-lg transition-all duration-200 hover:scale-105";
  const activeBgBtn = "rounded-full w-10 h-10 sm:w-12 sm:h-12 bg-sky-600 hover:bg-sky-700 text-white border-0 shadow-lg transition-all duration-200 hover:scale-105";
  const activeBtn = "rounded-full w-10 h-10 sm:w-12 sm:h-12 bg-red-600 hover:bg-red-700 text-white border-0 shadow-lg transition-all duration-200 hover:scale-105";

  return (
    <TooltipProvider>
      <div
        className={cn(
          "flex items-center justify-center gap-1 sm:gap-2 p-2 sm:p-4 bg-gradient-to-t from-slate-900 via-slate-800/95 to-slate-800/90 backdrop-blur-sm border-t border-slate-700/50 shadow-2xl",
          "pb-safe video-controls-bar",
          className
        )}
      >
        {/* Microphone toggle */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleMute}
              className={isMuted ? activeBtn : controlBtn}
            >
              {isMuted ? (
              <MicOff className="w-4 h-4 sm:w-6 sm:h-6" />
              ) : (
                <Mic className="w-4 h-4 sm:w-6 sm:h-6" />
              )}
              <span className="eq-lbl">Mikrofon</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isMuted ? t("videoRoom.unmute", "Włącz mikrofon") : t("videoRoom.mute", "Wycisz mikrofon")}
          </TooltipContent>
        </Tooltip>

        {/* Camera toggle */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleVideo}
              className={isVideoOff ? activeBtn : controlBtn}
            >
              {isVideoOff ? (
              <VideoOff className="w-4 h-4 sm:w-6 sm:h-6" />
              ) : (
                <Video className="w-4 h-4 sm:w-6 sm:h-6" />
              )}
              <span className="eq-lbl">Kamera</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isVideoOff ? t("videoRoom.turnOnCamera", "Włącz kamerę") : t("videoRoom.turnOffCamera", "Wyłącz kamerę")}
          </TooltipContent>
        </Tooltip>

        {/* "Tło kamery": blur or a picture behind the person */}
        {cameraBackground && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setCameraBackgroundOpen(true)}
                  aria-label="Tło kamery"
                  data-testid="room-camera-background-button"
                  className={cameraBackground.choice.kind !== "none" ? activeBgBtn : controlBtn}
                >
                  <Droplets className="w-4 h-4 sm:w-6 sm:h-6" />
                  <span className="eq-lbl">Tło</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Tło kamery</TooltipContent>
            </Tooltip>
            <Dialog open={cameraBackgroundOpen} onOpenChange={setCameraBackgroundOpen}>
              <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
                <DialogHeader><DialogTitle>Tło kamery</DialogTitle></DialogHeader>
                <CameraBackgroundPicker state={cameraBackground} titled={false} />
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* Video quality toggle (host only) */}
        {isHost && onToggleQuality && currentQuality && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleQuality}
                className={cn(
                  controlBtn,
                  "relative !w-auto px-2 sm:px-3 text-xs font-bold tabular-nums",
                  currentQuality === "1080p" && "bg-emerald-600 hover:bg-emerald-700 border-0"
                )}
              >
                {currentQuality === "1080p" ? "FHD" : "HD"}
                <span className="eq-lbl">Jakość</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {currentQuality === "720p"
                ? t("videoRoom.switchTo1080p", "Przełącz na Full HD (1080p)")
                : t("videoRoom.switchTo720p", "Przełącz na HD (720p)")}
            </TooltipContent>
          </Tooltip>
        )}

        {/* Screen share toggle */}
        {showScreenShare && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleScreenShare}
                className={isScreenSharing ? "rounded-full w-10 h-10 sm:w-12 sm:h-12 bg-emerald-600 hover:bg-emerald-700 text-white border-0" : controlBtn}
              >
                {isScreenSharing ? (
                <MonitorOff className="w-4 h-4 sm:w-6 sm:h-6" />
                ) : (
                  <MonitorUp className="w-4 h-4 sm:w-6 sm:h-6" />
                )}
                <span className="eq-lbl">Ekran</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isScreenSharing
                ? t("videoRoom.stopSharing", "Zatrzymaj udostępnianie")
                : t("videoRoom.shareScreen", "Udostępnij ekran")}
            </TooltipContent>
          </Tooltip>
        )}

        {/* Layout mode toggle */}
        {layoutMode && onCycleLayout && (
          <>
            <div className="w-px h-8 bg-gradient-to-b from-slate-500/50 via-slate-600 to-slate-500/50 mx-1" />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onCycleLayout}
                  className={controlBtn}
                >
                  {(() => {
                    const Icon = layoutIcon;
                    return <Icon className="w-4 h-4 sm:w-5 sm:h-5" />;
                  })()}
                  <span className="eq-lbl">Układ</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {layoutLabel} — {t("videoRoom.switchLayout", "Zmień układ")}
              </TooltipContent>
            </Tooltip>
          </>
        )}

        {/* Slide controls - only for host in broadcast mode */}
        {showSlideControls && (
          <>
            <div className="w-px h-8 bg-gradient-to-b from-slate-500/50 via-slate-600 to-slate-500/50 mx-1" />

            {isShowingSlides && totalSlides > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onPrevSlide}
                    disabled={currentSlide === 0}
                    className="rounded-full w-10 h-10 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {t("videoRoom.prevSlide", "Poprzedni slajd")}
                </TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    if (totalSlides === 0 && onOpenSlideManager) {
                      onOpenSlideManager();
                    } else {
                      onToggleSlides?.();
                    }
                  }}
                  className={isShowingSlides ? "rounded-full w-10 h-10 sm:w-12 sm:h-12 bg-emerald-600 hover:bg-emerald-700 text-white border-0" : controlBtn}
                >
                  <Presentation className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="eq-lbl">Prezentuj</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {isShowingSlides
                  ? t("videoRoom.hideSlides", "Ukryj slajdy")
                  : t("videoRoom.showSlides", "Pokaż slajdy")}
              </TooltipContent>
            </Tooltip>

            {isShowingSlides && totalSlides > 0 && (
              <span className="text-sm text-slate-400 min-w-[50px] text-center">
                {currentSlide + 1}/{totalSlides}
              </span>
            )}

            {isShowingSlides && totalSlides > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onNextSlide}
                    disabled={currentSlide === totalSlides - 1}
                    className="rounded-full w-10 h-10 bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 disabled:opacity-40"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {t("videoRoom.nextSlide", "Następny slajd")}
                </TooltipContent>
              </Tooltip>
            )}

            {/* Manage slides button — visible when slides are active */}
            {isShowingSlides && totalSlides > 0 && onOpenSlideManager && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onOpenSlideManager}
                    className={controlBtn}
                  >
                    <Upload className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="eq-lbl">Pliki</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {t("videoRoom.manageSlides", "Zarządzaj slajdami")}
                </TooltipContent>
              </Tooltip>
            )}
          </>
        )}

        {/* PIP toggle */}
        {onTogglePIP && document.pictureInPictureEnabled && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onTogglePIP}
                className={controlBtn}
              >
                <PictureInPicture2 className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="eq-lbl">Okienko</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {t("videoRoom.pip", "Obraz w obrazie")}
            </TooltipContent>
          </Tooltip>
        )}

        {/* Fullscreen toggle */}
        {onToggleFullscreen && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleFullscreen}
                className={controlBtn}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <Maximize2 className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
                <span className="eq-lbl">Pełny ekran</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isFullscreen
                ? t("videoRoom.exitFullscreen", "Wyjdź z pełnego ekranu")
                : t("videoRoom.enterFullscreen", "Pełny ekran")}
            </TooltipContent>
          </Tooltip>
        )}

        {/* Chat toggle - only on mobile (desktop has persistent chat) */}
        <div className="md:hidden">
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onToggleChat}
                  className={isChatOpen ? "rounded-full w-10 h-10 sm:w-12 sm:h-12 bg-emerald-600 hover:bg-emerald-700 text-white border-0" : controlBtn}
                >
                  <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" />
                </Button>
                {chatUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 pointer-events-none">
                    {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                  </span>
                )}
              </div>
            </TooltipTrigger>
            <TooltipContent>
              {isChatOpen ? t("videoRoom.closeChat", "Zamknij czat") : t("videoRoom.openChat", "Otwórz czat")}
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Go Live button (preparation mode, host only) */}
        {isPreparationMode && isHost && onGoLive && (
          <>
            <div className="w-px h-8 bg-gradient-to-b from-slate-500/50 via-slate-600 to-slate-500/50 mx-1 sm:mx-2" />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  onClick={onGoLive}
                  className="rounded-full px-4 sm:px-6 bg-emerald-600 hover:bg-emerald-700 text-white border-0 font-bold text-sm sm:text-base animate-pulse eq-golive"
                >
                  <span className="mr-1.5">●</span>
                  {t("videoRoom.startBroadcast", "Rozpocznij")}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {t("videoRoom.goLiveTooltip", "Rozpocznij transmisję — uczestnicy dołączą automatycznie")}
              </TooltipContent>
            </Tooltip>
          </>
        )}

        {/* Divider */}
        <div className="w-px h-8 bg-gradient-to-b from-slate-500/50 via-slate-600 to-slate-500/50 mx-1 sm:mx-2 eq-sep-end" />

        {/* Leave button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={onLeave}
              className="rounded-full w-10 h-10 sm:w-12 sm:h-12 bg-red-600 hover:bg-red-700 text-white border-0 eq-leave"
            >
              <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="eq-lbl">Opuść</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t("videoRoom.leaveRoom", "Opuść pokój")}
          </TooltipContent>
        </Tooltip>

        {/* End meeting button (host only) */}
        {isHost && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                onClick={onEndMeeting || (() => console.warn("[VideoControls] onEndMeeting not defined"))}
                className="rounded-full px-3 sm:px-4 bg-red-600 hover:bg-red-700 text-white border-0 eq-end"
              >
                <PhoneOff className="w-4 h-4 sm:w-5 sm:h-5 mr-1 sm:mr-2" />
                <span className="hidden sm:inline">{t("videoRoom.endMeeting", "Zakończ")}</span>
                <span className="sm:hidden">{t("videoRoom.end", "Koniec")}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {t("videoRoom.endMeetingTooltip", "Zakończ spotkanie dla wszystkich")}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </TooltipProvider>
  );
};
