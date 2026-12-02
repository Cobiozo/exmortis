import { hasAudio } from "../musicUtils";

// „Dla Ciebie” (2.12.2026, Głos — etap 6): proste, wyjaśnione reguły zamiast „sztucznej inteligencji”.
// Dane wyłącznie z biblioteki zalogowanej osoby (historia, oceny, ulubione) i z kolejności popularności
// (popular = utwory w kolejności z popularSongs).
// Każda półka ma powód widoczny dla słuchacza. Utwór pojawia się najwyżej na jednej półce.
export function forYou(data, lib, popular = []) {
  if (!data || !lib) return [];
  const used = new Set();
  const take = (list, n = 5) => {
    const out = [];
    for (const s of list) { if (out.length >= n) break; if (!s || used.has(s.id) || !hasAudio(s)) continue; out.push(s); }
    out.forEach((s) => used.add(s.id));
    return out;
  };
  const shelves = [];
  const hist = lib.list("historia").filter((r) => r.ref.startsWith("utwor:")).map((r) => data.byId.get(r.ref.slice(6))).filter(Boolean);
  const heard = new Set(hist.map((s) => s.id));

  // 1. Ostatnio słuchane wydawnictwo → reszta jego utworów (najpierw te jeszcze niesłuchane).
  const last = hist.find((s) => data.albumOf.get(s.id));
  if (last) {
    const a = data.albumOf.get(last.id);
    const rest = a.songs.filter((s) => s.id !== last.id);
    const songs = take([...rest.filter((s) => !heard.has(s.id)), ...rest.filter((s) => heard.has(s.id))]);
    if (songs.length >= 2) shelves.push({ key: "album", title: `Więcej z „${a.nazwa}”`, reason: `Bo słuchasz „${last.tytul}”`, songs, album: a });
  }

  // 2. Wysoko oceniony utwór (5 albo 4) → utwory z tego samego wydawnictwa, których jeszcze nie oceniono.
  const top = lib.list("ocena").filter((r) => (r.dane?.n || 0) >= 4).map((r) => data.byId.get(r.ref)).find((s) => s && data.albumOf.get(s.id));
  if (top) {
    const a = data.albumOf.get(top.id);
    const songs = take(a.songs.filter((s) => s.id !== top.id && !lib.rating(s.id)));
    if (songs.length >= 2) shelves.push({ key: "ocena", title: `Z „${a.nazwa}”`, reason: `Bo wysoko oceniasz „${top.tytul}”`, songs, album: a });
  }

  // 3. Jeszcze nie słuchane — najpierw najczęściej słuchane przez innych, potem reszta.
  const rank = new Map(popular.map((s, i) => [s.id, i]));
  const fresh = data.songs.filter((s) => !heard.has(s.id) && !lib.has("ulubiony", s.id))
    .map((s, i) => [s, rank.has(s.id) ? rank.get(s.id) : 1000 + i]).sort((x, y) => x[1] - y[1]).map(([s]) => s);
  const songs3 = take(fresh, 5);
  if (songs3.length >= 2) shelves.push({ key: "nowe", title: "Jeszcze tego nie słuchasz", reason: "Utwory, których nie ma w Twojej historii słuchania", songs: songs3 });

  return shelves;
}
