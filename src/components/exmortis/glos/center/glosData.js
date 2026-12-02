import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { loadPublished } from "@/components/exmortis/podcast/podcastUtils";
import { hasAudio, isPublic, rodzajOf, ytId } from "../musicUtils";

// Dane centrum Głosu (2.12.2026, etap 2): utwory, wydawnictwa, kolekcje i odcinki — pobierane raz na wizytę
// i współdzielone przez wszystkie podstrony /glos (przejście między nimi nie pobiera danych od nowa).
let cache = null;

async function load() {
  const [ut, pl, eps] = await Promise.all([
    base44.entities.Utwor.filter({ widoczny: true }, { sort: "kolejnosc", limit: 300 }),
    base44.entities.PodcastPlaylist.filter({ widoczna: true }, { sort: "kolejnosc", limit: 100 }),
    loadPublished().catch(() => []),
  ]);
  const songs = (ut.items || []).filter((s) => isPublic(s) && (hasAudio(s) || ytId(s)));
  const byId = new Map(songs.map((s) => [s.id, s]));
  const music = (pl.items || []).filter((x) => x.typ === "muzyka");
  const withSongs = (p) => {
    const list = (p.utwory || []).map((id) => byId.get(id)).filter(Boolean);
    return { ...p, songs: list, len: list.reduce((a, s) => a + (s.dlugosc_s || 0), 0), cover: p.okladka || list.find((s) => s.okladka)?.okladka || "" };
  };
  const albums = music.filter((p) => rodzajOf(p) !== "tematyczna").map(withSongs).filter((p) => p.songs.length);
  const collections = music.filter((p) => rodzajOf(p) === "tematyczna").map(withSongs).filter((p) => p.songs.length);
  // Wydawnictwo utworu: pierwsze (w kolejności z panelu), które go zawiera.
  const albumOf = new Map();
  albums.forEach((a) => a.songs.forEach((s) => { if (!albumOf.has(s.id)) albumOf.set(s.id, a); }));
  // Kolejność „Według wydawnictwa”: albumy po kolei, potem utwory spoza wydawnictw (single).
  const ordered = [...albums.flatMap((a) => a.songs.filter((s) => albumOf.get(s.id) === a)), ...songs.filter((s) => !albumOf.has(s.id))];
  return { songs: ordered, byId, albums, collections, albumOf, eps: eps || [] };
}

export function loadGlos() {
  if (!cache) cache = load().catch((e) => { cache = null; throw e; });
  return cache;
}

// { data, error } — data === null podczas ładowania.
export function useGlos() {
  const [state, setState] = useState({ data: null, error: false });
  useEffect(() => {
    let off = false;
    loadGlos().then((d) => !off && setState({ data: d, error: false })).catch(() => !off && setState({ data: null, error: true }));
    return () => { off = true; };
  }, []);
  return state;
}

export const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
export const minutes = (s) => { const m = Math.max(1, Math.round((s || 0) / 60)); return m >= 60 ? `${Math.floor(m / 60)} godz. ${m % 60} min` : `${m} min`; };
export const plUtw = (n) => `${n} ${n === 1 ? "utwór" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "utwory" : "utworów"}`;
export const datePl = (v) => (v ? new Date(v).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" }) : "");
