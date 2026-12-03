import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import useStudioLibrary from "./useStudioLibrary";
import useStudioAudio from "./useStudioAudio";
import StudioPrep from "./StudioPrep";
import StudioLive from "./StudioLive";
import { StudioCtx } from "./studioCtx";
import { useProbaReport, useHistory } from "./useStudioJournal";
import useStudioPilot from "./useStudioPilot";
import {
  SCREENS, DRAFT_KEY, LIVE_KEY, readJSON, writeJSON, openChannel, mergeConfig, defaultConfig, defaultLive,
  eventTarget, remainingMs, clockNow, przedTimer, atWarsaw,
} from "./studioCore";

// Studio spotkań 2.0 (3.12.2026): dwa tryby — Przygotowanie (treść, odliczanie, muzyka, szablony) i Na żywo
// (kafle etapów, odliczanie „koniec o”, muzyka). Dźwięk gra w oknie ekranu po jego kliknięciu, a do tego czasu
// (albo gdy okno jest zamknięte) w panelu — muzyka przechodzi między nimi bez zaczynania utworu od nowa.
const MODE_KEY = "exm_studio_mode_v2";
const CFG_ID_KEY = "exm_studio_cfg_id";

export default function StudioPanel() {
  const lib = useStudioLibrary();
  const [cfg, setCfg] = useState(() => mergeConfig(readJSON(DRAFT_KEY)));
  const [live, setLive] = useState(() => ({ ...defaultLive(mergeConfig(readJSON(DRAFT_KEY))), ...(readJSON(LIVE_KEY) || {}) }));
  const [mode, setModeRaw] = useState(() => (readJSON(MODE_KEY) === "live" ? "live" : "prep"));
  const [now, setNow] = useState(Date.now());
  const [screenSt, setScreenSt] = useState(null);
  const [cfgId, setCfgId] = useState(() => readJSON(CFG_ID_KEY) || "");
  const [saved, setSaved] = useState(null);
  const [savedSnap, setSavedSnap] = useState(() => readJSON("exm_studio_saved_snap") || "");
  const [events, setEvents] = useState([]);
  const [msg, setMsg] = useState("");
  const ekranLast = useRef(null);
  const ch = useRef(null);
  const state = useRef({ cfg, live });
  state.current = { cfg, live };

  const setMode = (m) => { setModeRaw(m); writeJSON(MODE_KEY, m); };

  // Kanał do okna ekranu: wysyłamy pełny stan; okno odsyła stan odtwarzania i skróty klawiszowe.
  useEffect(() => {
    ch.current = openChannel((m) => {
      if (m?.type === "status") {
        setScreenSt({ ...m, seen: Date.now() });
        if (m.unlocked && m.status) ekranLast.current = { stage: m.status.stage, trackId: m.status.track?.id, pos: m.status.pos, playing: m.status.playing, at: m.at || Date.now() };
      }
      if (m?.type === "bye") setScreenSt(null);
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

  // Dźwięk: okno ekranu, jeśli jest otwarte i kliknięte; w przeciwnym razie panel.
  const ekranAlive = !!screenSt && now - screenSt.seen < 3000;
  const ekranOwns = ekranAlive && !!screenSt.unlocked;
  const pst = useStudioAudio({ cfg, live, lib, enabled: !ekranOwns, resume: () => ekranLast.current });
  useEffect(() => {
    if (!ekranOwns && live.on) ch.current?.post({ type: "pstatus", status: pst, at: Date.now() });
  }, [pst, ekranOwns, live.on]);
  const audio = ekranOwns ? screenSt.status || {} : pst;
  const where = !live.on ? "off" : ekranOwns ? "ekran" : pst.blocked ? "blocked" : "panel";
  const proba = useProbaReport({ live, audio, cfg, lib, clk: clockNow(live, now), ekranOwns });
  useHistory({ live, audio, cfg });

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

  // Zmiana daty/godziny spotkania → odliczanie „do godziny spotkania” celuje w nową godzinę (jeśli nie jest zatrzymane).
  const tgt = eventTarget(cfg.wydarzenie);
  useEffect(() => {
    setLive((l) => {
      const t = l.timers?.przed;
      if (t?.paused != null || t?.manual || (cfg.przed.start?.tryb || "spotkanie") !== "spotkanie" || t?.target === tgt) return l;
      return { ...l, timers: { ...l.timers, przed: { target: tgt, paused: null, manual: false } } };
    });
  }, [tgt, cfg.przed.start?.tryb]);

  // ——— Sterowanie na żywo ———
  const act = useMemo(() => {
    const C = () => state.current.cfg;
    const breakTimer = (min, n) => ({ duration: min * 60000, target: n + min * 60000, paused: null });
    const idleBreak = () => { const p = (Number(C().przerwa.minuty) || 10) * 60000; return { target: null, paused: p, duration: p }; };
    const timerKey = (l) => (l.screen === "przed" || l.screen === "przerwa" ? l.screen : null);
    const setTimer = (fn) => setLive((l) => {
      const k = timerKey(l);
      if (!k) return l;
      return { ...l, timers: { ...l.timers, [k]: fn(l.timers?.[k] || {}, clockNow(l), k) } };
    });
    return {
      cmd: (name, extra = {}) => setLive((l) => ({ ...l, cmd: { name, id: Date.now() + Math.random(), ...extra } })),
      // Rozpoczęcie nadawania: ekran „Przed spotkaniem” z odliczaniem według ustawień.
      start: () => setLive((l) => {
        if (l.on) return l;
        const { proba: _p, ...rest } = l;
        const n = Date.now();
        return { ...rest, on: true, blank: false, screen: "przed", seq: (l.seq || 0) + 1, timers: { przed: przedTimer(C(), n), przerwa: idleBreak() } };
      }),
      stop: () => setLive((l) => { const { proba: _p, ...rest } = l; return { ...rest, on: false }; }),
      go: (screen) => setLive((l) => {
        const n = clockNow(l);
        const timers = { ...l.timers };
        if (screen === "przed") {
          const t = timers.przed;
          if (!(t?.paused != null || (t?.target != null && t.target > n))) timers.przed = przedTimer(C(), n);
        }
        if (screen === "przerwa") {
          const t = timers.przerwa;
          const running = t?.target != null && t.target > n;
          if (!running) timers.przerwa = breakTimer(Number(C().przerwa.minuty) || 10, n);
        }
        return { ...l, on: true, screen, blank: false, timers, seq: (l.seq || 0) + 1 };
      }),
      breakFor: (min) => setLive((l) => ({ ...l, on: true, screen: "przerwa", blank: false, seq: (l.seq || 0) + 1, timers: { ...l.timers, przerwa: breakTimer(min, clockNow(l)) } })),
      add: (d) => setTimer((t, n) => (t.paused != null ? { ...t, paused: Math.max(0, t.paused + d) } : t.target != null ? { ...t, target: Math.max(n, t.target + d), manual: true } : t)),
      endAt: (hhmm) => setTimer((t, n) => {
        const at = atWarsaw(hhmm);
        return at == null ? t : { ...t, target: at, paused: null, manual: true, duration: Math.max(60000, at - n) };
      }),
      pauseToggle: () => setTimer((t, n) => (t.paused != null ? { ...t, target: n + t.paused, paused: null } : { ...t, paused: remainingMs(t, n) ?? 0, target: null })),
      // „Zaczynamy teraz” / „Wracamy teraz”: krótkie wyciszenie muzyki (do 10 s), potem koniec odliczania i gong.
      now: () => setTimer((t, n) => ({ ...t, target: n + Math.min(10, Math.max(0, Number(C().muzyka.wycisz_s) || 0)) * 1000, paused: null, manual: true })),
      blank: () => setLive((l) => ({ ...l, blank: !l.blank })),
      mute: () => setLive((l) => ({ ...l, muted: !l.muted })),
      volume: (v) => setLive((l) => ({ ...l, volume: v })),
      alert: (text) => { const t = String(text || "").trim(); if (t) setLive((l) => ({ ...l, alert: { on: true, text: t } })); },
      hideAlert: () => setLive((l) => ({ ...l, alert: { ...(l.alert || {}), on: false } })),
      // Próba generalna: liczniki ×10 — start za 10 minut mija w minutę. Wyłączenie przywraca liczniki na żywo.
      proba: () => setLive((l) => {
        if (l.proba?.r0) {
          // Koniec próby = koniec nadawania: właściwe spotkanie zaczyna się od „Rozpocznij nadawanie”.
          const { proba: _p, ...rest } = l;
          return { ...rest, on: false, screen: "przed", blank: false, alert: { ...(l.alert || {}), on: false }, seq: (l.seq || 0) + 1, timers: { przed: przedTimer(C(), Date.now()), przerwa: idleBreak() } };
        }
        const r0 = Date.now();
        return { ...l, on: true, proba: { r0, log: [] }, screen: "przed", blank: false, seq: (l.seq || 0) + 1, timers: { przed: { target: r0 + 600000, paused: null, manual: true, duration: 600000 }, przerwa: idleBreak() } };
      }),
    };
  }, []);

  // Skróty klawiszowe w trybie Na żywo (nie działają w czasie pisania w polach).
  const keys = useRef({});
  keys.current = { mode, playing: !!audio.playing, on: !!live.on };
  useEffect(() => {
    const onKey = (e) => {
      const el = e.target;
      const K = keys.current;
      if (K.mode !== "live" || e.ctrlKey || e.metaKey || e.altKey || el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName || "")) return;
      const k = e.key.toLowerCase();
      if (k === "1" || k === "2" || k === "3") { e.preventDefault(); act.go(SCREENS[Number(k) - 1].key); }
      else if (k === "b") act.blank();
      else if (k === "m") act.mute();
      else if (k === " " && K.on) { e.preventDefault(); act.cmd(K.playing ? "pause" : "play"); }
      else if (k === "s" && K.on) act.cmd("stop");
      else if (k === "n" && K.on) act.cmd("next");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);

  // ——— Szablony (zapisane konfiguracje) ———
  const snap = JSON.stringify(cfg);
  const dirty = !!cfgId && snap !== savedSnap;
  const markSaved = (s) => { setSavedSnap(s); writeJSON("exm_studio_saved_snap", s); };
  const tpl = {
    save: async (asNew = false) => {
      setMsg("");
      try {
        const r = await base44.functions.invoke("studioAdmin", { action: "save", id: asNew ? "" : cfgId, nazwa: cfg.nazwa, dane: cfg });
        setCfgId(r.data.id); writeJSON(CFG_ID_KEY, r.data.id); markSaved(snap);
        setMsg(asNew ? `Zapisano jako nowy szablon: ${cfg.nazwa}` : "Zapisano szablon."); loadSaved();
      } catch (e) { setMsg(e?.response?.data?.error || "Nie udało się zapisać szablonu."); }
    },
    load: async (it) => {
      if (dirty && !(await confirmDialog("Masz niezapisane zmiany w bieżącym szablonie. Wczytać inny bez zapisywania?", "Wczytaj"))) return;
      const c = mergeConfig(it.dane);
      setCfg(c); setCfgId(it.id); writeJSON(CFG_ID_KEY, it.id); markSaved(JSON.stringify(c));
      if (!state.current.live.on) setLive((l) => ({ ...l, timers: { ...l.timers, przed: przedTimer(c, Date.now()) } }));
      setMsg(`Wczytano szablon: ${it.nazwa}`);
    },
    fresh: async () => {
      if (dirty && !(await confirmDialog("Masz niezapisane zmiany. Zacząć nowy szablon bez zapisywania?", "Nowy szablon"))) return;
      setCfg(defaultConfig()); setCfgId(""); writeJSON(CFG_ID_KEY, ""); markSaved("");
    },
    dup: async () => {
      if (!cfgId) return;
      const r = await base44.functions.invoke("studioAdmin", { action: "duplicate", id: cfgId }).catch(() => null);
      loadSaved(); if (r?.data?.id) setMsg("Utworzono kopię szablonu — znajdziesz ją na liście.");
    },
    // Eksport / import ustawień (plik JSON) — kopia zapasowa albo przeniesienie na inny komputer.
    exportJson: () => {
      const blob = new Blob([JSON.stringify({ format: "exmortis-studio", wersja: 2, zapisano: new Date().toISOString(), konfiguracja: cfg }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `studio-${String(cfg.nazwa || "szablon").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "szablon"}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    },
    importJson: async (file) => {
      try {
        if (file.size > 300000) throw new Error("size");
        const j = JSON.parse(await file.text());
        const dane = j?.format === "exmortis-studio" ? j.konfiguracja : j?.wydarzenie && j?.muzyka ? j : null;
        if (!dane || typeof dane !== "object") throw new Error("format");
        if (dirty && !(await confirmDialog("Masz niezapisane zmiany. Zastąpić je ustawieniami z pliku?", "Wczytaj z pliku"))) return;
        const c = mergeConfig(dane);
        setCfg(c); setCfgId(""); writeJSON(CFG_ID_KEY, ""); markSaved("");
        setMsg(`Wczytano ustawienia z pliku: ${c.nazwa}. Zapisz je jako szablon, jeśli chcesz je zachować.`);
      } catch { setMsg("To nie jest plik ustawień Studia (JSON z eksportu)."); }
    },
    del: async () => {
      const it = (saved || []).find((x) => x.id === cfgId);
      if (!it || !(await confirmDialog(`Usunąć szablon „${it.nazwa}”? Tej operacji nie można cofnąć.`, "Usuń"))) return;
      await base44.functions.invoke("studioAdmin", { action: "delete", id: it.id }).catch(() => {});
      setCfgId(""); writeJSON(CFG_ID_KEY, ""); markSaved(""); loadSaved(); setMsg("Usunięto szablon.");
    },
  };

  // Okno ekranu; second=true — na drugim monitorze (Chrome/Edge: zgoda „Zarządzanie oknami”), inaczej zwykłe okno.
  const openScreen = async (second = false) => {
    let feat = "popup=yes,width=1280,height=720";
    if (second === true) {
      try {
        const sd = await window.getScreenDetails?.();
        const s = sd?.screens?.find((x) => x !== sd.currentScreen);
        if (s) feat = `popup=yes,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}`;
        else setMsg(sd ? "Nie wykryto drugiego monitora — otwieram zwykłe okno." : "Ta przeglądarka nie obsługuje wyboru monitora — przeciągnij okno na drugi ekran i kliknij w nie.");
      } catch { setMsg("Bez zgody na zarządzanie oknami otwieram zwykłe okno — przeciągnij je na drugi ekran."); }
    }
    const w = window.open("/admin/studio/ekran", "exm-studio-ekran", feat);
    if (!w) setMsg("Przeglądarka zablokowała nowe okno — zezwól na wyskakujące okna dla exmortis.pl.");
    else w.focus?.();
  };

  const pilot = useStudioPilot({ live, audio, cfg, act });

  const value = {
    pilot, cfg, setCfg, live, setLive, lib, now, clk: clockNow(live, now), audio, where, ekranAlive, ekranOwns, screenSt,
    act, tpl, saved, cfgId, dirty, events, msg, setMsg, mode, setMode, openScreen, proba,
  };
  return (
    <StudioCtx.Provider value={value}>
      {mode === "live" ? <StudioLive /> : <StudioPrep />}
    </StudioCtx.Provider>
  );
}
