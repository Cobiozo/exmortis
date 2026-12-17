import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eraser, Undo2, Volume2, Youtube } from "lucide-react";
import useMarketingConsent from "@/lib/useMarketingConsent";
import { safeSlideUrl, ytFollow, ui } from "./roomKit";

// Scena pokoju: slajdy, film YouTube albo tablica (jak treści sceny w noweeqq: SlidePresenter, RoomYoutube, tablica).
export default function RoomStage({ content, isHost, publish }) {
  if (!content) return null;
  if (content.kind === "slides") return <SlidesView content={content} isHost={isHost} publish={publish} />;
  if (content.kind === "youtube") return <YoutubeView content={content} isHost={isHost} publish={publish} />;
  if (content.kind === "board") return <BoardView content={content} isHost={isHost} publish={publish} />;
  return null;
}

function Frame({ children, label }) {
  return (
    <figure className="relative w-full aspect-video overflow-hidden rounded-xl border border-white/10 bg-black" aria-label={label}>
      {children}
    </figure>
  );
}

// ---- Slajdy -------------------------------------------------------------------------------------
function SlidesView({ content, isHost, publish }) {
  const pages = (content.pages || []).map(safeSlideUrl).filter(Boolean);
  const index = Math.min(Math.max(0, Number(content.index) || 0), Math.max(0, pages.length - 1));
  const go = useCallback((i) => {
    if (!isHost || i < 0 || i >= pages.length || i === index) return;
    publish({ ...content, index: i });
  }, [isHost, pages.length, index, content, publish]);

  // Strzałki na klawiaturze przełączają slajdy prowadzącemu (poza polami tekstowymi).
  useEffect(() => {
    if (!isHost) return undefined;
    const onKey = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.target?.isContentEditable) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") go(index + 1);
      if (e.key === "ArrowLeft" || e.key === "PageUp") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isHost, go, index]);

  if (!pages.length) return null;
  return (
    <div className="space-y-2">
      <Frame label={`Slajd ${index + 1} z ${pages.length}`}>
        <img src={pages[index]} alt={`Slajd ${index + 1}`} className="h-full w-full object-contain" />
        {pages[index + 1] && <link rel="prefetch" href={pages[index + 1]} />}
        <figcaption className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-xs text-[#F5EFE1]/85">
          {content.name ? `${content.name} · ` : ""}{index + 1} / {pages.length}
        </figcaption>
        {isHost && (
          <>
            <button type="button" aria-label="Poprzedni slajd" disabled={index === 0} onClick={() => go(index - 1)}
              className="absolute left-2 top-1/2 -translate-y-1/2 grid h-11 w-11 place-content-center rounded-full bg-black/60 text-[#F5EFE1] hover:bg-black/80 disabled:opacity-30">
              <ChevronLeft />
            </button>
            <button type="button" aria-label="Następny slajd" disabled={index >= pages.length - 1} onClick={() => go(index + 1)}
              className="absolute right-2 top-1/2 -translate-y-1/2 grid h-11 w-11 place-content-center rounded-full bg-black/60 text-[#F5EFE1] hover:bg-black/80 disabled:opacity-30">
              <ChevronRight />
            </button>
          </>
        )}
      </Frame>
      {isHost && pages.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Slajdy">
          {pages.map((src, i) => (
            <button key={src + i} type="button" role="listitem" onClick={() => go(i)} aria-current={i === index}
              className={`shrink-0 overflow-hidden rounded border ${i === index ? "border-[#C9A24A]" : "border-white/10 opacity-70 hover:opacity-100"}`}>
              <img src={src} alt={`Slajd ${i + 1}`} loading="lazy" className="h-12 w-20 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- YouTube ------------------------------------------------------------------------------------
function loadYT(cb) {
  if (window.YT && window.YT.Player) { cb(); return; }
  const prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { if (typeof prev === "function") prev(); cb(); };
  if (!document.getElementById("yt-iframe-api")) {
    const s = document.createElement("script");
    s.id = "yt-iframe-api";
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  }
}

function YoutubeView({ content, isHost, publish }) {
  const consent = useMarketingConsent();
  const [allowed, setAllowed] = useState(false);
  const holder = useRef(null);
  const player = useRef(null);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(!isHost);
  const latest = useRef(content);
  latest.current = content;
  const publishRef = useRef(publish);
  publishRef.current = publish;
  const show = isHost || consent || allowed;
  const id = content.id;

  // Prowadzący: każda zmiana odtwarzania (start, pauza, przewinięcie) idzie do uczestników.
  const report = useCallback((playing) => {
    const p = player.current;
    if (!p?.getCurrentTime) return;
    publishRef.current({ ...latest.current, playing, t: Math.round(p.getCurrentTime() * 10) / 10, at: Date.now() });
  }, []);

  useEffect(() => {
    if (!show || !id) return undefined;
    let alive = true;
    loadYT(() => {
      if (!alive || !holder.current) return;
      const el = document.createElement("div");
      holder.current.replaceChildren(el);
      player.current = new window.YT.Player(el, {
        videoId: id,
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1, controls: isHost ? 1 : 0, disablekb: isHost ? 0 : 1, start: Math.floor(Number(latest.current.t) || 0) },
        events: {
          onReady: (e) => {
            if (!alive) return;
            if (!isHost) e.target.mute();
            setReady(true);
          },
          onStateChange: (e) => {
            if (!isHost) return;
            const S = window.YT.PlayerState;
            if (e.data === S.PLAYING) report(true);
            if (e.data === S.PAUSED || e.data === S.ENDED) report(false);
          },
        },
      });
    });
    return () => {
      alive = false;
      setReady(false);
      try { player.current?.destroy?.(); } catch { /* odtwarzacz już usunięty */ }
      player.current = null;
    };
  }, [show, id, isHost, report]);

  // Prowadzący: co 15 s przypomnienie miejsca w filmie (gdy ktoś dołączył albo przewinął).
  useEffect(() => {
    if (!isHost || !ready) return undefined;
    const t = setInterval(() => {
      const p = player.current;
      if (p?.getPlayerState?.() === window.YT?.PlayerState?.PLAYING) report(true);
    }, 15000);
    return () => clearInterval(t);
  }, [isHost, ready, report]);

  // Uczestnik: odtwarzacz idzie za prowadzącym.
  useEffect(() => {
    if (isHost || !ready) return undefined;
    const t = setInterval(() => {
      const p = player.current;
      if (!p?.getCurrentTime) return;
      const S = window.YT.PlayerState;
      const step = ytFollow(latest.current, { playing: p.getPlayerState() === S.PLAYING, currentTime: p.getCurrentTime() }, Date.now());
      if (step.seekTo !== undefined) p.seekTo(step.seekTo, true);
      if (step.play === true) p.playVideo();
      if (step.play === false) p.pauseVideo();
    }, 1000);
    return () => clearInterval(t);
  }, [isHost, ready]);

  if (!show) {
    return (
      <Frame label="Film YouTube">
        <div className="absolute inset-0 grid place-content-center gap-3 p-6 text-center">
          <Youtube className="mx-auto text-[#C9A24A]" />
          <p className="text-sm">Prowadzący pokazuje film z YouTube.</p>
          <button type="button" className={ui.primary} onClick={() => setAllowed(true)}>Wczytaj film</button>
          <p className="text-xs text-white/50">Film wczyta się z serwisu YouTube.</p>
        </div>
      </Frame>
    );
  }
  return (
    <Frame label="Film YouTube">
      <div ref={holder} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
      {!isHost && <div className="absolute inset-0" aria-hidden="true" />}
      {!isHost && ready && muted && (
        <button type="button" className={ui.primary + " absolute bottom-3 left-3"}
          onClick={() => { player.current?.unMute?.(); player.current?.setVolume?.(100); setMuted(false); }}>
          <Volume2 size={16} /> Włącz dźwięk filmu
        </button>
      )}
    </Frame>
  );
}

// ---- Tablica ------------------------------------------------------------------------------------
const INK = ["#E6C57C", "#F5EFE1", "#e06666", "#6cc28a", "#6fa0f0"];

function BoardView({ content, isHost, publish }) {
  const canvas = useRef(null);
  const box = useRef(null);
  const [ink, setInk] = useState(INK[0]);
  const [width, setWidth] = useState(3);
  const drawing = useRef(null);
  const strokes = useRef(content.strokes || []);
  const timer = useRef(null);
  const latest = useRef(content);
  latest.current = content;

  const paint = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const { width: w, height: h } = c.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    if (c.width !== Math.round(w * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); }
    const ctx = c.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const all = drawing.current ? [...strokes.current, drawing.current] : strokes.current;
    for (const s of all) {
      const p = s.p || [];
      if (p.length < 2) continue;
      ctx.strokeStyle = s.c || INK[0];
      ctx.lineWidth = Math.max(1, (Number(s.w) || 3) * (w / 1000));
      ctx.beginPath();
      ctx.moveTo((p[0] / 1000) * w, (p[1] / 1000) * h);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo((p[i] / 1000) * w, (p[i + 1] / 1000) * h);
      if (p.length === 2) ctx.lineTo((p[0] / 1000) * w + 0.1, (p[1] / 1000) * h);
      ctx.stroke();
    }
  }, []);

  // Uczestnik (i prowadzący po ponownym wejściu) rysuje to, co przyszło z pokoju.
  useEffect(() => {
    if (!drawing.current) strokes.current = content.strokes || [];
    paint();
  }, [content, paint]);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => paint());
    ro.observe(el);
    return () => ro.disconnect();
  }, [paint]);

  const send = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    const list = drawing.current ? [...strokes.current, drawing.current] : strokes.current;
    publish({ ...latest.current, kind: "board", strokes: list, at: Date.now() });
  }, [publish]);

  const point = (e) => {
    const r = canvas.current.getBoundingClientRect();
    const x = Math.round(Math.min(1000, Math.max(0, ((e.clientX - r.left) / r.width) * 1000)));
    const y = Math.round(Math.min(1000, Math.max(0, ((e.clientY - r.top) / r.height) * 1000)));
    return [x, y];
  };
  const down = (e) => {
    if (!isHost) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawing.current = { c: ink, w: width, p: point(e) };
    paint();
  };
  const move = (e) => {
    const s = drawing.current;
    if (!s) return;
    const [x, y] = point(e);
    const lx = s.p[s.p.length - 2], ly = s.p[s.p.length - 1];
    if (Math.abs(x - lx) + Math.abs(y - ly) < 4) return;
    s.p.push(x, y);
    paint();
    if (!timer.current) timer.current = setTimeout(send, 600);
  };
  const up = () => {
    if (!drawing.current) return;
    strokes.current = [...strokes.current, drawing.current];
    drawing.current = null;
    send();
  };
  const undo = () => { strokes.current = strokes.current.slice(0, -1); paint(); send(); };
  const clear = () => { strokes.current = []; paint(); send(); };

  return (
    <div className="space-y-2">
      <div ref={box}>
        <Frame label="Tablica">
          <canvas ref={canvas} className={`absolute inset-0 h-full w-full ${isHost ? "cursor-crosshair touch-none" : ""}`}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
        </Frame>
      </div>
      {isHost && (
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Narzędzia tablicy">
          {INK.map((c) => (
            <button key={c} type="button" aria-label={`Kolor ${c}`} aria-pressed={ink === c} onClick={() => setInk(c)}
              className={`h-8 w-8 rounded-full border-2 ${ink === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />
          ))}
          <button type="button" className={ui.small} aria-pressed={width === 3} onClick={() => setWidth(3)}>Cienko</button>
          <button type="button" className={ui.small} aria-pressed={width === 8} onClick={() => setWidth(8)}>Grubo</button>
          <button type="button" className={ui.small} onClick={undo}><Undo2 size={14} /> Cofnij</button>
          <button type="button" className={ui.small} onClick={clear}><Eraser size={14} /> Wyczyść</button>
        </div>
      )}
    </div>
  );
}
