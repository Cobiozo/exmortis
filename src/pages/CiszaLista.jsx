import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useCisza, TYP, medNazwa, dzisIndex, formatLabels, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Empty, Head, PlayButton, TrescRow } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/medytacje i /cisza/dobre-slowo — lista opublikowanych treści jednego rodzaju (przestrzeń Cisza).
// Poprawki po audycie (9.12.2026): nazwa i opis działu wynikają z dostępnych formatów (bez obiecywania nagrań),
// w Dobrym słowie na górze „Dobre słowo na dziś” — ta sama pozycja przez dobę, kolejna następnego dnia.
const LEAD = {
  "Rozważania do czytania": "Krótkie teksty na kilka minut. Czytaj w swoim tempie i wracaj, kiedy potrzebujesz.",
  "Medytacje prowadzone": "Nagrania prowadzone głosem. To nie jest terapia — to chwila uważności, do której możesz wracać.",
  "Medytacje i rozważania": "Teksty do czytania i nagrania prowadzone głosem. Wybierz formę, która Ci teraz odpowiada.",
  dobre_slowo: "Krótkie słowa na dziś i na później. Bez pośpiechu, bez obowiązku czytania wszystkiego.",
};

function Skeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Wczytywanie">
      {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-[var(--exm-r-card)] bg-exm-surface" />)}
    </div>
  );
}

function NaDzis({ t }) {
  const fragment = t.opis || String(t.tekst || "").split("\n")[0];
  return (
    <section aria-labelledby="na-dzis-h" className="rounded-[var(--exm-r-card)] border border-exm-gold-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-6 sm:p-8">
      <p className="exm-eyebrow">Dobre słowo na dziś</p>
      <h2 id="na-dzis-h" className="mt-2 font-exm-serif text-[28px] leading-tight text-exm-ivory">{t.tytul}</h2>
      {fragment && <p className="mt-3 line-clamp-3 max-w-[56ch] font-exm-serif text-[18px] italic leading-relaxed text-[#efe7d6]">{fragment}</p>}
      <p className="mt-3 text-[13px] text-exm-muted">{formatLabels(t).join(" · ")}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {t.tekst && <Link to={treschPath(t)} className="btn-relic inline-flex !min-h-11 items-center gap-2 !px-5 !py-2 text-[14px]">Przeczytaj <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}
        {t.audio_url && <PlayButton t={t} />}
      </div>
    </section>
  );
}

export default function CiszaLista({ typ }) {
  const { data, error } = useCisza();
  usePageMeta({ canonical: TYP[typ].path });
  const list = (data?.tresci || []).filter((t) => t.typ === typ && t.przestrzen !== "coram");
  const nazwa = typ === "medytacja" ? medNazwa(list) : TYP[typ].lista;
  const dzis = typ === "dobre_slowo" && list.length ? list[dzisIndex(list.length)] : null;
  const rest = dzis ? list.filter((t) => t.id !== dzis.id) : list;
  return (
    <CiszaPage>
      <Back />
      <Head eyebrow="Cisza" title={data ? nazwa : TYP[typ].lista} lead={LEAD[typ === "medytacja" ? nazwa : typ]} />
      {error ? <Empty>Nie udało się wczytać treści. Odśwież stronę za chwilę.</Empty>
        : !data ? <Skeleton />
        : list.length ? (
          <>
            {dzis && <NaDzis t={dzis} />}
            {rest.length > 0 && (
              <section aria-labelledby="lista-h">
                {dzis && <h2 id="lista-h" className="exm-h3 mb-2">Pozostałe</h2>}
                <ul className="divide-y divide-exm-line">{rest.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
              </section>
            )}
          </>
        )
        : <Empty>Pierwsze treści pojawią się tu wkrótce. Do tego czasu zapraszam do <Link to="/cisza/chwila" className="text-exm-gold underline">Chwili ciszy</Link>.</Empty>}
    </CiszaPage>
  );
}
