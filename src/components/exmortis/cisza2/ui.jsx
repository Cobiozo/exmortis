import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Headphones, Pause, Play } from "lucide-react";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { RODZAJ, TYP, formatLabels, mmss, playItem, treschPath } from "./ciszaData";

// Wspólne elementy przestrzeni CISZA (9.12.2026): spokojny układ, jedna kolumna czytania, duże cele dotyku.
export function CiszaPage({ children, wide = false }) {
  return (
    <div className="cisza-page min-h-screen bg-[#0A0A0B] pb-[calc(var(--exm-section-y)+72px)] pt-[calc(var(--exm-header-h)+16px)] md:pt-[calc(var(--exm-header-h)+40px)]">
      <div className={`container-exm mx-auto ${wide ? "max-w-5xl" : "max-w-3xl"} space-y-10`}>{children}</div>
    </div>
  );
}

// Powrót zawsze pod stały adres (poprawka po audycie 9.12.2026): niezależnie od historii przeglądarki,
// więc ścieżka Cisza → Coram Deo → pieśń → Coram Deo nigdy nie zapętla się z powrotem do pieśni.
export function Back({ to = "/cisza", label = "Wróć do Ciszy" }) {
  return <Link to={to} className="inline-flex min-h-11 items-center gap-2 text-[14px] text-exm-muted hover:text-exm-ivory"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> {label}</Link>;
}

// Baner wejściowy w stylu Głosu (9.12.2026): obraz z biblioteki opraw przygaszony gradientem, tytuł, akcje.
export function Hero({ img, eyebrow, title, lead, children, compact = false }) {
  const [ok, setOk] = useState(false);
  return (
    <section aria-label={typeof title === "string" ? title : undefined} className={`relative isolate overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface ${compact ? "px-5 py-6 sm:px-10 sm:py-7" : "px-5 py-8 sm:px-10 sm:py-14"}`}>
      {img && <img src={img} alt="" aria-hidden="true" onLoad={() => setOk(true)} style={{ maskImage: "linear-gradient(to right, transparent, #000 35%)", WebkitMaskImage: "linear-gradient(to right, transparent, #000 35%)" }} className={`absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-center transition-opacity duration-700 sm:w-[62%] ${ok ? "opacity-35 sm:opacity-75" : "opacity-0"}`} />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-exm-bg via-exm-bg/80 to-exm-bg/0 sm:via-exm-bg/90 sm:via-[42%]" aria-hidden="true" />
      {eyebrow && <p className="exm-eyebrow">{eyebrow}</p>}
      <h1 className={`mt-2 ${compact ? "max-w-[24ch] sm:text-[48px]" : "max-w-[18ch] sm:text-[54px]"} font-exm-serif text-[36px] leading-[1.05] text-exm-ivory`} style={{ textWrap: "balance" }}>{title}</h1>
      {lead && <p className={`mt-3 ${compact ? "max-w-[62ch]" : "max-w-[46ch]"} text-[16px] leading-relaxed text-[#d9d2c3] sm:text-[18px]`}>{lead}</p>}
      {children && <div className={`${compact ? "mt-5" : "mt-6"} flex flex-wrap items-center gap-3`}>{children}</div>}
    </section>
  );
}

export function SectionHead({ title, to, more = "Wszystkie", lead, id }) {
  return (
    <div className="mb-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="exm-h3">{title}</h2>
        {to && <Link to={to} className="shrink-0 text-[13px] text-exm-muted hover:text-exm-gold">{more}</Link>}
      </div>
      {lead && <p className="mt-1 max-w-[60ch] text-[15px] leading-relaxed text-exm-muted">{lead}</p>}
    </div>
  );
}

// Obraz oprawy po fragmencie nazwy (np. "krzy", "świec") — gdy brak, pierwsza aktywna.
export const oprawa = (data, ...keys) => {
  const l = data?.oprawy || [];
  for (const k of keys) { const o = l.find((x) => (x.nazwa || "").toLowerCase().includes(k)); if (o) return o.obraz; }
  return l[0]?.obraz || "";
};

export function Head({ eyebrow, title, lead }) {
  return (
    <header className="space-y-3">
      {eyebrow && <p className="exm-eyebrow">{eyebrow}</p>}
      <h1 className="exm-h1 break-words" style={{ textWrap: "balance" }}>{title}</h1>
      {lead && <p className="exm-lead max-w-[52ch] text-exm-muted">{lead}</p>}
    </header>
  );
}

export function Section({ id, title, lead, children }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className="scroll-mt-[calc(var(--exm-header-h)+16px)] space-y-4">
      <div>
        <h2 id={id ? `${id}-h` : undefined} className="exm-h3">{title}</h2>
        {lead && <p className="mt-1 max-w-[60ch] text-[15px] leading-relaxed text-exm-muted">{lead}</p>}
      </div>
      {children}
    </section>
  );
}

// Przycisk odtwarzania nagrania treści przez wspólny odtwarzacz (jedno audio w serwisie, bez autostartu).
export function PlayButton({ t, compact = false }) {
  const p = usePodcastPlayer();
  const item = playItem(t);
  const on = p?.ep?.id === item.id;
  const live = on && p.playing;
  const click = () => { if (on) p.toggle(); else { p.setQueue([item]); p.play(item, 0); } };
  if (compact) {
    return (
      <button type="button" onClick={click} aria-label={`${live ? "Wstrzymaj" : on ? "Wznów" : "Posłuchaj"}: ${t.tytul}`} aria-pressed={live}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-exm-gold text-exm-bg hover:bg-exm-gold-hover">
        {live ? <Pause className="h-5 w-5" fill="currentColor" aria-hidden="true" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden="true" />}
      </button>
    );
  }
  return (
    <button type="button" onClick={click} className="btn-relic inline-flex !min-h-11 items-center gap-2 !px-4 !py-2 text-[14px]" aria-pressed={live} aria-label={`${live ? "Wstrzymaj" : on ? "Wznów" : "Posłuchaj"}: ${t.tytul}`}>
      {live ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
      {live ? "Wstrzymaj" : on ? "Wznów" : "Posłuchaj"}{t.dlugosc_s ? <span className="opacity-70"> · {mmss(t.dlugosc_s)}</span> : null}
    </button>
  );
}

// Wiersz treści: tytuł, rodzaj i format wyliczony z danych („Do czytania · ok. N min” / „Nagranie · m:ss”),
// działania „Przeczytaj” i „Posłuchaj” — tylko te, które są naprawdę dostępne.
export function TrescRow({ t }) {
  // Bez „Autorskie rozważanie” (źródło jest pod tekstem); przy Dobrym słowie sam tytuł — teksty są krótkie.
  const meta = t.typ === "dobre_slowo" ? [] : [TYP[t.typ]?.label, t.rodzaj_tekstu === "tradycyjny" && RODZAJ.tradycyjny, ...formatLabels(t)].filter(Boolean);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-exm-line text-exm-gold">{t.audio_url ? <Headphones className="h-5 w-5" aria-hidden="true" /> : <BookOpen className="h-5 w-5" aria-hidden="true" />}</span>
      <div className="min-w-0 flex-1 basis-[200px]">
        <Link to={treschPath(t)} className="block font-exm-serif text-[19px] leading-snug text-exm-ivory hover:text-exm-gold">{t.tytul}</Link>
        {meta.length > 0 && <p className="mt-0.5 text-[13px] text-exm-muted">{meta.join(" · ")}</p>}
        {t.opis && <p className="mt-1 line-clamp-2 text-[14.5px] text-exm-text">{t.opis}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-[60px] sm:pl-0">
        {t.audio_url && <PlayButton t={t} compact />}
        {t.tekst && <Link to={treschPath(t)} className="inline-flex min-h-11 items-center gap-1.5 rounded-exm-pill px-3 text-[14px] font-medium text-exm-gold hover:underline" aria-label={`Przeczytaj: ${t.tytul}`}>Przeczytaj <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}
      </div>
    </li>
  );
}

export function Empty({ children }) {
  return (
    <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-6 text-[15px] leading-relaxed text-exm-muted">
      <Headphones className="mb-3 h-5 w-5 text-exm-gold" aria-hidden="true" />{children}
    </div>
  );
}
