import React, { useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Check, Copy, Download, FilePlus2, Maximize2, MonitorPlay, Pause, Play, Radio, Save, SkipForward, Trash2, Upload } from "lucide-react";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { readHistory, clearHistory, evLabel, historyCsv } from "./useStudioJournal";
import StudioStage from "./StudioStage";
import StudioMusicPicker from "./StudioMusicPicker";
import { useStudio } from "./studioCtx";
import { playGong } from "./useStudioAudio";
import { SCREENS, QUICK_MIN, THEMES, SOCIAL, MAX_KODY, MAX_OGLOSZENIA, QR_STRONY, queueFor, przedTimer, clockNow, lyricsFor, todayWarsaw } from "./studioCore";
import { inp, sel, btn, btnOn, chip, Field, Toggle, Card, More, ListEditor, httpsOk, mmss } from "./studioUi";

const STEPS = [...SCREENS, { key: "wyglad", label: "Wygląd i dźwięk" }];
const toWarsaw = (iso) => {
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const [data, godzina] = p.split(" ");
  return { data, godzina };
};

// Tryb „Przygotowanie” Studia 2.0 (3.12.2026): kroki ① Przed ② Przerwa ③ Zakończenie ④ Wygląd i dźwięk,
// podgląd 1:1 po lewej (przyklejony), ustawienia etapu po prawej w kolejności pracy, szablony na górnym pasku.
export default function StudioPrep() {
  const S = useStudio();
  const { cfg, live, lib, act } = S;
  const [tab, setTab] = useState(() => (STEPS.some((s) => s.key === sessionStorage.getItem("exm_studio_tab")) ? sessionStorage.getItem("exm_studio_tab") : "przed"));
  const pick = (k) => { setTab(k); try { sessionStorage.setItem("exm_studio_tab", k); } catch { /* */ } };
  const previewRef = useRef(null);

  const musicOk = (k) => cfg.muzyka[k]?.tryb === "brak" || queueFor(cfg.muzyka[k], lib, false).length > 0;
  const qrBad = [...(cfg.koniec.kody || []), ...(cfg.koniec.social || [])].filter((x) => x.url && !httpsOk(x.url)).length;
  const done = {
    przed: !!cfg.wydarzenie.tytul && musicOk("przed"),
    przerwa: musicOk("przerwa"),
    koniec: musicOk("koniec") && !qrBad,
    wyglad: true,
  };

  // Podgląd: etap z zakładki; poza nadawaniem odliczanie według ustawień, przerwa — domyślna długość.
  const stage = tab === "wyglad" ? (live.on ? live.screen : "przed") : tab;
  const nC = clockNow(live, S.now);
  const pMin = (Number(cfg.przerwa.minuty) || 10) * 60000;
  const previewLive = {
    ...live, screen: stage, blank: false, alert: null,
    timers: {
      przed: live.on && live.timers?.przed ? live.timers.przed : przedTimer(cfg, nC),
      przerwa: live.on && live.screen === "przerwa" ? live.timers.przerwa : { target: null, paused: pMin, duration: pMin },
    },
  };
  const liveHere = live.on && live.screen === stage;
  const [listen, setListen] = useState(null);
  const previewTrack = (liveHere && S.audio.track) || listen?.track || queueFor(cfg.muzyka[stage], lib, false)[0] || null;

  return (
    <div className="space-y-4">
      <TopBar />
      {live.on && (
        <div className="flex flex-wrap items-center gap-3 border border-[#C9A24A]/50 bg-[#C9A24A]/5 px-4 py-2.5 text-xs">
          <Radio className="h-4 w-4 text-[#C9A24A]" />
          <span>Trwa nadawanie — na ekranie: <b>{live.blank ? "wygaszony" : SCREENS.find((s) => s.key === live.screen)?.label}</b>. Zmiany treści widać od razu.</span>
          <button type="button" onClick={() => S.setMode("live")} className={`${btn} ml-auto !min-h-8`}>Wróć na żywo</button>
        </div>
      )}

      <nav className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Kroki przygotowania">
        {STEPS.map((s, i) => (
          <button key={s.key} type="button" onClick={() => pick(s.key)} aria-current={tab === s.key ? "step" : undefined}
            className={`flex items-center gap-3 border px-3 py-2.5 text-left transition-colors ${tab === s.key ? "border-[#C9A24A] bg-[#C9A24A]/10" : "hairline hover:border-[#C9A24A]/50"}`}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs ${done[s.key] && s.key !== "wyglad" ? "border-emerald-600/70 text-emerald-300" : "border-[#C9A24A]/60 text-[#C9A24A]"}`}>
              {done[s.key] && s.key !== "wyglad" ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className="min-w-0">
              <span className={`block truncate text-sm ${tab === s.key ? "text-[#C9A24A]" : ""}`}>{s.label}</span>
              <span className="block truncate text-[10px] text-foreground/45">
                {s.key === "wyglad" ? THEMES[cfg.wyglad.motyw]?.label : musicOk(s.key) ? (cfg.muzyka[s.key]?.tryb === "brak" ? "bez muzyki" : "muzyka gotowa") : "wybierz muzykę"}
                {live.on && live.screen === s.key ? " · na ekranie" : ""}
              </span>
            </span>
          </button>
        ))}
      </nav>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="min-w-0 space-y-3 xl:sticky xl:top-4 xl:self-start">
          <div ref={previewRef} className="aspect-video w-full bg-black border hairline">
            <StudioStage cfg={cfg} live={previewLive} now={nC} track={previewTrack}
              pos={liveHere ? S.audio.pos || 0 : listen?.pos || 0} dur={liveHere ? S.audio.dur || 0 : listen?.dur || 0}
              lyricsOf={(t) => lyricsFor(t, cfg, lib)} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ListenBar stage={stage} onState={setListen} disabled={live.on} />
            <button type="button" onClick={() => previewRef.current?.requestFullscreen?.().catch(() => {})} className={`${btn} ml-auto`} title="Podgląd na pełnym ekranie"><Maximize2 className="h-4 w-4" /> Pełny ekran</button>
          </div>
          <p className="text-[11px] text-foreground/45">
            Podgląd etapu „{SCREENS.find((s) => s.key === stage)?.label}” — dokładnie tak zobaczą go uczestnicy.
            {stage === "przed" && !live.on ? ` Odliczanie: ${startLabel(cfg)}.` : ""}
          </p>
        </div>

        <div className="min-w-0 space-y-4">
          {tab === "przed" && <PrzedCards />}
          {tab === "przerwa" && <PrzerwaCards goKoniec={() => pick("koniec")} />}
          {tab === "koniec" && <KoniecCards />}
          {tab === "wyglad" && <WygladCards />}
          {tab !== "wyglad" && (
            <div className="flex justify-end">
              {tab === "koniec"
                ? <button type="button" onClick={() => { if (!live.on) act.start(); S.setMode("live"); }} className="btn-relic !min-h-10 !py-2 text-[11px]"><Play className="h-4 w-4" /> {live.on ? "Wróć na żywo" : "Wszystko gotowe — przejdź na żywo"}</button>
                : <button type="button" onClick={() => pick(STEPS[STEPS.findIndex((s) => s.key === tab) + 1].key)} className={btn}>Dalej: {STEPS[STEPS.findIndex((s) => s.key === tab) + 1].label} →</button>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const startLabel = (cfg) => {
  const s = cfg.przed.start || {};
  if (s.tryb === "minuty") return `${s.minuty || 10} min od rozpoczęcia nadawania`;
  if (s.tryb === "godzina" && s.godzina) return `do godziny ${s.godzina}`;
  return `do godziny spotkania (${cfg.wydarzenie.godzina || "—"})`;
};

// ——— Górny pasek: szablon, zapis, okno ekranu, przejście na żywo ———
function TopBar() {
  const S = useStudio();
  const { cfg, setCfg, tpl, saved, cfgId, dirty, live, act } = S;
  const [busy, setBusy] = useState(false);
  const save = async (asNew) => { setBusy(true); await tpl.save(asNew); setBusy(false); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="technical text-[10px] gold-text">STUDIO SPOTKAŃ</p>
          <p className="truncate text-lg">{cfg.wydarzenie.tytul || "Bez nazwy"}</p>
        </div>
        <ModeSwitch />
      </div>
      <div className="flex flex-wrap items-end gap-2 border hairline p-3">
        <Field label="Szablon">
          <select className={`${sel} !w-56`} value={cfgId} onChange={(e) => { const it = (saved || []).find((x) => x.id === e.target.value); if (it) tpl.load(it); }} aria-label="Wybierz szablon">
            <option value="">{saved ? (saved.length ? "— nowy, niezapisany —" : "Brak zapisanych szablonów") : "Wczytuję…"}</option>
            {(saved || []).map((it) => <option key={it.id} value={it.id}>{it.nazwa}</option>)}
          </select>
        </Field>
        <Field label="Nazwa szablonu">
          <input className={`${inp} !w-56`} value={cfg.nazwa} maxLength={120} onChange={(e) => setCfg((x) => ({ ...x, nazwa: e.target.value }))} />
        </Field>
        <button type="button" onClick={() => save(false)} disabled={busy} className={`${btn} ${dirty ? btnOn : ""}`}><Save className="h-4 w-4" /> Zapisz</button>
        <button type="button" onClick={() => save(true)} disabled={busy} className={btn}>Zapisz jako nowy</button>
        <button type="button" onClick={tpl.dup} disabled={!cfgId} className={btn} title="Powiel szablon"><Copy className="h-4 w-4" /></button>
        <button type="button" onClick={tpl.fresh} className={btn} title="Nowy szablon (domyślne ustawienia)"><FilePlus2 className="h-4 w-4" /></button>
        <button type="button" onClick={tpl.del} disabled={!cfgId} className={`${btn} hover:!border-red-500/70`} title="Usuń szablon"><Trash2 className="h-4 w-4" /></button>
        <button type="button" onClick={tpl.exportJson} className={btn} title="Pobierz ustawienia jako plik (kopia zapasowa)"><Download className="h-4 w-4" /></button>
        <label className={`${btn} cursor-pointer`} title="Wczytaj ustawienia z pliku"><Upload className="h-4 w-4" />
          <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) tpl.importJson(f); }} />
        </label>
        <span className={`self-center text-[11px] ${!cfgId ? "text-foreground/45" : dirty ? "text-amber-300" : "text-emerald-300"}`}>
          {!cfgId ? "Szablon niezapisany" : dirty ? "Niezapisane zmiany" : "Zapisano"}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" onClick={S.openScreen} className={btn} title="Okno do udostępnienia w Zoomie"><MonitorPlay className="h-4 w-4" /> {S.ekranAlive ? "Okno ekranu otwarte" : "Otwórz okno ekranu"}</button>
          <button type="button" onClick={() => { if (!live.on) act.start(); S.setMode("live"); }} className="btn-relic !min-h-10 !py-2 text-[11px]"><Play className="h-4 w-4" /> {live.on ? "Wróć na żywo" : "Przejdź na żywo"}</button>
        </div>
      </div>
      {S.msg && <p className="text-xs text-foreground/60" role="status">{S.msg}</p>}
    </div>
  );
}

export function ModeSwitch() {
  const S = useStudio();
  return (
    <div className="inline-flex border hairline" role="tablist" aria-label="Tryb Studia">
      {[["prep", "Przygotowanie"], ["live", "Na żywo"]].map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={S.mode === k} onClick={() => S.setMode(k)}
          className={`px-4 py-2 text-xs ${S.mode === k ? "bg-[#C9A24A]/15 text-[#C9A24A]" : "text-foreground/60 hover:text-foreground"}`}>
          {k === "live" && S.live.on ? "● " : ""}{l}
        </button>
      ))}
    </div>
  );
}

// ——— Odsłuch muzyki etapu w panelu (poza nadawaniem) ———
function ListenBar({ stage, onState, disabled }) {
  const { cfg, lib } = useStudio();
  const q = useMemo(() => queueFor(cfg.muzyka[stage], lib, false), [cfg.muzyka, stage, lib]);
  const a = useRef(null);
  const [st, setSt] = useState({ i: 0, playing: false, pos: 0, dur: 0 });
  if (!a.current && typeof Audio !== "undefined") a.current = new Audio();
  useEffect(() => () => a.current?.pause(), []);
  useEffect(() => { a.current?.pause(); setSt({ i: 0, playing: false, pos: 0, dur: 0 }); onState?.(null);   }, [stage, disabled]);
  useEffect(() => {
    const el = a.current;
    if (!el) return undefined;
    const tick = () => { setSt((s) => ({ ...s, pos: el.currentTime || 0, dur: el.duration || 0, playing: !el.paused })); };
    const end = () => setSt((s) => { const i = (s.i + 1) % Math.max(1, q.length); el.src = q[i]?.audio_url || ""; el.play().catch(() => {}); return { ...s, i }; });
    el.addEventListener("timeupdate", tick); el.addEventListener("pause", tick); el.addEventListener("play", tick); el.addEventListener("ended", end);
    return () => { el.removeEventListener("timeupdate", tick); el.removeEventListener("pause", tick); el.removeEventListener("play", tick); el.removeEventListener("ended", end); };
  }, [q]);
  useEffect(() => { onState?.(st.playing || st.pos ? { track: q[st.i], pos: st.pos, dur: st.dur } : null);   }, [st]);
  const play = (i = st.i) => {
    const el = a.current;
    if (!q[i]) return;
    if (!el.src || i !== st.i) { el.src = q[i].audio_url; setSt((s) => ({ ...s, i })); }
    el.volume = 0.8;
    el.play().catch(() => {});
  };
  if (disabled) return <span className="text-[11px] text-foreground/45">W czasie nadawania muzyką sterujesz w trybie Na żywo.</span>;
  if (!q.length) return <span className="text-[11px] text-foreground/45">{cfg.muzyka[stage]?.tryb === "brak" ? "Ten etap jest bez muzyki." : "Brak muzyki dla tego etapu."}</span>;
  return (
    <div className="flex min-w-0 items-center gap-2">
      {st.playing
        ? <button type="button" onClick={() => a.current.pause()} className={btn}><Pause className="h-4 w-4" /> Pauza</button>
        : <button type="button" onClick={() => play()} className={btn}><Play className="h-4 w-4" /> Posłuchaj muzyki etapu</button>}
      {q.length > 1 && <button type="button" onClick={() => play((st.i + 1) % q.length)} className={btn} aria-label="Następny utwór"><SkipForward className="h-4 w-4" /></button>}
      {(st.playing || st.pos > 0) && <span className="min-w-0 truncate text-[11px] text-foreground/55">{q[st.i]?.tytul} · {mmss(st.pos)} / {mmss(st.dur)}</span>}
    </div>
  );
}

// ——— ① Przed spotkaniem ———
function PrzedCards() {
  const { cfg, setCfg, lib, events } = useStudio();
  const setW = (patch) => setCfg((c) => ({ ...c, wydarzenie: { ...c.wydarzenie, ...patch } }));
  const setP = (patch) => setCfg((c) => ({ ...c, przed: { ...c.przed, ...patch } }));
  const setStart = (patch) => setP({ start: { ...cfg.przed.start, ...patch } });
  const setPokaz = (k, v) => setP({ pokaz: { ...cfg.przed.pokaz, [k]: v } });
  const s = cfg.przed.start || {};
  const c = cfg.przed;
  return (<>
    <Card n={1} title="SPOTKANIE" note="Dane wspólne dla wszystkich ekranów.">
      {events.length > 0 && (
        <select className={sel} value="" aria-label="Wypełnij ze spotkania" onChange={(e) => {
          const ev = events.find((x) => String(x.id) === e.target.value);
          if (ev) setW({ tytul: ev.title, podtytul: ev.subtitle || "", ...toWarsaw(ev.start_datetime) });
        }}>
          <option value="">Wypełnij ze spotkania z kalendarza…</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.title} — {new Date(e.start_datetime).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</option>)}
        </select>
      )}
      <Field label="Nazwa spotkania"><input className={inp} value={cfg.wydarzenie.tytul} maxLength={120} onChange={(e) => setW({ tytul: e.target.value })} /></Field>
      <Field label="Podtytuł (opcjonalnie)"><input className={inp} value={cfg.wydarzenie.podtytul} maxLength={160} onChange={(e) => setW({ podtytul: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data"><input type="date" className={inp} value={cfg.wydarzenie.data} onChange={(e) => setW({ data: e.target.value })} /></Field>
        <Field label="Godzina"><input type="time" className={inp} value={cfg.wydarzenie.godzina} onChange={(e) => setW({ godzina: e.target.value })} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Prowadzący"><input className={inp} value={cfg.wydarzenie.prowadzacy} onChange={(e) => setW({ prowadzacy: e.target.value })} /></Field>
        <Field label="Adres strony"><input className={inp} value={cfg.wydarzenie.adres} onChange={(e) => setW({ adres: e.target.value })} /></Field>
      </div>
    </Card>

    <Card n={2} title="ODLICZANIE DO STARTU" note="Zaczyna się po kliknięciu „Przejdź na żywo”. W trakcie możesz je przesunąć.">
      <div className="space-y-2" role="radiogroup" aria-label="Rodzaj odliczania">
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="start" className="accent-[#C9A24A]" checked={(s.tryb || "spotkanie") === "spotkanie"} onChange={() => setStart({ tryb: "spotkanie" })} />
          Do godziny spotkania <span className="text-foreground/45">({cfg.wydarzenie.godzina || "—"})</span></label>
        <label className="flex flex-wrap items-center gap-2 text-sm"><input type="radio" name="start" className="accent-[#C9A24A]" checked={s.tryb === "godzina"} onChange={() => setStart({ tryb: "godzina", godzina: s.godzina || cfg.wydarzenie.godzina })} />
          Do godziny
          <input type="time" className={`${inp} !w-28 !py-1`} value={s.godzina || ""} onChange={(e) => setStart({ tryb: "godzina", godzina: e.target.value })} aria-label="Godzina startu" /></label>
        <label className="flex flex-wrap items-center gap-2 text-sm"><input type="radio" name="start" className="accent-[#C9A24A]" checked={s.tryb === "minuty"} onChange={() => setStart({ tryb: "minuty" })} />
          Przez
          <input type="number" min={1} max={600} className={`${inp} !w-20 !py-1`} value={s.minuty || 10} onChange={(e) => setStart({ tryb: "minuty", minuty: Math.max(1, Math.min(600, Number(e.target.value) || 10)) })} aria-label="Minuty odliczania" />
          min od rozpoczęcia nadawania
          {[5, 10, 15].map((m) => <button key={m} type="button" onClick={() => setStart({ tryb: "minuty", minuty: m })} className={chip(s.tryb === "minuty" && Number(s.minuty) === m)}>{m} min</button>)}
        </label>
      </div>
      <Toggle label="Gong na koniec odliczania (także po przerwie)" value={cfg.muzyka.gong} onChange={(v) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, gong: v } }))} />
      <button type="button" onClick={() => playGong(0.8)} className={`${btn} !min-h-8`}>Posłuchaj gongu</button>
    </Card>

    <Card n={3} title="MUZYKA PRZED SPOTKANIEM" note="Cichnie przed końcem odliczania.">
      <StudioMusicPicker value={cfg.muzyka.przed} onChange={(v) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, przed: v } }))} lib={lib} />
    </Card>

    <More label="Więcej ustawień: teksty i co pokazać">
      <Field label="Komunikat nad licznikiem"><input className={inp} value={c.komunikat} onChange={(e) => setP({ komunikat: e.target.value })} /></Field>
      <Field label="Po zakończeniu odliczania"><input className={inp} value={c.po} onChange={(e) => setP({ po: e.target.value })} /></Field>
      <Field label="Cytat"><input className={inp} value={c.cytat} onChange={(e) => setP({ cytat: e.target.value })} /></Field>
      <Field label="Tekst powitalny"><input className={inp} value={c.tekst} onChange={(e) => setP({ tekst: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-2">
        {[["podtytul", "Podtytuł"], ["data", "Data i godzina"], ["prowadzacy", "Prowadzący"], ["cytat", "Cytat"], ["tekst", "Tekst powitalny"], ["pasek", "Pasek postępu"], ["muzyka", "Teraz gra"], ["adres", "Adres strony"]]
          .map(([k, l]) => <Toggle key={k} label={l} value={c.pokaz[k]} onChange={(v) => setPokaz(k, v)} />)}
      </div>
    </More>
  </>);
}

// ——— ② Przerwa ———
function PrzerwaCards({ goKoniec }) {
  const { cfg, setCfg, lib } = useStudio();
  const c = cfg.przerwa;
  const setP = (patch) => setCfg((x) => ({ ...x, przerwa: { ...x.przerwa, ...patch } }));
  const setPokaz = (k, v) => setP({ pokaz: { ...c.pokaz, [k]: v } });
  const nOgl = (cfg.koniec.ogloszenia || []).filter((x) => x.tytul || x.tekst).length;
  const nQr = (cfg.koniec.kody || []).filter((x) => x.url).length;
  return (<>
    <Card n={1} title="DŁUGOŚĆ PRZERWY" note="Domyślna — na żywo możesz wybrać inną jednym kliknięciem.">
      <div className="flex flex-wrap items-center gap-2">
        {QUICK_MIN.map((m) => <button key={m} type="button" onClick={() => setP({ minuty: m })} className={chip(Number(c.minuty) === m)}>{m} min</button>)}
        <input type="number" min={1} max={120} className={`${inp} !w-20 !py-1`} value={c.minuty} onChange={(e) => setP({ minuty: Math.max(1, Math.min(120, Number(e.target.value) || 10)) })} aria-label="Własna długość przerwy (min)" />
        <span className="text-[11px] text-foreground/45">min</span>
      </div>
    </Card>
    <Card n={2} title="KOMUNIKAT I WYGLĄD EKRANU">
      <Field label="Tytuł przerwy"><input className={inp} value={c.tytul} onChange={(e) => setP({ tytul: e.target.value })} /></Field>
      <Field label="Tekst"><input className={inp} value={c.tekst} onChange={(e) => setP({ tekst: e.target.value })} /></Field>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-foreground/55">Wariant:</span>
        {[["licznik", "Duży licznik"], ["cytat", "Cytat dnia"], ["zdjecie", "Zdjęcie"]].map(([k, l]) => <button key={k} type="button" onClick={() => setP({ wariant: k })} className={chip((c.wariant || "licznik") === k)}>{l}</button>)}
      </div>
      {c.wariant === "cytat" && (<>
        <Field label="Cytat" hint={!c.cytat ? "Bez cytatu ekran pokaże duży licznik." : ""}><textarea rows={3} maxLength={220} className={inp} value={c.cytat} onChange={(e) => setP({ cytat: e.target.value })} placeholder="Np. Nie musisz od razu wszystkiego rozumieć." /></Field>
        <Field label="Autor (opcjonalnie)"><input className={inp} maxLength={60} value={c.cytat_autor} onChange={(e) => setP({ cytat_autor: e.target.value })} /></Field>
      </>)}
      {c.wariant === "zdjecie" && <ImagePick label="Zdjęcie na cały ekran" value={c.zdjecie} onChange={(v) => setP({ zdjecie: v })} hint={!c.zdjecie ? "Bez zdjęcia ekran pokaże duży licznik." : ""} />}
    </Card>
    <Card n={3} title="MUZYKA W PRZERWIE" note="Cichnie przed końcem przerwy.">
      <StudioMusicPicker value={cfg.muzyka.przerwa} onChange={(v) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, przerwa: v } }))} lib={lib} />
    </Card>
    <Card n={4} title="OGŁOSZENIA I KODY QR W PRZERWIE">
      <Toggle label={`Pokaż ogłoszenia (${nOgl})`} value={c.pokaz.ogloszenia} onChange={(v) => setPokaz("ogloszenia", v)} />
      <Toggle label={`Pokaż kody QR (${nQr})`} value={c.pokaz.qr} onChange={(v) => setPokaz("qr", v)} />
      <p className="text-[11px] text-foreground/50">Ogłoszenia i kody są wspólne z ekranem końcowym — <button type="button" onClick={goKoniec} className="underline hover:text-[#C9A24A]">edytujesz je w kroku Zakończenie</button>.
        {c.pokaz.ogloszenia && c.tekst ? " Przy ogłoszeniach tekst przerwy jest ukryty." : ""}</p>
    </Card>
    <More label="Więcej ustawień: teksty licznika i co pokazać">
      <Field label="Komunikat nad licznikiem"><input className={inp} value={c.komunikat} onChange={(e) => setP({ komunikat: e.target.value })} /></Field>
      <Field label="Po zakończeniu przerwy"><input className={inp} value={c.po} onChange={(e) => setP({ po: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-2">
        {[["nazwa", "Nazwa spotkania"], ["tekst", "Tekst"], ["pasek", "Pasek postępu"], ["muzyka", "Teraz gra"]]
          .map(([k, l]) => <Toggle key={k} label={l} value={c.pokaz[k]} onChange={(v) => setPokaz(k, v)} />)}
      </div>
    </More>
  </>);
}

// Wybór obrazu (wgranie na serwer) z podglądem i usunięciem.
function ImagePick({ label, value, onChange, hint }) {
  const { setMsg } = useStudio();
  const [busy, setBusy] = useState(false);
  const up = async (file) => {
    setBusy(true);
    try { const { file_url } = await base44.integrations.Core.UploadPublicFile({ file }); onChange(file_url); } catch { setMsg("Nie udało się wgrać obrazu."); }
    setBusy(false);
  };
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-foreground/55">{label}</p>
      <div className="flex items-center gap-3">
        {value ? <img src={value} alt="" className="h-12 w-20 rounded object-cover border hairline" /> : <span className="grid h-12 w-20 place-items-center rounded border hairline text-[10px] text-foreground/40">brak</span>}
        <label className={`${btn} cursor-pointer !min-h-8`}>{busy ? "Wgrywam…" : value ? "Zmień" : "Wgraj"}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) up(f); }} />
        </label>
        {value && <button type="button" onClick={() => onChange("")} className="text-[11px] text-foreground/50 hover:text-red-400">Usuń</button>}
      </div>
      {hint && <p className="text-[10px] text-foreground/40">{hint}</p>}
    </div>
  );
}

// Kod QR do utworzonej ankiety jednym wyborem (3.12.2026): wszystkie ankiety poza archiwalnymi, aktywne na górze.
const ANK_STATUS = { aktywna: "", szkic: " — szkic, opublikuj przed spotkaniem", zamknieta: " — zamknięta" };
function AddSurveyQr({ kody, onAdd }) {
  const [list, setList] = useState(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    base44.functions.invoke("ankiety", { action: "list" })
      .then((r) => setList((r.data?.items || []).filter((x) => x.status !== "archiwalna")
        .sort((a, b) => (a.status === "aktywna" ? 0 : 1) - (b.status === "aktywna" ? 0 : 1))))
      .catch(() => setList([]));
  }, []);
  if (kody.length >= MAX_KODY) return null;
  if (list && !list.length) return <p className="text-[11px] text-foreground/50">Nie masz jeszcze ankiet — utwórz ją w panelu „Ankiety”, potem wróć tutaj.</p>;
  const used = new Set(kody.map((k) => String(k.url || "").trim()));
  return (
    <div className="space-y-1">
      <select className={`${sel} !border-[#C9A24A]/50`} value="" disabled={!list} aria-label="Dodaj kod QR ankiety" onChange={(e) => {
        const a = (list || []).find((x) => x.id === e.target.value);
        if (!a) return;
        onAdd({ url: `https://exmortis.pl/ankieta/${a.slug}`, opis: a.kod ? "Ankieta · 2 minuty · kod 15 zł" : "Ankieta · około 2 minut" });
        setNote(a.status === "aktywna" ? "" : `Ankieta „${a.tytul}” nie jest jeszcze aktywna — opublikuj ją w panelu „Ankiety”, inaczej kod pokaże „Nie ma takiej ankiety”.`);
      }}>
        <option value="">{list ? "+ Kod QR ankiety…" : "Wczytuję ankiety…"}</option>
        {(list || []).map((a) => (
          <option key={a.id} value={a.id} disabled={used.has(`https://exmortis.pl/ankieta/${a.slug}`)}>
            {a.tytul}{a.ev_title ? ` (${a.ev_title})` : ""}{ANK_STATUS[a.status] ?? ""}
          </option>
        ))}
      </select>
      {note && <p className="text-[11px] text-amber-300">{note}</p>}
    </div>
  );
}

// Biblioteka kodów QR: ankiety, najbliższe spotkania, strony exmortis.pl i kody użyte w innych szablonach.
function QrLibrary({ kody, onAdd }) {
  const { events, saved } = useStudio();
  const [ank, setAnk] = useState(null);
  useEffect(() => {
    base44.functions.invoke("ankiety", { action: "list" })
      .then((r) => setAnk((r.data?.items || []).filter((x) => x.status === "aktywna")))
      .catch(() => setAnk([]));
  }, []);
  if (kody.length >= MAX_KODY) return <p className="text-[11px] text-foreground/45">Limit {MAX_KODY} kodów — usuń jeden, aby dodać inny.</p>;
  const used = new Set(kody.map((k) => String(k.url || "").trim()));
  const cut = (s) => (s.length > 60 ? `${s.slice(0, 57)}…` : s);
  const groups = [
    ["Ankiety", (ank || []).map((a) => ({ url: `https://exmortis.pl/ankieta/${a.slug}`, opis: a.kod ? "Ankieta · 2 minuty · kod 15 zł" : "Ankieta · około 2 minut", label: a.tytul }))],
    ["Najbliższe spotkania", (events || []).filter((e) => e.slug).slice(0, 6).map((e) => ({ url: `https://exmortis.pl/spotkania/${e.slug}`, opis: cut(`${e.title} — ${new Date(e.start_datetime).toLocaleDateString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "long" })}`), label: e.title }))],
    ["Strony exmortis.pl", QR_STRONY.map((x) => ({ ...x, label: x.opis }))],
    ["Z innych szablonów", [...new Map((saved || []).flatMap((s) => s.dane?.koniec?.kody || []).filter((k) => k?.url && !QR_STRONY.some((x) => x.url === k.url)).map((k) => [k.url, { ...k, label: k.opis || k.url }])).values()]],
  ].map(([g, items]) => [g, items.filter((x) => !used.has(x.url))]).filter(([, items]) => items.length);
  const flat = groups.flatMap(([, items]) => items);
  return (
    <select className={sel} value="" aria-label="Dodaj kod z biblioteki" onChange={(e) => { const it = flat[Number(e.target.value)]; if (it) onAdd({ url: it.url, opis: it.opis }); }}>
      <option value="">+ Inny kod z biblioteki (spotkanie, strona)…</option>
      {groups.map(([g, items]) => (
        <optgroup key={g} label={g}>
          {items.map((it) => <option key={it.url} value={flat.indexOf(it)}>{it.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

// ——— ③ Zakończenie ———
function KoniecCards() {
  const { cfg, setCfg, lib } = useStudio();
  const c = cfg.koniec;
  const setK = (patch) => setCfg((x) => ({ ...x, koniec: { ...x.koniec, ...patch } }));
  const setPokaz = (k, v) => setK({ pokaz: { ...c.pokaz, [k]: v } });
  const q = queueFor(cfg.muzyka.koniec, lib, false);
  const withLyrics = q.filter((t) => lyricsFor(t, cfg, lib).trim()).length;
  const napisy = c.uklad === "napisy";
  return (<>
    <Card n={1} title="MUZYKA NA ZAKOŃCZENIE">
      <StudioMusicPicker value={cfg.muzyka.koniec} onChange={(v) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, koniec: v } }))} lib={lib} />
    </Card>
    <Card n={2} title="TEKST PIOSENKI JAK NAPISY KOŃCOWE">
      <Toggle label="Przewijaj tekst grającego utworu w tempie piosenki" value={napisy} onChange={(v) => setK({ uklad: v ? "napisy" : (c.uklad_bez || "kinowy"), uklad_bez: v ? (c.uklad === "napisy" ? "kinowy" : c.uklad) : c.uklad_bez })} />
      {napisy
        ? (<>
          <p className={`text-[11px] ${q.length && !withLyrics ? "text-amber-300" : "text-foreground/50"}`}>{q.length ? `Tekst ma ${withLyrics} z ${q.length} utworów w kolejce.` : ""} Utwór bez tekstu pokaże układ kinowy. Tekst własnego pliku dodasz w kroku 1 („Dodaj tekst piosenki”).</p>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Tekst od (s)" hint="wstęp bez słów"><input type="number" min={0} max={300} className={inp} value={c.napisy?.start_s ?? 0} onChange={(e) => setK({ napisy: { ...c.napisy, start_s: Math.max(0, Math.min(300, Number(e.target.value) || 0)) } })} /></Field>
            <Field label="Koniec tekstu (s przed końcem)" hint="zakończenie bez słów"><input type="number" min={0} max={300} className={inp} value={c.napisy?.koniec_s ?? 0} onChange={(e) => setK({ napisy: { ...c.napisy, koniec_s: Math.max(0, Math.min(300, Number(e.target.value) || 0)) } })} /></Field>
            <Field label="Wielkość napisów">
              <select className={sel} value={c.napisy?.rozmiar ?? 1} onChange={(e) => setK({ napisy: { ...c.napisy, rozmiar: Number(e.target.value) } })}>
                <option value={0.85}>Mniejsze</option><option value={1}>Standard</option><option value={1.2}>Większe</option>
              </select>
            </Field>
          </div>
        </>)
        : (
          <div className="flex flex-wrap gap-2">
            <span className="self-center text-[11px] text-foreground/55">Układ:</span>
            {[["kinowy", "Kinowy (okładka obok)"], ["centralny", "Centralny"]].map(([k, l]) => <button key={k} type="button" onClick={() => setK({ uklad: k })} className={chip(c.uklad === k)}>{l}</button>)}
          </div>
        )}
    </Card>
    <Card n={3} title={`KODY QR (DO ${MAX_KODY})`} note="Duże kody z podpisem na dole ekranu — także w przerwie, jeśli włączysz.">
      <ListEditor items={c.kody || []} max={MAX_KODY} empty={{ url: "", opis: "" }} onChange={(kody) => setK({ kody })} addLabel="Dodaj kod QR"
        render={(it, set) => (<>
          <input className={inp} value={it.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://exmortis.pl/…" aria-label="Adres kodu QR" />
          {it.url && !httpsOk(it.url) && <p className="text-[11px] text-amber-300">Adres powinien zaczynać się od https:// — inaczej telefon może go nie otworzyć.</p>}
          <input className={inp} value={it.opis} maxLength={60} onChange={(e) => set({ opis: e.target.value })} placeholder="Podpis, np. Następne spotkanie" aria-label="Podpis kodu QR" />
        </>)} />
      <AddSurveyQr kody={c.kody || []} onAdd={(k) => setK({ kody: [...(c.kody || []), k].slice(0, MAX_KODY) })} />
      <QrLibrary kody={c.kody || []} onAdd={(k) => setK({ kody: [...(c.kody || []), k].slice(0, MAX_KODY) })} />
      <div className="space-y-2 pt-1">
        <p className="text-[11px] text-foreground/55">Media społecznościowe (małe kody)</p>
        {SOCIAL.map((sp) => {
          const on = (c.social || []).find((x) => x.siec === sp.siec);
          const setSoc = (next) => setK({ social: SOCIAL.map((x) => (x.siec === sp.siec ? next : (c.social || []).find((y) => y.siec === x.siec))).filter(Boolean) });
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
    </Card>
    <Card n={4} title={`OGŁOSZENIA (DO ${MAX_OGLOSZENIA})`} note="Możesz wybrać, gdzie się pokażą i do kiedy — po tej dacie znikną same, także w zapisanym szablonie.">
      <ListEditor items={c.ogloszenia || []} max={MAX_OGLOSZENIA} empty={{ tytul: "", tekst: "", gdzie: "oba", do: "" }} onChange={(ogloszenia) => setK({ ogloszenia })} addLabel="Dodaj ogłoszenie"
        render={(it, set) => (<>
          <input className={inp} value={it.tytul} maxLength={80} onChange={(e) => set({ tytul: e.target.value })} placeholder="Np. Następny Wieczór powrotu — 17 grudnia, 20:00" aria-label="Tytuł ogłoszenia" />
          <textarea rows={2} className={inp} value={it.tekst} maxLength={180} onChange={(e) => set({ tekst: e.target.value })} placeholder="Krótki opis (opcjonalnie)" aria-label="Treść ogłoszenia" />
          <div className="grid grid-cols-2 gap-2">
            <select className={`${sel} !py-1.5 text-xs`} value={it.gdzie || "oba"} onChange={(e) => set({ gdzie: e.target.value })} aria-label="Gdzie pokazać ogłoszenie">
              <option value="oba">Przerwa i zakończenie</option><option value="przerwa">Tylko przerwa</option><option value="koniec">Tylko zakończenie</option>
            </select>
            <input type="date" className={`${inp} !py-1.5 text-xs`} value={it.do || ""} onChange={(e) => set({ do: e.target.value })} aria-label="Pokazuj do (opcjonalnie)" title="Pokazuj do (opcjonalnie)" />
          </div>
          {it.do && it.do < todayWarsaw() && <p className="text-[11px] text-amber-300">Termin minął — ogłoszenie nie jest pokazywane.</p>}
        </>)} />
    </Card>
    <Card n={5} title="PODZIĘKOWANIE">
      <Field label="Nagłówek"><input className={inp} value={c.naglowek} onChange={(e) => setK({ naglowek: e.target.value })} /></Field>
      <Field label="Tekst"><textarea rows={3} className={inp} value={c.tekst} onChange={(e) => setK({ tekst: e.target.value })} /></Field>
    </Card>
    <More label="Więcej ustawień: co pokazać">
      <div className="grid grid-cols-2 gap-2">
        {[["nazwa", "Nazwa spotkania"], ["qr", "Kody QR"], ["ogloszenia", "Ogłoszenia"], ["social", "Media społecznościowe"], ["opis_utworu", "Opis utworu"], ["adres", "Adres strony"]]
          .map(([k, l]) => <Toggle key={k} label={l} value={c.pokaz[k]} onChange={(v) => setPokaz(k, v)} />)}
      </div>
    </More>
  </>);
}

// Historia spotkań (zapis w tej przeglądarce): przebieg nadawania — ekrany, przerwy, utwory, komunikaty.
function HistoryCard() {
  const [list, setList] = useState(() => readHistory());
  const [open, setOpen] = useState("");
  const t = (ms) => new Date(ms).toLocaleTimeString("pl-PL", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" });
  const csv = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([historyCsv(list)], { type: "text/csv;charset=utf-8" }));
    a.download = "studio-historia-spotkan.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const clear = async () => { if (await confirmDialog("Usunąć historię spotkań z tej przeglądarki? Tej operacji nie można cofnąć.", "Usuń historię")) { clearHistory(); setList([]); } };
  return (
    <More label={`Historia spotkań (${list.length})`}>
      {!list.length && <p className="text-[11px] text-foreground/45">Po pierwszym nadawaniu zobaczysz tu jego przebieg: ekrany, przerwy, utwory i komunikaty (próby się nie zapisują).</p>}
      {list.map((s) => {
        const mins = s.end ? Math.round((s.end - s.start) / 60000) : null;
        const breaks = s.events.filter((e) => e.ev === "przerwa");
        return (
          <div key={s.id} className="border hairline">
            <button type="button" onClick={() => setOpen(open === s.id ? "" : s.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-xs hover:text-[#C9A24A]">
              <span className="min-w-0 flex-1 truncate">{s.tytul} <span className="text-foreground/45">· {new Date(s.start).toLocaleDateString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short" })} {t(s.start)}{s.end ? `–${t(s.end)}` : " (trwa)"}</span></span>
              <span className="shrink-0 text-foreground/45">{mins != null ? `${mins} min` : ""}{breaks.length ? ` · przerwy: ${breaks.map((b) => `${b.v} min`).join(", ")}` : ""}</span>
            </button>
            {open === s.id && (
              <ol className="max-h-56 overflow-y-auto border-t hairline px-3 py-2 text-[11px] text-foreground/65 space-y-0.5">
                {s.events.map((e, i) => <li key={i}><span className="tabular-nums text-foreground/40">{t(e.at)}</span> · {evLabel(e)}</li>)}
              </ol>
            )}
          </div>
        );
      })}
      {list.length > 0 && (
        <div className="flex gap-2">
          <button type="button" onClick={csv} className={btn}><Download className="h-4 w-4" /> Pobierz CSV</button>
          <button type="button" onClick={clear} className={`${btn} hover:!border-red-500/70`}>Wyczyść historię</button>
        </div>
      )}
    </More>
  );
}

// ——— ④ Wygląd i dźwięk ———
function WygladCards() {
  const { cfg, setCfg, setMsg } = useStudio();
  const [busy, setBusy] = useState("");
  const setLook = (patch) => setCfg((c) => ({ ...c, wyglad: { ...c.wyglad, ...patch } }));
  const setMu = (patch) => setCfg((x) => ({ ...x, muzyka: { ...x.muzyka, ...patch } }));
  const upImg = async (file, key) => {
    setBusy(key);
    try { const { file_url } = await base44.integrations.Core.UploadPublicFile({ file }); setLook({ [key]: file_url }); } catch { setMsg("Nie udało się wgrać obrazu."); }
    setBusy("");
  };
  const num = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
  return (<>
    <Card n={1} title="MOTYW">
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(THEMES).map(([k, t]) => (
          <button key={k} type="button" onClick={() => setLook({ motyw: k })} className={`text-left border p-2 ${cfg.wyglad.motyw === k ? "border-[#C9A24A]" : "hairline"}`}>
            <span className="block h-8 rounded-sm mb-1.5" style={{ background: t.bg }} />
            <span className="text-xs">{t.label}</span><span className="block text-[10px] text-foreground/45">{t.note}</span>
          </button>
        ))}
      </div>
    </Card>
    <Card n={2} title="TŁO, LOGO I WIELKOŚĆ TEKSTÓW">
      <Field label="Własne zdjęcie w tle">
        <input type="file" accept="image/*" className="block text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) upImg(f, "tlo"); e.target.value = ""; }} />
      </Field>
      {cfg.wyglad.tlo && <button type="button" className="text-xs text-foreground/50 hover:text-red-400" onClick={() => setLook({ tlo: "" })}>Usuń zdjęcie tła</button>}
      <More label="Osobne tło dla etapu">
        {SCREENS.map((s) => <ImagePick key={s.key} label={s.label} value={cfg.wyglad.tla?.[s.key] || ""} onChange={(v) => setLook({ tla: { ...(cfg.wyglad.tla || {}), [s.key]: v } })} />)}
        <p className="text-[10px] text-foreground/40">Puste — etap używa wspólnego tła albo motywu.</p>
      </More>
      <Field label={`Przyciemnienie tła: ${cfg.wyglad.przyciemnienie}%`}><input type="range" min={0} max={90} value={cfg.wyglad.przyciemnienie} onChange={(e) => setLook({ przyciemnienie: Number(e.target.value) })} className="w-full accent-[#C9A24A]" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Wielkość tekstów">
          <select className={sel} value={cfg.wyglad.skala_tekstu} onChange={(e) => setLook({ skala_tekstu: Number(e.target.value) })}>
            <option value={0.9}>Mniejsze</option><option value={1}>Standard</option><option value={1.12}>Większe</option>
          </select>
        </Field>
        <Field label="Wielkość logo">
          <select className={sel} value={cfg.wyglad.skala_logo} onChange={(e) => setLook({ skala_logo: Number(e.target.value) })}>
            <option value={0.8}>Mniejsze</option><option value={1}>Standard</option><option value={1.25}>Większe</option>
          </select>
        </Field>
      </div>
      <Field label="Własne logo (opcjonalnie)">
        <input type="file" accept="image/*" className="block text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) upImg(f, "logo"); e.target.value = ""; }} />
      </Field>
      {cfg.wyglad.logo && <button type="button" className="text-xs text-foreground/50 hover:text-red-400" onClick={() => setLook({ logo: "" })}>Przywróć logo EXMORTIS</button>}
      {busy && <p className="text-xs text-foreground/50">Wgrywam…</p>}
    </Card>
    <Card n={3} title="DŹWIĘK (WSPÓLNY DLA ETAPÓW)">
      <div className="grid grid-cols-3 gap-3">
        <Field label="Wejście muzyki (s)" hint="płynne narastanie"><input type="number" min={0} max={15} className={inp} value={cfg.muzyka.wejscie_s} onChange={(e) => setMu({ wejscie_s: num(e.target.value, 15) })} /></Field>
        <Field label="Wyciszanie (s)" hint="przed końcem odliczania"><input type="number" min={0} max={60} className={inp} value={cfg.muzyka.wycisz_s} onChange={(e) => setMu({ wycisz_s: num(e.target.value, 60) })} /></Field>
        <Field label="Przejście (s)" hint="przenikanie utworów, 0 — bez"><input type="number" min={0} max={12} className={inp} value={cfg.muzyka.przejscie_s} onChange={(e) => setMu({ przejscie_s: num(e.target.value, 12) })} /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Toggle label="Gong na koniec odliczania" value={cfg.muzyka.gong} onChange={(v) => setMu({ gong: v })} />
        <button type="button" onClick={() => playGong(0.8)} className={`${btn} !min-h-8`}>Posłuchaj gongu</button>
      </div>
    </Card>
    <HistoryCard />
  </>);
}

