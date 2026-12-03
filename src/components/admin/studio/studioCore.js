// Studio spotkań (2.12.2026, wersja 2.0 — 3.12.2026): wspólne dane panelu i ekranu prezentacyjnego.
// Dźwięk: gra w oknie ekranu (do udostępnienia w Zoomie), a gdy okno jest zamknięte albo nieuruchomione — w panelu.
// Muzyka gra tylko w czasie nadawania (live.on). Synchronizacja: BroadcastChannel (to samo urządzenie)
// + kopia ostatniego stanu w localStorage (ekran po odświeżeniu wraca do tego samego obrazu).

import { SPOTIFY_ARTIST } from "@/lib/spotify";

export const CHANNEL = "exm-studio-v1";
export const LIVE_KEY = "exm_studio_live_v1";
export const DRAFT_KEY = "exm_studio_draft_v1";

export const SCREENS = [
  { key: "przed", label: "Przed spotkaniem" },
  { key: "przerwa", label: "Przerwa" },
  { key: "koniec", label: "Zakończenie" },
];
export const QUICK_MIN = [3, 5, 10, 15, 20, 30];

// Media społecznościowe na ekran końcowy (3.12.2026) — małe kody QR z nazwą serwisu. Adresy jak w stopce strony.
export const SOCIAL = [
  { siec: "instagram", label: "Instagram", url: "https://www.instagram.com/e.x.m.o.r.t.i.s/" },
  { siec: "facebook", label: "Facebook", url: "https://www.facebook.com/dawidkowalczyk.exmortis" },
  { siec: "youtube", label: "YouTube", url: "https://www.youtube.com/@e.x.m.o.r.t.i.s" },
  { siec: "spotify", label: "Spotify", url: SPOTIFY_ARTIST || "" },
  { siec: "whatsapp", label: "Kanał WhatsApp", url: "https://whatsapp.com/channel/0029VbDYXi1Lo4hfFPvT3O3G" },
  { siec: "tiktok", label: "TikTok", url: "" },
];
export const MAX_KODY = 3;
export const MAX_OGLOSZENIA = 3;

// Biblioteka kodów QR (3.12.2026): stałe strony exmortis.pl do wyboru jednym kliknięciem.
export const QR_STRONY = [
  { url: "https://exmortis.pl/glos", opis: "Muzyka EXMORTIS" },
  { url: "https://exmortis.pl/spotkania", opis: "Kolejne spotkania" },
  { url: "https://exmortis.pl/glos/podcast", opis: "Podcast EXMORTIS" },
  { url: "https://exmortis.pl/skarbiec", opis: "Skarbiec" },
  { url: "https://exmortis.pl/powrot", opis: "Program POWRÓT" },
];

// Ogłoszenia z planowaniem: gdzie (oba / przerwa / koniec) i do kiedy (data włącznie, czas polski).
export function activeAnn(list, screen, today = todayWarsaw()) {
  return (list || []).filter((o) => (o?.tytul || o?.tekst)
    && (!o.gdzie || o.gdzie === "oba" || o.gdzie === screen)
    && (!o.do || String(o.do) >= today));
}

export const THEMES = {
  obsidian: {
    label: "Obsidian", note: "czerń i złoto, minimalizm",
    bg: "radial-gradient(120% 90% at 50% 38%, #17140d 0%, #0b0b0c 46%, #050505 100%)",
    glow: "radial-gradient(42% 36% at 50% 30%, rgba(201,162,74,.16), transparent 70%)",
    accent: "#C9A24A", text: "#F5EFE1", muted: "rgba(245,239,225,.62)", line: "rgba(201,162,74,.38)",
  },
  limen: {
    label: "Limen", note: "światło i przejście",
    bg: "linear-gradient(180deg, #050505 0%, #0b0a08 40%, #15110a 100%)",
    glow: "radial-gradient(18% 70% at 50% 0%, rgba(245,225,170,.22), transparent 72%), radial-gradient(60% 30% at 50% 100%, rgba(201,162,74,.12), transparent 70%)",
    accent: "#E2C27A", text: "#F7F1E3", muted: "rgba(247,241,227,.64)", line: "rgba(226,194,122,.42)",
  },
  silentium: {
    label: "Silentium", note: "spokój i refleksja",
    bg: "radial-gradient(110% 100% at 50% 60%, #12161a 0%, #0a0c0e 55%, #060707 100%)",
    glow: "radial-gradient(50% 40% at 50% 45%, rgba(180,190,200,.08), transparent 70%)",
    accent: "#B9A57A", text: "#ECE8DF", muted: "rgba(236,232,223,.58)", line: "rgba(185,165,122,.32)",
  },
  aureum: {
    label: "Aureum", note: "monumentalny, bordo i złoto",
    bg: "radial-gradient(120% 100% at 50% 20%, #2a0f10 0%, #140707 45%, #070404 100%)",
    glow: "radial-gradient(55% 45% at 50% 28%, rgba(201,162,74,.22), transparent 70%)",
    accent: "#D4AF5A", text: "#F8F0DE", muted: "rgba(248,240,222,.66)", line: "rgba(212,175,90,.48)",
  },
  ignis: {
    label: "Ignis", note: "ciepły żar, wieczór przy ogniu",
    bg: "radial-gradient(120% 90% at 50% 100%, #2b1508 0%, #120905 50%, #060404 100%)",
    glow: "radial-gradient(45% 40% at 50% 100%, rgba(230,140,60,.22), transparent 72%)",
    accent: "#E0A458", text: "#F7EEDF", muted: "rgba(247,238,223,.62)", line: "rgba(224,164,88,.42)",
  },
  nocturne: {
    label: "Nocturne", note: "głęboki granat, cisza nocy",
    bg: "radial-gradient(120% 100% at 50% 30%, #0f1828 0%, #090d16 55%, #05070b 100%)",
    glow: "radial-gradient(40% 35% at 50% 28%, rgba(150,175,220,.12), transparent 70%)",
    accent: "#C8B27A", text: "#EEF0F4", muted: "rgba(238,240,244,.6)", line: "rgba(200,178,122,.36)",
  },
};

export const todayWarsaw = () => {
  const d = new Date();
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(d);
};

export const defaultConfig = () => ({
  nazwa: "Nowa konfiguracja",
  wydarzenie: { tytul: "Wieczór powrotu", podtytul: "", data: todayWarsaw(), godzina: "20:00", prowadzacy: "Dawid", adres: "EXMORTIS.PL" },
  przed: {
    komunikat: "Rozpoczynamy za", po: "Rozpoczynamy", cytat: "Wracam z siebie. Uczę wracać.", tekst: "",
    // Odliczanie do startu: do godziny spotkania, do wybranej godziny albo przez N minut od rozpoczęcia nadawania.
    start: { tryb: "spotkanie", godzina: "", minuty: 10 },
    pokaz: { podtytul: true, data: true, cytat: true, adres: true, muzyka: true, pasek: true, prowadzacy: false, tekst: false },
  },
  przerwa: {
    tytul: "Chwila dla siebie", komunikat: "Wracamy za", po: "Wracamy", tekst: "Zaparz herbatę. Odpocznij. Za chwilę wracamy.", minuty: 10,
    // Wariant ekranu: licznik (domyślny), cytat (duży cytat, mały licznik), zdjecie (zdjęcie na cały ekran).
    wariant: "licznik", cytat: "", cytat_autor: "", zdjecie: "",
    // ogloszenia / qr — te same co na Zakończeniu (edycja w zakładce Zakończenie), tu tylko włączenie.
    pokaz: { tekst: true, muzyka: true, pasek: true, nazwa: true, ogloszenia: false, qr: false },
  },
  koniec: {
    naglowek: "Dziękuję za wspólny czas", tekst: "Nie wszystko, co ważne, kończy się wraz z ostatnim słowem.\nZostań jeszcze przez chwilę z muzyką EXMORTIS.",
    uklad: "kinowy",
    // Napisy końcowe: początek tekstu (s od początku utworu), koniec (s przed końcem utworu), wielkość.
    napisy: { start_s: 0, koniec_s: 0, rozmiar: 1 },
    // Kody QR (do 3), ogłoszenia (do 3), media społecznościowe (małe kody), tekst utworu jako napisy końcowe.
    kody: [{ url: "https://exmortis.pl/glos", opis: "Muzyka EXMORTIS" }],
    ogloszenia: [],
    social: [],
    pokaz: { qr: true, opis_utworu: true, adres: true, nazwa: true, ogloszenia: true, social: true, tekst_utworu: false },
  },
  // tla — osobne zdjęcie tła dla etapu (puste = wspólne tło albo motyw).
  wyglad: { motyw: "obsidian", tlo: "", tla: { przed: "", przerwa: "", koniec: "" }, przyciemnienie: 65, skala_tekstu: 1, skala_logo: 1, logo: "" },
  muzyka: {
    // utwory — kolejność odtwarzania: id utworów z Głosu i własnych plików („plik:<adres>”); pliki — wgrane nagrania.
    przed: { tryb: "playlista", playlista: "", utwory: [], pliki: [], losowo: false, zapetl: true },
    przerwa: { tryb: "playlista", playlista: "", utwory: [], pliki: [], losowo: true, zapetl: true },
    koniec: { tryb: "utwory", playlista: "", utwory: [], pliki: [], losowo: false, zapetl: false },
    wycisz_s: 10, wejscie_s: 3,
    przejscie_s: 4, // płynne przejście między utworami (0 — bez przenikania)
    gong: false, // krótki sygnał na koniec odliczania (przed spotkaniem i po przerwie)
  },
});

// Głębokie połączenie z domyślną konfiguracją — starsze zapisy dostają nowe pola.
export function mergeConfig(c) {
  const d = defaultConfig();
  const deep = (a, b) => {
    if (Array.isArray(a) || typeof a !== "object" || a === null) return b === undefined ? a : b;
    const out = { ...a };
    for (const k of Object.keys(b || {})) out[k] = k in a ? deep(a[k], b[k]) : b[k];
    return out;
  };
  const out = deep(d, c || {});
  // Starsze zapisy: jeden kod QR (qr_url / qr_opis) → lista kodów.
  const k = c?.koniec;
  if (k && !Array.isArray(k.kody) && k.qr_url) out.koniec.kody = [{ url: k.qr_url, opis: k.qr_opis || "" }];
  // Starsze zapisy: tryb „plik” (jeden własny plik) → wybrane utwory z własnym plikiem.
  for (const st of ["przed", "przerwa", "koniec"]) out.muzyka[st] = normMusic(out.muzyka[st]);
  return out;
}

// Próba generalna (3.12.2026): zegar liczników biegnie 10× szybciej od chwili włączenia (live.proba.r0).
// Wszystkie liczniki i wyciszenia używają tego zegara, więc 10 minut sprawdza się w minutę.
export const PROBA_X = 10;
export const clockNow = (live, real = Date.now()) => (live?.proba?.r0 ? live.proba.r0 + (real - live.proba.r0) * PROBA_X : real);

// Licznik: target (ms epoki) albo paused (pozostałe ms przy pauzie).
export const remainingMs = (t, now = Date.now()) => {
  if (!t) return null;
  if (t.paused != null) return Math.max(0, t.paused);
  if (t.target == null) return null;
  return Math.max(0, t.target - now);
};

export function eventTarget(w) {
  if (!w?.data || !w?.godzina) return null;
  // Czas polski niezależnie od strefy komputera.
  const [y, m, d] = w.data.split("-").map(Number);
  const [hh, mm] = w.godzina.split(":").map(Number);
  if (!y || !m || !d || Number.isNaN(hh)) return null;
  const guess = Date.UTC(y, m - 1, d, hh, mm || 0);
  const off = (ms) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Warsaw", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(ms)).reduce((a, x) => ({ ...a, [x.type]: x.value }), {});
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - ms;
  };
  return guess - off(guess);
}

// Format licznika: bez zbędnych jednostek, cyfry o stałej szerokości.
export function clock(ms) {
  if (ms == null) return { main: "--:--", days: 0 };
  const s = Math.ceil(ms / 1000);
  const days = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n) => String(n).padStart(2, "0");
  return { main: h > 0 || days > 0 ? `${p(h)}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`, days };
}

export const plDateLong = (w) => {
  const t = eventTarget(w);
  if (!t) return "";
  const d = new Date(t);
  const day = d.toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Warsaw" });
  return `${day}  |  ${w.godzina}`;
};

// Licznik „przed” według ustawienia odliczania (n — zegar liczników).
export function przedTimer(cfg, n = Date.now()) {
  const s = cfg?.przed?.start || {};
  if (s.tryb === "minuty") {
    const d = Math.max(1, Math.min(600, Number(s.minuty) || 10)) * 60000;
    return { target: n + d, paused: null, manual: true, duration: d };
  }
  if (s.tryb === "godzina" && /^\d{1,2}:\d{2}$/.test(String(s.godzina || ""))) {
    const t = atWarsaw(s.godzina, cfg?.wydarzenie?.data);
    if (t != null) return { target: t, paused: null, manual: true, duration: Math.max(60000, t - n) };
  }
  return { target: eventTarget(cfg?.wydarzenie), paused: null, manual: false };
}

// Godzina HH:MM w Polsce: w dniu `data` (gdy podany i nie miniony), inaczej dziś (a jeśli minęła — jutro).
export function atWarsaw(hhmm, data) {
  const [hh, mm] = String(hhmm || "").split(":").map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  const g = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  const today = todayWarsaw();
  if (data && data > today) return eventTarget({ data, godzina: g });
  let t = eventTarget({ data: today, godzina: g });
  if (t != null && t <= Date.now() - 60000) t += 86400000;
  return t;
}

export const hhmmWarsaw = (ms) => (ms == null ? "--:--" : new Date(ms).toLocaleTimeString("pl-PL", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" }));

export const defaultLive = (cfg) => ({
  on: false, // nadawanie (muzyka gra tylko wtedy)
  screen: "przed",
  blank: false,
  timers: {
    // manual: odliczanie ustawione ręcznie (np. 10 min od teraz) zamiast do godziny spotkania.
    przed: { target: eventTarget(cfg?.wydarzenie), paused: null, manual: false },
    przerwa: { target: null, paused: (Number(cfg?.przerwa?.minuty) || 10) * 60000, duration: (Number(cfg?.przerwa?.minuty) || 10) * 60000 },
  },
  volume: 0.8,
  muted: false,
  seq: 0,
});

export const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
export const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bez pamięci */ } };

export function openChannel(onMsg) {
  let ch = null;
  try { ch = new BroadcastChannel(CHANNEL); ch.onmessage = (e) => onMsg?.(e.data); } catch { /* starsza przeglądarka */ }
  return { post: (m) => { try { ch?.postMessage(m); } catch { /* zamknięty */ } }, close: () => { try { ch?.close(); } catch { /* */ } } };
}

export const ownId = (p) => `plik:${p?.url || ""}`;
const ownTrack = (p) => ({ id: ownId(p), tytul: p.tytul || "Własne nagranie", autor: p.autor || "EXMORTIS", audio_url: p.url, okladka: p.okladka || "", tekst: p.tekst || "", own: true });

// Ustawienia muzyki etapu w obecnej postaci (starszy tryb „plik” → wybrane utwory + własny plik).
export function normMusic(m0) {
  const m = { tryb: "brak", playlista: "", utwory: [], pliki: [], losowo: false, zapetl: true, ...(m0 || {}) };
  if (!Array.isArray(m.pliki)) m.pliki = [];
  if (!Array.isArray(m.utwory)) m.utwory = [];
  if (m.plik?.url && !m.pliki.some((p) => p.url === m.plik.url)) m.pliki = [...m.pliki, m.plik];
  if (m.tryb === "plik") { m.tryb = "utwory"; if (m.plik?.url && !m.utwory.includes(ownId(m.plik))) m.utwory = [...m.utwory, ownId(m.plik)]; }
  delete m.plik;
  return m;
}

const playable = (s) => /^https?:\/\//i.test(String(s?.audio_url || ""));

// Lista utworów do odtworzenia dla etapu (tylko pliki audio — utwory „tylko YouTube” się nie nadają).
// shuffle=false — kolejność bez losowania (podgląd listy w panelu).
export function queueFor(stageMusic, lib, shuffle = true) {
  const m = normMusic(stageMusic);
  const songs = lib?.songs || [];
  const byId = new Map(songs.map((s) => [s.id, s]));
  const own = new Map(m.pliki.filter((p) => p?.url).map((p) => [ownId(p), ownTrack(p)]));
  let q = [];
  if (m.tryb === "brak") return [];
  if (m.tryb === "playlista") {
    const pl = (lib?.playlists || []).find((p) => p.id === m.playlista) || null;
    // Własne pliki grają jako pierwsze (dodane świadomie do tego etapu), potem playlista — losowana bez nich.
    let base = (pl ? (pl.utwory || []).map((id) => byId.get(id)).filter(Boolean) : songs).filter(playable);
    if (m.losowo && shuffle) base = [...base].sort(() => Math.random() - 0.5);
    return [...[...own.values()].filter(playable), ...base];
  } else {
    q = m.utwory.map((id) => byId.get(id) || own.get(id)).filter(Boolean);
    for (const [id, t] of own) if (!m.utwory.includes(id)) q.push(t);
  }
  q = q.filter(playable);
  if (m.losowo && shuffle) q = [...q].sort(() => Math.random() - 0.5);
  return q;
}

// Tekst utworu dla napisów końcowych: własny plik (pole tekst) albo utwór z Głosu.
export function lyricsFor(track, cfg, lib) {
  if (!track) return "";
  if (String(track.id || "").startsWith("plik:")) {
    for (const st of ["koniec", "przerwa", "przed"]) {
      const p = (cfg?.muzyka?.[st]?.pliki || []).find((x) => ownId(x) === track.id);
      if (p?.tekst) return p.tekst;
    }
    return "";
  }
  return lib?.songs?.find((x) => x.id === track.id)?.tekst || "";
}
