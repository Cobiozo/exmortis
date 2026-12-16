import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, ImagePlus, Loader2, Pencil, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Notice, SkeletonList } from "@/components/admin/ui/kit";
import { loadGlos } from "@/components/exmortis/glos/center/glosData";
import { hasAudio, songSlug } from "@/components/exmortis/glos/musicUtils";
import { cisza, inp, lbl, btnIcon } from "./api";
import { KOLOR, ROKI, rekord, useRok } from "@/components/exmortis/cisza2/liturgia";
import { todayWarsaw } from "@/components/exmortis/cisza2/ciszaData";
import { KOREKTY, SPRAWDZONE } from "@/data/liturgia/korekty";

// Panel → Cisza → Coram Deo (9.12.2026; 16.12.2026 kalendarz liturgiczny zamiast widgetu Niedziela.pl): oprawy trybu skupienia, refleksje AETERNUM.

// Kalendarz liturgiczny (16.12.2026): podgląd danych dnia i korekty redakcji. Dane wyliczone są w repozytorium
// (src/data/liturgia/RRRR.json, generator scripts/liturgia/generuj.mjs). Korekty z panelu zapisuje funkcja `cisza`
// (tabela app_settings, klucz cisza_liturgia_korekty); korekta zawsze wygrywa i nie znika przy aktualizacji kolejnych lat.
const RANGI = [["", "bez zmiany"], ["U", "uroczystość"], ["N", "niedziela"], ["S", "święto"], ["W", "wspomnienie obowiązkowe"], ["P", "dzień powszedni"]];
function Liturgia() {
  const [d, setD] = useState(todayWarsaw());
  const y = Number(d.slice(0, 4));
  const { rok } = useRok(y);
  const { rok: rokNast } = useRok(d.slice(5) === "12-31" ? y + 1 : y);
  const [kor, setKor] = useState(null);
  const [f, setF] = useState({ n: "", r: "", k: [], ewangelia: "", notatka: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [stary, setStary] = useState(false);
  useEffect(() => {
    cisza("liturgia_korekty").then((r) => { if (!r || !r.korekty) throw new Error("stara"); setKor(r.korekty); }).catch(() => { setKor({}); setStary(true); });
  }, []);
  const wszystkie = { ...KOREKTY, ...(kor || {}) };
  const dzien = rok ? rekord(d, rok, rokNast, wszystkie) : null;
  const zPanelu = kor?.[d] || null;
  useEffect(() => {
    setMsg("");
    setF({ n: zPanelu?.n || "", r: zPanelu?.r || "", k: zPanelu?.k || [], ewangelia: zPanelu?.ewangelia || "", notatka: zPanelu?.notatka || "" });
  }, [d, kor]);
  const zapisz = async (usun) => {
    setBusy(true); setMsg("");
    try {
      const r = await cisza(usun ? "liturgia_korekta_usun" : "liturgia_korekta_save", { dane: { data: d, ...f } });
      setKor(r.korekty || {}); setMsg(usun ? "Korekta usunięta." : "Zapisano. Na stronie widać ją po odświeżeniu.");
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  const pola = dzien ? [
    ["Obchód", dzien.nazwa], ["Stopień", dzien.stopien || "—"], ["Okres i tydzień", dzien.tydzien || dzien.okres],
    ["Kolor", dzien.kolory.map((k) => k.nazwa).join(" / ") || "—"], ["Cykl niedzielny / powszedni", `${dzien.cyklNiedzielny || "—"} / ${dzien.cyklFerialny || "—"}`],
    ["Tydzień psałterza", dzien.psalterz || "—"], ["Wspomnienia dowolne", dzien.dowolne.map((o) => o.nazwa).join("; ") || "—"],
    ["Ewangelia (sigla)", dzien.ewangelia || "— (czytania na Opoka.org.pl)"], ["Źródło", dzien.zrodlo],
    ["Status", `${dzien.status}${dzien.zweryfikowano ? ` (${dzien.zweryfikowano})` : ""}`],
  ] : [];
  const lista = [
    ...Object.entries(KOREKTY).map(([k, v]) => [k, `${v.n || v.ewangelia || v.notatka || "zmiana"} (plik)`]),
    ...Object.entries(kor || {}).map(([k, v]) => [k, `${v.n || v.ewangelia || v.notatka || "zmiana"}${v.kto ? ` (${v.kto}, ${v.kiedy})` : ""}`]),
  ].sort(([a], [b]) => a.localeCompare(b));
  return (
    <section className="space-y-3 border hairline p-5">
      <h3 className="relic-heading text-xl">Kalendarz liturgiczny</h3>
      <p className="text-sm text-foreground/65 leading-relaxed">
        Opis dnia (obchód, okres, kolor, cykle) jest wyliczany z kalendarza Kościoła w Polsce i zapisany w aplikacji dla lat {ROKI.join(", ")}.
        Strona nie pobiera nic z zewnętrznych serwisów przy wejściu; czytania otwierają się na Opoka.org.pl. Sprawdzone ręcznie: {SPRAWDZONE.dni.length} dni ({SPRAWDZONE.data}).
      </p>
      <label className={`${lbl} max-w-xs`}><span>Dzień</span>
        <input type="date" className={inp} value={d} min={`${ROKI[0]}-01-01`} max={`${ROKI[ROKI.length - 1]}-12-31`} onChange={(e) => e.target.value && setD(e.target.value)} />
      </label>
      {!rok || kor === null ? <SkeletonList rows={3} /> : !dzien ? <Notice>Brak danych dla tej daty.</Notice> : (
        <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[14rem_1fr]">
          {pola.map(([k, v]) => <React.Fragment key={k}><dt className="text-foreground/55">{k}</dt><dd>{v}</dd></React.Fragment>)}
          <dt className="text-foreground/55">Czytania</dt><dd><a href={dzien.czytania} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">Opoka.org.pl <ExternalLink className="h-3.5 w-3.5" /></a></dd>
        </dl>
      )}
      {stary ? <Notice>Zapis korekt z panelu zadziała po wdrożeniu nowej wersji funkcji „cisza”.</Notice> : kor !== null && (
        <div className="space-y-3 border-t hairline pt-4">
          <p className="text-sm font-medium">Korekta dla {d}{zPanelu ? " (zapisana)" : ""}</p>
          <p className="text-xs text-foreground/55">Wypełnij tylko to, co ma się różnić od danych wyliczonych. Puste pola zostają bez zmian.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={lbl}><span>Nazwa obchodu</span><input className={inp} maxLength={200} value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></label>
            <label className={lbl}><span>Stopień</span>
              <select className={inp} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value })}>{RANGI.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </label>
            <label className={lbl}><span>Ewangelia (sigla, np. Łk 1, 26-38)</span><input className={inp} maxLength={60} value={f.ewangelia} onChange={(e) => setF({ ...f, ewangelia: e.target.value })} /></label>
            <fieldset className={lbl}><legend className="mb-1.5">Kolor (najwyżej 2; bez zaznaczenia — bez zmiany)</legend>
              <span className="flex flex-wrap gap-3">{Object.entries(KOLOR).map(([k, v]) => (
                <label key={k} className="inline-flex items-center gap-1.5 text-sm text-foreground/80"><input type="checkbox" className="h-4 w-4 accent-[#C9A24A]" checked={f.k.includes(k)}
                  onChange={(e) => setF({ ...f, k: e.target.checked ? [...f.k, k].slice(-2) : f.k.filter((x) => x !== k) })} />{v.nazwa}</label>))}</span>
            </fieldset>
          </div>
          <label className={lbl}><span>Notatka dla odwiedzających (opcjonalnie)</span><textarea className={inp} rows={2} maxLength={400} value={f.notatka} onChange={(e) => setF({ ...f, notatka: e.target.value })} /></label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-relic !px-4 !py-2 text-sm" disabled={busy} onClick={() => zapisz(false)}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Zapisz korektę"}</button>
            {zPanelu && <button type="button" className="border hairline px-4 py-2 text-sm text-foreground/70 hover:text-[#C9A24A]" disabled={busy} onClick={() => zapisz(true)}>Usuń korektę</button>}
            {msg && <span className="text-xs text-foreground/60">{msg}</span>}
          </div>
        </div>
      )}
      <Notice>Korekty ({lista.length}): {lista.length ? lista.map(([k, t]) => `${k} — ${t}`).join("; ") : "brak"}.</Notice>
    </section>
  );
}

function OprawaForm({ o, onDone, onCancel }) {
  const [f, setF] = useState({ nazwa: "", alt: "", obraz: "", prawa: "", aktywna: false, ...(o || {}) });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
    setBusy(true);
    try { set({ obraz: (await base44.integrations.Core.UploadPublicFile({ file })).file_url }); } catch { setMsg("Nie udało się wgrać obrazu."); }
    setBusy(false);
  };
  const save = async () => { setMsg(""); try { await cisza("oprawa_save", { id: o?.id || "", dane: f }); onDone(); } catch (e) { setMsg(e.message); } };
  return (
    <div className="space-y-3 border border-[#C9A24A]/40 p-4">
      {msg && <Notice tone="error">{msg}</Notice>}
      <div className="flex flex-wrap items-start gap-4">
        <div className="h-32 w-24 shrink-0 overflow-hidden border hairline bg-black">{f.obraz && <img src={f.obraz} alt="" className="h-full w-full object-cover" />}</div>
        <div className="min-w-[220px] flex-1 space-y-3">
          <label className={lbl}><span>Nazwa (widoczna przy wyborze)</span><input className={inp} value={f.nazwa} maxLength={80} onChange={(e) => set({ nazwa: e.target.value })} /></label>
          <label className={lbl}><span>Opis alternatywny (dla czytników ekranu)</span><input className={inp} value={f.alt} maxLength={200} onChange={(e) => set({ alt: e.target.value })} /></label>
          <label className={lbl}><span>Prawa do obrazu (skąd jest, licencja) — wymagane do włączenia</span><input className={inp} value={f.prawa || ""} maxLength={300} onChange={(e) => set({ prawa: e.target.value })} /></label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-ghost !px-3 !py-1.5 text-[11px] inline-flex items-center gap-2 cursor-pointer">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {f.obraz ? "Zmień obraz" : "Wgraj obraz (pionowy 3:4)"}<input type="file" accept="image/*" className="sr-only" onChange={pick} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#C9A24A]" checked={!!f.aktywna} onChange={(e) => set({ aktywna: e.target.checked })} /> Aktywna</label>
          </div>
        </div>
      </div>
      <div className="flex gap-2"><button type="button" onClick={save} disabled={!f.nazwa || !f.alt || !f.obraz} className="btn-relic !px-4 !py-2 text-[12px] disabled:opacity-40">Zapisz oprawę</button><button type="button" onClick={onCancel} className="btn-ghost !px-4 !py-2 text-[12px]">Anuluj</button></div>
    </div>
  );
}

function Oprawy({ list, onChange }) {
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [err, setErr] = useState("");
  const act = async (fn) => { setErr(""); try { await fn(); onChange(); } catch (e) { setErr(e.message); } };
  const move = (i, dir) => { const l = [...list]; const j = i + dir; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; act(() => cisza("kolejnosc", { co: "oprawy", ids: l.map((x) => x.id) })); };
  return (
    <section className="space-y-3 border hairline p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="relic-heading text-xl">Oprawy trybu skupienia</h3>
        {!edit && <button type="button" onClick={() => setEdit("new")} className="btn-ghost !px-4 !py-2 text-[12px]">Dodaj oprawę</button>}
      </div>
      <p className="text-sm text-foreground/65">Obrazy, które osoba może wybrać przy pieśni AETERNUM (oprócz okładki pieśni). Pierwsza aktywna jest domyślna, chyba że przy pieśni wybierzesz inną.</p>
      {err && <Notice tone="error">{err}</Notice>}
      {edit && <OprawaForm o={edit === "new" ? null : edit} onDone={() => { setEdit(null); onChange(); }} onCancel={() => setEdit(null)} />}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((o, i) => (
          <li key={o.id} className="flex items-center gap-3 border hairline p-2">
            <img src={o.obraz} alt="" className="h-20 w-14 object-cover" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate">{o.nazwa}</p>
              <p className={`text-xs ${o.aktywna ? "text-[#9FD3A0]" : "text-foreground/45"}`}>{o.aktywna ? "Aktywna" : "Wyłączona"}</p>
              <p className="truncate text-[11px] text-foreground/40" title={o.prawa || ""}>{o.prawa || "brak informacji o prawach"}</p>
            </div>
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Wyżej" className={btnIcon}><ArrowUp className="h-4 w-4" /></button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Niżej" className={btnIcon}><ArrowDown className="h-4 w-4" /></button>
            <button type="button" onClick={() => setEdit(o)} aria-label="Edytuj" className={btnIcon}><Pencil className="h-4 w-4" /></button>
            {del === o.id
              ? <button type="button" onClick={() => { setDel(null); act(() => cisza("oprawa_delete", { id: o.id })); }} className="border border-[#BC1E22]/60 px-2 py-1 text-xs text-[#E8676A]">Usuń?</button>
              : <button type="button" onClick={() => setDel(o.id)} aria-label="Usuń" className={btnIcon}><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Refleksja({ song, r, oprawy, onSaved }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ modlitwa: r?.modlitwa || "", p1: r?.pytania?.[0] || "", p2: r?.pytania?.[1] || "", oprawa_id: r?.oprawa_id || "", lrc: r?.lrc || "", status: r?.status || "szkic" });
  const [msg, setMsg] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const save = async () => {
    setMsg("");
    try { await cisza("refleksja_save", { dane: { utwor_id: song.id, modlitwa: f.modlitwa, pytania: [f.p1, f.p2], oprawa_id: f.oprawa_id, lrc: f.lrc, status: f.status } }); setMsg("Zapisano."); onSaved(); }
    catch (e) { setMsg(e.message); }
  };
  const state = !r ? "brak" : r.status === "opublikowane" ? "opublikowana" : "szkic";
  return (
    <li className="border hairline">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left text-sm">
        {song.okladka ? <img src={song.okladka} alt="" className="h-10 w-10 object-cover" /> : <span className="h-10 w-10 bg-black" />}
        <span className="flex-1">{song.tytul}</span>
        <span className={`text-xs ${state === "opublikowana" ? "text-[#9FD3A0]" : state === "szkic" ? "text-[#E8C547]" : "text-foreground/40"}`}>{state === "brak" ? "bez refleksji" : `refleksja: ${state}`}{r?.lrc ? " · LRC" : ""}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t hairline p-4">
          <label className={lbl}><span>Modlitwa po pieśni</span><textarea className={inp} rows={3} maxLength={3000} value={f.modlitwa} onChange={(e) => set({ modlitwa: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={lbl}><span>Pytanie 1</span><input className={inp} maxLength={300} value={f.p1} onChange={(e) => set({ p1: e.target.value })} /></label>
            <label className={lbl}><span>Pytanie 2 (opcjonalnie)</span><input className={inp} maxLength={300} value={f.p2} onChange={(e) => set({ p2: e.target.value })} /></label>
          </div>
          <label className={`${lbl} max-w-sm`}><span>Domyślny obraz tej pieśni</span>
            <select className={inp} value={f.oprawa_id} onChange={(e) => set({ oprawa_id: e.target.value })}><option value="">Pierwsza aktywna oprawa</option>{oprawy.map((o) => <option key={o.id} value={o.id}>{o.nazwa}{o.aktywna ? "" : " (wyłączona)"}</option>)}</select>
          </label>
          <label className={lbl}><span>Znaczniki czasu tekstu (LRC, opcjonalnie) — linia: <code>[01:23.50] tekst</code>. Bez znaczników tekst jest statyczny.</span><textarea className={`${inp} font-mono`} rows={5} value={f.lrc} onChange={(e) => set({ lrc: e.target.value })} placeholder={"[00:12.00] Pierwsza linia\n[00:18.40] Druga linia"} /></label>
          <div className="flex flex-wrap items-center gap-3">
            <select className={`${inp} !w-auto`} value={f.status} onChange={(e) => set({ status: e.target.value })} aria-label="Stan refleksji"><option value="szkic">Szkic (niewidoczna)</option><option value="opublikowane">Opublikowana</option></select>
            <button type="button" onClick={save} className="btn-relic !px-4 !py-2 text-[12px]">Zapisz</button>
            <a href={`/cisza/coram-deo/aeternum/${songSlug(song)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-foreground/60 hover:gold-text">Podgląd <ExternalLink className="h-3 w-3" /></a>
            {msg && <span className="text-xs text-foreground/60">{msg}</span>}
          </div>
          <p className="text-xs text-foreground/45">Tekst pieśni edytujesz w Głos → Muzyka → Utwory. Modlitwy i pytania pokazują się dopiero po faktycznym końcu utworu.</p>
        </div>
      )}
    </li>
  );
}

export default function CoramTab() {
  const [d, setD] = useState(null);
  const [songs, setSongs] = useState(null);
  const [err, setErr] = useState("");
  const load = () => cisza("admin_list").then(setD).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    loadGlos().then((g) => { const a = g.albums.find((x) => /aeternum/i.test(x.nazwa || "")); setSongs(a ? a.songs.filter(hasAudio) : []); }).catch(() => setSongs([]));
  }, []);
  if (err && !d) return <Notice tone="error">{err}</Notice>;
  if (!d) return <SkeletonList rows={3} />;
  const refl = new Map((d.refleksje || []).map((r) => [r.utwor_id, r]));
  return (
    <div className="space-y-8">
      <Liturgia />
      <Oprawy list={d.oprawy || []} onChange={load} />
      <section className="space-y-3 border hairline p-5">
        <h3 className="relic-heading text-xl">AETERNUM — refleksje po pieśniach</h3>
        <p className="text-sm text-foreground/65">Pieśni i kolejność pochodzą z albumu AETERNUM w Głosie. Szkice z rejestru (Veni, Credo, Ukryty Bóg) czekają na Twoją autoryzację — po sprawdzeniu ustaw „Opublikowana”.</p>
        {!songs ? <SkeletonList rows={3} h="h-12" /> : songs.length ? (
          <ul className="space-y-2">{songs.map((s) => <Refleksja key={s.id} song={s} r={refl.get(s.id)} oprawy={d.oprawy || []} onSaved={load} />)}</ul>
        ) : <p className="text-sm text-foreground/50">Nie znaleziono albumu AETERNUM z własnymi nagraniami w Głosie.</p>}
      </section>
    </div>
  );
}
