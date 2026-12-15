import React, { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, GripVertical, Trash2, X } from "lucide-react";
import { inp, lbl } from "./podAdmin";
import CoverField from "./CoverField";
import { RODZAJ, albumPath, rodzajOf, slugify } from "@/components/exmortis/glos/musicUtils";

// Jedna playlista muzyczna: nazwa, opis, widoczność, utwory w kolejności (dodaj, przesuń, usuń).
// Zwinięta (27.11.2026): sam nagłówek — nazwa, liczba utworów, widoczność; po rozwinięciu opis i utwory.
// Uchwyt i strzałki (30.11.2026): kolejność playlist na /glos.
export default function MusicPlaylistCard({ p, songs, open = true, onToggle, onSave, onDelete, handle, canUp, canDown, onUp, onDown }) {
  const [nazwa, setNazwa] = useState(p.nazwa || "");
  const [opis, setOpis] = useState(p.opis || "");
  const [rok, setRok] = useState(p.rok ? String(p.rok) : "");
  const [slug, setSlug] = useState(p.slug || "");
  const [err, setErr] = useState("");
  const saveRok = () => { const n = parseInt(rok, 10); const v = n >= 1900 && n <= 2100 ? n : null; if (v !== (p.rok || null)) onSave({ rok: v }); if (!v) setRok(""); };
  const saveSlug = () => { const v = slugify(slug); setSlug(v); if (v !== (p.slug || "")) onSave({ slug: v }); };
  const ids = p.utwory || [];
  const title = (id) => songs.find((s) => s.id === id)?.tytul || "(usunięty utwór)";
  const free = songs.filter((s) => !ids.includes(s.id));
  const move = (i, d) => { const l = [...ids]; [l[i], l[i + d]] = [l[i + d], l[i]]; onSave({ utwory: l }); };

  return (
    <div className={`border hairline p-4 ${open ? "space-y-3" : ""}`}>
      <div className="flex items-center gap-3">
        {handle && (
          <span {...handle} aria-label="Przeciągnij, aby zmienić kolejność" className="-ml-1 cursor-grab touch-none text-foreground/35 hover:text-foreground/70 active:cursor-grabbing">
            <GripVertical className="h-5 w-5" />
          </span>
        )}
        {onUp && (
          <span className="flex flex-col">
            <button onClick={onUp} disabled={!canUp} aria-label="Playlista wyżej" className="text-foreground/50 hover:gold-text disabled:opacity-20"><ArrowUp className="h-3.5 w-3.5" /></button>
            <button onClick={onDown} disabled={!canDown} aria-label="Playlista niżej" className="text-foreground/50 hover:gold-text disabled:opacity-20"><ArrowDown className="h-3.5 w-3.5" /></button>
          </span>
        )}
        <button onClick={onToggle} aria-expanded={open} aria-label={open ? "Zwiń playlistę" : "Rozwiń playlistę"} className="text-foreground/60 hover:gold-text">
          <ChevronDown className={`h-5 w-5 transition-transform ${open ? "" : "-rotate-90"}`} />
        </button>
        <input value={nazwa} onChange={(e) => setNazwa(e.target.value)} onBlur={() => nazwa.trim() && nazwa !== p.nazwa && onSave({ nazwa: nazwa.trim() })} aria-label="Nazwa playlisty" className="bg-transparent shop-heading text-lg flex-1 min-w-0" />
        <button onClick={onToggle} className="text-xs text-foreground/50 whitespace-nowrap hover:text-foreground">{ids.length} {ids.length === 1 ? "utwór" : ids.length % 10 >= 2 && ids.length % 10 <= 4 && (ids.length % 100 < 12 || ids.length % 100 > 14) ? "utwory" : "utworów"}</button>
        <span className="text-xs text-foreground/50">{p.widoczna ? "Widoczna" : "Ukryta"}</span>
        <button onClick={() => onSave({ widoczna: !p.widoczna })} aria-label="Widoczność" className="text-foreground/50">{p.widoczna ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
        <button onClick={onDelete} aria-label="Usuń playlistę" className="text-foreground/40 hover:text-[#BC1E22]"><Trash2 className="h-4 w-4" /></button>
      </div>
      {open && (<>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
        <label className={lbl}><span>Rodzaj (decyduje o stronie albumu lub kolekcji w Głosie)</span>
          <select value={rodzajOf(p)} onChange={(e) => onSave({ rodzaj: e.target.value })} className="bg-black border hairline px-3 py-2 text-sm w-full">
            {Object.entries(RODZAJ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className={lbl}><span>Rok wydania</span>
          <input inputMode="numeric" value={rok} onChange={(e) => setRok(e.target.value.replace(/\D/g, "").slice(0, 4))} onBlur={saveRok} placeholder="np. 2026" className={inp} />
        </label>
      </div>
      {rodzajOf(p) !== "tematyczna" && (
        <label className="flex items-start gap-2 text-sm text-foreground/80">
          <input type="checkbox" checked={!!p.wyrozniona} onChange={(e) => onSave({ wyrozniona: e.target.checked })} className="mt-1" />
          <span>Premiera na stronie Głosu<span className="block text-xs text-foreground/50">Wyróżniony album lub kolekcja w sekcji „Najnowsza premiera”. Możesz wyróżnić jedną pozycję. Domyślnie pokazuje się najnowsza.</span></span>
        </label>
      )}
      <label className={lbl}><span>Opis (na stronie albumu lub kolekcji i w podglądzie linku)</span>
        <textarea value={opis} onChange={(e) => setOpis(e.target.value)} onBlur={() => opis !== (p.opis || "") && onSave({ opis })} rows={3} placeholder="2–3 zdania o albumie lub kolekcji" className={inp} />
      </label>
      <div className="grid gap-4 lg:grid-cols-2">
        <CoverField label="Okładka albumu lub kolekcji (kwadrat)" value={p.okladka || ""} onChange={(url) => onSave({ okladka: url })} onError={setErr} />
        <div className="space-y-2">
          <label className={lbl}><span>Adres strony</span>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} onBlur={saveSlug} placeholder={slugify(p.nazwa)} className={inp} />
          </label>
          <p className="text-xs text-foreground/50">Strona: <a href={albumPath(p)} target="_blank" rel="noreferrer" className="underline hover:gold-text">exmortis.pl{albumPath(p)}</a>{!p.widoczna && " (ukryta — strona niedostępna)"}</p>
          {!p.okladka && <p className="text-xs text-foreground/50">Bez okładki strona pokaże okładkę pierwszego utworu z okładką.</p>}
          {err && <p className="text-xs text-[#E24449]">{err}</p>}
        </div>
      </div>
      <ol className="space-y-1">
        {ids.map((id, i) => (
          <li key={id} className="flex items-center gap-2 border hairline px-2 py-1.5 text-xs bg-[#0A0A0B]">
            <span className="w-5 text-foreground/40">{i + 1}.</span>
            <span className="flex-1 truncate">{title(id)}</span>
            <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Wyżej" className="disabled:opacity-20"><ArrowUp className="h-3.5 w-3.5" /></button>
            <button onClick={() => move(i, 1)} disabled={i === ids.length - 1} aria-label="Niżej" className="disabled:opacity-20"><ArrowDown className="h-3.5 w-3.5" /></button>
            <button onClick={() => onSave({ utwory: ids.filter((x) => x !== id) })} aria-label="Usuń z playlisty"><X className="h-3.5 w-3.5" /></button>
          </li>
        ))}
        {!ids.length && <li className="text-xs text-foreground/45">Pusta playlista. Dodaj utwory poniżej.</li>}
      </ol>
      {free.length > 0 && (
        <select value="" onChange={(e) => e.target.value && onSave({ utwory: [...ids, e.target.value] })} className="bg-black border hairline px-3 py-2 text-sm w-full sm:w-auto" aria-label="Dodaj utwór">
          <option value="">+ Dodaj utwór…</option>
          {free.map((s) => <option key={s.id} value={s.id}>{s.tytul}</option>)}
        </select>
      )}
      </>)}
    </div>
  );
}