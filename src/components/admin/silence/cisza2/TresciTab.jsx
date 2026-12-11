import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, Loader2, Pencil, Trash2, Upload, X } from "lucide-react";
import { uploadAudio } from "@/components/admin/silence/library/libUtils";
import { EmptyState, FilterChips, Notice, SkeletonList } from "@/components/admin/ui/kit";
import { TYP, KATEGORIA, PORA, RODZAJ, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { cisza, inp, lbl, btnIcon } from "./api";

// Panel → Cisza → Treści (9.12.2026): medytacje, dobre słowo, modlitwy, rozważania, lectio divina.
// Szkic widzisz tylko Ty; po publikacji pozycja pojawia się na stronie, a karta działu — gdy jest w nim pierwsza treść.
const EMPTY = { przestrzen: "cisza", typ: "medytacja", tytul: "", slug: "", opis: "", tekst: "", audio_url: "", dlugosc_s: null, kategoria: "", pora: "", rodzaj_tekstu: "", zrodlo: "", zrodlo_url: "", licencja: "", status: "szkic", publikacja_od: "" };
const CORAM_TYP = (typ) => ["modlitwa", "rozwazanie", "lectio"].includes(typ);
// Medytacja może być w Ciszy (uniwersalna) albo w Coram Deo (chrześcijańska) — reszta rodzajów ma stałe miejsce.
const CORAM = (f) => CORAM_TYP(f.typ) || (f.typ === "medytacja" && f.przestrzen === "coram");
const toLocal = (iso) => { if (!iso) return ""; const d = new Date(iso); const p = (n) => String(n).padStart(2, "0"); return isNaN(d) ? "" : `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

function Form({ item, onDone, onCancel }) {
  const [f, setF] = useState({ ...EMPTY, ...(item || {}), publikacja_od: toLocal(item?.publikacja_od) });
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy("audio"); setMsg("");
    try { const r = await uploadAudio(file); set({ audio_url: r.plik, dlugosc_s: r.dlugosc_s || f.dlugosc_s }); setMsg(`Wgrano ${file.name}. Zapisz, żeby zachować zmianę.`); }
    catch (x) { setMsg(x.message || "Nie udało się wgrać nagrania."); }
    setBusy("");
  };
  const save = async () => {
    setBusy("save"); setMsg("");
    try {
      await cisza("tresc_save", { id: item?.id || "", dane: { ...f, publikacja_od: f.publikacja_od ? new Date(f.publikacja_od).toISOString() : null, przestrzen: CORAM(f) ? "coram" : "cisza" } });
      onDone();
    } catch (x) { setMsg(x.message); setBusy(""); }
  };
  const missing = [!f.tytul.trim() && "tytuł", !f.tekst.trim() && !f.audio_url && "tekst albo nagranie", f.typ === "modlitwa" && !f.rodzaj_tekstu && "oznaczenie: tradycyjny / autorski"].filter(Boolean);

  return (
    <div className="border border-[#C9A24A]/40 p-5 space-y-5">
      <div className="flex items-center justify-between"><p className="technical text-[10px] gold-text">{item?.id ? "EDYCJA TREŚCI" : "NOWA TREŚĆ"}</p><button type="button" onClick={onCancel} className="text-sm text-foreground/55 hover:text-foreground">Zamknij</button></div>
      {msg && <Notice tone={/Wgrano/.test(msg) ? "gold" : "error"}>{msg}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={lbl}><span>Rodzaj</span>
          <select className={inp} value={f.typ} onChange={(e) => set({ typ: e.target.value })}>{Object.entries(TYP).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <span className="block text-foreground/45">{f.typ === "dobre_slowo" ? "Trafi do banku codziennych refleksji." : CORAM(f) ? "Pojawi się w Coram Deo (przestrzeń chrześcijańska)." : "Pojawi się w Ciszy (dla każdego)."}</span>
        </label>
        {f.typ === "medytacja" && <label className={lbl}><span>Gdzie</span>
          <select className={inp} value={f.przestrzen === "coram" ? "coram" : "cisza"} onChange={(e) => set({ przestrzen: e.target.value })}><option value="cisza">Cisza — medytacja uniwersalna</option><option value="coram">Coram Deo — medytacja chrześcijańska</option></select></label>}
        <label className={lbl}><span>Tytuł *</span><input className={inp} value={f.tytul} maxLength={200} onChange={(e) => set({ tytul: e.target.value })} /></label>
      </div>
      {CORAM(f) && (
        <div className="grid gap-4 sm:grid-cols-3">
          {!["lectio", "medytacja"].includes(f.typ) && <label className={lbl}><span>Kategoria</span>
            <select className={inp} value={f.kategoria || ""} onChange={(e) => set({ kategoria: e.target.value })}><option value="">—</option>{Object.entries(KATEGORIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
          <label className={lbl}><span>Rytm dnia (opcjonalnie)</span>
            <select className={inp} value={f.pora || ""} onChange={(e) => set({ pora: e.target.value })}><option value="">— nie w rytmie dnia —</option>{Object.entries(PORA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className={lbl}><span>Charakter tekstu{f.typ === "modlitwa" ? " *" : ""}</span>
            <select className={inp} value={f.rodzaj_tekstu || ""} onChange={(e) => set({ rodzaj_tekstu: e.target.value })}><option value="">—</option>{Object.entries(RODZAJ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
      )}
      <label className={lbl}><span>Krótki opis (na liście, do 600 znaków)</span><textarea className={inp} rows={2} maxLength={600} value={f.opis || ""} onChange={(e) => set({ opis: e.target.value })} /></label>
      <label className={lbl}><span>Tekst (modlitwa, rozważanie, słowo) — pusta linia = nowy akapit</span><textarea className={`${inp} font-serif`} rows={10} maxLength={20000} value={f.tekst || ""} onChange={(e) => set({ tekst: e.target.value })} /></label>
      <div className="space-y-2 border hairline p-4">
        <p className="technical text-[10px] text-foreground/55">NAGRANIE (OPCJONALNIE)</p>
        {f.audio_url && <div className="flex flex-wrap items-center gap-3"><audio controls preload="none" src={f.audio_url} className="h-9" /><button type="button" onClick={() => set({ audio_url: "", dlugosc_s: null })} className="text-xs text-[#E8676A] underline">Usuń nagranie</button></div>}
        <label className="btn-ghost !px-3 !py-1.5 text-[11px] inline-flex items-center gap-2 cursor-pointer">
          {busy === "audio" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {f.audio_url ? "Wgraj inne nagranie" : "Wgraj MP3 / M4A"}
          <input type="file" accept=".mp3,.m4a,audio/*" className="sr-only" onChange={pick} disabled={!!busy} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={lbl}><span>Źródło tekstu (np. tradycja Kościoła, Pismo Święte, autor)</span><input className={inp} value={f.zrodlo || ""} maxLength={300} onChange={(e) => set({ zrodlo: e.target.value })} /></label>
        <label className={lbl}><span>Link do źródła (https://)</span><input className={inp} value={f.zrodlo_url || ""} onChange={(e) => set({ zrodlo_url: e.target.value })} /></label>
        <label className={lbl}><span>Prawa / licencja (dla Ciebie, niepubliczne)</span><input className={inp} value={f.licencja || ""} maxLength={300} onChange={(e) => set({ licencja: e.target.value })} /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={lbl}><span>Stan</span><select className={inp} value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="szkic">Szkic</option><option value="opublikowane">Opublikowane</option></select></label>
        {f.status === "opublikowane" && <label className={lbl}><span>Publikacja od (czas polski, opcjonalnie)</span><input type="datetime-local" className={inp} value={f.publikacja_od || ""} onChange={(e) => set({ publikacja_od: e.target.value })} /></label>}
        <label className={lbl}><span>Adres (opcjonalnie)</span><input className={inp} value={f.slug || ""} onChange={(e) => set({ slug: e.target.value })} placeholder="z tytułu" /></label>
      </div>
      {f.status === "opublikowane" && missing.length > 0 && <p className="text-xs text-[#E8C547]">Do publikacji brakuje: {missing.join(", ")}.</p>}
      <div className="flex gap-3">
        <button type="button" onClick={save} disabled={!!busy || !f.tytul.trim() || (f.status === "opublikowane" && missing.length > 0)} className="btn-relic !px-5 !py-2.5 disabled:opacity-40">{busy === "save" ? "Zapisywanie…" : "Zapisz"}</button>
        <button type="button" onClick={onCancel} className="btn-ghost !px-4 !py-2.5">Anuluj</button>
      </div>
    </div>
  );
}

export default function TresciTab() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState(null);
  const [typ, setTyp] = useState("");
  const [del, setDel] = useState(null);
  const load = () => cisza("admin_list").then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const act = async (fn) => { setErr(""); try { await fn(); await load(); } catch (e) { setErr(e.message); } };
  if (!d && !err) return <SkeletonList rows={4} />;
  const all = d?.tresci || [];
  const rows = all.filter((t) => !typ || t.typ === typ);
  const move = (i, dir) => { const l = [...rows]; const j = i + dir; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; act(() => cisza("kolejnosc", { ids: l.map((x) => x.id) })); };

  return (
    <div className="space-y-5">
      {edit ? <Form item={edit === "new" ? null : edit} onDone={() => { setEdit(null); load(); }} onCancel={() => setEdit(null)} /> : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setEdit("new")} className="btn-relic !py-3 !px-5">Dodaj treść</button>
          <FilterChips label="Rodzaj" value={typ} onChange={setTyp} items={[["", "Wszystkie", all.length], ...Object.entries(TYP).map(([k, v]) => [k, v.lista, all.filter((t) => t.typ === k).length || null])]} />
        </div>
      )}
      {err && <Notice tone="error">{err}</Notice>}
      {typ === "dobre_slowo" && <p className="text-sm text-foreground/60">Bank refleksji. Teksty opublikowane uczestniczą w codziennej rotacji; publicznie widoczny jest tylko jeden tekst na dzień, według czasu polskiego. <a href="/cisza/dobre-slowo" target="_blank" rel="noreferrer" className="gold-text underline">Zobacz słowo na dziś</a>.</p>}
      {!rows.length && !edit && <EmptyState>Nie ma jeszcze treści{typ ? " tego rodzaju" : ""}. Działy bez opublikowanych treści są na stronie ukryte — nic pustego się nie pokazuje.</EmptyState>}
      <ul className="space-y-2">
        {rows.map((t, i) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 border hairline p-3 text-sm">
            <div className="min-w-[200px] flex-1">
              <p className="text-foreground">{t.tytul}</p>
              <p className="text-xs text-foreground/50">
                <span className={t.widoczna ? "text-[#9FD3A0]" : "text-[#E8C547]"}>{t.status === "opublikowane" ? (t.widoczna ? (t.typ === "dobre_slowo" ? "W banku" : "Opublikowane") : "Zaplanowane") : "Szkic"}</span>
                {[TYP[t.typ]?.label, t.typ === "medytacja" && t.przestrzen === "coram" && "Coram Deo", t.kategoria && KATEGORIA[t.kategoria], t.pora && PORA[t.pora], t.rodzaj_tekstu && RODZAJ[t.rodzaj_tekstu], t.audio_url ? "nagranie" : "bez nagrania", t.tekst ? "tekst" : "bez tekstu"].filter(Boolean).map((x) => ` · ${x}`).join("")}
              </p>
            </div>
            {!typ && <>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Wyżej" className={btnIcon}><ArrowUp className="h-4 w-4" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Niżej" className={btnIcon}><ArrowDown className="h-4 w-4" /></button>
            </>}
            {t.status === "opublikowane"
              ? <button type="button" onClick={() => act(() => cisza("tresc_status", { id: t.id, status: "szkic" }))} title="Cofnij publikację" aria-label="Cofnij publikację" className={btnIcon}><EyeOff className="h-4 w-4" /></button>
              : <button type="button" onClick={() => setEdit(t)} title="Otwórz, by opublikować" aria-label="Opublikuj" className={btnIcon}><Eye className="h-4 w-4" /></button>}
            {t.widoczna && t.typ !== "dobre_slowo" && <a href={treschPath(t)} target="_blank" rel="noreferrer" aria-label="Zobacz na stronie" className={btnIcon}><ExternalLink className="h-4 w-4" /></a>}
            <button type="button" onClick={() => setEdit(t)} aria-label="Edytuj" className={btnIcon}><Pencil className="h-4 w-4" /></button>
            {del === t.id ? (
              <span className="flex items-center gap-2 text-xs text-[#E8676A]">Usunąć na stałe?
                <button type="button" onClick={() => { setDel(null); act(() => cisza("tresc_delete", { id: t.id })); }} className="border border-[#BC1E22]/60 px-2 py-1">Usuń</button>
                <button type="button" onClick={() => setDel(null)} aria-label="Anuluj"><X className="h-4 w-4" /></button>
              </span>
            ) : <button type="button" onClick={() => setDel(t.id)} aria-label="Usuń" className={btnIcon}><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
