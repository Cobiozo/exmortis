import React, { useState } from "react";
import { Headphones, Video } from "lucide-react";
import { extractVideoId } from "@/components/exmortis/glos/youtube";
import EpisodePlayer from "./EpisodePlayer";
import EpisodeLinks from "./EpisodeLinks";
import ExternalEmbed from "@/components/common/ExternalEmbed";

const spotifyEmbed = (u) => u?.replace("open.spotify.com/", "open.spotify.com/embed/").split("?")[0];

// Własny plik → wspólny odtwarzacz; inaczej osadzenie Spotify / YouTube.
// 9.12.2026: przełącznik Audio / Wideo w stylu Głosu; pod każdym wariantem ten sam rząd: Słuchaj na · Udostępnij · Wesprzyj.
export default function EpisodeMedia({ ep, startAt, settings }) {
  const yt = extractVideoId(ep.youtube);
  const links = <EpisodeLinks ep={ep} spotify={ep.spotify || settings?.spotify} youtube={ep.youtube || settings?.youtube} apple={settings?.apple} />;
  const [mode, setMode] = useState(ep.audio || ep.spotify ? "audio" : "video");
  const tab = (m) => `inline-flex min-h-10 items-center gap-2 rounded-exm-pill px-4 text-[13px] transition-colors ${mode === m ? "bg-exm-gold font-semibold text-exm-bg" : "text-exm-muted hover:text-exm-ivory"}`;
  const ownPlayer = mode === "audio" && ep.audio;
  return (
    <div className="space-y-4">
      {yt && (ep.audio || ep.spotify) && (
        <div className="inline-flex rounded-exm-pill border border-exm-line bg-exm-surface p-1" role="tablist" aria-label="Wersja odcinka">
          <button type="button" role="tab" aria-selected={mode === "audio"} onClick={() => setMode("audio")} className={tab("audio")}><Headphones className="h-4 w-4" aria-hidden="true" />Audio</button>
          <button type="button" role="tab" aria-selected={mode === "video"} onClick={() => setMode("video")} className={tab("video")}><Video className="h-4 w-4" aria-hidden="true" />Wideo</button>
        </div>
      )}
      {ownPlayer && <EpisodePlayer ep={ep} startAt={startAt} links={links} />}
      {mode === "audio" && !ep.audio && ep.spotify && (
        <ExternalEmbed provider="Spotify" what="odtwarzacz" className="w-full h-[232px]">
          {() => <iframe src={spotifyEmbed(ep.spotify)} title={ep.tytul} height="232" loading="lazy" allow="autoplay; clipboard-write; encrypted-media" className="w-full rounded-exm-card" />}
        </ExternalEmbed>
      )}
      {mode === "video" && yt && (
        <ExternalEmbed provider="YouTube" className="w-full aspect-video">
          {() => <iframe src={`https://www.youtube-nocookie.com/embed/${yt}${startAt ? `?start=${startAt}` : ""}`} title={ep.tytul} allowFullScreen loading="lazy" className="w-full aspect-video rounded-exm-card" />}
        </ExternalEmbed>
      )}
      {!ep.audio && !ep.spotify && !yt && <p className="text-[15px] text-exm-muted">Nagranie pojawi się wkrótce.</p>}
      {!ownPlayer && <div className="rounded-exm-card border border-exm-line bg-exm-surface p-4 sm:p-5">{links}</div>}
    </div>
  );
}
