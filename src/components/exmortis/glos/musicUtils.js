import { extractVideoId } from "./youtube";
import { safeCover } from "./ownCover";

// Wspólne reguły utworów (strona /glos i panel). Stare wpisy bez statusu: widoczny → opublikowany, ukryty → ukryty.
export const statusOf = (s) => s?.status || (s?.widoczny === false ? "ukryty" : "opublikowany");
export const isPublic = (s) => s?.widoczny !== false && statusOf(s) === "opublikowany";
export const hasAudio = (s) => /^https?:\/\//i.test(String(s?.audio_url || ""));
export const ytId = (s) => extractVideoId(s?.youtube_url || "") || "";

// Źródło utworu: własne audio, tylko YouTube albo brak dostępnego źródła.
export const sourceOf = (s) => (hasAudio(s) ? "audio" : ytId(s) ? "youtube" : "brak");
export const SOURCE_LABEL = { audio: "Własne audio", youtube: "Tylko YouTube", brak: "Brak dostępnego audio" };

// Adres utworu (30.11.2026): /glos/muzyka/<tytuł bez polskich znaków>. Ta sama reguła jest w server.js (podgląd linku).
export const songSlug = (s) => String(s?.tytul || "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
export const songPath = (s) => `/glos/muzyka/${songSlug(s)}`;

// Wydawnictwa (2.12.2026, Głos — etap 1): playlista muzyczna z rodzajem, rokiem, opisem i okładką ma własną stronę.
// Album, EP, singiel i kolekcja → /glos/album/<adres>; kolekcja tematyczna → /glos/kolekcja/<adres>.
// Adres: pole „slug” z panelu albo nazwa bez polskich znaków (ta sama reguła co utwory; server.js ma kopię).
export const RODZAJ = { album: "Album", ep: "EP", singiel: "Singiel", kolekcja: "Kolekcja", tematyczna: "Kolekcja tematyczna" };
export const rodzajOf = (p) => (RODZAJ[p?.rodzaj] ? p.rodzaj : "kolekcja");
export const slugify = (t) => String(t || "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
export const albumSlug = (p) => slugify(p?.slug || p?.nazwa);
export const albumPath = (p) => `/glos/${rodzajOf(p) === "tematyczna" ? "kolekcja" : "album"}/${albumSlug(p)}`;

// Utwór jako pozycja wspólnego odtwarzacza.
export const songItem = (s) => ({
  id: s.id, kind: "utwor", tytul: s.tytul, autor: s.autor || "EXMORTIS", audio: s.audio_url,
  okladka: safeCover(s.okladka), href: songPath(s), dlugosc_s: s.dlugosc_s || 0, youtube_url: s.youtube_url || "",
});