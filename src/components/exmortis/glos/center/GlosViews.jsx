import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Clock, Mic, Music, Play, Search, Shuffle, X } from "lucide-react";
import { SPOTIFY_ARTIST } from "@/lib/spotify";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { RODZAJ, albumPath, hasAudio, rodzajOf, songItem, songPath } from "../musicUtils";
import { popularSongs, useGlos, usePopular } from "./glosData";
import { useBiblioteka } from "./biblioteka";
import { forYou } from "./dlaCiebie";
import { savedPos } from "@/components/exmortis/podcast/PlayerContext";
import { useGlosNote } from "./GlosShell";
import { AlbumCard, Cover, Empty, EpisodeRow, SectionHead, Skeleton, SongList, usePlayAlbum } from "./ui";
import { EveningCard, NextEvening, useWieczory } from "./GlosWieczory";

// Widoki centrum Głosu (2.12.2026, etap 2): start, muzyka, albumy, szukaj. Dane wspólne (useGlos), jeden odtwarzacz.

function Failed() {
  return <Empty title="Nie udało się wczytać biblioteki" action={<button type="button" className="btn-ghost" onClick={() => window.location.reload()}>Odśwież stronę</button>}>Sprawdź połączenie z internetem.</Empty>;
}

function usePlayEpisodes(eps) {
  const p = usePodcastPlayer();
  return (e) => { p.setQueue?.(eps.filter((x) => x.audio)); p.play(e); };
}

function shuffled(list) {
  const l = [...list];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

export function GlosStart() {
  const { data, error } = useGlos();
  const p = usePodcastPlayer();
  const playAlbum = usePlayAlbum();
  const playEp = usePlayEpisodes(data?.eps || []);
  const wiecz = useWieczory().data;
  const note = useGlosNote();
  const lib = useBiblioteka();
  const popKeys = usePopular();
  const popular = useMemo(() => popularSongs(data, popKeys), [data, popKeys]);
  const shelves = useMemo(() => (lib.status === "ready" ? forYou(data, lib, popular) : []), [data, lib.v, popular]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <Failed />;
  // Premiera: wydawnictwo wyróżnione w panelu, a bez wyróżnienia — najnowsze wg najnowszego utworu w nim.
  const newest = (a) => a.songs.reduce((m, s) => (s.data_dodania > m ? s.data_dodania : m), "");
  const prem = data ? (data.albums.find((a) => a.wyrozniona) || [...data.albums].sort((a, b) => newest(b).localeCompare(newest(a)))[0]) : null;
  // Słuchaj dalej: odcinki zaczęte, a nie dokończone (pamięć przeglądarki, po zalogowaniu także z konta).
  const isDone = (id) => { try { return localStorage.getItem(`pod_done_${id}`) === "1"; } catch { return false; } };
  const resume = (data?.eps || []).filter((e) => e.audio && savedPos(e.id) > 15 && !isDone(e.id)).slice(0, 3);
  const premLive = prem && p?.playing && prem.songs.some((s) => s.id === p.ep?.id);

  return (
    <div className="space-y-8 lg:space-y-12">
      {/* Wstęp (3.12.2026): zwarty — na telefonie katalog zaczyna się w pierwszym ekranie. */}
      <section aria-label="Głos" className="relative isolate overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line px-5 py-5 sm:px-10 sm:py-9">
        {prem?.cover && <img src={prem.cover} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-exm-bg via-exm-bg/85 to-exm-bg/30" aria-hidden="true" />
        <h1 className="font-exm-serif text-[34px] leading-none tracking-[0.06em] text-exm-ivory sm:text-[56px]">GŁOS</h1>
        <p className="mt-2 font-exm-serif text-[17px] italic text-[#eadfc6] sm:text-[21px]">Muzyka i podcasty EXMORTIS</p>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-6 sm:gap-3">
          <Link to="/glos/muzyka" className="btn-relic !min-h-11 !px-4 !py-2 text-[14px] sm:!px-5"><Music className="h-4 w-4" aria-hidden="true" /> Muzyka</Link>
          <Link to="/glos/podcast" className="btn-ghost !min-h-11 !px-4 !py-2 text-[14px] sm:!px-5"><Mic className="h-4 w-4" aria-hidden="true" /> Podcast</Link>
        </div>
      </section>

      {!data && <Skeleton rows={4} />}

      {prem && (
        <section>
          <SectionHead title="Najnowsza premiera" />
          <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-6">
            <Link to={albumPath(prem)} aria-label={prem.nazwa}><Cover src={prem.cover} mosaic={prem.mosaic} className="w-full rounded-md" /></Link>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-exm-gold">{[RODZAJ[rodzajOf(prem)], prem.rok].filter(Boolean).join(" · ")}</p>
              <Link to={albumPath(prem)} className="mt-1 block truncate font-exm-serif text-[24px] text-exm-ivory hover:text-exm-gold sm:text-[28px]">{prem.nazwa}</Link>
              {prem.opis && <p className="mt-1 line-clamp-2 hidden max-w-[70ch] text-[14.5px] text-exm-text sm:block">{prem.opis}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {prem.songs.some(hasAudio) && <button type="button" className="btn-relic !px-5 !py-2 text-[14px]" onClick={() => playAlbum(prem)}><Play className="h-4 w-4" aria-hidden="true" /> {premLive ? "Pauza" : "Odtwórz"}</button>}
                <Link to={albumPath(prem)} className="btn-ghost !px-5 !py-2 text-[14px]">Zobacz utwory</Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {resume.length > 0 && (
        <section>
          <SectionHead title="Słuchaj dalej" to="/glos/podcast" more="Cały podcast" />
          <ul className="divide-y divide-exm-line">{resume.map((e) => <EpisodeRow key={e.id} e={e} onPlay={(x) => { p.setQueue?.(resume); p.play(x, savedPos(x.id)); }} />)}</ul>
        </section>
      )}

      {shelves.length > 0 && (
        <section>
          <SectionHead title="Dla Ciebie" to="/glos/biblioteka" more="Moja biblioteka" />
          <div className="space-y-8">
            {shelves.map((sh) => (
              <div key={sh.key}>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="font-exm-serif text-[20px] text-exm-ivory">{sh.title}</h3>
                  <p className="text-[13px] text-exm-muted">{sh.reason}</p>
                </div>
                <SongList songs={sh.songs} albumOf={data.albumOf} showAlbum={!sh.album} numbered={false} onNote={note} />
              </div>
            ))}
          </div>
        </section>
      )}

      {popular.length >= 3 && (
        <section>
          <SectionHead title="Najczęściej słuchane" to="/glos/muzyka?sort=popularne" />
          <p className="-mt-2 mb-4 text-[13px] text-exm-muted">Ostatnie 60 dni na exmortis.pl</p>
          <SongList songs={popular.slice(0, 5)} albumOf={data.albumOf} onNote={note} />
        </section>
      )}

      {data?.albums.length > 0 && (
        <section>
          <SectionHead title="Albumy EXMORTIS" to="/glos/albumy" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">
            {data.albums.map((a) => <AlbumCard key={a.id} a={a} desc />)}
          </div>
        </section>
      )}

      {data?.eps.length > 0 && (
        <section>
          <SectionHead title="Najnowsze odcinki" to="/glos/podcast" more="Cały podcast" />
          <ul className="divide-y divide-exm-line">{data.eps.slice(0, 3).map((e) => <EpisodeRow key={e.id} e={e} onPlay={playEp} />)}</ul>
        </section>
      )}

      {wiecz && (wiecz.items.length > 0 || wiecz.next) && (
        <section>
          <SectionHead title="Wieczory powrotu" to="/glos/wieczory" more="Wszystkie nagrania" />
          {wiecz.items.length > 0 && <div className="mb-5 grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">{wiecz.items.slice(0, 3).map((x) => <EveningCard key={x.id} v={x} />)}</div>}
          <NextEvening next={wiecz.next} />
        </section>
      )}

      {data?.collections.length > 0 && (
        <section>
          <SectionHead title="Kolekcje tematyczne" to="/glos/muzyka?widok=kolekcje" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">
            {data.collections.map((a) => <AlbumCard key={a.id} a={a} />)}
          </div>
        </section>
      )}
    </div>
  );
}

const VIEWS = [["utwory", "Wszystkie utwory"], ["albumy", "Albumy"], ["single", "Single"], ["kolekcje", "Kolekcje"]];
const SORTS = [["wydawnictwo", "Według wydawnictwa"], ["popularne", "Najczęściej słuchane"], ["nowe", "Najnowsze"], ["az", "Alfabetycznie"]];

export function GlosMuzyka() {
  const { data, error } = useGlos();
  const note = useGlosNote();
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
  const pickSort = (v) => { setSort(v); try { localStorage.setItem("exm_glos_sort", v); } catch { /* bez pamięci */ } };
  const setView = (v) => { const n = new URLSearchParams(sp); if (v === "utwory") n.delete("widok"); else n.set("widok", v); setSp(n, { replace: true }); };

  const list = useMemo(() => {
    if (!data) return [];
    let l = view === "single" ? data.songs.filter((s) => !data.albumOf.has(s.id)) : [...data.songs];
    const s = q.trim().toLowerCase();
    if (s) l = l.filter((x) => [x.tytul, x.opis, data.albumOf.get(x.id)?.nazwa].some((v) => v?.toLowerCase().includes(s)));
    if (sort === "nowe") l.sort((a, b) => String(b.data_dodania || "").localeCompare(String(a.data_dodania || "")));
    if (sort === "az") l.sort((a, b) => a.tytul.localeCompare(b.tytul, "pl"));
    if (sort === "popularne") {
      const rank = new Map(popularSongs(data, popKeys).map((x, i) => [x.id, i]));
      l = l.map((x, i) => [x, rank.has(x.id) ? rank.get(x.id) : 1000 + i]).sort((a, b) => a[1] - b[1]).map(([x]) => x);
    }
    return l;
  }, [data, view, q, sort, popKeys]);

  const playAll = () => { const l = shuffled((data?.songs || []).filter(hasAudio)).map(songItem); if (!l.length) return; p.setQueue(l); p.play(l[0], 0); };
  const listView = view === "utwory" || view === "single";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="exm-h2">Muzyka</h1>
          {data && <p className="mt-1 text-[15px] text-exm-muted">{data.songs.length} utworów · {data.albums.length} wydawnictwa · tekst przy każdym utworze</p>}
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
            <select value={sort} onChange={(e) => pickSort(e.target.value)} aria-label="Sortowanie" className="h-[38px] rounded-full border border-exm-line bg-exm-surface px-3 text-[14px] text-exm-ivory sm:ml-auto">
              {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </>
        )}
      </div>
      {error ? <Failed /> : !data ? <Skeleton /> : (
        <>
          {listView && (list.length ? <SongList songs={list} albumOf={data.albumOf} onNote={note} />
            : view === "single" && !q ? <Empty title="Brak singli">Wszystkie utwory należą dziś do wydawnictw. Utwory wydane osobno pojawią się tutaj.</Empty>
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
      <h1 className="exm-h2 mb-1">Albumy</h1>
      <p className="mb-8 text-[15px] text-exm-muted">Wydawnictwa EXMORTIS</p>
      {error ? <Failed /> : !data ? <Skeleton rows={3} /> : data.albums.length
        ? <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">{data.albums.map((a) => <AlbumCard key={a.id} a={a} desc />)}</div>
        : <Empty title="Wydawnictwa pojawią się wkrótce" />}
    </div>
  );
}

const RECENT = "exm_glos_ostatnie";
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT) || "[]").slice(0, 6); } catch { return []; } };

export function GlosSzukaj() {
  const { data, error } = useGlos();
  const note = useGlosNote();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get("q") || "");
  const [recent, setRecent] = useState(readRecent);
  const playEp = usePlayEpisodes(data?.eps || []);
  const s = q.trim().toLowerCase();

  // Adres ?q= i ostatnie wyszukiwania (zapis po chwili bez pisania).
  useEffect(() => {
    const t = setTimeout(() => {
      const n = new URLSearchParams(sp); if (s) n.set("q", q.trim()); else n.delete("q"); setSp(n, { replace: true });
      if (s.length > 2) { const next = [q.trim(), ...readRecent().filter((r) => r.toLowerCase() !== s)].slice(0, 6); try { localStorage.setItem(RECENT, JSON.stringify(next)); } catch { /* */ } setRecent(next); }
    }, 900);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useMemo(() => {
    if (!data || !s) return null;
    const has = (v) => String(v || "").toLowerCase().includes(s);
    const songs = data.songs.filter((x) => has(x.tytul) || has(x.opis));
    const lyrics = data.songs.filter((x) => !songs.includes(x) && has(x.tekst));
    return {
      songs, lyrics,
      albums: data.albums.filter((a) => has(a.nazwa) || has(a.opis)),
      cols: data.collections.filter((a) => has(a.nazwa) || has(a.opis)),
      eps: data.eps.filter((e) => has(e.tytul) || has(e.opis_krotki) || has(e.gosc_nazwa)),
    };
  }, [data, s]);
  const none = res && !res.songs.length && !res.lyrics.length && !res.albums.length && !res.cols.length && !res.eps.length;
  const snip = (t) => {
    const txt = String(t || "").replace(/\s+/g, " "); const i = txt.toLowerCase().indexOf(s); const a = Math.max(0, i - 40);
    return <>{a > 0 && "…"}{txt.slice(a, i)}<mark className="bg-[#C9A24A]/30 px-0.5 text-exm-ivory">{txt.slice(i, i + s.length)}</mark>{txt.slice(i + s.length, i + s.length + 50)}…</>;
  };

  return (
    <div>
      <h1 className="exm-h2 mb-5">Szukaj</h1>
      <label className="flex h-12 max-w-[640px] items-center gap-3 rounded-full border border-exm-line-strong bg-exm-surface px-4 text-exm-muted focus-within:border-exm-gold">
        <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Utwór, album, odcinek albo fragment tekstu" aria-label="Szukaj w Głosie" className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-exm-ivory outline-none" />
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
      ) : none ? (
        <Empty title={`Nic nie znaleźliśmy dla „${q.trim()}”`}>Spróbuj krótszego słowa, fragmentu tekstu piosenki albo tematu, np. „dom”, „ojciec”, „cisza”.</Empty>
      ) : (
        <div className="mt-8 space-y-10">
          {res.songs.length > 0 && <section><SectionHead title={`Utwory (${res.songs.length})`} /><SongList songs={res.songs.slice(0, 12)} albumOf={data.albumOf} numbered={false} onNote={note} /></section>}
          {(res.albums.length > 0 || res.cols.length > 0) && <section><SectionHead title="Wydawnictwa i kolekcje" /><div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">{[...res.albums, ...res.cols].map((a) => <AlbumCard key={a.id} a={a} />)}</div></section>}
          {res.eps.length > 0 && <section><SectionHead title="Odcinki podcastu" /><ul className="divide-y divide-exm-line">{res.eps.map((e) => <EpisodeRow key={e.id} e={e} onPlay={playEp} />)}</ul></section>}
          {res.lyrics.length > 0 && (
            <section>
              <SectionHead title="W tekstach piosenek" />
              <ul className="space-y-2">
                {res.lyrics.slice(0, 8).map((x) => (
                  <li key={x.id}>
                    <button type="button" onClick={() => navigate(songPath(x))} className="flex w-full items-center gap-3 rounded-[var(--exm-r-field)] border border-exm-line bg-exm-surface p-3 text-left hover:border-exm-gold-line">
                      <Cover src={x.okladka} className="h-12 w-12 shrink-0 rounded-md" />
                      <span className="min-w-0 flex-1"><span className="block truncate font-exm-serif text-[17px] text-exm-ivory">{x.tytul}</span><span className="block truncate text-[13px] text-exm-muted">{snip(x.tekst)}</span></span>
                    </button>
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
