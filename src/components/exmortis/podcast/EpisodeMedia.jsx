import React, { useState } from "react";
import { extractVideoId } from "@/components/exmortis/glos/youtube";
import EpisodePlayer from "./EpisodePlayer";
import EpisodeLinks from "./EpisodeLinks";
import ExternalEmbed from "@/components/common/ExternalEmbed";

const spotifyEmbed = (u) => u?.replace("open.spotify.com/", "open.spotify.com/embed/").split("?")[0];

// Własny plik → wspólny odtwarzacz; inaczej osadzenie Spotify / YouTube.
export default function EpisodeMedia({ ep, startAt, settings }) {
  const yt = extractVideoId(ep.youtube);
  const links = <EpisodeLinks spotify={ep.spotify || settings?.spotify} youtube={ep.youtube || settings?.youtube} apple={settings?.apple} />;
  const [mode, setMode] = useState(ep.audio || ep.spotify ? "audio" : "video");
  const tab = (m) => `technical text-[10px] px-4 py-2 border ${mode === m ? "border-[#C9A24A] gold-text" : "hairline text-foreground/55"}`;
  return (
    <div className="space-y-3">
      {yt && (ep.audio || ep.spotify) && (
        <div className="flex gap-2"><button onClick={() => setMode("audio")} className={tab("audio")}>AUDIO</button><button onClick={() => setMode("video")} className={tab("video")}>WIDEO</button></div>
      )}
      {mode === "audio" && ep.audio && <EpisodePlayer ep={ep} startAt={startAt} links={links} />}
      {mode === "audio" && !ep.audio && ep.spotify && (
        <ExternalEmbed provider="Spotify" what="odtwarzacz" className="w-full h-[232px]">
          {() => <iframe src={spotifyEmbed(ep.spotify)} title={ep.tytul} height="232" loading="lazy" allow="autoplay; clipboard-write; encrypted-media" className="w-full border hairline" />}
        </ExternalEmbed>
      )}
      {mode === "video" && yt && (
        <ExternalEmbed provider="YouTube" className="w-full aspect-video">
          {() => <iframe src={`https://www.youtube-nocookie.com/embed/${yt}${startAt ? `?start=${startAt}` : ""}`} title={ep.tytul} allowFullScreen loading="lazy" className="w-full aspect-video border hairline" />}
        </ExternalEmbed>
      )}
      {!ep.audio && !ep.spotify && !yt && <p className="text-sm text-foreground/55">Nagranie pojawi się wkrótce.</p>}
      {!(mode === "audio" && ep.audio) && <div className="pt-2">{links}</div>}
    </div>
  );
}