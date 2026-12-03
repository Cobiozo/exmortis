import { useEffect, useRef, useState } from "react";
import { clockNow, queueFor, remainingMs } from "./studioCore";

// Krótki gong (3.12.2026) — syntezowany w przeglądarce (bez pliku): kilka tłumionych harmonicznych, ok. 4 s wybrzmienia.
let gongCtx = null;
export function playGong(volume) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || volume <= 0) return;
    gongCtx = gongCtx || new AC();
    const ctx = gongCtx;
    ctx.resume?.();
    const t0 = ctx.currentTime + 0.02;
    const out = ctx.createGain();
    out.gain.value = Math.min(1, volume) * 0.5;
    out.connect(ctx.destination);
    [[196, 0.6, 4.2], [392.5, 0.32, 3.2], [541, 0.22, 2.4], [1058, 0.08, 1.4]].forEach(([f, a, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(a, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(out);
      o.start(t0); o.stop(t0 + d + 0.05);
    });
  } catch { /* bez dźwięku */ }
}

const pickTrack = (tr) => (tr ? { id: tr.id, tytul: tr.tytul, autor: tr.autor, okladka: tr.okladka, opis: tr.opis } : null);

// Silnik dźwięku Studia 2.0 (3.12.2026) — ten sam w oknie ekranu i w panelu; gra tam, gdzie enabled=true
// (okno ekranu po kliknięciu, a gdy go nie ma — panel). Muzyka tylko w czasie nadawania (live.on).
// Dwa odtwarzacze: płynne przejście między utworami (przejscie_s), płynne wejście (wejscie_s),
// wyciszanie przez ostatnie wycisz_s sekund licznika, zatrzymanie i gong na zero.
// resume() — ostatni stan drugiego miejsca odtwarzania { stage, trackId, pos, at }: przejęcie bez zaczynania od nowa.
// Polecenia (live.cmd): play/pause/next/prev/stop/restart/song/seek/gong.
export default function useStudioAudio({ cfg, live, lib, enabled, resume }) {
  const els = useRef(null);
  const st = useRef({ queue: [], i: 0, cur: 0, startedAt: 0, xf: null, xfFor: -1, stoppedByTimer: false, stage: null, lastCmd: 0, lastSeq: -1, want: false, gongFor: "", was: false });
  const [status, setStatus] = useState({ track: null, next: null, playing: false, pos: 0, dur: 0, index: 0, count: 0, blocked: false });
  const blocked = useRef(false);
  const on = !!(enabled && live?.on);
  const ref = useRef({});
  ref.current = { cfg, live, lib, on, resume };

  if (!els.current && typeof Audio !== "undefined") {
    els.current = [new Audio(), new Audio()];
    els.current.forEach((a) => { a.preload = "auto"; });
  }
  const A = () => els.current?.[st.current.cur];
  const B = () => els.current?.[1 - st.current.cur];
  const music = (stage) => ref.current.cfg?.muzyka?.[stage] || { tryb: "brak" };

  const tryPlay = (a) => {
    if (!a || !ref.current.on) return;
    a.play().then(() => { blocked.current = false; }).catch((e) => { if (e?.name === "NotAllowedError") blocked.current = true; });
  };

  // Wczytanie utworu i (opcjonalnie) przenikanie z poprzedniego.
  const load = (i, { play = true, seek = 0, fade = false } = {}) => {
    const s = st.current;
    const tr = s.queue[i];
    if (!els.current) return;
    if (!tr) { els.current.forEach((a) => a.pause()); s.want = false; return; }
    const xs = Math.max(0, Number(ref.current.cfg?.muzyka?.przejscie_s) || 0);
    if (fade && xs > 0 && !A().paused) {
      s.cur = 1 - s.cur;
      s.xf = { at: Date.now(), ms: xs * 1000 };
    } else {
      B().pause();
      s.xf = null;
    }
    const a = A();
    s.i = i; s.xfFor = -1;
    s.startedAt = fade && s.xf ? Date.now() - 600000 : Date.now();
    s.stoppedByTimer = false;
    a.src = tr.audio_url;
    a.volume = 0;
    if (seek > 0) {
      const go = () => { try { a.currentTime = Math.min(seek, Math.max(0, (a.duration || seek + 1) - 1)); } catch { /* */ } a.removeEventListener("loadedmetadata", go); };
      a.addEventListener("loadedmetadata", go);
    }
    s.want = play;
    if (play) tryPlay(a);
  };

  const startStage = (stage, res) => {
    const s = st.current;
    s.stage = stage;
    s.queue = queueFor(music(stage), ref.current.lib);
    if (!s.queue.length) { els.current?.forEach((a) => a.pause()); s.want = false; return; }
    if (res && res.stage === stage && res.trackId) {
      const idx = s.queue.findIndex((x) => x.id === res.trackId);
      if (idx >= 0) {
        const pos = (res.pos || 0) + (res.playing ? Math.max(0, Date.now() - (res.at || Date.now())) / 1000 : 0);
        load(idx, { play: res.playing !== false, seek: pos });
        s.startedAt = Date.now() - 600000; // bez ponownego wejścia — muzyka już grała
        return;
      }
    }
    load(0, { play: true });
  };

  // Włączenie / wyłączenie tego miejsca odtwarzania i zmiana ekranu (seq) → kolejka etapu.
  useEffect(() => {
    const s = st.current;
    if (!live || !lib) return;
    if (!on) {
      if (s.was) { els.current?.forEach((a) => a.pause()); s.was = false; s.stage = null; }
      return;
    }
    const fresh = !s.was;
    if (!fresh && live.screen === s.stage && live.seq === s.lastSeq) return;
    s.was = true;
    s.lastSeq = live.seq;
    const res = fresh ? ref.current.resume?.() : null;
    startStage(live.screen, res && Date.now() - (res.at || 0) < 6000 ? res : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.screen, live?.seq, lib, on]);

  // Zmiana muzyki etapu w trakcie nadawania (np. inna playlista) → nowa kolejka bez przerywania, jeśli utwór jest na niej.
  const musicKey = JSON.stringify(cfg?.muzyka?.[live?.screen] || {});
  useEffect(() => {
    const s = st.current;
    if (!on || !lib || s.stage !== live?.screen) return;
    const q = queueFor(music(s.stage), lib);
    const curId = s.queue[s.i]?.id;
    const idx = q.findIndex((x) => x.id === curId);
    s.queue = q;
    if (idx >= 0) s.i = idx;
    else if (q.length && !A()?.paused) load(0, { fade: true });
    else if (!q.length) { els.current?.forEach((a) => a.pause()); s.want = false; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicKey]);

  // Polecenia z panelu.
  useEffect(() => {
    const c = live?.cmd;
    const s = st.current;
    if (!c || !els.current || c.id === s.lastCmd) return;
    s.lastCmd = c.id;
    if (!on) return;
    const a = A();
    if (c.name === "pause") { a.pause(); B().pause(); s.want = false; }
    else if (c.name === "play") {
      if (!a.src && s.queue.length) load(s.i, { play: true });
      else { s.startedAt = Date.now() - 600000; s.stoppedByTimer = false; s.want = true; tryPlay(a); }
    }
    else if (c.name === "stop") { a.pause(); B().pause(); try { a.currentTime = 0; } catch { /* */ } s.want = false; }
    else if (c.name === "next") load(Math.min(s.queue.length - 1, s.i + 1), { fade: true });
    else if (c.name === "prev") load(a.currentTime > 5 ? s.i : Math.max(0, s.i - 1));
    else if (c.name === "restart") startStage(live.screen);
    else if (c.name === "seek" && Number.isFinite(c.pos)) { try { a.currentTime = Math.max(0, c.pos); } catch { /* */ } }
    else if (c.name === "gong") playGong(live.muted ? 0 : Number(live.volume ?? 0.8));
    else if (c.name === "song" && c.song) {
      const idx = s.queue.findIndex((x) => x.id === c.song.id);
      if (idx >= 0) load(idx, { fade: true }); else { s.queue = [...s.queue.slice(0, s.i + 1), c.song, ...s.queue.slice(s.i + 1)]; load(a.src ? s.i + 1 : 0, { fade: true }); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.cmd?.id]);

  // Koniec utworu (gdy przenikanie wyłączone albo nie zdążyło) → następny / zapętlenie / stop.
  useEffect(() => {
    if (!els.current) return undefined;
    const handlers = els.current.map((a, n) => {
      const ended = () => {
        const s = st.current;
        if (n !== s.cur) return; // poprzedni odtwarzacz po przenikaniu
        const m = music(s.stage);
        if (s.i + 1 < s.queue.length) load(s.i + 1);
        else if (m.zapetl && s.queue.length) load(0);
        else s.want = false;
      };
      a.addEventListener("ended", ended);
      return ended;
    });
    return () => els.current?.forEach((a, n) => a.removeEventListener("ended", handlers[n]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pierwsze kliknięcie lub klawisz na stronie odblokowuje dźwięk, jeśli przeglądarka go wstrzymała.
  useEffect(() => {
    const unlock = () => {
      const s = st.current;
      if (blocked.current && ref.current.on && s.want && A()?.paused) tryPlay(A());
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => { window.removeEventListener("pointerdown", unlock, true); window.removeEventListener("keydown", unlock, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Głośność co 200 ms: główna × wejście × przenikanie × wyciszanie przed końcem licznika; zero licznika zatrzymuje muzykę.
  useEffect(() => {
    const id = setInterval(() => {
      const s = st.current;
      const { cfg: C, live: L, on: ON } = ref.current;
      if (!els.current || !L) return;
      const a = A(), b = B();
      if (!ON) {
        setStatus((x) => (x.playing || x.blocked ? { ...x, playing: false, blocked: false } : x));
        return;
      }
      const nowC = clockNow(L);
      const master = L.muted || L.blank ? 0 : Math.max(0, Math.min(1, Number(L.volume ?? 0.8)));
      const inS = Math.max(0.1, Number(C?.muzyka?.wejscie_s) || 3);
      const fadeIn = Math.min(1, (Date.now() - s.startedAt) / (inS * 1000));
      let end = 1;
      if (L.screen === "przed" || L.screen === "przerwa") {
        const t = L.timers?.[L.screen];
        const ms = remainingMs(t, nowC);
        const outS = Math.max(0, Number(C?.muzyka?.wycisz_s ?? 10));
        if (ms != null && t?.paused == null && t?.target != null) {
          if (ms <= 0) {
            if (!a.paused && !s.stoppedByTimer) { a.pause(); b.pause(); s.stoppedByTimer = true; }
            end = 0;
            // Gong raz na dany koniec odliczania — tylko gdy koniec był przed chwilą (nie po odświeżeniu godzinę później).
            const gk = `${L.screen}:${t.target}`;
            const recent = nowC - t.target < (L.proba?.r0 ? 30000 : 4000);
            if (C?.muzyka?.gong && s.gongFor !== gk && recent && !L.muted) playGong(Number(L.volume ?? 0.8));
            s.gongFor = gk;
          } else {
            // Licznik znowu biegnie (np. dodane minuty) → muzyka wraca płynnie.
            if (s.stoppedByTimer && a.src) { s.stoppedByTimer = false; s.startedAt = Date.now(); s.want = true; tryPlay(a); }
            if (outS > 0 && ms < outS * 1000) end = ms / (outS * 1000);
          }
        }
      }
      // Przenikanie: nowy utwór rośnie, poprzedni cichnie.
      let xIn = 1, xOut = 0;
      if (s.xf) {
        const p = Math.min(1, (Date.now() - s.xf.at) / s.xf.ms);
        xIn = p; xOut = 1 - p;
        if (p >= 1) { b.pause(); s.xf = null; }
      }
      a.volume = Math.max(0, Math.min(1, master * fadeIn * end * xIn));
      if (s.xf) b.volume = Math.max(0, Math.min(1, master * end * xOut));
      // Automatyczne przenikanie na końcu utworu.
      const xs = Math.max(0, Number(C?.muzyka?.przejscie_s) || 0);
      const m = music(s.stage);
      const hasNext = s.i + 1 < s.queue.length || (m.zapetl && s.queue.length > 1);
      if (xs > 0 && !a.paused && a.duration && a.duration - a.currentTime < xs && s.xfFor !== s.i && hasNext && a.duration > xs * 3) {
        s.xfFor = s.i;
        load(s.i + 1 < s.queue.length ? s.i + 1 : 0, { fade: true });
      }
      const cur = A();
      const tr = s.queue[s.i] || null;
      const nx = s.queue[s.i + 1] || (m.zapetl && s.queue.length > 1 ? s.queue[0] : null);
      setStatus({ track: pickTrack(tr), next: pickTrack(nx), playing: !cur.paused, pos: cur.currentTime || 0, dur: cur.duration || 0, index: s.i, count: s.queue.length, blocked: blocked.current && s.want && cur.paused, stage: s.stage });
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => { try { els.current?.forEach((a) => a.pause()); } catch { /* */ } }, []);

  return status;
}
