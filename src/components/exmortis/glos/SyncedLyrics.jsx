import React, { useEffect, useMemo, useRef, useState } from "react";
import { LocateFixed } from "lucide-react";

// Tekst zsynchronizowany z nagraniem (19.12.2026) — jak w aplikacjach muzycznych: bieżąca linia jest
// podświetlona i trzymana na środku okna, poprzednie przygasają, kliknięcie linii przewija utwór w to miejsce.
// Czasy pochodzą z pliku SRT/LRC wgranego w panelu (Utwor.tekst_czasy: [{ t, l, s? }], s = nowa zwrotka).
// Własne przewinięcie okna wstrzymuje podążanie na kilka sekund (przycisk „Bieżąca linia” wraca od razu).

const LEAD = 0.15; // linia zapala się odrobinę przed śpiewem — tak odbiera się to naturalnie
const RESUME_MS = 5000;

// Poprawna lista czasów utworu albo null (dane z bazy traktujemy ostrożnie).
export function syncOf(song) {
  const c = song?.tekst_czasy;
  if (!Array.isArray(c) || c.length < 2) return null;
  return c.every((e) => e && typeof e.t === "number" && Number.isFinite(e.t) && typeof e.l === "string") ? c : null;
}

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function SyncedLyrics({ czasy, offset = 0, getTime, playing, tick, onSeek, size = "md", className = "" }) {
  const box = useRef(null);
  const lineRefs = useRef([]);
  const timeRef = useRef(getTime);
  timeRef.current = getTime;
  const [idx, setIdx] = useState(-1);
  const [follow, setFollow] = useState(true);
  const resumeT = useRef(0);
  const times = useMemo(() => czasy.map((e) => e.t), [czasy]);

  // Bieżąca linia: ostatnia z czasem ≤ teraz (wyszukiwanie binarne), odświeżana z każdą klatką podczas odtwarzania.
  useEffect(() => {
    const find = (now) => {
      let lo = 0, hi = times.length - 1, ans = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (times[m] <= now) { ans = m; lo = m + 1; } else hi = m - 1; }
      return ans;
    };
    let raf = 0, last = -2;
    const step = () => {
      const i = find((Number(timeRef.current?.()) || 0) + Number(offset || 0) + LEAD);
      if (i !== last) { last = i; setIdx(i); }
      if (playing) raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [playing, times, offset, tick]);

  // Podążanie: bieżąca linia na ok. 40% wysokości okna (przewijane jest tylko okno tekstu, nie strona).
  useEffect(() => {
    if (!follow || !box.current) return;
    const el = lineRefs.current[Math.max(0, idx)];
    if (!el) return;
    const top = el.offsetTop - box.current.clientHeight * 0.4 + el.offsetHeight / 2;
    box.current.scrollTo({ top: Math.max(0, top), behavior: reduced() ? "auto" : "smooth" });
  }, [idx, follow]);

  useEffect(() => () => clearTimeout(resumeT.current), []);
  const userScroll = () => {
    setFollow(false);
    clearTimeout(resumeT.current);
    resumeT.current = setTimeout(() => setFollow(true), RESUME_MS);
  };

  const big = size === "lg";
  const text = big ? "text-[22px] leading-[1.35] sm:text-[26px]" : "text-[18px] leading-[1.4] sm:text-[19px]";

  return (
    <div className={`relative ${className}`}>
      <div ref={box} onWheel={userScroll} onTouchMove={userScroll}
        className="relative h-full overflow-y-auto overscroll-contain [scrollbar-width:thin] [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_85%,transparent)]"
        aria-label="Tekst utworu zsynchronizowany z nagraniem">
        <div aria-hidden="true" className="h-[30%]" />
        {czasy.map((e, i) => {
          const state = i === idx ? "now" : i < idx ? "past" : "next";
          const cls = `${e.s && i ? (big ? "mt-7" : "mt-5") : big ? "mt-2.5" : "mt-1.5"} block w-full pr-[4%] text-left font-exm-serif ${text} transition-[color,opacity,transform] duration-300 ease-out motion-reduce:transition-none ${
            state === "now" ? "origin-left scale-[1.03] text-[#fff6df] opacity-100 [text-shadow:0_0_24px_rgba(201,162,74,.35)]" : state === "past" ? "text-[#efe7d6] opacity-[.32]" : "text-[#efe7d6] opacity-[.48]"
          } ${onSeek ? "rounded-md hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-exm-gold" : ""}`;
          return onSeek
            ? <button key={i} ref={(el) => { lineRefs.current[i] = el; }} type="button" aria-current={state === "now" ? "true" : undefined}
                onClick={() => { onSeek(Math.max(0, e.t - Number(offset || 0))); setFollow(true); }} className={cls}>{e.l}</button>
            : <span key={i} ref={(el) => { lineRefs.current[i] = el; }} aria-current={state === "now" ? "true" : undefined} className={cls}>{e.l}</span>;
        })}
        <div aria-hidden="true" className="h-[45%]" />
      </div>
      {!follow && (
        <button type="button" onClick={() => { clearTimeout(resumeT.current); setFollow(true); }}
          className="absolute bottom-3 left-1/2 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-exm-gold-line bg-exm-bg/85 px-3.5 text-[13px] text-exm-ivory shadow-lg backdrop-blur hover:text-exm-gold">
          <LocateFixed className="h-4 w-4" aria-hidden="true" /> Bieżąca linia
        </button>
      )}
    </div>
  );
}
