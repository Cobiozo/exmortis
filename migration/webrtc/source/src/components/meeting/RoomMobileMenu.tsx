import { useState, type ReactNode } from "react";
import { PenLine, Youtube, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStudioLook } from "./StudioEntry";
import { eventModesFor, PRIVATE_MODE, type EventMode } from "@/lib/roomMode";
import { CAMERA_QUALITIES, applyCameraQuality, type CameraQualityId } from "@/lib/meetingDevices";
import { CameraBackgroundPicker } from "./CameraBackgroundPicker";
import type { CameraBackgroundState } from "@/hooks/useCameraBackground";

interface RoomMobileMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Own camera: picture quality. */
  localStream?: MediaStream | null;
  isVideoOff?: boolean;
  /** Host only: stage content. */
  onWhiteboard?: () => Promise<void> | void;
  onYoutube?: (link: string) => Promise<boolean>;
  /** Host only: "Typ wydarzenia". */
  eventMode?: EventMode;
  onChangeEventMode?: (mode: EventMode) => void;
  isPrivate?: boolean;
  onTogglePrivate?: (on: boolean) => void;
  /** "Tło kamery" for everyone with a camera. */
  cameraBackground?: CameraBackgroundState;
  /** Actions that do not fit the bottom bar (Studio look). */
  extraItems?: { key: string; label: string; icon: ReactNode; onClick: () => void }[];
  title?: string;
}

/** Phone: the "Więcej" sheet with what the desktop keeps in the side menu and on the camera. */
export const RoomMobileMenu = ({
  open, onOpenChange, localStream, isVideoOff, onWhiteboard, onYoutube, eventMode, onChangeEventMode, isPrivate, onTogglePrivate, cameraBackground, extraItems, title = "Więcej",
}: RoomMobileMenuProps) => {
  const studioLook = useStudioLook();
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [quality, setQuality] = useState<CameraQualityId>("standard");

  const run = async (key: string, fn: () => Promise<unknown> | unknown) => {
    setBusy(key);
    try { await fn(); } finally { setBusy(null); }
  };

  const submitLink = () => run("youtube", async () => {
    const ok = await onYoutube?.(link);
    setLinkError(!ok);
    if (ok) { setLink(""); onOpenChange(false); }
  });

  const changeQuality = async (id: CameraQualityId) => {
    if (await applyCameraQuality(localStream, id)) setQuality(id);
    else toast.error("Kamera nie pozwala na tę jakość obrazu.");
  };

  const heading = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto eq-studio eq-mobile-menu" data-testid="room-mobile-menu">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="space-y-5">
          {extraItems && extraItems.length > 0 && (
            <div className="grid grid-cols-3 gap-2" data-testid="room-mobile-extra">
              {extraItems.map((it) => (
                <button
                  key={it.key}
                  type="button"
                  onClick={() => { it.onClick(); onOpenChange(false); }}
                  className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-center text-xs font-medium hover:bg-muted"
                >
                  {it.icon}{it.label}
                </button>
              ))}
            </div>
          )}
          {cameraBackground && <CameraBackgroundPicker state={cameraBackground} />}
          {(onWhiteboard || onYoutube) && (
            <section className="space-y-2">
              <h4 className={heading}>Pokaż uczestnikom</h4>
              {onWhiteboard && (
                <Button
                  variant="outline"
                  className="w-full justify-start gap-2"
                  disabled={busy === "whiteboard"}
                  onClick={() => run("whiteboard", async () => { await onWhiteboard(); onOpenChange(false); })}
                >
                  {busy === "whiteboard" ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
                  Tablica
                </Button>
              )}
              {onYoutube && (
                <div className="space-y-2 rounded-lg border p-2">
                  <label className="flex items-center gap-2 text-sm font-medium"><Youtube className="h-4 w-4" /> YouTube</label>
                  <Input
                    value={link}
                    onChange={(e) => { setLink(e.target.value); setLinkError(false); }}
                    placeholder="Wklej link z YouTube"
                    aria-label="Link z YouTube"
                  />
                  {linkError && <p className="text-xs text-destructive">To nie jest link do filmu z YouTube.</p>}
                  <Button size="sm" className="w-full" onClick={submitLink} disabled={!link.trim() || busy === "youtube"}>
                    Pokaż wszystkim
                  </Button>
                </div>
              )}
            </section>
          )}

          {eventMode && onChangeEventMode && (
            <section className="space-y-2">
              <h4 className={heading}>Typ wydarzenia</h4>
              {onTogglePrivate && (
              <button
                type="button"
                data-testid="room-private-mode"
                aria-pressed={!!isPrivate}
                onClick={() => { onTogglePrivate(!isPrivate); onOpenChange(false); }}
                className={cn("w-full text-left rounded-xl border p-3 transition-colors", isPrivate ? "border-amber-500 bg-amber-500/10" : "hover:bg-muted")}
              >
                <span className="font-semibold">{PRIVATE_MODE.label}{isPrivate ? " — włączony (kliknij, aby wznowić)" : ""}</span>
                <span className="block text-sm text-muted-foreground">{PRIVATE_MODE.description}</span>
              </button>
              )}
              {eventModesFor(studioLook).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={m.id === eventMode}
                  onClick={() => { if (m.id !== eventMode) onChangeEventMode(m.id); onOpenChange(false); }}
                  className={cn("w-full rounded-xl border p-3 text-left", m.id === eventMode ? "border-primary bg-primary/10" : "hover:bg-muted")}
                >
                  <span className="font-semibold">{m.label}</span>
                  <span className="block text-sm text-muted-foreground">{m.description}</span>
                </button>
              ))}
              <p className="text-xs text-muted-foreground">Po zmianie w trakcie wydarzenia uczestnicy zostaną na chwilę połączeni ponownie.</p>
            </section>
          )}

          {localStream && (
            <section className="space-y-2">
              <h4 className={heading}>Jakość obrazu z kamery</h4>
              <div className="grid grid-cols-1 gap-2">
                {CAMERA_QUALITIES.map((q) => (
                  <Button
                    key={q.id}
                    variant={q.id === quality ? "default" : "outline"}
                    aria-pressed={q.id === quality}
                    disabled={isVideoOff}
                    onClick={() => changeQuality(q.id)}
                  >
                    {q.label}
                  </Button>
                ))}
              </div>
              {isVideoOff && <p className="text-xs text-muted-foreground">Włącz kamerę, aby zmienić jakość.</p>}
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default RoomMobileMenu;
