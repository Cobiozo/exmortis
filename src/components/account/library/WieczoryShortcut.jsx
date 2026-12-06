import React from "react";
import { Link } from "react-router-dom";
import { Play, Video } from "lucide-react";
import { useWieczory } from "@/components/exmortis/glos/center/GlosWieczory";

// Skrót w Moim koncie → Biblioteka (6.12.2026, decyzja Dawida): nagrania Wieczorów powrotu zostają w Głosie → Wieczory,
// tutaj tylko kafelek z liczbą nagrań i „Oglądaj dalej” (miejsce w nagraniu zapamiętane w tej przeglądarce).
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A24A]";
const posOf = (id) => { try { return Number(localStorage.getItem(`wiecz_pos_${id}`)) || 0; } catch { return 0; } };
const nagrania = (n) => (n === 1 ? "nagranie" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "nagrania" : "nagrań");

export default function WieczoryShortcut() {
  const { data } = useWieczory();
  const items = data?.items || [];
  if (!items.length) return null;
  const started = items.find((v) => posOf(v.id) > 30);
  return (
    <section className="border border-[#C9A24A]/40 bg-[#C9A24A]/[0.04] p-5 sm:p-6 flex flex-wrap items-center gap-5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[#C9A24A]/50 text-[#C9A24A]"><Video className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-[#C9A24A]">Głos · Wieczory</p>
        <h2 className="shop-heading text-xl sm:text-2xl text-[#F5EFE1] mt-1">Nagrania Wieczorów powrotu</h2>
        <p className="font-body text-[15px] text-foreground/60 mt-1">
          {started ? `Zaczęte: ${started.title}` : `${items.length} ${nagrania(items.length)} — oglądaj we własnym tempie.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {started && (
          <Link to={`/glos/wieczory/${started.slug}`} className={`btn-relic !px-4 !py-2 text-[14px] inline-flex items-center gap-2 ${FOCUS}`}>
            <Play className="h-4 w-4" aria-hidden="true" /> Oglądaj dalej
          </Link>
        )}
        <Link to="/glos/wieczory" className={`btn-ghost !px-4 !py-2 text-[14px] ${FOCUS}`}>
          {started ? "Wszystkie nagrania" : "Zobacz nagrania"}
        </Link>
      </div>
    </section>
  );
}
