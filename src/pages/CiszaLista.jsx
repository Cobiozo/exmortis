import React from "react";
import { useCisza, TYP } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Empty, Head, TrescRow } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/medytacje i /cisza/dobre-slowo — lista opublikowanych treści jednego rodzaju.
const LEAD = {
  medytacja: "Nagrania prowadzone głosem. To nie jest terapia — to chwila uważności, do której możesz wracać.",
  dobre_slowo: "Krótkie słowa na dziś i na później. Bez pośpiechu, bez obowiązku czytania wszystkiego.",
};
export default function CiszaLista({ typ }) {
  const { data, error } = useCisza();
  usePageMeta({ canonical: TYP[typ].path });
  const list = (data?.tresci || []).filter((t) => t.typ === typ && t.przestrzen !== "coram");
  return (
    <CiszaPage>
      <Back />
      <Head eyebrow="Cisza" title={TYP[typ].lista} lead={LEAD[typ]} />
      {error ? <Empty>Nie udało się wczytać treści. Odśwież stronę za chwilę.</Empty>
        : !data ? <div className="h-40 animate-pulse rounded-[var(--exm-r-card)] bg-exm-surface" aria-busy="true" />
        : list.length ? <ul className="divide-y divide-exm-line">{list.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
        : <Empty>Pierwsze treści pojawią się tu wkrótce. Do tego czasu zapraszam do <a href="/cisza/chwila" className="text-exm-gold underline">Chwili ciszy</a>.</Empty>}
    </CiszaPage>
  );
}
