import { useEffect, useRef, useState } from "react";
import { readJSON, writeJSON, lyricsFor, remainingMs } from "./studioCore";

// Raport próby generalnej i historia spotkań (Studio 2.0, 3.12.2026).
const HIST_KEY = "exm_studio_hist_v1";
const MAX_HIST = 30;

export const readHistory = () => (Array.isArray(readJSON(HIST_KEY)) ? readJSON(HIST_KEY) : []);
export const clearHistory = () => writeJSON(HIST_KEY, []);

// Raport próby: co już sprawdzono (z godziną) — liczy się tylko to, co faktycznie zaszło w czasie próby.
export function useProbaReport({ live, audio, cfg, lib, clk, ekranOwns }) {
  const [rep, setRep] = useState(() => readJSON("exm_studio_proba_rep") || null);
  const r0 = live.proba?.r0 || null;
  useEffect(() => {
    if (r0 && rep?.r0 !== r0) { const n = { r0, hits: {} }; setRep(n); writeJSON("exm_studio_proba_rep", n); }
  }, [r0, rep?.r0]);
  useEffect(() => {
    if (!r0 || !rep || rep.r0 !== r0) return;
    const hit = {};
    const scr = live.screen;
    if (ekranOwns) hit.okno = "";
    if (audio.playing && audio.track && (audio.stage || scr) === scr) hit[`muz_${scr}`] = audio.track.tytul;
    if (scr === "przed" || scr === "przerwa") {
      const t = live.timers?.[scr];
      if (t?.target != null && t.paused == null && remainingMs(t, clk) === 0 && !audio.playing) hit[`end_${scr}`] = "";
    }
    if (scr === "koniec" && audio.track && audio.stage === "koniec" && cfg.koniec.uklad === "napisy") {
      if (lyricsFor(audio.track, cfg, lib).trim()) hit.napisy = audio.track.tytul;
      else hit.napisy_brak = audio.track.tytul;
    }
    const fresh = Object.keys(hit).filter((k) => !(k in rep.hits));
    if (!fresh.length) return;
    const hits = { ...rep.hits };
    for (const k of fresh) hits[k] = { at: Date.now(), v: hit[k] };
    const n = { ...rep, hits };
    setRep(n); writeJSON("exm_studio_proba_rep", n);
  });
  const clear = () => { setRep(null); writeJSON("exm_studio_proba_rep", null); };
  return { rep, clear };
}

// Historia spotkań: przebieg każdego nadawania (bez prób) — ekrany, przerwy, utwory, komunikaty. Zapis w tej przeglądarce.
export function useHistory({ live, audio, cfg }) {
  const cur = useRef(null);
  const prev = useRef({ on: false, seq: null, track: null, alert: "" });
  useEffect(() => {
    const p = prev.current;
    const save = () => {
      if (!cur.current) return;
      const all = readHistory().filter((x) => x.id !== cur.current.id);
      writeJSON(HIST_KEY, [cur.current, ...all].slice(0, MAX_HIST));
    };
    const push = (ev, v = "") => { if (cur.current) { cur.current.events.push({ at: Date.now(), ev, v }); save(); } };
    const on = !!live.on && !live.proba?.r0;
    if (on && !p.on) {
      // Wznowienie po odświeżeniu panelu: ta sama sesja, jeśli trwa (ostatni wpis bez końca, sprzed < 6 h).
      const last = readHistory()[0];
      if (last && !last.end && Date.now() - last.start < 6 * 3600000) cur.current = last;
      else { cur.current = { id: `${Date.now()}`, tytul: cfg.wydarzenie.tytul, data: cfg.wydarzenie.data, start: Date.now(), end: null, events: [] }; save(); }
    }
    if (!on && p.on && cur.current) { cur.current.end = Date.now(); save(); cur.current = null; }
    if (on) {
      if (live.seq !== p.seq) {
        if (live.screen === "przerwa" && live.timers?.przerwa?.duration) push("przerwa", Math.round(live.timers.przerwa.duration / 60000));
        else push("ekran", live.screen);
      }
      if (audio.playing && audio.track?.id && audio.stage === live.screen && audio.track.id !== p.track) { push("utwor", audio.track.tytul); p.track = audio.track.id; }
      const al = live.alert?.on ? String(live.alert.text || "") : "";
      if (al && al !== p.alert) push("komunikat", al);
      p.alert = al;
    }
    p.on = on; p.seq = live.seq;
  });
}

const EV = { ekran: "Ekran", przerwa: "Przerwa (min)", utwor: "Utwór", komunikat: "Komunikat" };
const SCR = { przed: "Przed spotkaniem", przerwa: "Przerwa", koniec: "Zakończenie" };
export const evLabel = (e) => `${EV[e.ev] || e.ev}: ${e.ev === "ekran" ? SCR[e.v] || e.v : e.v}`;

export function historyCsv(list) {
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const t = (ms) => new Date(ms).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" });
  const rows = [["Spotkanie", "Data", "Czas", "Zdarzenie", "Wartość"].map(q).join(";")];
  for (const s of list) for (const e of s.events) rows.push([s.tytul, s.data, t(e.at), EV[e.ev] || e.ev, e.ev === "ekran" ? SCR[e.v] || e.v : e.v].map(q).join(";"));
  return `﻿${rows.join("\n")}`;
}
