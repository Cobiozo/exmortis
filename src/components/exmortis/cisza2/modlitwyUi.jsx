import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, Headphones } from "lucide-react";

// Wspólne elementy stron MISERICORDIA i ROSARIUM (9.12.2026).

// Rozwijana instrukcja — natywne <details>: działa z klawiatury i czytnikiem ekranu, domyślnie zwinięta.
export function Instrukcja({ title, children }) {
  return (
    <details className="group rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="font-exm-serif text-[21px] text-exm-ivory">{title}</span>
        <ChevronDown className="h-5 w-5 shrink-0 text-exm-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-5 border-t border-exm-line px-5 py-5 text-[15.5px] leading-relaxed text-exm-text">{children}</div>
    </details>
  );
}

export function Krok({ n, title, children }) {
  return (
    <li className="flex gap-4">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-exm-gold-line text-[13px] text-exm-gold">{n}</span>
      <div className="min-w-0 flex-1"><p className="font-medium text-exm-ivory">{title}</p><div className="mt-1 text-exm-muted">{children}</div></div>
    </li>
  );
}

// Schemat paciorków (koronka i różaniec mają ten sam układ): pętla 5 × (duży + 10 małych) i zawieszka.
export function Schemat({ duzy = "duży paciorek", maly = "mały paciorek" }) {
  const cx = 120, cy = 92, r = 74;
  const beads = [];
  for (let i = 0; i < 55; i++) {
    const a = Math.PI / 2 + (i + 0.5) * ((2 * Math.PI) / 55);
    const big = i % 11 === 0;
    beads.push(<circle key={i} cx={cx + r * Math.cos(a)} cy={cy + r * Math.sin(a)} r={big ? 4.6 : 2.6} fill={big ? "#C9A24A" : "#bfb8a8"} />);
  }
  const py = cy + r;
  return (
    <figure className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-8">
      <svg viewBox="0 0 240 290" className="h-56 w-auto" role="img" aria-label="Schemat paciorków: pięć dziesiątek po dziesięć małych paciorków, oddzielonych dużymi paciorkami, oraz zawieszka z krzyżykiem">
        {beads}
        <rect x={cx - 6} y={py - 4} width="12" height="10" rx="2" fill="#C9A24A" opacity="0.85" />
        <line x1={cx} y1={py + 6} x2={cx} y2={py + 92} stroke="#5a554c" strokeWidth="1" />
        <circle cx={cx} cy={py + 20} r="4.6" fill="#C9A24A" />
        {[0, 1, 2].map((i) => <circle key={i} cx={cx} cy={py + 34 + i * 11} r="2.6" fill="#bfb8a8" />)}
        <circle cx={cx} cy={py + 70} r="4.6" fill="#C9A24A" />
        <path d={`M${cx} ${py + 82} v26 M${cx - 9} ${py + 91} h18`} stroke="#C9A24A" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <figcaption className="space-y-2 text-[14px] text-exm-muted">
        <p className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-full bg-exm-gold" aria-hidden="true" /> {duzy}</p>
        <p className="flex items-center gap-2"><span className="inline-block h-2 w-2 rounded-full bg-[#bfb8a8]" aria-hidden="true" /> {maly}</p>
        <p>Modlitwę zaczynamy na krzyżyku i zawieszce, potem przechodzimy wokół pętli.</p>
      </figcaption>
    </figure>
  );
}

// Wejście do modlitwy (10.12.2026): dwa sposoby — „Z rozważaniami” i „Paciorek po paciorku”.
// Kolejność według ustawienia w panelu (domyślnie z rozważaniami). base = adres modlitwy z ?czesc=… albo bez.
export const nagrania = (m) => !!m && (!!m.audio.calosc || !!m.audio.wprowadzenie || m.tajemnice.some((t) => t.audio_rozwazanie || t.audio_dziesiatka));
export function WejscieModlitwy({ base, m, big }) {
  const sep = base.includes("?") ? "&" : "?";
  const size = big ? "!min-h-12 !px-5 text-[15px]" : "!min-h-11 !px-4 text-[14px]";
  const roz = (
    <Link key="r" to={`${base}${sep}tryb=rozwazania`} className={`${big ? "btn-relic" : "btn-ghost"} inline-flex items-center gap-2 ${size}`}>
      {nagrania(m) ? <Headphones className="h-4 w-4" aria-hidden="true" /> : null}Módl się z rozważaniami <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
  const pac = (
    <Link key="p" to={`${base}${sep}tryb=paciorki`} className={big ? `btn-ghost inline-flex items-center gap-2 ${size}` : "inline-flex min-h-11 items-center px-2 text-[14px] text-exm-muted hover:text-exm-gold"}>
      Paciorek po paciorku
    </Link>
  );
  return m?.ust?.tryb === "paciorki" ? <>{pac}{roz}</> : <>{roz}{pac}</>;
}
