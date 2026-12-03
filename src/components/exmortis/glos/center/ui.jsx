import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Disc3, ListEnd, ListPlus, Mic, MoreHorizontal, Music, Pause, Play, Share2, FileText, Volume2, Youtube } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { RODZAJ, albumPath, hasAudio, rodzajOf, songItem, songPath, ytId } from "../musicUtils";
import { datePl, fmt, minutes, plUtw } from "./glosData";
import { FavButton, SaveButton, SongLibItems } from "./libUi";
import { libNote } from "./biblioteka";
import ShareButton from "@/components/exmortis/podcast/ShareButton";

// Wspólne elementy centrum Głosu (2.12.2026, etap 2). Okładki zawsze 1:1, wysokości stałe — bez skakania układu.

// Biały trójkąt odtwarzania (znak YouTube na czerwonym tle).
export function YtPlay({ className = "" }) {
  return <svg viewBox="0 0 12 12" className={className} aria-hidden="true" focusable="false"><path d="M3 1.5v9l7.5-4.5z" fill="currentColor" /></svg>;
}

// Album bez własnej okładki (3.12.2026): mozaika 2×2 z okładek utworów — zamiast okładki jednej piosenki, która udawała cały album.
export const mosaicOf = (own, songs = []) => (own ? [] : [...new Set(songs.map((s) => s?.okladka).filter(Boolean))].slice(0, 4));

export function Cover({ src, alt = "", className = "", icon: Icon = Music, mosaic }) {
  if (mosaic?.length >= 4) {
    return (
      <span className={`relative grid aspect-square grid-cols-2 grid-rows-2 overflow-hidden bg-exm-surface-2 ${className}`} role={alt ? "img" : undefined} aria-label={alt || undefined}>
        {mosaic.slice(0, 4).map((m) => <img key={m} src={m} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />)}
      </span>
    );
  }
  return (
    <span className={`relative block aspect-square overflow-hidden bg-exm-surface-2 ${className}`}>
      {src ? <img src={src} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        : <span className="absolute inset-0 grid place-items-center"><Icon className="h-1/4 w-1/4 max-h-10 max-w-10 text-exm-gold" aria-hidden="true" /></span>}
    </span>
  );
}

export function SectionHead({ title, to, more = "Wszystkie", as: H = "h2" }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <H className="exm-h3">{title}</H>
      {to && <Link to={to} className="shrink-0 text-[13px] text-exm-muted hover:text-exm-gold">{more}</Link>}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="mx-auto max-w-[480px] py-12 text-center">
      <p className="exm-h3">{title}</p>
      {children && <p className="mt-2 text-[15px] text-exm-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ rows = 6 }) {
  return (
    <div aria-hidden="true" className="space-y-3">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-[var(--exm-r-field)] bg-exm-surface" />)}
    </div>
  );
}

// Udostępnianie: systemowe okno (telefon) albo kopia linku.
async function share(path, title, onDone) {
  const url = `${window.location.origin}${path}`;
  try {
    if (navigator.share && window.matchMedia?.("(pointer: coarse)").matches) { await navigator.share({ title, url }); return; }
    await navigator.clipboard.writeText(url);
    onDone?.("Link skopiowany");
  } catch { /* anulowane */ }
}

// Lista utworów (3.12.2026 — model jak w serwisach audio; ▶ zawsze widoczny poniżej 1024 px — dotyk nie ma „najechania”): tytuł i okładka otwierają stronę utworu (tekst,
// udostępnianie), osobny przycisk ▶ odtwarza w miejscu — w kolejności listy. Utwory tylko z YouTube: przycisk
// prowadzi do strony utworu, gdzie grają w odtwarzaczu YouTube (podpisane „przez YouTube”).
// extraItems(s) — dodatkowe pozycje menu (np. „Usuń z tej playlisty” na stronie własnej playlisty).
export function SongList({ songs, albumOf, showAlbum = true, numbered = true, onNote, extraItems }) {
  const p = usePodcastPlayer();
  const navigate = useNavigate();
  const playable = songs.filter(hasAudio);
  const liveId = p?.ep?.id;
  const play = (s) => {
    if (!hasAudio(s)) { navigate(`${songPath(s)}?odtworz=1`); return; }
    if (liveId === s.id) { p.toggle(); return; }
    const q = playable.map(songItem);
    p.setQueue(q);
    p.play(q[playable.indexOf(s)], 0);
  };
  const enqueue = (s, next) => {
    const had = !!p.ep;
    p.enqueue(songItem(s), next);
    if (had) onNote?.(next ? `„${s.tytul}” zagra jako następny` : "Dodano do kolejki");
  };
  const ring = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-exm-gold";

  return (
    <ol className="divide-y divide-exm-line overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface">
      {songs.map((s, i) => {
        const on = liveId === s.id;
        const live = on && p.playing;
        const audio = hasAudio(s);
        const alb = albumOf?.get(s.id);
        const playLabel = `${live ? "Wstrzymaj" : on ? "Wznów" : audio ? "Odtwórz" : "Odtwórz w YouTube"}: ${s.tytul}`;
        const PlayIcon = live ? Pause : Play;
        return (
          <li key={s.id} id={`gra-${s.id}`} aria-current={on ? "true" : undefined} className={`group scroll-mt-24 flex min-h-[64px] items-center gap-1.5 pr-1 sm:gap-2 sm:pr-2 ${on ? "bg-[#C9A24A]/10" : "hover:bg-white/[0.03]"}`}>
            {numbered && (
              <button type="button" onClick={() => play(s)} aria-label={playLabel} title={playLabel}
                className={`ml-2 hidden h-11 w-9 shrink-0 place-items-center rounded-md technical text-[11px] lg:grid ${on ? "text-exm-gold" : "text-exm-muted hover:text-exm-ivory"} ${ring}`}>
                {live ? <><Volume2 className="h-4 w-4 group-hover:hidden group-focus-within:hidden" aria-hidden="true" /><Pause className="hidden h-4 w-4 group-hover:block group-focus-within:block" aria-hidden="true" /></>
                  : <><span className="group-hover:hidden group-focus-within:hidden">{String(i + 1).padStart(2, "0")}</span>{audio ? <Play className="hidden h-4 w-4 group-hover:block group-focus-within:block" aria-hidden="true" /> : <Youtube className="hidden h-4 w-4 text-[#FF4D4D] group-hover:block group-focus-within:block" aria-hidden="true" />}</>}
              </button>
            )}
            <Link to={songPath(s)} className={`flex min-w-0 flex-1 items-center gap-3 rounded-md py-2 pl-3 ${numbered ? "sm:pl-4 lg:pl-1" : "sm:pl-4"} ${ring}`}>
              <Cover src={s.okladka} className="h-11 w-11 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className={`line-clamp-2 break-words font-exm-serif text-[17px] leading-snug sm:block sm:truncate ${on ? "text-exm-gold" : "text-exm-ivory group-hover:text-exm-gold"}`}>{s.tytul}</span>
                <span className="block truncate text-[12.5px] text-exm-muted">
                  {live && <span className="text-exm-gold">Teraz gra · </span>}{s.autor || "EXMORTIS"}
                  {showAlbum && alb && <span className="lg:hidden"> · {alb.nazwa}</span>}
                  {!audio && <span className="text-[#FF6B6B] lg:hidden"> · YouTube</span>}
                </span>
              </span>
            </Link>
            {showAlbum && (
              <span className="hidden w-[24%] min-w-0 truncate text-[13.5px] text-exm-muted lg:block">
                {alb ? <Link to={albumPath(alb)} className="hover:text-exm-ivory">{alb.nazwa}</Link> : "Singiel"}
              </span>
            )}
            <Link to={songPath(s)} aria-label={`Tekst: ${s.tytul}`} title="Tekst utworu"
              className={`hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-exm-line-strong px-3 text-[12.5px] text-exm-muted hover:border-exm-gold-line hover:text-exm-ivory lg:inline-flex ${ring}`}>
              <FileText className="h-4 w-4" aria-hidden="true" />Tekst
            </Link>
            {/* ≥ 1024 px: puste miejsce w szerokości przycisku YouTube — kolumny wierszy pozostają w jednej linii. */}
            {audio && numbered && <span className="hidden w-[100px] shrink-0 lg:block" aria-hidden="true" />}
            {audio ? (
              <button type="button" onClick={() => play(s)} aria-label={playLabel} title={playLabel}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border ${on ? "border-exm-gold bg-exm-gold text-exm-bg" : "border-exm-line-strong text-exm-ivory hover:border-exm-gold-line"} ${numbered ? "lg:hidden" : ""} ${ring}`}>
                <PlayIcon className={`h-4 w-4 ${!live ? "ml-0.5" : ""}`} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              // Tylko YouTube (3.12.2026): czerwony przycisk z białym znakiem odtwarzania — od razu wiadomo, gdzie zagra.
              <button type="button" onClick={() => play(s)} aria-label={playLabel} title={playLabel}
                className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#E00000] px-3 text-[13px] font-semibold text-white hover:bg-[#C00000] lg:w-[100px] lg:px-4 ${ring}`}>
                <YtPlay className="h-3.5 w-3.5" /><span className="hidden lg:inline">YouTube</span>
              </button>
            )}
            <ShareButton path={songPath(s)} title={`${s.tytul} — ${s.autor || "EXMORTIS"}`} what="utwór" iconOnly up
              btnClass={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory ${ring}`} />
            <FavButton id={s.id} title={s.tytul} className="hidden sm:grid" size="h-[18px] w-[18px]" />
            <span className="hidden w-12 shrink-0 text-right tabular-nums text-[13px] text-exm-muted sm:block">{s.dlugosc_s ? fmt(s.dlugosc_s) : ""}</span>
            <DropdownMenu>
              <DropdownMenuTrigger aria-label={`Więcej: ${s.tytul}`} className={`grid h-11 w-9 shrink-0 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory sm:w-11 ${ring}`}>
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[220px]">
                {audio && <DropdownMenuItem onSelect={() => enqueue(s, true)}><ListEnd className="mr-2 h-4 w-4" />Odtwórz jako następny</DropdownMenuItem>}
                {audio && <DropdownMenuItem onSelect={() => enqueue(s, false)}><ListPlus className="mr-2 h-4 w-4" />Dodaj do kolejki</DropdownMenuItem>}
                {audio && <DropdownMenuSeparator />}
                <SongLibItems song={s} />
                {extraItems?.(s)}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate(songPath(s))}><FileText className="mr-2 h-4 w-4" />Tekst i informacje</DropdownMenuItem>
                {alb && <DropdownMenuItem onSelect={() => navigate(albumPath(alb))}><Disc3 className="mr-2 h-4 w-4" />Przejdź do: {alb.nazwa}</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => share(songPath(s), `${s.tytul} — EXMORTIS`, onNote || libNote)}><Share2 className="mr-2 h-4 w-4" />Udostępnij</DropdownMenuItem>
                {ytId(s) && <DropdownMenuItem onSelect={() => window.open(s.youtube_url, "_blank", "noopener")}><Youtube className="mr-2 h-4 w-4" />Otwórz na YouTube</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        );
      })}
    </ol>
  );
}

// Szybkie odtwarzanie całego wydawnictwa (od pierwszego utworu z własnym audio).
export function usePlayAlbum() {
  const p = usePodcastPlayer();
  return (a) => {
    const list = a.songs.filter(hasAudio);
    if (!list.length) return;
    if (list.some((s) => s.id === p.ep?.id)) { p.toggle(); return; }
    const q = list.map(songItem);
    p.setQueue(q);
    p.play(q[0], 0);
  };
}

export function AlbumCard({ a, desc = false }) {
  const playAlbum = usePlayAlbum();
  const p = usePodcastPlayer();
  const live = p?.playing && a.songs.some((s) => s.id === p.ep?.id);
  const canPlay = a.songs.some(hasAudio);
  return (
    <div className="group min-w-0">
      <div className="relative">
        <Link to={albumPath(a)} aria-label={a.nazwa} className="block"><Cover src={a.cover} mosaic={a.mosaic} className="w-full rounded-[var(--exm-r-card)] shadow-[0_10px_28px_rgba(0,0,0,.55)]" icon={Disc3} /></Link>
        {canPlay && (
          <button type="button" onClick={() => playAlbum(a)} aria-label={`${live ? "Wstrzymaj" : "Odtwórz"}: ${a.nazwa}`}
            className={`absolute bottom-3 right-3 grid h-11 w-11 place-items-center rounded-full bg-exm-gold text-exm-bg shadow-lg transition ${live ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"}`}>
            {live ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="ml-0.5 h-5 w-5" aria-hidden="true" />}
          </button>
        )}
      </div>
      <Link to={albumPath(a)} className="mt-3 block">
        <span className="block truncate font-exm-serif text-[18px] text-exm-ivory group-hover:text-exm-gold">{a.nazwa}</span>
        <span className="block truncate text-[12.5px] text-exm-muted">{[RODZAJ[rodzajOf(a)], a.rok, plUtw(a.songs.length)].filter(Boolean).join(" · ")}</span>
        {desc && a.opis && <span className="mt-1 line-clamp-2 block text-[13px] leading-snug text-exm-muted">{a.opis}</span>}
      </Link>
    </div>
  );
}

export function EpisodeRow({ e, onPlay }) {
  const p = usePodcastPlayer();
  const on = p?.ep?.id === e.id;
  const live = on && p.playing;
  return (
    <li id={`gra-${e.id}`} className="flex scroll-mt-24 items-center gap-3 py-3">
      <Link to={`/glos/${e.slug}`} className="shrink-0" aria-hidden="true" tabIndex={-1}><Cover src={e.okladka} className="h-16 w-16 rounded-md" icon={Mic} /></Link>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] text-exm-muted"><span className="hidden sm:inline">Podcast Głos EXMORTIS · </span>{datePl(e.publikacja)}{e.dlugosc_s ? ` · ${minutes(e.dlugosc_s)}` : ""}</p>
        <Link to={`/glos/${e.slug}`} className={`line-clamp-2 break-words font-exm-serif text-[18px] leading-snug hover:text-exm-gold sm:block sm:truncate ${on ? "text-exm-gold" : "text-exm-ivory"}`}>{e.tytul}</Link>
      </div>
      <SaveButton typ="odcinek" id={e.id} compact />
      {e.audio ? (
        <button type="button" onClick={() => (on ? p.toggle() : onPlay(e))} className="btn-ghost shrink-0 !px-4 !py-2 text-[13px]" aria-label={`${live ? "Wstrzymaj" : "Odtwórz"}: ${e.tytul}`}>
          {live ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}<span className="hidden sm:inline">{live ? "Pauza" : "Odtwórz"}</span>
        </button>
      ) : <Link to={`/glos/${e.slug}`} className="btn-ghost shrink-0 !px-4 !py-2 text-[13px]">Posłuchaj</Link>}
    </li>
  );
}
