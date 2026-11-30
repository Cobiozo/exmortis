import React, { useRef, useState } from "react";
import { fmtT } from "./podcastUtils";

// Pasek postępu belki (30.11.2026): kliknięcie i przeciąganie (mysz, palec), klawiatura, czas pod kursorem,
// zbuforowany fragment. Przewijanie nie wznawia wstrzymanego nagrania. Wysokość w układzie: 3 px,
// pole dotyku większe i niewidoczne (wychodzi nad i pod pasek).
// thick: grubsza wersja do głównego odtwarzacza muzyki na /glos.
export default function SeekBar({ t, dur, buffered = 0, onSeek, thick = false }) {
  const box = useRef(null);
  const [drag, setDrag] = useState(null);
  const [hover, setHover] = useState(null);
  const ok = dur > 0;
  const at = (e) => {
    const r = box.current.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
  };
  const shown = drag ?? t;
  const pct = ok ? Math.min(100, (shown / dur) * 100) : 0;
  const bufPct = ok ? Math.min(100, (buffered / dur) * 100) : 0;
  const tip = drag ?? hover;

  const down = (e) => { if (!ok) return; e.currentTarget.setPointerCapture?.(e.pointerId); setDrag(at(e)); };
  const move = (e) => { if (!ok) return; const v = at(e); if (drag != null) setDrag(v); else if (e.pointerType === "mouse") setHover(v); };
  const up = () => { if (drag == null) return; onSeek(drag); setDrag(null); };
  const key = (e) => {
    if (!ok) return;
    const map = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 };
    let v = null;
    if (e.key in map) v = t + map[e.key];
    else if (e.key === "Home") v = 0;
    else if (e.key === "End") v = dur - 1;
    if (v == null) return;
    e.preventDefault();
    onSeek(Math.max(0, Math.min(dur, v)));
  };

  return (
    <div className={`group relative bg-[#2A2A2D] ${thick ? "h-1 rounded-full" : "h-[3px]"}`}>
      <div className={`pointer-events-none absolute inset-y-0 left-0 bg-white/15 ${thick ? "rounded-full" : ""}`} style={{ width: `${bufPct}%` }} />
      <div className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 transition-[height] ${thick
        ? (drag != null ? "h-1.5" : "h-1 group-hover:h-1.5")
        : (drag != null ? "h-[5px]" : "h-[3px] group-hover:h-[5px]")}`}>
        <div className={`h-full bg-exm-gold ${thick ? "rounded-full" : ""}`} style={{ width: `${pct}%` }} />
      </div>
      {ok && (
        <span className={`pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-exm-gold shadow transition-opacity ${drag != null ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"}`} style={{ left: `${pct}%` }} />
      )}
      {tip != null && ok && (
        <span className="pointer-events-none absolute bottom-3 -translate-x-1/2 rounded bg-exm-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-exm-ivory digits shadow" style={{ left: `${(tip / dur) * 100}%` }}>{fmtT(tip)}</span>
      )}
      <div
        ref={box} role="slider" tabIndex={ok ? 0 : -1} aria-label="Przewiń nagranie"
        aria-valuemin={0} aria-valuemax={Math.round(dur || 0)} aria-valuenow={Math.round(shown || 0)}
        aria-valuetext={`${fmtT(shown)} z ${ok ? fmtT(dur) : "nieznanej długości"}`} aria-disabled={!ok}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} onPointerLeave={() => setHover(null)} onKeyDown={key}
        className={`absolute inset-x-0 -top-2 h-[19px] touch-none outline-none ${ok ? "cursor-pointer" : "cursor-default"} focus-visible:ring-1 focus-visible:ring-exm-gold`}
      />
    </div>
  );
}