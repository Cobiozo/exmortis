import React from "react";
import { Podcast, Youtube, Apple } from "lucide-react";
import ShareButton from "./ShareButton";
import { usePodcastPlayer } from "./PlayerContext";
import SupportButton, { SHARE_PILL, SUPPORT_URL } from "./SupportButton";

export { SUPPORT_URL };

// Pod odtwarzaczem odcinka (9.12.2026): „Słuchaj na” (Spotify / YouTube / Apple) i obok siebie „Udostępnij” + „Wesprzyj”.
// ep — odcinek do udostępnienia; gdy właśnie gra, menu udostępniania ma też „Kopiuj link od 12:34”.
export default function EpisodeLinks({ ep, spotify, youtube, apple }) {
  const p = usePodcastPlayer();
  const at = ep && p?.ep?.id === ep.id ? Math.floor(p.t || 0) : 0;
  const ch = [["Spotify", spotify, Podcast], ["YouTube", youtube, Youtube], ["Apple Podcasts", apple, Apple]].filter((x) => x[1]);
  const pill = "inline-flex min-h-10 items-center gap-2 rounded-exm-pill border border-exm-line-strong px-4 text-[13px] text-exm-ivory transition-colors hover:border-exm-gold-line hover:text-exm-gold";
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {!!ch.length && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] text-exm-muted">Słuchaj na</span>
          {ch.map(([label, href, Icon]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={pill}><Icon className="h-4 w-4" aria-hidden="true" />{label}</a>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        {ep && <ShareButton ep={ep} at={at} btnClass={SHARE_PILL} />}
        <SupportButton />
      </div>
    </div>
  );
}
