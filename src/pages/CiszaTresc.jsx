import React, { useEffect } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { useCisza, TYP, KATEGORIA, RODZAJ, PORA } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Empty, PlayButton } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/t/<adres> — jedna treść: modlitwa, rozważanie, medytacja, dobre słowo, lectio divina.
// Tekst tradycyjny i autorskie rozważanie są wyraźnie oznaczone; źródło i licencja pod tekstem.
// Tekst jako akapity (pusta linia). Krótka pierwsza linia akapitu, która jest nagłówkiem części (np. „Wprowadzenie”,
// „1. Zwiastowanie…”, „Lectio”), staje się śródtytułem; następna linia z siglum (np. „Łk 1,26–38”) — podpisem. Tylko tekst, bez HTML.
const HEAD = /^(Wprowadzenie|Zakończenie|Koronka|Przygotowanie|Lectio|Meditatio|Oratio|Contemplatio|Actio|\d\.\s.{3,90})$/;
const SIGLA = /^(Inspiracja:\s*)?[0-9]?\s?[A-ZŁŚŻ][a-ząćęłńóśźż]{0,4}\s\d+,\d/;
function Tekst({ text }) {
  return (
    <div className="max-w-[62ch] space-y-5 font-exm-serif text-[19px] leading-[1.75] text-[#efe7d6] sm:text-[20px]">
      {text.split(/\n\s*\n/).map((p, i) => {
        const lines = p.split("\n");
        if (HEAD.test(lines[0].trim()) && lines.length > 1) {
          const sig = SIGLA.test((lines[1] || "").trim()) && lines.length > 2;
          return (
            <section key={i} className="space-y-1">
              <h2 className="pt-2 font-sans text-[13px] font-semibold uppercase tracking-[0.12em] text-exm-gold">{lines[0]}</h2>
              {sig && <p className="text-[14px] italic text-exm-muted">{lines[1]}</p>}
              <p className="whitespace-pre-line">{lines.slice(sig ? 2 : 1).join("\n")}</p>
            </section>
          );
        }
        return <p key={i} className="whitespace-pre-line">{p}</p>;
      })}
    </div>
  );
}

export default function CiszaTresc() {
  const { slug } = useParams();
  const { data, error } = useCisza();
  const t = data?.tresci.find((x) => x.slug === slug);
  useEffect(() => { if (t) document.title = `${t.tytul} — Cisza | exmortis`; }, [t]);
  usePageMeta({ canonical: t ? `/cisza/t/${t.slug}` : undefined });
  const coram = t?.przestrzen === "coram";
  if (t?.typ === "dobre_slowo") return <Navigate to="/cisza/dobre-slowo" replace />;

  return (
    <CiszaPage>
      <Back to={coram ? "/cisza/coram-deo" : "/cisza"} label={coram ? "Wróć do Coram Deo" : "Wróć do Ciszy"} />
      {error ? <Empty>Nie udało się wczytać treści. Odśwież stronę za chwilę.</Empty>
        : !data ? <div className="h-60 animate-pulse rounded-[var(--exm-r-card)] bg-exm-surface" aria-busy="true" />
        : !t ? <Empty>Tej treści nie ma albo nie jest już dostępna. <Link to="/cisza" className="text-exm-gold underline">Wróć do Ciszy</Link>.</Empty>
        : (
          <article className="space-y-6">
            <header className="space-y-3">
              <p className="exm-eyebrow">{[coram ? "Coram Deo" : "Cisza", TYP[t.typ]?.label, t.kategoria && KATEGORIA[t.kategoria], t.pora && PORA[t.pora]].filter(Boolean).join(" · ")}</p>
              <h1 className="exm-h1 break-words" style={{ textWrap: "balance" }}>{t.tytul}</h1>
              {t.rodzaj_tekstu === "tradycyjny" && <p className="inline-flex rounded-exm-pill border border-exm-line px-3 py-1 text-[12.5px] text-exm-muted">{RODZAJ[t.rodzaj_tekstu]}</p>}
              {t.opis && <p className="exm-lead max-w-[56ch] text-exm-muted">{t.opis}</p>}
            </header>
            {t.audio_url && <PlayButton t={t} />}
            {(/^rozaniec-tajemnice-/.test(t.slug) || t.slug === "koronka-do-milosierdzia-bozego") && (
              <Link to={t.slug.startsWith("rozaniec") ? `/cisza/coram-deo/rozaniec/modlitwa?czesc=${t.slug.replace("rozaniec-tajemnice-", "")}` : "/cisza/coram-deo/koronka/modlitwa"}
                className="btn-relic inline-flex !min-h-11 items-center !px-5 !py-2 text-[14px]">Módl się z tą modlitwą</Link>
            )}
            {t.tekst && (
              <Tekst text={t.tekst} />
            )}
            {(t.zrodlo || t.zrodlo_url) && (
              <p className="border-t border-exm-line pt-4 text-[13px] text-exm-muted">
                Źródło: {t.zrodlo_url ? <a href={t.zrodlo_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline-offset-4 hover:text-exm-ivory hover:underline">{t.zrodlo || t.zrodlo_url}<ExternalLink className="h-3 w-3" aria-hidden="true" /></a> : t.zrodlo}
              </p>
            )}
          </article>
        )}
    </CiszaPage>
  );
}
