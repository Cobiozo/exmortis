import React, { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { AlertTriangle, Check, Circle, Eye, EyeOff, Keyboard, Maximize2, MonitorPlay, MonitorUp, Pause, Play, Power, SkipBack, SkipForward, Smartphone, Square, Volume2, VolumeX } from "lucide-react";
import StudioStage from "./StudioStage";
import { useStudio } from "./studioCtx";
import { ModeSwitch, startLabel } from "./StudioPrep";
import { PROBA_X, MAX_KODY, clock, remainingMs, queueFor, hhmmWarsaw, lyricsFor, activeAnn } from "./studioCore";
import { inp, sel, btn, btnOn, mmss, httpsOk } from "./studioUi";

const ALERT_PRESETS = ["Za chwilę wracamy — sprawdzamy dźwięk", "Problem techniczny — zostań z nami", "Za chwilę zaczynamy"];

// Tryb „Na żywo” Studia 2.0 (3.12.2026): duże kafle etapów (kliknięcie = ten ekran u uczestników),
// jeden rząd odliczania („koniec o …”), jeden rząd muzyki, mały podgląd na żywo. Mieści się na 1366×768.
export default function StudioLive() {
  const S = useStudio();
  const { cfg, live, act, audio, clk } = S;
  const [alertOpen, setAlertOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [pilotOpen, setPilotOpen] = useState(false);
  const stageRef = useRef(null);
  const proba = !!live.proba?.r0;

  const stopLive = async () => {
    if (await confirmDialog("Zakończyć nadawanie? Muzyka ucichnie, ekran zostanie na obecnym obrazie.", "Zakończ nadawanie")) act.stop();
  };

  return (
    <div className="space-y-3">
      {/* Pasek stanu */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className={`technical text-[10px] ${live.on ? "text-red-300" : "text-foreground/45"}`}>{live.on ? "● NA ŻYWO" : "NADAWANIE WYŁĄCZONE"}{proba ? ` · PRÓBA ×${PROBA_X}` : ""}</p>
          <p className="truncate text-lg">{cfg.wydarzenie.tytul || "Bez nazwy"}</p>
        </div>
        <StatusChips />
        <ModeSwitch />
      </div>

      {!live.on ? (
        <div className="border border-[#C9A24A]/50 bg-[#C9A24A]/5 p-6 text-center space-y-3">
          <p className="text-sm">Ekran „Przed spotkaniem” z odliczaniem {startLabel(cfg)} i muzyką.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={act.start} className="btn-relic !min-h-11 text-[12px]"><Play className="h-4 w-4" /> Rozpocznij nadawanie</button>
            <button type="button" onClick={act.proba} className={btn} title="Liczniki 10× szybciej: 10 minut mija w minutę">Próba generalna ×{PROBA_X}</button>
          </div>
          <p className="text-[11px] text-foreground/45">Muzyka gra w oknie ekranu po jego kliknięciu, a do tego czasu tutaj, w panelu. W Zoomie zaznacz „Udostępnij dźwięk komputera”.</p>
          {S.proba.rep && <div className="mx-auto max-w-md text-left"><ProbaReport /></div>}
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-3">
            <Tiles />
            <CountdownRow />
            <MusicRow />
          </div>
          <div className="space-y-2">
            <div ref={stageRef} className="aspect-video w-full bg-black border hairline">
              <StudioStage cfg={cfg} live={live} now={clk} track={audio.track || null} pos={audio.pos || 0} dur={audio.dur || 0} lyricsOf={(t) => lyricsFor(t, cfg, S.lib)} />
            </div>
            <p className="text-[11px] text-foreground/45">Tak widzą uczestnicy{live.blank ? " (ekran wygaszony)" : ""}.</p>
            {(proba || S.proba.rep) && <ProbaReport />}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => S.openScreen()} className={btn}><MonitorPlay className="h-4 w-4" /> {S.ekranAlive ? "Pokaż okno" : "Otwórz okno ekranu"}</button>
              <button type="button" onClick={() => S.openScreen(true)} className={btn} title="Okno ekranu od razu na drugim monitorze (Chrome, Edge)"><MonitorUp className="h-4 w-4" /> Na drugim monitorze</button>
              <button type="button" onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})} className={btn} title="Bez osobnego okna: obraz na pełnym ekranie w tej karcie, dźwięk z panelu. Esc — powrót, skróty działają."><Maximize2 className="h-4 w-4" /> Pełny ekran tutaj</button>
              <button type="button" onClick={() => setPilotOpen((v) => !v)} className={`${btn} ${S.pilot.on ? btnOn : ""}`}><Smartphone className="h-4 w-4" /> Pilot z telefonu{S.pilot.on ? " · wł." : ""}</button>
              <button type="button" onClick={act.blank} className={`${btn} ${live.blank ? btnOn : ""}`}>{live.blank ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} {live.blank ? "Przywróć obraz" : "Wygaś ekran"}</button>
              <button type="button" onClick={() => setAlertOpen((v) => !v)} className={`${btn} ${live.alert?.on ? "!border-red-500/70 text-red-300" : ""}`}><AlertTriangle className="h-4 w-4" /> Komunikat{live.alert?.on ? " · widoczny" : ""}</button>
              <button type="button" onClick={act.proba} className={`${btn} ${proba ? "!border-amber-500/70 text-amber-300" : ""}`}>{proba ? "Zakończ próbę" : `Próba ×${PROBA_X}`}</button>
              <button type="button" onClick={() => setKeysOpen((v) => !v)} className={btn}><Keyboard className="h-4 w-4" /> Skróty</button>
              <button type="button" onClick={stopLive} className={`${btn} hover:!border-red-500/70`}><Power className="h-4 w-4" /> Zakończ nadawanie</button>
            </div>
            {alertOpen && <AlertBox onClose={() => setAlertOpen(false)} />}
            {pilotOpen && <PilotBox />}
            {keysOpen && (
              <div className="border hairline p-3 text-[11px] text-foreground/65 space-y-1">
                <p><b>1 / 2 / 3</b> — Przed spotkaniem / Przerwa / Zakończenie</p>
                <p><b>Spacja</b> — muzyka pauza / gra · <b>N</b> — następny utwór · <b>S</b> — stop muzyki</p>
                <p><b>B</b> — wygaś / przywróć · <b>M</b> — wycisz / przywróć</p>
                <p className="text-foreground/45">W oknie ekranu: <b>F</b> — pełny ekran, <b>M</b>, <b>B</b>.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatusChips() {
  const S = useStudio();
  const w = S.where;
  const pill = (ok, txt, warn) => <span className={`rounded-full border px-2.5 py-1 text-[11px] ${ok ? "border-emerald-700/50 text-emerald-300" : warn ? "border-amber-600/60 text-amber-300" : "hairline text-foreground/50"}`}>{txt}</span>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {pill(S.ekranAlive, S.ekranAlive ? (S.screenSt?.unlocked ? "Okno ekranu: uruchomione" : "Okno ekranu: otwarte") : "Okno ekranu: zamknięte")}
      {w === "off" ? pill(false, "Dźwięk: wyłączony")
        : w === "blocked" ? pill(false, "Dźwięk zablokowany — kliknij w panelu", true)
          : S.live.muted ? pill(false, "Dźwięk: wyciszony", true)
            : pill(true, w === "ekran" ? "Dźwięk: okno ekranu" : "Dźwięk: panel")}
    </div>
  );
}

// ——— Kafle etapów ———
function Tiles() {
  const { cfg, live, act, clk, lib } = useStudio();
  const firstOf = (k) => queueFor(cfg.muzyka[k], lib, false)[0]?.tytul;
  const tile = (k) => `flex min-h-[118px] flex-col gap-1.5 border p-3 text-left transition-colors ${live.screen === k && !live.blank ? "border-[#C9A24A] bg-[#C9A24A]/10" : "hairline hover:border-[#C9A24A]/60"}`;
  const head = (k, label) => (
    <span className="flex items-center justify-between gap-2">
      <span className="truncate text-[11px] text-foreground/50">{label}</span>
      {live.screen === k && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] tracking-widest ${live.blank ? "bg-white/10 text-foreground/60" : "bg-[#C9A24A] text-black"}`}>{live.blank ? "WYGASZONY" : "NA EKRANIE"}</span>}
    </span>
  );
  const tp = live.timers?.przed, tb = live.timers?.przerwa;
  const msP = remainingMs(tp, clk), msB = remainingMs(tb, clk);
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      <button type="button" onClick={() => act.go("przed")} className={tile("przed")}>
        {head("przed", "① PRZED SPOTKANIEM")}
        <span className="font-mono text-2xl tabular-nums">{msP == null ? "--:--" : clock(msP).main}</span>
        <span className="truncate text-[11px] text-foreground/50">{live.proba?.r0 ? `próba ×${PROBA_X}` : tp?.target ? `start o ${hhmmWarsaw(tp.target)}` : tp?.paused != null ? "zatrzymane" : startLabel(cfg)}</span>
        <span className="truncate text-[11px] text-foreground/40">♪ {firstOf("przed") || "bez muzyki"}</span>
      </button>
      <div className={tile("przerwa")}>
        <button type="button" onClick={() => act.go("przerwa")} className="text-left">
          {head("przerwa", "② PRZERWA")}
          <span className="block font-mono text-2xl tabular-nums">{live.screen === "przerwa" && msB != null ? clock(msB).main : `${cfg.przerwa.minuty} min`}</span>
        </button>
        <div className="flex flex-wrap gap-1">
          {[...new Set([5, 10, 15, Number(cfg.przerwa.minuty) || 10])].sort((a, b) => a - b).map((m) => (
            <button key={m} type="button" onClick={() => act.breakFor(m)} className="rounded-full border hairline px-2 py-0.5 text-[11px] hover:border-[#C9A24A]" aria-label={`Przerwa ${m} minut`}>{m} min</button>
          ))}
        </div>
        <span className="truncate text-[11px] text-foreground/40">♪ {firstOf("przerwa") || "bez muzyki"}</span>
      </div>
      <button type="button" onClick={() => act.go("koniec")} className={tile("koniec")}>
        {head("koniec", "③ ZAKOŃCZENIE")}
        <span className="text-lg leading-tight">{cfg.koniec.naglowek}</span>
        <span className="truncate text-[11px] text-foreground/50">{cfg.koniec.uklad === "napisy" ? "z tekstem piosenki" : "bez napisów"} · {(cfg.koniec.kody || []).filter((x) => x.url).length} QR</span>
        <span className="truncate text-[11px] text-foreground/40">♪ {firstOf("koniec") || "bez muzyki"}</span>
      </button>
    </div>
  );
}

// ——— Odliczanie: zawsze dla ekranu, który jest na żywo ———
function CountdownRow() {
  const { live, act, clk } = useStudio();
  const [at, setAt] = useState("");
  const k = live.screen === "przed" || live.screen === "przerwa" ? live.screen : null;
  const t = k ? live.timers?.[k] : null;
  const ms = remainingMs(t, clk);
  const over = t?.paused == null && t?.target != null && clk > t.target ? clk - t.target : 0;
  if (!k) {
    return (
      <div className="flex flex-wrap items-center gap-3 border hairline px-3 py-2.5 text-xs text-foreground/55">
        <span className="technical text-[10px] text-foreground/45">ODLICZANIE</span>
        Ekran końcowy nie ma odliczania. Przerwę albo powrót do odliczania włączysz kaflem.
      </div>
    );
  }
  const paused = t?.paused != null;
  return (
    <div className="flex flex-wrap items-center gap-2 border hairline px-3 py-2.5">
      <span className="technical text-[10px] text-foreground/45">{k === "przed" ? "DO STARTU" : "DO KOŃCA PRZERWY"}</span>
      <span className="font-mono text-2xl tabular-nums text-[#F5EFE1] min-w-[92px]">{clock(ms).days ? `${clock(ms).days} d ` : ""}{clock(ms).main}</span>
      <span className="text-xs text-foreground/55 min-w-[96px]">{paused ? "zatrzymane" : t?.target ? (live.proba?.r0 ? "próba ×10" : `koniec o ${hhmmWarsaw(t.target)}`) : ""}</span>
      {over > 0 && <span className="text-xs font-mono tabular-nums text-amber-300" title="Widoczne tylko w panelu">po czasie +{clock(over).main}</span>}
      <span className="mx-1 h-6 w-px bg-[#2A2A2C]" />
      {[[-60000, "−1 min"], [60000, "+1 min"], [300000, "+5 min"]].map(([d, l]) => <button key={l} type="button" onClick={() => act.add(d)} className={btn}>{l}</button>)}
      <input type="time" value={at} onChange={(e) => setAt(e.target.value)} className={`${inp} !w-[104px] !py-1.5`} aria-label="Nowa godzina końca odliczania" />
      <button type="button" onClick={() => { act.endAt(at); setAt(""); }} disabled={!at} className={btn}>Ustaw koniec</button>
      <button type="button" onClick={act.pauseToggle} className={btn}>{paused ? <><Play className="h-4 w-4" /> Wznów</> : <><Pause className="h-4 w-4" /> Zatrzymaj</>}</button>
      <button type="button" onClick={act.now} className={`${btn} !border-[#C9A24A]/60 text-[#C9A24A]`} title="Muzyka płynnie cichnie (do 10 s), potem koniec odliczania i gong">{k === "przed" ? "Zaczynamy teraz" : "Wracamy teraz"}</button>
    </div>
  );
}

// ——— Muzyka ———
function MusicRow() {
  const { live, act, audio, cfg, lib, where } = useStudio();
  const songs = useMemo(() => {
    const own = ["przed", "przerwa", "koniec"].flatMap((k) => queueFor(cfg.muzyka[k], lib, false).filter((t) => t.own));
    const glos = (lib?.songs || []).filter((s) => /^https?:\/\//i.test(String(s.audio_url || "")));
    return [...new Map([...own, ...glos].map((s) => [s.id, s])).values()];
  }, [cfg.muzyka, lib]);
  const can = live.on && where !== "off";
  const tr = audio.track;
  const p = audio.dur ? Math.min(1, (audio.pos || 0) / audio.dur) : 0;
  const seek = (e) => {
    if (!audio.dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    act.cmd("seek", { pos: ((e.clientX - r.left) / r.width) * audio.dur });
  };
  return (
    <div className="flex flex-wrap items-center gap-2 border hairline px-3 py-2.5">
      {tr?.okladka ? <img src={tr.okladka} alt="" className="h-11 w-11 object-cover rounded" /> : <span className="h-11 w-11 rounded border hairline" />}
      <div className="min-w-0 w-[220px]">
        <p className="truncate text-sm">{tr?.tytul || (audio.count === 0 ? "Ten etap jest bez muzyki" : "Cisza")}</p>
        <p className="truncate text-[11px] text-foreground/45 tabular-nums">
          {tr ? `${mmss(audio.pos)} / ${mmss(audio.dur)} · ${audio.index + 1}/${audio.count}` : ""}{audio.next ? ` · następny: ${audio.next.tytul}` : ""}
        </p>
        <button type="button" onClick={seek} className="mt-1 block h-1.5 w-full rounded bg-white/10 overflow-hidden" aria-label="Przewiń utwór">
          <span className="block h-full bg-[#C9A24A]" style={{ width: `${p * 100}%` }} />
        </button>
      </div>
      <button type="button" onClick={() => act.cmd("prev")} disabled={!can} className={btn} aria-label="Poprzedni utwór"><SkipBack className="h-4 w-4" /></button>
      {audio.playing
        ? <button type="button" onClick={() => act.cmd("pause")} disabled={!can} className={btn} aria-label="Pauza"><Pause className="h-4 w-4" /></button>
        : <button type="button" onClick={() => act.cmd("play")} disabled={!can} className={btn} aria-label="Odtwórz"><Play className="h-4 w-4" /></button>}
      <button type="button" onClick={() => act.cmd("next")} disabled={!can} className={btn} aria-label="Następny utwór"><SkipForward className="h-4 w-4" /></button>
      <button type="button" onClick={() => act.cmd("stop")} disabled={!can} className={`${btn} !border-[#5C1A1B] hover:!border-red-500`} aria-label="Zatrzymaj muzykę"><Square className="h-4 w-4" /></button>
      <button type="button" onClick={act.mute} className={`${btn} ${live.muted ? btnOn : ""}`} aria-label={live.muted ? "Przywróć dźwięk" : "Wycisz"}>{live.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
      <input type="range" min={0} max={100} value={Math.round((live.volume ?? 0.8) * 100)} onChange={(e) => act.volume(Number(e.target.value) / 100)} className="w-24 accent-[#C9A24A]" aria-label="Głośność" />
      <select value="" disabled={!can} onChange={(e) => { const s = songs.find((x) => x.id === e.target.value); if (s) act.cmd("song", { song: s }); }} className={`${sel} !w-auto max-w-[200px] !py-1.5`} aria-label="Zagraj inny utwór">
        <option value="">Zagraj inny utwór…</option>
        {songs.map((s) => <option key={s.id} value={s.id}>{s.tytul}</option>)}
      </select>
    </div>
  );
}

// ——— Raport próby generalnej: co już sprawdzono, z godziną ———
function ProbaReport() {
  const { proba, cfg, lib, live } = useStudio();
  const hits = proba.rep?.hits || {};
  const t = (ms) => new Date(ms).toLocaleTimeString("pl-PL", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const has = (k) => queueFor(cfg.muzyka[k], lib, false).length > 0;
  const badQr = (cfg.koniec.kody || []).filter((x) => x.url && !httpsOk(x.url)).length;
  const rows = [
    ["okno", "Okno ekranu uruchomione — dźwięk w oknie (zalecane)"],
    has("przed") && ["muz_przed", "Przed spotkaniem: muzyka gra"],
    ["end_przed", `Koniec odliczania: muzyka wyciszona${cfg.muzyka.gong ? ", gong" : ""}`],
    has("przerwa") && ["muz_przerwa", "Przerwa: muzyka gra"],
    ["end_przerwa", "Koniec przerwy: muzyka wyciszona"],
    has("koniec") && ["muz_koniec", "Zakończenie: muzyka gra"],
    cfg.koniec.uklad === "napisy" && ["napisy", "Zakończenie: tekst piosenki jako napisy"],
  ].filter(Boolean);
  const done = rows.filter(([k]) => hits[k]).length;
  return (
    <div className="border border-amber-600/40 p-3 space-y-1.5 text-[11px]">
      <div className="flex items-center gap-2">
        <p className="technical text-[10px] text-amber-300 flex-1">RAPORT PRÓBY · {done}/{rows.length}</p>
        {!live.proba?.r0 && <button type="button" onClick={proba.clear} className="text-foreground/45 hover:text-foreground">Zamknij</button>}
      </div>
      {live.proba?.r0 && done < rows.length && <p className="text-foreground/45">Odczekaj koniec odliczania (ok. 1 min), włącz przerwę 5 min (30 s), potem Zakończenie.</p>}
      {rows.map(([k, l]) => (
        <p key={k} className={`flex items-start gap-1.5 ${hits[k] ? "text-emerald-300" : "text-foreground/55"}`}>
          {hits[k] ? <Check className="mt-px h-3.5 w-3.5 shrink-0" /> : <Circle className="mt-px h-3.5 w-3.5 shrink-0" />}
          <span className="flex-1">{l}{hits[k]?.v ? ` — ${hits[k].v}` : ""}</span>
          {hits[k] && <span className="tabular-nums text-foreground/40">{t(hits[k].at)}</span>}
        </p>
      ))}
      {hits.napisy_brak && !hits.napisy && <p className="text-amber-300">Utwór „{hits.napisy_brak.v}” nie ma tekstu — pokaże się układ kinowy.</p>}
      <p className={badQr ? "text-amber-300" : "text-foreground/45"}>Kody QR: {(cfg.koniec.kody || []).filter((x) => x.url).length}/{MAX_KODY}{badQr ? ` · popraw adresy (${badQr})` : " · adresy poprawne"} · ogłoszenia aktywne: {activeAnn(cfg.koniec.ogloszenia, "koniec").length}</p>
    </div>
  );
}

// ——— Pilot z telefonu: kod QR do zeskanowania (strona pilota wymaga logowania administratora) ———
function PilotBox() {
  const { pilot, now } = useStudio();
  const [qr, setQr] = useState("");
  const url = pilot.kod ? `${window.location.origin}/admin/studio/pilot?k=${pilot.kod}` : "";
  useEffect(() => {
    if (!url) { setQr(""); return; }
    QRCode.toDataURL(url, { margin: 1, width: 360 }).then(setQr).catch(() => setQr(""));
  }, [url]);
  const ok = pilot.seen && now - pilot.seen < 5000;
  return (
    <div className="border hairline p-3 space-y-2 text-[11px]">
      {!pilot.on ? (<>
        <p className="text-foreground/60">Steruj ekranami, przerwą i muzyką z telefonu. Telefon musi być zalogowany na Twoje konto administratora.</p>
        <button type="button" onClick={pilot.start} className={`${btn} w-full`}><Smartphone className="h-4 w-4" /> Włącz pilota</button>
      </>) : (<>
        <div className="flex items-start gap-3">
          {qr ? <img src={qr} alt="Kod QR pilota" className="h-28 w-28 rounded bg-white p-1" /> : <span className="h-28 w-28 rounded border hairline" />}
          <div className="min-w-0 flex-1 space-y-1">
            <p>Zeskanuj telefonem i zaloguj się, jeśli trzeba.</p>
            <p className={ok ? "text-emerald-300" : "text-amber-300"}>{ok ? "Pilot połączony z serwerem" : "Łączę…"}</p>
            <button type="button" onClick={() => navigator.clipboard?.writeText(url)} className="text-foreground/50 hover:text-[#C9A24A]">Kopiuj link</button>
          </div>
        </div>
        <button type="button" onClick={pilot.stop} className={`${btn} w-full hover:!border-red-500/70`}>Wyłącz pilota</button>
      </>)}
    </div>
  );
}

// ——— Komunikat awaryjny ———
function AlertBox({ onClose }) {
  const { live, act } = useStudio();
  const [text, setText] = useState(live.alert?.text || "");
  const on = !!live.alert?.on;
  return (
    <div className="border border-red-500/40 p-3 space-y-2">
      <p className="text-[11px] text-foreground/55">Pasek na górze ekranu (na wygaszonym — na środku).</p>
      <input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") act.alert(text); }}
        placeholder="Krótki komunikat dla uczestników" className={inp} aria-label="Treść komunikatu" />
      <div className="flex flex-wrap gap-2">
        {ALERT_PRESETS.map((p) => <button key={p} type="button" onClick={() => { setText(p); act.alert(p); }} className="rounded-full border hairline px-2.5 py-1 text-[11px] hover:border-[#C9A24A]">{p}</button>)}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => act.alert(text)} disabled={!text.trim()} className={`${btn} flex-1`}>Pokaż</button>
        {on && <button type="button" onClick={act.hideAlert} className={`${btn} flex-1`}>Ukryj</button>}
        <button type="button" onClick={onClose} className={btn}>Zamknij</button>
      </div>
    </div>
  );
}

