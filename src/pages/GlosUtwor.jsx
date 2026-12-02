import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Music, Pause, Play } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import ShareButton from "@/components/exmortis/podcast/ShareButton";
import GlosPlayer from "@/components/exmortis/glos/GlosPlayer";
import { usePageMeta } from "@/lib/usePageMeta";
import { RODZAJ, albumPath, hasAudio, isPublic, rodzajOf, songItem, songPath, songSlug, ytId } from "@/components/exmortis/glos/musicUtils";
import NotFoundUtwor from "@/components/exmortis/glos/NotFoundUtwor";
import { FavButton, PlaylistMenu, Stars } from "@/components/exmortis/glos/center/libUi";

// Strona jednego utworu (30.11.2026): /glos/muzyka/<slug> — adres do udostępniania. Bez autostartu.
// Podgląd linku (okładka, tytuł, opis) podaje serwer strony; tu tytuł karty i adres kanoniczny.
export default function GlosUtwor() {
  const { slug } = useParams();
  const p = usePodcastPlayer();
  const [song, setSong] = useState(undefined);
  const [album, setAlbum] = useState(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    setSong(undefined);
    base44.entities.Utwor.filter({ widoczny: true }, { sort: "kolejnosc", limit: 200 })
      .then((r) => setSong((r.items || []).find((s) => isPublic(s) && (hasAudio(s) || ytId(s)) && songSlug(s) === slug) || null))
      .catch(() => setSong(null));
  }, [slug]);
  useEffect(() => {
    if (!song) return;
    document.title = `${song.tytul} — Muzyka | exmortis`;
    base44.entities.PodcastPlaylist.filter({ widoczna: true }, { sort: "kolejnosc", limit: 50 })
      .then((r) => { const own = (r.items || []).filter((x) => x.typ === "muzyka" && x.utwory?.includes(song.id)); setAlbum(own.find((x) => rodzajOf(x) !== "tematyczna") || own[0] || null); })
      .catch(() => {});
  }, [song]);
  usePageMeta({ canonical: song ? songPath(song) : undefined, ogImage: song?.okladka || undefined });

  if (song === undefined) return <div className="min-h-[60vh]" aria-hidden="true" />;
  if (!song) return <NotFoundUtwor />;

  const audio = hasAudio(song);
  const live = p?.ep?.id === song.id && p.playing;
  const listen = () => { if (p?.ep?.id === song.id) p.toggle(); else { p.setQueue([songItem(song)]); p.play(songItem(song), 0); } };

  return (
    <main className="container-exm pb-[var(--exm-section-y)] pt-[calc(var(--exm-header-h)+24px)] md:pt-[calc(var(--exm-header-h)+40px)]">
      <Link to="/glos/muzyka" className="btn-link mb-6"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Cała biblioteka muzyczna EXMORTIS</Link>
      <article className="grid items-start gap-8 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        {audio || !started ? (
          song.okladka ? <Image src={song.okladka} alt={song.tytul} className="aspect-square w-full max-w-[320px] rounded-[var(--exm-r-card)] bg-exm-surface-2" />
            : <span className="grid aspect-square w-full max-w-[320px] place-items-center rounded-[var(--exm-r-card)] bg-exm-surface-2"><Music className="h-10 w-10 text-exm-gold" aria-hidden="true" /></span>
        ) : <div className="md:col-span-2"><GlosPlayer videoId={ytId(song)} started onStart={() => {}} onEnded={() => {}} /></div>}
        <div className="min-w-0">
          <p className="exm-eyebrow">Utwór{album && <> · <Link to={albumPath(album)} className="hover:text-exm-ivory" title={`${RODZAJ[rodzajOf(album)]}: ${album.nazwa}`}>{album.nazwa}</Link></>}</p>
          <h1 className="exm-h2 mt-3">{song.tytul}</h1>
          <p className="mt-2 text-[15px] text-exm-muted">{song.autor || "EXMORTIS"}</p>
          {song.opis && <p className="mt-5 max-w-[62ch] whitespace-pre-line text-[16px] leading-relaxed text-exm-text">{song.opis}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-relic" onClick={audio ? listen : () => setStarted(true)}>
              {live ? <><Pause className="h-4 w-4" aria-hidden="true" /> Wstrzymaj</> : <><Play className="h-4 w-4" aria-hidden="true" /> Odtwórz</>}
            </button>
            <FavButton id={song.id} title={song.tytul} className="border border-exm-line-strong" />
            <PlaylistMenu songId={song.id} />
            <ShareButton path={songPath(song)} title={`${song.tytul} — ${song.autor || "EXMORTIS"}`} what="utwór" up={false} />
          </div>
          <div className="mt-4 flex items-center gap-2 text-[13px] text-exm-muted">
            <Stars id={song.id} className="-ml-2" /><span>Twoja ocena — widzisz ją tylko Ty</span>
          </div>
          <section aria-labelledby="tekst-utworu" className="mt-10 max-w-[62ch] border-t border-exm-line pt-8">
            <h2 id="tekst-utworu" className="exm-h3">Tekst</h2>
            {song.tekst?.trim()
              ? <p className="mt-4 whitespace-pre-line font-exm-serif text-[19px] leading-[1.65] text-[#efe7d6]">{song.tekst.trim()}</p>
              : <p className="mt-3 text-[15px] text-exm-muted">Tekst tego utworu nie został jeszcze dodany.</p>}
          </section>
        </div>
      </article>
    </main>
  );
}