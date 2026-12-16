import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, BookOpen, CalendarDays, Church, Headphones, Hourglass } from "lucide-react";
import { useCisza, useWarsawDay, medNazwa, czytanieMin } from "@/components/exmortis/cisza2/ciszaData";
import { fmtDay, useDzien } from "@/components/exmortis/cisza2/liturgia";
import { Kolory } from "@/components/exmortis/cisza2/DzienLiturgiczny";
import { CiszaPage, Hero, oprawa } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza — wejście do przestrzeni CISZA. Bezpłatna, bez konta, bez dźwięku na wejściu i bez sprzedaży.
// Poprawki po audycie (9.12.2026):
// - krótszy baner i zwarte kafelki: na laptopie (1366×768) wszystkie 4 wejścia widać w pierwszym ekranie;
// - „Otwórz minutnik” + „Wybierz czas: 3 / 5 / 10 min” (skróty ustawiają czas, start po „Zacznij” w minutniku);
// - opisy i nazwy wyliczane z danych (bez obiecywania nagrań); podczas wczytywania szkielet, nie „Wkrótce”.
// Grafiki 4:3 z motywem w centrum — kadr 16:9 (desktop) i 1:1 (telefon) nie obcina obiektu.
const IMG = "https://media.base44.com/images/public/6aa08bc6318b0f886cc3b9a3/";
const TILE = {
  chwila: IMG + "fecb4714ac7f462cc0fc7f85b57e0d37_generated_4e19f56f.jpg",
  coram: IMG + "ec2240021df0c301f92bfeb0b3e5e4b3_generated_ba9b3ae7.jpg",
  medytacje: IMG + "f6b07500b51fd648102915009d555ba8_generated_fe38647e.jpg",
  slowo: IMG + "760ca9fa9204b2fcd9c12bd473cf4ec3_generated_38d1bc59.jpg",
};

function Tile({ to, img, icon: Icon, title, desc, cta, loading }) {
  const media = (
    <span className="relative block aspect-square w-20 shrink-0 overflow-hidden bg-exm-surface-2 sm:aspect-[5/2] sm:w-full">
      <img src={img} alt="" loading="lazy" width="1200" height="896" className={`h-full w-full object-cover transition-transform duration-700 ${to ? "group-hover:scale-[1.03]" : "opacity-60"}`} />
    </span>
  );
  const body = (
    <span className="flex min-w-0 flex-1 flex-col px-4 py-3">
      <span className="flex items-center gap-2 font-exm-serif text-[19px] leading-snug text-exm-ivory"><Icon className="h-4 w-4 shrink-0 text-exm-gold" aria-hidden="true" /> {title}</span>
      {loading ? <span className="mt-2 block h-4 w-4/5 animate-pulse rounded bg-exm-surface-2" />
        : <span className="mt-1 line-clamp-2 block text-[13.5px] leading-snug text-exm-muted">{desc}</span>}
      <span className="mt-auto pt-2.5">
        {loading ? <span className="block h-9 w-28 animate-pulse rounded-exm-pill bg-exm-surface-2" />
          : to ? <span className="inline-flex min-h-9 items-center gap-1.5 rounded-exm-pill border border-exm-gold-line px-3.5 text-[13.5px] font-medium text-exm-gold group-hover:bg-exm-gold group-hover:text-exm-bg">{cta} <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
            : <span className="inline-flex min-h-10 items-center rounded-exm-pill border border-exm-line px-4 text-[14px] text-exm-muted">Wkrótce</span>}
      </span>
    </span>
  );
  const cls = "group flex h-full overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface sm:flex-col";
  return to && !loading
    ? <Link to={to} className={`${cls} transition-colors hover:border-exm-gold-line`}>{media}{body}</Link>
    : <div className={cls} aria-busy={loading || undefined}>{media}{body}</div>;
}

// Dzień liturgiczny w skrócie (16.12.2026): jedna zwarta karta, dane z repozytorium, dzień zmienia się o północy czasu polskiego.
function DzisWLiturgii() {
  const day = useWarsawDay();
  const { stan, dzien } = useDzien(day);
  return (
    <section aria-labelledby="liturgia-dzis-h" className="flex flex-col gap-3 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0">
        <p id="liturgia-dzis-h" className="text-[12px] uppercase tracking-[0.14em] text-exm-gold">Dziś w liturgii · <time dateTime={day} className="normal-case tracking-normal">{fmtDay(day, { weekday: "long", day: "numeric", month: "long" })}</time></p>
        {stan === "laduje" ? <span className="mt-2 block h-6 w-3/4 animate-pulse rounded bg-exm-surface-2" />
          : dzien ? (
            <>
              <p className="mt-1 font-exm-serif text-[19px] leading-snug text-exm-ivory">{dzien.nazwa}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-exm-muted">
                <span className="first-letter:uppercase">{dzien.tydzien || dzien.okres}</span>
                {dzien.kolory.length > 0 && <><span aria-hidden="true">·</span><span>kolor: <Kolory kolory={dzien.kolory} /></span></>}
              </p>
            </>
          ) : <p className="mt-1 text-[14px] text-exm-muted">Czytania i liturgia dnia w Coram Deo.</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
        <Link to="/cisza/coram-deo#dzisiaj" className="inline-flex min-h-11 items-center gap-1.5 rounded-exm-pill border border-exm-gold-line px-4 text-[14px] font-medium text-exm-gold hover:bg-exm-gold hover:text-exm-bg">Przejdź do Coram Deo <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        <Link to="/cisza/coram-deo/liturgia" className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[14px] text-exm-muted hover:text-exm-gold"><CalendarDays className="h-4 w-4" aria-hidden="true" /> Kalendarz liturgiczny</Link>
      </div>
    </section>
  );
}

export default function CiszaHub() {
  const location = useLocation();
  const { data } = useCisza();
  usePageMeta({ canonical: "/cisza" });
  if (new URLSearchParams(location.search).has("min")) return <Navigate to={`/cisza/chwila${location.search}`} replace />;

  const loading = !data;
  const tresci = data?.tresci || [];
  const med = tresci.filter((t) => t.typ === "medytacja" && t.przestrzen !== "coram");
  const slowo = tresci.find((t) => t.typ === "dobre_slowo" && t.przestrzen !== "coram");
  const medN = medNazwa(med);
  const medAudio = med.filter((t) => t.audio_url).length;
  const medMin = med.length ? Math.min(...med.map((t) => (t.audio_url && t.dlugosc_s ? Math.max(1, Math.round(t.dlugosc_s / 60)) : czytanieMin(t)) || 1)) : 0;
  const medMax = med.length ? Math.max(...med.map((t) => (t.audio_url && t.dlugosc_s ? Math.max(1, Math.round(t.dlugosc_s / 60)) : czytanieMin(t)) || 1)) : 0;
  const medDesc = !med.length ? "Krótkie rozważania i medytacje prowadzone głosem." :
    `${med.length} ${med.length === 1 ? "pozycja" : med.length < 5 ? "pozycje" : "pozycji"}${medAudio ? `, w tym ${medAudio} z nagraniem` : " do czytania"} · ${medMin === medMax ? `ok. ${medMin}` : `${medMin}–${medMax}`} min.`;
  const pill = "inline-flex min-h-11 items-center rounded-exm-pill border border-exm-line-strong bg-exm-bg/40 px-3 text-[14px] sm:px-4 text-exm-ivory backdrop-blur-sm hover:border-exm-gold-line hover:text-exm-gold";

  return (
    <CiszaPage wide>
      <Hero compact img={oprawa(data, "świec", "swiec")} eyebrow="Cisza" title="Zatrzymaj się na chwilę."
        lead={<>Bezpłatna przestrzeń, bez konta i bez pośpiechu.<br />Wybierz kilka minut ciszy, krótkie rozważanie albo modlitwę w Coram Deo.</>}>
        <Link to="/cisza/chwila" className="btn-relic !min-h-11 !px-5 !py-2 text-[15px]"><Hourglass className="h-4 w-4" aria-hidden="true" /> Otwórz minutnik</Link>
        <span className="flex flex-wrap items-center gap-1.5 sm:gap-2" role="group" aria-labelledby="wybierz-czas">
          <span id="wybierz-czas" className="w-full text-[13px] text-exm-muted sm:w-auto">Wybierz czas:</span>
          {[3, 5, 10].map((m) => <Link key={m} to={`/cisza/chwila?min=${m}&src=cisza`} className={pill} aria-label={`Minutnik ustawiony na ${m} ${m === 3 ? "minuty" : "minut"}`}>{m} min</Link>)}
        </span>
      </Hero>

      <section aria-label="Przestrzenie Ciszy">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li><Tile to="/cisza/chwila" img={TILE.chwila} icon={Hourglass} title="Chwila ciszy" cta="Otwórz minutnik"
            desc="Minutnik bez muzyki i powiadomień. Wybierz czas i oddychaj." /></li>
          <li><Tile to="/cisza/coram-deo" img={TILE.coram} icon={Church} title="Coram Deo" cta="Pomódl się"
            desc="Przestrzeń chrześcijańska: Ewangelia dnia, Różaniec, modlitwy i pieśni AETERNUM." /></li>
          <li><Tile loading={loading} to={med.length ? "/cisza/medytacje" : null} img={TILE.medytacje} icon={med.some((t) => t.audio_url) ? Headphones : BookOpen}
            title={loading ? "Rozważania" : medN} cta={medAudio && medAudio === med.length ? "Posłuchaj" : "Przeczytaj"} desc={medDesc} /></li>
          <li><Tile loading={loading} to={slowo ? "/cisza/dobre-slowo" : null} img={TILE.slowo} icon={BookOpen} title="Dobre słowo" cta="Przeczytaj"
            desc={slowo ? `Na dziś: „${slowo.tytul}”.` : "Jedna refleksja na każdy dzień."} /></li>
        </ul>
      </section>

      <DzisWLiturgii />

      <p className="border-t border-exm-line pt-6 text-[13px] text-exm-muted">
        CISZA jest bezpłatna i działa bez konta. Nie zapisujemy, co tu wybierasz.
      </p>
    </CiszaPage>
  );
}
