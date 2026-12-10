import React from "react";
import { Link } from "react-router-dom";
import { useCisza, rozaniecDzis, mmss, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { modlitwa } from "@/components/exmortis/cisza2/modlitwyDane";
import { Back, CiszaPage } from "@/components/exmortis/cisza2/ui";
import { CZESCI } from "@/components/exmortis/cisza2/modlitwy";
import { Instrukcja, Krok, Schemat, WejscieModlitwy } from "@/components/exmortis/cisza2/modlitwyUi";
import { OBRAZ_ROZANIEC } from "@/components/exmortis/cisza2/obrazy";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo/rozaniec — ROSARIUM (9.12.2026; 10.12: dwa sposoby modlitwy, obrazy tajemnic). Na górze część „na dziś” (RVM 38),
// niżej cztery zwarte karty z rozwijaną listą pięciu tajemnic, instrukcja domyślnie zwinięta.
// Rozważania tajemnic: pakiet CORAM DEO v1.2 („Rozważania podstawowe EXMORTIS”) — z treści w bazie, bez zmian.
const KOLEJNOSC = ["radosne", "swiatla", "bolesne", "chwalebne"];
const modl = (c) => `/cisza/coram-deo/rozaniec/modlitwa?czesc=${c}`;

export default function Rozaniec() {
  const { data } = useCisza();
  usePageMeta({ canonical: "/cisza/coram-deo/rozaniec" });
  const dzis = rozaniecDzis();
  const ms = Object.fromEntries(KOLEJNOSC.map((c) => [c, modlitwa(data, c)]));

  return (
    <CiszaPage wide>
      <Back to="/cisza/coram-deo" label="Wróć do Coram Deo" />
      <section className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
        <div className="order-2 lg:order-1">
          <p className="exm-eyebrow">ROSARIUM</p>
          <h1 className="mt-2 font-exm-serif text-[36px] leading-[1.08] text-exm-ivory sm:text-[48px]">Różaniec Święty</h1>
          <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-[#d9d2c3]">
            Rozważanie tajemnic życia Jezusa Chrystusa wraz z Maryją. Układ części według dni tygodnia jest wskazaniem, nie obowiązkiem.
          </p>
          <div className="mt-6 rounded-[var(--exm-r-card)] border border-exm-gold-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-5">
            <p className="text-[13px] uppercase tracking-[0.12em] text-exm-gold">Na dziś</p>
            <p className="mt-1 font-exm-serif text-[26px] text-exm-ivory">{CZESCI[dzis].nazwa}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">{ms[dzis] ? <WejscieModlitwy base={modl(dzis)} m={ms[dzis]} big /> : <span className="text-[14px] text-exm-muted">{data ? "Wkrótce" : "Wczytywanie…"}</span>}</div>
          </div>
        </div>
        <figure className="order-1 overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line lg:order-2">
          <img src={OBRAZ_ROZANIEC} alt="" width="1200" height="800" className="aspect-[3/2] h-auto w-full object-cover" />
        </figure>
      </section>

      <section aria-labelledby="czesci-h">
        <h2 id="czesci-h" className="exm-h3 mb-4">Wybierz część</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {KOLEJNOSC.map((c) => {
            const mc = ms[c];
            const t = mc ? mc.tajemnice.filter((x) => x.tytul) : [];
            const cal = mc?.audio.calosc;
            return (
              <li key={c} className={`flex flex-col rounded-[var(--exm-r-card)] border p-5 ${c === dzis ? "border-exm-gold-line" : "border-exm-line"} bg-exm-surface`}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-exm-serif text-[22px] text-exm-ivory">{CZESCI[c].nazwa}</h3>
                  {c === dzis && <span className="shrink-0 rounded-exm-pill bg-exm-gold px-2.5 py-1 text-[12px] font-medium text-exm-bg">Na dziś</span>}
                </div>
                <p className="mt-1 text-[13.5px] text-exm-muted">Sugerowane: {CZESCI[c].dni}{cal?.s ? ` · nagranie ${mmss(cal.s)}` : ""}</p>
                {t.length > 0 && (
                  <details className="group mt-3">
                    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[14px] text-exm-gold [&::-webkit-details-marker]:hidden">5 tajemnic <span className="transition-transform group-open:rotate-180" aria-hidden="true">▾</span></summary>
                    <ol className="mt-2 space-y-2">{t.map((x) => (
                      <li key={x.nr} className="flex items-center gap-3 text-[14.5px] text-exm-text">
                        {x.obraz ? <img src={x.obraz} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-[var(--exm-r-field)] object-cover" style={{ objectPosition: `${x.fokus?.x ?? 50}% ${x.fokus?.y ?? 50}%` }} /> : null}
                        <span><span className="text-exm-muted">{x.nr}.</span> {x.tytul}</span>
                      </li>))}</ol>
                  </details>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
                  {mc ? <WejscieModlitwy base={modl(c)} m={mc} /> : <span className="text-[14px] text-exm-muted">Wkrótce</span>}
                  {mc?.tresc && <Link to={treschPath(mc.tresc)} className="inline-flex min-h-11 items-center px-2 text-[14px] text-exm-muted hover:text-exm-gold">Tekst</Link>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <Instrukcja title="Jak odmawiać Różaniec?">
        <ol className="space-y-4">
          <Krok n="1" title="Na krzyżyku i zawieszce">Znak krzyża, Wierzę w Boga, Ojcze nasz, trzy razy Zdrowaś Maryjo (o wiarę, nadzieję i miłość), Chwała Ojcu.</Krok>
          <Krok n="2" title="Zapowiedź tajemnicy">Wybierz część i zatrzymaj się przy pierwszej tajemnicy — przeczytaj fragment Pisma albo rozważanie i chwilę pomilcz.</Krok>
          <Krok n="3" title="Dziesiątka">Ojcze nasz, dziesięć razy Zdrowaś Maryjo, Chwała Ojcu — z myślą o rozważanej tajemnicy.</Krok>
          <Krok n="4" title="Pięć tajemnic">Kroki 2 i 3 powtarzamy dla każdej z pięciu tajemnic wybranej części.</Krok>
          <Krok n="5" title="Zakończenie">Zwyczajowo Witaj, Królowo; na koniec znak krzyża.</Krok>
        </ol>
        <p className="rounded-[var(--exm-r-field)] border border-exm-line p-4 text-[14.5px] text-exm-muted">
          <span className="text-exm-ivory">Podstawa i dodatki.</span> Podstawą każdej dziesiątki są Ojcze nasz, dziesięć Zdrowaś Maryjo i Chwała Ojcu. Modlitwa fatimska po dziesiątce, Pod Twoją obronę czy litania to piękne, ale nieobowiązkowe zwyczaje — w modlitwie prowadzonej możesz je włączyć lub wyłączyć.
        </p>
        <Schemat />
        <p className="text-[14.5px] text-exm-muted">
          Różaniec jest modlitwą kontemplacyjną: słowa modlitwy towarzyszą wpatrywaniu się w oblicze Chrystusa razem z Maryją. Więcej: Jan Paweł II, <a href="https://www.vatican.va/content/john-paul-ii/pl/apost_letters/2002/documents/hf_jp-ii_apl_20021016_rosarium-virginis-mariae.html" target="_blank" rel="noopener noreferrer" className="text-exm-gold underline-offset-4 hover:underline"><i>Rosarium Virginis Mariae</i></a>, nr 29–38.
        </p>
      </Instrukcja>
    </CiszaPage>
  );
}
