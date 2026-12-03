import React, { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useNoIndex } from "@/lib/useNoIndex";

// /admin/studio/pilot?k=… — pilot Studia spotkań na telefonie (3.12.2026). Tylko administrator.
// Czyta stan nadawania co 1,5 s i wysyła polecenia do panelu (panel wykonuje je przy najbliższej wymianie, do ok. 1,5 s).
const SCREENS = [["przed", "Przed spotkaniem"], ["przerwa", "Przerwa"], ["koniec", "Zakończenie"]];
const PRESETS = ["Za chwilę wracamy — sprawdzamy dźwięk", "Problem techniczny — zostań z nami", "Za chwilę zaczynamy"];
const mmss = (ms) => {
  if (ms == null) return "--:--";
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
};

export default function StudioPilot() {
  useNoIndex();
  const { user } = useAuth();
  const kod = new URLSearchParams(window.location.search).get("k") || "";
  const [st, setSt] = useState(null);
  const [got, setGot] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [sent, setSent] = useState("");
  const [err, setErr] = useState("");
  const alive = useRef(true);

  useEffect(() => { document.title = "EXMORTIS — pilot Studia"; }, []);
  useEffect(() => {
    if (!kod || user?.role !== "admin") return undefined;
    alive.current = true;
    const tick = () => base44.functions.invoke("studioAdmin", { action: "pilot_get", kod })
      .then((r) => { if (!alive.current) return; setSt(r.data?.stan || null); setGot(Date.now()); setErr(""); })
      .catch(() => { if (alive.current) setErr("Brak połączenia — ponawiam…"); });
    tick();
    const id = setInterval(tick, 1500);
    return () => { alive.current = false; clearInterval(id); };
  }, [kod, user?.role]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, []);

  const send = (name, arg = null, label = "") => {
    setSent(label || name);
    try { navigator.vibrate?.(20); } catch { /* */ }
    base44.functions.invoke("studioAdmin", { action: "pilot_cmd", kod, cmd: { name, arg } })
      .then(() => setTimeout(() => setSent(""), 1800))
      .catch(() => { setSent(""); setErr("Nie udało się wysłać polecenia."); });
  };

  const wrap = { minHeight: "100svh", background: "#0A0A0B", color: "#F5EFE1", fontFamily: "Inter, system-ui, sans-serif", padding: "16px 16px 32px" };
  if (!user || user.role !== "admin") return <div style={{ ...wrap, display: "grid", placeItems: "center", color: "#999" }}>Pilot Studia jest dostępny tylko dla administratora.</div>;
  if (!kod) return <div style={{ ...wrap, display: "grid", placeItems: "center", color: "#999", textAlign: "center" }}>Brak kodu pilota. Zeskanuj kod QR z panelu Studia (Na żywo → Pilot z telefonu).</div>;

  // Panel wysyła stan co 1,5 s; brak odświeżenia przez 6 s = panel zamknięty albo pilot wyłączony.
  const fresh = st && got && now - got < 6000 && Date.now() - (st.at || 0) < 8000;
  const rem = st?.rem != null ? (st.paused ? st.rem : st.rem - (now - got)) : null;
  const b = (on) => ({ minHeight: 56, borderRadius: 12, border: `1px solid ${on ? "#C9A24A" : "#2E2E31"}`, background: on ? "rgba(201,162,74,.14)" : "#121214", color: on ? "#C9A24A" : "#F5EFE1", fontSize: 15, padding: "0 10px" });
  const small = { ...b(false), minHeight: 46, fontSize: 14 };
  const sec = { marginTop: 18, fontSize: 11, letterSpacing: "0.2em", color: "rgba(245,239,225,.5)", textTransform: "uppercase" };

  return (
    <div style={wrap}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: fresh && st.on ? "#f19999" : "rgba(245,239,225,.5)" }}>{fresh ? (st.on ? `● NA ŻYWO${st.proba ? " · PRÓBA" : ""}` : "NADAWANIE WYŁĄCZONE") : "ŁĄCZĘ Z PANELEM…"}</div>
          <div style={{ fontSize: 17, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{st?.tytul || "Studio spotkań"}</div>
        </div>
        {sent && <span style={{ fontSize: 12, color: "#C9A24A" }}>Wysłano ✓</span>}
      </div>
      {err && <p style={{ marginTop: 8, fontSize: 13, color: "#f0b46a" }}>{err}</p>}
      {fresh && !st.on && <p style={{ marginTop: 8, fontSize: 13, color: "rgba(245,239,225,.6)" }}>Rozpocznij nadawanie w panelu — pilot steruje trwającym nadawaniem.</p>}

      <div style={{ marginTop: 16, padding: 16, borderRadius: 14, border: "1px solid #2E2E31", background: "#101012", textAlign: "center" }}>
        <div style={{ fontSize: 12, color: "rgba(245,239,225,.55)" }}>{st ? SCREENS.find(([k]) => k === st.screen)?.[1] : ""}{st?.blank ? " · wygaszony" : ""}{st?.muted ? " · wyciszony" : ""}</div>
        <div style={{ fontSize: 54, fontWeight: 200, fontVariantNumeric: "tabular-nums", lineHeight: 1.15 }}>{st?.screen === "koniec" ? "—" : mmss(rem)}</div>
        <div style={{ fontSize: 13, color: "rgba(245,239,225,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{st?.track ? `${st.playing ? "♪" : "‖"} ${st.track}` : "Cisza"}</div>
        {st?.alert && <div style={{ marginTop: 8, fontSize: 13, color: "#f19999" }}>Komunikat: {st.alert}</div>}
      </div>

      <div style={sec}>Ekran</div>
      <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
        {SCREENS.map(([k, l]) => <button key={k} type="button" disabled={!fresh} onClick={() => send("go", k, l)} style={b(st?.screen === k && !st?.blank)}>{l}</button>)}
      </div>
      <div style={sec}>Przerwa</div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${new Set([5, 10, 15, st?.przerwa_min || 10]).size}, 1fr)`, gap: 8, marginTop: 8 }}>
        {[...new Set([5, 10, 15, st?.przerwa_min || 10])].sort((x, y) => x - y).map((m) => <button key={m} type="button" disabled={!fresh} onClick={() => send("break", m, `Przerwa ${m} min`)} style={small} aria-label={`Przerwa ${m} minut`}>{m} min</button>)}
      </div>

      <div style={sec}>Odliczanie</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 8 }}>
        <button type="button" disabled={!fresh} onClick={() => send("add", -60000, "−1 min")} style={small}>−1 min</button>
        <button type="button" disabled={!fresh} onClick={() => send("add", 60000, "+1 min")} style={small}>+1 min</button>
        <button type="button" disabled={!fresh} onClick={() => send("add", 300000, "+5 min")} style={small}>+5 min</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
        <button type="button" disabled={!fresh} onClick={() => send("pause_timer")} style={small}>{st?.paused ? "Wznów" : "Zatrzymaj"}</button>
        <button type="button" disabled={!fresh} onClick={() => send("now", null, st?.screen === "przerwa" ? "Wracamy teraz" : "Zaczynamy teraz")} style={{ ...small, borderColor: "#C9A24A", color: "#C9A24A" }}>{st?.screen === "przerwa" ? "Wracamy teraz" : "Zaczynamy teraz"}</button>
      </div>

      <div style={sec}>Muzyka i obraz</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 8 }}>
        <button type="button" disabled={!fresh} onClick={() => send(st?.playing ? "pause" : "play")} style={small}>{st?.playing ? "Pauza" : "Graj"}</button>
        <button type="button" disabled={!fresh} onClick={() => send("next", null, "Następny utwór")} style={small}>Następny</button>
        <button type="button" disabled={!fresh} onClick={() => send("mute")} style={b(st?.muted)}>{st?.muted ? "Przywróć" : "Wycisz"}</button>
      </div>
      <button type="button" disabled={!fresh} onClick={() => send("blank")} style={{ ...b(st?.blank), width: "100%", marginTop: 8 }}>{st?.blank ? "Przywróć obraz" : "Wygaś ekran"}</button>

      <div style={sec}>Komunikat dla uczestników</div>
      <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
        {PRESETS.map((p) => <button key={p} type="button" disabled={!fresh} onClick={() => send("alert", p, "Komunikat")} style={{ ...small, textAlign: "left" }}>{p}</button>)}
        {st?.alert && <button type="button" onClick={() => send("hide_alert", null, "Ukryto komunikat")} style={{ ...small, borderColor: "#7a2b2c" }}>Ukryj komunikat</button>}
      </div>
    </div>
  );
}
