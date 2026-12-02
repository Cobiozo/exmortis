import React from "react";
import { X } from "lucide-react";
import { usePodcastPlayer } from "./PlayerContext";

// Kolejka (2.12.2026, etap 3): „Teraz” i „Następne” w kolejności odtwarzania (także przy losowaniu).
// Kliknięcie uruchamia pozycję, „×” usuwa ją z kolejki. Pusta kolejka — krótka podpowiedź.
export default function PlayerQueue({ title = true }) {
  const p = usePodcastPlayer();
  if (!p?.ep) return null;
  const next = (p.upcoming?.() || []).filter((x) => x.audio);
  const row = (x, on) => (
    <li key={x.id} className="flex items-center">
      <button type="button" onClick={() => (on ? p.toggle() : p.play(x, 0))} aria-current={on ? "true" : undefined}
        className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left text-[14px] hover:bg-exm-surface ${on ? "text-exm-gold" : "text-exm-ivory"}`}>
        {x.okladka ? <img src={x.okladka} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded object-cover" /> : <span className="h-9 w-9 shrink-0 rounded bg-exm-surface-2" />}
        <span className="min-w-0 flex-1 truncate">{x.numer != null ? `#${x.numer} · ` : ""}{x.tytul}</span>
        {on && <span className="shrink-0 text-[11px] text-exm-gold">{p.playing ? "Teraz gra" : "Wstrzymane"}</span>}
      </button>
      {!on && (
        <button type="button" onClick={() => p.dequeue(x.id)} aria-label={`Usuń z kolejki: ${x.tytul}`}
          className="grid h-11 w-11 shrink-0 place-items-center text-exm-muted hover:text-exm-ivory"><X className="h-4 w-4" aria-hidden="true" /></button>
      )}
    </li>
  );
  return (
    <div>
      {title && <p className="exm-eyebrow mb-2">Kolejka</p>}
      <ol className="divide-y divide-[rgba(255,255,255,0.06)] overflow-hidden rounded-[var(--exm-r-field)] border border-exm-line">{row(p.ep, true)}</ol>
      <p className="mb-2 mt-4 text-[12.5px] text-exm-muted">Następne{next.length ? ` (${next.length})` : ""}</p>
      {next.length ? (
        <ol className="divide-y divide-[rgba(255,255,255,0.06)] overflow-hidden rounded-[var(--exm-r-field)] border border-exm-line">{next.map((x) => row(x, false))}</ol>
      ) : <p className="text-[13px] text-exm-muted">Kolejka jest pusta. Dodawaj utwory z menu „⋯” przy utworze albo włącz cały album.</p>}
    </div>
  );
}
