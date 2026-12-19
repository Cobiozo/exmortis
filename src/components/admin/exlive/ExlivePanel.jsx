import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { studioCall } from "@/api/studioRoom";
import StudioRoom from "@/components/studio/StudioRoom";
import { ROZMOWA_TAG } from "@/components/studio/rozmowa";
import { MAIL_KINDS } from "@/lib/useMailStatus";
import { useAuth } from "@/lib/AuthContext";
import { Radio, RefreshCw, Copy, Check, MonitorPlay, Pencil, Share2, BarChart3, Mail, FolderDown } from "lucide-react";
import { canPickFolder, clearFolder, getFolder, pickFolder, SUGGESTED_FOLDER } from "@/lib/recordingFolder";

// EXLIVE — webinary i spotkania online (17.12.2026). Lista spotkań online z ich stanem, zapisami, obecnością
// i linkiem dla uczestników; pokój otwiera się z karty (silnik pokoju: studioRoom, informatyk).
const TABS = [["nadchodzace", "Nadchodzące"], ["zakonczone", "Zakończone"], ["pokoj", "Mój pokój"], ["rozmowy", "Prośby o rozmowę"]];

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

// Link udostępnienia: bezpośrednie wejście dla dowolnej osoby (imię → poczekalnia → wpuszczasz). Można unieważnić.
function ShareLink({ slug }) {
  const [st, setSt] = useState(null);
  const [err, setErr] = useState("");
  const call = (action) => studioCall(action, { slug }).then(setSt).catch((e) => setErr(e.response?.data?.error || e.message));
  if (!st) return <button type="button" className="btn-ghost" onClick={() => call("share_get")}><Share2 size={16} /> Udostępnij link</button>;
  return (
    <div className="w-full border hairline p-3 space-y-2">
      {st.active ? <CopyLink url={`${window.location.origin}/spotkania/${st.slug}/dolacz?g=${st.token}`} label="Link bezpośredni dla dowolnej osoby — wejście przez poczekalnię" />
        : <p className="text-sm text-foreground/70">Link bezpośredni jest wyłączony.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost text-[11px]" onClick={() => call("share_create")}>{st.active ? "Unieważnij i utwórz nowy" : "Utwórz link"}</button>
        {st.active && <button type="button" className="btn-ghost text-[11px]" onClick={() => call("share_off")}>Wyłącz link</button>}
        <button type="button" className="btn-ghost text-[11px]" onClick={() => setSt(null)}>Zwiń</button>
      </div>
      {err && <p role="alert" className="text-red-400 text-sm">{err}</p>}
    </div>
  );
}

// Jednorazowe zaproszenia: link /pokoj/<adres>?z=… wpuszcza do poczekalni jednej rozmowy; po użyciu działa tylko
// do ponownego wejścia w tej samej rozmowie. Ważność liczona do pierwszego użycia.
const INV_HOURS = [[24, "24 godziny"], [72, "3 dni"], [168, "7 dni"], [336, "14 dni"]];
const invState = (i) => (!i.active ? ["Odwołane", "border-white/20 text-white/50"] : i.used_at ? ["Użyte", "border-white/20 text-white/60"]
  : Date.parse(i.expires_at) < Date.now() ? ["Wygasło", "border-white/20 text-white/50"] : ["Aktywne", "border-[#C9A24A] text-[#E6C57C]"]);
function Invites() {
  const [d, setD] = useState(null);
  const [label, setLabel] = useState("");
  const [hours, setHours] = useState(72);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const call = (action, extra = {}) => { setBusy(true); return studioCall(action, extra).then((r) => { setD(r); setErr(""); return r; }).catch((e) => setErr(e.response?.data?.error || e.message)).finally(() => setBusy(false)); };
  useEffect(() => { call("invite_list"); }, []);
  const create = async (e) => { e.preventDefault(); const r = await call("invite_create", { label, hours: Number(hours) }); if (r) setLabel(""); };
  const url = (t) => `${window.location.origin}/pokoj/${d?.slug}?z=${t}`;
  const when2 = (s) => new Date(s).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <section className="border hairline p-5 space-y-4">
      <h3 className="shop-heading text-lg text-[#F5EFE1]">Jednorazowe zaproszenia</h3>
      <p className="text-sm text-foreground/70">Link dla jednej osoby i jednej rozmowy. Osoba i tak czeka w poczekalni, a w poczekalni widzisz, z którego zaproszenia przyszła. Po zerwaniu połączenia wejdzie ponownie tylko do tej samej rozmowy.</p>
      <form onSubmit={create} className="flex flex-wrap items-end gap-3">
        <label className="text-sm flex flex-col gap-1">Dla kogo (widzisz tylko Ty)
          <input className="bg-transparent border hairline p-2 w-56" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="np. Anna, konsultacja" />
        </label>
        <label className="text-sm flex flex-col gap-1">Ważne
          <select className="bg-black border hairline p-2" value={hours} onChange={(e) => setHours(e.target.value)}>
            {INV_HOURS.map(([h, l]) => <option key={h} value={h}>{l}</option>)}
          </select>
        </label>
        <button className="btn-relic" disabled={busy || !label.trim()}>Utwórz zaproszenie</button>
      </form>
      {err && <p role="alert" className="text-red-400 text-sm">{err}</p>}
      {d?.items?.length > 0 && (
        <ul className="space-y-2">
          {d.items.map((i) => {
            const [l, cls] = invState(i);
            const live = l === "Aktywne";
            return (
              <li key={i.id} className="border hairline p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="text-[#F5EFE1]">{i.label}</span>
                  <span className={`technical text-[10px] border rounded-full px-2 py-0.5 ${cls}`}>{l}</span>
                  <span className="text-foreground/55">{i.used_at ? `użyte ${when2(i.used_at)}` : `ważne do ${when2(i.expires_at)}`}</span>
                  {i.active && <button type="button" className="btn-ghost text-[11px] ml-auto" disabled={busy} onClick={() => call("invite_revoke", { id: i.id })}>Odwołaj</button>}
                </div>
                {live && <CopyLink url={url(i.token)} label="Link jednorazowy — wyślij tylko tej osobie" />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// Mój pokój: stały adres /pokoj/…, każda rozmowa to nowa sesja; goście czekają w poczekalni.
function PersonalRoom({ onEnter, busy }) {
  const [p, setP] = useState(null);
  const [slug, setSlug] = useState("");
  const [max, setMax] = useState(2);
  const [err, setErr] = useState("");
  const call = (action, extra = {}) => studioCall(action, extra).then((d) => { setP(d); setSlug(d.slug || ""); setMax(d.max_participants || 2); setErr(""); }).catch((e) => setErr(e.response?.data?.error || e.message));
  useEffect(() => { call("personal_get"); }, []);
  if (!p) return <p className="technical text-xs gold-text">WCZYTUJĘ…</p>;
  const url = p.slug ? `${window.location.origin}/pokoj/${p.slug}` : "";
  return (
    <section className="border hairline p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="shop-heading text-xl text-[#F5EFE1] mr-2">Mój pokój</h3>
        <span className={`technical text-[10px] border rounded-full px-2 py-1 ${p.open ? "border-[#C9A24A] text-[#E6C57C]" : "border-white/20 text-white/60"}`}>{p.open ? "Otwarty" : "Zamknięty"}</span>
      </div>
      <p className="text-sm text-foreground/70">Stały adres do wysłania komukolwiek. Osoba wpisuje imię i czeka w poczekalni — wpuszczasz ją w pokoju. Każde otwarcie to nowa, osobna rozmowa.</p>
      {url && <CopyLink url={url} label="Stały link do Twojego pokoju" />}
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm flex flex-col gap-1">Adres: /pokoj/
          <input className="bg-transparent border hairline p-2 w-48" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} placeholder="dawid" />
        </label>
        <label className="text-sm flex flex-col gap-1">Limit osób
          <input type="number" min="2" max="100" className="bg-transparent border hairline p-2 w-24" value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
        <button type="button" className="btn-ghost" onClick={() => call("personal_save", { slug, max_participants: Number(max) })}>Zapisz</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {p.slug && (p.open
          ? <><button className="btn-relic" disabled={busy} onClick={() => onEnter("personal_host", p.slug)}>Wejdź do pokoju</button>
              <button className="btn-ghost" onClick={() => call("personal_close")}>Zamknij pokój</button></>
          : <button className="btn-relic" disabled={busy} onClick={() => onEnter("personal_open", p.slug)}>Otwórz pokój</button>)}
      </div>
      <p className="text-xs text-foreground/55">Zmiana adresu unieważnia poprzedni link. Gdy pokój jest zamknięty, nikt nie wejdzie — nawet z linkiem.</p>
      {err && <p role="alert" className="text-red-400 text-sm">{err}</p>}
      {p.slug && <Invites />}
    </section>
  );
}

// Statystyki spotkania (eventsAdmin exliveStats): same liczby — bez treści rozmów i bez danych osób. Eksport CSV tych samych liczb.
const STAT_ROWS = [
  ["registered", "Zapisani"], ["attended", "Obecni (wejście z zapisu)"], ["guests_in", "Goście z linku udostępnienia"],
  ["unique_in", "Uczestnicy w pokoju (bez prowadzącego)"], ["max_concurrent", "Najwięcej osób naraz"], ["avg_minutes", "Średni czas obecności (min)"],
  ["j_before", "Weszli przed startem"], ["j_0_10", "Weszli w pierwszych 10 min"], ["j_10_30", "Weszli 10–30 min po starcie"], ["j_after_30", "Weszli po 30 min"],
  ["chat", "Wiadomości na czacie"], ["questions", "Pytania"], ["reactions", "Reakcje"], ["writers", "Osoby piszące"],
  ["polls", "Ankiety"], ["voters", "Osoby głosujące"], ["cta_clicks", "Kliknięcia w przycisk akcji (w dniu spotkania)"], ["contact_requests", "Prośby o rozmowę (do 2 dni po)"], ["removed", "Usunięci z pokoju"],
];
// Wysyłki spotkania (eventsAdmin exliveMails): potwierdzenia, przypomnienia, nagrania — ile wysłanych, w kolejce, z błędem.
const MAIL_ST = { wyslany: "wysłane", kolejka: "w kolejce", blad: "błąd", pominiety: "pominięte" };
function EventMails({ ev }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const load = () => base44.functions.invoke("eventsAdmin", { action: "exliveMails", id: ev.id })
    .then((r) => { if (r.data?.error) throw new Error(r.data.error); setD(r.data); setErr(""); })
    .catch((e) => setErr(e.response?.data?.error || e.message));
  const toggle = () => { if (!open && !d) load(); setOpen((v) => !v); };
  const kinds = d ? [...new Set(d.summary.map((r) => r.kind))] : [];
  const bad = d ? d.summary.filter((r) => r.status === "blad").reduce((a, r) => a + r.n, 0) : 0;
  return (
    <div className="space-y-3">
      <button type="button" className="btn-ghost" onClick={toggle}><Mail size={16} /> {open ? "Zwiń wysyłki" : "Wysyłki"}{bad ? ` · błędy: ${bad}` : ""}</button>
      {open && (
        <div className="border hairline p-4 space-y-3 text-sm">
          {!d && !err && <p className="technical text-xs gold-text">WCZYTUJĘ…</p>}
          {err && <p role="alert" className="text-red-400">{err}</p>}
          {d && kinds.length === 0 && <p className="text-foreground/60">Jeszcze nic nie wysłano.</p>}
          {d && kinds.length > 0 && (
            <ul className="space-y-1">
              {kinds.map((k) => (
                <li key={k} className="flex flex-wrap gap-x-4">
                  <span className="text-[#F5EFE1] w-56">{MAIL_KINDS[k] || k}</span>
                  {d.summary.filter((r) => r.kind === k).map((r) => (
                    <span key={r.status} className={r.status === "blad" ? "text-red-300" : "text-foreground/70"}>{MAIL_ST[r.status] || r.status}: {r.n}</span>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {d?.problems?.length > 0 && (
            <div className="space-y-1">
              <p className="technical text-[10px] text-foreground/50">DO SPRAWDZENIA</p>
              {d.problems.map((p, i) => (
                <p key={i} className="text-xs text-foreground/70">{p.email} · {MAIL_KINDS[p.kind] || p.kind} · {MAIL_ST[p.status] || p.status}{p.blad ? ` — ${p.blad}` : ""}</p>
              ))}
              <p className="text-xs text-foreground/55">Maile w kolejce wychodzą same przy kolejnym przebiegu. Pełny dziennik: Ustawienia strony → Dziennik wysyłek.</p>
            </div>
          )}
          {d && <button type="button" className="btn-ghost text-[11px]" onClick={load}><RefreshCw size={14} /> Odśwież</button>}
        </div>
      )}
    </div>
  );
}

function EventStats({ ev }) {
  const [s, setS] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const load = () => base44.functions.invoke("eventsAdmin", { action: "exliveStats", id: ev.id })
    .then((r) => { if (r.data?.error) throw new Error(r.data.error); setS(r.data.stats || {}); setErr(""); })
    .catch((e) => setErr(e.response?.data?.error || e.message));
  const toggle = () => { if (!open && !s) load(); setOpen((v) => !v); };
  const pct = s && s.registered ? Math.round((100 * (s.attended || 0)) / s.registered) : null;
  const mins = s?.started_at && s?.ended_at ? Math.round((new Date(s.ended_at) - new Date(s.started_at)) / 60000) : null;
  const csv = () => {
    const rows = [["Spotkanie", ev.title], ["Data", when(ev.start_datetime)], ...STAT_ROWS.map(([k, l]) => [l, s[k] ?? 0]), ["Frekwencja %", pct ?? ""], ["Czas trwania pokoju (min)", mins ?? ""]];
    const text = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    a.download = `statystyki-${ev.slug || ev.id}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div className="space-y-3">
      <button type="button" className="btn-ghost" onClick={toggle}><BarChart3 size={16} /> {open ? "Zwiń statystyki" : "Statystyki"}</button>
      {open && (
        <div className="border hairline p-4 space-y-3">
          {!s && !err && <p className="technical text-xs gold-text">WCZYTUJĘ…</p>}
          {err && <p role="alert" className="text-red-400 text-sm">{err}</p>}
          {s && (
            <>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <span>Frekwencja: <b className="text-[#F5EFE1]">{pct === null ? "—" : `${pct}%`}</b></span>
                {mins !== null && <span>Pokój otwarty: <b className="text-[#F5EFE1]">{mins} min</b></span>}
                {s.peak_at && <span>Szczyt: <b className="text-[#F5EFE1]">{new Date(s.peak_at).toLocaleTimeString("pl-PL", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" })}</b></span>}
              </div>
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm">
                {STAT_ROWS.map(([k, l]) => <div key={k} className="flex justify-between gap-3 border-b border-white/10 pb-1"><dt className="text-foreground/65">{l}</dt><dd className="font-mono text-[#F5EFE1]">{s[k] ?? 0}</dd></div>)}
              </dl>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost text-[11px]" onClick={csv}>Pobierz CSV</button>
                <button type="button" className="btn-ghost text-[11px]" onClick={load}><RefreshCw size={14} /> Odśwież</button>
              </div>
              <p className="text-xs text-foreground/55">Same liczby — bez treści rozmów i bez danych osób. Czas obecności liczony co minutę od wpuszczenia do pokoju.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Zgoda na powiadomienia systemowe o poczekalni (pokój w tle). Dźwięk i licznik w tytule karty działają bez zgody.
function NotifyToggle() {
  const has = typeof window !== "undefined" && "Notification" in window;
  const [perm, setPerm] = useState(has ? Notification.permission : "unsupported");
  if (!has) return null;
  if (perm === "granted") return <p className="text-xs text-foreground/55">Powiadomienia o poczekalni: włączone (gdy karta z pokojem jest w tle).</p>;
  if (perm === "denied") return <p className="text-xs text-foreground/55">Powiadomienia są zablokowane w przeglądarce. Zostały dźwięk i licznik w tytule karty.</p>;
  return <button type="button" className="btn-ghost text-[11px]" onClick={() => Notification.requestPermission().then(setPerm).catch(() => {})}>Włącz powiadomienia o osobach w poczekalni</button>;
}

// Folder nagrań na komputerze (19.12.2026): „Nagraj na komputer” w pokoju zapisuje plik na bieżąco do tego folderu.
// Bez wyboru — części co 5 minut do zwykłych Pobranych. Wybór zostaje na tym komputerze i w tej przeglądarce.
function RecordingFolder() {
  const [name, setName] = useState(undefined);
  const [err, setErr] = useState("");
  useEffect(() => { getFolder().then((h) => setName(h?.name || null)); }, []);
  const pick = async () => {
    setErr("");
    try { const h = await pickFolder(); if (h) setName(h.name); }
    catch (e) { setErr(e?.message || "Nie udało się wybrać folderu."); }
  };
  if (name === undefined) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border hairline px-4 py-3 text-sm">
      <FolderDown size={17} className="gold-text shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="text-[#F5EFE1]">Folder nagrań na tym komputerze: </span>
        {name ? <strong className="text-[#E6C57C]">{name}</strong> : <span className="text-foreground/60">nie wybrano — nagranie zapisze się w częściach co 5 min w Pobranych</span>}
        <span className="block text-xs text-foreground/50">{canPickFolder()
          ? `Wskazówka: w oknie wyboru utwórz w Pobranych folder „${SUGGESTED_FOLDER}”. Przeglądarka może przy nagraniu poprosić o potwierdzenie dostępu jednym kliknięciem.`
          : "Wybór folderu działa w Chrome i Edge na komputerze. W tej przeglądarce nagrania pobierają się w częściach do Pobranych."}</span>
      </span>
      {canPickFolder() && <button type="button" className="btn-ghost text-[12px]" onClick={pick}>{name ? "Zmień folder" : "Wybierz folder"}</button>}
      {name && <button type="button" className="text-xs text-foreground/50 hover:text-[#E8C547]" onClick={() => clearFolder().then(() => setName(null))}>Nie używaj folderu</button>}
      {err && <p role="alert" className="w-full text-xs text-red-400">{err}</p>}
    </div>
  );
}

// Prośby o rozmowę z przycisku „Porozmawiajmy” — wiadomości ze Skrzynki z oznaczeniem; obsługa (status, odpowiedź) w Skrzynce.
const ST = { nowa: "Nowa", w_toku: "W toku", odpowiedziana: "Odpowiedziana", zamknieta: "Zamknięta" };
function ContactRequests() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    base44.functions.invoke("adminDashboard", { action: "inbox" })
      .then((r) => setRows((r.data?.messages || []).filter((m) => String(m.message || "").startsWith(ROZMOWA_TAG))))
      .catch((e) => setErr(e.response?.data?.error || e.message));
  }, []);
  if (err) return <p role="alert" className="text-red-400 text-sm">{err}</p>;
  if (!rows) return <p className="technical text-xs gold-text">WCZYTUJĘ…</p>;
  const when2 = (d) => new Date(d).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <section className="space-y-3">
      <p className="text-sm text-foreground/70">Osoby, które po spotkaniu kliknęły „Porozmawiajmy” (przycisk akcji w pokoju). Widzisz je tylko Ty; nikt nie trafia do Listów. Odpowiadasz i zmieniasz status w <Link className="underline" to={`/admin/skrzynka?q=${encodeURIComponent("Prośba o rozmowę")}`}>Skrzynce</Link>.</p>
      {rows.length === 0 ? <p className="text-foreground/60">Na razie brak próśb o rozmowę.</p> : (
        <ul className="space-y-2">
          {rows.map((m) => {
            const first = String(m.message).split("\n")[0];
            const ev = first.includes("po spotkaniu:") ? first.split("po spotkaniu:")[1].trim() : "";
            return (
              <li key={m.id} className="border hairline p-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="text-[#F5EFE1]">{m.name || "Bez imienia"}</span>
                <span className="text-foreground/60 [overflow-wrap:anywhere]">{m.email}</span>
                {ev && <span className="text-foreground/70">{ev}</span>}
                <span className="text-foreground/50">{m.created_date ? when2(m.created_date) : ""}</span>
                <span className={`technical text-[10px] border rounded-full px-2 py-0.5 ${m.status === "nowa" ? "border-[#C9A24A] text-[#E6C57C]" : "border-white/20 text-white/60"}`}>{ST[m.status] || m.status}</span>
                {m.pilne && <span className="technical text-[10px] border rounded-full px-2 py-0.5 border-red-500 text-red-300">PILNE</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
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
        {!zoom && ev.status === "Opublikowane" && !ended && <ShareLink slug={ev.slug} />}
        <Link to="/admin/studio" className="btn-ghost"><MonitorPlay size={16} /> Studio spotkań</Link>
        <Link to="/admin/spotkania" className="btn-ghost"><Pencil size={16} /> Edytuj w Spotkaniach</Link>
      </div>
      {!zoom && (ev.past || ev.room_status) && <EventStats ev={ev} />}
      {ev.status !== "Szkic" && <EventMails ev={ev} />}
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

  const enterPersonal = async (action, slug) => {
    setBusy(true); setError("");
    try { const r = await studioCall(action, {}); setInitial({ ...r, invite_url: slug ? `${window.location.origin}/pokoj/${slug}` : "" }); }
    catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setBusy(false); }
  };

  const open = async (slug, opts) => {
    setBusy(true); setError("");
    try { const r = await studioCall("host", { slug, ...opts }); setInitial({ ...r, invite_url: `${window.location.origin}/spotkania/${slug}/dolacz` }); }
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
      <NotifyToggle />
      <RecordingFolder />
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {tab === "rozmowy" ? <ContactRequests /> : tab === "pokoj" ? <PersonalRoom onEnter={enterPersonal} busy={busy} /> : events === null ? <p className="technical text-xs gold-text">WCZYTUJĘ…</p>
        : list.length === 0 ? <p className="text-foreground/60">{tab === "zakonczone" ? "Brak zakończonych spotkań online." : "Brak nadchodzących spotkań online. Dodaj je w Spotkaniach (forma: Online)."}</p>
        : list.map((ev) => <EventCard key={ev.id} ev={ev} busy={busy} onOpen={open} />)}
    </div>
  );
}
