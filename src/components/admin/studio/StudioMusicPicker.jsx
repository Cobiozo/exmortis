import React, { useMemo, useRef, useState } from "react";
import { GripVertical, Loader2, Play, Upload, X } from "lucide-react";
import { hasAudio } from "@/components/exmortis/glos/musicUtils";
import { uploadAudio } from "@/components/admin/silence/library/libUtils";
import { base44 } from "@/api/base44Client";
import { normMusic, ownId, queueFor } from "./studioCore";
import { inp, sel, btn, chip, Toggle } from "./studioUi";

const MODES = [["playlista", "Playlista z Głosu"], ["utwory", "Wybrane utwory"], ["brak", "Bez muzyki"]];

// Muzyka jednego etapu (Studio 2.0, 3.12.2026): playlista albo wybrane utwory z Głosu, do tego własne pliki
// (gdy utworu nie ma w albumie). Kolejność ustawiana przeciąganiem. Utwory „tylko YouTube” są wyszarzone.
// onPlayNow(song) — tylko w czasie nadawania: zagraj od razu.
export default function StudioMusicPicker({ value, onChange, lib, onPlayNow }) {
  const m = normMusic(value);
  const set = (patch) => onChange({ ...m, ...patch });
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [lyr, setLyr] = useState("");
  const fileRef = useRef(null);
  const drag = useRef(-1);
  const songs = lib?.songs || [];
  const byId = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? songs.filter((x) => `${x.tytul} ${x.autor || ""}`.toLowerCase().includes(s)) : songs;
  }, [songs, q]);
  const picked = m.utwory;
  const toggle = (id) => set({ utwory: picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id] });
  const queue = queueFor(m, lib, false);

  const addFiles = async (files) => {
    setErr("");
    const added = [];
    for (const file of files) {
      setBusy(`Wgrywam: ${file.name}`);
      try {
        const r = await uploadAudio(file);
        added.push({ url: r.plik, tytul: file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim(), okladka: "", tekst: "" });
      } catch (e) { setErr(e?.message || `Nie udało się wgrać pliku ${file.name}.`); }
    }
    setBusy("");
    if (!added.length) return;
    const pliki = [...m.pliki, ...added];
    // W trybie „Wybrane utwory” nowy plik od razu trafia do kolejki; przy „Bez muzyki” przełączamy na wybrane utwory.
    const tryb = m.tryb === "brak" ? "utwory" : m.tryb;
    onChange({ ...m, tryb, pliki, utwory: tryb === "utwory" ? [...picked, ...added.map(ownId)] : picked });
  };
  const setOwn = (url, patch) => set({ pliki: m.pliki.map((p) => (p.url === url ? { ...p, ...patch } : p)) });
  const delOwn = (url) => set({ pliki: m.pliki.filter((p) => p.url !== url), utwory: picked.filter((x) => x !== `plik:${url}`) });
  const upCover = async (url, file) => {
    setBusy("Wgrywam okładkę…");
    try { const { file_url } = await base44.integrations.Core.UploadPublicFile({ file }); setOwn(url, { okladka: file_url }); } catch { setErr("Nie udało się wgrać okładki."); }
    setBusy("");
  };

  // Kolejność (tryb „Wybrane utwory”): przeciąganie albo strzałki.
  const order = m.tryb === "utwory" ? [...picked, ...m.pliki.map(ownId).filter((id) => !picked.includes(id))] : [];
  const reorder = (from, to) => {
    if (from < 0 || to < 0 || from === to) return;
    const l = [...order];
    const [x] = l.splice(from, 1);
    l.splice(to, 0, x);
    set({ utwory: l });
  };
  const label = (id) => {
    if (id.startsWith("plik:")) { const p = m.pliki.find((x) => ownId(x) === id); return p ? { t: p.tytul || "Własne nagranie", a: "własny plik", ok: true, cover: p.okladka } : null; }
    const s = byId.get(id);
    return s ? { t: s.tytul, a: s.autor || "EXMORTIS", ok: hasAudio(s), cover: s.okladka } : null;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {MODES.map(([k, l]) => <button key={k} type="button" onClick={() => set({ tryb: k })} className={chip(m.tryb === k)}>{l}</button>)}
      </div>

      {m.tryb === "playlista" && (
        <select value={m.playlista || ""} onChange={(e) => set({ playlista: e.target.value })} className={sel} aria-label="Playlista">
          <option value="">Wszystkie utwory z plikiem audio</option>
          {(lib?.playlists || []).map((p) => <option key={p.id} value={p.id}>{p.nazwa} ({p.utwory?.length || 0})</option>)}
        </select>
      )}

      {m.tryb === "utwory" && (
        <div className="border hairline">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Szukaj w Głosie…" className="w-full bg-transparent border-b hairline px-3 py-2 text-sm focus:outline-none" aria-label="Szukaj utworu" />
          <div className="max-h-48 overflow-y-auto">
            {!lib && <p className="p-3 text-xs text-foreground/50">Wczytuję bibliotekę Głos…</p>}
            {list.map((s) => {
              const ok = hasAudio(s);
              const n = picked.indexOf(s.id);
              return (
                <div key={s.id} className={`flex items-center gap-3 px-3 py-1.5 border-b hairline last:border-0 ${ok ? "" : "opacity-40"}`}>
                  <input type="checkbox" disabled={!ok} checked={n >= 0} onChange={() => toggle(s.id)} className="accent-[#C9A24A]" aria-label={s.tytul} />
                  {s.okladka ? <img src={s.okladka} alt="" className="h-7 w-7 object-cover rounded" /> : <span className="h-7 w-7 rounded border hairline" />}
                  <span className="min-w-0 flex-1 truncate text-sm">{s.tytul}<span className="text-foreground/40"> · {s.autor || "EXMORTIS"}</span></span>
                  {!ok && <span className="text-[10px] text-foreground/50 shrink-0">tylko YouTube</span>}
                  {ok && onPlayNow && <button type="button" onClick={() => onPlayNow(s)} title="Zagraj teraz" aria-label={`Zagraj teraz: ${s.tytul}`} className="shrink-0 text-foreground/50 hover:text-[#C9A24A]"><Play className="h-4 w-4" /></button>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {order.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] text-foreground/55">Kolejność odtwarzania {m.losowo ? "(losowana przy starcie)" : "— przeciągnij, aby zmienić"}</p>
          <ol className="border hairline divide-y divide-[#2A2A2C]">
            {order.map((id, i) => {
              const it = label(id);
              if (!it) return null;
              return (
                <li key={id} draggable onDragStart={() => { drag.current = i; }} onDragOver={(e) => e.preventDefault()} onDrop={() => { reorder(drag.current, i); drag.current = -1; }}
                  className="flex items-center gap-2 px-2 py-1.5 text-sm bg-[#0B0B0C]">
                  <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-foreground/35" aria-hidden="true" />
                  <span className="w-5 text-right text-[11px] text-[#C9A24A] tabular-nums">{i + 1}.</span>
                  <span className="min-w-0 flex-1 truncate">{it.t}<span className="text-foreground/40"> · {it.a}</span></span>
                  <button type="button" disabled={i === 0} onClick={() => reorder(i, i - 1)} className="text-[11px] text-foreground/45 hover:text-[#C9A24A] disabled:opacity-30" aria-label="Wyżej">↑</button>
                  <button type="button" disabled={i === order.length - 1} onClick={() => reorder(i, i + 1)} className="text-[11px] text-foreground/45 hover:text-[#C9A24A] disabled:opacity-30" aria-label="Niżej">↓</button>
                  <button type="button" onClick={() => (id.startsWith("plik:") ? delOwn(id.slice(5)) : toggle(id))} className="text-foreground/40 hover:text-red-400" aria-label="Usuń z kolejki"><X className="h-4 w-4" /></button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* Własne pliki — gdy utworu nie ma w albumie. */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy} className={btn}><Upload className="h-4 w-4" /> Dodaj własny plik</button>
          <span className="text-[11px] text-foreground/45">MP3, M4A lub AAC — gdy utworu nie ma w Głosie</span>
          <input ref={fileRef} type="file" multiple accept=".mp3,.m4a,.aac,audio/*" className="hidden"
            onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ""; if (f.length) addFiles(f); }} />
        </div>
        {m.pliki.map((p) => (
          <div key={p.url} className="border hairline p-2 space-y-2">
            <div className="flex items-center gap-2">
              {p.okladka ? <img src={p.okladka} alt="" className="h-9 w-9 object-cover rounded" /> : <span className="grid h-9 w-9 place-items-center rounded border hairline text-[9px] text-foreground/40">brak</span>}
              <input className={`${inp} !py-1.5`} value={p.tytul || ""} maxLength={120} onChange={(e) => setOwn(p.url, { tytul: e.target.value })} placeholder="Tytuł utworu" aria-label="Tytuł własnego pliku" />
              <button type="button" onClick={() => delOwn(p.url)} className="text-foreground/40 hover:text-red-400" aria-label="Usuń plik"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-foreground/60">
              <label className="cursor-pointer hover:text-[#C9A24A]">{p.okladka ? "Zmień okładkę" : "Dodaj okładkę"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upCover(p.url, f); }} />
              </label>
              <button type="button" onClick={() => setLyr(lyr === p.url ? "" : p.url)} className="hover:text-[#C9A24A]">{p.tekst ? "Tekst piosenki ✓" : "Dodaj tekst piosenki (napisy)"}</button>
            </div>
            {lyr === p.url && <textarea rows={5} className={inp} value={p.tekst || ""} maxLength={8000} onChange={(e) => setOwn(p.url, { tekst: e.target.value })} placeholder="Tekst utworu — zwrotki oddziel pustym wierszem" aria-label="Tekst piosenki" />}
          </div>
        ))}
        {m.tryb === "playlista" && m.pliki.length > 0 && (
          <p className="text-[11px] text-foreground/50">
            Własne pliki grają jako pierwsze, potem playlista.{" "}
            <button type="button" onClick={() => onChange({ ...m, tryb: "utwory", utwory: m.pliki.map(ownId) })} className="underline hover:text-[#C9A24A]">Graj tylko własne pliki</button>
          </p>
        )}
        {busy && <p className="text-xs text-foreground/50 flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> {busy}</p>}
        {err && <p className="text-xs text-red-400">{err}</p>}
      </div>

      {m.tryb !== "brak" && (
        <div className="flex flex-wrap items-center gap-4">
          <Toggle label="Losowa kolejność" value={m.losowo} onChange={(v) => set({ losowo: v })} />
          <Toggle label="Zapętlaj" value={m.zapetl} onChange={(v) => set({ zapetl: v })} />
          <span className={`ml-auto text-[11px] ${queue.length ? "text-foreground/45" : "text-amber-300"}`}>
            {queue.length ? `W kolejce: ${queue.length} ${queue.length === 1 ? "utwór" : queue.length < 5 ? "utwory" : "utworów"}` : lib ? "Brak utworów z plikiem audio — wybierz inne albo dodaj własny plik" : ""}
          </span>
        </div>
      )}
    </div>
  );
}
