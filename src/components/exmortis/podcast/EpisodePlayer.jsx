import React from "react";
import { Pause, Play, RotateCcw, RotateCw, Loader2 } from "lucide-react";
import { usePodcastPlayer, savedPos } from "./PlayerContext";
import { fmtT } from "./podcastUtils";
import SeekBar from "./SeekBar";
import VolumeControl from "@/components/exmortis/glos/now/VolumeControl";
import { TooltipProvider } from "@/components/ui/tooltip";

const RATES = [0.8, 1, 1.25, 1.5, 2];

// Odtwarzacz odcinka (9.12.2026, układ jak odtwarzacz muzyki): stan + czas, pasek, środkowy rząd −15 s · Odtwórz · +30 s,
// pod spodem prędkość i głośność, „Kontynuuj od”. Tytuł jest w nagłówku strony — tu go nie powtarzamy.
// Pod spodem: links (Słuchaj na · Udostępnij · Wesprzyj).
export default function EpisodePlayer({ ep, startAt, links }) {
  const p = usePodcastPlayer();
  const mine = p.ep?.id === ep.id;
  const t = mine ? p.t : 0;
  const dur = (mine && p.dur) || ep.dlugosc_s || 0;
  const resume = !mine && savedPos(ep.id) > 30 ? savedPos(ep.id) : 0;
  const playing = mine && p.playing;
  const loading = mine && p.buffering;
  const start = () => (mine ? p.toggle() : p.play(ep, startAt || resume || 0));
  const skip = "grid h-12 w-12 place-items-center rounded-full text-exm-ivory transition-colors hover:bg-exm-surface-2 hover:text-exm-gold disabled:opacity-30";
  const state = playing ? "Teraz słuchasz" : mine ? "Wstrzymane" : resume ? `Skończono na ${fmtT(resume)}` : "Odcinek";

  return (
    <TooltipProvider delayDuration={300}>
      <div className="rounded-exm-card border border-exm-line bg-gradient-to-b from-exm-surface-2 to-exm-surface p-5 md:p-7">
        <div className="flex items-baseline justify-between gap-3">
          <p className="exm-eyebrow">{state}</p>
          {ep.numer ? <p className="text-[12.5px] text-exm-muted">Odcinek #{ep.numer}</p> : null}
        </div>

        <div className="mt-4">
          <SeekBar t={t} dur={dur} buffered={mine ? p.buffered : 0} onSeek={(s) => (mine ? p.seek(s) : p.play(ep, s))} thick />
          <div className="mt-2 flex justify-between text-[12px] text-exm-muted digits"><span>{fmtT(t)}</span><span>{fmtT(dur)}</span></div>
        </div>

        <div className="mt-3 flex items-center justify-center gap-4 sm:gap-6">
          <button type="button" disabled={!mine} onClick={() => p.skip(-15)} className={skip} aria-label="Cofnij 15 sekund" title="Cofnij 15 s">
            <span className="relative grid place-items-center"><RotateCcw className="h-6 w-6" aria-hidden="true" /><span className="absolute text-[8px] font-bold">15</span></span>
          </button>
          <button type="button" onClick={start} aria-label={playing ? "Wstrzymaj" : resume && !mine ? `Wznów od ${fmtT(resume)}` : "Słuchaj"}
            className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-exm-gold text-exm-bg shadow-[0_8px_30px_rgba(201,162,74,0.25)] transition-transform hover:scale-[1.04] hover:bg-exm-gold-hover active:scale-95">
            {loading ? <Loader2 className="h-6 w-6 animate-spin" /> : playing ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
          </button>
          <button type="button" disabled={!mine} onClick={() => p.skip(30)} className={skip} aria-label="Przewiń 30 sekund" title="Dalej 30 s">
            <span className="relative grid place-items-center"><RotateCw className="h-6 w-6" aria-hidden="true" /><span className="absolute text-[8px] font-bold">30</span></span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:justify-between">
          <div className="inline-flex rounded-exm-pill border border-exm-line bg-exm-bg p-1" role="group" aria-label="Prędkość odtwarzania">
            {RATES.map((r) => (
              <button key={r} type="button" onClick={() => p.setRate(r)} aria-pressed={p.rate === r}
                className={`min-h-9 rounded-exm-pill px-2.5 text-[13px] digits transition-colors sm:px-3 ${p.rate === r ? "bg-exm-gold text-exm-bg font-semibold" : "text-exm-muted hover:text-exm-ivory"}`}>{String(r).replace(".", ",")}×</button>
            ))}
          </div>
          <VolumeControl />
        </div>

        {!mine && resume > 0 && (
          <div className="mt-4 flex justify-center sm:justify-start">
            <button type="button" onClick={() => p.play(ep, 0)} className="text-[13px] text-exm-muted underline-offset-4 hover:text-exm-ivory hover:underline">Słuchaj od początku</button>
          </div>
        )}

        {links && <div className="mt-6 border-t border-exm-line pt-5">{links}</div>}
      </div>
    </TooltipProvider>
  );
}
