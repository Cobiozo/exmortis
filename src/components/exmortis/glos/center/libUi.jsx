import React from "react";
import { Bookmark, BookmarkCheck, Heart, ListMusic, Plus, Star } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { libNote, openNewPlaylist, useBiblioteka } from "./biblioteka";

// Przyciski biblioteki (etap 5): serce (ulubione), zapis wydawnictwa/odcinka, prywatna ocena, dodanie do playlisty.
// Gość widzi te same przyciski — kliknięcie prosi o zalogowanie.

export function FavButton({ id, title = "", className = "", size = "h-5 w-5" }) {
  const b = useBiblioteka();
  const on = b.has("ulubiony", id);
  const click = async (e) => {
    e.stopPropagation();
    const r = await b.toggle("ulubiony", id, "Zaloguj się, aby dodawać utwory do ulubionych.");
    if (r === true) libNote("Dodano do ulubionych");
    if (r === false) libNote("Usunięto z ulubionych");
  };
  return (
    <button type="button" onClick={click} aria-pressed={on} aria-label={`${on ? "Usuń z ulubionych" : "Dodaj do ulubionych"}${title ? `: ${title}` : ""}`}
      title={on ? "Usuń z ulubionych" : "Dodaj do ulubionych"}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-exm-gold ${on ? "text-exm-gold" : "text-exm-muted hover:text-exm-ivory"} ${className}`}>
      <Heart className={size} fill={on ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}

const SAVE = {
  album: ["Zapisz w bibliotece", "Zapisane", "Zaloguj się, aby zapisywać wydawnictwa w swojej bibliotece.", "Zapisano w bibliotece", "Usunięto z biblioteki"],
  odcinek: ["Zapisz odcinek", "Zapisany", "Zaloguj się, aby zapisywać odcinki na później.", "Zapisano odcinek", "Usunięto z zapisanych"],
  wieczor: ["Zapisz nagranie", "Zapisane", "Zaloguj się, aby zapisywać nagrania wieczorów.", "Zapisano nagranie", "Usunięto z zapisanych"],
  wideo: ["Zapisz film", "Zapisany", "Zaloguj się, aby zapisywać filmy.", "Zapisano film", "Usunięto z zapisanych"],
};

// Zapis wydawnictwa / odcinka / nagrania wieczoru (typ „odcinek”, ref „wieczor:<id>”). compact — sama ikona.
export function SaveButton({ typ, id, variant, compact = false, className = "" }) {
  const b = useBiblioteka();
  const on = b.has(typ, id);
  const [label, labelOn, ask, added, removed] = SAVE[variant || typ];
  const click = async (e) => {
    e.stopPropagation(); e.preventDefault();
    const r = await b.toggle(typ, id, ask);
    if (r === true) libNote(added);
    if (r === false) libNote(removed);
  };
  const Icon = on ? BookmarkCheck : Bookmark;
  if (compact) {
    return (
      <button type="button" onClick={click} aria-pressed={on} aria-label={on ? "Usuń z zapisanych" : label} title={on ? "Usuń z zapisanych" : label}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/5 ${on ? "text-exm-gold" : "text-exm-muted hover:text-exm-ivory"} ${className}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </button>
    );
  }
  return (
    <button type="button" onClick={click} aria-pressed={on} className={`btn-ghost !px-4 !py-2 text-[14px] ${on ? "!border-exm-gold-line text-exm-gold" : ""} ${className}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />{on ? labelOn : label}
    </button>
  );
}

// Prywatna ocena 1–5 (widzi ją tylko osoba oceniająca). Ponowne kliknięcie tej samej gwiazdki usuwa ocenę.
export function Stars({ id, className = "" }) {
  const b = useBiblioteka();
  const n = b.loggedIn ? b.rating(id) : 0;
  const set = async (k) => {
    const r = await b.rate(id, k === n ? 0 : k);
    if (r) libNote(k === n ? "Usunięto ocenę" : `Twoja ocena: ${k}/5`);
  };
  return (
    <div role="group" aria-label={n ? `Twoja ocena: ${n} z 5` : "Oceń utwór (widzisz tylko Ty)"} className={`flex items-center ${className}`}>
      {[1, 2, 3, 4, 5].map((k) => (
        <button key={k} type="button" onClick={() => set(k)} aria-label={`${k} z 5`} aria-pressed={k <= n}
          className={`grid h-9 w-8 place-items-center hover:text-exm-gold ${k <= n ? "text-exm-gold" : "text-exm-muted"}`}>
          <Star className="h-[18px] w-[18px]" fill={k <= n ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

// Przycisk „Dodaj do playlisty” (pełny odtwarzacz, strona utworu).
export function PlaylistMenu({ songId, className = "" }) {
  const b = useBiblioteka();
  const cls = `btn-ghost !min-h-[40px] !px-4 text-[13px] ${className}`;
  if (!b.loggedIn) return <button type="button" onClick={() => openNewPlaylist(songId)} className={cls}><ListMusic className="h-4 w-4" aria-hidden="true" /> Do playlisty</button>;
  const pls = b.list("playlista");
  const add = async (ref, nazwa) => {
    const r = await b.addToPlaylist(ref, songId);
    if (r === "ok") libNote(`Dodano do „${nazwa}”`);
    if (r === "jest") libNote(`Ten utwór jest już w „${nazwa}”`);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cls}><ListMusic className="h-4 w-4" aria-hidden="true" /> Do playlisty</DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="z-[80] max-h-[60vh] min-w-[220px] overflow-y-auto">
        <DropdownMenuItem onSelect={() => openNewPlaylist(songId)}><Plus className="mr-2 h-4 w-4" />Nowa playlista…</DropdownMenuItem>
        {pls.length > 0 && <DropdownMenuSeparator />}
        {pls.map((p) => <DropdownMenuItem key={p.ref} onSelect={() => add(p.ref, p.dane.nazwa)}><span className="truncate">{p.dane.nazwa}</span></DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Pozycje menu „⋯” utworu: Dodaj do playlisty (podmenu), Oceń (podmenu), Ulubione.
export function SongLibItems({ song }) {
  const b = useBiblioteka();
  const fav = b.has("ulubiony", song.id);
  const n = b.loggedIn ? b.rating(song.id) : 0;
  const pls = b.loggedIn ? b.list("playlista") : [];
  const add = async (ref, nazwa) => {
    const r = await b.addToPlaylist(ref, song.id);
    if (r === "ok") libNote(`Dodano do „${nazwa}”`);
    if (r === "jest") libNote(`Ten utwór jest już w „${nazwa}”`);
  };
  const toggleFav = async () => {
    const r = await b.toggle("ulubiony", song.id, "Zaloguj się, aby dodawać utwory do ulubionych.");
    if (r === true) libNote("Dodano do ulubionych");
    if (r === false) libNote("Usunięto z ulubionych");
  };
  const rate = async (k) => { const r = await b.rate(song.id, k); if (r) libNote(k ? `Twoja ocena: ${k}/5` : "Usunięto ocenę"); };
  const needLogin = !b.loggedIn;
  return (
    <>
      <DropdownMenuItem onSelect={toggleFav}><Heart className="mr-2 h-4 w-4" fill={fav ? "currentColor" : "none"} />{fav ? "Usuń z ulubionych" : "Dodaj do ulubionych"}</DropdownMenuItem>
      {needLogin ? (
        <>
          <DropdownMenuItem onSelect={() => openNewPlaylist(song.id)}><ListMusic className="mr-2 h-4 w-4" />Dodaj do playlisty</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => b.rate(song.id, 1)}><Star className="mr-2 h-4 w-4" />Oceń</DropdownMenuItem>
        </>
      ) : (
        <>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger><ListMusic className="mr-2 h-4 w-4" />Dodaj do playlisty</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="z-[80] max-h-[60vh] min-w-[200px] overflow-y-auto">
              <DropdownMenuItem onSelect={() => openNewPlaylist(song.id)}><Plus className="mr-2 h-4 w-4" />Nowa playlista…</DropdownMenuItem>
              {pls.length > 0 && <DropdownMenuSeparator />}
              {pls.map((p) => <DropdownMenuItem key={p.ref} onSelect={() => add(p.ref, p.dane.nazwa)}><span className="truncate">{p.dane.nazwa}</span></DropdownMenuItem>)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger><Star className="mr-2 h-4 w-4" fill={n ? "currentColor" : "none"} />{n ? `Twoja ocena: ${n}/5` : "Oceń"}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="z-[80] min-w-[180px]">
              <DropdownMenuLabel className="text-[12px] font-normal text-exm-muted">Widzisz ją tylko Ty</DropdownMenuLabel>
              {[5, 4, 3, 2, 1].map((k) => (
                <DropdownMenuItem key={k} onSelect={() => rate(k)}>
                  <span className="flex text-exm-gold" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <Star key={i} className="h-3.5 w-3.5" fill={i <= k ? "currentColor" : "none"} />)}</span>
                  <span className="ml-2">{k}/5</span>
                </DropdownMenuItem>
              ))}
              {n > 0 && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => rate(0)}>Usuń ocenę</DropdownMenuItem></>}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </>
      )}
    </>
  );
}