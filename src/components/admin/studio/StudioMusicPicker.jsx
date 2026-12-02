import React, { useMemo, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { hasAudio } from "@/components/exmortis/glos/musicUtils";
import { uploadAudio } from "@/components/admin/silence/library/libUtils";
import { base44 } from "@/api/base44Client";

const inp = "w-full bg-transparent border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const MODES = [["brak", "Bez muzyki"], ["utwory", "Wybrane utwory"], ["playlista", "Playlista z Głosu"], ["plik", "Własny plik"]];

// Wybór muzyki dla jednego etapu. Utwory „tylko YouTube” są wyszarzone — nie da się nimi płynnie sterować.
export default function StudioMusicPicker({ value, onChange, lib, onPlayNow }) {
  const m = value || { tryb: "brak" };
  const set = (patch) => onChange({ ...m, ...patch });
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const songs = lib?.songs || [];
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? songs.filter((x) => `${x.tytul} ${x.autor || ""}`.toLowerCase().includes(s)) : songs;
  }, [songs, q]);
  const picked = m.utwory || [];
  const toggle = (id) => set({ utwory: picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id] });

  const up = async (file, kind) => {
    setErr(""); setBusy(kind);
    try {
      if (kind === "audio") {
        const r = await uploadAudio(file);
        set({ plik: { ...(m.plik || {}), url: r.plik, tytul: (m.plik?.tytul || file.name.replace(/\.[a-z0-9]+$/i, "")) } });
      } else {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
        set({ plik: { ...(m.plik || {}), okladka: file_url } });
      }
    } catch (e) { setErr(e?.message || "Nie udało się wgrać pliku."); }
    setBusy("");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {MODES.map(([k, l]) => (
          <button key={k} type="button" onClick={() => set({ tryb: k })}
            className={`px-3 py-1.5 text-xs border rounded-full ${m.tryb === k ? "border-[#C9A24A] text-[#C9A24A]" : "hairline text-foreground/60 hover:text-foreground"}`}>{l}</button>
        ))}
      </div>

      {m.tryb === "playlista" && (
        <select value={m.playlista || ""} onChange={(e) => set({ playlista: e.target.value })} className={`${inp} bg-[#0A0A0B]`}>
          <option value="">Wszystkie utwory z własnym plikiem</option>
          {(lib?.playlists || []).map((p) => <option key={p.id} value={p.id}>{p.nazwa} ({p.utwory?.length || 0})</option>)}
        </select>
      )}

      {m.tryb === "utwory" && (
        <div className="border hairline">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Szukaj utworu…" className="w-full bg-transparent border-b hairline px-3 py-2 text-sm focus:outline-none" />
          <div className="max-h-56 overflow-y-auto">
            {!lib && <p className="p-3 text-xs text-foreground/50">Wczytuję bibliotekę Głos…</p>}
            {list.map((s) => {
              const ok = hasAudio(s);
              const n = picked.indexOf(s.id);
              return (
                <div key={s.id} className={`flex items-center gap-3 px-3 py-2 border-b hairline last:border-0 ${ok ? "" : "opacity-40"}`}>
                  <input type="checkbox" disabled={!ok} checked={n >= 0} onChange={() => toggle(s.id)} className="accent-[#C9A24A]" aria-label={s.tytul} />
                  {s.okladka ? <img src={s.okladka} alt="" className="h-8 w-8 object-cover rounded" /> : <span className="h-8 w-8 rounded border hairline" />}
                  <span className="min-w-0 flex-1 truncate text-sm">{n >= 0 && <span className="text-[#C9A24A] mr-1">{n + 1}.</span>}{s.tytul}<span className="text-foreground/40"> · {s.autor || "EXMORTIS"}</span></span>
                  {!ok && <span className="text-[10px] text-foreground/50 shrink-0">tylko YouTube</span>}
                  {ok && onPlayNow && <button type="button" onClick={() => onPlayNow(s)} title="Zagraj teraz na ekranie" className="shrink-0 text-foreground/50 hover:text-[#C9A24A]"><Play className="h-4 w-4" /></button>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {m.tryb === "plik" && (
        <div className="space-y-2">
          <label className="block text-xs text-foreground/60">Plik audio (MP3, M4A/AAC)
            <input type="file" accept=".mp3,.m4a,.aac,audio/*" className="mt-1 block text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) up(f, "audio"); e.target.value = ""; }} />
          </label>
          <input value={m.plik?.tytul || ""} onChange={(e) => set({ plik: { ...(m.plik || {}), tytul: e.target.value } })} placeholder="Tytuł utworu" className={inp} />
          <label className="block text-xs text-foreground/60">Okładka (opcjonalnie)
            <input type="file" accept="image/*" className="mt-1 block text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) up(f, "img"); e.target.value = ""; }} />
          </label>
          {m.plik?.url && <p className="text-xs text-foreground/50 truncate">Wgrany: {m.plik.url.split("/").pop()}</p>}
          {busy && <p className="text-xs text-foreground/50 flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> Wgrywam…</p>}
          {err && <p className="text-xs text-red-400">{err}</p>}
        </div>
      )}

      {m.tryb !== "brak" && (
        <div className="flex flex-wrap gap-4 text-xs text-foreground/70">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!m.losowo} onChange={(e) => set({ losowo: e.target.checked })} className="accent-[#C9A24A]" /> Losowa kolejność</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!m.zapetl} onChange={(e) => set({ zapetl: e.target.checked })} className="accent-[#C9A24A]" /> Zapętlaj</label>
        </div>
      )}
    </div>
  );
}
