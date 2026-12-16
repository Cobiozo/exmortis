import { useState } from "react";
import { MoreVertical } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BackgroundPicker, type BackgroundSettings } from "./BackgroundPicker";
import { CameraBackgroundPicker } from "./CameraBackgroundPicker";
import type { CameraBackgroundState } from "@/hooks/useCameraBackground";
import { CAMERA_QUALITIES, applyCameraQuality, type CameraQualityId } from "@/lib/meetingDevices";
import { useStudioLook } from "./StudioEntry";
import { cn } from "@/lib/utils";

interface RoomCameraMenuProps {
  roomId: string;
  localStream?: MediaStream | null;
  isVideoOff: boolean;
  onToggleVideo: () => void;
  /** Mirror of the own preview; left out where the own camera has no fixed place. */
  mirrored?: boolean;
  onMirrorChange?: (on: boolean) => void;
  /** Replaces the default look of the three-dot button (corner of the camera). */
  triggerClassName?: string;
  /** Room background; only the host gets this item. */
  background?: BackgroundSettings;
  onBackgroundChange?: (settings: BackgroundSettings) => void;
  /** "Tło kamery": blur or a picture behind the person; for everyone with a camera. */
  cameraBackground?: CameraBackgroundState;
}

/** Three-dot menu on the own camera: quality, background, mirror, audio only. */
export const RoomCameraMenu = ({
  roomId, localStream, isVideoOff, onToggleVideo, mirrored, onMirrorChange, triggerClassName, background, onBackgroundChange, cameraBackground,
}: RoomCameraMenuProps) => {
  const [quality, setQuality] = useState<CameraQualityId>("standard");
  const studio = useStudioLook();
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  const [cameraBackgroundOpen, setCameraBackgroundOpen] = useState(false);

  const changeQuality = async (id: string) => {
    const next = id as CameraQualityId;
    if (await applyCameraQuality(localStream, next)) setQuality(next);
    else toast.error("Kamera nie pozwala na tę jakość obrazu.");
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Ustawienia kamery"
            data-testid="room-camera-menu"
            className={triggerClassName ?? "absolute top-1.5 right-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"}
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={cn("w-56", studio && "eq-studio eq-room-menu")}>
          <DropdownMenuLabel>Jakość obrazu</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={quality} onValueChange={changeQuality}>
            {CAMERA_QUALITIES.map((q) => (
              <DropdownMenuRadioItem key={q.id} value={q.id} disabled={isVideoOff}>{q.label}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          {cameraBackground && (
            <DropdownMenuItem onSelect={() => setCameraBackgroundOpen(true)} data-testid="room-camera-background">Tło kamery</DropdownMenuItem>
          )}
          {onBackgroundChange && (
            <DropdownMenuItem onSelect={() => setBackgroundOpen(true)}>Tło pokoju</DropdownMenuItem>
          )}
          {onMirrorChange && (
            <DropdownMenuCheckboxItem checked={!!mirrored} onCheckedChange={(v) => onMirrorChange(!!v)}>
              Odbicie lustrzane
            </DropdownMenuCheckboxItem>
          )}
          <DropdownMenuCheckboxItem checked={isVideoOff} onCheckedChange={() => onToggleVideo()}>
            Tylko dźwięk
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {onBackgroundChange && (
        <Dialog open={backgroundOpen} onOpenChange={setBackgroundOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Tło pokoju</DialogTitle></DialogHeader>
            <BackgroundPicker value={background ?? { type: null, value: null }} onChange={onBackgroundChange} roomId={roomId} />
          </DialogContent>
        </Dialog>
      )}
      {cameraBackground && (
        <Dialog open={cameraBackgroundOpen} onOpenChange={setCameraBackgroundOpen}>
          <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Tło kamery</DialogTitle></DialogHeader>
            <CameraBackgroundPicker state={cameraBackground} titled={false} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};

export default RoomCameraMenu;
