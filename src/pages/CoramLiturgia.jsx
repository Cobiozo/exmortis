import React, { useEffect, useState } from "react";
import { useCisza, useWarsawDay } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Head } from "@/components/exmortis/cisza2/ui";
import Liturgia from "@/components/exmortis/cisza2/Liturgia";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/coram-deo/liturgia — liturgia dnia z Niedziela.pl: wybór wersji skróconej albo pełnej (domyślna z panelu).
// Wybór wersji zostaje tylko w tej karcie przeglądarki (nie zapisujemy go nigdzie).
export default function CoramLiturgia() {
  const { data } = useCisza();
  const day = useWarsawDay();
  const u = data?.ustawienia || {};
  const [w, setW] = useState(null);
  useEffect(() => { if (data && !w) setW(u.widget_domyslny === "pelny" ? "pelny" : "skrot"); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageMeta({ canonical: "/cisza/coram-deo/liturgia" });
  const tab = (on) => `inline-flex min-h-10 items-center rounded-exm-pill px-4 text-[14px] transition-colors ${on ? "bg-exm-gold font-semibold text-exm-bg" : "text-exm-muted hover:text-exm-ivory"}`;

  return (
    <CiszaPage>
      <Back to="/cisza/coram-deo" label="Wróć do Coram Deo" />
      <Head eyebrow="Coram Deo · Dzisiaj" title="Liturgia dnia" lead="Czytania, psalm i Ewangelia na dziś. Źródło: Niedziela.pl." />
      {u.widget && (
        <div className="inline-flex rounded-exm-pill border border-exm-line bg-exm-surface p-1" role="tablist" aria-label="Wersja liturgii">
          <button type="button" role="tab" aria-selected={w === "skrot"} onClick={() => setW("skrot")} className={tab(w === "skrot")}>Skrót</button>
          <button type="button" role="tab" aria-selected={w === "pelny"} onClick={() => setW("pelny")} className={tab(w === "pelny")}>Pełne czytania</button>
        </div>
      )}
      <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-5 sm:p-7">
        {data ? <Liturgia key={`${day}-${w}`} day={day} wersja={w || "skrot"} widget={!!u.widget} /> : <div className="h-32 animate-pulse" aria-busy="true" />}
      </div>
    </CiszaPage>
  );
}
