import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Lock, Mic, Music, Pause, Play, Video } from "lucide-react";
import { usePodcastPlayer, savedPos } from "@/components/exmortis/podcast/PlayerContext";
import { hasAudio, songItem, songPath } from "../musicUtils";
import { fmt, minutes, popularSongs, useGlos, usePopular } from "./glosData";
import { useBiblioteka } from "./biblioteka";
import { forYou } from "./dlaCiebie";
import { NextEvening, useWideo, videoTitle } from "./GlosWideo";
import { AlbumCard, Cover, Empty, EpisodeRow, SectionHead, Skeleton, SongList } from "./ui";

function Featured({ episode, onPlay, playing }) {
  return (
    <section aria-label="Wyróżniony odcinek" className="grid grid-cols-[minmax(90px,34%)_minmax(0,1fr)] items-center gap-x-4 gap-y-4 sm:grid-cols-[minmax(160px,27%)_minmax(0,1fr)] sm:gap-x-8">
      <Link to={"/glos/" + episode.slug} aria-label={episode.tytul} className="min-w-0 sm:row-span-2">
        <Cover src={episode.okladka} icon={Mic} className="w-full rounded-xl border border-exm-line shadow-lg" />
      </Link>
      <div className="min-w-0 self-end">
        <p className="text-xs font-medium uppercase tracking-wide text-exm-muted">{["Podcast", episode.dlugosc_s && minutes(episode.dlugosc_s)].filter(Boolean).join(" · ")}</p>
        <h2 className="mt-2 break-words font-exm-serif text-[clamp(1.45rem,4vw,3.8rem)] leading-[1.08] text-exm-ivory">
          <Link to={"/glos/" + episode.slug} className="hover:text-exm-gold">{episode.tytul.replace(/^\s*\d+\s*(?:\/\s*|\s+)/, "")}</Link>
        </h2>
      </div>
      <button type="button" onClick={onPlay} aria-label={(playing ? "Wstrzymaj: " : "Odtwórz: ") + episode.tytul}
        className="col-span-2 inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-exm-gold px-6 py-3 font-semibold text-exm-bg hover:bg-exm-gold-hover sm:col-span-1 sm:self-start sm:justify-self-start">
        {playing ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" />}{playing ? "Wstrzymaj" : "Odtwórz"}
      </button>
    </section>
  );
}

function MaterialRow({ item, onPlay, playing }) {
  const Icon = item.icon;
  return (
    <li className="flex items-center gap-2 py-3 sm:gap-4">
      <Link to={item.path} className="group flex min-w-0 flex-1 items-center gap-3 sm:gap-5">
        <Cover src={item.cover} icon={Icon} className="!aspect-[4/3] w-[72px] shrink-0 rounded-lg border border-exm-line sm:w-28" />
        <span className="min-w-0">
          <span className="block break-words font-exm-serif text-lg leading-tight text-exm-ivory group-hover:text-exm-gold sm:text-2xl">{item.title}</span>
          <span className="mt-1 block text-xs text-exm-muted sm:text-sm">{item.meta.filter(Boolean).join(" · ")}</span>
          {item.account && <span className="mt-1 flex items-center gap-1.5 text-xs text-exm-text"><Lock size={13} className="shrink-0" aria-hidden="true" />Wymaga bezpłatnego konta</span>}
        </span>
        {!onPlay && <ChevronRight className="ml-auto shrink-0 text-exm-muted" size={19} aria-hidden="true" />}
      </Link>
      {onPlay && <button type="button" onClick={onPlay} aria-label={(playing ? "Wstrzymaj: " : "Odtwórz: ") + item.title} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-exm-line-strong text-exm-ivory hover:border-exm-gold hover:text-exm-gold">
        {playing ? <Pause aria-hidden="true" size={18} fill="currentColor" /> : <Play aria-hidden="true" size={18} fill="currentColor" />}
      </button>}
    </li>
  );
}

export default function GlosStart() {
  const { data, error } = useGlos();
  const video = useWideo();
  const player = usePodcastPlayer();
  const library = useBiblioteka();
  const popularity = usePopular();
  if (error) return <Empty title="Głos jest chwilowo niedostępny">Odśwież stronę, aby spróbować ponownie.</Empty>;
  if (!data) return <Skeleton rows={5} />;
  const popular = popularSongs(data, popularity);
  const recommendations = library.status === "ready" ? forYou(data, library, popular) : [];
  const episodes = data.eps.filter((entry) => entry.audio && entry.slug);
  const featured = episodes.find((entry) => /pięć mitów o kryzysie/i.test(entry.tytul)) || episodes[0];
  const songs = data.songs.filter(hasAudio);
  const selectedSong = songs.find((entry) => entry.tytul === "Nie musisz mnie rozumieć") || songs[0];
  const selectedEpisode = episodes.find((entry) => entry.id !== featured?.id);
  const selectedVideo = video.data?.items?.[0];
  const isPlaying = (entry) => player.ep?.id === entry.id && player.playing;
  const play = (entry, queue, position) => {
    if (player.ep?.id === entry.id) { player.toggle(); return; }
    player.setQueue(queue);
    player.play(entry, position);
  };
  const playlist = songs.map(songItem);
  const resume = episodes.filter((entry) => {
    try { return savedPos(entry.id) > 15 && localStorage.getItem("pod_done_" + entry.id) !== "1"; }
    catch { return false; }
  }).slice(0, 3);

  return (
    <div className="space-y-9 md:space-y-12">
      {featured && <Featured episode={featured} onPlay={() => play(featured, episodes)} playing={isPlaying(featured)} />}
      {(selectedVideo || selectedSong || selectedEpisode) && (
        <section>
          <SectionHead title="Polecane materiały" />
          <ul className="divide-y divide-exm-line border-y border-exm-line">
            {selectedVideo && <MaterialRow item={{
              title: videoTitle(selectedVideo).title, path: "/glos/wideo/" + selectedVideo.slug,
              cover: selectedVideo.okladka || selectedVideo.ev_cover, icon: Video, account: !selectedVideo.yt,
              meta: ["Wideo", selectedVideo.dlugosc_s && minutes(selectedVideo.dlugosc_s), videoTitle(selectedVideo).series, selectedVideo.yt && "YouTube · bez logowania"],
            }} />}
            {selectedSong && <MaterialRow item={{
              title: selectedSong.tytul, path: songPath(selectedSong), cover: selectedSong.okladka,
              icon: Music, meta: ["Utwór", selectedSong.dlugosc_s && fmt(selectedSong.dlugosc_s)],
            }} onPlay={() => play(songItem(selectedSong), playlist, 0)} playing={isPlaying(selectedSong)} />}
            {selectedEpisode && <MaterialRow item={{
              title: selectedEpisode.tytul, path: "/glos/" + selectedEpisode.slug, cover: selectedEpisode.okladka,
              icon: Mic, meta: ["Odcinek", selectedEpisode.dlugosc_s && minutes(selectedEpisode.dlugosc_s)],
            }} onPlay={() => play(selectedEpisode, episodes)} playing={isPlaying(selectedEpisode)} />}
          </ul>
        </section>
      )}
      <nav aria-label="Pełne katalogi Głosu" className="flex flex-wrap gap-2">
        {[["/glos/muzyka", "Wszystkie utwory"], ["/glos/podcast", "Wszystkie odcinki"], ["/glos/wideo", "Wszystkie nagrania"], ["/glos/biblioteka", "Moja biblioteka"]].map(([path, name]) =>
          <Link key={path} to={path} className="btn-ghost !min-h-11 !rounded-full !px-4 !py-2 text-sm">{name}</Link>)}
      </nav>
      {resume.length > 0 && <section><SectionHead title="Słuchaj dalej" /><ul className="divide-y divide-exm-line">
        {resume.map((entry) => <EpisodeRow key={entry.id} e={entry} onPlay={(item) => play(item, resume, savedPos(item.id))} />)}
      </ul></section>}
      {data.albums.length > 0 && <section>
        <SectionHead title="Albumy" to="/glos/albumy" more="Zobacz wszystkie" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{data.albums.slice(0, 4).map((album) => <AlbumCard key={album.id} a={album} />)}</div>
      </section>}
      {data.collections.length > 0 && <section>
        <SectionHead title="Kolekcje tematyczne" to="/glos/muzyka?widok=kolekcje" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{data.collections.slice(0, 4).map((album) => <AlbumCard key={album.id} a={album} />)}</div>
      </section>}
      {recommendations.length > 0 && <section>
        <SectionHead title="Dla Ciebie" />
        <div className="space-y-6">{recommendations.map((group) => <div key={group.key}>
          <h3 className="mb-3 font-exm-serif text-xl text-exm-ivory">{group.title}</h3>
          <SongList songs={group.songs} albumOf={data.albumOf} showAlbum={!group.album} numbered={false} />
        </div>)}</div>
      </section>}
      {popular.length >= 3 && <section>
        <SectionHead title="Najczęściej słuchane" to="/glos/muzyka?sort=popularne" />
        <SongList songs={popular.slice(0, 5)} albumOf={data.albumOf} numbered={false} />
      </section>}
      <NextEvening next={video.data?.next} />
    </div>
  );
}
