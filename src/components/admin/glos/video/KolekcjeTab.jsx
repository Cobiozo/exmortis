import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { EmptyState, Notice, SkeletonList } from "@/components/admin/ui/kit";

const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const call = (payload) => base44.functions.invoke("glosWideo", payload).then((r) => {
  if (r?.data?.error) throw new Error(r.data.error);
  return r?.data;
});

const blank = () => ({ tytul: "", opis: "", okladka: "", kolejnosc: 0, status: "opublikowana" });

// Kolekcje filmów (np. „Wieczory powrotu”). Dopóki żadnej nie ma, strona Głosu ich nie pokazuje.
export default function KolekcjeTab() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => call({ action: "admin_list" })
    .then((d) => setRows(Array.isArray(d.kolekcje) ? d.kolekcje : []))
    .catch((e) => { setErr(e?.response?.data?.error || e?.message || "Nie udało się wczytać kolekcji."); setRows([]); });
  useEffect(() => { load(); }, []);

  const save = async () => {
    setBusy(true); setErr("");
    try { await call({ action: "kolekcja_save", id: form.id, dane: form }); setForm(null); await load(); }
    catch (e) { setErr(e?.response?.data?.error || e?.message || "Nie udało się zapisać kolekcji."); }
    setBusy(false);
  };
  const del = async (k) => {
    if (!(await confirmDialog(`Usunąć kolekcję „${k.tytul}”? Filmy zostaną, tylko bez kolekcji.`))) return;
    try { await call({ action: "kolekcja_delete", id: k.id }); await load(); }
    catch (e) { setErr(e?.response?.data?.error || "Nie udało się usunąć kolekcji."); }
  };
  const move = async (i, dir) => {
    const list = [...rows];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setRows(list);
    await call({ action: "kolejnosc", co: "kolekcje", ids: list.map((k) => k.id) }).catch(() => load());
  };
  const pickCover = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true);
    try { const { file_url } = await base44.integrations.Core.UploadPublicFile({ file }); setForm((x) => ({ ...x, okladka: file_url })); }
    catch (e2) { setErr(e2?.message || "Nie udało się wgrać okładki."); }
    setBusy(false); e.target.value = "";
  };

  if (!rows) return <SkeletonList rows={3} h="h-14" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="technical text-[10px] text-foreground/45">KOLEKCJE · {rows.length}</p>
        <button type="button" onClick={() => setForm(blank())} className="btn-relic inline-flex items-center gap-2 !px-4 !py-2 text-[13px]"><Plus className="h-4 w-4" />Nowa kolekcja</button>
      </div>
      {err && <Notice tone="error">{err}</Notice>}

      {form && (
        <div className="space-y-4 border hairline p-4">
          <p className="technical text-[10px] gold-text">{form.id ? "EDYCJA KOLEKCJI" : "NOWA KOLEKCJA"}</p>
          <label className="block"><span className="technical text-[10px] text-foreground/55 block mb-2">NAZWA</span>
            <input value={form.tytul} onChange={(e) => setForm({ ...form, tytul: e.target.value })} maxLength={160} className={inp} /></label>
          <label className="block"><span className="technical text-[10px] text-foreground/55 block mb-2">OPIS</span>
            <textarea rows={3} value={form.opis || ""} onChange={(e) => setForm({ ...form, opis: e.target.value })} maxLength={2000} className={inp} /></label>
          <label className="block"><span className="technical text-[10px] text-foreground/55 block mb-2">OKŁADKA</span>
            <div className="flex gap-2">
              <input value={form.okladka || ""} onChange={(e) => setForm({ ...form, okladka: e.target.value })} className={inp} />
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 border hairline px-3 text-xs text-foreground/70 hover:border-[#C9A24A]">
                <Upload className="h-4 w-4" />Wgraj
                <input type="file" accept="image/*" onChange={pickCover} disabled={busy} className="hidden" />
              </label>
            </div>
            {form.okladka && <img src={form.okladka} alt="" className="mt-2 aspect-video w-full max-w-[200px] object-cover" />}
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="technical text-[10px] text-foreground/55 block mb-2">KOLEJNOŚĆ</span>
              <input type="number" value={form.kolejnosc ?? 0} onChange={(e) => setForm({ ...form, kolejnosc: Number(e.target.value) || 0 })} className={inp} /></label>
            <label className="block"><span className="technical text-[10px] text-foreground/55 block mb-2">STAN</span>
              <select value={form.status || "opublikowana"} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inp}>
                <option value="opublikowana">Widoczna</option>
                <option value="ukryta">Ukryta</option>
              </select></label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setForm(null)} className="btn-ghost !px-4 !py-2 text-[13px]">Anuluj</button>
            <button type="button" onClick={save} disabled={busy || !String(form.tytul || "").trim()} className="btn-relic !px-5 !py-2 text-[13px] disabled:opacity-50">{busy ? "Zapisuję…" : "Zapisz kolekcję"}</button>
          </div>
        </div>
      )}

      {!rows.length && !form ? (
        <EmptyState>Nie ma jeszcze żadnej kolekcji. Filmy możesz dodawać bez kolekcji — kolekcje przydadzą się, gdy będzie ich więcej.</EmptyState>
      ) : (
        <ul className="divide-y divide-[#3D3D3F]/60 border hairline">
          {rows.map((k, i) => (
            <li key={k.id} className="flex flex-wrap items-center gap-3 p-3">
              <span className="h-12 w-20 shrink-0 overflow-hidden bg-[#0F0F10]">{k.okladka && <img src={k.okladka} alt="" className="h-full w-full object-cover" />}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-foreground">{k.tytul}</p>
                <p className="text-xs text-foreground/50">{k.filmy || 0} filmów · {k.status === "ukryta" ? "ukryta" : "widoczna"} · /{k.slug}</p>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => move(i, -1)} aria-label="W górę" className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-[#C9A24A]"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" onClick={() => move(i, 1)} aria-label="W dół" className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-[#C9A24A]"><ArrowDown className="h-4 w-4" /></button>
                <button type="button" onClick={() => setForm({ ...k })} aria-label={`Edytuj ${k.tytul}`} className="grid h-9 w-9 place-items-center text-foreground/60 hover:text-[#C9A24A]"><Pencil className="h-4 w-4" /></button>
                <button type="button" onClick={() => del(k)} aria-label={`Usuń ${k.tytul}`} className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-[#E8676A]"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {busy && <p className="text-xs text-foreground/50"><Loader2 className="inline h-3 w-3 animate-spin" /> Zapisuję…</p>}
    </div>
  );
}