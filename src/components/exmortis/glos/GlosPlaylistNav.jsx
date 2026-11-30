import React from "react";
import { ListMusic } from "lucide-react";

// Sekcja „Playlisty” (30.11.2026): nawigacja biblioteki. „Wszystkie utwory” zawsze pierwsze, dalej kolejność z panelu.
// Telefon: przewijanie w poziomie; komputer: zawijanie. Wybór playlisty nie zatrzymuje grającego utworu.
export default function GlosPlaylistNav({ pls, sel, onSel, total, countOf }) {
  const items = [{ id: "", nazwa: "Wszystkie utwory", n: total }, ...pls.map((x) => ({ id: x.id, nazwa: x.nazwa, n: countOf(x) }))];
  return (
    <div>
      <p className="exm-eyebrow mb-2.5">Playlisty</p>
      <div className="-mx-5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex w-max gap-2 sm:w-auto sm:flex-wrap" role="group" aria-label="Playlisty">
          {items.map((x) => {
            const on = sel === x.id;
            return (
              <button key={x.id || "all"} type="button" onClick={() => onSel(x.id)} aria-pressed={on}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-[var(--exm-r-field)] border px-3.5 text-[14px] font-medium transition-colors ${on
                  ? "border-exm-gold-line bg-[#C9A24A]/[0.08] text-exm-ivory"
                  : "border-exm-line bg-exm-bg/40 text-exm-muted hover:border-exm-line-strong hover:text-exm-ivory"}`}>
                <ListMusic className={`h-4 w-4 ${on ? "text-exm-gold" : "opacity-60"}`} aria-hidden="true" />
                {x.nazwa}
                <span className={`font-mono text-[11px] digits ${on ? "text-exm-gold" : "opacity-60"}`}>{x.n}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}