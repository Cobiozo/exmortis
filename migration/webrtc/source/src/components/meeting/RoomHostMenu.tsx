import { useState } from "react";
import { FolderOpen, PenLine, MonitorUp, Youtube, PanelLeftClose, PanelLeftOpen, Loader2, ChartNoAxesColumn, MousePointerClick, HandHeart, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useStudioLook } from "./StudioEntry";

interface RoomHostMenuProps {
  onOpenPresentation: () => void;
  onWhiteboard: () => Promise<void> | void;
  onScreenShare?: () => void;
  isScreenSharing?: boolean;
  /** Returns false when the link is not a YouTube film. */
  onYoutube: (link: string) => Promise<boolean>;
  /** Studio look: opens the poll panel. */
  onPoll?: () => void;
  pollActive?: boolean;
  /** Studio look: the button shown on the stage, talk requests (host only) and participant permissions. */
  onAction?: () => void;
  actionActive?: boolean;
  onTalk?: () => void;
  talkActive?: boolean;
  talkCount?: number;
  onPrivacy?: () => void;
  className?: string;
}

/** Host-only menu on the left of the room: what to put on the stage. */
export const RoomHostMenu = ({ onOpenPresentation, onWhiteboard, onScreenShare, isScreenSharing, onYoutube, onPoll, pollActive, onAction, actionActive, onTalk, talkActive, talkCount = 0, onPrivacy, className }: RoomHostMenuProps) => {
  const [open, setOpen] = useState(false);
  const [ytOpen, setYtOpen] = useState(false);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const studio = useStudioLook();

  const run = async (key: string, fn: () => Promise<unknown> | unknown) => {
    setBusy(key);
    try { await fn(); } finally { setBusy(null); }
  };

  const item = (key: string, label: string, Icon: typeof FolderOpen, onClick: () => void, active = false) => (
    <button
      type="button"
      key={key}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "flex items-center gap-3 w-full rounded-lg px-3 py-2.5 text-sm text-left transition-colors",
        active ? "bg-emerald-600 text-white" : "text-slate-200 hover:bg-slate-700/70",
        !open && "justify-center px-0"
      )}
    >
      {busy === key ? <Loader2 className="w-5 h-5 flex-shrink-0 animate-spin" /> : <Icon className="w-5 h-5 flex-shrink-0" />}
      {open && <span className="truncate">{label}</span>}
    </button>
  );

  const submitLink = () => run("youtube", async () => {
    const ok = await onYoutube(link);
    setLinkError(!ok);
    if (ok) { setLink(""); setYtOpen(false); }
  });

  // Studio look: a floating column of labelled tiles; the YouTube field opens beside it
  if (studio) {
    const tile = (key: string, label: string, full: string, Icon: typeof FolderOpen, onClick: () => void, active = false, badge = 0) => (
      <button type="button" key={key} onClick={onClick} title={full} aria-label={badge ? `${full} (${badge})` : full} aria-pressed={active} className={cn("eq-tool", active && "on")}>
        {busy === key ? <Loader2 className="h-[22px] w-[22px] animate-spin" /> : <Icon className="h-[22px] w-[22px]" />}
        <span>{label}</span>
        {badge > 0 && <em className="eq-tool-badge">{badge}</em>}
      </button>
    );
    return (
      <nav aria-label="Menu prowadzącego" data-testid="room-host-menu" className={cn("hidden md:flex eq-tools", className)}>
        {tile("presentation", "Materiały", "Prezentacja / Wideo", FolderOpen, onOpenPresentation)}
        {tile("whiteboard", "Tablica", "Tablica", PenLine, () => run("whiteboard", onWhiteboard))}
        {onScreenShare && tile("screen", "Ekran", "Udostępnianie ekranu", MonitorUp, onScreenShare, !!isScreenSharing)}
        {tile("youtube", "YouTube", "YouTube", Youtube, () => setYtOpen(!ytOpen), ytOpen)}
        {onPoll && tile("poll", "Ankieta", "Ankieta", ChartNoAxesColumn, onPoll, !!pollActive)}
        {onAction && tile("action", "Akcja", "Przycisk na scenie", MousePointerClick, onAction, !!actionActive)}
        {onTalk && tile("talk", "Rozmowy", "Prośby o rozmowę", HandHeart, onTalk, !!talkActive, talkCount)}
        {onPrivacy && tile("privacy", "Prywatność", "Prywatność i uprawnienia", ShieldCheck, onPrivacy)}
        {ytOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setYtOpen(false)} />
            <div className="eq-pop eq-pop-side" role="dialog" aria-label="YouTube">
              <h3>Film z YouTube</h3>
              <Input
                autoFocus
                value={link}
                onChange={(e) => { setLink(e.target.value); setLinkError(false); }}
                onKeyDown={(e) => { if (e.key === "Enter") submitLink(); }}
                placeholder="Wklej link z YouTube"
                aria-label="Link z YouTube"
                className="h-10"
              />
              {linkError && <p className="mt-2 text-xs text-red-400">To nie jest link do filmu z YouTube.</p>}
              <Button size="sm" className="mt-3 w-full" onClick={submitLink} disabled={!link.trim() || busy === "youtube"}>
                Pokaż wszystkim
              </Button>
            </div>
          </>
        )}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Menu prowadzącego"
      data-testid="room-host-menu"
      className={cn("hidden md:flex flex-shrink-0 flex-col gap-1 p-2 bg-slate-900/90 border-r border-slate-700/50 overflow-y-auto", open ? "w-60" : "w-14", className)}
    >
      <button
        type="button"
        onClick={() => { setOpen(!open); if (open) setYtOpen(false); }}
        aria-label={open ? "Zwiń menu" : "Rozwiń menu"}
        className="flex items-center justify-center h-9 rounded-lg text-slate-400 hover:bg-slate-700/70"
      >
        {open ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeftOpen className="w-5 h-5" />}
      </button>
      {item("presentation", "Prezentacja / Wideo", FolderOpen, onOpenPresentation)}
      {item("whiteboard", "Tablica", PenLine, () => run("whiteboard", onWhiteboard))}
      {onScreenShare && item("screen", "Udostępnianie ekranu", MonitorUp, onScreenShare, !!isScreenSharing)}
      {item("youtube", "YouTube", Youtube, () => { setOpen(true); setYtOpen(!ytOpen); }, ytOpen)}
      {open && ytOpen && (
        <div className="space-y-2 rounded-lg bg-slate-800 p-2">
          <Input
            value={link}
            onChange={(e) => { setLink(e.target.value); setLinkError(false); }}
            onKeyDown={(e) => { if (e.key === "Enter") submitLink(); }}
            placeholder="Wklej link z YouTube"
            aria-label="Link z YouTube"
            className="h-9 bg-slate-900 border-slate-600 text-white placeholder:text-slate-500"
          />
          {linkError && <p className="text-xs text-red-400">To nie jest link do filmu z YouTube.</p>}
          <Button size="sm" className="w-full" onClick={submitLink} disabled={!link.trim() || busy === "youtube"}>
            Pokaż wszystkim
          </Button>
        </div>
      )}
    </nav>
  );
};

export default RoomHostMenu;
