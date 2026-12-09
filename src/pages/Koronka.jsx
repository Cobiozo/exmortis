import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Headphones } from "lucide-react";
import { useCisza, mmss, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage } from "@/components/exmortis/cisza2/ui";
import { F, KORONKA_SLUG } from "@/components/exmortis/cisza2/modlitwy";
import { Instrukcja, Krok, Schemat } from "@/components/exmortis/cisza2/modlitwyUi";
import { OBRAZ_JM } from "@/components/exmortis/cisza2/obrazy";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo/koronka — MISERICORDIA (9.12.2026). Najważniejsze działanie bez przewijania na telefonie:
// „Módl się” (prowadzona, paciorek po paciorku); gdy w panelu jest nagranie — „Módl się z nagraniem · m:ss” jako pierwsze.
// Instrukcja domyślnie zwinięta. Formuły bez zmian (pakiet CORAM DEO v1.2, zgodne z faustyna.pl).
export default function Koronka() {
  const { data } = useCisza();
  usePageMeta({ canonical: "/cisza/coram-deo/koronka" });
  const row = data?.tresci?.find((t) => t.slug === KORONKA_SLUG);
  const audio = row?.audio_url;
  const go = "/cisza/coram-deo/koronka/modlitwa";

  return (
    <CiszaPage wide>
      <Back to="/cisza/coram-deo" label="Wróć do Coram Deo" />
      <section className="grid items-center gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-12">
        <figure className="overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-black">
          <img src={OBRAZ_JM} alt="Jezus Miłosierny — obraz Eugeniusza Kazimirowskiego (Wilno, 1934)" width="736" height="1570"
            className="h-60 w-full object-cover object-[50%_12%] sm:h-80 lg:h-[64vh] lg:object-contain" />
        </figure>
        <div>
          <p className="exm-eyebrow">MISERICORDIA</p>
          <h1 className="mt-2 font-exm-serif text-[36px] leading-[1.08] text-exm-ivory sm:text-[48px]" style={{ textWrap: "balance" }}>Koronka do Miłosierdzia Bożego</h1>
          <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-[#d9d2c3]">
            Modlitwa, w której powierzamy Bogu Ojcu siebie i cały świat przez mękę Jezusa Chrystusa. Uczy ufności w Boże miłosierdzie i czynienia miłosierdzia wobec bliźnich.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {audio ? (
              <>
                <Link to={`${go}?nagranie=1`} className="btn-relic inline-flex !min-h-12 items-center gap-2 !px-5 text-[15px]"><Headphones className="h-4 w-4" aria-hidden="true" /> Módl się z nagraniem{row.dlugosc_s ? ` · ${mmss(row.dlugosc_s)}` : ""}</Link>
                <Link to={go} className="btn-ghost inline-flex !min-h-12 items-center gap-2 !px-5 text-[15px]">Odmawiaj samodzielnie</Link>
              </>
            ) : (
              <Link to={go} className="btn-relic inline-flex !min-h-12 items-center gap-2 !px-6 text-[15px]">Módl się <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            )}
          </div>
          <p className="mt-3 text-[13.5px] text-exm-muted">Pięć dziesiątek, paciorek po paciorku — w swoim tempie.</p>
        </div>
      </section>

      <Instrukcja title="Jak odmawiać Koronkę?">
        <ol className="space-y-4">
          <Krok n="1" title="Przygotowanie">Wycisz się. Możesz przedstawić Bogu intencję — tę modlitwę można odmawiać o każdej porze.</Krok>
          <Krok n="2" title="Modlitwy wstępne">Znak krzyża, Ojcze nasz, Zdrowaś Maryjo, Wierzę w Boga.</Krok>
          <Krok n="3" title="Na dużym paciorku">„{F.przedwieczny}”</Krok>
          <Krok n="4" title="Na małych paciorkach (10 razy)">„{F.bolesnej}”</Krok>
          <Krok n="5" title="Pięć dziesiątek">Kroki 3 i 4 powtarzamy pięć razy.</Krok>
          <Krok n="6" title="Na zakończenie (trzy razy)">„{F.swiety}”</Krok>
        </ol>
        <Schemat />
        <p className="text-[14px] text-exm-muted">Źródło formuł: Zgromadzenie Sióstr Matki Bożej Miłosierdzia — <a href="https://www.faustyna.pl/zmbm/koronka-do-milosierdzia-bozego/" target="_blank" rel="noopener noreferrer" className="text-exm-gold underline-offset-4 hover:underline">faustyna.pl</a>.</p>
      </Instrukcja>

      <div className="grid gap-4 sm:grid-cols-2">
        {row && (
          <Link to={treschPath(row)} className="group flex items-center gap-4 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-5 hover:border-exm-gold-line">
            <BookOpen className="h-5 w-5 shrink-0 text-exm-gold" aria-hidden="true" />
            <span className="min-w-0 flex-1"><span className="block font-exm-serif text-[19px] text-exm-ivory group-hover:text-exm-gold">Tekst Koronki</span><span className="block text-[14px] text-exm-muted">Cała modlitwa z wprowadzeniem i zakończeniem.</span></span>
          </Link>
        )}
        <div className="rounded-[var(--exm-r-card)] border border-exm-line p-5 text-[14.5px] leading-relaxed text-exm-muted">
          <p className="font-exm-serif text-[19px] text-exm-ivory">Godzina Miłosierdzia</p>
          <p className="mt-1">O 15:00 wielu wiernych wspomina śmierć Jezusa na krzyżu. To osobna praktyka — Koronkę można odmawiać o każdej porze dnia.</p>
        </div>
      </div>

      <p className="text-[13px] text-exm-muted">Obraz jest pomocą w modlitwie. Nie zastępuje sakramentów ani adoracji Najświętszego Sakramentu.</p>
    </CiszaPage>
  );
}
