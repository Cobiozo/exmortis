import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useNoIndex } from "@/lib/useNoIndex";
import StudioStage from "@/components/admin/studio/StudioStage";
import useStudioAudio from "@/components/admin/studio/useStudioAudio";
import useStudioLibrary from "@/components/admin/studio/useStudioLibrary";
import { LIVE_KEY, DRAFT_KEY, readJSON, writeJSON, openChannel, mergeConfig, defaultLive } from "@/components/admin/studio/studioCore";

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
      <StudioStage cfg={cfg} live={live} now={now} track={status.track || null} pos={status.pos} dur={status.dur}
        lyricsOf={(t) => lib?.songs?.find((x) => x.id === t?.id)?.tekst || ""} />
      {!unlocked && (
        <button type="button" onClick={() => { setUnlocked(true); document.documentElement.requestFullscreen?.().catch(() => {}); }}
          style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.72)", color: "#F5EFE1", border: 0, cursor: "pointer", fontFamily: "Inter, system-ui, sans-serif", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
          <span style={{ fontSize: 28, letterSpacing: "0.2em", color: "#C9A24A" }}>URUCHOM EKRAN</span>
          <span style={{ fontSize: 16, opacity: 0.75, maxWidth: 560, textAlign: "center", lineHeight: 1.6 }}>
            Kliknij, aby włączyć dźwięk i pełny ekran. Skróty: F — pełny ekran, M — wycisz, B — wygaś.
            W Zoomie udostępnij to okno z zaznaczonym „Udostępnij dźwięk”.
          </span>
        </button>
      )}
    </div>
  );
}
