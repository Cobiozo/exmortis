import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, Headphones, Pause, Play } from "lucide-react";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { RODZAJ, TYP, minutes, playItem, treschPath } from "./ciszaData";

// Wspólne elementy przestrzeni CISZA (9.12.2026): spokojny układ, jedna kolumna czytania, duże cele dotyku.
export function CiszaPage({ children, wide = false }) {
  return (
    <div className="cisza-page min-h-screen bg-[#0A0A0B] pb-[calc(var(--exm-section-y)+72px)] pt-[calc(var(--exm-header-h)+16px)] md:pt-[calc(var(--exm-header-h)+40px)]">
      <div className={`container-exm mx-auto ${wide ? "max-w-5xl" : "max-w-3xl"} space-y-10`}>{children}</div>
    </div>
  );
}

export function Back({ to = "/cisza", label = "CISZA" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const inApp = location.key && location.key !== "default";
  const cls = "inline-flex min-h-11 items-center gap-2 text-[14px] text-exm-muted hover:text-exm-ivory";
  return inApp
    ? <button type="button" onClick={() => navigate(-1)} className={cls}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Wróć</button>
    : <Link to={to} className={cls}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> {label}</Link>;
}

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
      <button type="button" onClick={click} aria-label={`${live ? "Wstrzymaj" : "Odtwórz"}: ${t.tytul}`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-exm-gold text-exm-bg hover:bg-exm-gold-hover">
        {live ? <Pause className="h-5 w-5" fill="currentColor" aria-hidden="true" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden="true" />}
      </button>
    );
  }
  return (
    <button type="button" onClick={click} className="btn-relic inline-flex items-center gap-2" aria-pressed={live}>
      {live ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
      {live ? "Wstrzymaj" : on ? "Wznów" : "Słuchaj"}{t.dlugosc_s ? <span className="opacity-70"> · {minutes(t.dlugosc_s)}</span> : null}
    </button>
  );
}

// Wiersz treści na liście: tytuł, typ, czas, krótki opis; odtwarzanie od razu albo przejście do tekstu.
export function TrescRow({ t }) {
  const meta = [TYP[t.typ]?.label, t.rodzaj_tekstu && RODZAJ[t.rodzaj_tekstu], t.audio_url ? minutes(t.dlugosc_s) || "nagranie" : "tekst"].filter(Boolean);
  return (
    <li className="flex items-center gap-4 py-4">
      {t.audio_url ? <PlayButton t={t} compact /> : (
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-exm-line text-exm-gold"><BookOpen className="h-5 w-5" aria-hidden="true" /></span>
      )}
      <div className="min-w-0 flex-1">
        <Link to={treschPath(t)} className="block font-exm-serif text-[19px] leading-snug text-exm-ivory hover:text-exm-gold">{t.tytul}</Link>
        <p className="mt-0.5 text-[13px] text-exm-muted">{meta.join(" · ")}</p>
        {t.opis && <p className="mt-1 line-clamp-2 text-[14.5px] text-exm-text">{t.opis}</p>}
      </div>
      {t.audio_url && t.tekst && <Link to={treschPath(t)} className="hidden text-[13px] text-exm-muted hover:text-exm-gold sm:inline">Tekst</Link>}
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
