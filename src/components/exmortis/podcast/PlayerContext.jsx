import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { countPlay } from "@/lib/playStats";
import { base44 } from "@/api/base44Client";
import MiniPlayer from "./MiniPlayer";
import useMediaSession from "./useMediaSession";
import { kindOf, isMusic, saveState, loadState, clearState, verifyItem, podRate, savePodRate } from "./playerStore";
import LibrarySync from "@/components/exmortis/glos/center/LibrarySync";

// Moja biblioteka (etap 5): historia słuchania i miejsce w odcinku trafiają na konto (gdy ktoś jest zalogowany).
const emitLib = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* */ } };
const progress = (el, now, done) => { const id = el?.dataset?.id; if (id && kindOf({ id, kind: el.dataset.kind }) === "podcast") emitLib("exm:progress", { kind: "podcast", id, pos: el.currentTime || 0, now, done }); };

// Jeden odtwarzacz audio dla całej strony (podcast, muzyka, nagrania Obok) — jeden element <audio>,
// zamontowany nad trasami, więc gra dalej między podstronami. Karty, strony odcinków i belka sterują tą samą instancją.
const Ctx = createContext(null);
export const usePodcastPlayer = () => useContext(Ctx);
export const savedPos = (id) => Number(localStorage.getItem(`pod_pos_${id}`)) || 0;
// Tryby muzyki (27.11.2026): losowo i powtarzanie (wył. / wszystkich / utworu) — tylko dla utworów, nie dla podcastu.
const MODE_KEY = "exm_muz_mode";
const REPEATS = ["off", "all", "one"];
const readMode = () => {
  try {
    const m = JSON.parse(localStorage.getItem(MODE_KEY) || "{}");
    return { shuffle: !!m.shuffle, repeat: REPEATS.includes(m.repeat) ? m.repeat : "off" };
  } catch { return { shuffle: false, repeat: "off" }; }
};
const shuffled = (arr, firstId) => {
  const a = arr.filter((x) => String(x.id) !== String(firstId));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const first = arr.find((x) => String(x.id) === String(firstId));
  return first ? [first, ...a] : a;
};
export const subtitleOf = (x) => x?.autor || (isMusic(x) ? "EXMORTIS" : kindOf(x) === "obok" ? "Obok" : "Podcast Głos EXMORTIS");
// Bez belki odtwarzacza: panel, skaner, minutnik Ciszy i tryb skupienia AETERNUM (ma własne sterowanie tym samym audio).
const HIDE_ON = /^\/(admin|skaner|cisza\/chwila|cisza\/coram-deo\/aeternum|cisza\/coram-deo\/(rozaniec|koronka)\/modlitwa)(\/|$)/;

// Źródło odtwarzania (3.12.2026): strona listy, z której włączono muzykę (album, Muzyka, playlista, podcast).
// Belka i pełny odtwarzacz prowadzą tam z powrotem — z przewinięciem do granego utworu.
const SRC_KEY = "exm_player_src";
const readSrc = () => { try { const s = JSON.parse(localStorage.getItem(SRC_KEY) || "null"); return s?.path ? s : null; } catch { return null; } };
const srcLabel = () => {
  // Tytuł strony Głosu: „Nieodwracalne — Kolekcja | Głos exmortis” → „Nieodwracalne” (album może nazywać się też „Exmortis”).
  const t = String(document.title || "").split(/\s+[—|]\s+/)[0].trim();
  return t.slice(0, 48);
};
// Gdzie wrócić, gdy brak zapisanego źródła albo muzyka ruszyła spoza Głosu.
export const fallbackSource = (item) => (isMusic(item) ? { path: "/glos/muzyka", label: "Muzyka" }
  : kindOf(item) === "podcast" ? { path: "/glos/podcast", label: "Podcast" } : { path: item?.href || "/glos", label: "Głos" });

export function PodcastPlayerProvider({ children }) {
  const a = useRef(null);
  if (!a.current && typeof Audio !== "undefined") { a.current = new Audio(); a.current.preload = "metadata"; }
  const [ep, setEp] = useState(null);
  const [queue, setQueueS] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState(false);
  const [restored, setRestored] = useState(false); // stan po odświeżeniu: belka z „Wznów”, plik jeszcze niewczytany
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRateS] = useState(podRate);
  const [volume, setVolumeS] = useState(1);
  const [buffered, setBuf] = useState(0);
  const [holds, setHolds] = useState(0);
  const [mode, setModeS] = useState(readMode);
  // Timer uśpienia (2.12.2026, Głos — etap 3): znacznik czasu (ms) albo "end" (po bieżącym nagraniu).
  const [sleep, setSleepS] = useState(0);
  const sleepRef = useRef(0);
  sleepRef.current = sleep;
  const modeRef = useRef(mode);
  const shufRef = useRef({ key: "", list: [] }); // kolejność losowa dla bieżącej kolejki
  const location = useLocation();
  const { pathname } = location;
  const [source, setSourceS] = useState(readSrc);
  const markSource = () => {
    const path = `${window.location.pathname}${window.location.search}`;
    if (HIDE_ON.test(path)) return;
    const s = /^\/glos(\/|$)/.test(path) ? { path, label: srcLabel() || "Głos" } : null;
    setSourceS(s);
    try { if (s) localStorage.setItem(SRC_KEY, JSON.stringify(s)); else localStorage.removeItem(SRC_KEY); } catch { /* bez pamięci */ }
  };

  // Powrót do listy z belki: po przejściu (state.focusPlay) przewijamy do wiersza granego utworu i krótko go podświetlamy.
  useEffect(() => {
    const id = location.state?.focusPlay;
    if (!id) return undefined;
    let n = 0;
    const timer = setInterval(() => {
      const el = document.getElementById(`gra-${id}`);
      if (el) {
        clearInterval(timer);
        el.scrollIntoView({ block: "center", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        el.classList.add("exm-focus-row");
        setTimeout(() => el.classList.remove("exm-focus-row"), 2600);
      } else if (++n > 40) clearInterval(timer);
    }, 120);
    return () => clearInterval(timer);
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const R = useRef({});
  const queueRef = useRef([]);
  const focusQueue = useRef(false);
  const pending = useRef(null);
  R.current = { ep, restored, error, rate, t };

  const hasMusicModes = (item) => isMusic(item) && !focusQueue.current;
  const want = (item) => (isMusic(item) ? 1 : R.current.rate);
  const load = (item, from) => {
    const el = a.current;
    setError(false); setRestored(false); setBuffering(true);
    pending.current = from || 0;
    el.defaultPlaybackRate = want(item);
    el.src = item.audio; el.dataset.id = item.id; el.dataset.kind = kindOf(item);
  };

  const play = (item, from) => {
    if (!item?.audio) return;
    const el = a.current;
    const cur = R.current;
    if (cur.ep?.id !== item.id) {
      R.current = { ...cur, ep: item, restored: false, error: false, t: from || 0 };
      setEp(item); setT(from || 0); setDur(item.dlugosc_s || 0);
      load(item, from);
      // Licznik odtworzeń — tylko start nowego nagrania (wznowienie nie liczy się drugi raz).
      if (kindOf(item) === "podcast") { try { base44.functions.invoke("podcastPlay", { id: item.id }).catch(() => {}); } catch { /* */ } countPlay("pod", item.slug || item.tytul); }
      if (isMusic(item)) countPlay("muz", item.tytul);
      if (isMusic(item) || kindOf(item) === "podcast") emitLib("exm:play-start", { kind: kindOf(item), id: item.id });
    } else if (cur.restored || cur.error || !el.getAttribute("src")) {
      load(item, from ?? cur.t);
    } else if (from != null) {
      el.currentTime = from;
    }
    el.play().catch(() => {});
  };

  // Kolejka do przechodzenia: zwykła albo (muzyka + losowo) wylosowana raz dla tej kolejki, z bieżącym utworem na początku.
  const order = () => {
    const q = queueRef.current, ep = R.current.ep;
    if (!hasMusicModes(ep) || !modeRef.current.shuffle) return q;
    const key = q.map((x) => x.id).join(",");
    if (shufRef.current.key !== key || !shufRef.current.list.some((x) => String(x.id) === String(ep?.id))) {
      shufRef.current = { key, list: shuffled(q, ep?.id) };
    }
    return shufRef.current.list;
  };
  const step = (dir) => {
    const q = order(), id = R.current.ep?.id;
    const i = q.findIndex((x) => String(x.id) === String(id));
    if (i < 0) return null;
    const n = dir > 0 ? q.slice(i + 1).find((x) => x.audio) : q.slice(0, i).reverse().find((x) => x.audio);
    if (n) return n;
    // Powtarzanie wszystkich: po ostatnim pierwszy (i odwrotnie) — tylko muzyka.
    if (hasMusicModes(R.current.ep) && modeRef.current.repeat === "all") return dir > 0 ? q.find((x) => x.audio) : [...q].reverse().find((x) => x.audio);
    return null;
  };
  const saveMode = (m) => { setModeS(m); modeRef.current = m; try { localStorage.setItem(MODE_KEY, JSON.stringify(m)); } catch { /* bez pamięci */ } };
  const next = () => { const n = step(1); if (n) play(n, 0); };
  const prev = () => {
    if (a.current.currentTime > 5) { a.current.currentTime = 0; return; }
    const p = step(-1); if (p) play(p, 0);
  };
  const pause = () => a.current?.pause();
  const resume = () => { const c = R.current; if (!c.ep) return; if (c.restored || c.error) play(c.ep, c.t); else a.current.play().catch(() => {}); };
  const seek = (s) => { const v = Math.max(0, Number(s) || 0); if (R.current.restored) { setT(v); return; } a.current.currentTime = v; setT(v); };
  const skip = (d) => seek((R.current.restored ? R.current.t : a.current.currentTime) + d);
  const persist = () => { const c = R.current; if (c.ep) saveState(c.ep, queueRef.current, a.current?.currentTime || c.t); };

  const H = useRef({}); H.current = { resume, pause, skip, seek, prev, next };

  useEffect(() => {
    const el = a.current;
    let lastSec = -1;
    const tick = () => {
      const sec = Math.floor(el.currentTime);
      if (sec === lastSec) return;
      lastSec = sec; setT(el.currentTime);
      if (typeof sleepRef.current === "number" && sleepRef.current && Date.now() >= sleepRef.current) { el.pause(); setSleepS(0); }
      if (sec % 5 === 0 && el.dataset.id) {
        try { localStorage.setItem(`pod_pos_${el.dataset.id}`, String(sec)); } catch { /* */ }
        persist();
        progress(el, false, false);
      }
      try { if (el.duration) navigator.mediaSession?.setPositionState?.({ duration: el.duration, position: el.currentTime, playbackRate: el.playbackRate }); } catch { /* */ }
    };
    const onPlaying = () => { setPlaying(true); setBuffering(false); persist(); window.dispatchEvent(new Event("exm:audio-play")); };
    const onPause = () => { setPlaying(false); persist(); if (!el.ended) progress(el, true, false); };
    const onWait = () => setBuffering(true);
    // Zbuforowany fragment (koniec zakresu, w którym jest bieżąca pozycja) — do wskaźnika na pasku belki.
    const onProgress = () => {
      const b = el.buffered, c = el.currentTime;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= c + 0.5 && b.end(i) >= c) { setBuf(b.end(i)); return; }
      setBuf(0);
    };
    const onMeta = () => {
      setDur(el.duration || 0);
      el.playbackRate = want(R.current.ep);
      if (pending.current) { el.currentTime = pending.current; pending.current = null; }
    };
    const onEnd = () => {
      try { localStorage.removeItem(`pod_pos_${el.dataset.id}`); } catch { /* bez pamięci */ }
      progress(el, true, true);
      // Odsłuchany odcinek (etap 4): znacznik w tej przeglądarce — lista odcinków pokazuje „Odsłuchany”.
      if (kindOf(R.current.ep) === "podcast") { try { localStorage.setItem(`pod_done_${el.dataset.id}`, "1"); } catch { /* */ } }
      setPlaying(false);
      if (sleepRef.current === "end") { sleepRef.current = 0; setSleepS(0); return; }
      if (hasMusicModes(R.current.ep) && modeRef.current.repeat === "one") { play(R.current.ep, 0); return; }
      const n = step(1);
      if (n) play(n, 0); // koniec kolejki — odtwarzanie się zatrzymuje
    };
    const onErr = () => { if (!el.getAttribute("src")) return; setError(true); setPlaying(false); setBuffering(false); };
    const ev = { timeupdate: tick, playing: onPlaying, pause: onPause, waiting: onWait, loadedmetadata: onMeta, ended: onEnd, error: onErr, progress: onProgress, seeked: onProgress, emptied: onProgress };
    Object.entries(ev).forEach(([k, f]) => el.addEventListener(k, f));
    window.addEventListener("pagehide", persist);
    return () => { Object.entries(ev).forEach(([k, f]) => el.removeEventListener(k, f)); window.removeEventListener("pagehide", persist); el.pause(); };
  }, []);

  // Po odświeżeniu: przywracamy ostatnie nagranie bez dźwięku — start dopiero po kliknięciu „Wznów”.
  useEffect(() => {
    const s = loadState();
    if (!s?.item) return;
    verifyItem(s.item).then((fresh) => {
      if (R.current.ep) return;
      if (!fresh) { clearState(); return; }
      queueRef.current = s.queue || []; setQueueS(queueRef.current);
      R.current = { ...R.current, ep: fresh, restored: true, t: s.pos || 0 };
      setEp(fresh); setT(s.pos || 0); setDur(fresh.dlugosc_s || 0); setRestored(true);
    });
  }, []);

  useMediaSession(ep, subtitleOf(ep), H);

  const api = {
    ep, queue, playing, buffering, error, restored, t, dur, volume, buffered: restored ? 0 : buffered, play, pause, resume, next, prev, seek, skip,
    // Dokładny czas (ułamki sekund) do tekstu zsynchronizowanego — `t` zmienia się tylko co sekundę.
    time: () => (R.current.restored ? R.current.t : a.current?.currentTime || 0),
    rate: isMusic(ep) ? 1 : rate,
    hasNext: !!step(1), hasPrev: !!step(-1),
    shuffle: mode.shuffle, repeat: mode.repeat,
    canShuffle: queue.filter((item) => item.audio).length > 1,
    // Losowo: nowa kolejność od bieżącego utworu przy każdym włączeniu.
    setShuffle: (on = !modeRef.current.shuffle) => {
      shufRef.current = { key: "", list: [] };
      saveMode({ ...modeRef.current, shuffle: Boolean(on) });
    },
    // Powtarzanie: wył. → wszystkich → utworu → wył.
    cycleRepeat: () => saveMode({ ...modeRef.current, repeat: REPEATS[(REPEATS.indexOf(modeRef.current.repeat) + 1) % REPEATS.length] }),
    setQueue: (list, { focus = false } = {}) => {
      focusQueue.current = focus;
      queueRef.current = Array.isArray(list) ? list : [];
      shufRef.current = { key: "", list: [] };
      setQueueS(queueRef.current);
      markSource();
    },
    // Lista, z której gra muzyka (albo zastępcza: Muzyka / Podcast).
    source: source || fallbackSource(ep),
    // Kolejka (etap 3): „Odtwórz jako następny”, „Dodaj do kolejki”, usunięcie pozycji.
    enqueue: (item, next = false) => {
      if (!item?.audio) return;
      if (!R.current.ep) { focusQueue.current = false; queueRef.current = [item]; setQueueS([item]); markSource(); play(item, 0); return; }
      const q = queueRef.current.filter((x) => String(x.id) !== String(item.id));
      const at = q.findIndex((x) => String(x.id) === String(R.current.ep?.id));
      if (next && at >= 0) q.splice(at + 1, 0, item); else q.push(item);
      queueRef.current = q; setQueueS(q); shufRef.current = { key: "", list: [] };
    },
    dequeue: (id) => { const q = queueRef.current.filter((x) => String(x.id) !== String(id) || String(id) === String(R.current.ep?.id)); queueRef.current = q; setQueueS(q); shufRef.current = { key: "", list: [] }; },
    // Kolejka w kolejności odtwarzania (z losowaniem), do wyświetlenia „Następne”.
    upcoming: () => { const q = order(); const i = q.findIndex((x) => String(x.id) === String(R.current.ep?.id)); return i < 0 ? q : q.slice(i + 1); },
    sleep,
    setSleep: (v) => setSleepS(v === "end" ? "end" : Number(v) > 0 ? Date.now() + Number(v) * 60000 : 0),
    toggle: () => (a.current.paused || R.current.restored || R.current.error ? resume() : pause()),
    retry: () => { const c = R.current; if (c.ep) { load(c.ep, c.t); a.current.play().catch(() => {}); } },
    setRate: (r) => { setRateS(r); savePodRate(r); R.current.rate = r; if (!isMusic(R.current.ep)) a.current.playbackRate = r; },
    setVolume: (v) => { a.current.volume = v; setVolumeS(v); },
    // Belka znika, dźwięk staje; pozycja zostaje przy nagraniu („Kontynuuj od” na stronie odcinka).
    close: () => { a.current.pause(); R.current.ep = null; focusQueue.current = false; clearState(); setEp(null); setRestored(false); setError(false); },
    // Np. sesja Ciszy: wstrzymuje dźwięk i chowa belkę na czas sesji.
    hold: (on) => setHolds((n) => Math.max(0, n + (on ? 1 : -1))),
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      <LibrarySync />
      {ep && !holds && !HIDE_ON.test(pathname) && <MiniPlayer />}
    </Ctx.Provider>
  );
}