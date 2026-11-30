import React from "react";
import { Loader2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from "lucide-react";
import TipButton from "./TipButton";

const REPEAT_LABEL = { off: "Powtarzanie wyłączone", all: "Powtarzaj kolejkę", one: "Powtarzaj utwór" };

// Losowo — Poprzedni — Play/Pauza — Następny — Powtarzanie (istniejące tryby wspólnego odtwarzacza).
export default function MusicTransport({ playing, loading, playDisabled, playLabel, onPlay, canPrev, canNext, onPrev, onNext, shuffle, repeat, onShuffle, onRepeat }) {
  const RepeatIcon = repeat === "one" ? Repeat1 : Repeat;
  return (
    <div className="flex items-center justify-center gap-2 md:justify-start md:gap-3">
      <TipButton label={shuffle ? "Losowo: włączone" : "Losowo: wyłączone"} aria-pressed={shuffle} active={shuffle} onClick={onShuffle}>
        <Shuffle className="h-[18px] w-[18px]" aria-hidden="true" />
      </TipButton>
      <TipButton label="Poprzedni utwór" onClick={onPrev} disabled={!canPrev} className="!text-exm-ivory hover:!text-exm-gold">
        <SkipBack className="h-5 w-5 fill-current" aria-hidden="true" />
      </TipButton>
      <TipButton label={playLabel} onClick={onPlay} disabled={playDisabled}
        className="!h-14 !w-14 !bg-exm-gold !text-exm-bg shadow-[0_6px_20px_rgba(201,162,74,0.25)] transition-transform hover:!bg-exm-gold-hover hover:scale-[1.04] active:scale-95">
        {loading ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
          : playing ? <Pause className="h-6 w-6 fill-current" aria-hidden="true" />
          : <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true" />}
      </TipButton>
      <TipButton label="Następny utwór" onClick={onNext} disabled={!canNext} className="!text-exm-ivory hover:!text-exm-gold">
        <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
      </TipButton>
      <TipButton label={`${REPEAT_LABEL[repeat]} (kliknij, aby zmienić)`} aria-pressed={repeat !== "off"} active={repeat !== "off"} onClick={onRepeat}>
        <RepeatIcon className="h-[18px] w-[18px]" aria-hidden="true" />
      </TipButton>
    </div>
  );
}