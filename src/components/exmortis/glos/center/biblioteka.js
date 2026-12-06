import { useSyncExternalStore } from "react";
import { base44 } from "@/api/base44Client";

// Moja biblioteka (2.12.2026, Głos — etap 5): ulubione, zapisane, oceny, własne playlisty, historia i miejsce
// w odcinkach i nagraniach — zapisane na koncie (funkcja glosBiblioteka, tylko własne wpisy). Gość nie zapisuje
// niczego: każda akcja prosi o zalogowanie. Jeden wspólny magazyn dla całej strony (odtwarzacz też do niego pisze).
let st = { email: null, status: "anon", rows: new Map(), ask: null, note: "", newPl: null };
const subs = new Set();
const emit = () => { st = { ...st }; subs.forEach((f) => f()); };
const key = (typ, ref) => `${typ}|${ref}`;
const call = (payload) => base44.functions.invoke("glosBiblioteka", payload).then((r) => {
  if (r?.data?.error) throw new Error(r.data.error);
  return r?.data;
});

// Postęp z konta → pamięć przeglądarki (pod_pos_/pod_done_/wiecz_pos_), z której czytają listy i odtwarzacze.
function mergeProgress(rows) {
  rows.forEach((r) => {
    if (r.typ !== "postep") return;
    const [kind, id] = String(r.ref).split(":");
    if (!id) return;
    try {
      if (kind === "podcast") {
        if (r.dane?.done) localStorage.setItem(`pod_done_${id}`, "1");
        else if (r.dane?.pos && !localStorage.getItem(`pod_pos_${id}`)) localStorage.setItem(`pod_pos_${id}`, String(r.dane.pos));
      } else if (kind === "wieczor" && r.dane?.pos && !localStorage.getItem(`wiecz_pos_${id}`)) {
        localStorage.setItem(`wiecz_pos_${id}`, String(r.dane.pos));
      } else if (kind === "wideo" && r.dane?.pos && !localStorage.getItem(`wideo_pos_${id}`)) {
        localStorage.setItem(`wideo_pos_${id}`, String(r.dane.pos));
      }
    } catch { /* bez pamięci */ }
  });
}

export function syncUser(email) {
  email = email ? String(email).toLowerCase() : null;
  if (email === st.email) return;
  st.email = email;
  st.rows = new Map();
  st.status = email ? "loading" : "anon";
  emit();
  if (!email) return;
  call({ action: "get" }).then((d) => {
    if (st.email !== email) return;
    const items = Array.isArray(d?.items) ? d.items : [];
    st.rows = new Map(items.map((r) => [key(r.typ, r.ref), { typ: r.typ, ref: r.ref, dane: r.dane || {}, at: Date.parse(r.updated_at) || 0 }]));
    st.status = "ready";
    mergeProgress(items);
    emit();
  }).catch(() => { if (st.email === email) { st.status = "error"; emit(); } });
}

const ready = () => st.status === "ready";
// Gość albo biblioteka jeszcze się nie wczytała: prośba o zalogowanie (okienko z przyciskami).
export function askLogin(msg) { st.ask = msg || "Zaloguj się, aby zapisywać w swojej bibliotece."; emit(); }
export function closeAsk() { if (!st.ask) return; st.ask = null; emit(); }
// Krótki komunikat („Dodano do ulubionych”) — widoczny na każdej stronie, także w pełnym odtwarzaczu.
let noteT = null;
export function libNote(msg) { st.note = msg; emit(); clearTimeout(noteT); noteT = setTimeout(() => { st.note = ""; emit(); }, 3200); }
// Okno „Nowa playlista” (opcjonalnie od razu z utworem).
export function openNewPlaylist(songId) { if (guard("Zaloguj się, aby tworzyć własne playlisty.")) { st.newPl = { songId: songId || null }; emit(); } }
export function closeNewPlaylist() { st.newPl = null; emit(); }
function guard(msg) {
  if (!st.email) { askLogin(msg); return false; }
  if (!ready()) { libNote(st.status === "error" ? "Nie udało się wczytać biblioteki. Odśwież stronę." : "Chwilę, wczytuję bibliotekę…"); return false; }
  return true;
}

// Zapis z natychmiastową zmianą na ekranie; przy błędzie powrót do poprzedniego stanu.
async function put(typ, ref, dane) {
  const k = key(typ, ref), prev = st.rows.get(k);
  st.rows.set(k, { typ, ref, dane, at: Date.now() }); emit();
  try { await call({ action: "set", typ, ref, dane }); return true; } catch {
    if (prev) st.rows.set(k, prev); else st.rows.delete(k);
    emit(); libNote("Nie udało się zapisać. Spróbuj ponownie."); return false;
  }
}
async function drop(typ, ref) {
  const k = key(typ, ref), prev = st.rows.get(k);
  if (!prev) return true;
  st.rows.delete(k); emit();
  try { await call({ action: "del", typ, ref }); return true; } catch { st.rows.set(k, prev); emit(); libNote("Nie udało się usunąć. Spróbuj ponownie."); return false; }
}

const list = (typ) => [...st.rows.values()].filter((r) => r.typ === typ).sort((a, b) => b.at - a.at);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export const lib = {
  has: (typ, ref) => st.rows.has(key(typ, ref)),
  list,
  rating: (id) => st.rows.get(key("ocena", id))?.dane?.n || 0,
  playlist: (ref) => st.rows.get(key("playlista", ref)) || null,

  // Zwraca true (dodane), false (usunięte) albo null (brak zapisu: gość / błąd).
  async toggle(typ, ref, msg) {
    if (!guard(msg)) return null;
    if (st.rows.has(key(typ, ref))) return (await drop(typ, ref)) ? false : null;
    return (await put(typ, ref, {})) ? true : null;
  },
  async rate(id, n) {
    if (!guard("Zaloguj się, aby oceniać utwory. Oceny widzisz tylko Ty.")) return null;
    return n ? put("ocena", id, { n }) : drop("ocena", id);
  },
  async createPlaylist(nazwa, utwory = []) {
    if (!guard("Zaloguj się, aby tworzyć własne playlisty.")) return null;
    const ref = uid();
    return (await put("playlista", ref, { nazwa: String(nazwa || "").trim().slice(0, 80) || "Moja playlista", utwory })) ? ref : null;
  },
  async updatePlaylist(ref, patch) {
    const cur = lib.playlist(ref);
    if (!cur || !guard()) return false;
    return put("playlista", ref, { ...cur.dane, ...patch });
  },
  async addToPlaylist(ref, songId) {
    const cur = lib.playlist(ref);
    if (!cur || !guard()) return null;
    if ((cur.dane.utwory || []).includes(songId)) return "jest";
    return (await put("playlista", ref, { ...cur.dane, utwory: [...(cur.dane.utwory || []), songId] })) ? "ok" : null;
  },
  deletePlaylist: (ref) => (guard() ? drop("playlista", ref) : Promise.resolve(false)),
  async clearHistory() {
    if (!guard()) return;
    for (const r of list("historia")) await drop("historia", r.ref);
  },
};

export function useBiblioteka() {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st);
  return { ...lib, status: s.status, loggedIn: !!s.email, ask: s.ask, note: s.note, newPl: s.newPl, v: s };
}

// Historia i postęp — zdarzenia z odtwarzaczy (wspólny odtwarzacz audio i nagrania wieczorów).
const lastSent = new Map();
if (typeof window !== "undefined") {
  window.addEventListener("exm:play-start", (e) => {
    const { kind, id } = e.detail || {};
    if (!ready() || !id || !["utwor", "podcast", "wieczor", "wideo"].includes(kind)) return;
    const ref = `${kind}:${id}`;
    st.rows.set(key("historia", ref), { typ: "historia", ref, dane: { kind }, at: Date.now() }); emit();
    call({ action: "set", typ: "historia", ref, dane: { kind } }).catch(() => {});
  });
  // Miejsce w nagraniu: co najmniej 30 s między zapisami; od razu przy pauzie i po końcu.
  window.addEventListener("exm:progress", (e) => {
    const { kind, id, pos, done, now } = e.detail || {};
    if (!ready() || !id || !["podcast", "wieczor", "wideo"].includes(kind)) return;
    const ref = `${kind}:${id}`;
    const t = Date.now();
    if (!now && !done && t - (lastSent.get(ref) || 0) < 30000) return;
    lastSent.set(ref, t);
    const dane = { pos: Math.round(pos || 0), done: !!done };
    st.rows.set(key("postep", ref), { typ: "postep", ref, dane, at: t });
    call({ action: "set", typ: "postep", ref, dane }).catch(() => {});
  });
}