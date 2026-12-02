import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { THEMES, clock, plDateLong, remainingMs } from "./studioCore";

// Scena 1920×1080 skalowana w całości (transform) — ten sam obraz w podglądzie panelu i na ekranie, bez przeskoków układu.
const W = 1920, H = 1080;
const SERIF = "var(--exm-font-serif, 'EB Garamond', Georgia, serif)";
const SANS = "var(--font-body, Inter, system-ui, sans-serif)";
const MONO = "'Inter', system-ui, sans-serif";

function Fit({ children, className = "" }) {
  const box = useRef(null);
  const [k, setK] = useState(0.5);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setK(Math.min(el.clientWidth / W, el.clientHeight / H) || 0.1);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className={`relative h-full w-full overflow-hidden ${className}`}>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: W, height: H, transform: `translate(-50%, -50%) scale(${k})`, transformOrigin: "center" }}>
        {children}
      </div>
    </div>
  );
}

function Qr({ url, size, color }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!url) { setSrc(""); return; }
    QRCode.toDataURL(url, { margin: 1, width: size * 2, color: { dark: "#0A0A0A", light: color } }).then(setSrc).catch(() => setSrc(""));
  }, [url, size, color]);
  return src ? <img src={src} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: 10, display: "block" }} /> : null;
}

const Logo = ({ cfg, th, size = 92 }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
    <img src={cfg.wyglad.logo || "/exmortis-logo-500.png"} alt="" style={{ width: size * cfg.wyglad.skala_logo, height: size * cfg.wyglad.skala_logo, objectFit: "contain" }} />
    <div style={{ fontFamily: "var(--exm-font-wordmark, Cinzel, serif)", letterSpacing: "0.55em", fontSize: 22 * cfg.wyglad.skala_logo, color: th.accent, paddingLeft: "0.55em" }}>EXMORTIS</div>
  </div>
);

// Tytuł: najwyżej 2 wiersze, przy długim tekście mniejszy krój (bez nachodzenia elementów).
const titleSize = (t, base) => {
  const n = String(t || "").length;
  return n > 70 ? base * 0.62 : n > 48 ? base * 0.74 : n > 30 ? base * 0.86 : base;
};
const clamp2 = { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textWrap: "balance", flexShrink: 0, paddingBottom: "0.08em" };

function NowPlaying({ track, th, k }) {
  if (!track) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, color: th.muted, fontFamily: SANS, fontSize: 20 * k }}>
      {track.okladka ? <img src={track.okladka} alt="" style={{ width: 52, height: 52, objectFit: "cover", borderRadius: 6 }} /> : <div style={{ width: 52, height: 52, borderRadius: 6, border: `1px solid ${th.line}` }} />}
      <div style={{ minWidth: 0, maxWidth: 520 }}>
        <div style={{ fontSize: 13, letterSpacing: "0.3em", color: th.accent, textTransform: "uppercase" }}>Teraz gra</div>
        <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: th.text }}>{track.tytul} <span style={{ color: th.muted }}>· {track.autor || "EXMORTIS"}</span></div>
      </div>
    </div>
  );
}

function Countdown({ ms, label, done, th, k, sq = 1 }) {
  const c = clock(ms);
  if (ms === 0) {
    return <div style={{ fontFamily: SERIF, fontSize: 150 * k * sq, color: th.text, letterSpacing: "0.02em", lineHeight: 1 }}>{done}</div>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <div style={{ fontFamily: SANS, fontSize: 22 * k, letterSpacing: "0.42em", color: th.accent, textTransform: "uppercase", paddingLeft: "0.42em" }}>{label}</div>
      {c.days > 0 && <div style={{ fontFamily: SANS, fontSize: 30 * k, color: th.muted }}>{c.days} {c.days === 1 ? "dzień" : "dni"} i</div>}
      <div style={{ fontFamily: MONO, fontVariantNumeric: "tabular-nums", fontFeatureSettings: "'tnum' 1", fontWeight: 200, fontSize: 190 * k * sq, lineHeight: 1, color: th.text, letterSpacing: "0.04em" }}>{c.main}</div>
    </div>
  );
}

const Bar = ({ p, th }) => (
  <div style={{ width: 620, height: 2, background: "rgba(255,255,255,.08)", borderRadius: 2, overflow: "hidden" }}>
    <div style={{ width: `${Math.max(0, Math.min(1, p)) * 100}%`, height: "100%", background: th.accent, transition: "width 1s linear" }} />
  </div>
);

export default function StudioStage({ cfg, live, now = Date.now(), track, className = "" }) {
  const th = THEMES[cfg.wyglad.motyw] || THEMES.obsidian;
  const k = Number(cfg.wyglad.skala_tekstu) || 1;
  const w = cfg.wydarzenie;
  const screen = live.screen;
  const bgImg = cfg.wyglad.tlo;
  const dim = Math.max(0, Math.min(95, Number(cfg.wyglad.przyciemnienie) || 0)) / 100;

  const base = {
    position: "absolute", inset: 0, background: th.bg, color: th.text, fontFamily: SERIF, overflow: "hidden",
  };

  let body = null;
  if (screen === "przed") {
    const c = cfg.przed, pk = c.pokaz;
    const ms = remainingMs(live.timers?.przed, now);
    const hour = 3600000;
    const prog = ms != null && ms < hour ? 1 - ms / hour : null;
    // Ściśnięcie licznika przy długim tytule / podtytule / tekście — wszystko mieści się bez nachodzenia.
    const tl = String(w.tytul || "").length, sl = pk.podtytul ? String(w.podtytul || "").length : 0;
    const extra = (tl > 34 ? 1 : 0) + (tl > 66 ? 1 : 0) + (sl ? 1 : 0) + (sl > 70 ? 1 : 0) + (pk.tekst && c.tekst ? 1 : 0) + (k > 1 ? 1 : 0);
    const sq = Math.max(0.55, 1 - 0.09 * extra);
    body = (
      <div style={{ position: "absolute", inset: "80px 140px 150px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <Logo cfg={cfg} th={th} />
        <div style={{ marginTop: 56 * sq, fontSize: titleSize(w.tytul, 92) * k, lineHeight: 1.15, letterSpacing: "0.06em", textTransform: "uppercase", maxWidth: 1500, ...clamp2 }}>{w.tytul}</div>
        {pk.podtytul && w.podtytul && <div style={{ marginTop: 22, fontSize: 36 * k, fontStyle: "italic", color: th.muted, maxWidth: 1300, ...clamp2 }}>{w.podtytul}</div>}
        {pk.data && <div style={{ marginTop: 22, flexShrink: 0, fontFamily: SANS, fontSize: 26 * k, letterSpacing: "0.18em", color: th.muted }}>{plDateLong(w)}{pk.prowadzacy && w.prowadzacy ? `  |  ${w.prowadzacy}` : ""}</div>}
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28 }}>
          <Countdown ms={ms} label={c.komunikat} done={c.po} th={th} k={k} sq={sq} />
          {pk.pasek && prog != null && ms > 0 && <Bar p={prog} th={th} />}
        </div>
        {pk.tekst && c.tekst && <div style={{ fontSize: 30 * k, color: th.muted, maxWidth: 1300, marginBottom: 18, ...clamp2 }}>{c.tekst}</div>}
        {pk.cytat && c.cytat && <div style={{ fontSize: 34 * k, fontStyle: "italic", color: th.text, opacity: 0.9, flexShrink: 0 }}>{c.cytat}</div>}
      </div>
    );
  } else if (screen === "przerwa") {
    const c = cfg.przerwa, pk = c.pokaz;
    const t = live.timers?.przerwa;
    const ms = remainingMs(t, now);
    const prog = t?.duration ? 1 - (ms ?? 0) / t.duration : null;
    const sq = Math.max(0.6, 1 - 0.1 * ((String(c.tytul || "").length > 34 ? 1 : 0) + (String(w.tytul || "").length > 60 ? 1 : 0) + (k > 1 ? 1 : 0)));
    body = (
      <div style={{ position: "absolute", inset: "80px 140px 150px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <Logo cfg={cfg} th={th} size={76} />
        {pk.nazwa && <div style={{ marginTop: 40, fontFamily: SANS, fontSize: 22 * k, letterSpacing: "0.34em", color: th.muted, textTransform: "uppercase", maxWidth: 1400, ...clamp2 }}>{w.tytul}</div>}
        <div style={{ marginTop: 22, fontSize: titleSize(c.tytul, 84) * k, lineHeight: 1.1, maxWidth: 1500, ...clamp2 }}>{c.tytul}</div>
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28 }}>
          <Countdown ms={ms} label={c.komunikat} done={c.po} th={th} k={k} sq={sq} />
          {pk.pasek && prog != null && ms > 0 && <Bar p={prog} th={th} />}
        </div>
        {pk.tekst && c.tekst && <div style={{ fontSize: 34 * k, fontStyle: "italic", color: th.muted, maxWidth: 1300, ...clamp2 }}>{c.tekst}</div>}
      </div>
    );
  } else if (screen === "koniec") {
    const c = cfg.koniec, pk = c.pokaz;
    const cover = track?.okladka;
    const coverBox = (size) => (
      <div style={{ width: size, height: size, flexShrink: 0, borderRadius: 14, overflow: "hidden", boxShadow: "0 40px 120px rgba(0,0,0,.6)", border: `1px solid ${th.line}`, background: "#111" }}>
        {cover ? <img src={cover} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          : <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center" }}><img src="/exmortis-logo-500.png" alt="" style={{ width: "40%", opacity: 0.8 }} /></div>}
      </div>
    );
    const songInfo = track ? (
      <div>
        <div style={{ fontFamily: SANS, fontSize: 16, letterSpacing: "0.36em", color: th.accent, textTransform: "uppercase" }}>Teraz gra</div>
        <div style={{ marginTop: 10, fontSize: titleSize(track.tytul, 54) * k, lineHeight: 1.1, ...clamp2 }}>{track.tytul}</div>
        <div style={{ marginTop: 6, fontFamily: SANS, fontSize: 22 * k, letterSpacing: "0.2em", color: th.muted, textTransform: "uppercase" }}>{track.autor || "EXMORTIS"}</div>
        {pk.opis_utworu && track.opis && <div style={{ marginTop: 14, fontSize: 24 * k, color: th.muted, maxWidth: 760, ...clamp2 }}>{track.opis}</div>}
      </div>
    ) : null;
    const qr = pk.qr && c.qr_url ? (
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <Qr url={c.qr_url} size={118} color="#F5EFE1" />
        <div style={{ fontFamily: SANS, fontSize: 18, color: th.muted, letterSpacing: "0.08em", maxWidth: 260 }}>{c.qr_opis}</div>
      </div>
    ) : null;
    const thanks = (
      <>
        <div style={{ fontSize: titleSize(c.naglowek, 70) * k, lineHeight: 1.1, letterSpacing: "0.05em", textTransform: "uppercase", ...clamp2 }}>{c.naglowek}</div>
        {pk.nazwa && <div style={{ marginTop: 16, fontFamily: SANS, fontSize: 22 * k, letterSpacing: "0.3em", color: th.accent, textTransform: "uppercase", ...clamp2 }}>{w.tytul}</div>}
        {c.tekst && <div style={{ marginTop: 26, fontSize: 32 * k, fontStyle: "italic", color: th.muted, lineHeight: 1.45, whiteSpace: "pre-line", overflow: "hidden", maxHeight: 32 * k * 1.45 * 3 }}>{c.tekst}</div>}
      </>
    );
    body = c.uklad === "kinowy" ? (
      <div style={{ position: "absolute", inset: "100px 140px 90px", display: "flex", alignItems: "center", gap: 110 }}>
        {coverBox(620)}
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 44 }}>
          <div>{thanks}</div>
          <div style={{ height: 1, background: th.line, width: 160 }} />
          {songInfo}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 30 }}>
            {qr}
            {pk.adres && <div style={{ fontFamily: SANS, fontSize: 20, letterSpacing: "0.42em", color: th.muted }}>{w.adres}</div>}
          </div>
        </div>
      </div>
    ) : (
      <div style={{ position: "absolute", inset: "70px 160px 60px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <img src={cfg.wyglad.logo || "/exmortis-logo-500.png"} alt="" style={{ width: 64 * cfg.wyglad.skala_logo, height: 64 * cfg.wyglad.skala_logo, objectFit: "contain" }} />
        <div style={{ marginTop: 26, maxWidth: 1400 }}>{thanks}</div>
        <div style={{ marginTop: 38, display: "flex", alignItems: "center", gap: 46, textAlign: "left", minHeight: 0 }}>
          {coverBox(360)}
          <div style={{ maxWidth: 640, display: "flex", flexDirection: "column", gap: 26 }}>{songInfo}{qr}</div>
        </div>
        {pk.adres && <div style={{ marginTop: "auto", fontFamily: SANS, fontSize: 20, letterSpacing: "0.42em", color: th.muted }}>{w.adres}</div>}
      </div>
    );
  }

  const showNp = (screen === "przed" && cfg.przed.pokaz.muzyka) || (screen === "przerwa" && cfg.przerwa.pokaz.muzyka);
  return (
    <Fit className={className}>
      <div style={base}>
        {bgImg && <div style={{ position: "absolute", inset: 0, backgroundImage: `url("${bgImg}")`, backgroundSize: "cover", backgroundPosition: "center" }} />}
        {bgImg && <div style={{ position: "absolute", inset: 0, background: `rgba(5,5,5,${dim})` }} />}
        <div style={{ position: "absolute", inset: 0, background: th.glow, pointerEvents: "none" }} />
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(120% 120% at 50% 50%, transparent 55%, rgba(0,0,0,.55) 100%)", pointerEvents: "none" }} />
        {body}
        {screen !== "koniec" && (
          <div style={{ position: "absolute", left: 140, right: 140, bottom: 60, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>{showNp ? <NowPlaying track={track} th={th} k={1} /> : null}</div>
            {(screen === "przerwa" || cfg.przed.pokaz.adres) && <div style={{ fontFamily: SANS, fontSize: 20, letterSpacing: "0.42em", color: th.muted }}>{w.adres}</div>}
          </div>
        )}
        {live.blank && <div style={{ position: "absolute", inset: 0, background: "#000", transition: "opacity .6s" }} />}
      </div>
    </Fit>
  );
}
