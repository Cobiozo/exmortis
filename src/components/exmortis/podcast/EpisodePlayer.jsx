import React from "react";
import { Pause, Play, RotateCcw, RotateCw, Loader2 } from "lucide-react";
import { usePodcastPlayer, savedPos } from "./PlayerContext";
import { fmtT } from "./podcastUtils";
import SeekBar from "./SeekBar";
import VolumeControl from "@/components/exmortis/glos/now/VolumeControl";
import { TooltipProvider } from "@/components/ui/tooltip";

const RATES = [0.8, 1, 1.25, 1.5, 2];

// Odtwarzacz pliku: prędkość 0.8–2×, −15 s / +30 s, pasek postępu, „Kontynuuj od”. Pod spodem: links (Spotify, YouTube, Wesprzyj).
export default function EpisodePlayer({ ep, startAt, links }) {
  const p = usePodcastPlayer();
  const mine = p.ep?.id === ep.id;
  const t = mine ? p.t : 0;
  const dur = (mine && p.dur) || ep.dlugosc_s || 0;
  const resume = !mine && savedPos(ep.id) > 30 ? savedPos(ep.id) : 0;
  const playing = mine && p.playing;
  const skip = "grid h-11 w-11 place-items-center rounded-full text-exm-muted transition-colors hover:bg-exm-surface-2 hover:text-exm-gold disabled:opacity-40";

  return (
    <div className="rounded-exm-card border border-exm-line bg-exm-surface p-5 md:p-7">
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => (mine ? p.toggle() : p.play(ep, startAt || 0))} aria-label={playing ? "Pauza" : "Słuchaj"}
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-exm-gold text-exm-bg shadow-[0_8px_30px_rgba(201,162,74,0.25)] transition-colors hover:bg-exm-gold-hover">
          {mine && p.buffering ? <Loader2 className="h-6 w-6 animate-spin" /> : playing ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="exm-eyebrow">{playing ? "Teraz słuchasz" : "Odcinek"}</p>
          <p className="mt-1 truncate font-exm-serif text-[19px] text-exm-ivory">{ep.tytul}</p>
        </div>
        <div className="hidden items-center gap-1 sm:flex">
          <button type="button" disabled={!mine} onClick={() => p.skip(-15)} className={skip} aria-label="Cofnij 15 s" title="Cofnij 15 s"><RotateCcw className="h-5 w-5" /></button>
          <button type="button" disabled={!mine} onClick={() => p.skip(30)} className={skip} aria-label="Dalej 30 s" title="Dalej 30 s"><RotateCw className="h-5 w-5" /></button>
        </div>
      </div>

      <div className="mt-6">
        <SeekBar t={t} dur={dur} buffered={mine ? p.buffered : 0} onSeek={(s) => (mine ? p.seek(s) : p.play(ep, s))} thick />
        <div className="mt-2 flex justify-between text-[12px] text-exm-muted digits"><span>{fmtT(t)}</span><span>{fmtT(dur)}</span></div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 sm:hidden">
          <button type="button" disabled={!mine} onClick={() => p.skip(-15)} className={skip} aria-label="Cofnij 15 s"><RotateCcw className="h-5 w-5" /></button>
          <button type="button" disabled={!mine} onClick={() => p.skip(30)} className={skip} aria-label="Dalej 30 s"><RotateCw className="h-5 w-5" /></button>
        </div>
        <div className="inline-flex rounded-exm-pill border border-exm-line bg-exm-bg p-1" role="group" aria-label="Prędkość odtwarzania">
          {RATES.map((r) => (
            <button key={r} type="button" onClick={() => p.setRate(r)} aria-pressed={p.rate === r}
              className={`rounded-exm-pill px-3 py-1 text-[13px] digits transition-colors ${p.rate === r ? "bg-exm-gold text-exm-bg font-semibold" : "text-exm-muted hover:text-exm-ivory"}`}>{r}×</button>
          ))}
        </div>
        <TooltipProvider delayDuration={300}><div className="sm:ml-auto"><VolumeControl /></div></TooltipProvider>
        {resume > 0 && <button type="button" onClick={() => p.play(ep, resume)} className="inline-flex min-h-10 items-center gap-2 rounded-exm-pill border border-exm-gold-line px-4 text-[13px] font-medium text-exm-gold transition-colors hover:bg-exm-gold hover:text-exm-bg"><Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />Kontynuuj od {fmtT(resume)}</button>}
      </div>

      {links && <div className="mt-6 border-t border-exm-line pt-5">{links}</div>}
    </div>
  );
}