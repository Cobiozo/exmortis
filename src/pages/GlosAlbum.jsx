import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Music, Pause, Play, Shuffle, Volume2, Youtube } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import ShareButton from "@/components/exmortis/podcast/ShareButton";
import { usePageMeta } from "@/lib/usePageMeta";
import { RODZAJ, albumPath, albumSlug, hasAudio, isPublic, rodzajOf, songItem, songPath, ytId } from "@/components/exmortis/glos/musicUtils";

// Strona wydawnictwa (2.12.2026, Głos — etap 1): /glos/album/<adres> i /glos/kolekcja/<adres>.
// Dane z panelu: Głos → Playlisty muzyczne (rodzaj, rok, opis, okładka, adres). Bez autostartu.
// „Odtwórz album” gra utwory z własnym audio we wspólnym odtwarzaczu; utwory tylko z YouTube otwierają stronę utworu.
const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const total = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} godz. ${m % 60} min` : `${m} min`; };
const plural = (n) => (n === 1 ? "utwór" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "utwory" : "utworów");

function NotFoundAlbum() {
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "prerender-status-code"; m.content = "404";
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <main className="container-exm py-[var(--exm-section-y)]">
      <h1 className="exm-h2">Nie znaleziono wydawnictwa</h1>
      <p className="mt-3 text-exm-muted">To wydawnictwo nie jest już dostępne albo link jest niepełny.</p>
      <Link to="/glos#muzyka" className="btn-relic mt-6">Przejdź do biblioteki muzycznej</Link>
    </main>
  );
}

export default function GlosAlbum() {
  const { slug } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const p = usePodcastPlayer();
  const [data, setData] = useState(undefined);

  useEffect(() => {
    let off = false;
    setData(undefined);
    Promise.all([
      base44.entities.PodcastPlaylist.filter({ widoczna: true }, { sort: "kolejnosc", limit: 100 }),
      base44.entities.Utwor.filter({ widoczny: true }, { sort: "kolejnosc", limit: 300 }),
    ]).then(([pl, ut]) => {
      if (off) return;
      const all = (pl.items || []).filter((x) => x.typ === "muzyka");
      const album = all.find((x) => albumSlug(x) === slug);
      if (!album) { setData(null); return; }
      const byId = new Map((ut.items || []).filter((s) => isPublic(s) && (hasAudio(s) || ytId(s))).map((s) => [s.id, s]));
      const songs = (album.utwory || []).map((id) => byId.get(id)).filter(Boolean);
      setData({ album, songs, others: all.filter((x) => x.id !== album.id && rodzajOf(x) !== "tematyczna") });
    }).catch(() => !off && setData(null));
    return () => { off = true; };
  }, [slug]);

  const album = data?.album;
  const canon = album ? albumPath(album) : undefined;
  // Zły prefiks (np. kolekcja pod /glos/album/…) → właściwy adres.
  useEffect(() => { if (canon && canon !== pathname) navigate(canon, { replace: true }); }, [canon, pathname, navigate]);
  const cover = useMemo(() => album?.okladka || data?.songs.find((s) => s.okladka)?.okladka || "", [album, data]);
  useEffect(() => { if (album) document.title = `${album.nazwa} — ${RODZAJ[rodzajOf(album)]} | Głos exmortis`; }, [album]);
  usePageMeta({ canonical: canon, ogImage: cover || undefined });

  if (data === undefined) return <div className="min-h-[60vh]" aria-hidden="true" />;
  if (!data) return <NotFoundAlbum />;

  const { songs, others } = data;
  const playable = songs.filter(hasAudio);
  const len = songs.reduce((a, s) => a + (s.dlugosc_s || 0), 0);
  const rodzaj = rodzajOf(album);
  const liveId = p?.ep?.id;
  const inAlbum = playable.some((s) => s.id === liveId);
  const playFrom = (list, i) => { const q = list.map(songItem); p.setQueue(q); p.play(q[i], 0); };
  const playAll = () => {
    if (!playable.length) return;
    if (inAlbum) { p.toggle(); return; }
    if (p.shuffle) p.setShuffle(false);
    playFrom(playable, 0);
  };
  const shuffleAll = () => {
    if (!playable.length) return;
    const l = [...playable];
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    playFrom(l, 0);
  };
  const pick = (s) => {
    if (!hasAudio(s)) { navigate(songPath(s)); return; }
    if (liveId === s.id) { p.toggle(); return; }
    playFrom(playable, playable.indexOf(s));
  };

  return (
    <main className="container-exm py-[var(--exm-section-y)]">
      <Link to="/glos#muzyka" className="btn-link mb-6"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Cała biblioteka muzyczna EXMORTIS</Link>
      <header className="grid items-end gap-6 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)] md:gap-10">
        {cover ? <Image src={cover} alt={`Okładka: ${album.nazwa}`} className="aspect-square w-full max-w-[240px] rounded-[var(--exm-r-card)] bg-exm-surface-2 shadow-[0_18px_44px_rgba(0,0,0,.6)]" />
          : <span className="grid aspect-square w-full max-w-[240px] place-items-center rounded-[var(--exm-r-card)] bg-exm-surface-2"><Music className="h-10 w-10 text-exm-gold" aria-hidden="true" /></span>}
        <div className="min-w-0">
          <p className="exm-eyebrow">{RODZAJ[rodzaj]}</p>
          <h1 className="exm-h2 mt-3 break-words">{album.nazwa}</h1>
          {album.opis && <p className="mt-4 max-w-[62ch] whitespace-pre-line text-[16px] leading-relaxed text-exm-text">{album.opis}</p>}
          <p className="mt-3 text-[14px] text-exm-muted">
            {[rodzaj === "tematyczna" ? "Wybór EXMORTIS" : "EXMORTIS", album.rok, `${songs.length} ${plural(songs.length)}`, len ? total(len) : ""].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {playable.length > 0 && (
              <button type="button" className="btn-relic" onClick={playAll}>
                {inAlbum && p.playing ? <><Pause className="h-4 w-4" aria-hidden="true" /> Wstrzymaj</> : <><Play className="h-4 w-4" aria-hidden="true" /> {inAlbum ? "Wznów" : rodzaj === "tematyczna" ? "Odtwórz" : "Odtwórz album"}</>}
              </button>
            )}
            {playable.length > 1 && (
              <button type="button" className="btn-ghost-exm" onClick={shuffleAll}><Shuffle className="h-4 w-4" aria-hidden="true" /> Losowo</button>
            )}
            <ShareButton path={albumPath(album)} title={`${album.nazwa} — EXMORTIS`} what={rodzaj === "tematyczna" ? "kolekcję" : "wydawnictwo"} up={false} />
          </div>
        </div>
      </header>

      <section aria-label="Utwory" className="mt-10 overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface">
        {!songs.length && <p className="px-5 py-6 text-exm-muted">Utwory pojawią się tu wkrótce.</p>}
        <ol>
          {songs.map((s, i) => {
            const on = liveId === s.id;
            const live = on && p.playing;
            const audio = hasAudio(s);
            return (
              <li key={s.id} className={`flex items-center border-t border-exm-line pr-3 first:border-t-0 ${on ? "bg-[#C9A24A]/10" : "hover:bg-white/[0.03]"}`}>
                <button type="button" onClick={() => pick(s)} aria-current={on ? "true" : undefined}
                  aria-label={`${live ? "Wstrzymaj" : audio ? "Odtwórz" : "Otwórz stronę utworu (YouTube)"}: ${s.tytul}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-5 pr-2 text-left">
                  <span className={`w-6 shrink-0 text-center technical text-[11px] ${on ? "text-exm-gold" : "text-exm-muted"}`}>
                    {live ? <Volume2 className="mx-auto h-4 w-4" aria-hidden="true" /> : String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-exm-serif text-[17px] leading-snug ${on ? "text-exm-gold" : "text-exm-ivory"}`}>{s.tytul}</span>
                    <span className="block truncate text-[12px] text-exm-muted">{s.autor || "EXMORTIS"}{!audio && " · YouTube"}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[13px] text-exm-muted">{s.dlugosc_s ? fmt(s.dlugosc_s) : ""}</span>
                  {audio ? (live ? <Pause className="h-4 w-4 shrink-0 text-exm-gold" aria-hidden="true" /> : <Play className={`h-4 w-4 shrink-0 ${on ? "text-exm-gold" : "text-exm-muted"}`} aria-hidden="true" />)
                    : <Youtube className="h-4 w-4 shrink-0 text-exm-muted" aria-hidden="true" />}
                </button>
                <Link to={songPath(s)} className="shrink-0 px-2 py-2 text-[12px] text-exm-muted hover:text-exm-gold">Tekst</Link>
              </li>
            );
          })}
        </ol>
      </section>

      {others.length > 0 && (
        <section className="mt-12">
          <h2 className="exm-h3">Inne wydawnictwa</h2>
          <ul className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {others.map((o) => (
              <li key={o.id} className="min-w-0">
                <Link to={albumPath(o)} className="group block">
                  {o.okladka ? <Image src={o.okladka} alt="" className="aspect-square w-full rounded-[var(--exm-r-card)] bg-exm-surface-2" />
                    : <span className="grid aspect-square w-full place-items-center rounded-[var(--exm-r-card)] bg-exm-surface-2"><Music className="h-8 w-8 text-exm-gold" aria-hidden="true" /></span>}
                  <span className="mt-2 block truncate font-exm-serif text-[17px] text-exm-ivory group-hover:text-exm-gold">{o.nazwa}</span>
                  <span className="block text-[12px] text-exm-muted">{[RODZAJ[rodzajOf(o)], o.rok].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
