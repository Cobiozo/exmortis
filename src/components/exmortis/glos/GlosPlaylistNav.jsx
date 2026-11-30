import React from "react";
import { Check, ListMusic } from "lucide-react";

// Sekcja „Playlisty” (30.11.2026): wszystkie playlisty widoczne naraz, bez przewijania w bok.
// Telefon: jedna pod drugą; szerszy ekran: dwie kolumny. „Wszystkie utwory” zawsze pierwsze, dalej kolejność z panelu.
export default function GlosPlaylistNav({ pls, sel, onSel, total, countOf }) {
  const items = [{ id: "", nazwa: "Wszystkie utwory", n: total }, ...pls.map((x) => ({ id: x.id, nazwa: x.nazwa, n: countOf(x) }))];
  return (
    <div>
      <p className="exm-eyebrow mb-2.5">Playlisty <span className="text-exm-muted">· {items.length}</span></p>
      <div className="grid grid-cols-1 gap-2" role="group" aria-label="Playlisty">
        {items.map((x) => {
          const on = sel === x.id;
          return (
            <button key={x.id || "all"} type="button" onClick={() => onSel(x.id)} aria-pressed={on}
              className={`flex min-h-12 w-full items-center gap-3 rounded-[var(--exm-r-field)] border px-3.5 text-left transition-colors ${on
                ? "border-exm-gold bg-[#C9A24A]/[0.12] text-exm-ivory"
                : "border-exm-line-strong bg-exm-surface-2 text-exm-text hover:border-exm-gold-line hover:text-exm-ivory"}`}>
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${on ? "bg-exm-gold text-exm-bg" : "bg-exm-bg text-exm-gold"}`}>
                {on ? <Check className="h-4 w-4" aria-hidden="true" /> : <ListMusic className="h-4 w-4" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1 break-words py-2 text-[15px] leading-snug font-medium">{x.nazwa}</span>
              <span className={`shrink-0 text-[13px] digits ${on ? "text-exm-gold" : "text-exm-muted"}`}>{x.n} {x.n === 1 ? "utwór" : "utw."}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}