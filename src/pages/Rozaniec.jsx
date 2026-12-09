import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Headphones } from "lucide-react";
import { useCisza, rozaniecDzis, mmss, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage } from "@/components/exmortis/cisza2/ui";
import { CZESCI, parseCzesc } from "@/components/exmortis/cisza2/modlitwy";
import { Instrukcja, Krok, Schemat } from "@/components/exmortis/cisza2/modlitwyUi";
import { OBRAZ_ROZANIEC } from "@/components/exmortis/cisza2/obrazy";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo/rozaniec — ROSARIUM (9.12.2026). Na górze część „na dziś” (RVM 38) z jednym działaniem „Módl się”,
// niżej cztery zwarte karty z rozwijaną listą pięciu tajemnic, instrukcja domyślnie zwinięta.
// Rozważania tajemnic: pakiet CORAM DEO v1.2 („Rozważania podstawowe EXMORTIS”) — z treści w bazie, bez zmian.
const KOLEJNOSC = ["radosne", "swiatla", "bolesne", "chwalebne"];
const modl = (c, nagr) => `/cisza/coram-deo/rozaniec/modlitwa?czesc=${c}${nagr ? "&nagranie=1" : ""}`;

function Dzialania({ c, row, big }) {
  const size = big ? "!min-h-12 !px-5 text-[15px]" : "!min-h-11 !px-4 text-[14px]";
  return row?.audio_url ? (
    <>
      <Link to={modl(c, true)} className={`btn-relic inline-flex items-center gap-2 ${size}`}><Headphones className="h-4 w-4" aria-hidden="true" /> Módl się z nagraniem{row.dlugosc_s ? ` · ${mmss(row.dlugosc_s)}` : ""}</Link>
      <Link to={modl(c)} className={`btn-ghost inline-flex items-center gap-2 ${size}`}>Odmawiaj samodzielnie</Link>
    </>
  ) : (
    <Link to={modl(c)} className={`${big ? "btn-relic" : "btn-ghost"} inline-flex items-center gap-2 ${size}`}>Módl się <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
  );
}

export default function Rozaniec() {
  const { data } = useCisza();
  usePageMeta({ canonical: "/cisza/coram-deo/rozaniec" });
  const dzis = rozaniecDzis();
  const rows = Object.fromEntries(KOLEJNOSC.map((c) => [c, data?.tresci?.find((t) => t.slug === CZESCI[c].slug) || null]));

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
            <div className="mt-4 flex flex-wrap items-center gap-3"><Dzialania c={dzis} row={rows[dzis]} big /></div>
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
            const t = rows[c] ? parseCzesc(rows[c]).tajemnice : [];
            return (
              <li key={c} className={`flex flex-col rounded-[var(--exm-r-card)] border p-5 ${c === dzis ? "border-exm-gold-line" : "border-exm-line"} bg-exm-surface`}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-exm-serif text-[22px] text-exm-ivory">{CZESCI[c].nazwa}</h3>
                  {c === dzis && <span className="shrink-0 rounded-exm-pill bg-exm-gold px-2.5 py-1 text-[12px] font-medium text-exm-bg">Na dziś</span>}
                </div>
                <p className="mt-1 text-[13.5px] text-exm-muted">Sugerowane: {CZESCI[c].dni}{rows[c]?.audio_url && rows[c]?.dlugosc_s ? ` · nagranie ${mmss(rows[c].dlugosc_s)}` : ""}</p>
                {t.length > 0 && (
                  <details className="group mt-3">
                    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[14px] text-exm-gold [&::-webkit-details-marker]:hidden">5 tajemnic <span className="transition-transform group-open:rotate-180" aria-hidden="true">▾</span></summary>
                    <ol className="mt-1 list-decimal space-y-1 pl-5 text-[14.5px] text-exm-text">{t.map((x) => <li key={x.tytul}>{x.tytul}</li>)}</ol>
                  </details>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
                  {rows[c] ? <Dzialania c={c} row={rows[c]} /> : <span className="text-[14px] text-exm-muted">Wkrótce</span>}
                  {rows[c] && <Link to={treschPath(rows[c])} className="inline-flex min-h-11 items-center px-2 text-[14px] text-exm-muted hover:text-exm-gold">Tekst</Link>}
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
