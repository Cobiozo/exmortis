import React, { useEffect, useState } from "react";
import { Plus, Trash2, Upload, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { songPath, isPublic } from "@/components/exmortis/glos/musicUtils";

const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const KINDS = [["plik", "Plik do pobrania"], ["utwor", "Utwór z Głosu"], ["link", "Link"]];

// Przyciski pod lekcją: plik do pobrania (np. ćwiczenie PDF), utwór z Głosu albo dowolny link.
export default function LessonButtons({ value, onChange }) {
  const [songs, setSongs] = useState(null);
  const [busy, setBusy] = useState(-1);
  const [err, setErr] = useState("");
  const list = Array.isArray(value) ? value : [];
  const upd = (i, patch) => onChange(list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  useEffect(() => {
    if (songs || !list.some((b) => b.kind === "utwor")) return;
    base44.entities.Utwor.filter({}, { sort: "kolejnosc", limit: 300 }).then((p) => setSongs((p.items || []).filter(isPublic)));
  }, [list, songs]);

  const upload = async (i, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(i); setErr("");
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      upd(i, { file_uri, file_name: file.name, label: list[i].label || file.name.replace(/\.[^.]+$/, "") });
    } catch (e2) {
      setErr(e2?.message || "Nie udało się wgrać pliku. Spróbuj ponownie.");
    } finally { setBusy(-1); }
  };

  return (
    <div className="space-y-2">
      <p className="technical text-[10px] text-foreground/50">PRZYCISKI POD LEKCJĄ (OPCJONALNIE)</p>
      {list.map((b, i) => (
        <div key={i} className="grid gap-2 md:grid-cols-[150px_1fr_1.4fr_auto] items-center">
          <select className={inp} value={b.kind} onChange={(e) => upd(i, { kind: e.target.value, url: "", file_uri: "", file_name: "" })}>
            {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <input className={inp} value={b.label || ""} onChange={(e) => upd(i, { label: e.target.value })} placeholder="Napis na przycisku" />
          {b.kind === "plik" ? (
            <label className="btn-ghost cursor-pointer !px-3 !py-2 text-[10px] !justify-start">
              {busy === i ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span className="truncate">{b.file_name || "Wgraj plik"}</span>
              <input type="file" className="hidden" onChange={(e) => upload(i, e)} disabled={busy >= 0} />
            </label>
          ) : b.kind === "utwor" ? (
            <select className={inp} value={b.url || ""} onChange={(e) => upd(i, { url: e.target.value, label: b.label || e.target.selectedOptions[0]?.text })}>
              <option value="">{songs ? "Wybierz utwór" : "Wczytuję…"}</option>
              {(songs || []).map((s) => <option key={s.id} value={songPath(s)}>{s.tytul}</option>)}
            </select>
          ) : (
            <input className={inp} value={b.url || ""} onChange={(e) => upd(i, { url: e.target.value })} placeholder="https://… albo /cisza" />
          )}
          <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="Usuń przycisk" className="text-foreground/50 hover:text-[#E8C547] p-2"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      {err && <p className="text-xs text-[#E8C547]">{err}</p>}
      {list.length < 10 && (
        <button type="button" onClick={() => onChange([...list, { kind: "plik", label: "" }])} className="btn-ghost !px-3 !py-1.5 text-[10px]">
          <Plus className="h-4 w-4" /> Dodaj przycisk
        </button>
      )}
    </div>
  );
}