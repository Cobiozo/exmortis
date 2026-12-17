import React, { useEffect, useRef, useState } from "react";
import { rozmowaUrl } from "./rozmowa";
import { countEvent } from "@/lib/siteStats";
import StudioStage from "@/components/admin/studio/StudioStage";
import useStudioAudio from "@/components/admin/studio/useStudioAudio";
import useStudioLibrary from "@/components/admin/studio/useStudioLibrary";
import { LIVE_KEY, DRAFT_KEY, SCREENS, readJSON, openChannel, mergeConfig, clockNow, lyricsFor, remainingMs, clock } from "@/components/admin/studio/studioCore";

// Studio spotkań jako scena EXLIVE (17.12.2026).
// Prowadzący: Studio spotkań otwarte w drugiej karcie tej samej przeglądarki wysyła stan kanałem BroadcastChannel;
// mostek przekazuje go uczestnikom akcją „room_state” (video_rooms.studio_state, do 10 000 znaków).
// Uczestnik: scena rysuje się u niego (StudioStage), muzyka gra lokalnie po jednym kliknięciu — w miejscu utworu prowadzącego.

const MAX_STATE = 9500;
const screenLabel = (k) => SCREENS.find((s) => s.key === k)?.label || k;

// Stan sceny gotowy do wysłania: bez pól, które nie są potrzebne uczestnikom.
function packScene(on, cfg, live, audio) {
  const scene = { on, cfg, live, audio, at: Date.now() };
  let text = JSON.stringify({ scene });
  if (text.length > MAX_STATE && cfg?.koniec) {
    // Za długi stan (np. długie ogłoszenia): najpierw odpada tekst napisów końcowych.
    scene.cfg = { ...cfg, koniec: { ...cfg.koniec, tekst: undefined } };
    text = JSON.stringify({ scene });
  }
  return text.length > MAX_STATE ? null : { scene };
}

export function useSceneBridge({ isHost, action }) {
  const [shown, setShown] = useState(false);
  const [studio, setStudio] = useState(() => ({ cfg: readJSON(DRAFT_KEY), live: readJSON(LIVE_KEY), seen: 0 }));
  const audio = useRef(null);
  const sent = useRef("");
  const [error, setError] = useState("");
  const [cta, setCta] = useState(null); // Akcja: przycisk dla uczestników {label, url, on}
  const [rec, setRec] = useState(false); // Nagrywanie: uczestnicy widzą znacznik „Trwa nagrywanie”

  useEffect(() => {
    if (!isHost) return undefined;
    const ch = openChannel((m) => {
      if (m?.type === "sync") setStudio({ cfg: m.cfg, live: m.live, seen: Date.now() });
      if (m?.type === "pstatus" && m.status?.track) {
        audio.current = { stage: m.status.stage, trackId: m.status.track.id, pos: m.status.pos, playing: m.status.playing, at: m.at || Date.now() };
      }
    });
    ch.post({ type: "hello" }); // panel odsyła pełny stan
    return () => ch.close();
  }, [isHost]);

  // Wysyłka: przy każdej zmianie stanu Studia albo przełącznika; co 20 s odświeżenie miejsca w utworze.
  useEffect(() => {
    if (!isHost) return undefined;
    const send = (force = false) => {
      const base = shown && studio.live ? packScene(true, studio.cfg, studio.live, audio.current) : { scene: { on: false } };
      const state = base ? { ...base, cta: cta?.on ? cta : null, ...(rec ? { rec: true } : {}) } : null;
      if (!state) { setError("Stan Studia jest za duży do przesłania — skróć ogłoszenia lub tekst napisów."); return; }
      const key = JSON.stringify({ ...state, scene: { ...state.scene, at: 0, audio: undefined } });
      if (!force && key === sent.current) return;
      sent.current = key;
      setError("");
      action("room_state", { state }).catch((e) => setError(e.message || "Nie udało się wysłać sceny."));
    };
    send();
    const id = shown ? setInterval(() => send(true), 20000) : null;
    return () => { if (id) clearInterval(id); };
  }, [isHost, shown, studio, action, cta, rec]);

  const studioOpen = Date.now() - studio.seen < 15000 || !!studio.live;
  return { shown, setShown, live: studio.live, cfg: studio.cfg, studioOpen, error, cta, setCta, rec, setRec };
}

// Pasek prowadzącego w pokoju.
export function SceneHostBar({ bridge, onSceneShown, control, primary }) {
  const live = bridge.live;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const timer = live?.screen === "przed" || live?.screen === "przerwa" ? live?.timers?.[live.screen] : null;
  const left = timer ? remainingMs(timer, clockNow(live, now)) : null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-sm">
      <span className="text-xs uppercase tracking-wider text-[#C9A24A]">Scena Studia</span>
      {live?.on ? <span className="text-white/70">{screenLabel(live.screen)}{left != null ? ` · ${clock(left)}` : ""}{live.blank ? " · wygaszona" : ""}</span>
        : <span className="text-white/60">Studio nie nadaje — w Studiu spotkań włącz tryb Na żywo.</span>}
      {bridge.shown
        ? <button className={primary} onClick={() => bridge.setShown(false)}>Wróć do kamer</button>
        : <button className={control} disabled={!live?.on} onClick={() => { bridge.setShown(true); onSceneShown?.(); }}>Pokaż scenę uczestnikom</button>}
      <a className={control} href="/admin/studio" target="_blank" rel="noopener">Otwórz Studio spotkań</a>
      {bridge.error && <span role="alert" className="text-amber-200">{bridge.error}</span>}
    </div>
  );
}

// Scena u uczestnika (i podgląd u prowadzącego).
export function SceneView({ scene, preview = false }) {
  const cfg = mergeConfig(scene?.cfg);
  const live = scene?.live;
  const [unlocked, setUnlocked] = useState(false);
  const [now, setNow] = useState(Date.now());
  const lib = useStudioLibrary();
  const audioRef = useRef(scene?.audio);
  audioRef.current = scene?.audio;
  const status = useStudioAudio({ cfg, live, lib, enabled: unlocked && !preview, resume: () => audioRef.current });
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);
  if (!live) return null;
  return (
    <div className="relative w-full overflow-hidden rounded-lg border border-white/10 bg-black" style={{ aspectRatio: "16 / 9" }}>
      <StudioStage cfg={cfg} live={live} now={clockNow(live, now)} track={status.track || null} pos={status.pos} dur={status.dur}
        lyricsOf={(t) => lyricsFor(t, cfg, lib)} />
      {!preview && !unlocked && (
        <button type="button" onClick={() => setUnlocked(true)}
          className="absolute right-3 bottom-3 min-h-11 rounded-full border border-[#C9A24A] bg-black/80 px-4 py-2 text-sm text-[#F5EFE1]">
          Włącz dźwięk
        </button>
      )}
      {preview && <span className="absolute left-3 top-3 rounded bg-black/70 px-2 py-1 text-xs text-[#E6C57C]">Podgląd — to widzą uczestnicy</span>}
    </div>
  );
}

// Akcja (17.12.2026): przycisk na scenie — tekst i adres ustala prowadzący; otwiera się w nowej karcie, bez przerywania pokoju.
// Dozwolone: adres https:// albo ścieżka na stronie EXMORTIS zaczynająca się od „/”.
export function safeCtaUrl(u) {
  const v = String(u || "").trim();
  if (/^\/(?!\/)[^\s]*$/.test(v)) return v;
  try { const x = new URL(v); return x.protocol === "https:" ? x.href : null; } catch { return null; }
}
const CTA_PRESETS = [
  ["Przejdź do Skarbca", "/skarbiec"],
  ["Zobacz kolejne spotkania", "/spotkania"],
  ["Posłuchaj w Głosie", "/glos"],
];

export function CtaHostForm({ bridge, control, primary, title }) {
  const presets = [...CTA_PRESETS, ["Porozmawiajmy", rozmowaUrl(title)]];
  const [label, setLabel] = useState(bridge.cta?.label || "");
  const [url, setUrl] = useState(bridge.cta?.url || "");
  const ok = label.trim() && safeCtaUrl(url);
  const live = bridge.cta?.on;
  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-white/10 pt-3 text-sm">
      <span className="text-xs uppercase tracking-wider text-[#C9A24A] w-full">Akcja — przycisk dla uczestników{live ? " · widoczny" : ""}</span>
      <label className="flex flex-col gap-1 min-w-[180px] flex-1">Tekst przycisku
        <input className="bg-black border border-white/20 p-2 rounded" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="np. Zobacz kurs" />
      </label>
      <label className="flex flex-col gap-1 min-w-[220px] flex-[2]">Adres (https://… albo /strona)
        <input className="bg-black border border-white/20 p-2 rounded" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/skarbiec/…" />
      </label>
      {live
        ? <button className={primary} onClick={() => bridge.setCta({ ...bridge.cta, on: false })}>Ukryj przycisk</button>
        : <button className={control} disabled={!ok} onClick={() => bridge.setCta({ label: label.trim().slice(0, 60), url: safeCtaUrl(url), on: true })}>Pokaż uczestnikom</button>}
      <div className="flex flex-wrap gap-1 w-full">
        {presets.map(([l, u]) => <button key={u} type="button" className={control + " !text-xs"} onClick={() => { setLabel(l); setUrl(u); }}>{l}</button>)}
      </div>
      {url && !safeCtaUrl(url) && <span role="alert" className="text-amber-200 w-full">Adres musi zaczynać się od https:// albo od „/”.</span>}
    </div>
  );
}

// Znacznik nagrywania u uczestników (prowadzący włącza nagrywanie w pokoju).
export function RecBanner({ on }) {
  if (!on) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 rounded-md border border-red-500/60 bg-red-950/40 px-3 py-2 text-sm text-[#F5EFE1]">
      <span className="h-2.5 w-2.5 rounded-full bg-red-500 motion-safe:animate-pulse" aria-hidden="true" />
      <span><b>REC</b> · Trwa nagrywanie spotkania</span>
    </div>
  );
}

export function CtaView({ cta }) {
  const url = safeCtaUrl(cta?.url);
  if (!cta?.on || !url || !cta.label) return null;
  return (
    <div className="flex justify-center">
      <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => countEvent(url.startsWith("/porozmawiajmy") ? "exlive_akcja_rozmowa" : "exlive_akcja")}
        className="inline-flex items-center justify-center min-h-12 rounded-full bg-[#C9A24A] px-6 py-3 text-base font-semibold text-[#0A0A0B] hover:bg-[#E2C27A]">
        {String(cta.label).slice(0, 60)}
      </a>
    </div>
  );
}
