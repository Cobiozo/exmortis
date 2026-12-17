import React, { useEffect, useRef, useState } from "react";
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
      const state = shown && studio.live ? packScene(true, studio.cfg, studio.live, audio.current) : { scene: { on: false } };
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
  }, [isHost, shown, studio, action]);

  const studioOpen = Date.now() - studio.seen < 15000 || !!studio.live;
  return { shown, setShown, live: studio.live, cfg: studio.cfg, studioOpen, error };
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
