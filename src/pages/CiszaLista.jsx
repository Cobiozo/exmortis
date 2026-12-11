import React from "react";
import { Link } from "react-router-dom";
import { useCisza, TYP, medNazwa } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Empty, Head, PlayButton, TrescRow } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza/medytacje — lista; /cisza/dobre-slowo — jedna refleksja dzienna, bez publicznego archiwum.
// Poprawki po audycie (9.12.2026): nazwa i opis działu wynikają z dostępnych formatów (bez obiecywania nagrań),
// w Dobrym słowie na górze „Dobre słowo na dziś” — ta sama pozycja przez dobę, kolejna następnego dnia.
const LEAD = {
  "Rozważania do czytania": "Krótkie teksty na kilka minut. Czytaj w swoim tempie i wracaj, kiedy potrzebujesz.",
  "Medytacje prowadzone": "Nagrania prowadzone głosem. To nie jest terapia — to chwila uważności, do której możesz wracać.",
  "Medytacje i rozważania": "Teksty do czytania i nagrania prowadzone głosem. Wybierz formę, która Ci teraz odpowiada.",
  dobre_slowo: "Jedna refleksja na dziś. Jutro czeka na Ciebie kolejna.",
};

function Skeleton({ daily = false }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Wczytywanie">
      {(daily ? [0] : [0, 1, 2]).map((i) => <div key={i} className={`${daily ? "h-64" : "h-20"} animate-pulse rounded-[var(--exm-r-card)] bg-exm-surface`} />)}
    </div>
  );
}

// Pełny tekst na miejscu — Dobre słowo jest krótkie, więc nie ma czego „otwierać”.
function NaDzis({ t }) {
  return (
    <section aria-labelledby="na-dzis-h" className="rounded-[var(--exm-r-card)] border border-exm-gold-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-6 sm:p-8">
      <p className="exm-eyebrow">Dobre słowo na dziś</p>
      <h2 id="na-dzis-h" className="mt-2 font-exm-serif text-[28px] leading-tight text-exm-ivory">{t.tytul}</h2>
      {t.tekst && <div className="mt-4 max-w-[60ch] space-y-3 font-exm-serif text-[19px] leading-relaxed text-[#efe7d6] sm:text-[20px]">{t.tekst.split(/\n\s*\n/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}</div>}
      {t.audio_url && <div className="mt-5"><PlayButton t={t} /></div>}
    </section>
  );
}

export default function CiszaLista({ typ }) {
  const { data, error } = useCisza();
  usePageMeta({ canonical: TYP[typ].path });
  const list = (data?.tresci || []).filter((t) => t.typ === typ && t.przestrzen !== "coram");
  const nazwa = typ === "medytacja" ? medNazwa(list) : TYP[typ].lista;
  const daily = typ === "dobre_slowo";
  const dzis = daily ? list[0] : null;
  return (
    <CiszaPage>
      <Back />
      <Head eyebrow="Cisza" title={data ? nazwa : TYP[typ].lista} lead={LEAD[typ === "medytacja" ? nazwa : typ]} />
      {error ? <Empty>Nie udało się wczytać treści. Odśwież stronę za chwilę.</Empty>
        : !data ? <Skeleton daily={daily} />
        : list.length ? (
          daily ? <NaDzis t={dzis} /> : (
            <section aria-label={nazwa}>
              <ul className="divide-y divide-exm-line">{list.map((t) => <TrescRow key={t.id} t={t} />)}</ul>
            </section>
          )
        )
        : <Empty>Pierwsze treści pojawią się tu wkrótce. Do tego czasu zapraszam do <Link to="/cisza/chwila" className="text-exm-gold underline">Chwili ciszy</Link>.</Empty>}
    </CiszaPage>
  );
}
