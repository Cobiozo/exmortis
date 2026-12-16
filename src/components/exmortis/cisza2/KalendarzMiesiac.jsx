import React, { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { KOLOR, ROKI, fmtDay, useRok } from "./liturgia";

// Widok miesiąca (16.12.2026): siatka pon–niedz, kropki koloru liturgicznego, wyróżnione niedziele i uroczystości.
// Klawiatura: każdy dzień jest przyciskiem; zaznaczony dzień ma aria-pressed, dzisiejszy — aria-current="date".
const DNI = ["pon", "wt", "śr", "czw", "pt", "sob", "niedz"];
const pad = (n) => String(n).padStart(2, "0");
const STOP_OPIS = { U: "uroczystość", S: "święto", N: "niedziela" };

export default function KalendarzMiesiac({ rok, miesiac, wybrany, dzis, onWybierz, onMiesiac }) {
  const { rok: dane, stan } = useRok(rok);
  const komorki = useMemo(() => {
    const pierwszy = new Date(Date.UTC(rok, miesiac - 1, 1));
    const przes = (pierwszy.getUTCDay() + 6) % 7;
    const ile = new Date(Date.UTC(rok, miesiac, 0)).getUTCDate();
    return [...Array(przes).fill(null), ...Array.from({ length: ile }, (_, i) => `${rok}-${pad(miesiac)}-${pad(i + 1)}`)];
  }, [rok, miesiac]);
  const tytul = new Intl.DateTimeFormat("pl-PL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(rok, miesiac - 1, 15)));
  const minRok = ROKI[0], maxRok = ROKI[ROKI.length - 1];
  const mozeWstecz = rok > minRok || miesiac > 1;
  const mozeDalej = rok < maxRok || miesiac < 12;
  const przesun = (n) => { const t = new Date(Date.UTC(rok, miesiac - 1 + n, 1)); onMiesiac(t.getUTCFullYear(), t.getUTCMonth() + 1); };
  const btn = "grid h-11 w-11 place-items-center rounded-full border border-exm-line text-exm-ivory hover:border-exm-gold-line hover:text-exm-gold disabled:opacity-35 disabled:hover:border-exm-line disabled:hover:text-exm-ivory";

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={btn} onClick={() => przesun(-1)} disabled={!mozeWstecz} aria-label="Poprzedni miesiąc"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
        <h2 className="min-w-0 flex-1 text-center font-exm-serif text-[21px] text-exm-ivory first-letter:uppercase" aria-live="polite">{tytul}</h2>
        <button type="button" className={btn} onClick={() => przesun(1)} disabled={!mozeDalej} aria-label="Następny miesiąc"><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
      </div>
      <div className="mt-2 flex justify-center">
        <button type="button" onClick={() => onWybierz(dzis)} disabled={wybrany === dzis}
          className="inline-flex min-h-9 items-center rounded-exm-pill border border-exm-gold-line px-4 text-[13.5px] text-exm-gold hover:bg-exm-gold hover:text-exm-bg disabled:border-exm-line disabled:text-exm-muted disabled:hover:bg-transparent">Dzisiaj</button>
      </div>

      <div role="grid" aria-label={`Kalendarz liturgiczny: ${tytul}`} className="mt-4">
        <div role="row" className="grid grid-cols-7 gap-1 text-center text-[11.5px] uppercase tracking-wide text-exm-muted">
          {DNI.map((d, i) => <span role="columnheader" key={d} className={i === 6 ? "text-exm-gold/80" : ""}>{d}</span>)}
        </div>
        <div role="row" className="mt-1 grid grid-cols-7 gap-1">
          {komorki.map((d, i) => {
            if (!d) return <span key={`p${i}`} role="gridcell" aria-hidden="true" />;
            const r = dane?.dni?.[d];
            const wyr = r && ["U", "S", "N"].includes(r.r);
            const opis = r ? `${fmtDay(d)}, ${r.n}${(r.k || []).length ? `, kolor ${r.k.map((k) => KOLOR[k]?.nazwa).join(" lub ")}` : ""}` : fmtDay(d);
            const sel = d === wybrany, now = d === dzis;
            return (
              <span role="gridcell" key={d}>
                <button type="button" onClick={() => onWybierz(d)} aria-pressed={sel} aria-current={now ? "date" : undefined} aria-label={opis} title={r?.n || ""}
                  className={`relative flex aspect-square w-full min-h-10 flex-col items-center justify-center gap-1 rounded-lg border text-[14px] transition-colors
                    ${sel ? "border-exm-gold bg-exm-gold/10 text-exm-gold" : now ? "border-exm-gold-line text-exm-ivory" : "border-transparent text-exm-ivory/90 hover:border-exm-line-strong"}
                    ${wyr ? "font-semibold" : ""}`}>
                  <span className="digits leading-none">{Number(d.slice(8))}</span>
                  <span className="flex h-2 items-center gap-0.5" aria-hidden="true">
                    {(r?.k || []).slice(0, 2).map((k) => <span key={k} className="h-1.5 w-1.5 rounded-full ring-1 ring-exm-line-strong" style={{ background: KOLOR[k]?.hex }} />)}
                  </span>
                  {wyr && <span className="sr-only"> ({STOP_OPIS[r.r]})</span>}
                </button>
              </span>
            );
          })}
        </div>
      </div>
      {stan === "brak" && <p className="mt-3 text-[13.5px] text-exm-muted">Dla tego roku nie mamy jeszcze danych kalendarza.</p>}

      <div className="mt-4 border-t border-exm-line pt-3">
        <p className="sr-only">Legenda kolorów liturgicznych</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-exm-muted">
          {["f", "b", "z", "c", "r", "k"].map((k) => (
            <li key={k} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-exm-line-strong" style={{ background: KOLOR[k].hex }} />{KOLOR[k].nazwa}</li>
          ))}
          <li className="inline-flex items-center gap-1.5"><span className="font-semibold text-exm-ivory">12</span> niedziela, święto lub uroczystość</li>
        </ul>
      </div>
    </div>
  );
}
