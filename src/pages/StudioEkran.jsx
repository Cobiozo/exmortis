import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useNoIndex } from "@/lib/useNoIndex";
import StudioStage from "@/components/admin/studio/StudioStage";
import useStudioAudio from "@/components/admin/studio/useStudioAudio";
import useStudioLibrary from "@/components/admin/studio/useStudioLibrary";
import { LIVE_KEY, DRAFT_KEY, readJSON, writeJSON, openChannel, mergeConfig, defaultLive, clockNow } from "@/components/admin/studio/studioCore";

// /admin/studio/ekran — czysty ekran prezentacyjny Studia spotkań (2.12.2026). Tylko administrator.
// Bez żadnych elementów interfejsu; sterowanie z panelu (BroadcastChannel). Dźwięk gra tylko tutaj.
// Skróty awaryjne: F — pełny ekran, M — wycisz/przywróć, B — wygaś/przywróć.
export default function StudioEkran() {
  useNoIndex();
  const { user } = useAuth();
  const [cfg, setCfg] = useState(() => mergeConfig(readJSON(DRAFT_KEY)));
  const [live, setLive] = useState(() => readJSON(LIVE_KEY) || defaultLive(mergeConfig(readJSON(DRAFT_KEY))));
  const [now, setNow] = useState(Date.now());
  const [unlocked, setUnlocked] = useState(false);
  const [cursor, setCursor] = useState(true);
  const lib = useStudioLibrary();
  const status = useStudioAudio({ cfg, live, lib, unlocked });
  const ch = useRef(null);

  useEffect(() => {
    document.title = "EXMORTIS — ekran";
    ch.current = openChannel((m) => {
      if (m?.type === "sync") { if (m.cfg) setCfg(mergeConfig(m.cfg)); if (m.live) setLive(m.live); }
      if (m?.type === "ping") ch.current?.post({ type: "hello" });
    });
    ch.current.post({ type: "hello" });
    return () => ch.current?.close();
  }, []);

  // Stan wraca do panelu: co gra, czy ekran jest uruchomiony.
  useEffect(() => { ch.current?.post({ type: "status", status, unlocked, at: Date.now() }); }, [status, unlocked]);

  // Zegar — co 250 ms (odliczanie liczy się od rzeczywistej godziny docelowej).
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);

  // Kursor znika po 2 s bez ruchu.
  useEffect(() => {
    let t;
    const move = () => { setCursor(true); clearTimeout(t); t = setTimeout(() => setCursor(false), 2000); };
    window.addEventListener("mousemove", move);
    move();
    return () => { window.removeEventListener("mousemove", move); clearTimeout(t); };
  }, []);

  // Skróty klawiszowe — zmiana idzie też do panelu.
  useEffect(() => {
    const key = (e) => {
      const k = e.key.toLowerCase();
      if (k === "f") {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (k === "m" || k === "b") {
        setLive((l) => {
          const next = { ...l, ...(k === "m" ? { muted: !l.muted } : { blank: !l.blank }) };
          writeJSON(LIVE_KEY, next);
          ch.current?.post({ type: "key", patch: k === "m" ? { muted: next.muted } : { blank: next.blank } });
          return next;
        });
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  if (!user || user.role !== "admin") {
    return <div style={{ minHeight: "100vh", background: "#000", color: "#999", display: "grid", placeItems: "center", fontFamily: "system-ui" }}>Ekran Studia jest dostępny tylko dla administratora.</div>;
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", cursor: cursor ? "default" : "none" }}>
      <StudioStage cfg={cfg} live={live} now={clockNow(live, now)} track={status.track || null} pos={status.pos} dur={status.dur}
        lyricsOf={(t) => lib?.songs?.find((x) => x.id === t?.id)?.tekst || ""} />
      {/* Uruchomienie dźwięku (wymóg przeglądarki): kliknięcie w dowolnym miejscu. Obraz zostaje widoczny — po odświeżeniu
          w trakcie spotkania uczestnicy nie widzą ciemnej planszy, tylko mały dyskretny napis w rogu. */}
      {!unlocked && (
        <button type="button" aria-label="Uruchom ekran: dźwięk i pełny ekran" onClick={() => { setUnlocked(true); document.documentElement.requestFullscreen?.().catch(() => {}); }}
          style={{ position: "absolute", inset: 0, background: "transparent", border: 0, cursor: "pointer", padding: 0 }}>
          <span style={{ position: "absolute", right: 24, bottom: 24, background: "rgba(10,10,10,.82)", border: "1px solid rgba(201,162,74,.5)", borderRadius: 999, padding: "10px 18px", color: "#F5EFE1", fontFamily: "Inter, system-ui, sans-serif", fontSize: 14, letterSpacing: "0.04em" }}>
            Kliknij, aby uruchomić dźwięk i pełny ekran · F — pełny ekran · M — wycisz · B — wygaś
          </span>
        </button>
      )}
    </div>
  );
}
