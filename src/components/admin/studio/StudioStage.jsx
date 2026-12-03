import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { MAX_KODY, MAX_OGLOSZENIA, PROBA_X, THEMES, activeAnn, clock, plDateLong, remainingMs } from "./studioCore";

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

// Tekst utworu jako napisy końcowe: przesuwa się w górę w tempie utworu (pozycja z odtwarzacza ekranu),
// zachowuje zwrotki i wersy, wygasza się u góry i u dołu. from/tail — sekundy wstępu i zakończenia bez tekstu.
function Credits({ text, pos, dur, th, k, height, from = 0, tail = 0 }) {
  const inner = useRef(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => { setH(inner.current?.offsetHeight || 0); }, [text, k]);
  const span = dur - from - tail;
  const p = dur > 0 && span > 5 ? Math.max(0, Math.min(1, (pos - from) / span)) : dur > 0 ? Math.max(0, Math.min(1, pos / dur)) : 0;
  const start = height * 0.55, end = -h + height * 0.25;
  const y = h ? start + p * (end - start) : start;
  return (
    <div style={{ position: "relative", flex: 1, minWidth: 0, height, overflow: "hidden",
      WebkitMaskImage: "linear-gradient(180deg, transparent 0%, #000 16%, #000 84%, transparent 100%)", maskImage: "linear-gradient(180deg, transparent 0%, #000 16%, #000 84%, transparent 100%)" }}>
      <div ref={inner} style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${y}px)`, transition: "transform .25s linear", textAlign: "center",
        fontSize: 34 * k, lineHeight: 1.62, color: th.text, whiteSpace: "pre-line", fontStyle: "italic", textWrap: "balance" }}>
        {text}
      </div>
    </div>
  );
}

const Bar = ({ p, th }) => (
  <div style={{ width: 620, height: 2, background: "rgba(255,255,255,.08)", borderRadius: 2, overflow: "hidden" }}>
    <div style={{ width: `${Math.max(0, Math.min(1, p)) * 100}%`, height: "100%", background: th.accent, transition: "width 1s linear" }} />
  </div>
);

// lyricsOf(track) — tekst utworu (z biblioteki Głosu); pos/dur — miejsce w utworze dla napisów końcowych.
export default function StudioStage({ cfg, live, now = Date.now(), track, pos = 0, dur = 0, lyricsOf = () => "", className = "" }) {
  const th = THEMES[cfg.wyglad.motyw] || THEMES.obsidian;
  const k = Number(cfg.wyglad.skala_tekstu) || 1;
  const w = cfg.wydarzenie;
  const screen = live.screen;
  // Tło: osobne dla etapu (wyglad.tla) albo wspólne (wyglad.tlo).
  const bgImg = cfg.wyglad.tla?.[screen] || cfg.wyglad.tlo;
  const dim = Math.max(0, Math.min(95, Number(cfg.wyglad.przyciemnienie) || 0)) / 100;

  const base = {
    position: "absolute", inset: 0, background: th.bg, color: th.text, fontFamily: SERIF, overflow: "hidden",
  };

  let body = null;
  if (screen === "przed") {
    const c = cfg.przed, pk = c.pokaz;
    const ms = remainingMs(live.timers?.przed, now);
    // Ręczne odliczanie (np. start przesunięty o 10 min): na ekranie godzina faktycznego startu zamiast planowej.
    const tp = live.timers?.przed;
    const shownW = tp?.manual && tp.target ? { ...w, godzina: new Date(tp.target).toLocaleTimeString("pl-PL", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" }) } : w;
    const hour = 3600000;
    const prog = tp?.manual && tp.duration ? 1 - (ms ?? 0) / tp.duration : ms != null && ms < hour ? 1 - ms / hour : null;
    // Ściśnięcie licznika przy długim tytule / podtytule / tekście — wszystko mieści się bez nachodzenia.
    const tl = String(w.tytul || "").length, sl = pk.podtytul ? String(w.podtytul || "").length : 0;
    const extra = (tl > 34 ? 1 : 0) + (tl > 66 ? 1 : 0) + (sl ? 1 : 0) + (sl > 70 ? 1 : 0) + (pk.tekst && c.tekst ? 1 : 0) + (k > 1 ? 1 : 0);
    const sq = Math.max(0.55, 1 - 0.09 * extra);
    body = (
      <div style={{ position: "absolute", inset: "80px 140px 150px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <Logo cfg={cfg} th={th} />
        <div style={{ marginTop: 56 * sq, fontSize: titleSize(w.tytul, 92) * k, lineHeight: 1.15, letterSpacing: "0.06em", textTransform: "uppercase", maxWidth: 1500, ...clamp2 }}>{w.tytul}</div>
        {pk.podtytul && w.podtytul && <div style={{ marginTop: 22, fontSize: 36 * k, fontStyle: "italic", color: th.muted, maxWidth: 1300, ...clamp2 }}>{w.podtytul}</div>}
        {pk.data && <div style={{ marginTop: 22, flexShrink: 0, fontFamily: SANS, fontSize: 26 * k, letterSpacing: "0.18em", color: th.muted }}>{plDateLong(shownW)}{pk.prowadzacy && w.prowadzacy ? `  |  ${w.prowadzacy}` : ""}</div>}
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
    // Ogłoszenia i kody QR z zakładki Zakończenie (3.12.2026) — w przerwie poziomo pod licznikiem i w prawym dolnym rogu.
    const ogl = pk.ogloszenia ? activeAnn(cfg.koniec.ogloszenia, "przerwa").slice(0, MAX_OGLOSZENIA) : [];
    const sq = Math.max(0.55, 1 - 0.1 * ((String(c.tytul || "").length > 34 ? 1 : 0) + (String(w.tytul || "").length > 60 ? 1 : 0) + (k > 1 ? 1 : 0) + (ogl.length ? 2 : 0)));
    const qrOn = pk.qr && (cfg.koniec.kody || []).some((x) => x?.url);
    const wariant = c.wariant || "licznik";
    const annRow = ogl.length > 0 && (
      <div style={{ display: "flex", gap: 36, justifyContent: "center", textAlign: "left", width: "100%", flexShrink: 0, marginBottom: 8 }}>
        {ogl.map((o, i) => (
          <div key={i} style={{ flex: "1 1 0", maxWidth: ogl.length === 1 ? 900 : 520, minWidth: 0, borderLeft: `3px solid ${th.accent}`, paddingLeft: 18 }}>
            {o.tytul && <div style={{ fontSize: 27 * k, lineHeight: 1.15, color: th.text, ...clamp2 }}>{o.tytul}</div>}
            {o.tekst && <div style={{ marginTop: 6, fontFamily: SANS, fontSize: 18 * k, lineHeight: 1.4, color: th.muted, ...clamp2 }}>{o.tekst}</div>}
          </div>
        ))}
      </div>
    );
    // Warianty przerwy (3.12.2026): „cytat” — duży cytat i mały licznik; „zdjecie” — zdjęcie na cały ekran, licznik w rogu.
    if (wariant === "cytat" && c.cytat) {
      body = (
        <div style={{ position: "absolute", inset: qrOn ? "70px 160px 230px" : "80px 160px 150px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <Logo cfg={cfg} th={th} size={64} />
          <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 26 }}>
            <div style={{ fontSize: (String(c.cytat).length > 140 ? 50 : 62) * k, fontStyle: "italic", lineHeight: 1.3, maxWidth: 1400, textWrap: "balance", display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>„{c.cytat}”</div>
            {c.cytat_autor && <div style={{ fontFamily: SANS, fontSize: 22 * k, letterSpacing: "0.3em", color: th.accent, textTransform: "uppercase" }}>{c.cytat_autor}</div>}
            <div style={{ marginTop: 26, display: "flex", alignItems: "baseline", gap: 22, fontFamily: SANS, color: th.muted }}>
              <span style={{ fontSize: 22 * k, letterSpacing: "0.34em", textTransform: "uppercase" }}>{ms === 0 ? c.po : c.komunikat}</span>
              {ms !== 0 && <span style={{ fontFamily: MONO, fontWeight: 200, fontVariantNumeric: "tabular-nums", fontSize: 72 * k, color: th.text }}>{clock(ms).main}</span>}
            </div>
          </div>
          {annRow}
        </div>
      );
    } else if (wariant === "zdjecie" && c.zdjecie) {
      body = (
        <>
          <div style={{ position: "absolute", inset: 0, backgroundImage: `url("${c.zdjecie}")`, backgroundSize: "cover", backgroundPosition: "center" }} />
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,.15) 0%, rgba(0,0,0,.05) 45%, rgba(0,0,0,.78) 100%)" }} />
          <div style={{ position: "absolute", left: 140, right: qrOn ? 760 : 140, bottom: qrOn ? 250 : 150, display: "flex", alignItems: "flex-end", gap: 48 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: titleSize(c.tytul, 76) * k, lineHeight: 1.1, ...clamp2 }}>{c.tytul}</div>
              {c.tekst && <div style={{ marginTop: 12, fontSize: 30 * k, fontStyle: "italic", color: th.muted, ...clamp2 }}>{c.tekst}</div>}
            </div>
            <div style={{ flexShrink: 0, textAlign: "right", fontFamily: SANS }}>
              <div style={{ fontSize: 18 * k, letterSpacing: "0.34em", color: th.accent, textTransform: "uppercase" }}>{ms === 0 ? c.po : c.komunikat}</div>
              {ms !== 0 && <div style={{ fontFamily: MONO, fontWeight: 200, fontVariantNumeric: "tabular-nums", fontSize: 96 * k, lineHeight: 1, color: th.text }}>{clock(ms).main}</div>}
            </div>
          </div>
          {ogl.length > 0 && <div style={{ position: "absolute", left: 140, right: 140, top: 80 }}>{annRow}</div>}
        </>
      );
    } else body = (
      <div style={{ position: "absolute", inset: qrOn ? "70px 140px 230px" : "80px 140px 150px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <Logo cfg={cfg} th={th} size={76} />
        {pk.nazwa && <div style={{ marginTop: 40, fontFamily: SANS, fontSize: 22 * k, letterSpacing: "0.34em", color: th.muted, textTransform: "uppercase", maxWidth: 1400, ...clamp2 }}>{w.tytul}</div>}
        <div style={{ marginTop: 22, fontSize: titleSize(c.tytul, 84) * k, lineHeight: 1.1, maxWidth: 1500, ...clamp2 }}>{c.tytul}</div>
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28 }}>
          <Countdown ms={ms} label={c.komunikat} done={c.po} th={th} k={k} sq={sq} />
          {pk.pasek && prog != null && ms > 0 && <Bar p={prog} th={th} />}
        </div>
        {annRow}
        {pk.tekst && c.tekst && !ogl.length && <div style={{ fontSize: 34 * k, fontStyle: "italic", color: th.muted, maxWidth: 1300, ...clamp2 }}>{c.tekst}</div>}
      </div>
    );
  } else if (screen === "koniec") {
    const c = cfg.koniec, pk = c.pokaz;
    const cover = track?.okladka;
    const lyrics = c.uklad === "napisy" && track ? String(lyricsOf(track) || "").trim() : "";
    const layout = c.uklad === "napisy" ? (lyrics ? "napisy" : "kinowy") : c.uklad;
    const kody = pk.qr ? (c.kody || []).filter((x) => x?.url).slice(0, MAX_KODY) : [];
    const social = pk.social ? (c.social || []).filter((x) => x?.url) : [];
    const ogl = pk.ogloszenia ? activeAnn(c.ogloszenia, "koniec").slice(0, MAX_OGLOSZENIA) : [];
    const nap = c.napisy || {};
    const strip = kody.length + social.length > 0 || pk.adres;
    const stripH = kody.length || social.length ? 200 : 40;
    const coverBox = (size) => (
      <div style={{ width: size, height: size, flexShrink: 0, borderRadius: 14, overflow: "hidden", boxShadow: "0 40px 120px rgba(0,0,0,.6)", border: `1px solid ${th.line}`, background: "#111" }}>
        {cover ? <img src={cover} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          : <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center" }}><img src="/exmortis-logo-500.png" alt="" style={{ width: "40%", opacity: 0.8 }} /></div>}
      </div>
    );
    const songInfo = (big = 54) => (track ? (
      <div>
        <div style={{ fontFamily: SANS, fontSize: 16, letterSpacing: "0.36em", color: th.accent, textTransform: "uppercase" }}>Teraz gra</div>
        <div style={{ marginTop: 10, fontSize: titleSize(track.tytul, big) * k, lineHeight: 1.1, ...clamp2 }}>{track.tytul}</div>
        <div style={{ marginTop: 6, fontFamily: SANS, fontSize: 22 * k, letterSpacing: "0.2em", color: th.muted, textTransform: "uppercase" }}>{track.autor || "EXMORTIS"}</div>
        {pk.opis_utworu && track.opis && layout !== "napisy" && <div style={{ marginTop: 14, fontSize: 24 * k, color: th.muted, maxWidth: 760, ...clamp2 }}>{track.opis}</div>}
      </div>
    ) : null);
    const thanks = (scale = 1, lines = 3) => (
      <>
        <div style={{ fontSize: titleSize(c.naglowek, 70 * scale) * k, lineHeight: 1.1, letterSpacing: "0.05em", textTransform: "uppercase", ...clamp2 }}>{c.naglowek}</div>
        {pk.nazwa && <div style={{ marginTop: 14, fontFamily: SANS, fontSize: 22 * k * Math.max(0.85, scale), letterSpacing: "0.3em", color: th.accent, textTransform: "uppercase", ...clamp2 }}>{w.tytul}</div>}
        {c.tekst && lines > 0 && <div style={{ marginTop: 22, fontSize: 32 * k * scale, fontStyle: "italic", color: th.muted, lineHeight: 1.45, whiteSpace: "pre-line", overflow: "hidden", maxHeight: 32 * k * scale * 1.45 * lines }}>{c.tekst}</div>}
      </>
    );
    // Ogłoszenia: złota kreska, tytuł i dwa wiersze opisu — przy większej liczbie mniejszy krój.
    const ann = ogl.length ? (
      <div style={{ display: "flex", flexDirection: "column", gap: ogl.length > 2 ? 16 : 22 }}>
        {ogl.map((o, i) => (
          <div key={i} style={{ borderLeft: `3px solid ${th.accent}`, paddingLeft: 20 }}>
            {o.tytul && <div style={{ fontSize: (ogl.length > 2 ? 28 : 32) * k, lineHeight: 1.15, color: th.text, ...clamp2 }}>{o.tytul}</div>}
            {o.tekst && <div style={{ marginTop: 6, fontFamily: SANS, fontSize: (ogl.length > 2 ? 19 : 21) * k, lineHeight: 1.4, color: th.muted, ...clamp2 }}>{o.tekst}</div>}
          </div>
        ))}
      </div>
    ) : null;
    // Pasek na dole: duże kody QR z podpisem, małe kody mediów społecznościowych, adres strony.
    const many = kody.length + social.length > 5;
    // Rozmiary dobrane do udostępniania w Zoomie (obraz często 720p): małe kody nie mniejsze niż ok. 90 px sceny.
    const bigQ = many ? 124 : 140, smallQ = social.length > 4 ? 90 : 104;
    const stripEl = strip ? (
      <div style={{ position: "absolute", left: 140, right: 140, bottom: 56, height: stripH, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: many ? 22 : 34, minWidth: 0 }}>
          {kody.map((q, i) => (
            <div key={`k${i}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, width: bigQ + 100 }}>
              <Qr url={q.url} size={bigQ} color="#F5EFE1" />
              <div style={{ fontFamily: SANS, fontSize: 18, color: th.text, letterSpacing: "0.04em", textAlign: "center", lineHeight: 1.25, ...clamp2 }}>{q.opis}</div>
            </div>
          ))}
          {kody.length > 0 && social.length > 0 && <div style={{ alignSelf: "stretch", width: 1, background: th.line, margin: "4px 0 18px" }} />}
          {social.map((q, i) => (
            <div key={`s${i}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: smallQ + 24 }}>
              <Qr url={q.url} size={smallQ} color="#F5EFE1" />
              <div style={{ fontFamily: SANS, fontSize: 14, letterSpacing: "0.14em", color: th.muted, textTransform: "uppercase", textAlign: "center", whiteSpace: "nowrap" }}>{q.label}</div>
            </div>
          ))}
        </div>
        {pk.adres && kody.length + social.length <= 6 && <div style={{ fontFamily: SANS, fontSize: 20, letterSpacing: "0.42em", color: th.muted, whiteSpace: "nowrap", paddingBottom: 6 }}>{w.adres}</div>}
      </div>
    ) : null;
    const top = 90, bottom = strip ? stripH + 56 + 44 : 90;
    const mainH = H - top - bottom;

    if (layout === "kinowy") {
      const cov = Math.min(620, mainH);
      const dense = !!ann;
      body = (
        <div style={{ position: "absolute", top, left: 140, right: 140, height: mainH, display: "flex", alignItems: "center", gap: 100 }}>
          {coverBox(cov)}
          <div style={{ flex: 1, minWidth: 0, maxHeight: mainH, display: "flex", flexDirection: "column", gap: dense ? 28 : 40 }}>
            <div>{thanks(dense ? 0.82 : 1, dense ? 2 : 3)}</div>
            <div style={{ height: 1, background: th.line, width: 160, flexShrink: 0 }} />
            {songInfo(dense ? 46 : 54)}
            {ann}
          </div>
        </div>
      );
    } else if (layout === "napisy") {
      body = (
        <div style={{ position: "absolute", top, left: 140, right: 140, height: mainH, display: "flex", gap: 90 }}>
          <div style={{ width: 600, flexShrink: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 26 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
              {coverBox(Math.min(240, mainH * 0.42))}
              <div style={{ minWidth: 0 }}>{songInfo(44)}</div>
            </div>
            <div style={{ height: 1, background: th.line, width: 140 }} />
            <div>{thanks(0.7, ann ? 0 : 2)}</div>
            {ann}
          </div>
          <Credits text={lyrics} pos={pos} dur={dur} th={th} k={k * (Number(nap.rozmiar) || 1)} height={mainH} from={Number(nap.start_s) || 0} tail={Number(nap.koniec_s) || 0} />
        </div>
      );
    } else {
      body = (
        <div style={{ position: "absolute", top: 70, left: 160, right: 160, height: H - 70 - bottom, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <img src={cfg.wyglad.logo || "/exmortis-logo-500.png"} alt="" style={{ width: 64 * cfg.wyglad.skala_logo, height: 64 * cfg.wyglad.skala_logo, objectFit: "contain" }} />
          <div style={{ marginTop: 22, maxWidth: 1400 }}>{thanks(ann ? 0.85 : 1, ann ? 2 : 3)}</div>
          <div style={{ marginTop: 32, display: "flex", alignItems: "center", gap: 46, textAlign: "left", minHeight: 0 }}>
            {coverBox(ann ? 240 : 320)}
            <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 24 }}>{songInfo(ann ? 44 : 54)}{ann}</div>
          </div>
        </div>
      );
    }
    body = <>{body}{stripEl}</>;
  }

  const showNp = (screen === "przed" && cfg.przed.pokaz.muzyka) || (screen === "przerwa" && cfg.przerwa.pokaz.muzyka);
  const breakQr = screen === "przerwa" && cfg.przerwa.pokaz.qr ? (cfg.koniec.kody || []).filter((x) => x?.url).slice(0, MAX_KODY) : [];
  const alertText = live.alert?.on ? String(live.alert.text || "").trim() : "";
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
            {breakQr.length > 0 ? (
              <div style={{ display: "flex", alignItems: "flex-start", gap: 26 }}>
                {breakQr.map((q, i) => (
                  <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, width: 190 }}>
                    <Qr url={q.url} size={118} color="#F5EFE1" />
                    <div style={{ fontFamily: SANS, fontSize: 16, color: th.text, textAlign: "center", lineHeight: 1.25, ...clamp2 }}>{q.opis}</div>
                  </div>
                ))}
              </div>
            ) : (screen === "przerwa" || cfg.przed.pokaz.adres) && <div style={{ fontFamily: SANS, fontSize: 20, letterSpacing: "0.42em", color: th.muted }}>{w.adres}</div>}
          </div>
        )}
        {live.blank && <div style={{ position: "absolute", inset: 0, background: "#000", transition: "opacity .6s" }} />}
        {/* Komunikat awaryjny (3.12.2026): nad każdym ekranem, także nad wygaszonym — na wygaszonym na środku. */}
        {alertText && (live.blank ? (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: "0 200px", textAlign: "center" }}>
            <div style={{ fontFamily: SERIF, fontSize: 64 * k, lineHeight: 1.25, color: "#F5EFE1", textWrap: "balance" }}>{alertText}</div>
          </div>
        ) : (
          <div role="status" style={{ position: "absolute", left: 0, right: 0, top: 0, padding: "30px 160px", background: "rgba(92,26,27,.94)", borderBottom: `2px solid ${th.accent}`, textAlign: "center", fontFamily: SERIF, fontSize: 46 * k, lineHeight: 1.25, color: "#F5EFE1", boxShadow: "0 20px 60px rgba(0,0,0,.5)", ...clamp2 }}>{alertText}</div>
        ))}
        {live.proba?.r0 && (
          <div style={{ position: "absolute", left: 24, bottom: 20, padding: "6px 14px", border: `1px solid ${th.accent}`, borderRadius: 999, fontFamily: SANS, fontSize: 16, letterSpacing: "0.2em", color: th.accent, background: "rgba(10,10,10,.7)" }}>PRÓBA ×{PROBA_X}</div>
        )}
      </div>
    </Fit>
  );
}
