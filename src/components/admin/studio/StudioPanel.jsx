import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import {
  Maximize2, MonitorPlay, Save, Play, Pause, SkipBack, SkipForward, Square, Volume2, VolumeX, RotateCcw, Copy, Trash2, Loader2, EyeOff, Eye, FolderOpen,
} from "lucide-react";
import StudioStage from "./StudioStage";
import StudioMusicPicker from "./StudioMusicPicker";
import useStudioLibrary from "./useStudioLibrary";
import {
  SCREENS, QUICK_MIN, THEMES, SOCIAL, MAX_KODY, MAX_OGLOSZENIA, DRAFT_KEY, LIVE_KEY, readJSON, writeJSON, openChannel, mergeConfig, defaultConfig, defaultLive,
  eventTarget, remainingMs, clock, queueFor, clockNow, PROBA_X,
} from "./studioCore";

// Gotowe komunikaty awaryjne — jednym kliknięciem na ekran.
const ALERT_PRESETS = ["Za chwilę wracamy — sprawdzamy dźwięk", "Problem techniczny — zostań z nami"];

// Studio spotkań (2.12.2026) — panel = pilot. Edycja trzech ekranów, podgląd 16:9 na żywo, sterowanie licznikiem i muzyką.
// Ekran prezentacyjny (/admin/studio/ekran) otwiera się w osobnym oknie i tylko on odtwarza dźwięk.
const inp = "w-full bg-transparent border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const lbl = "block text-[11px] text-foreground/55 space-y-1";
const card = "border hairline p-4 space-y-3";
const btn = "inline-flex items-center justify-center gap-2 min-h-10 px-3 text-xs border hairline hover:border-[#C9A24A]/70 transition-colors disabled:opacity-40";
const toWarsaw = (iso) => {
  const d = new Date(iso);
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  const [data, godz] = p.split(" ");
  return { data, godzina: godz };
};
const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, "0")}`;

// Lista pozycji (kody QR, ogłoszenia): edycja w miejscu, przesuwanie, usuwanie, limit.
function ListEditor({ title, items, max, empty, onChange, render, addLabel }) {
  const set = (i, patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i, d) => { const l = [...items]; [l[i], l[i + d]] = [l[i + d], l[i]]; onChange(l); };
  return (
    <div className="space-y-2">
      <p className="text-[11px] text-foreground/55">{title}</p>
      {items.map((it, i) => (
        <div key={i} className="space-y-2 border hairline p-2">
          {render(it, (p) => set(i, p))}
          <div className="flex justify-end gap-3 text-[11px] text-foreground/50">
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="hover:text-[#C9A24A] disabled:opacity-30">Wyżej</button>
            <button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="hover:text-[#C9A24A] disabled:opacity-30">Niżej</button>
            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="hover:text-red-400">Usuń</button>
          </div>
        </div>
      ))}
      {items.length < max && <button type="button" onClick={() => onChange([...items, { ...empty }])} className={`${btn} w-full`}>+ {addLabel}</button>}
    </div>
  );
}

// Ankieta jako kod QR (3.12.2026): wybór aktywnej ankiety → kod z podpisem „Ankieta · około 2 minut”.
function AddSurvey({ kody, onAdd }) {
  const [list, setList] = useState(null);
  const load = () => base44.functions.invoke("ankiety", { action: "list" })
    .then((r) => setList((r.data?.items || []).filter((x) => x.status === "aktywna")))
    .catch(() => setList([]));
  if (kody.length >= MAX_KODY) return null;
  if (!list) return <button type="button" onClick={load} className={`${btn} w-full`}>+ Dodaj ankietę</button>;
  if (!list.length) return <p className="text-[11px] text-foreground/50">Brak aktywnych ankiet — utwórz ją w panelu „Ankiety”.</p>;
  return (
    <select className={`${inp} bg-[#0A0A0B]`} value="" aria-label="Wybierz ankietę" onChange={(e) => {
      const a = list.find((x) => x.id === e.target.value);
      if (a) { onAdd({ url: `https://exmortis.pl/ankieta/${a.slug}`, opis: a.kod ? "Ankieta · 2 minuty · kod 15 zł" : "Ankieta · około 2 minut" }); setList(null); }
    }}>
      <option value="">Wybierz aktywną ankietę…</option>
      {list.map((a) => <option key={a.id} value={a.id}>{a.tytul}{a.ev_title ? ` — ${a.ev_title}` : ""}</option>)}
    </select>
  );
}

function Field({ label, children }) { return <label className={lbl}><span>{label}</span>{children}</label>; }
function Toggle({ label, value, onChange }) {
  return <label className="flex items-center gap-2 text-xs text-foreground/70"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="accent-[#C9A24A]" />{label}</label>;
}

export default function StudioPanel() {
  const lib = useStudioLibrary();
  const [cfg, setCfg] = useState(() => mergeConfig(readJSON(DRAFT_KEY)));
  const [live, setLive] = useState(() => readJSON(LIVE_KEY) || defaultLive(mergeConfig(readJSON(DRAFT_KEY))));
  const [tab, setTab] = useState("przed");
  const [now, setNow] = useState(Date.now());
  const [screenSt, setScreenSt] = useState(null); // ostatni stan z ekranu
  const [cfgId, setCfgId] = useState(() => readJSON("exm_studio_cfg_id") || "");
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [events, setEvents] = useState([]);
  const [showLib, setShowLib] = useState(false);
  const ch = useRef(null);
  const previewRef = useRef(null);
  const state = useRef({ cfg, live });
  state.current = { cfg, live };

  // Kanał do ekranu: wysyłamy pełny stan; ekran odsyła status (co gra) i skróty klawiszowe.
  useEffect(() => {
    ch.current = openChannel((m) => {
      if (m?.type === "status") setScreenSt({ ...m, seen: Date.now() });
      if (m?.type === "hello") ch.current?.post({ type: "sync", cfg: state.current.cfg, live: state.current.live });
      if (m?.type === "key" && m.patch) setLive((l) => ({ ...l, ...m.patch }));
    });
    ch.current.post({ type: "ping" });
    return () => ch.current?.close();
  }, []);
  useEffect(() => {
    writeJSON(DRAFT_KEY, cfg); writeJSON(LIVE_KEY, live);
    ch.current?.post({ type: "sync", cfg, live });
  }, [cfg, live]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);

  // Spotkania z panelu — nazwa, podtytuł, data i godzina jednym wyborem.
  useEffect(() => {
    base44.functions.invoke("eventsPublic", { action: "list" })
      .then((r) => setEvents((r.data?.upcoming || r.data?.events || []).filter((e) => e.start_datetime)))
      .catch(() => setEvents([]));
  }, []);
  const loadSaved = useCallback(() => {
    base44.functions.invoke("studioAdmin", { action: "list" }).then((r) => setSaved(r.data?.items || [])).catch(() => setSaved([]));
  }, []);
  useEffect(() => { loadSaved(); }, [loadSaved]);

  const setW = (patch) => setCfg((c) => ({ ...c, wydarzenie: { ...c.wydarzenie, ...patch } }));
  const setS = (stage, patch) => setCfg((c) => ({ ...c, [stage]: { ...c[stage], ...patch } }));
  const setPokaz = (stage, key, v) => setCfg((c) => ({ ...c, [stage]: { ...c[stage], pokaz: { ...c[stage].pokaz, [key]: v } } }));
  const setLook = (patch) => setCfg((c) => ({ ...c, wyglad: { ...c.wyglad, ...patch } }));
  const setMusic = (stage, v) => setCfg((c) => ({ ...c, muzyka: { ...c.muzyka, [stage]: v } }));

  // Zmiana daty/godziny → licznik „przed” celuje w nową godzinę (o ile nie jest zatrzymany ręcznie).
  const tgt = eventTarget(cfg.wydarzenie);
  useEffect(() => {
    setLive((l) => (l.timers?.przed?.paused != null || l.timers?.przed?.manual ? l : { ...l, timers: { ...l.timers, przed: { target: tgt, paused: null, manual: false } } }));
  }, [tgt]);

  const cmd = (name, extra = {}) => setLive((l) => ({ ...l, cmd: { name, id: Date.now() + Math.random(), ...extra } }));
  const goScreen = (screen) => setLive((l) => {
    const timers = { ...l.timers };
    if (screen === "przed" && timers.przed?.target == null && timers.przed?.paused == null) timers.przed = { target: tgt, paused: null };
    return { ...l, screen, blank: false, timers, seq: (l.seq || 0) + 1 };
  });
  const cur = live.screen === "przerwa" ? "przerwa" : "przed";
  // n — zegar liczników (w próbie generalnej biegnie ×10, poza próbą = Date.now()).
  const setTimer = (fn) => setLive((l) => ({ ...l, timers: { ...l.timers, [cur]: fn(l.timers?.[cur] || {}, clockNow(l)) } }));
  const tStart = () => setTimer((t, n) => (t.paused != null ? { ...t, target: n + t.paused, paused: null } : t.target == null && cur === "przed" ? { ...t, target: tgt } : t));
  const tPause = () => setTimer((t, n) => (t.paused != null ? t : { ...t, paused: remainingMs(t, n) ?? 0, target: null }));
  const tReset = () => setTimer((t) => (cur === "przed" ? { target: tgt, paused: null, manual: false } : { ...t, target: null, paused: t.duration || cfg.przerwa.minuty * 60000 }));
  const tAdd = (d) => setTimer((t, n) => (t.paused != null ? { ...t, paused: Math.max(0, t.paused + d) } : t.target != null ? { ...t, target: Math.max(n, t.target + d) } : t));
  const tEnd = () => setTimer((t, n) => ({ ...t, target: n, paused: null }));
  // Odliczanie do startu (3.12.2026): do godziny spotkania albo ręcznie — „za N minut” lub „do godziny HH:MM”.
  const [manMin, setManMin] = useState(10);
  const [manAt, setManAt] = useState("");
  const setPrzed = (fn) => setLive((l) => ({ ...l, timers: { ...l.timers, przed: fn(clockNow(l)) } }));
  const przedIn = (min) => { const d = Math.max(1, Math.min(600, Number(min) || 0)) * 60000; setPrzed((n) => ({ target: n + d, paused: null, manual: true, duration: d })); };
  const przedAt = (hhmm) => {
    const [hh, mm] = String(hhmm || "").split(":").map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return;
    let t = eventTarget({ data: new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date()), godzina: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` });
    if (t != null && t <= Date.now()) t += 86400000; // godzina już minęła — jutro
    if (t != null) setPrzed((n) => ({ target: t, paused: null, manual: true, duration: Math.max(60000, t - n) }));
  };
  const przedEvent = () => setPrzed(() => ({ target: tgt, paused: null, manual: false }));
  const pt = live.timers?.przed;
  const przedInfo = live.proba?.r0 ? `próba ×${PROBA_X} — 10 minut odliczania mija w minutę` : pt?.paused != null ? "zatrzymane" : pt?.manual && pt.target
    ? `ręcznie — koniec o ${new Date(pt.target).toLocaleTimeString("pl-PL", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" })}`
    : `do godziny spotkania (${cfg.wydarzenie.godzina || "—"})`;

  const breakFor = (min) => setLive((l) => ({
    ...l, screen: "przerwa", blank: false, seq: (l.seq || 0) + 1,
    timers: { ...l.timers, przerwa: { duration: min * 60000, target: clockNow(l) + min * 60000, paused: null } },
  }));

  // Próba generalna (3.12.2026): liczniki ×10 — start za 10 minut mija w minutę. Wyłączenie przywraca liczniki na żywo.
  const probaOn = !!live.proba?.r0;
  const toggleProba = () => setLive((l) => {
    const p = (Number(cfg.przerwa.minuty) || 10) * 60000;
    const przerwa = { target: null, paused: p, duration: p };
    if (l.proba?.r0) {
      const { proba: _proba, ...rest } = l;
      return { ...rest, timers: { przed: { target: tgt, paused: null, manual: false }, przerwa } };
    }
    const r0 = Date.now();
    return { ...l, proba: { r0 }, screen: "przed", blank: false, seq: (l.seq || 0) + 1, timers: { przed: { target: r0 + 600000, paused: null, manual: true, duration: 600000 }, przerwa } };
  });

  // Komunikat awaryjny — pasek nad każdym ekranem (na wygaszonym: na środku).
  const [alertDraft, setAlertDraft] = useState(() => live.alert?.text || "");
  const alertOn = !!(live.alert?.on && String(live.alert.text || "").trim());
  const showAlert = (text) => { const t = String(text || "").trim(); if (!t) return; setAlertDraft(t); setLive((l) => ({ ...l, alert: { on: true, text: t } })); };
  const hideAlert = () => setLive((l) => ({ ...l, alert: { ...(l.alert || {}), on: false } }));

  const connected = screenSt && now - screenSt.seen < 2500;
  const st = connected ? screenSt.status : null;
  const previewTrack = (connected && live.screen === tab && st?.track) || queueFor(cfg.muzyka[tab], lib)[0] || null;
  const previewLive = { ...live, screen: tab, blank: false };
  const clk = clockNow(live, now);
  const curMs = remainingMs(live.timers?.[cur], clk);

  const openScreen = () => {
    const w = window.open("/admin/studio/ekran", "exm-studio-ekran", "popup=yes,width=1280,height=720");
    if (!w) setMsg("Przeglądarka zablokowała nowe okno — zezwól na wyskakujące okna dla exmortis.pl.");
  };
  const fullPreview = () => previewRef.current?.requestFullscreen?.().catch(() => {});

  const save = async (asNew = false) => {
    setBusy("save"); setMsg("");
    try {
      const r = await base44.functions.invoke("studioAdmin", { action: "save", id: asNew ? "" : cfgId, nazwa: cfg.nazwa, dane: cfg });
      setCfgId(r.data.id); writeJSON("exm_studio_cfg_id", r.data.id);
      setMsg("Zapisano konfigurację."); loadSaved();
    } catch (e) { setMsg(e?.response?.data?.error || "Nie udało się zapisać."); }
    setBusy("");
  };
  const loadCfg = (it) => {
    const c = mergeConfig(it.dane);
    setCfg(c); setCfgId(it.id); writeJSON("exm_studio_cfg_id", it.id);
    setLive((l) => ({ ...l, timers: { ...l.timers, przed: { target: eventTarget(c.wydarzenie), paused: null } } }));
    setShowLib(false); setMsg(`Wczytano: ${it.nazwa}`);
  };
  const dup = async (it) => { await base44.functions.invoke("studioAdmin", { action: "duplicate", id: it.id }).catch(() => {}); loadSaved(); };
  const del = async (it) => {
    if (!(await confirmDialog(`Usunąć konfigurację „${it.nazwa}”? Tej operacji nie można cofnąć.`, "Usuń"))) return;
    await base44.functions.invoke("studioAdmin", { action: "delete", id: it.id }).catch(() => {});
    if (it.id === cfgId) { setCfgId(""); writeJSON("exm_studio_cfg_id", ""); }
    loadSaved();
  };
  const upImg = async (file, key) => {
    setBusy(key);
    try { const { file_url } = await base44.integrations.Core.UploadPublicFile({ file }); setLook({ [key]: file_url }); } catch { setMsg("Nie udało się wgrać obrazu."); }
    setBusy("");
  };

  const audioSongs = useMemo(() => (lib?.songs || []).filter((s) => /^https?:\/\//i.test(String(s.audio_url || ""))), [lib]);

  // Skróty klawiszowe panelu (3.12.2026) — nie działają w czasie pisania w polach.
  const keys = useRef({});
  keys.current = { goScreen, cmd, playing: !!st?.playing };
  useEffect(() => {
    const onKey = (e) => {
      const el = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName || "")) return;
      const k = e.key.toLowerCase(), K = keys.current;
      if (k === "1" || k === "2" || k === "3") { e.preventDefault(); K.goScreen(SCREENS[Number(k) - 1].key); }
      else if (k === "b") setLive((l) => ({ ...l, blank: !l.blank }));
      else if (k === "m") setLive((l) => ({ ...l, muted: !l.muted }));
      else if (k === " ") { e.preventDefault(); K.cmd(K.playing ? "pause" : "play"); }
      else if (k === "s") K.cmd("stop");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Po czasie (tylko w panelu): ile minęło od końca odliczania do startu.
  const curT = live.timers?.[cur];
  const overMs = curT?.paused == null && curT?.target != null && clk > curT.target ? clk - curT.target : 0;

  // Gotowość przed spotkaniem — szybka kontrola, zanim udostępnisz ekran w Zoomie.
  const httpsOk = (u) => /^https:\/\/[^\s]+\.[^\s]+/i.test(String(u || "").trim());
  const qrBad = (cfg.koniec.kody || []).filter((x) => x.url && !httpsOk(x.url)).length + (cfg.koniec.social || []).filter((x) => x.url && !httpsOk(x.url)).length;
  const stageMusic = (k) => cfg.muzyka[k]?.tryb === "brak" || queueFor(cfg.muzyka[k], lib).length > 0;
  const checks = [
    [connected, connected ? "Ekran otwarty" : "Otwórz ekran"],
    [connected && screenSt.unlocked, connected && screenSt.unlocked ? "Dźwięk ekranu włączony" : "Kliknij w oknie ekranu"],
    [!live.muted && (live.volume ?? 0.8) > 0, live.muted ? "Wyciszone" : (live.volume ?? 0.8) > 0 ? "Głośność ustawiona" : "Głośność 0"],
    [SCREENS.every((x) => stageMusic(x.key)), SCREENS.every((x) => stageMusic(x.key)) ? "Muzyka wybrana" : `Brak muzyki: ${SCREENS.filter((x) => !stageMusic(x.key)).map((x) => x.label).join(", ")}`],
    [(live.timers?.przed?.target || 0) > clk || live.timers?.przed?.paused != null, (live.timers?.przed?.target || 0) > clk ? "Odliczanie do startu trwa" : "Odliczanie do startu nie biegnie"],
    [!qrBad, qrBad ? `Popraw adresy QR (${qrBad})` : "Kody QR poprawne"],
    ...(probaOn ? [[false, `Trwa próba ×${PROBA_X} — zakończ ją przed spotkaniem`]] : []),
    ...(alertOn ? [[false, "Komunikat awaryjny na ekranie"]] : []),
  ];
  const c = cfg[tab];

  return (
    <div className="space-y-5">
      {/* Górny pasek */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="technical text-[10px] gold-text">STUDIO SPOTKAŃ</p>
          <p className="text-lg truncate">{cfg.wydarzenie.tytul || "Bez nazwy"} <span className="text-foreground/40 text-sm">· {cfg.nazwa}</span></p>
        </div>
        {probaOn && <span className="text-xs px-2 py-1 border rounded-full border-amber-500/70 text-amber-300 font-mono">PRÓBA ×{PROBA_X}</span>}
        <button type="button" onClick={toggleProba} className={`${btn} ${probaOn ? "!border-amber-500/70 text-amber-300" : ""}`}
          title="Liczniki biegną 10× szybciej: start za 10 minut mija w minutę, z muzyką, wyciszaniem i gongiem.">
          {probaOn ? "Zakończ próbę" : "Próba generalna"}
        </button>
        <span className={`text-xs px-2 py-1 border rounded-full ${connected ? (screenSt.unlocked ? "border-emerald-600/60 text-emerald-400" : "border-amber-600/60 text-amber-400") : "hairline text-foreground/40"}`}>
          {connected ? (screenSt.unlocked ? "Ekran uruchomiony" : "Ekran otwarty — kliknij „Uruchom ekran”") : "Ekran zamknięty"}
        </span>
        <button type="button" onClick={() => setShowLib((v) => !v)} className={btn}><FolderOpen className="h-4 w-4" /> Konfiguracje</button>
        <button type="button" onClick={() => save(false)} disabled={busy === "save"} className={btn}>{busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Zapisz</button>
        <button type="button" onClick={openScreen} className="btn-relic !min-h-10 !py-2 text-[11px]"><MonitorPlay className="h-4 w-4" /> Otwórz ekran</button>
        <button type="button" onClick={fullPreview} className={btn} title="Podgląd na pełnym ekranie"><Maximize2 className="h-4 w-4" /> Pełny ekran</button>
      </div>
      {msg && <p className="text-xs text-foreground/60">{msg}</p>}
      <div className="flex flex-wrap items-center gap-2" aria-label="Gotowość do spotkania">
        <span className="technical text-[10px] text-foreground/45 mr-1">GOTOWOŚĆ</span>
        {checks.map(([ok, label]) => (
          <span key={label} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${ok ? "border-emerald-700/50 text-emerald-300" : "border-amber-600/60 text-amber-300"}`}>
            <span aria-hidden="true">{ok ? "✓" : "!"}</span>{label}
          </span>
        ))}
      </div>

      {showLib && (
        <div className={card}>
          <div className="flex flex-wrap items-center gap-3">
            <p className="technical text-[10px] gold-text flex-1">ZAPISANE KONFIGURACJE</p>
            <button type="button" className={btn} onClick={() => save(true)}><Save className="h-4 w-4" /> Zapisz jako nową</button>
            <button type="button" className={btn} disabled={!saved?.length} onClick={() => saved?.[0] && loadCfg(saved[0])}><RotateCcw className="h-4 w-4" /> Przywróć ostatnią</button>
            <button type="button" className={btn} onClick={() => { setCfg(defaultConfig()); setCfgId(""); writeJSON("exm_studio_cfg_id", ""); }}>Nowa</button>
          </div>
          {!saved && <p className="text-xs text-foreground/50">Wczytuję…</p>}
          {saved?.length === 0 && <p className="text-xs text-foreground/50">Brak zapisanych konfiguracji.</p>}
          <div className="divide-y divide-[#2A2A2C]">
            {(saved || []).map((it) => (
              <div key={it.id} className="flex items-center gap-3 py-2 text-sm">
                <button type="button" onClick={() => loadCfg(it)} className={`min-w-0 flex-1 text-left truncate hover:text-[#C9A24A] ${it.id === cfgId ? "text-[#C9A24A]" : ""}`}>
                  {it.nazwa} <span className="text-foreground/40 text-xs">· {it.dane?.wydarzenie?.tytul} {it.dane?.wydarzenie?.data}</span>
                </button>
                <span className="text-[11px] text-foreground/40 hidden sm:inline">{new Date(it.updated_at).toLocaleString("pl-PL")}</span>
                <button type="button" onClick={() => dup(it)} title="Powiel" className="text-foreground/50 hover:text-[#C9A24A]"><Copy className="h-4 w-4" /></button>
                <button type="button" onClick={() => del(it)} title="Usuń" className="text-foreground/50 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Zakładki edycji */}
      <div className="flex flex-wrap gap-1 border-b hairline">
        {SCREENS.map((s) => (
          <button key={s.key} type="button" onClick={() => setTab(s.key)}
            className={`px-4 py-2.5 text-xs technical tracking-[0.18em] border-b-2 -mb-px ${tab === s.key ? "border-[#C9A24A] text-[#C9A24A]" : "border-transparent text-foreground/55 hover:text-foreground"}`}>
            {s.label.toUpperCase()}{live.screen === s.key && !live.blank ? " · NA EKRANIE" : ""}
          </button>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Podgląd 16:9 */}
        <div className="min-w-0 space-y-2">
          <div ref={previewRef} className="aspect-video w-full bg-black border hairline">
            <StudioStage cfg={cfg} live={previewLive} now={clk} track={previewTrack}
              pos={connected && live.screen === tab ? st?.pos || 0 : 0} dur={connected && live.screen === tab ? st?.dur || 0 : 0}
              lyricsOf={(t) => lib?.songs?.find((x) => x.id === t?.id)?.tekst || ""} />
          </div>
          <p className="text-[11px] text-foreground/45">Podgląd zakładki „{SCREENS.find((s) => s.key === tab)?.label}”. Na ekranie: {live.blank ? "wygaszony" : SCREENS.find((s) => s.key === live.screen)?.label}.</p>
        </div>

        {/* Edycja */}
        <div className="space-y-4 xl:max-h-[calc(100vh-260px)] xl:overflow-y-auto xl:pr-1">
          <div className={card}>
            <p className="technical text-[10px] gold-text">SPOTKANIE (WSPÓLNE DLA EKRANÓW)</p>
            {events.length > 0 && (
              <select className={`${inp} bg-[#0A0A0B]`} value="" onChange={(e) => {
                const ev = events.find((x) => String(x.id) === e.target.value);
                if (ev) { const t = toWarsaw(ev.start_datetime); setW({ tytul: ev.title, podtytul: ev.subtitle || "", ...t }); }
              }}>
                <option value="">Wypełnij ze spotkania z panelu…</option>
                {events.map((e) => <option key={e.id} value={e.id}>{e.title} — {new Date(e.start_datetime).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</option>)}
              </select>
            )}
            <Field label="Nazwa spotkania"><input className={inp} value={cfg.wydarzenie.tytul} maxLength={120} onChange={(e) => setW({ tytul: e.target.value })} /></Field>
            <Field label="Podtytuł"><input className={inp} value={cfg.wydarzenie.podtytul} maxLength={160} onChange={(e) => setW({ podtytul: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Data"><input type="date" className={inp} value={cfg.wydarzenie.data} onChange={(e) => setW({ data: e.target.value })} /></Field>
              <Field label="Godzina"><input type="time" className={inp} value={cfg.wydarzenie.godzina} onChange={(e) => setW({ godzina: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prowadzący"><input className={inp} value={cfg.wydarzenie.prowadzacy} onChange={(e) => setW({ prowadzacy: e.target.value })} /></Field>
              <Field label="Adres strony"><input className={inp} value={cfg.wydarzenie.adres} onChange={(e) => setW({ adres: e.target.value })} /></Field>
            </div>
            <Field label="Nazwa konfiguracji (biblioteka)"><input className={inp} value={cfg.nazwa} maxLength={120} onChange={(e) => setCfg((x) => ({ ...x, nazwa: e.target.value }))} /></Field>
          </div>

          <div className={card}>
            <p className="technical text-[10px] gold-text">TREŚĆ EKRANU</p>
            {tab === "przed" && (<>
              <Field label="Komunikat nad licznikiem"><input className={inp} value={c.komunikat} onChange={(e) => setS("przed", { komunikat: e.target.value })} /></Field>
              <Field label="Po zakończeniu odliczania"><input className={inp} value={c.po} onChange={(e) => setS("przed", { po: e.target.value })} /></Field>
              <Field label="Cytat"><input className={inp} value={c.cytat} onChange={(e) => setS("przed", { cytat: e.target.value })} /></Field>
              <Field label="Tekst powitalny"><input className={inp} value={c.tekst} onChange={(e) => setS("przed", { tekst: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-2">
                {[["podtytul", "Podtytuł"], ["data", "Data i godzina"], ["prowadzacy", "Prowadzący"], ["cytat", "Cytat"], ["tekst", "Tekst powitalny"], ["pasek", "Pasek postępu"], ["muzyka", "Teraz gra"], ["adres", "Adres strony"]]
                  .map(([k, l]) => <Toggle key={k} label={l} value={c.pokaz[k]} onChange={(v) => setPokaz("przed", k, v)} />)}
              </div>
            </>)}
            {tab === "przerwa" && (<>
              <Field label="Tytuł przerwy"><input className={inp} value={c.tytul} onChange={(e) => setS("przerwa", { tytul: e.target.value })} /></Field>
              <Field label="Komunikat nad licznikiem"><input className={inp} value={c.komunikat} onChange={(e) => setS("przerwa", { komunikat: e.target.value })} /></Field>
              <Field label="Po zakończeniu przerwy"><input className={inp} value={c.po} onChange={(e) => setS("przerwa", { po: e.target.value })} /></Field>
              <Field label="Tekst"><input className={inp} value={c.tekst} onChange={(e) => setS("przerwa", { tekst: e.target.value })} /></Field>
              <Field label="Domyślna długość (min)"><input type="number" min={1} max={120} className={inp} value={c.minuty} onChange={(e) => setS("przerwa", { minuty: Math.max(1, Math.min(120, Number(e.target.value) || 10)) })} /></Field>
              <div className="grid grid-cols-2 gap-2">
                {[["nazwa", "Nazwa spotkania"], ["tekst", "Tekst"], ["pasek", "Pasek postępu"], ["muzyka", "Teraz gra"], ["ogloszenia", "Ogłoszenia"], ["qr", "Kody QR"]]
                  .map(([k, l]) => <Toggle key={k} label={l} value={c.pokaz[k]} onChange={(v) => setPokaz("przerwa", k, v)} />)}
              </div>
              <p className="text-[11px] text-foreground/50">
                Ogłoszenia i kody QR są wspólne z ekranem końcowym — edycja w zakładce{" "}
                <button type="button" onClick={() => setTab("koniec")} className="underline hover:text-[#C9A24A]">Zakończenie</button>.
                {c.pokaz.ogloszenia && c.tekst ? " Przy ogłoszeniach tekst przerwy jest ukryty." : ""}
              </p>
            </>)}
            {tab === "koniec" && (<>
              <Field label="Nagłówek"><input className={inp} value={c.naglowek} onChange={(e) => setS("koniec", { naglowek: e.target.value })} /></Field>
              <Field label="Tekst podziękowania"><textarea rows={3} className={inp} value={c.tekst} onChange={(e) => setS("koniec", { tekst: e.target.value })} /></Field>
              <div className="grid grid-cols-3 gap-2">
                {[["kinowy", "Kinowy"], ["centralny", "Centralny"], ["napisy", "Napisy końcowe"]].map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setS("koniec", { uklad: k })} className={`${btn} ${c.uklad === k ? "!border-[#C9A24A] text-[#C9A24A]" : ""}`}>{l}</button>
                ))}
              </div>
              {c.uklad === "napisy" && <p className="text-[11px] text-foreground/50">Tekst grającego utworu przesuwa się jak napisy końcowe, w tempie utworu. Utwór bez tekstu pokaże układ kinowy.</p>}

              <ListEditor title={`Kody QR (do ${MAX_KODY})`} items={c.kody || []} max={MAX_KODY} empty={{ url: "", opis: "" }}
                onChange={(kody) => setS("koniec", { kody })} addLabel="Dodaj kod QR"
                render={(it, set) => (<>
                  <input className={inp} value={it.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://exmortis.pl/…" aria-label="Adres kodu QR" />
                  {it.url && !/^https:\/\/[^\s]+\.[^\s]+/i.test(it.url.trim()) && <p className="text-[11px] text-amber-300">Adres powinien zaczynać się od https:// — inaczej telefon może go nie otworzyć.</p>}
                  <input className={inp} value={it.opis} maxLength={60} onChange={(e) => set({ opis: e.target.value })} placeholder="Podpis, np. Następne spotkanie" aria-label="Podpis kodu QR" />
                </>)} />
              <AddSurvey kody={c.kody || []} onAdd={(k) => setS("koniec", { kody: [...(c.kody || []), k].slice(0, MAX_KODY) })} />

              <ListEditor title={`Ogłoszenia (do ${MAX_OGLOSZENIA})`} items={c.ogloszenia || []} max={MAX_OGLOSZENIA} empty={{ tytul: "", tekst: "" }}
                onChange={(ogloszenia) => setS("koniec", { ogloszenia })} addLabel="Dodaj ogłoszenie"
                render={(it, set) => (<>
                  <input className={inp} value={it.tytul} maxLength={80} onChange={(e) => set({ tytul: e.target.value })} placeholder="Np. Następny Wieczór powrotu — 17 grudnia, 20:00" aria-label="Tytuł ogłoszenia" />
                  <textarea rows={2} className={inp} value={it.tekst} maxLength={180} onChange={(e) => set({ tekst: e.target.value })} placeholder="Krótki opis (opcjonalnie)" aria-label="Treść ogłoszenia" />
                </>)} />

              <div className="space-y-2">
                <p className="text-[11px] text-foreground/55">Media społecznościowe (małe kody QR)</p>
                {SOCIAL.map((sp) => {
                  const on = (c.social || []).find((x) => x.siec === sp.siec);
                  const setSoc = (next) => setS("koniec", { social: SOCIAL.map((x) => (x.siec === sp.siec ? next : (c.social || []).find((y) => y.siec === x.siec))).filter(Boolean) });
                  return (
                    <div key={sp.siec} className="flex items-center gap-2">
                      <label className="flex w-[130px] shrink-0 items-center gap-2 text-xs text-foreground/70">
                        <input type="checkbox" className="accent-[#C9A24A]" checked={!!on} onChange={(e) => setSoc(e.target.checked ? { ...sp, url: on?.url || sp.url } : null)} />{sp.label}
                      </label>
                      {on && <input className={`${inp} !py-1.5 text-xs`} value={on.url} onChange={(e) => setSoc({ ...on, url: e.target.value })} placeholder="Adres profilu" aria-label={`Adres: ${sp.label}`} />}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[["nazwa", "Nazwa spotkania"], ["qr", "Kody QR"], ["ogloszenia", "Ogłoszenia"], ["social", "Media społecznościowe"], ["opis_utworu", "Opis utworu"], ["adres", "Adres strony"]]
                  .map(([k, l]) => <Toggle key={k} label={l} value={c.pokaz[k]} onChange={(v) => setPokaz("koniec", k, v)} />)}
              </div>
            </>)}
          </div>

          <div className={card}>
            <p className="technical text-[10px] gold-text">MUZYKA — {SCREENS.find((s) => s.key === tab)?.label.toUpperCase()}</p>
            <StudioMusicPicker value={cfg.muzyka[tab]} onChange={(v) => setMusic(tab, v)} lib={lib}
              onPlayNow={(s) => { if (live.screen !== tab) goScreen(tab); cmd("song", { song: s }); }} />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Field label="Wejście muzyki (s)"><input type="number" min={0} max={15} className={inp} value={cfg.muzyka.wejscie_s} onChange={(e) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, wejscie_s: Math.max(0, Math.min(15, Number(e.target.value) || 0)) } }))} /></Field>
              <Field label="Wyciszanie przed końcem (s)"><input type="number" min={0} max={60} className={inp} value={cfg.muzyka.wycisz_s} onChange={(e) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, wycisz_s: Math.max(0, Math.min(60, Number(e.target.value) || 0)) } }))} /></Field>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Toggle label="Gong na koniec odliczania (start i powrót z przerwy)" value={cfg.muzyka.gong} onChange={(v) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, gong: v } }))} />
              <button type="button" onClick={() => cmd("gong")} disabled={!connected || !screenSt?.unlocked} className={`${btn} !min-h-8`} title="Gong zabrzmi w oknie ekranu">Sprawdź gong</button>
            </div>
          </div>

          <div className={card}>
            <p className="technical text-[10px] gold-text">WYGLĄD</p>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(THEMES).map(([k, t]) => (
                <button key={k} type="button" onClick={() => setLook({ motyw: k })} className={`text-left border p-2 ${cfg.wyglad.motyw === k ? "border-[#C9A24A]" : "hairline"}`}>
                  <span className="block h-8 rounded-sm mb-1.5" style={{ background: t.bg }} />
                  <span className="text-xs">{t.label}</span><span className="block text-[10px] text-foreground/45">{t.note}</span>
                </button>
              ))}
            </div>
            <Field label="Własne zdjęcie w tle">
              <input type="file" accept="image/*" className="block text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) upImg(f, "tlo"); e.target.value = ""; }} />
            </Field>
            {cfg.wyglad.tlo && <button type="button" className="text-xs text-foreground/50 hover:text-red-400" onClick={() => setLook({ tlo: "" })}>Usuń zdjęcie tła</button>}
            <Field label={`Przyciemnienie tła: ${cfg.wyglad.przyciemnienie}%`}><input type="range" min={0} max={90} value={cfg.wyglad.przyciemnienie} onChange={(e) => setLook({ przyciemnienie: Number(e.target.value) })} className="w-full accent-[#C9A24A]" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Wielkość tekstów">
                <select className={`${inp} bg-[#0A0A0B]`} value={cfg.wyglad.skala_tekstu} onChange={(e) => setLook({ skala_tekstu: Number(e.target.value) })}>
                  <option value={0.9}>Mniejsze</option><option value={1}>Standard</option><option value={1.12}>Większe</option>
                </select>
              </Field>
              <Field label="Wielkość logo">
                <select className={`${inp} bg-[#0A0A0B]`} value={cfg.wyglad.skala_logo} onChange={(e) => setLook({ skala_logo: Number(e.target.value) })}>
                  <option value={0.8}>Mniejsze</option><option value={1}>Standard</option><option value={1.25}>Większe</option>
                </select>
              </Field>
            </div>
            <Field label="Własne logo (opcjonalnie)">
              <input type="file" accept="image/*" className="block text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) upImg(f, "logo"); e.target.value = ""; }} />
            </Field>
            {cfg.wyglad.logo && <button type="button" className="text-xs text-foreground/50 hover:text-red-400" onClick={() => setLook({ logo: "" })}>Przywróć logo EXMORTIS</button>}
            {busy && busy !== "save" && <p className="text-xs text-foreground/50 flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> Wgrywam…</p>}
          </div>
        </div>
      </div>

      {/* Pasek sterowania */}
      <div className="sticky bottom-0 z-20 -mx-1 border hairline bg-[#0C0C0D]/95 backdrop-blur px-3 py-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="technical text-[10px] text-foreground/45 mr-1">EKRAN</span>
          {SCREENS.map((s) => (
            <button key={s.key} type="button" onClick={() => goScreen(s.key)}
              className={`${btn} ${live.screen === s.key && !live.blank ? "!border-[#C9A24A] text-[#C9A24A] bg-[#C9A24A]/10" : ""}`}>{s.label}</button>
          ))}
          <button type="button" onClick={() => setLive((l) => ({ ...l, blank: !l.blank }))} className={`${btn} ${live.blank ? "!border-[#C9A24A] text-[#C9A24A]" : ""}`}>
            {live.blank ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} {live.blank ? "Przywróć" : "Wygaś"}
          </button>
          <span className="mx-2 h-6 w-px bg-[#2A2A2C]" />
          <span className="technical text-[10px] text-foreground/45">PRZERWA</span>
          {QUICK_MIN.map((m) => <button key={m} type="button" onClick={() => breakFor(m)} className={btn}>{m} min</button>)}
          <span className="ml-auto hidden text-[10px] text-foreground/40 xl:inline">Skróty: 1 / 2 / 3 — ekrany · B — wygaś · M — wycisz · Spacja — muzyka · S — stop</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="technical text-[10px] text-foreground/45 mr-1">LICZNIK · {cur === "przed" ? "PRZED" : "PRZERWA"}</span>
          <span className="font-mono text-lg tabular-nums min-w-[96px] text-[#F5EFE1]">{clock(curMs).days ? `${clock(curMs).days} d ` : ""}{clock(curMs).main}</span>
          {overMs > 0 && <span className="text-xs font-mono tabular-nums text-amber-300" title="Widoczne tylko w panelu">po czasie +{clock(overMs).main}</span>}
          <button type="button" onClick={tStart} className={btn}><Play className="h-4 w-4" /> Start</button>
          <button type="button" onClick={tPause} className={btn}><Pause className="h-4 w-4" /> Pauza</button>
          <button type="button" onClick={tReset} className={btn}><RotateCcw className="h-4 w-4" /> Reset</button>
          <button type="button" onClick={tEnd} className={btn}>Zakończ</button>
          {[[-60000, "−1 min"], [-30000, "−30 s"], [30000, "+30 s"], [60000, "+1 min"]].map(([d, l]) => <button key={l} type="button" onClick={() => tAdd(d)} className={btn}>{l}</button>)}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`technical text-[10px] mr-1 ${alertOn ? "text-red-300" : "text-foreground/45"}`}>KOMUNIKAT{alertOn ? " · NA EKRANIE" : ""}</span>
          <input value={alertDraft} maxLength={120} onChange={(e) => setAlertDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") showAlert(alertDraft); }}
            placeholder="Krótki komunikat dla uczestników" aria-label="Treść komunikatu awaryjnego" className={`${inp} !w-auto min-w-[220px] flex-1 max-w-[420px] !py-1.5`} />
          <button type="button" onClick={() => showAlert(alertDraft)} disabled={!alertDraft.trim()} className={`${btn} ${alertOn ? "!border-red-500/70 text-red-300" : ""}`}>Pokaż</button>
          {alertOn && <button type="button" onClick={hideAlert} className={btn}>Ukryj</button>}
          {ALERT_PRESETS.map((p) => <button key={p} type="button" onClick={() => showAlert(p)} className={`${btn} text-foreground/70`}>{p}</button>)}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="technical text-[10px] text-foreground/45 mr-1">START SPOTKANIA</span>
          <span className="text-xs text-foreground/70 mr-1">{przedInfo}</span>
          <button type="button" onClick={przedEvent} className={`${btn} ${!pt?.manual ? "!border-[#C9A24A] text-[#C9A24A]" : ""}`}>Do godziny spotkania</button>
          <span className="text-[11px] text-foreground/45 ml-1">Ręcznie za:</span>
          {[5, 10, 15].map((m) => <button key={m} type="button" onClick={() => przedIn(m)} className={btn}>{m} min</button>)}
          <input type="number" min={1} max={600} value={manMin} onChange={(e) => setManMin(e.target.value)} className={`${inp} !w-20 !py-1.5`} aria-label="Minuty do startu" />
          <button type="button" onClick={() => przedIn(manMin)} className={btn}>Ustaw min</button>
          <span className="text-[11px] text-foreground/45 ml-1">albo do godz.</span>
          <input type="time" value={manAt} onChange={(e) => setManAt(e.target.value)} className={`${inp} !w-28 !py-1.5`} aria-label="Godzina startu" />
          <button type="button" onClick={() => przedAt(manAt)} disabled={!manAt} className={btn}>Ustaw godzinę</button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {st?.track?.okladka ? <img src={st.track.okladka} alt="" className="h-10 w-10 object-cover rounded" /> : <span className="h-10 w-10 rounded border hairline" />}
          <div className="min-w-0 w-[200px]">
            <p className="text-sm truncate">{st?.track?.tytul || (connected ? "Cisza" : "Ekran zamknięty — muzyka gra tylko w oknie ekranu")}</p>
            <p className="text-[11px] text-foreground/45 tabular-nums">{st?.track ? `${mmss(st.pos)} / ${mmss(st.dur)} · ${st.index + 1}/${st.count}` : ""}</p>
          </div>
          <div className="hidden md:block h-1 w-40 bg-white/10 rounded overflow-hidden"><div className="h-full bg-[#C9A24A]" style={{ width: `${st?.dur ? Math.min(100, (st.pos / st.dur) * 100) : 0}%` }} /></div>
          <button type="button" onClick={() => cmd("prev")} disabled={!connected} className={btn} aria-label="Poprzedni"><SkipBack className="h-4 w-4" /></button>
          {st?.playing
            ? <button type="button" onClick={() => cmd("pause")} disabled={!connected} className={btn} aria-label="Pauza"><Pause className="h-4 w-4" /></button>
            : <button type="button" onClick={() => cmd("play")} disabled={!connected} className={btn} aria-label="Odtwórz"><Play className="h-4 w-4" /></button>}
          <button type="button" onClick={() => cmd("next")} disabled={!connected} className={btn} aria-label="Następny"><SkipForward className="h-4 w-4" /></button>
          <button type="button" onClick={() => cmd("stop")} disabled={!connected} className={`${btn} !border-[#5C1A1B] hover:!border-red-500`}><Square className="h-4 w-4" /> Stop muzyki</button>
          <button type="button" onClick={() => setLive((l) => ({ ...l, muted: !l.muted }))} className={`${btn} ${live.muted ? "!border-[#C9A24A] text-[#C9A24A]" : ""}`} aria-label={live.muted ? "Przywróć dźwięk" : "Wycisz"}>
            {live.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input type="range" min={0} max={100} value={Math.round((live.volume ?? 0.8) * 100)} onChange={(e) => setLive((l) => ({ ...l, volume: Number(e.target.value) / 100 }))} className="w-28 accent-[#C9A24A]" aria-label="Głośność" />
          <select value="" disabled={!connected} onChange={(e) => { const s = audioSongs.find((x) => x.id === e.target.value); if (s) cmd("song", { song: s }); }} className={`${inp} bg-[#0A0A0B] !w-auto max-w-[220px]`}>
            <option value="">Zmień utwór…</option>
            {audioSongs.map((s) => <option key={s.id} value={s.id}>{s.tytul}</option>)}
          </select>
        </div>
      </div>
    </div>
  );
}
