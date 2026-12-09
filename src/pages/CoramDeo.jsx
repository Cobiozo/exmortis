import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ExternalLink, Maximize2, Music } from "lucide-react";
import { useCisza, useWarsawDay, KATEGORIA, PORA } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Hero, Section, SectionHead, TrescRow, oprawa } from "@/components/exmortis/cisza2/ui";
import Liturgia from "@/components/exmortis/cisza2/Liturgia";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo — chrześcijańska część CISZY (9.12.2026; wygląd jak w Głosie: baner, okładki w siatce). Sekcje pokazują się tylko, gdy mają opublikowaną treść.
// Kolejność: Dzisiaj (liturgia) → AETERNUM (tryb skupienia) → Rytm dnia → Modlitwy → Lectio divina → Liturgia Godzin.
const ORDER_KAT = ["rozaniec", "koronka", "apel", "tematyczna", "rozwazanie", "inne", ""];

export default function CoramDeo() {
  const { data } = useCisza();
  const day = useWarsawDay();
  usePageMeta({ canonical: "/cisza/coram-deo" });
  const coram = (data?.tresci || []).filter((t) => t.przestrzen === "coram");
  const rytm = Object.keys(PORA).map((p) => [p, coram.filter((t) => t.pora === p)]).filter(([, l]) => l.length);
  const modlitwy = coram.filter((t) => ["modlitwa", "rozwazanie"].includes(t.typ) && !t.pora);
  const grupy = ORDER_KAT.map((k) => [k, modlitwy.filter((t) => (t.kategoria || "") === k)]).filter(([, l]) => l.length);
  const lectio = coram.filter((t) => t.typ === "lectio");
  const ae = data?.aeternum;
  const u = data?.ustawienia || {};

  return (
    <CiszaPage wide>
      <Back label="Cisza" />
      <Hero img={oprawa(data, "krzy")} eyebrow="Coram Deo · przestrzeń chrześcijańska" title="W obecności Boga" lead="Słowo na dziś, pieśń, modlitwa. Zatrzymaj się na tyle, na ile możesz.">
        <a href="#dzisiaj" className="btn-relic !min-h-11 !px-5 !py-2 text-[15px]"><BookOpen className="h-4 w-4" aria-hidden="true" /> Słowo na dziś</a>
        {ae && <a href="#aeternum" className="btn-ghost !min-h-11 !px-5 !py-2 text-[15px]"><Music className="h-4 w-4" aria-hidden="true" /> Pieśni AETERNUM</a>}
      </Hero>

      <section id="dzisiaj" aria-labelledby="dzisiaj-h" className="scroll-mt-[calc(var(--exm-header-h)+16px)]">
        <SectionHead id="dzisiaj-h" title="Dzisiaj" lead="Czytania i liturgia dnia według kalendarza liturgicznego." />
        <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-5 sm:p-7">
          <Liturgia day={day} wersja="skrot" widget={!!u.widget} />
          {u.widget && <Link to="/cisza/coram-deo/liturgia" className="mt-4 inline-flex min-h-11 items-center gap-2 text-[14px] font-medium text-exm-gold hover:underline">Pełne czytania i Ewangelia <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}
        </div>
      </section>

      {ae && (
        <section id="aeternum" aria-labelledby="aeternum-h" className="scroll-mt-[calc(var(--exm-header-h)+16px)]">
          <SectionHead id="aeternum-h" title="AETERNUM — pieśni w trybie skupienia" to={ae.path} more="Album w Głosie"
            lead="Wybierz pieśń. Tekst, wybrany przez Ciebie obraz i cisza wokół. Nic nie gra, dopóki nie klikniesz." />
          <ol className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {ae.songs.map((s, i) => (
              <li key={s.id}>
                <Link to={`/cisza/coram-deo/aeternum/${s.slug}`} className="group block focus-visible:outline-none" aria-label={`${s.tytul} — tryb skupienia`}>
                  <span className="relative block aspect-square overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface-2 group-hover:border-exm-gold-line group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-exm-gold">
                    {s.okladka ? <img src={s.okladka} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
                      : <span className="grid h-full w-full place-items-center"><Music className="h-8 w-8 text-exm-gold" aria-hidden="true" /></span>}
                    <span className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-exm-bg/70 via-transparent to-transparent p-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
                      <span className="inline-flex items-center gap-1.5 rounded-exm-pill bg-exm-gold px-3 py-1.5 text-[12.5px] font-medium text-exm-bg"><Maximize2 className="h-3.5 w-3.5" /> Skupienie</span>
                    </span>
                  </span>
                  <span className="mt-2.5 block truncate font-exm-serif text-[18px] text-exm-ivory group-hover:text-exm-gold">{s.tytul}</span>
                  <span className="block text-[13px] text-exm-muted digits">{String(i + 1).padStart(2, "0")}{s.dlugosc_s ? ` · ${Math.floor(s.dlugosc_s / 60)}:${String(s.dlugosc_s % 60).padStart(2, "0")}` : ""}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {rytm.length > 0 && (
        <Section id="rytm" title="Rytm dnia" lead="Krótko rano, w ciągu dnia i wieczorem.">
          <div className="grid gap-4 md:grid-cols-3">
            {rytm.map(([p, l]) => (
              <div key={p} className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4">
                <p className="exm-eyebrow">{PORA[p]}</p>
                <ul className="divide-y divide-exm-line">{l.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
              </div>
            ))}
          </div>
        </Section>
      )}

      {grupy.length > 0 && (
        <Section id="modlitwy" title="Modlitwy i rozważania" lead="Teksty tradycyjne i autorskie rozważania są oznaczone przy każdej pozycji.">
          {grupy.map(([k, l]) => (
            <div key={k || "bez"} className="space-y-1">
              {grupy.length > 1 && <h3 className="text-[15px] font-semibold text-exm-ivory">{KATEGORIA[k] || "Pozostałe"}</h3>}
              <ul className="divide-y divide-exm-line">{l.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
            </div>
          ))}
        </Section>
      )}

      {lectio.length > 0 && (
        <Section id="lectio" title="Lectio divina" lead="Czytanie, rozważanie, modlitwa i kontemplacja — z jednym krokiem na dziś. Twoje myśli zostają przy Tobie.">
          <ul className="divide-y divide-exm-line">{lectio.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
        </Section>
      )}

      <a href="https://brewiarz.pl" target="_blank" rel="noopener noreferrer" className="group flex items-center gap-4 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-5 hover:border-exm-gold-line">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-exm-gold-line text-exm-gold"><BookOpen className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-exm-serif text-[20px] text-exm-ivory group-hover:text-exm-gold">Liturgia Godzin</span>
          <span className="block text-[14px] text-exm-muted">Brewiarz na każdy dzień — zewnętrzne źródło, brewiarz.pl.</span>
        </span>
        <ExternalLink className="h-4 w-4 shrink-0 text-exm-muted group-hover:text-exm-gold" aria-hidden="true" />
      </a>

      {coram.length === 0 && (
        <p className="text-[14px] text-exm-muted">Modlitwy i rozważania w nagraniach pojawią się tu stopniowo.</p>
      )}
    </CiszaPage>
  );
}
