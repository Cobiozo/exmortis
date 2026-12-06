import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Heart, History, ListMusic, Mic, Music, Pencil, Play, Plus, Shuffle, Star, Trash2, Video, X } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { hasAudio, songItem, songPath } from "../musicUtils";
import { datePl, plUtw, useGlos } from "./glosData";
import { useGlosNote } from "./GlosShell";
import { AlbumCard, Cover, Empty, EpisodeRow, Skeleton, SongList } from "./ui";
import { VideoCard, useWideo } from "./GlosWideo";
import { libNote, openNewPlaylist, useBiblioteka } from "./biblioteka";

// Moja biblioteka (2.12.2026, Głos — etap 5): /glos/biblioteka (zakładki) i /glos/biblioteka/playlista/<id>.
// Wszystko prywatne — widzi to tylko zalogowana osoba. Gość widzi zaproszenie do zalogowania.
const TABS = [
  ["ulubione", "Ulubione", Heart],
  ["playlisty", "Playlisty", ListMusic],
  ["zapisane", "Zapisane", Check],
  ["oceny", "Oceny", Star],
  ["historia", "Historia", History],
];

function Gate() {
  const { pathname } = useLocation();
  const back = encodeURIComponent(pathname);
  return (
    <Empty title="Twoja biblioteka" action={
      <div className="flex flex-wrap justify-center gap-2">
        <Link to={`/login?returnTo=${back}`} className="btn-relic">Zaloguj się</Link>
        <Link to={`/register?returnTo=${back}`} className="btn-ghost">Załóż konto</Link>
      </div>
    }>
      Ulubione utwory, własne playlisty, zapisane wydawnictwa i odcinki, prywatne oceny oraz miejsce, w którym skończysz słuchać — na Twoim koncie, na każdym urządzeniu. Słuchać można bez logowania.
    </Empty>
  );
}

function usePlayList() {
  const p = usePodcastPlayer();
  return (songs, shuffle = false) => {
    let q = songs.filter(hasAudio).map(songItem);
    if (!q.length) return;
    if (shuffle) { q = [...q]; for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } }
    p.setQueue(q);
    p.play(q[0], 0);
  };
}

function PlayBar({ songs }) {
  const playList = usePlayList();
  if (!songs.some(hasAudio)) return null;
  return (
    <div className="mb-4 flex flex-wrap gap-3">
      <button type="button" className="btn-relic" onClick={() => playList(songs)}><Play className="h-4 w-4" aria-hidden="true" /> Odtwórz wszystkie</button>
      {songs.filter(hasAudio).length > 1 && <button type="button" className="btn-ghost" onClick={() => playList(songs, true)}><Shuffle className="h-4 w-4" aria-hidden="true" /> Losowo</button>}
    </div>
  );
}

export function GlosBibliotekaView() {
  const b = useBiblioteka();
  const { data, error } = useGlos();
  const [sp, setSp] = useSearchParams();
  const tab = TABS.some(([k]) => k === sp.get("widok")) ? sp.get("widok") : "ulubione";
  const note = useGlosNote();
  useEffect(() => { document.title = "Moja biblioteka — Głos | exmortis"; }, []);

  if (b.status === "anon") return <Gate />;
  if (error || b.status === "error") return <Empty title="Nie udało się wczytać biblioteki" action={<button type="button" className="btn-ghost" onClick={() => window.location.reload()}>Odśwież stronę</button>}>Sprawdź połączenie z internetem.</Empty>;

  return (
    <div>
      <p className="exm-eyebrow">Prywatne · widzisz tylko Ty</p>
      <h1 className="exm-h2 mt-3">Moja biblioteka</h1>
      <div role="tablist" aria-label="Moja biblioteka" className="-mx-[var(--exm-pad)] mt-6 mb-6 flex gap-2 overflow-x-auto px-[var(--exm-pad)] sm:mx-0 sm:px-0">
        {TABS.map(([k, label, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setSp(k === "ulubione" ? {} : { widok: k }, { replace: true })}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border px-4 text-[14px] ${tab === k ? "border-exm-ivory bg-exm-ivory text-exm-bg" : "border-exm-line-strong text-exm-text hover:border-exm-gold-line"}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      {b.status !== "ready" || !data ? <Skeleton rows={5} /> : (
        <div role="tabpanel">
          {tab === "ulubione" && <Ulubione data={data} b={b} note={note} />}
          {tab === "playlisty" && <Playlisty data={data} b={b} />}
          {tab === "zapisane" && <Zapisane data={data} b={b} />}
          {tab === "oceny" && <Oceny data={data} b={b} note={note} />}
          {tab === "historia" && <Historia data={data} b={b} />}
        </div>
      )}
    </div>
  );
}

function Ulubione({ data, b, note }) {
  const songs = b.list("ulubiony").map((r) => data.byId.get(r.ref)).filter(Boolean);
  if (!songs.length) return <Empty title="Nie masz jeszcze ulubionych" action={<Link to="/glos/muzyka" className="btn-ghost">Przejdź do muzyki</Link>}>Kliknij serce przy utworze, aby mieć go zawsze pod ręką.</Empty>;
  return <><p className="mb-4 text-[14px] text-exm-muted">{plUtw(songs.length)} · ostatnio dodane na górze</p><PlayBar songs={songs} /><SongList songs={songs} albumOf={data.albumOf} onNote={note} /></>;
}

function Oceny({ data, b, note }) {
  const rated = b.list("ocena").map((r) => ({ s: data.byId.get(r.ref), n: r.dane?.n || 0 })).filter((x) => x.s).sort((x, y) => y.n - x.n);
  if (!rated.length) return <Empty title="Nie oceniono jeszcze żadnego utworu">Ocenę dodasz w menu „⋯” przy utworze albo w pełnym odtwarzaczu. Oceny widzisz tylko Ty.</Empty>;
  const groups = [5, 4, 3, 2, 1].map((n) => [n, rated.filter((x) => x.n === n).map((x) => x.s)]).filter(([, l]) => l.length);
  return (
    <div className="space-y-8">
      {groups.map(([n, songs]) => (
        <section key={n}>
          <h2 className="mb-3 flex items-center gap-2 text-[15px] text-exm-muted">
            <span className="flex text-exm-gold" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <Star key={i} className="h-4 w-4" fill={i <= n ? "currentColor" : "none"} />)}</span>
            <span>{n}/5 · {plUtw(songs.length)}</span>
          </h2>
          <SongList songs={songs} albumOf={data.albumOf} onNote={note} />
        </section>
      ))}
    </div>
  );
}

function plCover(data, r) {
  const first = (r.dane.utwory || []).map((id) => data.byId.get(id)).find((s) => s?.okladka);
  return first?.okladka || "";
}

function Playlisty({ data, b }) {
  const pls = b.list("playlista");
  return (
    <div>
      <button type="button" className="btn-relic mb-6" onClick={() => openNewPlaylist()}><Plus className="h-4 w-4" aria-hidden="true" /> Nowa playlista</button>
      {!pls.length ? <Empty title="Nie masz jeszcze własnych playlist">Utwórz playlistę tutaj albo wybierz „Dodaj do playlisty” w menu „⋯” przy utworze.</Empty> : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">
          {pls.map((r) => {
            const n = (r.dane.utwory || []).filter((id) => data.byId.has(id)).length;
            return (
              <li key={r.ref} className="group min-w-0">
                <Link to={`/glos/biblioteka/playlista/${r.ref}`} className="block">
                  <Cover src={plCover(data, r)} className="w-full rounded-[var(--exm-r-card)] shadow-[0_10px_28px_rgba(0,0,0,.55)]" icon={ListMusic} />
                  <span className="mt-3 block truncate font-exm-serif text-[18px] text-exm-ivory group-hover:text-exm-gold">{r.dane.nazwa}</span>
                  <span className="block text-[12.5px] text-exm-muted">Moja playlista · {plUtw(n)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Zapisane({ data, b }) {
  const wiecz = useWideo().data;
  const p = usePodcastPlayer();
  const albums = b.list("album").map((r) => [...data.albums, ...data.collections].find((a) => a.id === r.ref)).filter(Boolean);
  const saved = b.list("odcinek");
  const eps = saved.map((r) => data.eps.find((e) => e.id === r.ref)).filter(Boolean);
  // Zapisane filmy: nowe klucze „wideo:<id>”, stare „wieczor:<id spotkania>” dopasowane po powiązaniu ze spotkaniem.
  const videos = saved.filter((r) => r.ref.startsWith("wideo:") || r.ref.startsWith("wieczor:"))
    .map((r) => { const [k, id] = r.ref.split(":"); return wiecz?.items.find((v) => (k === "wideo" ? v.id === id : v.event_id === id)); })
    .filter(Boolean);
  const playEp = (e) => { p.setQueue(eps.filter((x) => x.audio)); p.play(e); };
  if (!albums.length && !eps.length && !videos.length) {
    return <Empty title="Nic jeszcze nie zapisano">Zapisuj wydawnictwa, odcinki podcastu i filmy przyciskiem z ikoną zakładki — wrócisz do nich tutaj.</Empty>;
  }
  return (
    <div className="space-y-10">
      {albums.length > 0 && (
        <section>
          <h2 className="exm-h3 mb-4">Wydawnictwa</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">{albums.map((a) => <li key={a.id}><AlbumCard a={a} /></li>)}</ul>
        </section>
      )}
      {eps.length > 0 && (
        <section>
          <h2 className="exm-h3 mb-2">Odcinki podcastu</h2>
          <ul className="divide-y divide-exm-line">{eps.map((e) => <EpisodeRow key={e.id} e={e} onPlay={playEp} />)}</ul>
        </section>
      )}
      {videos.length > 0 && (
        <section>
          <h2 className="exm-h3 mb-4">Wideo</h2>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{videos.map((v) => <li key={v.id}><VideoCard v={v} /></li>)}</ul>
        </section>
      )}
    </div>
  );
}

const ago = (t) => {
  const d = Math.round((Date.now() - t) / 60000);
  if (d < 1) return "przed chwilą";
  if (d < 60) return `${d} min temu`;
  if (d < 24 * 60) return `${Math.round(d / 60)} godz. temu`;
  return datePl(t);
};

function Historia({ data, b }) {
  const wiecz = useWideo().data;
  const navigate = useNavigate();
  const p = usePodcastPlayer();
  const [confirm, setConfirm] = useState(false);
  const rows = useMemo(() => b.list("historia").map((r) => {
    const [kind, id] = r.ref.split(":");
    if (kind === "utwor") { const s = data.byId.get(id); return s && { r, kind, title: s.tytul, sub: "Utwór · " + (s.autor || "EXMORTIS"), cover: s.okladka, Icon: Music, go: () => { const it = songItem(s); p.setQueue([it]); p.play(it, 0); }, href: songPath(s) }; }
    if (kind === "podcast") { const e = data.eps.find((x) => x.id === id); return e && { r, kind, title: e.tytul, sub: "Odcinek podcastu", cover: e.okladka, Icon: Mic, href: `/glos/${e.slug}` }; }
    if (kind === "wideo" || kind === "wieczor") { const v = wiecz?.items.find((x) => (kind === "wideo" ? x.id === id : x.event_id === id)); return v && { r, kind: "wideo", title: v.tytul, sub: "Wideo", cover: v.okladka, Icon: Video, href: `/glos/wideo/${v.slug}` }; }
    return null;
  }).filter(Boolean), [b.v, data, wiecz]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows.length) return <Empty title="Historia jest pusta">Tu pojawi się to, czego słuchasz i co oglądasz (ostatnie 100 pozycji).</Empty>;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-exm-muted">Ostatnio słuchane i oglądane · widzisz tylko Ty</p>
        {confirm ? (
          <span className="flex items-center gap-2 text-[14px]">Wyczyścić całą historię?
            <button type="button" className="btn-ghost !px-3 !py-1.5 text-[13px]" onClick={async () => { setConfirm(false); await b.clearHistory(); libNote("Historia wyczyszczona"); }}>Tak, wyczyść</button>
            <button type="button" className="text-exm-muted hover:text-exm-ivory" onClick={() => setConfirm(false)}>Anuluj</button>
          </span>
        ) : <button type="button" className="text-[13px] text-exm-muted hover:text-exm-ivory" onClick={() => setConfirm(true)}>Wyczyść historię</button>}
      </div>
      <ol className="divide-y divide-exm-line overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface">
        {rows.map((x) => (
          <li key={x.r.ref} className="flex min-h-[64px] items-center gap-3 px-3 sm:px-4">
            <Cover src={x.cover} className="h-11 w-11 shrink-0 rounded-md" icon={x.Icon} />
            <button type="button" onClick={() => navigate(x.href)} className="min-w-0 flex-1 py-2 text-left">
              <span className="block truncate font-exm-serif text-[17px] text-exm-ivory hover:text-exm-gold">{x.title}</span>
              <span className="block truncate text-[12.5px] text-exm-muted">{x.sub} · {ago(x.r.at)}</span>
            </button>
            {x.go && hasAudio(data.byId.get(x.r.ref.split(":")[1])) && (
              <button type="button" onClick={x.go} aria-label={`Odtwórz: ${x.title}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory"><Play className="h-4 w-4" aria-hidden="true" /></button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

// Własna playlista: zmiana nazwy, kolejność, usuwanie utworów, dodawanie z listy, usunięcie playlisty.
export function GlosMojaPlaylista() {
  const { ref } = useParams();
  const b = useBiblioteka();
  const { data } = useGlos();
  const navigate = useNavigate();
  const note = useGlosNote();
  const playList = usePlayList();
  const pl = b.playlist(ref);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState("");
  const [del, setDel] = useState(false);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => { if (pl) document.title = `${pl.dane.nazwa} — Moja biblioteka | exmortis`; }, [pl?.dane.nazwa]); // eslint-disable-line react-hooks/exhaustive-deps

  if (b.status === "anon") return <Gate />;
  if (b.status !== "ready" || !data) return <Skeleton rows={5} />;
  if (!pl) return <Empty title="Nie ma takiej playlisty" action={<Link to="/glos/biblioteka?widok=playlisty" className="btn-ghost">Moje playlisty</Link>}>Mogła zostać usunięta.</Empty>;

  const ids = (pl.dane.utwory || []).filter((id) => data.byId.has(id));
  const songs = ids.map((id) => data.byId.get(id));
  const save = (utwory) => b.updatePlaylist(ref, { utwory });
  const move = (id, d) => { const l = [...ids]; const i = l.indexOf(id); const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; save(l); };
  const rename = async (e) => { e.preventDefault(); const n = name.trim(); if (n && n !== pl.dane.nazwa) { if (await b.updatePlaylist(ref, { nazwa: n })) libNote("Zmieniono nazwę"); } setEdit(false); };
  const free = data.songs.filter((s) => !ids.includes(s.id) && (!q || s.tytul.toLowerCase().includes(q.toLowerCase())));

  return (
    <div>
      <Link to="/glos/biblioteka?widok=playlisty" className="btn-link mb-6"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Moje playlisty</Link>
      <header className="grid items-end gap-6 sm:grid-cols-[200px_minmax(0,1fr)]">
        <Cover src={plCover(data, pl)} className="w-[160px] rounded-[var(--exm-r-card)] shadow-[0_10px_28px_rgba(0,0,0,.55)] sm:w-full" icon={ListMusic} />
        <div className="min-w-0">
          <p className="exm-eyebrow">Moja playlista · widzisz tylko Ty</p>
          {edit ? (
            <form onSubmit={rename} className="mt-3 flex flex-wrap gap-2">
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Nazwa playlisty"
                className="min-w-0 flex-1 rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-3 py-2 font-exm-serif text-[22px] text-exm-ivory focus:border-exm-gold focus:outline-none" />
              <button type="submit" className="btn-relic !px-4 !py-2 text-[14px]">Zapisz</button>
              <button type="button" className="btn-ghost !px-4 !py-2 text-[14px]" onClick={() => setEdit(false)}>Anuluj</button>
            </form>
          ) : (
            <h1 className="exm-h2 mt-3 flex items-center gap-2 break-words">{pl.dane.nazwa}
              <button type="button" onClick={() => { setName(pl.dane.nazwa); setEdit(true); }} aria-label="Zmień nazwę" className="grid h-10 w-10 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory"><Pencil className="h-4 w-4" aria-hidden="true" /></button>
            </h1>
          )}
          <p className="mt-2 text-[14px] text-exm-muted">{plUtw(songs.length)}</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {songs.some(hasAudio) && <button type="button" className="btn-relic" onClick={() => playList(songs)}><Play className="h-4 w-4" aria-hidden="true" /> Odtwórz</button>}
            {songs.filter(hasAudio).length > 1 && <button type="button" className="btn-ghost" onClick={() => playList(songs, true)}><Shuffle className="h-4 w-4" aria-hidden="true" /> Losowo</button>}
            <button type="button" className="btn-ghost" onClick={() => setAdding((a) => !a)} aria-expanded={adding}><Plus className="h-4 w-4" aria-hidden="true" /> Dodaj utwory</button>
            {del ? (
              <span className="flex items-center gap-2 text-[14px]">Usunąć playlistę?
                <button type="button" className="btn-ghost !px-3 !py-1.5 text-[13px] !text-[#E8C547]" onClick={async () => { if (await b.deletePlaylist(ref)) { libNote("Playlista usunięta"); navigate("/glos/biblioteka?widok=playlisty"); } }}>Tak, usuń</button>
                <button type="button" className="text-exm-muted hover:text-exm-ivory" onClick={() => setDel(false)}>Anuluj</button>
              </span>
            ) : <button type="button" onClick={() => setDel(true)} aria-label="Usuń playlistę" title="Usuń playlistę" className="grid h-11 w-11 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}
          </div>
        </div>
      </header>

      {adding && (
        <section aria-label="Dodaj utwory" className="mt-8 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4">
          <div className="flex items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Szukaj utworu" aria-label="Szukaj utworu do dodania"
              className="min-w-0 flex-1 rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-3 py-2 text-[15px] text-exm-ivory placeholder:text-exm-muted focus:border-exm-gold focus:outline-none" />
            <button type="button" onClick={() => setAdding(false)} aria-label="Zamknij dodawanie" className="grid h-10 w-10 place-items-center rounded-full text-exm-muted hover:bg-white/5"><X className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <ul className="mt-3 max-h-[320px] divide-y divide-exm-line overflow-y-auto">
            {free.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2">
                <Cover src={s.okladka} className="h-9 w-9 shrink-0 rounded" />
                <span className="min-w-0 flex-1 truncate text-[15px] text-exm-ivory">{s.tytul}</span>
                <button type="button" onClick={() => save([...ids, s.id])} className="btn-ghost !px-3 !py-1.5 text-[13px]"><Plus className="h-4 w-4" aria-hidden="true" /> Dodaj</button>
              </li>
            ))}
            {!free.length && <li className="py-3 text-[14px] text-exm-muted">{q ? "Brak pasujących utworów." : "Wszystkie utwory są już na tej playliście."}</li>}
          </ul>
        </section>
      )}

      <div className="mt-8">
        {songs.length ? (
          <SongList songs={songs} albumOf={data.albumOf} onNote={note} extraItems={(s) => (
            <>
              <DropdownMenuItem disabled={ids.indexOf(s.id) === 0} onSelect={() => move(s.id, -1)}><ArrowUp className="mr-2 h-4 w-4" />Przesuń wyżej</DropdownMenuItem>
              <DropdownMenuItem disabled={ids.indexOf(s.id) === ids.length - 1} onSelect={() => move(s.id, 1)}><ArrowDown className="mr-2 h-4 w-4" />Przesuń niżej</DropdownMenuItem>
              <DropdownMenuItem onSelect={async () => { if (await save(ids.filter((x) => x !== s.id))) libNote("Usunięto z playlisty"); }}><X className="mr-2 h-4 w-4" />Usuń z tej playlisty</DropdownMenuItem>
            </>
          )} />
        ) : <Empty title="Playlista jest pusta" action={!adding && <button type="button" className="btn-ghost" onClick={() => setAdding(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Dodaj utwory</button>}>Dodaj utwory tutaj albo z menu „⋯” przy dowolnym utworze.</Empty>}
      </div>
    </div>
  );
}