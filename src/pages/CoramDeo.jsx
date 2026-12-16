import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ChevronDown, ExternalLink, Headphones, Maximize2, Music } from "lucide-react";
import { useCisza, useWarsawDay, KATEGORIA, PORA, rozaniecDzis, treschPath, formatLabels, RODZAJ } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Hero, PlayButton, Section, SectionHead, TrescRow, oprawa } from "@/components/exmortis/cisza2/ui";
import { CZESCI } from "@/components/exmortis/cisza2/modlitwy";
import { OBRAZ_JM, OBRAZ_ROZANIEC } from "@/components/exmortis/cisza2/obrazy";
import DzienLiturgiczny from "@/components/exmortis/cisza2/DzienLiturgiczny";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo — chrześcijańska część CISZY (9.12.2026; wygląd jak w Głosie: baner, okładki w siatce). Sekcje pokazują się tylko, gdy mają opublikowaną treść.
// Kolejność: Dzisiaj (liturgia) → AETERNUM → Rytm dnia → Różaniec → Medytacje chrześcijańskie → Modlitwy → Lectio divina → Liturgia Godzin.
// Każda pozycja może mieć nagranie (Panel → Cisza → Treści) — wtedy obok tytułu pojawia się przycisk odtwarzania.
const ORDER_KAT = ["apel", "tematyczna", "tradycyjne", "rozwazanie", "inne", ""];

// Różaniec i Koronka (9.12.2026): dwie karty prowadzące do stron ROSARIUM i MISERICORDIA oraz od razu do modlitwy.
function ModlitwaKarta({ img, fit, eyebrow, title, sub, start, more }) {
  return (
    <li className="flex overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface">
      <img src={img} alt="" loading="lazy" className={`w-24 shrink-0 bg-black sm:w-32 ${fit === "contain" ? "object-contain" : "object-cover"}`} />
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <p className="text-[12px] uppercase tracking-[0.14em] text-exm-gold">{eyebrow}</p>
        <h3 className="mt-1 font-exm-serif text-[21px] leading-snug text-exm-ivory">{title}</h3>
        {sub && <p className="mt-1 text-[13.5px] text-exm-muted">{sub}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
          <Link to={start} className="btn-relic inline-flex !min-h-11 items-center gap-1.5 !px-4 !py-2 text-[14px]">Módl się <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          <Link to={more} className="inline-flex min-h-11 items-center px-2 text-[14px] text-exm-muted hover:text-exm-gold">Więcej</Link>
        </div>
      </div>
    </li>
  );
}

export default function CoramDeo() {
  const { data } = useCisza();
  const day = useWarsawDay();
  usePageMeta({ canonical: "/cisza/coram-deo" });
  const coram = (data?.tresci || []).filter((t) => t.przestrzen === "coram");
  const rytm = Object.keys(PORA).map((p) => [p, coram.filter((t) => t.pora === p)]).filter(([, l]) => l.length);
  const modlitwy = coram.filter((t) => ["modlitwa", "rozwazanie"].includes(t.typ) && !t.pora && !["rozaniec", "koronka"].includes(t.kategoria));
  const koronka = coram.find((t) => t.kategoria === "koronka");
  const rozaniec = coram.filter((t) => t.kategoria === "rozaniec" && !t.pora);
  const dzis = rozaniecDzis();
  const medytacje = coram.filter((t) => t.typ === "medytacja");
  const grupy = ORDER_KAT.map((k) => [k, modlitwy.filter((t) => (t.kategoria || "") === k)]).filter(([, l]) => l.length);
  const lectio = coram.filter((t) => t.typ === "lectio");
  const ae = data?.aeternum;
  // 16.12.2026: pod liturgią dnia tylko autorskie ROZWAŻANIE (bez modlitw pory dnia, np. „Modlitwa poranna”, które mają własną sekcję).
  // Brak opublikowanego rozważania = brak karty (nie pokazujemy przypadkowej modlitwy jako „na dziś”).
  const reflection = coram.find((item) =>
    item.rodzaj_tekstu === "autorski" && item.typ === "rozwazanie" && !item.pora && item.tekst
  );

  return (
    <CiszaPage wide>
      <Back />
      <Hero img={oprawa(data, "krzy")} eyebrow="Coram Deo · przestrzeń chrześcijańska" title="W obecności Boga" lead="Ewangelia dnia, pieśń, modlitwa. Zatrzymaj się na tyle, na ile możesz.">
        <a href="#dzisiaj" className="btn-relic !min-h-11 !px-5 !py-2 text-[15px]"><BookOpen className="h-4 w-4" aria-hidden="true" /> Ewangelia i liturgia dnia</a>
        {ae && <a href="#aeternum" className="btn-ghost !min-h-11 !px-5 !py-2 text-[15px]"><Music className="h-4 w-4" aria-hidden="true" /> Pieśni AETERNUM</a>}
        {rozaniec.length > 0 && <a href="#rozaniec" className="btn-ghost !min-h-11 !px-5 !py-2 text-[15px]">Różaniec i Koronka</a>}
      </Hero>

      <section id="dzisiaj" aria-labelledby="dzisiaj-h" className="scroll-mt-[calc(var(--exm-header-h)+16px)]">
        <SectionHead id="dzisiaj-h" title="Ewangelia i liturgia dnia" lead="Dzień liturgiczny według kalendarza Kościoła w Polsce i odnośnik do czytań." />
        <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-5 sm:p-7">
          <DzienLiturgiczny day={day} today={day} songs={ae?.songs} />
        </div>
        {reflection && (
          <Link to={treschPath(reflection)} className="mt-4 block rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4 hover:border-exm-gold-line">
            <span className="block text-[13px] text-exm-gold">{`${RODZAJ.autorski} EXMORTIS`}</span>
            <span className="mt-1 flex items-center justify-between gap-2 font-exm-serif text-xl text-exm-ivory">{reflection.tytul}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></span>
          </Link>
        )}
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
        <Section id="rytm" title="Rytm dnia" lead="Krótko rano, w ciągu dnia i wieczorem. Modlitwy autorskie pomagają uświęcać czas; nie zastępują Liturgii Godzin.">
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

      {(rozaniec.length > 0 || koronka) && (
        <Section id="rozaniec" title="Różaniec i Koronka" lead="Modlitwa prowadzona paciorek po paciorku — w swoim tempie, z rozważaniem tajemnic.">
          <ul className="grid gap-4 md:grid-cols-2">
            {rozaniec.length > 0 && <ModlitwaKarta img={OBRAZ_ROZANIEC} eyebrow="ROSARIUM" title="Różaniec Święty" sub={`Na dziś: ${(CZESCI[dzis]?.nazwa || "").toLowerCase()}`} start={`/cisza/coram-deo/rozaniec/modlitwa?czesc=${dzis}`} more="/cisza/coram-deo/rozaniec" />}
            {koronka && <ModlitwaKarta img={OBRAZ_JM} fit="contain" eyebrow="MISERICORDIA" title="Koronka do Miłosierdzia Bożego" sub="Pięć dziesiątek z obrazem Jezusa Miłosiernego." start="/cisza/coram-deo/koronka/modlitwa" more="/cisza/coram-deo/koronka" />}
          </ul>
        </Section>
      )}


      {medytacje.length > 0 && (
        <Section id="medytacje" title="Medytacje chrześcijańskie" lead="Modlitewne spotkanie z Bogiem przez Chrystusa w Duchu Świętym — przy Piśmie Świętym, bez wymuszania emocji ani znaków.">
          <ul className="grid gap-4 md:grid-cols-3">
            {medytacje.map((t) => (
              <li key={t.id} className="flex flex-col rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-5">
                <p className="flex items-center gap-2 text-[13px] text-exm-muted">{t.audio_url ? <Headphones className="h-4 w-4 text-exm-gold" aria-hidden="true" /> : <BookOpen className="h-4 w-4 text-exm-gold" aria-hidden="true" />} {formatLabels(t).join(" · ")}</p>
                <Link to={treschPath(t)} className="mt-2 font-exm-serif text-[20px] leading-snug text-exm-ivory hover:text-exm-gold">{t.tytul}</Link>
                {t.opis && <p className="mt-1 text-[13.5px] text-exm-muted">{t.opis}</p>}
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
                  {t.audio_url && <PlayButton t={t} />}
                  {t.tekst && <Link to={treschPath(t)} aria-label={`Przeczytaj: ${t.tytul}`} className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-exm-gold hover:underline">Przeczytaj <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {grupy.length > 0 && (
        <Section id="modlitwy" title="Modlitwy i rozważania" lead="Teksty tradycyjne i autorskie rozważania są oznaczone przy każdej pozycji.">
          {grupy.map(([k, l]) => (l.length > 3 ? (
            <details key={k || "bez"} className="group rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface px-5">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
                <span className="font-exm-serif text-[20px] text-exm-ivory">{KATEGORIA[k] || "Pozostałe"} <span className="ml-1 text-[14px] text-exm-muted">· {l.length}</span></span>
                <ChevronDown className="h-5 w-5 text-exm-muted transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="divide-y divide-exm-line border-t border-exm-line">{l.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
            </details>
          ) : (
            <div key={k || "bez"} className={`rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface px-5 ${l.length > 1 ? "pt-3" : ""}`}>
              {l.length > 1 && <h3 className="font-exm-serif text-[20px] text-exm-ivory">{KATEGORIA[k] || "Pozostałe"}</h3>}
              <ul className="divide-y divide-exm-line">{l.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
            </div>
          )))}
        </Section>
      )}

      {lectio.length > 0 && (
        <Section id="lectio" title="Lectio divina" lead="Modlitewne słuchanie Pisma Świętego w wierze Kościoła: lectio — czytanie, meditatio — rozważanie, oratio — modlitwa, contemplatio — trwanie przed Bogiem, actio — życie słowem.">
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

      <p className="border-t border-exm-line pt-6 text-[13.5px] leading-relaxed text-exm-muted">
        Coram Deo jest bezpłatną przestrzenią osobistej modlitwy chrześcijańskiej. Pomaga w modlitwie, ale nie zastępuje Mszy Świętej, sakramentów, Liturgii Godzin ani adoracji Najświętszego Sakramentu. Fotografie są pomocą wizualną.
      </p>

      {coram.length === 0 && (
        <p className="text-[14px] text-exm-muted">Modlitwy i rozważania w nagraniach pojawią się tu stopniowo.</p>
      )}
    </CiszaPage>
  );
}
