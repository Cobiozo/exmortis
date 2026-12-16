import React from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ExternalLink, Music } from "lucide-react";
import { fmtDay, opokaUrl, useDzien } from "./liturgia";
import { piesnNaDzien } from "./aeternumLiturgia";

// Dzień liturgiczny (16.12.2026): nazwa, stopień, okres, kolor, cykle — z danych w repozytorium.
// Teksty czytań nie są przechowywane ani osadzane: przycisk otwiera Opoka.org.pl w nowej karcie.
export function Kolory({ kolory, className = "" }) {
  if (!kolory?.length) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {kolory.map((k) => (
        <span key={k.kod} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-exm-line-strong" style={{ background: k.hex }} />
          <span>{k.nazwa}</span>
        </span>
      )).reduce((a, el, i) => (i ? [...a, <span key={`s${i}`} aria-hidden="true">/</span>, el] : [el]), [])}
    </span>
  );
}

export default function DzienLiturgiczny({ day, today, songs, compactLinks = false }) {
  const { stan, dzien } = useDzien(day);
  const jestDzis = day === today;

  if (stan === "laduje") {
    return (
      <div className="space-y-3" aria-busy="true">
        <span className="block h-5 w-56 animate-pulse rounded bg-exm-surface-2" />
        <span className="block h-7 w-4/5 animate-pulse rounded bg-exm-surface-2" />
        <span className="block h-11 w-64 animate-pulse rounded-exm-pill bg-exm-surface-2" />
      </div>
    );
  }

  const przycisk = (
    <a href={opokaUrl(day)} target="_blank" rel="noopener noreferrer"
      className="btn-relic inline-flex !min-h-11 max-w-full items-center gap-2 !px-4 !py-2 text-left text-[14px]">
      {jestDzis ? "Przeczytaj dzisiejsze czytania" : "Przeczytaj czytania liturgiczne"} <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="sr-only">(Opoka.org.pl, otwiera się w nowej karcie)</span>
    </a>
  );
  const zrodloCzytan = <p className="text-[13px] text-exm-muted">Czytania: Opoka.org.pl · źródło zewnętrzne, otwiera się w nowej karcie</p>;

  if (stan === "brak" || !dzien) {
    return (
      <div className="space-y-3">
        <time dateTime={day} className="block font-exm-serif text-[20px] text-exm-ivory first-letter:uppercase">{fmtDay(day)}</time>
        <p className="text-[14px] text-exm-muted">Dla tej daty nie mamy jeszcze opisu dnia liturgicznego. Czytania znajdziesz w zewnętrznym kalendarzu.</p>
        {przycisk}
        {zrodloCzytan}
      </div>
    );
  }

  const piesn = piesnNaDzien(dzien, songs);
  const meta = [dzien.stopien, dzien.tydzien].filter(Boolean);
  const cykle = [
    dzien.cyklNiedzielny && `rok ${dzien.cyklNiedzielny}`,
    dzien.cyklFerialny && `dni powszednie: rok ${dzien.cyklFerialny}`,
    dzien.psalterz && `psałterz: ${dzien.psalterz} tydzień`,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <div>
        <time dateTime={day} className="block text-[14px] text-exm-muted first-letter:uppercase">{jestDzis ? `Dziś, ${fmtDay(day)}` : fmtDay(day)}</time>
        <h3 className="mt-1 font-exm-serif text-[22px] leading-snug text-exm-ivory sm:text-[26px]">{dzien.nazwa}</h3>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-exm-ivory/85">
          {meta.length > 0 && <span className="first-letter:uppercase">{meta.join(" · ")}</span>}
          {dzien.kolory.length > 0 && <span className="text-exm-muted">kolor: <Kolory kolory={dzien.kolory} className="text-exm-ivory/85" /></span>}
        </p>
        {cykle.length > 0 && <p className="mt-1 text-[13px] text-exm-muted">{cykle.join(" · ")}</p>}
      </div>

      {dzien.dowolne.length > 0 && (
        <ul className="space-y-1 border-l border-exm-line pl-3 text-[14px] text-exm-ivory/85">
          {dzien.dowolne.map((o) => (
            <li key={o.nazwa}>{o.nazwa}{o.stopien && <span className="text-exm-muted"> · {o.stopien}</span>}</li>
          ))}
        </ul>
      )}

      {dzien.ewangelia && <p className="text-[14px] text-exm-ivory/85">Ewangelia: <span className="digits">{dzien.ewangelia}</span></p>}
      {dzien.notatka && <p className="text-[14px] text-exm-ivory/85">{dzien.notatka}</p>}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {przycisk}
          {!compactLinks && piesn && (
            <Link to={`/cisza/coram-deo/aeternum/${piesn.song.slug}`} className="btn-ghost inline-flex !min-h-11 items-center gap-2 !px-4 !py-2 text-[14px]">
              <Music className="h-4 w-4" aria-hidden="true" /> Pieśń na dziś: {piesn.song.tytul}
            </Link>
          )}
        </div>
        {zrodloCzytan}
      </div>

      {dzien.wieczorem && (
        <p className="text-[13.5px] text-exm-muted">
          {dzien.id === "holy_saturday"
            ? "W nocy: Wigilia Paschalna. "
            : `Wieczorem Msze święte mogą być już z liturgii dnia następnego (${dzien.wieczorem.nazwa}). `}
          <a href={opokaUrl(dzien.wieczorem.data)} target="_blank" rel="noopener noreferrer" className="underline decoration-exm-line-strong underline-offset-2 hover:text-exm-gold">
            Czytania na {fmtDay(dzien.wieczorem.data, { day: "numeric", month: "long" })}<span className="sr-only"> (Opoka.org.pl, nowa karta)</span>
          </a>
        </p>
      )}

      {!compactLinks && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-exm-line pt-3 text-[12.5px] text-exm-muted">
          <Link to={`/cisza/coram-deo/liturgia${jestDzis ? "" : `?dzien=${day}`}`} className="inline-flex min-h-9 items-center gap-1.5 text-exm-gold hover:underline">
            <CalendarDays className="h-4 w-4" aria-hidden="true" /> Kalendarz liturgiczny
          </Link>
          <span>Opis dnia: kalendarz Kościoła w Polsce, {dzien.status}.</span>
        </p>
      )}
    </div>
  );
}
