import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useCisza, useWarsawDay } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Head } from "@/components/exmortis/cisza2/ui";
import DzienLiturgiczny from "@/components/exmortis/cisza2/DzienLiturgiczny";
import KalendarzMiesiac from "@/components/exmortis/cisza2/KalendarzMiesiac";
import { ROKI, isDay } from "@/components/exmortis/cisza2/liturgia";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo/liturgia — kalendarz liturgiczny (16.12.2026). Wybrany dzień w adresie (?dzien=RRRR-MM-DD),
// bez parametru — dzisiejszy dzień czasu polskiego, który zmienia się sam o północy.
export default function CoramLiturgia() {
  const today = useWarsawDay();
  const { data } = useCisza();
  const [params, setParams] = useSearchParams();
  const param = params.get("dzien");
  const wybrany = isDay(param) && ROKI.includes(Number(param.slice(0, 4))) ? param : today;
  const [mies, setMies] = useState(() => [Number(wybrany.slice(0, 4)), Number(wybrany.slice(5, 7))]);
  usePageMeta({ canonical: "/cisza/coram-deo/liturgia" });

  // Po zmianie wybranego dnia (także o północy) pokazujemy jego miesiąc.
  useEffect(() => { setMies([Number(wybrany.slice(0, 4)), Number(wybrany.slice(5, 7))]); }, [wybrany]);

  const wybierz = (d) => {
    const p = new URLSearchParams(params);
    if (d === today) p.delete("dzien"); else p.set("dzien", d);
    setParams(p, { replace: true });
  };

  return (
    <CiszaPage>
      <Back to="/cisza/coram-deo#dzisiaj" label="Wróć do Coram Deo" />
      <Head eyebrow="Coram Deo" title="Kalendarz liturgiczny" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-5 sm:p-7 lg:order-2" aria-live="polite">
          <DzienLiturgiczny day={wybrany} today={today} songs={data?.aeternum?.songs} pokazKalendarz={false} />
        </div>
        <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4 sm:p-6 lg:order-1">
          <KalendarzMiesiac rok={mies[0]} miesiac={mies[1]} wybrany={wybrany} dzis={today} onWybierz={wybierz} onMiesiac={(y, m) => setMies([y, m])} />
        </div>
      </div>
      <p className="text-[13px] leading-relaxed text-exm-muted">
        Kalendarz ogólny Kościoła w Polsce. W diecezjach i parafiach mogą obowiązywać własne uroczystości i wspomnienia (np. patronów).
        Teksty czytań otwierają się w serwisie Opoka.org.pl.
      </p>
    </CiszaPage>
  );
}
