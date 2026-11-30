import React from "react";
import { Repeat, Repeat1, Shuffle } from "lucide-react";

// Sekcja „Tryb odtwarzania” (30.11.2026): losowo i powtarzanie (wył. → kolejka → utwór), jak w aplikacjach muzycznych.
// Zmiana trybu nie zmienia playlisty ani grającego utworu.
export default function GlosPlayModes({ shuffle, repeat, onShuffle, onRepeat }) {
  const btn = (on) => `inline-flex min-h-8 items-center gap-1.5 rounded-[var(--exm-r-field)] px-2.5 text-[12px] transition-colors ${on ? "bg-[#C9A24A]/10 text-exm-gold" : "text-exm-muted hover:text-exm-ivory"}`;
  const RepeatIcon = repeat === "one" ? Repeat1 : Repeat;
  const rLabel = repeat === "one" ? "Powtarzaj utwór" : repeat === "all" ? "Powtarzaj kolejkę" : "Powtarzanie wył.";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-exm-line pt-3">
      <span className="technical text-[10px] text-exm-muted">Tryb odtwarzania</span>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Tryb odtwarzania">
        <button type="button" onClick={onShuffle} aria-pressed={shuffle} className={btn(shuffle)}>
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" /> Losowo
        </button>
        <button type="button" onClick={onRepeat} aria-pressed={repeat !== "off"} className={btn(repeat !== "off")}
          aria-label={`Powtarzanie: ${repeat === "one" ? "utworu" : repeat === "all" ? "kolejki" : "wyłączone"}. Kliknij, aby zmienić.`}>
          <RepeatIcon className="h-3.5 w-3.5" aria-hidden="true" /> {rLabel}
        </button>
      </div>
    </div>
  );
}