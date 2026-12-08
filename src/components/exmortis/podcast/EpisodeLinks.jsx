import React from "react";
import { Podcast, Youtube, Apple, Coffee } from "lucide-react";

export const SUPPORT_URL = "https://buycoffee.to/exmortis";

// Pod odtwarzaczem odcinka: słuchaj na Spotify / YouTube / Apple i „Wesprzyj” (buycoffee.to).
export default function EpisodeLinks({ spotify, youtube, apple }) {
  const ch = [["Spotify", spotify, Podcast], ["YouTube", youtube, Youtube], ["Apple Podcasts", apple, Apple]].filter((x) => x[1]);
  const pill = "inline-flex min-h-10 items-center gap-2 rounded-exm-pill border border-exm-line-strong px-4 text-[13px] text-exm-ivory transition-colors hover:border-exm-gold-line hover:text-exm-gold";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!!ch.length && <span className="mr-1 text-[13px] text-exm-muted">Słuchaj na</span>}
      {ch.map(([label, href, Icon]) => (
        <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={pill}><Icon className="h-4 w-4" aria-hidden="true" />{label}</a>
      ))}
      <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-10 items-center gap-2 rounded-exm-pill bg-exm-gold px-4 text-[13px] font-semibold text-exm-bg transition-colors hover:bg-exm-gold-hover sm:ml-auto">
        <Coffee className="h-4 w-4" aria-hidden="true" />Postaw kawę – wesprzyj
      </a>
    </div>
  );
}