import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, BookOpen, Church, Headphones, Hourglass } from "lucide-react";
import { useCisza, TYP, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { CiszaPage, Head } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza — wejście do przestrzeni CISZA (9.12.2026). Bezpłatna, bez konta, bez dźwięku na wejściu i bez sprzedaży.
// Karty Medytacji i Dobrego słowa pokazują się same, gdy w panelu jest opublikowana treść (bez pustych sekcji).
// Stare linki do minutnika (/cisza?min=…) prowadzą wprost do Chwili ciszy.
export default function CiszaHub() {
  const location = useLocation();
  const { data } = useCisza();
  usePageMeta({ canonical: "/cisza" });
  if (new URLSearchParams(location.search).has("min")) return <Navigate to={`/cisza/chwila${location.search}`} replace />;

  const tresci = data?.tresci || [];
  const med = tresci.filter((t) => t.typ === "medytacja");
  const slowa = tresci.filter((t) => t.typ === "dobre_slowo");
  const slowo = slowa[0];
  const card = "group flex h-full flex-col rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-6 transition-colors hover:border-exm-gold-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-exm-gold";
  const go = <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-[14px] font-medium text-exm-gold">Wejdź <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>;

  return (
    <CiszaPage wide>
      <Head eyebrow="Cisza" title="Zatrzymaj się na chwilę." lead="Bezpłatna przestrzeń, bez konta i bez pośpiechu. Wybierz to, czego teraz potrzebujesz." />

      {/* Jeden dominujący wybór: Chwila ciszy. */}
      <section aria-labelledby="chwila-h" className="relative overflow-hidden rounded-[var(--exm-r-card)] border border-exm-gold-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-md">
            <p className="exm-eyebrow flex items-center gap-2"><Hourglass className="h-4 w-4" aria-hidden="true" /> Chwila ciszy</p>
            <h2 id="chwila-h" className="mt-2 font-exm-serif text-[28px] leading-tight text-exm-ivory">Kilka minut tylko dla Ciebie.</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-exm-muted">Minutnik bez muzyki i bez powiadomień. Wybierz czas, usiądź wygodnie, oddychaj.</p>
          </div>
          <div className="flex flex-col gap-3 sm:items-end">
            <Link to="/cisza/chwila" className="btn-relic inline-flex items-center justify-center gap-2 !px-6 !py-3 text-[15px]">Zacznij chwilę ciszy</Link>
            <div className="flex gap-2" aria-label="Szybki start">
              {[3, 5, 10].map((m) => <Link key={m} to={`/cisza/chwila?min=${m}&src=cisza`} className="inline-flex min-h-10 items-center rounded-exm-pill border border-exm-line-strong px-4 text-[13px] text-exm-ivory hover:border-exm-gold-line hover:text-exm-gold">{m} min</Link>)}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <Link to="/cisza/coram-deo" className={card}>
          <p className="exm-eyebrow flex items-center gap-2"><Church className="h-4 w-4" aria-hidden="true" /> Coram Deo · przestrzeń katolicka</p>
          <h2 className="mt-2 font-exm-serif text-[24px] leading-snug text-exm-ivory">W obecności Boga</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-exm-muted">Liturgia dnia, pieśni AETERNUM w trybie skupienia{tresci.some((t) => t.przestrzen === "coram") ? ", modlitwy i rozważania" : ""}.</p>
          {go}
        </Link>
        {med.length > 0 && (
          <Link to="/cisza/medytacje" className={card}>
            <p className="exm-eyebrow flex items-center gap-2"><Headphones className="h-4 w-4" aria-hidden="true" /> {TYP.medytacja.lista}</p>
            <h2 className="mt-2 font-exm-serif text-[24px] leading-snug text-exm-ivory">Posłuchaj i odetchnij</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-exm-muted">{med.length === 1 ? "Jedno nagranie" : `${med.length} nagrania`} prowadzone głosem — od kilku do kilkunastu minut.</p>
            {go}
          </Link>
        )}
        {slowo && (
          <Link to={slowa.length > 1 ? "/cisza/dobre-slowo" : treschPath(slowo)} className={`${card} ${med.length ? "md:col-span-2" : ""}`}>
            <p className="exm-eyebrow flex items-center gap-2"><BookOpen className="h-4 w-4" aria-hidden="true" /> {TYP.dobre_slowo.lista}</p>
            <h2 className="mt-2 font-exm-serif text-[24px] leading-snug text-exm-ivory">{slowo.tytul}</h2>
            {(slowo.opis || slowo.tekst) && <p className="mt-2 line-clamp-3 font-exm-serif text-[17px] italic leading-relaxed text-[#efe7d6]">{slowo.opis || slowo.tekst}</p>}
            {go}
          </Link>
        )}
      </div>

      <p className="border-t border-exm-line pt-6 text-[13px] text-exm-muted">
        CISZA jest bezpłatna i działa bez konta. Nie zapisujemy, co tu wybierasz. <Link to="/" className="underline-offset-4 hover:text-exm-ivory hover:underline">exmortis.pl</Link>
      </p>
    </CiszaPage>
  );
}
