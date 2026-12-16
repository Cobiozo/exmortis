import type { ReactNode } from "react";
import { Headphones, Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBodyClass } from "@/hooks/useBodyClass";
import { SPEAKER_STORAGE_KEY, playTestTone } from "@/lib/meetingDevices";

/** Entry and waiting screens in the "EQApp Studio 3.0" look (styles: .eq-entry in room-studio.css). */

export const useStudioLook = () => useBodyClass("theme-modern-v2");

export const initialsOf = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("");

export const StudioWave = () => (
  <span className="eq-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
);

export const StudioSoundButton = () => (
  <button
    type="button"
    className="eq-aux"
    onClick={() => playTestTone(sessionStorage.getItem(SPEAKER_STORAGE_KEY) || "default")}
  >
    <Headphones className="h-[18px] w-[18px]" />Sprawdź dźwięk
  </button>
);

interface ShellProps {
  /** Small line above the title, e.g. "Poczekalnia". */
  kind?: string;
  title?: string;
  hostName?: string | null;
  hostAvatar?: string | null;
  /** Buttons in the top bar (full screen only). */
  actions?: ReactNode;
  /** Card content. */
  children: ReactNode;
  /** Card only, placed inside a page instead of covering the screen. */
  inline?: boolean;
  testId?: string;
  logoUrl?: string | null;
}

export const StudioEntryShell = ({ kind, title, hostName, hostAvatar, actions, children, inline, testId, logoUrl }: ShellProps) => {
  if (inline) {
    return (
      <div className="eq-studio eq-entry eq-entry-inline" data-testid={testId}>
        <div className="eq-entry-card">{children}</div>
      </div>
    );
  }
  return (
    <div className="eq-studio eq-entry eq-entry-full" data-testid={testId}>
      <header>
        <div className="eq-entry-brand">
          <img src={logoUrl || "/icons/icon-192.png"} alt="" />
          <span>EQApp</span>
        </div>
        <div className="eq-entry-links">{actions}</div>
      </header>
      <main className={title ? "eq-entry-inner" : "eq-entry-inner solo"}>
        {title && (
          <div className="eq-entry-caption">
            {kind && <div className="eq-entry-line"><StudioWave /><span>{kind}</span></div>}
            <h1 className="eq-entry-title">{title}</h1>
            {hostName && (
              <div className="eq-entry-host">
                <span className="eq-entry-orb">
                  {hostAvatar ? <img src={hostAvatar} alt="" /> : initialsOf(hostName)}
                </span>
                <div><small>Prowadzi</small><b>{hostName}</b></div>
              </div>
            )}
          </div>
        )}
        <div className="eq-entry-card">{children}</div>
      </main>
    </div>
  );
};

/** "Tryb prywatny": a participant waits outside until the host resumes. */
export const StudioPrivateWait = ({ onClose }: { onClose?: () => void }) => {
  const studio = useStudioLook();
  if (!studio) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 bg-background p-6 text-center" data-testid="room-private-wait">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <h2 className="text-lg font-semibold">Prowadzący włączył tryb prywatny</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          Poczekaj chwilę. Gdy prowadzący wznowi wydarzenie, strona odświeży się sama i wrócisz do pokoju.
        </p>
        <Button variant="outline" onClick={onClose}>Wyjdź</Button>
      </div>
    );
  }
  return (
    <StudioEntryShell testId="room-private-wait">
      <div className="eq-entry-wait" role="status">
        <StudioWave />
        <h2>Prowadzący włączył tryb prywatny</h2>
        <p>Poczekaj chwilę. Gdy prowadzący wznowi wydarzenie, strona odświeży się sama i wrócisz do pokoju.</p>
        <StudioSoundButton />
        <button type="button" className="eq-aux quiet" onClick={onClose}><LogOut className="h-[18px] w-[18px]" />Wyjdź</button>
      </div>
    </StudioEntryShell>
  );
};
