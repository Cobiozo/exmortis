import { useEffect, useRef, useState } from "react";
import { clockNow, queueFor, remainingMs } from "./studioCore";

// Krótki gong (3.12.2026) — syntezowany w przeglądarce (bez pliku): kilka tłumionych harmonicznych, ok. 4 s wybrzmienia.
let gongCtx = null;
function playGong(volume) {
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

// Dźwięk Studia — działa WYŁĄCZNIE w oknie ekranu (panel tylko wysyła polecenia).
// Płynne wejście (wejscie_s), wyciszanie przez ostatnie wycisz_s sekund licznika i zatrzymanie na zero,
// kolejka z zapętleniem, polecenia: play/pause/next/prev/stop/restart/song.
export default function useStudioAudio({ cfg, live, lib, unlocked }) {
  const audio = useRef(null);
  const st = useRef({ queue: [], i: 0, startedAt: 0, stoppedByTimer: false, stage: null, lastCmd: 0, lastSeq: -1 });
  const [status, setStatus] = useState({ track: null, playing: false, pos: 0, dur: 0, index: 0, count: 0 });

  if (!audio.current && typeof Audio !== "undefined") {
    audio.current = new Audio();
    audio.current.preload = "auto";
  }

  const music = (stage) => cfg?.muzyka?.[stage] || { tryb: "brak" };

  const load = (i, play = true) => {
    const a = audio.current, s = st.current;
    const tr = s.queue[i];
    if (!a || !tr) { a?.pause(); setStatus((x) => ({ ...x, track: null, playing: false })); return; }
    s.i = i;
    s.startedAt = Date.now();
    s.stoppedByTimer = false;
    a.src = tr.audio_url;
    a.volume = 0;
    if (play && unlocked) a.play().catch(() => {});
  };

  const startStage = (stage) => {
    const s = st.current;
    s.stage = stage;
    s.queue = queueFor(music(stage), lib);
    if (!s.queue.length) { audio.current?.pause(); setStatus((x) => ({ ...x, track: null, playing: false, count: 0 })); return; }
    load(0, true);
  };

  // Zmiana ekranu albo ponowne uruchomienie etapu (seq) → kolejka etapu od początku.
  useEffect(() => {
    if (!live || !lib) return;
    const s = st.current;
    if (live.screen === s.stage && live.seq === s.lastSeq && s.wasUnlocked === unlocked) return;
    s.lastSeq = live.seq;
    s.wasUnlocked = unlocked;
    startStage(live.screen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.screen, live?.seq, lib, unlocked]);

  // Polecenia z panelu.
  useEffect(() => {
    const c = live?.cmd;
    const a = audio.current, s = st.current;
    if (!c || !a || c.id === s.lastCmd) return;
    s.lastCmd = c.id;
    if (c.name === "pause") a.pause();
    else if (c.name === "play") { if (!a.src && s.queue.length) load(s.i, true); else { s.startedAt = Date.now() - 600000; a.play().catch(() => {}); } }
    else if (c.name === "stop") { a.pause(); a.currentTime = 0; }
    else if (c.name === "next") load(Math.min(s.queue.length - 1, s.i + 1));
    else if (c.name === "prev") load(a.currentTime > 5 ? s.i : Math.max(0, s.i - 1));
    else if (c.name === "restart") startStage(live.screen);
    else if (c.name === "gong") { if (unlocked) playGong(live.muted ? 0 : Number(live.volume ?? 0.8)); }
    else if (c.name === "song" && c.song) {
      const idx = s.queue.findIndex((x) => x.id === c.song.id);
      if (idx >= 0) load(idx); else { s.queue = [c.song, ...s.queue]; load(0); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.cmd?.id]);

  // Koniec utworu → następny / zapętlenie / stop.
  useEffect(() => {
    const a = audio.current;
    if (!a) return undefined;
    const ended = () => {
      const s = st.current;
      const m = music(s.stage);
      if (s.i + 1 < s.queue.length) load(s.i + 1);
      else if (m.zapetl && s.queue.length) load(0);
      else setStatus((x) => ({ ...x, playing: false }));
    };
    a.addEventListener("ended", ended);
    return () => a.removeEventListener("ended", ended);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, lib]);

  // Głośność co 200 ms: główna × wejście × wyciszanie przed końcem licznika; zero licznika zatrzymuje muzykę.
  useEffect(() => {
    const id = setInterval(() => {
      const a = audio.current, s = st.current;
      if (!a || !live) return;
      const nowC = clockNow(live);
      const master = live.muted || live.blank ? 0 : Math.max(0, Math.min(1, Number(live.volume ?? 0.8)));
      const inS = Math.max(0.1, Number(cfg?.muzyka?.wejscie_s) || 3);
      const fadeIn = Math.min(1, (Date.now() - s.startedAt) / (inS * 1000));
      let end = 1;
      if (live.screen === "przed" || live.screen === "przerwa") {
        const t = live.timers?.[live.screen];
        const ms = remainingMs(t, nowC);
        const outS = Math.max(0, Number(cfg?.muzyka?.wycisz_s ?? 10));
        if (ms != null && t?.paused == null && t?.target != null) {
          if (ms <= 0) {
            if (!a.paused && !s.stoppedByTimer) { a.pause(); s.stoppedByTimer = true; }
            end = 0;
            // Gong raz na dany koniec odliczania — tylko gdy koniec był przed chwilą (nie po odświeżeniu ekranu godzinę później).
            const gk = `${live.screen}:${t.target}`;
            const recent = nowC - t.target < (live.proba?.r0 ? 30000 : 4000);
            if (cfg?.muzyka?.gong && unlocked && s.gongFor !== gk && recent && !live.muted) playGong(Number(live.volume ?? 0.8));
            s.gongFor = gk;
          }
          else {
            // Licznik znowu biegnie (np. dodane 5 min albo nowe ręczne odliczanie po „Rozpoczynamy”) → muzyka wraca płynnie.
            if (s.stoppedByTimer && unlocked && a.src) { s.stoppedByTimer = false; s.startedAt = Date.now(); a.play().catch(() => {}); }
            if (outS > 0 && ms < outS * 1000) end = ms / (outS * 1000);
          }
        }
      }
      a.volume = Math.max(0, Math.min(1, master * fadeIn * end));
      const tr = s.queue[s.i] || null;
      setStatus({ track: tr ? { id: tr.id, tytul: tr.tytul, autor: tr.autor, okladka: tr.okladka, opis: tr.opis } : null, playing: !a.paused, pos: a.currentTime || 0, dur: a.duration || 0, index: s.i, count: s.queue.length });
    }, 200);
    return () => clearInterval(id);
  }, [cfg, live, unlocked]);

  useEffect(() => () => { try { audio.current?.pause(); } catch { /* */ } }, []);

  return status;
}
