import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { readJSON, writeJSON, remainingMs, clockNow, SCREENS } from "./studioCore";

// Pilot z telefonu (Studio 2.0, 3.12.2026): panel co 1,5 s wysyła skrócony stan nadawania i odbiera polecenia z telefonu
// (przez funkcję studioAdmin — obie strony muszą być zalogowane jako administrator). Kod sesji tylko rozdziela pilota od innych.
const KEY = "exm_studio_pilot_v1";
const newKod = () => {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export default function useStudioPilot({ live, audio, cfg, act }) {
  const [pilot, setPilot] = useState(() => readJSON(KEY) || { on: false, kod: "" });
  const [seen, setSeen] = useState(null); // ostatnia udana wymiana
  const ref = useRef({});
  ref.current = { live, audio, cfg, act };

  const start = () => { const p = { on: true, kod: pilot.kod || newKod() }; setPilot(p); writeJSON(KEY, p); };
  const stop = () => {
    if (pilot.kod) base44.functions.invoke("studioAdmin", { action: "pilot_end", kod: pilot.kod }).catch(() => {});
    const p = { on: false, kod: "" }; setPilot(p); writeJSON(KEY, p); setSeen(null);
  };

  useEffect(() => {
    if (!pilot.on || !pilot.kod) return undefined;
    let off = false, busy = false;
    const tick = async () => {
      if (busy || off) return;
      busy = true;
      const { live: L, audio: Au, cfg: C, act: A } = ref.current;
      const k = L.screen === "przed" || L.screen === "przerwa" ? L.screen : null;
      const t = k ? L.timers?.[k] : null;
      const stan = {
        at: Date.now(), on: !!L.on, screen: L.screen, blank: !!L.blank, muted: !!L.muted, proba: !!L.proba?.r0,
        tytul: C.wydarzenie.tytul, przerwa_min: Number(C.przerwa.minuty) || 10,
        rem: t ? remainingMs(t, clockNow(L)) : null, paused: t?.paused != null,
        track: Au.track?.tytul || "", playing: !!Au.playing,
        alert: L.alert?.on ? String(L.alert.text || "") : "",
      };
      try {
        const r = await base44.functions.invoke("studioAdmin", { action: "pilot_sync", kod: pilot.kod, stan });
        if (off) return;
        setSeen(Date.now());
        for (const c of r.data?.polecenia || []) {
          const a = c.arg;
          if (c.name === "go" && SCREENS.some((s) => s.key === a)) A.go(a);
          else if (c.name === "break" && Number(a) > 0) A.breakFor(Math.min(120, Number(a)));
          else if (c.name === "add" && Number.isFinite(Number(a))) A.add(Math.max(-600000, Math.min(600000, Number(a))));
          else if (c.name === "now") A.now();
          else if (c.name === "pause_timer") A.pauseToggle();
          else if (c.name === "blank") A.blank();
          else if (c.name === "mute") A.mute();
          else if (c.name === "play" || c.name === "pause" || c.name === "next") A.cmd(c.name);
          else if (c.name === "alert" && a) A.alert(String(a));
          else if (c.name === "hide_alert") A.hideAlert();
        }
      } catch { /* następna próba za chwilę */ }
      busy = false;
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => { off = true; clearInterval(id); };
  }, [pilot.on, pilot.kod]);

  return { ...pilot, seen, start, stop };
}
