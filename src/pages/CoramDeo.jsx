import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink, Music } from "lucide-react";
import { useCisza, useWarsawDay, KATEGORIA, PORA, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Head, Section, TrescRow } from "@/components/exmortis/cisza2/ui";
import Liturgia from "@/components/exmortis/cisza2/Liturgia";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo — katolicka część CISZY (9.12.2026). Sekcje pokazują się tylko, gdy mają opublikowaną treść.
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
      <Head eyebrow="Coram Deo · przestrzeń katolicka" title="W obecności Boga" lead="Słowo na dziś, pieśń, modlitwa. Zatrzymaj się na tyle, na ile możesz." />

      <Section id="dzisiaj" title="Dzisiaj" lead="Liturgia dnia według kalendarza Kościoła w Polsce.">
        <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-5 sm:p-6">
          <Liturgia day={day} wersja="skrot" widget={!!u.widget} />
          <Link to="/cisza/coram-deo/liturgia" className="mt-4 inline-flex min-h-11 items-center gap-2 text-[14px] font-medium text-exm-gold hover:underline">Czytania i Ewangelia dnia <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
      </Section>

      {ae && (
        <Section id="aeternum" title="AETERNUM — pieśni w trybie skupienia" lead="Wybierz pieśń. Obok tekst, w tle wybrany przez Ciebie obraz. Nic nie gra, dopóki nie klikniesz.">
          <ol className="grid gap-3 sm:grid-cols-2">
            {ae.songs.map((s, i) => (
              <li key={s.id}>
                <Link to={`/cisza/coram-deo/aeternum/${s.slug}`} className="group flex items-center gap-4 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-3 hover:border-exm-gold-line">
                  {s.okladka ? <img src={s.okladka} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-md object-cover" />
                    : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-md bg-exm-surface-2"><Music className="h-6 w-6 text-exm-gold" aria-hidden="true" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-exm-muted">{String(i + 1).padStart(2, "0")}{s.dlugosc_s ? ` · ${Math.floor(s.dlugosc_s / 60)}:${String(s.dlugosc_s % 60).padStart(2, "0")}` : ""}</span>
                    <span className="block truncate font-exm-serif text-[19px] text-exm-ivory group-hover:text-exm-gold">{s.tytul}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-exm-muted group-hover:text-exm-gold" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
          <Link to={ae.path} className="inline-flex min-h-11 items-center gap-2 text-[14px] text-exm-muted hover:text-exm-ivory">Cały album w Głosie <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </Section>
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

      <Section id="liturgia-godzin" title="Liturgia Godzin" lead="Brewiarz na każdy dzień prowadzi zaufane, zewnętrzne źródło.">
        <a href="https://brewiarz.pl" target="_blank" rel="noopener noreferrer" className="btn-ghost inline-flex items-center gap-2 !px-4 !py-2 text-[14px]">Otwórz brewiarz.pl <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
      </Section>

      {coram.length === 0 && (
        <p className="text-[14px] text-exm-muted">Modlitwy i rozważania w nagraniach pojawią się tu stopniowo.</p>
      )}
      {false && treschPath}
    </CiszaPage>
  );
}
