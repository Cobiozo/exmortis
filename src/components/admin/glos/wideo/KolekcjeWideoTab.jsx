import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Pencil, Trash2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { EmptyState, Notice } from "@/components/admin/ui/kit";
import { inp, lbl, wideo } from "./wideoApi";

// Głos → Wideo → Kolekcje (6.12.2026): np. „Wieczory powrotu”. Na stronie kolekcja pojawia się jako filtr,
// gdy ma co najmniej jeden opublikowany film. Usunięcie kolekcji nie usuwa filmów — zostają bez kolekcji.
const EMPTY = { tytul: "", slug: "", opis: "", okladka: "", status: "opublikowana" };

function Form({ k, onDone, onCancel }) {
  const [f, setF] = useState({ ...EMPTY, ...(k || {}) });
  const [busy, setBusy] = useState(false);
  const [cover, setCover] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setCover(true);
    try { set({ okladka: (await base44.integrations.Core.UploadPublicFile({ file })).file_url }); } catch { setMsg("Nie udało się wgrać okładki."); } finally { setCover(false); }
  };
  const save = async () => {
    setBusy(true); setMsg("");
    try { await wideo("kolekcja_save", { id: k?.id || "", dane: f }); onDone(); } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="border border-[#C9A24A]/40 p-5 space-y-4 max-w-2xl">
      <p className="technical text-[10px] text-foreground/55">{k?.id ? "EDYCJA KOLEKCJI" : "NOWA KOLEKCJA"}</p>
      {msg && <Notice tone="error">{msg}</Notice>}
      <label className={lbl}><span>Nazwa *</span><input className={inp} value={f.tytul} maxLength={160} onChange={(e) => set({ tytul: e.target.value })} placeholder="np. Wieczory powrotu" /></label>
      <label className={lbl}><span>Opis (nad listą filmów)</span><textarea className={inp} rows={3} maxLength={2000} value={f.opis || ""} onChange={(e) => set({ opis: e.target.value })} /></label>
      <label className={lbl}><span>Adres (opcjonalnie)</span><input className={inp} value={f.slug || ""} onChange={(e) => set({ slug: e.target.value })} placeholder="puste — powstanie z nazwy" /><span className="block text-foreground/45">/glos/wideo?kolekcja={f.slug || "…"}</span></label>
      <div className="flex flex-wrap items-center gap-3">
        {f.okladka && <img src={f.okladka} alt="" className="w-32 aspect-video object-cover border hairline" />}
        <label className="btn-ghost !px-3 !py-1.5 text-[11px] inline-flex items-center gap-2 cursor-pointer">
          {cover ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {f.okladka ? "Zmień okładkę" : "Okładka (opcjonalnie)"}
          <input type="file" accept="image/*" className="sr-only" onChange={pick} disabled={cover} />
        </label>
        {f.okladka && <button type="button" onClick={() => set({ okladka: "" })} className="text-xs underline text-foreground/60">Usuń</button>}
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" className="accent-[#C9A24A]" checked={f.status === "ukryta"} onChange={(e) => set({ status: e.target.checked ? "ukryta" : "opublikowana" })} />
        Ukryj kolekcję na stronie (filmy nadal widać na liście „Wszystkie”)
      </label>
      <div className="flex gap-3">
        <button type="button" onClick={save} disabled={busy || !f.tytul.trim()} className="btn-relic !px-5 !py-2.5 disabled:opacity-40">{busy ? "Zapisywanie…" : "Zapisz kolekcję"}</button>
        <button type="button" onClick={onCancel} className="btn-ghost !px-4 !py-2.5">Anuluj</button>
      </div>
    </div>
  );
}

export default function KolekcjeWideoTab() {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const load = () => wideo("admin_list").then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (err && !data) return <Notice tone="error">{err}</Notice>;
  if (!data) return <p className="text-sm text-foreground/50">Ładowanie…</p>;
  const ks = data.kolekcje;
  const act = async (fn) => { setErr(""); try { await fn(); await load(); } catch (e) { setErr(e.message); } };
  const move = (i, dir) => {
    const list = [...ks]; const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    act(() => wideo("kolejnosc", { co: "kolekcje", ids: list.map((x) => x.id) }));
  };
  return (
    <div className="space-y-4">
      {edit ? <Form k={edit === "new" ? null : edit} onDone={() => { setEdit(null); load(); }} onCancel={() => setEdit(null)} />
        : <button type="button" onClick={() => setEdit("new")} className="btn-relic !py-3 !px-5">Nowa kolekcja</button>}
      {err && <Notice tone="error">{err}</Notice>}
      {!ks.length && !edit && <EmptyState>Nie ma jeszcze kolekcji — i nie muszą być. Filmy bez kolekcji są na liście w Głosie → Wideo. Kolekcja (np. „Wieczory powrotu”) dodaje na stronie filtr nad listą.</EmptyState>}
      {ks.map((k, i) => (
        <div key={k.id} className="border hairline p-4 flex flex-wrap items-center gap-4 text-sm">
          <div className="flex-1 min-w-[200px]">
            <p className="text-foreground">{k.tytul}</p>
            <p className="text-xs text-foreground/45">{k.status === "ukryta" ? "Ukryta" : "Widoczna"} · {k.filmy} {Number(k.filmy) === 1 ? "film" : "filmów"} · /glos/wideo?kolekcja={k.slug}</p>
          </div>
          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Wyżej" className="p-1.5 text-foreground/50 hover:text-[#C9A24A] disabled:opacity-20"><ArrowUp className="h-4 w-4" /></button>
          <button type="button" onClick={() => move(i, 1)} disabled={i === ks.length - 1} aria-label="Niżej" className="p-1.5 text-foreground/50 hover:text-[#C9A24A] disabled:opacity-20"><ArrowDown className="h-4 w-4" /></button>
          <button type="button" onClick={() => setEdit(k)} aria-label="Edytuj" className="p-1.5 text-foreground/50 hover:text-[#C9A24A]"><Pencil className="h-4 w-4" /></button>
          {confirmId === k.id ? (
            <>
              <span className="text-xs text-[#E8676A]">Usunąć kolekcję? Filmy zostaną, bez kolekcji.</span>
              <button type="button" onClick={() => { setConfirmId(null); act(() => wideo("kolekcja_delete", { id: k.id })); }} aria-label="Potwierdź usunięcie" className="p-1.5 border border-[#BC1E22]/60 text-[#BC1E22]"><Trash2 className="h-4 w-4" /></button>
              <button type="button" onClick={() => setConfirmId(null)} aria-label="Anuluj" className="p-1.5 text-foreground/50"><X className="h-4 w-4" /></button>
            </>
          ) : <button type="button" onClick={() => setConfirmId(k.id)} aria-label="Usuń" className="p-1.5 text-foreground/50 hover:text-[#BC1E22]"><Trash2 className="h-4 w-4" /></button>}
        </div>
      ))}
    </div>
  );
}
