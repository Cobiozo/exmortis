import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { studioCall } from "@/api/studioRoom";
import StudioRoom from "@/components/studio/StudioRoom";
import { useAuth } from "@/lib/AuthContext";
import { Radio, RefreshCw, Copy, Check, MonitorPlay, Pencil } from "lucide-react";

// EXLIVE — webinary i spotkania online (17.12.2026). Lista spotkań online z ich stanem, zapisami, obecnością
// i linkiem dla uczestników; pokój otwiera się z karty (silnik pokoju: studioRoom, informatyk).
const TABS = [["nadchodzace", "Nadchodzące"], ["zakonczone", "Zakończone"]];

function badge(ev) {
  if (ev.status === "Odwołane") return ["Odwołany", "border-red-800 text-red-300"];
  if (ev.status === "Szkic") return ["Szkic", "border-white/20 text-white/70"];
  if (ev.room_status === "live") return ["Na żywo", "border-red-500 text-[#F5EFE1] bg-red-900/30"];
  if (ev.room_status === "ended" || ev.past) return ["Zakończony", "border-white/20 text-white/60"];
  if (ev.room_status === "waiting") return ["Pokój otwarty", "border-[#C9A24A] text-[#E6C57C]"];
  return ["Nadchodzący", "border-[#C9A24A]/60 text-[#E6C57C]"];
}
const when = (iso) => (iso ? new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "bez daty");

function CopyLink({ url, label }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex items-center gap-2 border hairline px-3 py-2 min-w-0">
      <div className="min-w-0 flex-1">
        <div className="technical text-[10px] text-foreground/60">{label}</div>
        <div className="font-mono text-xs truncate">{url}</div>
      </div>
      <button type="button" className="btn-ghost min-h-[40px]" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }).catch(() => {}); }}>
        {ok ? <Check size={16} /> : <Copy size={16} />} {ok ? "Skopiowano" : "Kopiuj"}
      </button>
    </div>
  );
}

function EventCard({ ev, onOpen, busy }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(ev.mode === "webinar" ? "meeting" : "broadcast");
  const [lobby, setLobby] = useState(true);
  const [capacity, setCapacity] = useState(Math.min(100, Number(ev.capacity) || 100));
  const [label, cls] = badge(ev);
  const zoom = ev.platform === "zoom";
  const ended = ev.room_status === "ended";
  const url = `${window.location.origin}/spotkania/${ev.slug}/dolacz`;
  return (
    <section className={`border hairline p-5 space-y-4 ${ev.room_status === "live" ? "border-[#C9A24A]/60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="shop-heading text-xl text-[#F5EFE1] mr-2">{ev.title}</h3>
        <span className={`technical text-[10px] border rounded-full px-2 py-1 ${cls}`}>{label}</span>
        <span className="technical text-[10px] border rounded-full px-2 py-1 border-white/20">{zoom ? "Zoom (awaryjnie)" : "EXLIVE"}</span>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-foreground/70">
        <span>{when(ev.start_datetime)}</span>
        <span>{ev.duration_minutes || 60} min</span>
        <span className="text-foreground/85">Zapisani {ev.registered ?? 0}{ev.capacity ? ` / ${ev.capacity}` : ""}</span>
        {(ev.past || ev.room_status) && <span>Obecni {ev.attended ?? 0}</span>}
      </div>
      {ev.slug && ev.status !== "Szkic" && <CopyLink url={url} label="Link dla uczestników (osobisty link przychodzi w e-mailu)" />}
      {zoom && <p className="text-sm text-amber-200">To spotkanie jest ustawione na Zoom. Uczestnicy trafią do Zooma — pokoju EXLIVE nie otwierasz.</p>}
      <div className="flex flex-wrap gap-2">
        {!zoom && !ended && ev.status !== "Odwołane" && (
          ev.room_status ? (
            <button className="btn-relic" disabled={busy} onClick={() => onOpen(ev.slug, {})}>Wejdź jako prowadzący</button>
          ) : (
            <button className="btn-relic" onClick={() => setOpen((v) => !v)}>{open ? "Zwiń" : "Otwórz pokój"}</button>
          )
        )}
        <Link to="/admin/studio" className="btn-ghost"><MonitorPlay size={16} /> Studio spotkań</Link>
        <Link to="/admin/spotkania" className="btn-ghost"><Pencil size={16} /> Edytuj w Spotkaniach</Link>
      </div>
      {open && !ev.room_status && (
        <div className="border hairline p-4 space-y-3">
          <fieldset className="space-y-2">
            <legend className="text-sm mb-1">Tryb pokoju</legend>
            <label className="flex gap-2 items-center"><input type="radio" name={`mode-${ev.id}`} checked={mode === "broadcast"} onChange={() => setMode("broadcast")} /> Webinar — prowadzący i widzowie</label>
            <label className="flex gap-2 items-center"><input type="radio" name={`mode-${ev.id}`} checked={mode === "meeting"} onChange={() => setMode("meeting")} /> Spotkanie — kamery i mikrofony uczestników</label>
          </fieldset>
          <label className="flex gap-2 items-center"><input type="checkbox" checked={lobby} onChange={(e) => setLobby(e.target.checked)} /> Poczekalnia z ręcznym wpuszczaniem</label>
          <label className="block text-sm">Limit jednoczesnych uczestników
            <input type="number" min="2" max="100" value={capacity} onChange={(e) => setCapacity(e.target.value)} className="bg-transparent border hairline p-2 ml-2 w-24" />
          </label>
          <button className="btn-relic" disabled={busy} onClick={() => onOpen(ev.slug, { mode, lobby, capacity })}>{busy ? "Łączenie…" : "Otwórz pokój prowadzącego"}</button>
        </div>
      )}
    </section>
  );
}

export default function ExlivePanel() {
  const { user } = useAuth();
  const [events, setEvents] = useState(null);
  const [tab, setTab] = useState("nadchodzace");
  const [initial, setInitial] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError("");
    Promise.all([
      base44.functions.invoke("eventsAdmin", { action: "list" }).then((r) => r.data?.events || []),
      studioCall("admin_events").then((d) => d.items || []).catch(() => []),
    ]).then(([all, rooms]) => {
      const byId = new Map(rooms.map((r) => [String(r.id), r]));
      const now = Date.now();
      setEvents(all.filter((e) => e.format === "Online").map((e) => {
        const r = byId.get(String(e.id));
        const end = e.start_datetime ? Date.parse(e.start_datetime) + ((Number(e.duration_minutes) || 60) + 30) * 60000 : 0;
        return { ...e, room_status: r?.room_status || null, mode: r?.mode || null, past: !!end && end < now };
      }));
    }).catch((e) => setError(e.message || "Nie udało się wczytać spotkań."));
  };
  useEffect(() => { if (user?.role === "admin") load(); }, [user?.role]);

  const list = useMemo(() => {
    if (!events) return [];
    const done = (e) => e.room_status === "ended" || e.past || e.status === "Odwołane";
    const xs = events.filter((e) => (tab === "zakonczone" ? done(e) : !done(e)));
    return xs.sort((a, b) => (tab === "zakonczone" ? -1 : 1) * (Date.parse(a.start_datetime || 0) - Date.parse(b.start_datetime || 0)));
  }, [events, tab]);

  const open = async (slug, opts) => {
    setBusy(true); setError("");
    try { setInitial(await studioCall("host", { slug, ...opts })); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (user?.role !== "admin") return <p>EXLIVE jest dostępne dla administratora.</p>;
  if (initial) return <StudioRoom key={initial.session} initial={initial} onExit={() => { setInitial(null); load(); }} />;
  return (
    <div className="space-y-5 max-w-4xl">
      <header className="flex items-start gap-3">
        <Radio className="gold-text mt-1" />
        <div className="flex-1">
          <h2 className="relic-heading text-2xl">EXLIVE</h2>
          <p className="text-sm text-foreground/60">Webinary i spotkania online w EXMORTIS. Odliczanie, przerwę i zakończenie przygotujesz w <Link className="underline" to="/admin/studio">Studiu spotkań</Link> — w pokoju pokażesz je przyciskiem „Pokaż scenę uczestnikom”.</p>
        </div>
        <button className="btn-ghost" onClick={load} aria-label="Odśwież"><RefreshCw size={17} /></button>
      </header>
      <div role="tablist" className="flex gap-2">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "btn-relic" : "btn-ghost"} onClick={() => setTab(k)}>{l}</button>
        ))}
        <Link to="/admin/spotkania" className="btn-ghost ml-auto">+ Nowe spotkanie</Link>
      </div>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {events === null ? <p className="technical text-xs gold-text">WCZYTUJĘ…</p>
        : list.length === 0 ? <p className="text-foreground/60">{tab === "zakonczone" ? "Brak zakończonych spotkań online." : "Brak nadchodzących spotkań online. Dodaj je w Spotkaniach (forma: Online)."}</p>
        : list.map((ev) => <EventCard key={ev.id} ev={ev} busy={busy} onOpen={open} />)}
    </div>
  );
}
