import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CalendarDays, Loader2, Lock, Maximize, Minimize, Play, Video } from "lucide-react";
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

// Głos → Wideo (6.12.2026, decyzja Dawida): filmy niezależne od spotkań, opcjonalnie w kolekcjach (panel: Głos → Wideo).
// Lista jest publiczna, oglądanie — po zalogowaniu. Miejsce w filmie zapamiętuje ta przeglądarka i konto (Moja biblioteka).
// Klucze postępu i biblioteki zostają „wieczor”/„wiecz_pos_” — te same co w Wieczorach, więc Moja biblioteka działa bez zmian.
let cache = null;
const loadWideo = () => {
  if (!cache) {
    cache = base44.functions.invoke("glosWideo", { action: "list" })
      .then((r) => ({ items: Array.isArray(r?.data?.items) ? r.data.items : [], kolekcje: Array.isArray(r?.data?.kolekcje) ? r.data.kolekcje : [], next: r?.data?.next || null }))
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
};
export function useWideo() {
  const [st, setSt] = useState({ data: null, error: false });
  useEffect(() => { let off = false; loadWideo().then((d) => !off && setSt({ data: d, error: false })).catch(() => !off && setSt({ data: null, error: true })); return () => { off = true; }; }, []);
  return st;
}

const POS = (id) => `wiecz_pos_${id}`;
const LEN = (id) => `wiecz_len_${id}`;
const num = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const put = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* */ } };
const drop = (k) => { try { localStorage.removeItem(k); } catch { /* */ } };
export const readPos = (id) => num(POS(id));
export const lenOf = (v) => Number(v.dlugosc_s) || num(LEN(v.id)) || 0;
const libEvent = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* */ } };
const plTime = (iso) => new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const dayOf = (v) => v.data_nagrania || v.opublikowano;
export const startedVideos = (items) => items.filter((v) => readPos(v.id) > 30);

function Poster({ v, className = "" }) {
  return (
    <span className={`relative block aspect-video overflow-hidden bg-[radial-gradient(120%_90%_at_70%_20%,#5C1A1B_0%,#1a0b0b_45%,#070707_100%)] ${className}`}>
      {v.okladka ? <img src={v.okladka} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-85" /> : (
        <span className="absolute inset-0 flex flex-col justify-between p-[6%]">
          <span className="font-exm-wordmark text-[11px] tracking-[0.24em] text-exm-gold">EXMORTIS · WIDEO</span>
          <span className="font-exm-serif text-[clamp(18px,3vw,30px)] leading-tight text-exm-ivory line-clamp-3">{v.tytul}</span>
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
        <p className="text-[13.5px] text-exm-muted first-letter:uppercase">{plTime(next.start_datetime)}</p>
      </div>
      <Link to={href} className="btn-ghost shrink-0 !px-4 !py-2 text-[14px]">Zapisz się</Link>
    </div>
  );
}

export function VideoCard({ v }) {
  const pos = readPos(v.id);
  const len = lenOf(v);
  return (
    <Link to={`/glos/wideo/${v.slug}`} className="group block min-w-0">
      <span className="relative block overflow-hidden rounded-[var(--exm-r-card)] shadow-[0_10px_28px_rgba(0,0,0,.55)]">
        <Poster v={v} />
        {len > 0 && <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[12px] text-exm-ivory">{minutes(len)}</span>}
        <span className="absolute inset-0 grid place-items-center opacity-0 transition group-hover:opacity-100"><span className="grid h-14 w-14 place-items-center rounded-full bg-exm-ivory/90 text-exm-bg"><Play className="ml-1 h-6 w-6" aria-hidden="true" /></span></span>
        {pos > 30 && len > 0 && <span className="absolute inset-x-0 bottom-0 h-1 bg-white/15"><span className="block h-full bg-exm-gold" style={{ width: `${Math.min(100, (pos / len) * 100)}%` }} /></span>}
      </span>
      <span className="mt-3 block truncate font-exm-serif text-[18px] text-exm-ivory group-hover:text-exm-gold">{v.tytul}</span>
      <span className="block text-[12.5px] text-exm-muted">{datePl(dayOf(v))}{pos > 30 && len > 0 ? ` · zostało ${minutes(Math.max(0, len - pos))}` : ""}</span>
    </Link>
  );
}

const Grid = ({ items }) => <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">{items.map((v) => <VideoCard key={v.id} v={v} />)}</div>;

export function GlosWideoList() {
  const { data, error } = useWideo();
  const [params, setParams] = useSearchParams();
  const kol = data?.kolekcje.find((k) => k.slug === params.get("kolekcja")) || null;
  const items = data ? data.items.filter((v) => !kol || v.kolekcja_id === kol.id) : [];
  const started = kol ? [] : startedVideos(items);
  const chip = (on) => `shrink-0 rounded-full border px-4 py-2 text-[14px] transition ${on ? "border-exm-gold bg-exm-gold text-exm-bg font-semibold" : "border-exm-line text-exm-muted hover:text-exm-ivory"}`;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="exm-h2">{kol ? kol.tytul : "Wideo"}</h1>
        <p className="mt-1 max-w-[62ch] text-[15px] text-exm-muted">{kol?.opis || "Nagrania Wieczorów powrotu i inne filmy — oglądaj we własnym tempie i wracaj w to samo miejsce. Oglądanie z bezpłatnym kontem."}</p>
      </div>
      {error ? <Empty title="Nie udało się wczytać filmów">Odśwież stronę za chwilę.</Empty> : !data ? <Skeleton rows={3} /> : (
        <>
          {data.kolekcje.length > 0 && (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Kolekcje">
              <button type="button" role="tab" aria-selected={!kol} className={chip(!kol)} onClick={() => setParams({}, { replace: true })}>Wszystkie</button>
              {data.kolekcje.map((k) => <button key={k.id} type="button" role="tab" aria-selected={kol?.id === k.id} className={chip(kol?.id === k.id)} onClick={() => setParams({ kolekcja: k.slug }, { replace: true })}>{k.tytul}</button>)}
            </div>
          )}
          {started.length > 0 && (
            <section>
              <h2 className="exm-h3 mb-4">Oglądaj dalej</h2>
              <Grid items={started.slice(0, 3)} />
            </section>
          )}
          {items.length ? (
            <section>
              {started.length > 0 && <h2 className="exm-h3 mb-4">Wszystkie filmy</h2>}
              <Grid items={items} />
            </section>
          ) : <Empty title="Pierwsze nagranie wkrótce">Nagrania pojawiają się tutaj po Wieczorach powrotu. Zapisz się na najbliższy, a nagranie będzie czekać w Głosie.</Empty>}
          <NextEvening next={data.next} />
        </>
      )}
    </div>
  );
}

// Odtwarzacz: podpisany link (odświeżany przed wygaśnięciem), bez pobierania, znak wodny z e-mailem, zapis miejsca co 5 s.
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
      if (el && !el.paused) { put(POS(v.id), Math.floor(el.currentTime)); libEvent("exm:progress", { kind: "wieczor", id: v.id, pos: el.currentTime }); }
      if (!watermarkOk(box.current) && el && !el.paused) { el.pause(); setErr("Odtwarzanie wstrzymane. Odśwież stronę."); call("violation"); }
    }, 5000);
    return () => clearInterval(t);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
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
        : src.embed ? <iframe src={src.embed} title={v.tytul} className="absolute inset-0 h-full w-full" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        : (
          <video ref={ref} src={src.url} controls controlsList="nodownload nofullscreen noremoteplayback" disablePictureInPicture disableRemotePlayback playsInline preload="metadata" className="h-full w-full"
            onPlay={() => { if (audio?.playing) audio.pause(); if (!started.current) { started.current = true; libEvent("exm:play-start", { kind: "wieczor", id: v.id }); } }}
            onPause={(e) => { if (!e.currentTarget.ended) { put(POS(v.id), Math.floor(e.currentTarget.currentTime)); libEvent("exm:progress", { kind: "wieczor", id: v.id, pos: e.currentTarget.currentTime, now: true }); } }}
            onEnded={() => { drop(POS(v.id)); libEvent("exm:progress", { kind: "wieczor", id: v.id, pos: 0, done: true }); }}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) put(LEN(v.id), Math.round(d));
              if (resumeAt.current != null) { e.currentTarget.currentTime = resumeAt.current; resumeAt.current = null; }
            }}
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

export function GlosWideoFilm() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data, error } = useWideo();
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [on, setOn] = useState(false);
  const [seek, setSeek] = useState(null);
  // Stare linki /glos/wieczory/<adres spotkania> trafiają tu i są poprawiane na adres filmu.
  const v = data?.items.find((x) => x.slug === slug) || data?.items.find((x) => x.ev_slug === slug);
  useEffect(() => { if (v && v.slug !== slug) navigate(`/glos/wideo/${v.slug}`, { replace: true }); }, [v, slug, navigate]);
  useEffect(() => { if (v) document.title = `${v.tytul} — wideo | Głos exmortis`; }, [v]);
  usePageMeta({ canonical: v ? `/glos/wideo/${v.slug}` : undefined, ogImage: v?.okladka || undefined });
  if (error) return <Empty title="Nie udało się wczytać nagrania">Odśwież stronę za chwilę.</Empty>;
  if (!data) return <Skeleton rows={4} />;
  if (!v) return <Empty title="Nie ma takiego nagrania" action={<Link to="/glos/wideo" className="btn-ghost">Wszystkie filmy</Link>}>Nagranie mogło zostać zdjęte albo link jest niepełny.</Empty>;

  const pos = readPos(v.id);
  const len = lenOf(v);
  const parts = parseChapters(v.czesci);
  const kol = data.kolekcje.find((k) => k.id === v.kolekcja_id);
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
  const more = data.items.filter((x) => x.id !== v.id && (!kol || x.kolekcja_id === kol.id)).slice(0, 3);

  return (
    <div className="space-y-8">
      <div>
        <p className="exm-eyebrow">{kol ? <Link to={`/glos/wideo?kolekcja=${kol.slug}`} className="hover:text-exm-ivory">{kol.tytul}</Link> : "Wideo"}</p>
        <h1 className="exm-h2 mt-3 break-words">{v.tytul}</h1>
        <p className="mt-1 text-[15px] text-exm-muted">{datePl(dayOf(v))}{len > 0 ? ` · ${minutes(len)}` : ""}</p>
        <div className="mt-4"><SaveButton typ="odcinek" id={`wieczor:${v.id}`} variant="wieczor" /></div>
      </div>
      <div className={`grid items-start gap-6 ${parts.length ? "lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]" : ""}`}>
        <div className="min-w-0">
          {on && isAuthenticated ? <VideoPlayer v={v} seek={seek} /> : (
            <div className="relative overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line">
              <Poster v={v} />
              <div className={`absolute inset-0 place-items-center bg-black/35 p-4 text-center ${guest ? "hidden sm:grid" : "grid"}`}>
                {isLoadingAuth ? <Loader2 className="h-6 w-6 animate-spin text-exm-gold" /> : isAuthenticated ? (
                  <button type="button" onClick={() => start(null)} aria-label="Oglądaj nagranie" className="grid h-20 w-20 place-items-center rounded-full bg-exm-ivory/90 text-exm-bg hover:bg-white"><Play className="ml-1 h-8 w-8" aria-hidden="true" /></button>
                ) : gate}
              </div>
            </div>
          )}
          {guest && <div className="mt-4 sm:hidden">{gate}</div>}
          {isAuthenticated && !on && (
            <div className="mt-4 flex flex-wrap gap-3">
              {pos > 30 ? <>
                <button type="button" className="btn-relic" onClick={() => start(null)}><Play className="h-4 w-4" aria-hidden="true" /> Wznów od {fmt(pos)}</button>
                <button type="button" className="btn-ghost" onClick={() => { drop(POS(v.id)); start(0); }}>Od początku</button>
              </> : <button type="button" className="btn-relic" onClick={() => start(null)}><Video className="h-4 w-4" aria-hidden="true" /> Oglądaj</button>}
            </div>
          )}
          {v.opis && <p className="mt-5 max-w-[70ch] whitespace-pre-line text-[16px] leading-relaxed text-exm-text">{v.opis}</p>}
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
      {more.length > 0 && (
        <section>
          <h2 className="exm-h3 mb-4">{kol ? `Więcej z kolekcji ${kol.tytul}` : "Więcej filmów"}</h2>
          <Grid items={more} />
        </section>
      )}
      <NextEvening next={data.next} />
    </div>
  );
}
