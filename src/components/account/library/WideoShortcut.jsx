import React from "react";
import { Link } from "react-router-dom";
import { Play, Video } from "lucide-react";
import { useWideo } from "@/components/exmortis/glos/center/GlosWideo";

// Skrót w Moim koncie → Biblioteka (6.12.2026, decyzja Dawida): filmy są w Głosie → Wideo,
// tutaj tylko kafelek z liczbą filmów i „Oglądaj dalej” (miejsce zapamiętane w tej przeglądarce).
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A24A]";
const posOf = (id) => { try { return Number(localStorage.getItem(`wideo_pos_${id}`)) || 0; } catch { return 0; } };
const filmy = (n) => (n === 1 ? "film" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "filmy" : "filmów");

export default function WideoShortcut() {
  const { data } = useWideo();
  const items = data?.items || [];
  if (!items.length) return null;
  const started = items.find((v) => posOf(v.id) > 30);
  return (
    <section className="border border-[#C9A24A]/40 bg-[#C9A24A]/[0.04] p-5 sm:p-6 flex flex-wrap items-center gap-5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[#C9A24A]/50 text-[#C9A24A]"><Video className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-[#C9A24A]">Głos · Wideo</p>
        <h2 className="shop-heading text-xl sm:text-2xl text-[#F5EFE1] mt-1">Wideo w Głosie</h2>
        <p className="font-body text-[15px] text-foreground/60 mt-1">
          {started ? `Zaczęte: ${started.tytul}` : `${items.length} ${filmy(items.length)} — oglądaj we własnym tempie.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {started && (
          <Link to={`/glos/wideo/${started.slug}`} className={`btn-relic !px-4 !py-2 text-[14px] inline-flex items-center gap-2 ${FOCUS}`}>
            <Play className="h-4 w-4" aria-hidden="true" /> Oglądaj dalej
          </Link>
        )}
        <Link to="/glos/wideo" className={`btn-ghost !px-4 !py-2 text-[14px] ${FOCUS}`}>
          {started ? "Wszystkie filmy" : "Zobacz filmy"}
        </Link>
      </div>
    </section>
  );
}