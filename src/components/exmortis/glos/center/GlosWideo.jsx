import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, Loader2, Lock, Maximize, Minimize, Play, Video } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import Watermark from "@/components/account/course/Watermark";
import { watermarkOk } from "@/components/account/course/watermarkGuard";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { parseChapters } from "@/components/exmortis/podcast/podcastUtils";
import { usePageMeta } from "@/lib/usePageMeta";
import { datePl, fmt, minutes } from "./glosData";
import { Empty, Skeleton } from "./ui";
import { SaveButton } from "./libUi";
import useMarketingConsent from "@/lib/useMarketingConsent";

// Głos → Wideo (6.12.2026): filmy niezależne od spotkań. Lista publiczna, oglądanie po zalogowaniu.
// Miejsce w filmie pamięta ta przeglądarka i konto osoby zalogowanej (etap 5 biblioteki).
let cache = null;
const loadWideo = () => {
  if (!cache) {
    cache = base44.functions.invoke("glosWideo", { action: "list" })
      .then((r) => ({
        items: Array.isArray(r?.data?.items) ? r.data.items : [],
        kolekcje: Array.isArray(r?.data?.kolekcje) ? r.data.kolekcje : [],
        next: r?.data?.next || null,
      }))
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
};
export function useWideo() {
  const [st, setSt] = useState({ data: null, error: false });
  useEffect(() => {
    let off = false;
    loadWideo().then((d) => !off && setSt({ data: d, error: false })).catch(() => !off && setSt({ data: null, error: true }));
    return () => { off = true; };
  }, []);
  return st;
}
const POS = (id) => `wideo_pos_${id}`;
const libEvent = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* */ } };
export const readPos = (id) => { try { return Number(localStorage.getItem(POS(id))) || 0; } catch { return 0; } };
const lenOf = (v) => v.dlugosc_s || 0;

export function videoTitle(video) {
  const full = video.tytul || "";
  const match = full.match(/^(Wieczór powrotu\s*#\s*\d+)(?:\s*[:–—.\-]\s*|\s+)(\S.*)$/i);
  return match ? { title: match[2], series: match[1] } : { title: full, series: "" };
}
// Film z YouTube bez daty nagrania: bez daty (data dodania na stronę myliłaby się z datą rozmowy).
const dayOf = (v) => (v.data_nagrania ? datePl(v.data_nagrania) : v.yt ? "" : v.opublikowano ? datePl(v.opublikowano) : "");
const plTime = (iso) => new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

function Poster({ v, className = "" }) {
  // Film z YouTube bez własnej okładki: miniatura z YouTube tylko po zgodzie na treści zewnętrzne (jak w innych odtwarzaczach strony).
  const consent = useMarketingConsent();
  const [ytThumb, setYtThumb] = useState("maxresdefault");
  const cover = v.okladka || (v.yt && consent ? `https://i.ytimg.com/vi/${v.yt}/${ytThumb}.jpg` : "");
  return (
    <span className={`relative block aspect-video overflow-hidden bg-[radial-gradient(120%_90%_at_70%_20%,#5C1A1B_0%,#1a0b0b_45%,#070707_100%)] ${className}`}>
      {cover && <img src={cover} alt="" loading="lazy" onError={() => !v.okladka && setYtThumb((t) => (t === "maxresdefault" ? "hqdefault" : t))} className="absolute inset-0 h-full w-full object-cover opacity-80" />}
      {!cover && v.yt && (
        <span className="absolute inset-0 flex flex-col justify-between p-[6%]">
          <span className="font-exm-wordmark text-[11px] tracking-[0.24em] text-exm-gold">GŁOS · WIDEO</span>
          <span className="line-clamp-2 font-exm-serif text-[clamp(17px,2.6vw,26px)] leading-tight text-exm-ivory">{v.tytul}</span>
        </span>
      )}
      {!cover && !v.yt && (
        <span className="absolute inset-0 flex flex-col justify-between p-[6%]">
          <span className="font-exm-wordmark text-[11px] tracking-[0.24em] text-exm-gold">GŁOS · WIDEO</span>
          <span className="font-exm-serif text-[clamp(18px,3vw,30px)] leading-tight text-exm-ivory">{dayOf(v)}</span>
        </span>
      )}
    </span>
  );
}

export function NextEvening({ next }) {
  if (!next) return null;
  const href = next.short_path ? `/${next.short_path}` : `/spotkania/${next.slug}`;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4 sm:p-5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-exm-surface-2 text-exm-gold"><CalendarDays className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-semibold text-exm-gold">Najbliższy wieczór · na żywo{next.format === "Online" ? " online" : ""}</p>
        <p className="truncate font-exm-serif text-[20px] text-exm-ivory">{next.title}</p>
        <p className="text-[13.5px] text-exm-muted first-letter:uppercase">{plTime(next.start_datetime)} · nagranie pojawi się tutaj po spotkaniu</p>
      </div>
      <Link to={href} className="btn-ghost shrink-0 !px-4 !py-2 text-[14px]">Zapisz się</Link>
    </div>
  );
}

export function VideoCard({ v }) {
  const pos = readPos(v.id);
  const len = lenOf(v);
  const { title, series } = videoTitle(v);
  return (
    <Link to={`/glos/wideo/${v.slug}`} className="group block min-w-0">
      <span className="relative block overflow-hidden rounded-[var(--exm-r-card)] shadow-[0_10px_28px_rgba(0,0,0,.55)]">
        <Poster v={v} />
        {len > 0 && <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[12px] text-exm-ivory">{minutes(len)}</span>}
        <span className="absolute inset-0 grid place-items-center opacity-0 transition group-hover:opacity-100"><span className="grid h-14 w-14 place-items-center rounded-full bg-exm-ivory/90 text-exm-bg"><Play className="ml-1 h-6 w-6" aria-hidden="true" /></span></span>
        {pos > 30 && len > 0 && <span className="absolute inset-x-0 bottom-0 h-1 bg-white/15"><span className="block h-full bg-exm-gold" style={{ width: `${Math.min(100, (pos / len) * 100)}%` }} /></span>}
      </span>
      <span className="mt-3 block break-words font-exm-serif text-[18px] text-exm-ivory group-hover:text-exm-gold">{title}</span>
      <span className="block text-[12.5px] text-exm-muted">{[series, dayOf(v), v.yt && "YouTube"].filter(Boolean).join(" · ")}{pos > 30 && len > 0 ? ` · zostało ${minutes(Math.max(0, len - pos))}` : ""}</span>
      {v.yt
        ? <span className="mt-1 flex items-center gap-1.5 text-xs text-exm-text"><Play size={13} aria-hidden="true" />Bez logowania</span>
        : <span className="mt-1 flex items-center gap-1.5 text-xs text-exm-text"><Lock size={13} aria-hidden="true" />Wymaga bezpłatnego konta</span>}
    </Link>
  );
}

export function GlosWideoList() {
  const { data, error } = useWideo();
  const [kol, setKol] = useState("");
  const items = (data?.items || []).filter((v) => !kol || v.kolekcja_id === kol);
  const started = (data?.items || []).filter((v) => readPos(v.id) > 30).slice(0, 3);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="exm-h2">Wideo</h1>
        <p className="mt-1 max-w-[62ch] text-[15px] text-exm-muted">Filmy i nagrania wieczorów — oglądaj we własnym tempie. Nagrania wieczorów z bezpłatnym kontem (wracasz w to samo miejsce), filmy z YouTube bez logowania.</p>
      </div>
      {error ? <Empty title="Nie udało się wczytać filmów">Odśwież stronę za chwilę.</Empty> : !data ? <Skeleton rows={3} /> : (
        <>
          {started.length > 0 && (
            <section>
              <h2 className="exm-h3 mb-4">Oglądaj dalej</h2>
              <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">{started.map((v) => <VideoCard key={v.id} v={v} />)}</div>
            </section>
          )}
          {data.kolekcje.length > 0 && (
            <div role="group" aria-label="Kolekcje" className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setKol("")} aria-pressed={!kol}
                className={`inline-flex min-h-[40px] items-center rounded-full border px-4 text-[14px] ${!kol ? "border-exm-ivory bg-exm-ivory text-exm-bg" : "border-exm-line-strong text-exm-text hover:border-exm-gold-line"}`}>Wszystkie</button>
              {data.kolekcje.map((k) => (
                <button key={k.id} type="button" onClick={() => setKol(k.id)} aria-pressed={kol === k.id}
                  className={`inline-flex min-h-[40px] items-center rounded-full border px-4 text-[14px] ${kol === k.id ? "border-exm-ivory bg-exm-ivory text-exm-bg" : "border-exm-line-strong text-exm-text hover:border-exm-gold-line"}`}>{k.tytul}</button>
              ))}
            </div>
          )}
          {items.length ? (
            <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">{items.map((v) => <VideoCard key={v.id} v={v} />)}</div>
          ) : <Empty title={kol ? "Ta kolekcja jest jeszcze pusta" : "Pierwsze wideo wkrótce"}>Filmy pojawiają się tutaj po dodaniu w panelu Głosu.</Empty>}
          <NextEvening next={data.next} />
        </>
      )}
    </div>
  );
}

// Odtwarzacz: podpisany link (odświeżany), bez pobierania, znak wodny z e-mailem, zapis miejsca co 5 s.
function VideoPlayer({ v, seek }) {
  const { user } = useAuth();
  const audio = usePodcastPlayer();
  const ref = useRef(null);
  const box = useRef(null);
  const resumeAt = useRef(seek ? seek.t : readPos(v.id) > 30 ? readPos(v.id) : null);
  const retried = useRef(false);
  const started = useRef(false);
  const [src, setSrc] = useState(null);
  const [err, setErr] = useState("");
  const [full, setFull] = useState(false);
  const [embedPlaying, setEmbedPlaying] = useState(false);
  const [stamp] = useState(() => new Date().toLocaleString("pl-PL"));
  const call = (action) => base44.functions.invoke("glosWideo", { action, id: v.id });
  const load = () => call("play").then((r) => { setSrc(r.data); retried.current = false; })
    .catch((e) => setErr(e?.response?.data?.error || "Nagranie nie chce się wczytać. Spróbuj za chwilę."));
  useEffect(() => { load(); }, [v.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!src?.expires_in) return undefined;
    const t = setTimeout(() => { resumeAt.current = ref.current?.currentTime || 0; load(); }, Math.max(60, src.expires_in - 120) * 1000);
    return () => clearTimeout(t);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!src) return undefined;
    const t = setInterval(() => {
      const el = ref.current;
      if (el && !el.paused) { try { localStorage.setItem(POS(v.id), String(Math.floor(el.currentTime))); } catch { /* */ } libEvent("exm:progress", { kind: "wideo", id: v.id, pos: el.currentTime }); }
      if (!watermarkOk(box.current) && el && !el.paused) { el.pause(); setErr("Odtwarzanie wstrzymane. Odśwież stronę."); call("violation"); }
    }, 5000);
    return () => clearInterval(t);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const stopVideo = () => {
      ref.current?.pause();
      setEmbedPlaying(false);
    };
    window.addEventListener("exm:audio-play", stopVideo);
    return () => window.removeEventListener("exm:audio-play", stopVideo);
  }, []);
  useEffect(() => { if (seek && ref.current) { ref.current.currentTime = seek.t; ref.current.play().catch(() => {}); } }, [seek]);
  useEffect(() => {
    const h = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  const toggleFull = () => {
    if (box.current.requestFullscreen && !navigator.userAgent.match(/iPhone/)) { document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen(); }
    else setFull((f) => !f);
  };
  const fakeFull = full && !document.fullscreenElement;

  return (
    <div ref={box} className={`relative overflow-hidden bg-black ${fakeFull ? "fixed inset-0 z-[100]" : full ? "" : "aspect-video rounded-[var(--exm-r-card)] border border-exm-line"}`} onContextMenu={(e) => e.preventDefault()}>
      {err ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-[15px] text-[#E8C547]">{err}</p>
          {!/wstrzyman/i.test(err) && <button type="button" onClick={() => { setErr(""); setSrc(null); load(); }} className="btn-ghost !px-4 !py-2 text-[13px]">Spróbuj ponownie</button>}
        </div>
      ) : !src ? <Loader2 className="absolute inset-0 m-auto h-6 w-6 animate-spin text-exm-gold" />
        : src.embed ? (
          embedPlaying ? <iframe src={embedPlaying} title={v.tytul} className="absolute inset-0 h-full w-full" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            : <div className="absolute inset-0 grid place-items-center">
                <Poster v={v} className="absolute inset-0 !aspect-auto" />
                <button type="button" className="btn-relic relative" onClick={() => {
                  const url = new URL(src.embed);
                  url.searchParams.set("autoplay", "1");
                  audio?.pause();
                  setEmbedPlaying(url.href);
                }}><Play className="h-4 w-4" aria-hidden="true" /> Odtwórz film</button>
              </div>
        )
        : (
          <video ref={ref} src={src.url} controls controlsList="nodownload nofullscreen noremoteplayback" disablePictureInPicture disableRemotePlayback playsInline preload="metadata" className="h-full w-full"
            onPlay={() => { audio?.pause(); if (!started.current) { started.current = true; libEvent("exm:play-start", { kind: "wideo", id: v.id }); } }}
            onPause={(e) => { if (!e.currentTarget.ended) libEvent("exm:progress", { kind: "wideo", id: v.id, pos: e.currentTarget.currentTime, now: true }); }}
            onEnded={() => { try { localStorage.removeItem(POS(v.id)); } catch { /* */ } libEvent("exm:progress", { kind: "wideo", id: v.id, pos: 0, done: true }); }}
            onLoadedMetadata={(e) => { if (resumeAt.current != null) { e.currentTarget.currentTime = resumeAt.current; resumeAt.current = null; } }}
            onError={() => {
              if (!retried.current) { retried.current = true; resumeAt.current = ref.current?.currentTime || 0; load(); return; }
              setErr("Nagranie nie chce się wczytać. Sprawdź połączenie i spróbuj ponownie.");
            }} />
        )}
      {src && !err && <Watermark text={`${user?.email || ""} · ${src.license} · ${stamp}`} />}
      {src && !err && !src.embed && (
        <button type="button" onClick={toggleFull} aria-label={full ? "Zamknij pełny ekran" : "Pełny ekran"} className="absolute right-3 top-3 z-30 bg-black/50 p-2 text-white/80 hover:text-white">
          {full ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>
      )}
    </div>
  );
}

// Film z publicznego YouTube (18.12.2026): bez konta, bez znaku wodnego. Odtwarzacz (tryb nocookie) ładuje się
// dopiero po kliknięciu — wcześniej nic nie idzie do YouTube. Start odtwarzania zatrzymuje podcast w tle.
function YouTubePublic({ v }) {
  const audio = usePodcastPlayer();
  const consent = useMarketingConsent();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const stop = () => setOn(false);
    window.addEventListener("exm:audio-play", stop);
    return () => window.removeEventListener("exm:audio-play", stop);
  }, []);
  if (on) {
    return (
      <div className="relative aspect-video overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-black">
        <iframe src={`https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&rel=0`} title={v.tytul} className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    );
  }
  return (
    <div>
      <button type="button" onClick={() => { audio?.pause(); setOn(true); libEvent("exm:play-start", { kind: "wideo", id: v.id }); }} aria-label={`Odtwórz film: ${v.tytul}`}
        className="group relative block w-full overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line">
        <Poster v={v} />
        <span className="absolute inset-0 grid place-items-center bg-black/25">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-exm-gold text-exm-bg shadow-lg transition-transform group-hover:scale-105"><Play className="ml-1 h-8 w-8" fill="currentColor" aria-hidden="true" /></span>
        </span>
      </button>
      {!consent && <p className="mt-2 text-[12px] text-exm-muted">Odtwarzacz YouTube wczyta się po kliknięciu (adres IP, pliki cookies).</p>}
    </div>
  );
}

export function GlosWideo() {
  const { slug } = useParams();
  return <VideoDetail key={slug} slug={slug} />;
}

function VideoDetail({ slug }) {
  const { data, error } = useWideo();
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [on, setOn] = useState(false);
  const [seek, setSeek] = useState(null);
  const v = data?.items.find((x) => x.slug === slug);
  useEffect(() => { if (v) document.title = `${v.tytul} — wideo | Głos exmortis`; }, [v]);
  usePageMeta({ canonical: v ? `/glos/wideo/${v.slug}` : undefined, ogImage: v?.okladka || (v?.yt ? `https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg` : undefined) });
  if (error) return <Empty title="Nie udało się wczytać nagrania">Odśwież stronę za chwilę.</Empty>;
  if (!data) return <Skeleton rows={4} />;
  if (!v) return <Empty title="Nie ma takiego nagrania" action={<Link to="/glos/wideo" className="btn-ghost">Wszystkie filmy</Link>}>Nagranie mogło zostać zdjęte albo link jest niepełny.</Empty>;

  const pos = readPos(v.id);
  const len = lenOf(v);
  const parts = parseChapters(v.czesci);
  const back = encodeURIComponent(`/glos/wideo/${v.slug}`);
  const start = (t) => { setOn(true); if (t != null) setSeek({ t, k: Date.now() }); };
  const gate = (
    <div className="max-w-[360px] rounded-[var(--exm-r-card)] border border-exm-line bg-black/75 p-5 text-center backdrop-blur sm:border-0">
      <Lock className="mx-auto h-5 w-5 text-exm-gold" aria-hidden="true" />
      <p className="mt-2 font-exm-serif text-[20px] text-exm-ivory">Nagranie dla osób z kontem</p>
      <p className="mt-1 text-[14px] text-exm-muted">Konto jest bezpłatne. Zapamiętamy, w którym miejscu skończysz.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link to={`/login?returnTo=${back}`} className="btn-relic !px-4 !py-2 text-[14px]">Zaloguj się</Link>
        <Link to={`/register?returnTo=${back}`} className="btn-ghost !px-4 !py-2 text-[14px]">Załóż konto</Link>
      </div>
    </div>
  );
  const guest = !isLoadingAuth && !isAuthenticated;
  const { title, series } = videoTitle(v);
  const related = v.kolekcja_id ? data.items.find((item) => item.id !== v.id && item.kolekcja_id === v.kolekcja_id) : null;

  return (
    <div className="space-y-8">
      <div>
        <Link to="/glos/wideo" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-exm-muted hover:text-exm-ivory"><ArrowLeft size={16} aria-hidden="true" />Wszystkie nagrania</Link>
        <p className="exm-eyebrow">{["Wideo", series].filter(Boolean).join(" · ")}</p>
        <h1 className="exm-h2 mt-3 break-words">{title}</h1>
        <p className="mt-1 text-[15px] text-exm-muted">{[dayOf(v), len ? minutes(len) : "", v.yt ? "YouTube · oglądasz bez logowania" : ""].filter(Boolean).join(" · ")}</p>
        <div className="mt-4"><SaveButton typ="odcinek" id={`wideo:${v.id}`} variant="wideo" /></div>
      </div>
      <div className={`grid items-start gap-6 ${parts.length ? "lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]" : ""}`}>
        {/* Odtwarzacz nie wyższy niż ekran: tytuł nad nim zostaje widoczny (18.12.2026). Pełny ekran — przyciskiem w odtwarzaczu. */}
        <div className="min-w-0 max-w-[max(560px,min(100%,calc((100dvh-300px)*16/9)))]">
          {v.yt ? <YouTubePublic v={v} /> : on && isAuthenticated ? <VideoPlayer v={v} seek={seek} /> : (
            <div className="relative overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line">
              <Poster v={v} />
              <div className={`absolute inset-0 place-items-center bg-black/35 p-4 text-center ${guest ? "hidden sm:grid" : "grid"}`}>
                {isLoadingAuth ? <Loader2 className="h-6 w-6 animate-spin text-exm-gold" /> : isAuthenticated ? (
                  <button type="button" onClick={() => start(null)} aria-label="Oglądaj nagranie" className="grid h-20 w-20 place-items-center rounded-full bg-exm-ivory/90 text-exm-bg hover:bg-white"><Play className="ml-1 h-8 w-8" aria-hidden="true" /></button>
                ) : gate}
              </div>
            </div>
          )}
          {guest && !v.yt && <div className="mt-4 sm:hidden">{gate}</div>}
          {isAuthenticated && !on && !v.yt && (
            <div className="mt-4 flex flex-wrap gap-3">
              {pos > 30 ? <>
                <button type="button" className="btn-relic" onClick={() => start(null)}><Play className="h-4 w-4" aria-hidden="true" /> Wznów od {fmt(pos)}</button>
                <button type="button" className="btn-ghost" onClick={() => { try { localStorage.removeItem(POS(v.id)); } catch { /* */ } start(0); }}>Od początku</button>
              </> : <button type="button" className="btn-relic" onClick={() => start(null)}><Video className="h-4 w-4" aria-hidden="true" /> Oglądaj</button>}
            </div>
          )}
          {v.opis && <p className="mt-5 max-w-[70ch] text-[16px] leading-relaxed text-exm-text">{v.opis}</p>}
        </div>
        {parts.length > 0 && (
          <aside className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4">
            <h2 className="exm-h3 mb-3">Części nagrania</h2>
            <ol className="space-y-1">
              {parts.map((c) => (
                <li key={`${c.t}-${c.title}`}>
                  <button type="button" disabled={!isAuthenticated} onClick={() => start(c.t)} className="grid w-full grid-cols-[64px_minmax(0,1fr)] gap-2 rounded-md px-2 py-2 text-left hover:bg-white/[0.04] disabled:cursor-default">
                    <span className="tabular-nums text-exm-gold">{fmt(c.t)}</span><span className="text-exm-ivory">{c.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
      {related && <section className="max-w-md"><h2 className="exm-h3 mb-4">Z tej samej kolekcji</h2><VideoCard v={related} /></section>}
      <NextEvening next={data.next} />
    </div>
  );
}