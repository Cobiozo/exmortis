import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, Music, Pause, Play, Youtube } from "lucide-react";
import { Image } from "@/components/ui/image";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import ShareButton from "@/components/exmortis/podcast/ShareButton";
import SupportButton from "@/components/exmortis/podcast/SupportButton";
import GlosPlayer from "@/components/exmortis/glos/GlosPlayer";
import { usePageMeta } from "@/lib/usePageMeta";
import { RODZAJ, albumPath, hasAudio, rodzajOf, songItem, songPath, songSlug, ytId } from "@/components/exmortis/glos/musicUtils";
import NotFoundUtwor from "@/components/exmortis/glos/NotFoundUtwor";
import { FavButton, PlaylistMenu, Stars } from "@/components/exmortis/glos/center/libUi";
import { fmt, loadGlos } from "@/components/exmortis/glos/center/glosData";
import { YtPlay } from "@/components/exmortis/glos/center/ui";
import SyncedLyrics, { syncOf } from "@/components/exmortis/glos/SyncedLyrics";

// Strona jednego utworu (30.11.2026): /glos/muzyka/<slug> — adres do udostępniania. Bez autostartu dźwięku.
// Podgląd linku (okładka, tytuł, opis) podaje serwer strony; tu tytuł karty i adres kanoniczny.
// 3.12.2026: dane ze wspólnej pamięci Głosu (bez ponownego pobierania), „Wróć do muzyki” wraca w to samo miejsce
// (historia przeglądarki), skrót „Przejdź do tekstu”, „Otwórz w YouTube”, ?odtworz=1 — od razu odtwarzacz YouTube
// dla utworów bez własnego pliku (wejście z przycisku ▶ na liście).
export default function GlosUtwor() {
  const { slug } = useParams();
  const [sp] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const p = usePodcastPlayer();
  const [state, setState] = useState({ song: undefined, album: null });
  const [started, setStarted] = useState(sp.get("odtworz") === "1");

  useEffect(() => {
    let off = false;
    setStarted(sp.get("odtworz") === "1");
    setState({ song: undefined, album: null });
    loadGlos().then((d) => {
      if (off) return;
      const song = d.songs.find((s) => songSlug(s) === slug) || null;
      const own = song ? [...d.albums, ...d.collections].filter((a) => a.songs.some((x) => x.id === song.id)) : [];
      const album = (song && d.albumOf.get(song.id)) || own[0] || null;
      setState({ song, album, songs: album?.songs || d.songs });
    }).catch(() => !off && setState({ song: null, album: null }));
    return () => { off = true; };
  }, [slug, sp]);
  const { song, album, songs } = state;
  useEffect(() => { if (song) document.title = `${song.tytul} — Muzyka | exmortis`; }, [song]);
  usePageMeta({ canonical: song ? songPath(song) : undefined, ogImage: song?.okladka || undefined });

  if (song === undefined) return <div className="min-h-[60vh]" aria-hidden="true" />;
  if (!song) return <NotFoundUtwor />;

  const audio = hasAudio(song);
  const on = p?.ep?.id === song.id;
  const live = on && p.playing;
  const listen = () => {
    if (on) { p.toggle(); return; }
    p.setQueue(songs.filter(hasAudio).map(songItem));
    p.play(songItem(song), 0);
  };
  const lyrics = song.tekst?.trim() || "";
  const sync = audio ? syncOf(song) : null;
  const related = album?.songs.find((entry) => entry.id !== song.id);
  // Wejście z listy (historia w obrębie strony) — cofnięcie przywraca katalog, zakładkę i miejsce na liście.
  const inApp = location.key && location.key !== "default";
  const back = "inline-flex min-h-11 items-center gap-2 text-[14px] text-exm-muted hover:text-exm-ivory";

  return (
    <main className="container-exm pb-[var(--exm-section-y)] pt-[calc(var(--exm-header-h)+16px)] md:pt-[calc(var(--exm-header-h)+32px)]">
      {inApp
        ? <button type="button" onClick={() => navigate(-1)} className={`${back} mb-4`}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Wróć do muzyki</button>
        : <Link to="/glos/muzyka" className={`${back} mb-4`}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Wróć do muzyki</Link>}
      <article className="grid items-start gap-6 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-10">
        {audio || !started ? (
          song.okladka ? <Image src={song.okladka} alt={`Okładka: ${song.tytul}`} className="aspect-square w-full max-w-[220px] rounded-[var(--exm-r-card)] bg-exm-surface-2 sm:max-w-[320px]" />
            : <span className="grid aspect-square w-full max-w-[220px] place-items-center rounded-[var(--exm-r-card)] bg-exm-surface-2 sm:max-w-[320px]"><Music className="h-10 w-10 text-exm-gold" aria-hidden="true" /></span>
        ) : <div className="md:col-span-2"><GlosPlayer videoId={ytId(song)} started onStart={() => {}} onEnded={() => {}} /></div>}
        <div className="min-w-0">
          <p className="exm-eyebrow">Utwór{album && <> · <Link to={albumPath(album)} className="hover:text-exm-ivory" title={`${RODZAJ[rodzajOf(album)]}: ${album.nazwa}`}>{album.nazwa}</Link></>}</p>
          <h1 className="exm-h2 mt-3 break-words">{song.tytul}</h1>
          <p className="mt-2 text-[15px] text-exm-muted">{song.autor || "EXMORTIS"}{song.dlugosc_s > 0 && " · " + fmt(song.dlugosc_s)}{!audio && <span className="text-[#FF6B6B]"> · odtwarzanie w YouTube</span>}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {audio && (
              <button type="button" className="btn-relic" onClick={listen} aria-pressed={live}>
                {live ? <><Pause className="h-4 w-4" aria-hidden="true" /> Wstrzymaj</> : <><Play className="h-4 w-4" aria-hidden="true" /> {on ? "Wznów" : "Odtwórz"}</>}
              </button>
            )}
            {!audio && !started && (
              // Tylko YouTube (3.12.2026): czerwony przycisk ze znakiem odtwarzania — gra w odtwarzaczu YouTube na tej stronie.
              <button type="button" onClick={() => setStarted(true)} aria-label={`Odtwórz w YouTube: ${song.tytul}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--exm-r-field)] bg-[#E00000] px-5 text-[15px] font-semibold text-white hover:bg-[#C00000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-exm-gold">
                <YtPlay className="h-4 w-4" /> YouTube
              </button>
            )}
            <ShareButton path={songPath(song)} title={`${song.tytul} — ${song.autor || "EXMORTIS"}`} what="utwór" up={false} />
            <SupportButton className="!min-h-11 !text-[14px]" />
            {ytId(song) && (
              <a href={song.youtube_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-[var(--exm-r-field)] border border-exm-line px-4 text-[14px] text-exm-ivory hover:border-exm-gold-line">
                <Youtube className="h-4 w-4" aria-hidden="true" /> Otwórz w YouTube<span className="sr-only"> (nowa karta)</span>
              </a>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <FavButton id={song.id} title={song.tytul} className="border border-exm-line-strong" />
            <PlaylistMenu songId={song.id} />
            <span className="flex items-center gap-1 text-[13px] text-exm-muted"><Stars id={song.id} /><span className="hidden sm:inline">Twoja ocena — widzisz ją tylko Ty</span></span>
          </div>
          {song.opis && <p className="mt-5 max-w-[62ch] whitespace-pre-line text-[16px] leading-relaxed text-exm-text">{song.opis}</p>}
          {lyrics.length > 300 && (
            <a href="#tekst-utworu" onClick={(e) => { e.preventDefault(); const h = document.getElementById("tekst-utworu"); h?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); h?.focus({ preventScroll: true }); }} className="mt-5 inline-flex min-h-11 items-center gap-2 text-[14px] text-exm-gold hover:underline"><ArrowDown className="h-4 w-4" aria-hidden="true" /> Przejdź do tekstu</a>
          )}
          {lyrics && (
            <section aria-labelledby="tekst-utworu" className="mt-8 max-w-[62ch] scroll-mt-[calc(var(--exm-header-h)+16px)] border-t border-exm-line pt-6">
              <h2 id="tekst-utworu" tabIndex={-1} className="exm-h3 outline-none scroll-mt-[calc(var(--exm-header-h)+16px)]">Tekst</h2>
              {sync && on ? (
                // Utwór gra: tekst zsynchronizowany w oknie (19.12.2026); kliknięcie linii przewija nagranie.
                <SyncedLyrics czasy={sync} offset={Number(song.tekst_przesuniecie) || 0} getTime={p.time} playing={p.playing} tick={p.t}
                  onSeek={(t) => { p.seek(t); if (!p.playing) p.resume(); }} className="mt-4 h-[min(60vh,520px)]" />
              ) : (
                <>
                  {sync && audio && <p className="mt-2 text-[13px] text-exm-muted">Włącz utwór — tekst będzie podświetlał się razem z muzyką.</p>}
                  <p className="mt-4 whitespace-pre-line font-exm-serif text-[18px] leading-[1.7] text-[#efe7d6] sm:text-[19px]">{lyrics}</p>
                </>
              )}
            </section>
          )}
          {related && <section className="mt-8 border-t border-exm-line pt-5">
            <h2 className="exm-h3 mb-2">Z tego samego albumu</h2>
            <Link to={songPath(related)} className="inline-flex min-h-11 items-center text-exm-ivory underline hover:text-exm-gold">{related.tytul}</Link>
          </section>}
        </div>
      </article>
    </main>
  );
}
