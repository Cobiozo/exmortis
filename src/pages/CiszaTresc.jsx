import React, { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { useCisza, TYP, KATEGORIA, RODZAJ, PORA } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Empty, PlayButton } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/t/<adres> — jedna treść: modlitwa, rozważanie, medytacja, dobre słowo, lectio divina.
// Tekst tradycyjny i autorskie rozważanie są wyraźnie oznaczone; źródło i licencja pod tekstem.
export default function CiszaTresc() {
  const { slug } = useParams();
  const { data, error } = useCisza();
  const t = data?.tresci.find((x) => x.slug === slug);
  useEffect(() => { if (t) document.title = `${t.tytul} — Cisza | exmortis`; }, [t]);
  usePageMeta({ canonical: t ? `/cisza/t/${t.slug}` : undefined });
  const coram = t?.przestrzen === "coram";

  return (
    <CiszaPage>
      <Back to={coram ? "/cisza/coram-deo" : "/cisza"} label={coram ? "Coram Deo" : "Cisza"} />
      {error ? <Empty>Nie udało się wczytać treści. Odśwież stronę za chwilę.</Empty>
        : !data ? <div className="h-60 animate-pulse rounded-[var(--exm-r-card)] bg-exm-surface" aria-busy="true" />
        : !t ? <Empty>Tej treści nie ma albo nie jest już dostępna. <Link to="/cisza" className="text-exm-gold underline">Wróć do Ciszy</Link>.</Empty>
        : (
          <article className="space-y-6">
            <header className="space-y-3">
              <p className="exm-eyebrow">{[coram ? "Coram Deo" : "Cisza", TYP[t.typ]?.label, t.kategoria && KATEGORIA[t.kategoria], t.pora && PORA[t.pora]].filter(Boolean).join(" · ")}</p>
              <h1 className="exm-h1 break-words" style={{ textWrap: "balance" }}>{t.tytul}</h1>
              {t.rodzaj_tekstu && <p className="inline-flex rounded-exm-pill border border-exm-line px-3 py-1 text-[12.5px] text-exm-muted">{RODZAJ[t.rodzaj_tekstu]}</p>}
              {t.opis && <p className="exm-lead max-w-[56ch] text-exm-muted">{t.opis}</p>}
            </header>
            {t.audio_url && <PlayButton t={t} />}
            {t.tekst && (
              <div className="max-w-[62ch] whitespace-pre-line font-exm-serif text-[19px] leading-[1.75] text-[#efe7d6] sm:text-[20px]">{t.tekst}</div>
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
