import React, { useState } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import GlosPlayer from "./GlosPlayer";
import { hasAudio, ytId } from "./musicUtils";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import MusicCover from "./now/MusicCover";
import MusicInfo from "./now/MusicInfo";
import MusicProgress from "./now/MusicProgress";
import MusicTransport from "./now/MusicTransport";
import MusicExtras from "./now/MusicExtras";
import SyncedLyrics, { syncOf } from "./SyncedLyrics";

// Główny odtwarzacz muzyki (etap 1, 30.11.2026): okładka, informacje, pasek postępu, kontrolki ikonowe, dodatki.
// Własne audio → wspólny odtwarzacz strony (gra dalej między stronami, zsynchronizowany z belką).
// Tylko YouTube → oficjalny odtwarzacz YouTube (zgoda na treści zewnętrzne bez zmian); pauza i przewijanie w okienku filmu.
export default function MusicNowCard({ song, pos, n, started, live, collection, canPrev = pos > 1, canNext = pos < n, shuffle, repeat, onShuffle, onRepeat, onStart, onEnded, onListen, onPrev, onNext }) {
  const p = usePodcastPlayer();
  const [lyrics, setLyrics] = useState(false);
  const audio = hasAudio(song);
  const sync = syncOf(song);
  const vid = ytId(song);
  const eyebrow = live || (!audio && started) ? "Teraz gra" : song.wyrozniony ? "Wyróżniony utwór" : "Utwór";
  const loading = audio && p?.ep?.id === song.id && p.buffering;

  const transport = (
    <MusicTransport
      playing={audio ? live : started} loading={loading}
      playDisabled={!audio && started}
      playLabel={audio ? (live ? "Wstrzymaj" : "Odtwórz") : started ? "Sterowanie w okienku YouTube" : "Obejrzyj teledysk"}
      onPlay={audio ? onListen : onStart}
      canPrev={canPrev} canNext={canNext} onPrev={onPrev} onNext={onNext}
      shuffle={shuffle} repeat={repeat} onShuffle={onShuffle} onRepeat={onRepeat}
    />
  );
  const extras = <MusicExtras song={song} audio={audio} vid={vid} lyricsOpen={lyrics} onLyrics={() => setLyrics((v) => !v)} />;

  return (
    <TooltipProvider delayDuration={300}>
      <article id="glos-player" aria-label="Odtwarzacz muzyki" className="min-w-0 scroll-mt-[calc(var(--exm-header-h,72px)+12px)] overflow-hidden rounded-[var(--exm-r-card)] bg-gradient-to-b from-exm-surface-2 to-exm-surface lg:sticky lg:top-[calc(var(--exm-header-h,72px)+16px)]">
        {audio ? (
          <div className="flex flex-col items-center gap-5 p-5 md:flex-row md:items-start md:gap-6 md:p-6">
            <MusicCover song={song} />
            <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
              <MusicInfo song={song} eyebrow={eyebrow} pos={pos} n={n} collection={collection} />
              <MusicProgress song={song} />
              {transport}
              {extras}
            </div>
          </div>
        ) : (
          <>
            <div className="bg-exm-bg/60 p-3 md:p-4">
              <GlosPlayer videoId={vid} started={started} onStart={onStart} onEnded={onEnded} />
            </div>
            <div className="flex flex-col gap-4 p-5 md:p-6">
              <MusicInfo song={song} eyebrow={eyebrow} pos={pos} n={n} collection={collection} />
              {transport}
              {extras}
            </div>
          </>
        )}
        {lyrics && song.tekst?.trim() && (
          <div id="glos-tekst" className="border-t border-exm-line px-5 py-5 md:px-6">
            <p className="exm-eyebrow mb-3">Tekst utworu</p>
            {sync && audio && p?.ep?.id === song.id ? (
              <SyncedLyrics czasy={sync} offset={Number(song.tekst_przesuniecie) || 0} getTime={p.time} playing={p.playing} tick={p.t}
                onSeek={(t) => { p.seek(t); if (!p.playing) p.resume(); }} className="h-[360px]" />
            ) : (
              <>
                {sync && audio && <p className="mb-3 text-[13px] text-exm-muted">Włącz utwór — tekst będzie podświetlał się razem z muzyką.</p>}
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-exm-text">{song.tekst}</p>
              </>
            )}
          </div>
        )}
      </article>
    </TooltipProvider>
  );
}