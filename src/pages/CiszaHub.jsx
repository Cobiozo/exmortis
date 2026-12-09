import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, BookOpen, Church, Headphones, Hourglass } from "lucide-react";
import { useCisza, TYP, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { CiszaPage, Hero, SectionHead, oprawa } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza — wejście do przestrzeni CISZA (9.12.2026, warstwa wizualna jak w Głosie: baner z obrazem, karty z obrazem).
// Bezpłatna, bez konta, bez dźwięku na wejściu i bez sprzedaży.
// Karty Medytacji i Dobrego słowa pokazują się same, gdy w panelu jest opublikowana treść (bez pustych sekcji).
// Stare linki do minutnika (/cisza?min=…) prowadzą wprost do Chwili ciszy.

function SpaceCard({ to, img, icon: Icon, eyebrow, title, children, cta = "Wejdź" }) {
  return (
    <Link to={to} className="group grid overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface transition-colors hover:border-exm-gold-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-exm-gold sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="relative aspect-[16/9] overflow-hidden bg-exm-surface-2 sm:aspect-auto sm:min-h-[220px]">
        {img
          ? <img src={img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
          : <span className="absolute inset-0 grid place-items-center"><Icon className="h-10 w-10 text-exm-gold/70" aria-hidden="true" /></span>}
        <span className="absolute inset-0 bg-gradient-to-t from-exm-bg/60 to-transparent sm:bg-gradient-to-r sm:from-transparent sm:to-exm-surface/40" aria-hidden="true" />
      </div>
      <div className="flex flex-col p-5 sm:p-7">
        <p className="exm-eyebrow flex items-center gap-2"><Icon className="h-4 w-4" aria-hidden="true" /> {eyebrow}</p>
        <h3 className="mt-2 font-exm-serif text-[26px] leading-snug text-exm-ivory">{title}</h3>
        <div className="mt-2 text-[15px] leading-relaxed text-exm-muted">{children}</div>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-[14px] font-medium text-exm-gold">{cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
      </div>
    </Link>
  );
}

export default function CiszaHub() {
  const location = useLocation();
  const { data } = useCisza();
  usePageMeta({ canonical: "/cisza" });
  if (new URLSearchParams(location.search).has("min")) return <Navigate to={`/cisza/chwila${location.search}`} replace />;

  const tresci = data?.tresci || [];
  const med = tresci.filter((t) => t.typ === "medytacja");
  const slowa = tresci.filter((t) => t.typ === "dobre_slowo");
  const slowo = slowa[0];
  const pill = "inline-flex min-h-11 items-center rounded-exm-pill border border-exm-line-strong bg-exm-bg/40 px-4 text-[14px] text-exm-ivory backdrop-blur-sm hover:border-exm-gold-line hover:text-exm-gold";

  return (
    <CiszaPage wide>
      <Hero img={oprawa(data, "świec", "swiec")} eyebrow="Cisza" title="Zatrzymaj się na chwilę."
        lead="Bezpłatna przestrzeń, bez konta i bez pośpiechu. Kilka minut ciszy albo czas w obecności Boga — wybierz to, czego teraz potrzebujesz.">
        <Link to="/cisza/chwila" className="btn-relic !min-h-11 !px-5 !py-2 text-[15px]"><Hourglass className="h-4 w-4" aria-hidden="true" /> Zacznij chwilę ciszy</Link>
        <span className="flex gap-2" aria-label="Szybki start">
          {[3, 5, 10].map((m) => <Link key={m} to={`/cisza/chwila?min=${m}&src=cisza`} className={pill} aria-label={`Chwila ciszy, ${m} minut`}>{m} min</Link>)}
        </span>
      </Hero>

      <section aria-labelledby="przestrzenie-h">
        <SectionHead id="przestrzenie-h" title="Przestrzenie" />
        <div className="space-y-5">
          <SpaceCard to="/cisza/coram-deo" img={oprawa(data, "krzy")} icon={Church} eyebrow="Coram Deo · przestrzeń chrześcijańska" title="W obecności Boga">
            Liturgia dnia i pieśni AETERNUM w trybie skupienia{tresci.some((t) => t.przestrzen === "coram") ? ", modlitwy i rozważania" : ""}. Zatrzymaj się na tyle, na ile możesz.
          </SpaceCard>
          {med.length > 0 && (
            <SpaceCard to="/cisza/medytacje" img={oprawa(data, "wnętrz", "wnetrz", "świat")} icon={Headphones} eyebrow={TYP.medytacja.lista} title="Posłuchaj i odetchnij">
              {med.length === 1 ? "Jedno nagranie" : `${med.length} nagrania`} prowadzone głosem — od kilku do kilkunastu minut.
            </SpaceCard>
          )}
          {slowo && (
            <SpaceCard to={slowa.length > 1 ? "/cisza/dobre-slowo" : treschPath(slowo)} img={oprawa(data, "adorac", "świat")} icon={BookOpen} eyebrow={TYP.dobre_slowo.lista} title={slowo.tytul} cta={slowa.length > 1 ? "Wszystkie" : "Czytaj"}>
              {(slowo.opis || slowo.tekst) && <p className="line-clamp-3 font-exm-serif text-[17px] italic text-[#efe7d6]">{slowo.opis || slowo.tekst}</p>}
            </SpaceCard>
          )}
        </div>
      </section>

      <p className="border-t border-exm-line pt-6 text-[13px] text-exm-muted">
        CISZA jest bezpłatna i działa bez konta. Nie zapisujemy, co tu wybierasz.
      </p>
    </CiszaPage>
  );
}
