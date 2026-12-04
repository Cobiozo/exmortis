import React, { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { base44 } from "@/api/base44Client";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { ArrowDown, ArrowLeft, ArrowUp, BarChart3, Check, Copy, Download, Eye, Link2, Loader2, Pencil, Plus, QrCode, Smartphone, Monitor, Trash2 } from "lucide-react";
import AnkietaForm, { ThankYou } from "@/components/ankiety/AnkietaForm";
import { SZABLONY, TRYBY, STATUSY, RODZAJE, PODPOWIEDZ_TXT, ZGODA_OPCJE, ZGODA_TRESC, surveyUrl, copyTemplate } from "@/components/ankiety/szablony";

// Ankiety (3.12.2026): szablon → spotkanie lub konsultacja → pytania → podgląd → udostępnij → wyniki.
const inp = "w-full bg-transparent border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const lbl = "block text-[11px] text-foreground/55 space-y-1";
const card = "border hairline p-4 space-y-3";
const btn = "inline-flex items-center justify-center gap-2 min-h-10 px-3 text-xs border hairline hover:border-[#C9A24A]/70 transition-colors disabled:opacity-40";
const call = (action, extra = {}) => base44.functions.invoke("ankiety", { action, ...extra }).then((r) => r.data);
const errMsg = (e) => e?.response?.data?.error || "Coś poszło nie tak.";
const plWhen = (iso) => (iso ? new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const toLocalInput = (iso) => {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return p.replace(" ", "T");
};
const fromLocalInput = (v) => {
  if (!v) return null;
  // Czas polski → ISO (z przesunięciem strefy dla tej daty).
  const guess = new Date(`${v}:00Z`);
  const off = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Warsaw" })).getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(guess.getTime() - off).toISOString();
};
const STATUS_CLS = { szkic: "text-foreground/60 border-[#3A3A3C]", aktywna: "text-emerald-300 border-emerald-700/60", zamknieta: "text-amber-300 border-amber-700/60", archiwalna: "text-foreground/40 border-[#2A2A2C]" };
const Pill = ({ s }) => <span className={`text-[11px] px-2 py-0.5 border rounded-full ${STATUS_CLS[s] || ""}`}>{STATUSY[s] || s}</span>;
function Field({ label, children, hint }) { return <label className={lbl}><span>{label}</span>{children}{hint && <span className="block text-[11px] text-foreground/40">{hint}</span>}</label>; }

// Kopiowanie linku do ankiety prosto z listy (3.12.2026).
function CopyLink({ a }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(surveyUrl(a.slug)); setOk(true); setTimeout(() => setOk(false), 2000); }
    catch { window.prompt("Skopiuj adres ankiety:", surveyUrl(a.slug)); }
  };
  return (
    <button type="button" className={btn} onClick={copy} title={a.status === "aktywna" ? "Kopiuj link do ankiety" : "Kopiuj link — ankieta zadziała po opublikowaniu"}>
      {ok ? <Check className="h-4 w-4 text-emerald-300" /> : <Link2 className="h-4 w-4" />} {ok ? "Skopiowano" : "Kopiuj link"}
    </button>
  );
}

// ---------- Udostępnianie: link, QR ----------
function Share({ a }) {
  const url = surveyUrl(a.slug);
  const [qr, setQr] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { QRCode.toDataURL(url, { margin: 2, width: 1024, color: { dark: "#0A0A0A", light: "#F5EFE1" } }).then(setQr).catch(() => setQr("")); }, [url]);
  const copy = async (t, m) => { try { await navigator.clipboard.writeText(t); setMsg(m); } catch { setMsg("Skopiuj ręcznie z pola obok."); } setTimeout(() => setMsg(""), 2500); };
  return (
    <div className={card}>
      <p className="technical text-[10px] gold-text">UDOSTĘPNIJ</p>
      {a.status !== "aktywna" && <p className="text-xs text-amber-300">Ankieta nie jest aktywna — uczestnicy zobaczą „Nie ma takiej ankiety” albo „zamknięta”.</p>}
      <div className="flex flex-wrap items-start gap-4">
        {qr && <img src={qr} alt={`Kod QR do ankiety ${a.tytul}`} className="h-36 w-36 rounded" />}
        <div className="min-w-0 flex-1 space-y-2">
          <input readOnly value={url} className={`${inp} font-mono`} onFocus={(e) => e.target.select()} aria-label="Adres ankiety" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => copy(url, "Adres skopiowany.")}><Copy className="h-4 w-4" /> Kopiuj adres</button>
            <button type="button" className={btn} onClick={() => copy(`Dziękuję za dzisiejsze spotkanie. Jeśli masz 2 minuty — ankieta: ${url}${a.kod ? " (w podziękowaniu kod 15 zł do Skarbca)" : ""}`, "Wiadomość na czat skopiowana.")}><Copy className="h-4 w-4" /> Kopiuj wiadomość na czat</button>
            {qr && <a className={btn} href={qr} download={`ankieta-${a.slug}.png`}><Download className="h-4 w-4" /> Pobierz QR (PNG)</a>}
          </div>
          <p className="text-[11px] text-foreground/50">Na ekran Zakończenia lub Przerwy: Studio spotkań → krok ③ Zakończenie → Kody QR → „+ Kod QR ankiety”.</p>
          {msg && <p role="status" className="text-xs text-emerald-300">{msg}</p>}
        </div>
      </div>
    </div>
  );
}

// ---------- Edytor pytania ----------
function QuestionEditor({ q, i, all, set, move, remove }) {
  const others = all.filter((x, j) => j < i && (x.typ === "skala" || x.typ === "jeden"));
  return (
    <div className="border hairline p-3 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-xs gold-text w-6">{i + 1}.</span>
        <input className={inp} value={q.tresc} maxLength={240} onChange={(e) => set({ tresc: e.target.value })} aria-label={`Treść pytania ${i + 1}`} />
        <select className={`${inp} !w-36 bg-[#0A0A0B]`} value={q.typ === "tekst" && q.dlugi ? "dlugi" : q.typ} onChange={(e) => (e.target.value === "dlugi" ? set({ typ: "tekst", dlugi: true }) : e.target.value === "zgoda" ? set({ typ: "zgoda", dlugi: undefined, tresc: q.tresc || ZGODA_TRESC }) : set({ typ: e.target.value, dlugi: undefined }))} aria-label="Typ pytania">
          <option value="skala">Skala 1–5</option><option value="jeden">Jednokrotny wybór</option><option value="wiele">Wielokrotny wybór</option><option value="tekst">Krótki tekst</option><option value="dlugi">Długi tekst</option><option value="zgoda">Zgoda na publikację</option>
        </select>
      </div>
      {q.typ === "skala" && (
        <div className="grid grid-cols-3 gap-2">
          <input className={inp} value={q.min_l || ""} onChange={(e) => set({ min_l: e.target.value })} placeholder="Opis 1, np. Wcale" aria-label="Opis 1" />
          <input className={inp} value={q.max_l || ""} onChange={(e) => set({ max_l: e.target.value })} placeholder="Opis 5, np. Bardzo" aria-label="Opis 5" />
          <input className={inp} value={q.pomin || ""} onChange={(e) => set({ pomin: e.target.value || undefined })} placeholder="Dodatkowa opcja (np. Wolę pominąć)" aria-label="Dodatkowa opcja" />
        </div>
      )}
      {(q.typ === "jeden" || q.typ === "wiele") && (
        <>
          <textarea rows={Math.min(8, (q.opcje || []).length + 1)} className={inp} value={(q.opcje || []).join("\n")} onChange={(e) => set({ opcje: e.target.value.split("\n") })} aria-label="Odpowiedzi, każda w osobnej linii" placeholder="Każda odpowiedź w osobnej linii" />
          <div className="flex flex-wrap gap-4 text-xs text-foreground/70">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#C9A24A]" checked={!!q.inne} onChange={(e) => set({ inne: e.target.checked ? "Coś innego" : undefined })} />„Coś innego” z polem</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#C9A24A]" checked={!!q.doprecyzuj} onChange={(e) => set({ doprecyzuj: e.target.checked ? "Możesz doprecyzować (opcjonalnie)" : undefined })} />Pole „doprecyzuj”</label>
          </div>
        </>
      )}
      {q.typ === "zgoda" && (
        <ul className="list-disc pl-5 text-[11px] text-foreground/55 space-y-0.5">
          {Object.values(ZGODA_OPCJE).map((l) => <li key={l}>{l}</li>)}
          <li className="list-none -ml-5 text-foreground/40">Brak odpowiedzi = brak zgody. Teksty osób, które się zgodziły, zobaczysz w wynikach w sekcji „Do publikacji”.</li>
        </ul>
      )}
      {q.typ === "tekst" && <p className="text-[11px] text-foreground/45">Do {q.dlugi ? "2000" : "300"} znaków{q.dlugi ? ", duże pole na kilka akapitów" : ""}. Podpowiedź: „{q.podpowiedz || PODPOWIEDZ_TXT}”</p>}
      <div className="flex flex-wrap items-center gap-3 text-xs text-foreground/70">
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#C9A24A]" checked={!!q.wymagane} onChange={(e) => set({ wymagane: e.target.checked })} />Wymagane</label>
        {others.length > 0 && (
          <span className="flex items-center gap-2">Pokaż tylko, gdy
            <select className={`${inp} !w-auto !py-1 bg-[#0A0A0B]`} value={q.warunek?.k || ""} onChange={(e) => set({ warunek: e.target.value ? { k: e.target.value, w: q.warunek?.w || [] } : undefined })} aria-label="Warunek: pytanie">
              <option value="">zawsze</option>{others.map((o) => <option key={o.k} value={o.k}>{o.tresc.slice(0, 40)}</option>)}
            </select>
            {q.warunek?.k && <input className={`${inp} !w-36 !py-1`} value={(q.warunek.w || []).join(", ")} onChange={(e) => set({ warunek: { k: q.warunek.k, w: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } })} placeholder="np. 1, 2" aria-label="Warunek: odpowiedzi" />}
          </span>
        )}
        <span className="ml-auto flex gap-2">
          <button type="button" onClick={() => move(-1)} disabled={i === 0} className="hover:text-[#C9A24A] disabled:opacity-30" aria-label="Wyżej"><ArrowUp className="h-4 w-4" /></button>
          <button type="button" onClick={() => move(1)} disabled={i === all.length - 1} className="hover:text-[#C9A24A] disabled:opacity-30" aria-label="Niżej"><ArrowDown className="h-4 w-4" /></button>
          <button type="button" onClick={remove} className="hover:text-red-400" aria-label="Usuń pytanie"><Trash2 className="h-4 w-4" /></button>
        </span>
      </div>
    </div>
  );
}

// ---------- Edytor ankiety ----------
function Editor({ initial, onClose, onSaved }) {
  const [d, setD] = useState(initial);
  const [events, setEvents] = useState([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState(null); // "tel" | "komp"
  const [pvDone, setPvDone] = useState(false);
  useEffect(() => { call("wydarzenia").then((r) => setEvents(r.items || [])).catch(() => setEvents([])); }, []);
  const set = (p) => setD((x) => ({ ...x, ...p }));
  const setQ = (i, p) => set({ pytania: d.pytania.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  const moveQ = (i, dir) => { const l = [...d.pytania]; [l[i], l[i + dir]] = [l[i + dir], l[i]]; set({ pytania: l }); };
  const ev = events.find((e) => e.id === d.event_id);

  const pickEvent = (id) => {
    const e = events.find((x) => x.id === id);
    const close = e?.start_datetime ? new Date(new Date(e.start_datetime).getTime() + 7 * 86400000).toISOString() : d.zamknij_po;
    set({ event_id: id || null, zamknij_po: d.zamknij_po || close, slug: d.id ? d.slug : (e?.slug ? `${e.slug}-opinia` : d.slug) });
  };
  const clean = () => ({ ...d, pytania: d.pytania.map((q) => ({ ...q, opcje: q.opcje ? q.opcje.map((o) => o.trim()).filter(Boolean) : q.opcje })) });
  const save = async (status) => {
    setBusy("save"); setMsg("");
    try {
      const r = await call("save", { id: d.id || "", dane: clean() });
      if (status) await call("status", { id: r.id, status });
      setD((x) => ({ ...x, id: r.id, slug: r.slug, wersja: r.wersja, status: status || x.status || "szkic" }));
      setMsg(r.wersja > (d.wersja || 1) ? `Zapisano jako wersję ${r.wersja} — pytania zmieniły się po rozpoczęciu zbierania.` : status === "aktywna" ? "Zapisano i opublikowano." : "Zapisano.");
      onSaved?.();
    } catch (e) { setMsg(errMsg(e)); }
    setBusy("");
  };

  const pvAnkieta = { ...clean(), kod: d.kod && d.rodzaj !== "konsultacja", kod_info: { wartosc: 15, min: 49, dni: 90 } };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onClose} className={btn}><ArrowLeft className="h-4 w-4" /> Lista ankiet</button>
        <p className="text-lg flex-1 min-w-0 truncate">{d.tytul || "Nowa ankieta"} {d.status && <Pill s={d.status} />}</p>
        <button type="button" className={btn} onClick={() => { setPreview(preview === "tel" ? null : "tel"); setPvDone(false); }}><Smartphone className="h-4 w-4" /> Podgląd: telefon</button>
        <button type="button" className={btn} onClick={() => { setPreview(preview === "komp" ? null : "komp"); setPvDone(false); }}><Monitor className="h-4 w-4" /> Podgląd: komputer</button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => save()}>{busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Zapisz szkic</button>
        {d.status !== "aktywna" && <button type="button" className="btn-relic !min-h-10 !py-2 text-[11px]" disabled={!!busy} onClick={() => save("aktywna")}>Zapisz i opublikuj</button>}
      </div>
      {msg && <p className="text-xs text-foreground/70" role="status">{msg}</p>}

      {preview && (
        <div className={card}>
          <p className="technical text-[10px] gold-text">PODGLĄD — BEZ ZAPISU ODPOWIEDZI I BEZ PRAWDZIWEGO KODU</p>
          <div className="mx-auto border hairline bg-[#0A0A0A] p-5 overflow-y-auto max-h-[70vh]" style={{ maxWidth: preview === "tel" ? 390 : 760 }}>
            <h2 className="font-serif text-2xl mb-4">{d.tytul}</h2>
            {pvDone ? <ThankYou preview text={d.podziekowanie} kod={pvAnkieta.kod ? { kod: "ANKIETA-PODGLAD", wazny_do: new Date(Date.now() + 90 * 86400000).toISOString() } : null} kodInfo={pvAnkieta.kod_info} tryb={d.tryb} rodzaj={d.rodzaj} />
              : <><p className="mb-6 text-sm text-foreground/75 whitespace-pre-line">{d.wstep}</p><AnkietaForm preview ankieta={pvAnkieta} onSend={async () => setPvDone(true)} /></>}
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4 min-w-0">
          <div className={card}>
            <p className="technical text-[10px] gold-text">TREŚĆ</p>
            <Field label="Tytuł"><input className={inp} value={d.tytul} maxLength={160} onChange={(e) => set({ tytul: e.target.value })} /></Field>
            <Field label="Wprowadzenie"><textarea rows={3} className={inp} value={d.wstep} maxLength={600} onChange={(e) => set({ wstep: e.target.value })} /></Field>
            <Field label="Podziękowanie po wysłaniu"><input className={inp} value={d.podziekowanie} maxLength={400} onChange={(e) => set({ podziekowanie: e.target.value })} /></Field>
          </div>
          <div className={card}>
            <div className="flex items-center gap-3">
              <p className="technical text-[10px] gold-text flex-1">PYTANIA ({d.pytania.length})</p>
              {d.id && Number(d.odpowiedzi) > 0 && <span className="text-[11px] text-amber-300">Są już odpowiedzi — zmiana pytań utworzy nową wersję.</span>}
            </div>
            {d.pytania.map((q, i) => (
              <QuestionEditor key={`${q.k}-${i}`} q={q} i={i} all={d.pytania} set={(p) => setQ(i, p)} move={(dir) => moveQ(i, dir)} remove={() => set({ pytania: d.pytania.filter((_, j) => j !== i) })} />
            ))}
            {d.pytania.length < 25 && (
              <button type="button" className={`${btn} w-full`} onClick={() => set({ pytania: [...d.pytania, { k: `p${Date.now().toString(36).slice(-5)}`, typ: "skala", tresc: "", min_l: "Wcale", max_l: "Bardzo" }] })}>
                <Plus className="h-4 w-4" /> Dodaj pytanie
              </button>
            )}
          </div>
        </div>
        <div className="space-y-4">
          <div className={card}>
            <p className="technical text-[10px] gold-text">USTAWIENIA</p>
            <Field label="Rodzaj">
              <select className={`${inp} bg-[#0A0A0B]`} value={d.rodzaj} onChange={(e) => set({ rodzaj: e.target.value, kod: e.target.value === "konsultacja" ? false : d.kod })}>
                {Object.entries(RODZAJE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
            {d.rodzaj !== "konsultacja" && (
              <Field label="Spotkanie" hint="Tytuł i data pobierane ze spotkania. Mail „Dziękuję za wczoraj” pokaże link do aktywnej ankiety tego spotkania.">
                <select className={`${inp} bg-[#0A0A0B]`} value={d.event_id || ""} onChange={(e) => pickEvent(e.target.value)}>
                  <option value="">— bez spotkania —</option>
                  {events.map((e) => <option key={e.id} value={e.id}>{e.title} — {plWhen(e.start_datetime)}</option>)}
                </select>
              </Field>
            )}
            {d.rodzaj === "konsultacja" && <p className="text-[11px] text-foreground/55">Jeden wspólny link na cały okres zbierania — bez powiązania z rezerwacją. Wyniki zbiorcze od 5 odpowiedzi.</p>}
            <div className="space-y-1.5">
              <p className="text-[11px] text-foreground/55">Dane</p>
              {Object.entries(TRYBY).map(([k, t]) => (
                <label key={k} className="flex items-start gap-2 text-xs text-foreground/75">
                  <input type="radio" name="tryb" className="mt-0.5 accent-[#C9A24A]" checked={d.tryb === k} onChange={() => set({ tryb: k })} />
                  <span><span className="text-foreground">{t.label}</span><span className="block text-[11px] text-foreground/45">{t.opis}</span></span>
                </label>
              ))}
            </div>
            <Field label="Zbieranie odpowiedzi do (czas polski)" hint={ev ? `Spotkanie: ${plWhen(ev.start_datetime)}. Domyślnie 7 dni po.` : "Puste = do ręcznego zamknięcia."}>
              <input type="datetime-local" className={inp} value={toLocalInput(d.zamknij_po)} onChange={(e) => set({ zamknij_po: fromLocalInput(e.target.value) })} />
            </Field>
            <label className={`flex items-start gap-2 text-xs ${d.rodzaj === "konsultacja" ? "opacity-50" : "text-foreground/80"}`}>
              <input type="checkbox" className="mt-0.5 accent-[#C9A24A]" disabled={d.rodzaj === "konsultacja"} checked={!!d.kod && d.rodzaj !== "konsultacja"} onChange={(e) => set({ kod: e.target.checked })} />
              <span>Kod 15 zł do Skarbca po wysłaniu (opcjonalnie)<span className="block text-[11px] text-foreground/45">Domyślnie wyłączony — włącz, gdy na spotkaniu nie rozdajesz kodu. Jak kod za opinię: jednorazowy, 90 dni, od 49 zł, bez POWRÓT i Rozmowy na progu. Niezależny od oceny.</span></span>
            </label>
            {d.kod && d.rodzaj !== "konsultacja" && (
              <Field label="Limit kodów" hint="Puste = liczba zapisanych × 1,2 (min. 10). Chroni przed wielokrotnym pobieraniem z otwartego QR.">
                <input type="number" min={1} max={5000} className={inp} value={d.kod_limit || ""} onChange={(e) => set({ kod_limit: e.target.value ? Number(e.target.value) : null })} />
              </Field>
            )}
            <Field label="Adres" hint={surveyUrl(d.slug || "…")}><input className={`${inp} font-mono`} value={d.slug || ""} maxLength={60} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} /></Field>
          </div>
          {d.id && <Share a={d} />}
        </div>
      </div>
    </div>
  );
}

// ---------- Wyniki ----------
function Bar({ label, n, max, total }) {
  const pct = total ? Math.round((n / total) * 100) : 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-sm">
      <span className="truncate text-foreground/80">{label}</span><span className="tabular-nums text-foreground/60">{n} · {pct}%</span>
      <div className="col-span-2 mt-1 h-1.5 bg-white/8 rounded overflow-hidden"><div className="h-full bg-[#C9A24A]" style={{ width: `${max ? (n / max) * 100 : 0}%` }} /></div>
    </div>
  );
}
function Results({ a, onClose }) {
  const [r, setR] = useState(null);
  const [wersja, setWersja] = useState(a.wersja || 1);
  const [notes, setNotes] = useState({ zachowac: "", poprawic: "", temat: "" });
  const [msg, setMsg] = useState("");
  const [contacts, setContacts] = useState(null);
  const load = useCallback(() => {
    setR(null);
    call("wyniki", { id: a.id, wersja }).then((x) => { setR(x); setNotes({ zachowac: "", poprawic: "", temat: "", ...(x.notatki || {}) }); }).catch((e) => setMsg(errMsg(e)));
  }, [a.id, wersja]);
  useEffect(() => { load(); }, [load]);
  const saveNotes = async () => { try { await call("notatki", { id: a.id, notatki: notes }); setMsg("Notatki zapisane."); } catch (e) { setMsg(errMsg(e)); } };
  const exportCsv = async () => {
    try {
      const x = await call("eksport", { id: a.id, wersja });
      const blob = new Blob([x.csv], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `ankieta-${a.slug}-v${wersja}.csv`; link.click();
    } catch (e) { setMsg(errMsg(e)); }
  };
  const w = r?.wyniki;
  const rate = r?.uczestnicy && Number(r.uczestnicy.obecni) >= 10 && w ? Math.round((w.n / r.uczestnicy.obecni) * 100) : null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onClose} className={btn}><ArrowLeft className="h-4 w-4" /> Lista ankiet</button>
        <p className="text-lg flex-1 min-w-0 truncate">Wyniki: {a.tytul} <Pill s={a.status} /></p>
        {r?.wersja_akt > 1 && (
          <select className={`${inp} !w-auto bg-[#0A0A0B]`} value={wersja} onChange={(e) => setWersja(Number(e.target.value))} aria-label="Wersja pytań">
            {Array.from({ length: r.wersja_akt }, (_, i) => i + 1).map((v) => <option key={v} value={v}>Wersja {v}</option>)}
          </select>
        )}
        <button type="button" className={btn} onClick={exportCsv}><Download className="h-4 w-4" /> Eksport CSV</button>
      </div>
      {msg && <p className="text-xs text-foreground/70" role="status">{msg}</p>}
      {!r && !msg && <p className="text-sm text-foreground/50 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Wczytuję…</p>}
      {r && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className={card}><p className="text-[11px] text-foreground/50">Odpowiedzi</p><p className="text-3xl font-serif">{w.n}</p></div>
            <div className={card}><p className="text-[11px] text-foreground/50">Współczynnik odpowiedzi</p><p className="text-3xl font-serif">{rate != null ? `${rate}%` : "—"}</p><p className="text-[11px] text-foreground/40">{r.uczestnicy ? `obecni: ${r.uczestnicy.obecni}, zapisani: ${r.uczestnicy.zapisani}` : "bez spotkania"}{rate == null && r.uczestnicy ? " · liczony od 10 obecnych" : ""}</p></div>
            <div className={card}><p className="text-[11px] text-foreground/50">Kody wydane / wykorzystane</p><p className="text-3xl font-serif">{r.kody.wydane} / {r.kody.uzyte ?? "—"}</p><p className="text-[11px] text-foreground/40">limit: {a.kod ? r.kody.limit : "kod wyłączony"}</p></div>
            <div className={card}><p className="text-[11px] text-foreground/50">Dane kontaktowe</p><p className="text-3xl font-serif">{a.tryb === "kontakt" ? r.kontakty : "—"}</p>
              {a.tryb === "kontakt" && r.kontakty > 0 && <button type="button" className="text-[11px] underline hover:text-[#C9A24A]" onClick={() => call("kontakty", { id: a.id }).then((x) => setContacts(x.items)).catch((e) => setMsg(errMsg(e)))}>Pokaż (osobno od odpowiedzi)</button>}
            </div>
          </div>
          {contacts && <div className={card}><p className="technical text-[10px] gold-text">KONTAKTY (bez powiązania z treścią)</p>{contacts.map((c, i) => <p key={i} className="text-sm">{c.imie} {c.email && <span className="text-foreground/60">· {c.email}</span>}</p>)}</div>}
          {w.mala_proba && <p className="text-xs text-amber-300">Mała próba ({w.n} &lt; {w.prog}). {w.ukryte ? "Po konsultacjach wyniki pokażę od 5 odpowiedzi — żeby nie dało się rozpoznać autora." : "Traktuj wyniki jako sygnał, nie trend; średnie ukryte."}</p>}
          <div className="grid gap-4 lg:grid-cols-2">
            {w.pytania.map((q) => (
              <div key={q.k} className={card}>
                <p className="text-sm text-[#F5EFE1]">{q.tresc}</p>
                <p className="text-[11px] text-foreground/45">{q.n} odpowiedzi{q.srednia != null ? ` · średnia ${q.srednia}` : ""}{q.pominiete ? ` · pominięte: ${q.pominiete}` : ""}</p>
                {q.typ === "skala" && q.rozklad && [5, 4, 3, 2, 1].map((s) => <Bar key={s} label={`${s}${s === 5 ? ` — ${q.max_l}` : s === 1 ? ` — ${q.min_l}` : ""}`} n={q.rozklad[s - 1]} max={Math.max(...q.rozklad)} total={q.n} />)}
                {(q.typ === "jeden" || q.typ === "wiele" || q.typ === "zgoda") && q.rozklad && q.rozklad.map((o) => <Bar key={o.o} label={o.o} n={o.n} max={Math.max(0, ...q.rozklad.map((x) => x.n))} total={q.n} />)}
                {q.komentarze?.length > 0 && (
                  <ul className="space-y-1.5 border-t hairline pt-2 max-h-64 overflow-y-auto">
                    {q.komentarze.map((c, i) => <li key={i} className="text-sm text-foreground/80 whitespace-pre-line">„{c}”</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
          {Array.isArray(w.do_publikacji) && (
            <div className={card}>
              <p className="technical text-[10px] gold-text">DO PUBLIKACJI (ANONIMOWO) · {w.do_publikacji.length}</p>
              <p className="text-[11px] text-foreground/50">Odpowiedzi osób, które zgodziły się na anonimową publikację. Cytuj bez imienia; usuń szczegóły, po których można kogoś rozpoznać.</p>
              {!w.do_publikacji.length && <p className="text-sm text-foreground/50">Na razie brak odpowiedzi ze zgodą na publikację.</p>}
              <ul className="space-y-3">
                {w.do_publikacji.map((c, i) => (
                  <li key={i} className="border-t hairline pt-2">
                    <p className="text-[11px] text-foreground/45">{c.pytanie}</p>
                    <p className="text-sm text-foreground/85 whitespace-pre-line">„{c.tekst}”</p>
                    <button type="button" className="mt-1 text-[11px] text-foreground/50 hover:text-[#C9A24A]" onClick={() => navigator.clipboard?.writeText(c.tekst).then(() => setMsg("Skopiowano cytat.")).catch(() => {})}>Kopiuj cytat</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-foreground/45">Komentarze w losowej kolejności, bez dat. Publikuj wyłącznie odpowiedzi z sekcji „Do publikacji” — pozostałe są tylko do Twojego wglądu.</p>
          <div className={card}>
            <p className="technical text-[10px] gold-text">PO EDYCJI — DECYZJE</p>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Co zachować"><textarea rows={4} className={inp} value={notes.zachowac} onChange={(e) => setNotes({ ...notes, zachowac: e.target.value })} /></Field>
              <Field label="Co poprawić przed kolejną edycją"><textarea rows={4} className={inp} value={notes.poprawic} onChange={(e) => setNotes({ ...notes, poprawic: e.target.value })} /></Field>
              <Field label="Jaki temat rozważyć"><textarea rows={4} className={inp} value={notes.temat} onChange={(e) => setNotes({ ...notes, temat: e.target.value })} /></Field>
            </div>
            <button type="button" className={btn} onClick={saveNotes}>Zapisz notatki</button>
          </div>
        </>
      )}
    </div>
  );
}

// ---------- Lista ----------
export default function AnkietyPanel() {
  const [items, setItems] = useState(null);
  const [view, setView] = useState({ v: "list" });
  const [msg, setMsg] = useState("");
  const load = useCallback(() => { call("list").then((r) => setItems(r.items || [])).catch((e) => { setItems([]); setMsg(errMsg(e)); }); }, []);
  useEffect(() => { load(); }, [load]);

  const open = async (it) => {
    try { const r = await call("get_admin", { id: it.id }); setView({ v: "edit", d: { ...r.ankieta, pytania: r.ankieta.pytania || [] } }); } catch (e) { setMsg(errMsg(e)); }
  };
  const fromTemplate = (t) => {
    const c = copyTemplate(t);
    setView({ v: "edit", d: { id: "", slug: "", tytul: c.tytul, wstep: c.wstep, podziekowanie: c.podziekowanie, rodzaj: c.rodzaj, tryb: c.tryb, kod: c.kod, szablon: c.id, pytania: c.pytania, event_id: null, zamknij_po: null, kod_limit: null } });
  };
  const setStatus = async (it, status) => { try { await call("status", { id: it.id, status }); load(); } catch (e) { setMsg(errMsg(e)); } };
  const dup = async (it) => { try { await call("duplicate", { id: it.id }); load(); } catch (e) { setMsg(errMsg(e)); } };
  const del = async (it) => {
    if (!(await confirmDialog(`Usunąć szkic „${it.tytul}”? Tej operacji nie można cofnąć.`, "Usuń"))) return;
    try { await call("delete", { id: it.id }); load(); } catch (e) { setMsg(errMsg(e)); }
  };
  const groups = useMemo(() => (items || []).filter((x) => x.status !== "archiwalna"), [items]);
  const archive = useMemo(() => (items || []).filter((x) => x.status === "archiwalna"), [items]);

  if (view.v === "edit") return <Editor initial={view.d} onClose={() => { setView({ v: "list" }); load(); }} onSaved={load} />;
  if (view.v === "wyniki") return <Results a={view.a} onClose={() => setView({ v: "list" })} />;
  if (view.v === "new") {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setView({ v: "list" })} className={btn}><ArrowLeft className="h-4 w-4" /> Lista ankiet</button>
        <p className="technical text-[10px] gold-text">UŻYJ SZABLONU</p>
        <div className="grid gap-4 md:grid-cols-2">
          {SZABLONY.map((t) => (
            <button key={t.id} type="button" onClick={() => fromTemplate(t)} className={`${card} text-left hover:border-[#C9A24A]/70`}>
              <p className="text-base text-[#F5EFE1]">{t.nazwa}</p>
              <p className="text-xs text-foreground/60">{t.opis}</p>
              <p className="text-[11px] text-foreground/45">{t.pytania.length} pytań · {TRYBY[t.tryb].label}{t.kod ? " · kod 15 zł" : ""}</p>
            </button>
          ))}
          <button type="button" onClick={() => fromTemplate({ ...SZABLONY[0], id: "pusta", tytul: "", wstep: "", pytania: [{ k: "p1", typ: "skala", tresc: "", min_l: "Wcale", max_l: "Bardzo" }] })} className={`${card} text-left hover:border-[#C9A24A]/70`}>
            <p className="text-base text-[#F5EFE1]">Od zera</p><p className="text-xs text-foreground/60">Puste pytanie i ustawienia domyślne.</p>
          </button>
        </div>
      </div>
    );
  }

  const row = (it) => (
    <div key={it.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="truncate">{it.tytul} <Pill s={it.status} /></p>
        <p className="text-[11px] text-foreground/45 truncate">{RODZAJE[it.rodzaj]}{it.ev_title ? ` · ${it.ev_title} (${plWhen(it.ev_start)})` : ""} · {TRYBY[it.tryb]?.label}{it.zamknij_po ? ` · do ${plWhen(it.zamknij_po)}` : ""}</p>
      </div>
      <span className="text-xs text-foreground/60 tabular-nums">{it.odpowiedzi} odp.{it.kod ? ` · ${it.kody} kodów` : ""}</span>
      <CopyLink a={it} />
      <button type="button" className={btn} onClick={() => setView({ v: "wyniki", a: it })}><BarChart3 className="h-4 w-4" /> Wyniki</button>
      <button type="button" className={btn} onClick={() => open(it)}><Pencil className="h-4 w-4" /> Edytuj</button>
      {it.status === "szkic" && <button type="button" className={btn} onClick={() => setStatus(it, "aktywna")}><Eye className="h-4 w-4" /> Opublikuj</button>}
      {it.status === "aktywna" && <button type="button" className={btn} onClick={() => setStatus(it, "zamknieta")}>Zamknij</button>}
      {it.status === "zamknieta" && <><button type="button" className={btn} onClick={() => setStatus(it, "aktywna")}>Otwórz ponownie</button><button type="button" className={btn} onClick={() => setStatus(it, "archiwalna")}>Do archiwum</button></>}
      <button type="button" className={btn} onClick={() => dup(it)} title="Powiel"><Copy className="h-4 w-4" /></button>
      {it.status === "szkic" && !it.odpowiedzi && <button type="button" className={`${btn} hover:!border-red-500`} onClick={() => del(it)} title="Usuń szkic"><Trash2 className="h-4 w-4" /></button>}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="technical text-[10px] gold-text">ANKIETY</p>
          <p className="text-sm text-foreground/60">Po spotkaniach i Rozmowie na progu. Szablon → spotkanie → pytania → podgląd → udostępnij → wyniki.</p>
        </div>
        <button type="button" className="btn-relic !min-h-10 !py-2 text-[11px]" onClick={() => setView({ v: "new" })}><Plus className="h-4 w-4" /> Nowa ankieta</button>
      </div>
      {msg && <p className="text-xs text-foreground/70">{msg}</p>}
      {!items && <p className="text-sm text-foreground/50 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Wczytuję…</p>}
      {items && !groups.length && (
        <div className={`${card} text-sm text-foreground/70`}>
          <p>Nie ma jeszcze ankiet. Zacznij od szablonu „Po Wieczorze powrotu — krótka” — 5 pytań, około 2 minut.</p>
          <button type="button" className={btn} onClick={() => setView({ v: "new" })}><QrCode className="h-4 w-4" /> Użyj szablonu</button>
        </div>
      )}
      {groups.length > 0 && <div className="divide-y divide-[#2A2A2C] border-y hairline">{groups.map(row)}</div>}
      {archive.length > 0 && (
        <details className="text-sm"><summary className="cursor-pointer text-foreground/55">Archiwum ({archive.length})</summary><div className="divide-y divide-[#2A2A2C]">{archive.map(row)}</div></details>
      )}
      <p className="text-[11px] text-foreground/40">Retencja: odpowiedzi i dane kontaktowe 24 miesiące, komentarze 12 miesięcy (porządki przy otwarciu listy). Dostęp: tylko administrator.</p>
    </div>
  );
}
