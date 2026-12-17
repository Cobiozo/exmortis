import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Clock, Pause, Play, Search, Shuffle, X } from "lucide-react";
import { SPOTIFY_ARTIST } from "@/lib/spotify";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { hasAudio, songItem, songPath } from "../musicUtils";
import { popularSongs, useGlos, usePopular } from "./glosData";
import { useGlosNote } from "./GlosShell";
import { AlbumCard, Cover, Empty, EpisodeRow, SectionHead, Skeleton, SongList } from "./ui";
import { VideoCard, useWideo, videoTitle } from "./GlosWideo";
import { normalizeSearch } from "./searchText";
import { useBiblioteka } from "./biblioteka";

// Widoki centrum Głosu (2.12.2026, etap 2): start, muzyka, albumy, szukaj. Dane wspólne (useGlos), jeden odtwarzacz.

function Failed() {
  return <Empty title="Nie udało się wczytać biblioteki" action={<button type="button" className="btn-ghost" onClick={() => window.location.reload()}>Odśwież stronę</button>}>Sprawdź połączenie z internetem.</Empty>;
}

function usePlayEpisodes(eps) {
  const p = usePodcastPlayer();
  return (e) => { p.setQueue?.(eps.filter((x) => x.audio)); p.play(e); };
}

export { default as GlosStart } from "./GlosStart";

const albumPlural = new Intl.PluralRules("pl");
const albumLabels = { one: "album", few: "albumy", many: "albumów", other: "albumów" };
const VIEWS = [["utwory", "Wszystkie utwory"], ["albumy", "Albumy"], ["single", "Single"], ["kolekcje", "Kolekcje"]];
const SORTS = [["wydawnictwo", "Według albumu"], ["nowe", "Ostatnio dodane"], ["ocena", "Najwyżej ocenione przeze mnie"], ["popularne", "Najczęściej słuchane"], ["az", "Alfabetycznie"]];
const addedAt = (song) => Date.parse(song.data_dodania) || Date.parse(song.created_date) || 0;

export function GlosMuzyka() {
  const { data, error } = useGlos();
  const note = useGlosNote();
  const { rating, loggedIn, v: libraryVersion } = useBiblioteka();
  const p = usePodcastPlayer();
  const [sp, setSp] = useSearchParams();
  const view = VIEWS.some(([k]) => k === sp.get("widok")) ? sp.get("widok") : "utwory";
  // Szukana fraza w adresie (3.12.2026) — po powrocie ze strony utworu lista jest taka sama jak przed wyjściem.
  const [q, setQ] = useState(() => sp.get("fraza") || "");
  useEffect(() => {
    const t = setTimeout(() => { const n = new URLSearchParams(window.location.search); if ((n.get("fraza") || "") === q.trim()) return; if (q.trim()) n.set("fraza", q.trim()); else n.delete("fraza"); setSp(n, { replace: true }); }, 400);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sort, setSort] = useState(() => {
    const u = sp.get("sort");
    if (SORTS.some(([k]) => k === u)) return u;
    try { const v = localStorage.getItem("exm_glos_sort"); return SORTS.some(([k]) => k === v) ? v : "wydawnictwo"; } catch { return "wydawnictwo"; }
  });
  const popKeys = usePopular();
  const pickSort = (v) => {
    setSort(v);
    const next = new URLSearchParams(sp);
    next.set("sort", v);
    setSp(next, { replace: true });
    try { localStorage.setItem("exm_glos_sort", v); } catch { /* bez pamięci */ }
  };
  const setView = (v) => { const n = new URLSearchParams(sp); if (v === "utwory") n.delete("widok"); else n.set("widok", v); setSp(n, { replace: true }); };

  const list = useMemo(() => {
    if (!data) return [];
    let l = view === "single" ? data.songs.filter((s) => !data.albumOf.has(s.id)) : [...data.songs];
    const s = normalizeSearch(q);
    if (s) l = l.filter((x) => [x.tytul, x.opis, data.albumOf.get(x.id)?.nazwa].some((v) => normalizeSearch(v).includes(s)));
    if (sort === "nowe") l.sort((a, b) => addedAt(b) - addedAt(a) || a.tytul.localeCompare(b.tytul, "pl"));
    if (sort === "ocena" && loggedIn) l.sort((a, b) => rating(b.id) - rating(a.id) || addedAt(b) - addedAt(a));
    if (sort === "az") l.sort((a, b) => a.tytul.localeCompare(b.tytul, "pl"));
    if (sort === "popularne") {
      const rank = new Map(popularSongs(data, popKeys).map((x, i) => [x.id, i]));
      l = l.map((x, i) => [x, rank.has(x.id) ? rank.get(x.id) : 1000 + i]).sort((a, b) => a[1] - b[1]).map(([x]) => x);
    }
    return l;
  }, [data, view, q, sort, popKeys, rating, loggedIn, libraryVersion]);

  const playAll = () => {
    const queue = (listView ? list : data?.songs || []).filter(hasAudio).map(songItem);
    if (!queue.length) return;
    p.setQueue(queue);
    p.setShuffle(true);
    p.play(queue[Math.floor(Math.random() * queue.length)], 0);
  };
  const listView = view === "utwory" || view === "single";
  const albumCount = data?.albums.length ?? 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="exm-h2">Muzyka</h1>
          {data && <p className="mt-1 text-[15px] text-exm-muted">{data.songs.length} utworów · {albumCount} {albumLabels[albumPlural.select(albumCount)]} · tekst przy każdym utworze</p>}
        </div>
        <button type="button" className="btn-relic" onClick={playAll} disabled={!data}><Shuffle className="h-4 w-4" aria-hidden="true" /> Odtwórz losowo</button>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Widok" className="flex flex-wrap gap-2">
          {VIEWS.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}
              className={`min-h-[38px] rounded-full border px-4 text-[14px] ${view === k ? "border-exm-ivory bg-exm-ivory text-exm-bg" : "border-exm-line-strong text-exm-text hover:border-exm-gold-line"}`}>{l}</button>
          ))}
        </div>
        {listView && (
          <>
            <label className="flex h-[38px] min-w-[200px] flex-1 items-center gap-2 rounded-full border border-exm-line bg-exm-surface px-3 text-exm-muted focus-within:border-exm-gold sm:max-w-[320px]">
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Szukaj w muzyce" aria-label="Szukaj w muzyce" className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-exm-ivory outline-none" />
              {q && <button type="button" onClick={() => setQ("")} aria-label="Wyczyść"><X className="h-4 w-4" aria-hidden="true" /></button>}
            </label>
            <select value={sort === "ocena" && !loggedIn ? "wydawnictwo" : sort} onChange={(e) => pickSort(e.target.value)} aria-label="Sortowanie" className="h-[38px] rounded-full border border-exm-line bg-exm-surface px-3 text-[14px] text-exm-ivory sm:ml-auto">
              {SORTS.map(([k, l]) => <option key={k} value={k} disabled={k === "ocena" && !loggedIn}>{k === "ocena" && !loggedIn ? "Moje oceny — po zalogowaniu" : l}</option>)}
            </select>
          </>
        )}
      </div>
      {error ? <Failed /> : !data ? <Skeleton /> : (
        <>
          {listView && (list.length ? <SongList songs={list} albumOf={data.albumOf} onNote={note} />
            : view === "single" && !q ? <Empty title="Brak singli">Wszystkie utwory należą dziś do albumów. Utwory wydane osobno pojawią się tutaj.</Empty>
            : <Empty title={`Brak wyników dla „${q}”`} action={<Link to={`/glos/szukaj?q=${encodeURIComponent(q)}`} className="btn-ghost">Szukaj w całym Głosie i w tekstach</Link>}>Sprawdź pisownię albo poszukaj fragmentu tekstu piosenki.</Empty>)}
          {view === "albumy" && <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">{data.albums.map((a) => <AlbumCard key={a.id} a={a} desc />)}</div>}
          {view === "kolekcje" && (data.collections.length
            ? <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">{data.collections.map((a) => <AlbumCard key={a.id} a={a} desc />)}</div>
            : <Empty title="Kolekcje tematyczne wkrótce">Pojawią się tu wybory utworów na konkretne doświadczenia — np. po stracie albo na nowy początek.</Empty>)}
          <p className="mt-10 text-[14px] text-exm-muted">Słuchasz w aplikacjach? <a href={SPOTIFY_ARTIST} target="_blank" rel="noreferrer" className="text-exm-ivory underline hover:text-exm-gold">EXMORTIS na Spotify</a> · <a href="https://music.youtube.com/search?q=exmortis" target="_blank" rel="noreferrer" className="text-exm-ivory underline hover:text-exm-gold">YouTube Music</a></p>
        </>
      )}
    </div>
  );
}

export function GlosAlbumy() {
  const { data, error } = useGlos();
  return (
    <div>
      <h1 className="exm-h2 mb-8">Albumy</h1>
      {error ? <Failed /> : !data ? <Skeleton rows={3} /> : data.albums.length
        ? <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">{data.albums.map((a) => <AlbumCard key={a.id} a={a} desc />)}</div>
        : <Empty title="Albumy pojawią się wkrótce" />}
    </div>
  );
}

const RECENT = "exm_glos_ostatnie";
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT) || "[]").slice(0, 6); } catch { return []; } };

export function GlosSzukaj() {
  const { data, error } = useGlos();
  const note = useGlosNote();
  const { data: videos, error: videoError } = useWideo();
  const player = usePodcastPlayer();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get("q") || "");
  const [recent, setRecent] = useState(readRecent);
  const playEp = usePlayEpisodes(data?.eps || []);
  const s = normalizeSearch(q);

  // Adres ?q= i ostatnie wyszukiwania (zapis po chwili bez pisania).
  useEffect(() => {
    const t = setTimeout(() => {
      const n = new URLSearchParams(sp); if (s) n.set("q", q.trim()); else n.delete("q"); setSp(n, { replace: true });
      if (s.length > 2) { const next = [q.trim(), ...readRecent().filter((r) => normalizeSearch(r) !== s)].slice(0, 6); try { localStorage.setItem(RECENT, JSON.stringify(next)); } catch { /* */ } setRecent(next); }
    }, 900);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useMemo(() => {
    if (!data || !s) return null;
    const has = (v) => normalizeSearch(v).includes(s);
    const songs = data.songs.filter((x) => has(x.tytul) || has(x.opis) || has(x.tematy));
    const lyrics = data.songs.filter((x) => !songs.includes(x) && has(x.tekst));
    return {
      songs, lyrics,
      albums: data.albums.filter((a) => has(a.nazwa) || has(a.opis)),
      cols: data.collections.filter((a) => has(a.nazwa) || has(a.opis)),
      eps: data.eps.filter((e) => has(e.tytul) || has(e.opis_krotki) || has(e.gosc_nazwa) || has(e.tematy)),
      videos: (videos?.items || []).filter((v) => has(v.tytul) || has(v.opis) || has(videoTitle(v).title)),
    };
  }, [data, s, videos]);
  const pendingVideo = !videos && !videoError;
  const none = res && !res.songs.length && !res.lyrics.length && !res.albums.length && !res.cols.length && !res.eps.length && !res.videos.length;
  const snip = (t) => {
    const txt = String(t || "").normalize("NFC").replace(/\s+/g, " ").trim(); const i = normalizeSearch(txt).indexOf(s); const a = Math.max(0, i - 40);
    return <>{a > 0 && "…"}{txt.slice(a, i)}<mark className="bg-[#C9A24A]/30 px-0.5 text-exm-ivory">{txt.slice(i, i + s.length)}</mark>{txt.slice(i + s.length, i + s.length + 50)}…</>;
  };

  return (
    <div>
      <h1 className="exm-h2 mb-5">Szukaj</h1>
      <label className="flex h-12 max-w-[640px] items-center gap-3 rounded-full border border-exm-line-strong bg-exm-surface px-4 text-exm-muted focus-within:border-exm-gold">
        <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Utwór, odcinek, wideo lub fragment tekstu" aria-label="Szukaj w Głosie" className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-exm-ivory outline-none" />
      </label>
      {error ? <Failed /> : !data ? <div className="mt-8"><Skeleton rows={3} /></div> : !s ? (
        <div className="mt-8 space-y-10">
          {recent.length > 0 && (
            <section>
              <div className="mb-3 flex items-baseline justify-between"><h2 className="exm-h3">Ostatnie wyszukiwania</h2>
                <button type="button" className="text-[13px] text-exm-muted hover:text-exm-gold" onClick={() => { try { localStorage.removeItem(RECENT); } catch { /* */ } setRecent([]); }}>Wyczyść</button></div>
              <div className="flex flex-wrap gap-2">{recent.map((r) => <button key={r} type="button" onClick={() => setQ(r)} className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-exm-line-strong px-4 text-[14px] hover:border-exm-gold-line"><Clock className="h-4 w-4 text-exm-muted" aria-hidden="true" />{r}</button>)}</div>
            </section>
          )}
          <section>
            <SectionHead title="Przeglądaj" />
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">{[...data.collections, ...data.albums].map((a) => <AlbumCard key={a.id} a={a} />)}</div>
          </section>
        </div>
      ) : none && pendingVideo ? <div className="mt-8"><Skeleton rows={2} /></div> : none ? (
        <Empty title={`Nic nie znaleźliśmy dla „${q.trim()}”`} action={<Link to="/glos" className="btn-ghost">Przejdź do katalogu Głosu</Link>}>Spróbuj krótszego słowa, fragmentu tekstu piosenki albo tematu, np. „dom”, „ojciec”, „cisza”.</Empty>
      ) : (
        <div className="mt-8 space-y-10">
          {res.songs.length > 0 && <section><SectionHead title={`Utwory (${res.songs.length})`} /><SongList songs={res.songs.slice(0, 12)} albumOf={data.albumOf} numbered={false} onNote={note} /></section>}
          {(res.albums.length > 0 || res.cols.length > 0) && <section><SectionHead title="Albumy i kolekcje" /><div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">{[...res.albums, ...res.cols].map((a) => <AlbumCard key={a.id} a={a} />)}</div></section>}
          {res.eps.length > 0 && <section><SectionHead title="Odcinki podcastu" /><ul className="divide-y divide-exm-line">{res.eps.map((e) => <EpisodeRow key={e.id} e={e} onPlay={playEp} />)}</ul></section>}
          {res.videos.length > 0 && <section><SectionHead title="Wideo" /><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{res.videos.map((v) => <VideoCard key={v.id} v={v} />)}</div></section>}
          {res.lyrics.length > 0 && (
            <section>
              <SectionHead title="W tekstach piosenek" />
              <ul className="space-y-2">
                {res.lyrics.slice(0, 8).map((x) => (
                  <li key={x.id} className="flex items-center gap-2 rounded-xl border border-exm-line bg-exm-surface">
                    <Link to={songPath(x)} className="flex min-w-0 flex-1 items-center gap-3 p-3 hover:text-exm-gold">
                      <Cover src={x.okladka} className="h-12 w-12 shrink-0 rounded-md" />
                      <span className="min-w-0 flex-1"><span className="block break-words font-exm-serif text-[17px] text-exm-ivory">{x.tytul}</span><span className="block truncate text-[13px] text-exm-muted">{snip(x.tekst)}</span></span>
                    </Link>
                    {hasAudio(x) && <button type="button" className="mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-exm-line-strong hover:text-exm-gold"
                      aria-label={((player.ep?.id === x.id && player.playing) ? "Wstrzymaj: " : "Odtwórz: ") + x.tytul} onClick={() => {
                        if (player.ep?.id === x.id) player.toggle();
                        else { const entry = songItem(x); player.setQueue([entry]); player.play(entry, 0); }
                      }}>
                      {player.ep?.id === x.id && player.playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
                    </button>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}