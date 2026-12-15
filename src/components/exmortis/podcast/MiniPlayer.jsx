import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, ChevronUp, Loader2, Maximize2, Pause, Play, Repeat, Repeat1, RotateCcw, RotateCw, Shuffle, SkipBack, SkipForward, X, Youtube } from "lucide-react";
import { Image } from "@/components/ui/image";
import { usePodcastPlayer } from "./PlayerContext";
import { isMusic } from "./playerStore";
import PlayerPanel from "./PlayerPanel";
import FullPlayer, { SleepMenu } from "./FullPlayer";
import SeekBar from "./SeekBar";
import { fmtT } from "./podcastUtils";

// Globalna belka odtwarzacza. Stoi nad innymi dolnymi paskami (zakup, zapis) — te ustawiają --exm-bottom-bar.
// Wysokość belki trafia do --exm-player-h: strona dostaje dolny odstęp, a „Nagła pomoc” unosi się nad nią.
export default function MiniPlayer() {
  const p = usePodcastPlayer();
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const rowRef = useRef(null);
  const closeFull = useCallback(() => setFull(false), []);

  useEffect(() => {
    const el = rowRef.current;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--exm-player-h", `${el?.offsetHeight || 0}px`);
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    if (el) ro?.observe(el);
    return () => { ro?.disconnect(); root.style.setProperty("--exm-player-h", "0px"); };
  }, []);

  const navigate = useNavigate();
  const location = useLocation();
  const ep = p.ep;
  // Powrót do listy, z której gra (album, Muzyka, playlista, podcast) — z przewinięciem do granego utworu.
  const src = p.source;
  const goList = () => {
    const here = `${location.pathname}${location.search}` === src.path;
    navigate(src.path, { state: { focusPlay: ep.id }, replace: here });
  };
  const icon = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-exm-ivory hover:text-exm-gold disabled:opacity-30";
  const label = p.error ? "Spróbuj ponownie" : p.restored ? "Wznów" : p.playing ? "Wstrzymaj" : "Odtwórz";
  const music = isMusic(ep);
  const RepeatIcon = p.repeat === "one" ? Repeat1 : Repeat;
  const side = `${icon} hidden lg:grid`;

  return (
    <div
      role="region" aria-label="Odtwarzacz Głosu" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      ref={rowRef}
      className="fixed inset-x-0 z-50 bg-gradient-to-t from-exm-bg via-exm-bg/95 to-transparent px-2.5 pt-1.5 sm:px-5"
      style={{ bottom: "var(--exm-bottom-bar, 0px)", paddingBottom: "calc(7px + max(0px, calc(env(safe-area-inset-bottom) - var(--exm-bottom-bar, 0px))))" }}
    >
      {/* Pełny ekran poza belką (portal): rozmycie tła belki zamykałoby go w jej obrębie. */}
      {full && createPortal(<FullPlayer onClose={closeFull} />, document.body)}
      {open && <PlayerPanel onClose={() => setOpen(false)} />}
      <div className="mx-auto max-w-[1080px] rounded-2xl border border-exm-line-strong bg-exm-surface/95 shadow-xl backdrop-blur-xl">
        <div className="mx-3 mt-2 sm:mx-4"><SeekBar t={p.t} dur={p.dur} buffered={p.buffered} onSeek={p.seek} thick /></div>
        <div className="flex items-center gap-1 px-2 py-2 sm:gap-2 sm:px-3">
          {ep.okladka && (
            <button type="button" onClick={() => setFull(true)} aria-label="Otwórz odtwarzacz na pełnym ekranie" className="shrink-0">
              <Image src={ep.okladka} alt="" className="h-10 w-10 rounded-lg sm:h-12 sm:w-12" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            {/* 3.12.2026: dotknięcie tytułu prowadzi do listy, z której gra (podpis pod tytułem mówi, do której);
                okładka i strzałka rozwijają pełny odtwarzacz. */}
            <button type="button" onClick={goList} aria-label={`${ep.tytul} — przejdź do listy: ${src.label}`}
              className="group block w-full min-w-0 text-left">
              <span className="block line-clamp-2 break-words text-[13px] font-medium leading-tight sm:text-[15px] text-exm-ivory group-hover:text-exm-gold">{ep.tytul}</span>
              <span className="flex min-w-0 items-center gap-1 text-[12px] text-exm-muted" aria-live="polite">
                {p.error ? <span className="text-exm-error">Nie udało się wczytać nagrania</span>
                  : p.restored ? <span className="truncate">Wstrzymane · {src.label}</span>
                  : <span className="truncate">{p.playing && <span className="text-exm-gold">Teraz gra · </span>}{src.label}</span>}
                {!p.error && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70 group-hover:text-exm-gold" aria-hidden="true" />}
              </span>
            </button>
          </div>
          {p.dur > 0 && <span className="hidden shrink-0 font-mono text-[12px] text-exm-muted digits md:inline">{fmtT(p.t)} / {fmtT(p.dur)}</span>}
          {music
            ? <button type="button" onClick={() => p.setShuffle(!p.shuffle)} aria-pressed={p.shuffle} aria-label="Losowo" title="Losowo" className={`${side} ${p.shuffle ? "!text-exm-gold" : "!text-exm-muted"}`}><Shuffle className="h-[18px] w-[18px]" /></button>
            : <button type="button" onClick={() => p.skip(-15)} aria-label="Cofnij 15 sekund" title="Cofnij 15 s" className={side}><RotateCcw className="h-5 w-5" /></button>}
          <button type="button" onClick={p.prev} disabled={!p.hasPrev && !p.t} aria-label="Poprzednie nagranie" className={`${icon} hidden sm:grid`}><SkipBack className="h-5 w-5" /></button>
          {p.error ? (
            <button type="button" onClick={p.retry} className="btn-ghost !min-h-[40px] !px-3 text-[13px]">Spróbuj ponownie</button>
          ) : (
            <button type="button" onClick={p.toggle} aria-label={label}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-exm-gold shadow-md text-exm-bg hover:bg-exm-gold-hover">
              {p.buffering && !p.restored ? <Loader2 className="h-5 w-5 animate-spin" /> : p.playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
            </button>
          )}
          <button type="button" onClick={p.next} disabled={!p.hasNext} aria-label="Następne nagranie" className={`${icon} hidden sm:grid`}><SkipForward className="h-5 w-5" /></button>
          {music
            ? <button type="button" onClick={p.cycleRepeat} aria-pressed={p.repeat !== "off"} aria-label={`Powtarzanie: ${{ off: "wyłączone", all: "cała kolejka", one: "ten utwór" }[p.repeat]}`} title="Powtarzanie" className={`${side} ${p.repeat !== "off" ? "!text-exm-gold" : "!text-exm-muted"}`}><RepeatIcon className="h-[18px] w-[18px]" /></button>
            : <button type="button" onClick={() => p.skip(30)} aria-label="Przewiń 30 sekund" title="Przewiń 30 s" className={side}><RotateCw className="h-5 w-5" /></button>}
          {music && ep.youtube_url && <a href={ep.youtube_url} target="_blank" rel="noreferrer" aria-label="Otwórz na YouTube" title="Otwórz na YouTube" className={side}><Youtube className="h-5 w-5" /></a>}
          <SleepMenu className="hidden lg:inline-flex" />
          <button type="button" onClick={() => setFull(true)} aria-label="Pełny ekran" title="Pełny ekran" className={`${icon} hidden md:grid`}><Maximize2 className="h-[18px] w-[18px]" /></button>
          {/* Telefon: rozwinięcie = pełny ekran (tekst, kolejka, timer); większe ekrany: panel nad belką. */}
          <button type="button" onClick={() => (window.matchMedia?.("(max-width: 767px)").matches ? setFull(true) : setOpen((o) => !o))} aria-expanded={open || full} aria-label={open ? "Zwiń odtwarzacz" : "Rozwiń odtwarzacz"} className={icon}>
            {open ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}
          </button>
          <button type="button" onClick={p.close} aria-label="Zamknij odtwarzacz" className={`${icon} text-exm-muted`}><X className="h-5 w-5" /></button>
        </div>
      </div>
    </div>
  );
}