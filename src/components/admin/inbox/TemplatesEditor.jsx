import React, { useState } from "react";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Edycja gotowych odpowiedzi Skrzynki (28.11.2026). {imie} wstawia imię nadawcy.
export default function TemplatesEditor({ templates, onSaved, onClose }) {
  const [list, setList] = useState(() => (templates || []).map((t) => ({ ...t })));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const upd = (i, k, v) => setList((l) => l.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  const save = async () => {
    setBusy(true); setErr("");
    try { const r = await base44.functions.invoke("adminDashboard", { action: "inbox_templates_save", templates: list }); onSaved(r.data.templates || []); }
    catch (e) { setErr(e?.response?.data?.error || "Nie udało się zapisać."); }
    setBusy(false);
  };
  const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
  return (
    <div className="border border-[#C9A24A]/30 p-4 space-y-4">
      <p className="text-sm text-foreground/70">Gotowe odpowiedzi do Skrzynki. W treści możesz użyć <span className="font-mono gold-text">{"{imie}"}</span> — wstawi się imię osoby, która napisała.</p>
      {list.map((t, i) => (
        <div key={i} className="space-y-2 border-t hairline pt-3">
          <div className="flex gap-2">
            <input value={t.name} onChange={(e) => upd(i, "name", e.target.value)} placeholder="Nazwa, np. Faktura" className={inp} />
            <button type="button" onClick={() => setList((l) => l.filter((_, j) => j !== i))} className="text-foreground/40 hover:blood-text p-2" aria-label="Usuń odpowiedź"><Trash2 className="h-4 w-4" /></button>
          </div>
          <textarea value={t.body} onChange={(e) => upd(i, "body", e.target.value)} rows={5} className={inp} />
        </div>
      ))}
      <button type="button" onClick={() => setList((l) => [...l, { name: "", body: "Dzień dobry {imie},\n\n\n\nPozdrawiam\nDawid" }])} className="btn-ghost !py-2 !px-3 text-[10px]"><Plus className="h-3.5 w-3.5" /> Dodaj odpowiedź</button>
      {err && <p className="text-xs text-[#E8C547]">{err}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={save} disabled={busy} className="btn-relic !py-2 !px-4 text-[11px] disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Zapisz"}</button>
        <button type="button" onClick={onClose} className="btn-ghost !py-2 !px-4 text-[11px]">Zamknij</button>
      </div>
    </div>
  );
}
