import React, { useEffect, useRef, useState } from "react";
import { Loader2, Check, Maximize, Minimize, ArrowRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import Watermark from "./Watermark";
import LessonLinks from "./LessonLinks";
import { watermarkOk } from "./watermarkGuard";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";

const SESSION = crypto.randomUUID();
// Prędkość odtwarzania (10.12.2026): własny przełącznik w ramce z znakiem wodnym — działa też w pełnym ekranie ramki,
// a natywne menu przeglądarki (pobieranie, pełny ekran bez znaku wodnego) zostaje wyłączone jak dotąd.
const RATES = [0.75, 1, 1.25, 1.5, 1.75];
const savedRate = () => { try { const r = Number(localStorage.getItem("exm_kurs_rate")); return RATES.includes(r) ? r : 1; } catch { return 1; } };

// Odtwarzacz lekcji: link 60 min (odświeżany), znak wodny z kontrolą integralności, jedno odtwarzanie naraz.
// api: "course" (dawne kursy) albo "courseKit" (kursy z pakietu: kilka nagrań w lekcji, podgląd administratora).
export default function LessonPlayer({ accessId, lesson, onDone, onNext, nextTitle, api = "course", videoKey = "", previewProductId = "", resumeFrom, autoComplete = true, paused = false, hideMeta = false }) {
  const { user } = useAuth();
  const pod = usePodcastPlayer();
  const [rate, setRate] = useState(savedRate);
  const ref = useRef(null);
  const box = useRef(null);
  const lastSave = useRef(0);
  const posRef = useRef(0);
  const resumeAt = useRef(null);
  const retried = useRef(false);
  const [src, setSrc] = useState(null);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(lesson.completed);
  const [full, setFull] = useState(false);
  const [stamp] = useState(() => new Date().toLocaleString("pl-PL"));

  const call = (action, extra = {}) =>
    base44.functions.invoke(api, {
      action, lesson_id: lesson.id, session_id: SESSION,
      ...(previewProductId ? { preview_product_id: previewProductId } : { access_id: accessId }),
      ...(api === "courseKit" && videoKey ? { video_key: videoKey } : {}),
      ...extra,
    });
  const startPos = resumeFrom ?? lesson.position_s ?? 0;

  // Zakładka „Mój zeszyt” / „Materiały”: film się zatrzymuje, pozycja zostaje w odtwarzaczu.
  useEffect(() => { if (paused && ref.current && !ref.current.paused) ref.current.pause(); }, [paused]);
  useEffect(() => { if (ref.current) ref.current.playbackRate = rate; try { localStorage.setItem("exm_kurs_rate", String(rate)); } catch { /* bez pamięci */ } }, [rate, src]);

  const loadUrl = () => call("play").then((r) => setSrc(r.data))
    .catch((e) => setErr(e?.response?.data?.error || "Wideo nie chce się wczytać. Spróbuj za chwilę."));

  useEffect(() => { if (lesson.has_video) loadUrl(); }, [lesson.id, videoKey]);

  // Zapis pozycji przy opuszczeniu lekcji — przejście do innej nie zapisuje jej samo.
  useEffect(() => {
    posRef.current = startPos || 0;
    return () => { if (posRef.current > 0) call("progress", { position_s: posRef.current }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, videoKey]);

  // Link wygasa po 60 min — odświeżamy co 50 min, zachowując pozycję.
  useEffect(() => {
    if (!src || src.embed || (src.server && !src.expires_in)) return; // zwykły link z serwera nie wygasa
    // Podpisany link (plik w aplikacji: 60 min, własny serwer: wg ustawień) — odświeżamy 10 min przed końcem.
    const ms = src.expires_in ? Math.max(5 * 60, src.expires_in - 10 * 60) * 1000 : 50 * 60000;
    const t = setTimeout(() => { resumeAt.current = ref.current?.currentTime || 0; loadUrl(); }, ms);
    return () => clearTimeout(t);
  }, [src]);

  // Kontrola znaku wodnego co 3 s.
  useEffect(() => {
    if (!src) return;
    const t = setInterval(() => {
      if (!watermarkOk(box.current) && ref.current && !ref.current.paused) {
        ref.current.pause();
        setErr("Odtwarzanie wstrzymane. Odśwież stronę.");
        call("violation");
      }
    }, 3000);
    return () => clearInterval(t);
  }, [src]);

  useEffect(() => {
    const h = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const toggleFull = () => {
    if (box.current.requestFullscreen && !navigator.userAgent.match(/iPhone/)) {
      document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen();
    } else setFull((f) => !f);
  };

  const send = (extra = {}) =>
    call("progress", { position_s: ref.current?.currentTime || 0, ...extra }).then((r) => {
      if (r.data?.stopped) { ref.current?.pause(); setSrc(null); setErr("Oglądasz teraz na innym urządzeniu."); }
    });

  const onTime = () => {
    const v = ref.current;
    posRef.current = v.currentTime;
    if (Date.now() - lastSave.current > 15000) { lastSave.current = Date.now(); send(); }
    if (autoComplete && !done && v.duration && v.currentTime / v.duration > 0.9) { setDone(true); onDone(lesson.id); send({ completed: true }); }
  };

  const fakeFull = full && !document.fullscreenElement;

  return (
    <div className="min-w-0">
      <div ref={box} className={`relative bg-black border hairline overflow-hidden ${fakeFull ? "fixed inset-0 z-[100]" : full ? "" : "aspect-video"}`} onContextMenu={(e) => e.preventDefault()}>
        {!lesson.has_video ? (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-foreground/55">Wideo jest przygotowywane.</p>
        ) : err ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-sm text-[#E8C547]">{err}</p>
            {!/innym urządzeniu|wstrzyman/i.test(err) && (
              <button onClick={() => { setErr(""); setSrc(null); retried.current = false; loadUrl(); }} className="btn-ghost !px-4 !py-2 text-[10px]">Spróbuj ponownie</button>
            )}
            {/innym urządzeniu/i.test(err) && (
              <button onClick={() => { setErr(""); setSrc(null); loadUrl(); }} className="btn-ghost !px-4 !py-2 text-[10px]">Oglądaj tutaj</button>
            )}
          </div>
        ) : !src ? (
          <Loader2 className="absolute inset-0 m-auto h-6 w-6 animate-spin gold-text" />
        ) : src.embed ? (
          // Vimeo / YouTube / Bunny: odtwarzacz dostawcy; ukończenie oznaczasz przyciskiem pod filmem.
          <iframe src={src.embed} title={lesson.title} className="absolute inset-0 w-full h-full" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        ) : (
          <video ref={ref} src={src.url} controls controlsList="nodownload nofullscreen noremoteplayback noplaybackrate" disablePictureInPicture disableRemotePlayback playsInline className="w-full h-full"
            onLoadedMetadata={(e) => {
              const at = resumeAt.current ?? (!lesson.completed ? startPos : 0);
              e.currentTarget.playbackRate = rate;
              if (at) e.currentTarget.currentTime = at;
              if (resumeAt.current != null) { resumeAt.current = null; e.currentTarget.play().catch(() => {}); }
            }}
            onTimeUpdate={onTime} onPause={() => send()} preload="metadata"
            onPlay={() => { if (pod?.playing) pod.pause(); }}
            onRateChange={(e) => { const r = e.currentTarget.playbackRate; if (RATES.includes(r) && r !== rate) setRate(r); }}
            onError={() => {
              // Podpisany link mógł wygasnąć — jedna próba odświeżenia z zachowaniem pozycji; potem komunikat.
              if ((!src.server || src.expires_in) && !retried.current) { retried.current = true; resumeAt.current = ref.current?.currentTime || 0; loadUrl(); return; }
              setErr("Film nie chce się wczytać. Sprawdź połączenie i spróbuj ponownie.");
            }} />
        )}
        {src && !err && <Watermark text={`${user?.email || ""} · ${src.license} · ${stamp}`} />}
        {src && !err && !src.embed && (
          <button type="button" onClick={() => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length])}
            aria-label={`Prędkość odtwarzania ${String(rate).replace(".", ",")}×. Zmień`}
            className="absolute top-3 right-14 z-30 min-w-10 px-2 py-1.5 bg-black/50 text-white/85 hover:text-white text-[12px] font-mono">
            {String(rate).replace(".", ",")}×
          </button>
        )}
        {src && !err && !src.embed && (
          <button onClick={toggleFull} aria-label={full ? "Zamknij pełny ekran" : "Pełny ekran"} className="absolute top-3 right-3 z-30 p-2 bg-black/50 text-white/80 hover:text-white">
            {full ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
        )}
      </div>
      <div className="mt-6 flex flex-wrap sm:flex-nowrap items-start justify-between gap-4 sm:gap-6">
        <h2 className="shop-heading text-2xl text-[#F5EFE1]">{lesson.title}</h2>
        {done ? <span className="technical text-[10px] gold-text flex items-center gap-1 shrink-0"><Check className="h-4 w-4" /> UKOŃCZONA</span> : (
          <button onClick={() => { setDone(true); onDone(lesson.id); send({ completed: true }); }} className="btn-ghost !px-4 !py-2 text-[10px] shrink-0">Oznacz jako ukończoną</button>
        )}
      </div>
      {onNext && (
        <button onClick={onNext} className={`mt-5 ${done ? "btn-relic" : "btn-ghost"} !px-5 !py-3 text-[10px] max-w-full`}>
          <span className="truncate">Dalej: {String(nextTitle || "")}</span> <ArrowRight className="h-4 w-4 shrink-0" />
        </button>
      )}
      {lesson.description && <p className="mt-4 text-foreground/65 leading-relaxed whitespace-pre-line">{lesson.description}</p>}
      <LessonLinks accessId={accessId} lesson={lesson} />
    </div>
  );
}