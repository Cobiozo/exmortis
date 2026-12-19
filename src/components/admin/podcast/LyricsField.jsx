import React, { useRef, useState } from "react";
import { FileUp, Undo2 } from "lucide-react";
import { lyricsFromFile } from "@/lib/lyricsImport";
import { inp, lbl } from "./podAdmin";

// Tekst utworu (19.12.2026): wpisywany w oknie jak dotąd ALBO wczytany z pliku z napisami (.srt, także .vtt, .lrc, .txt).
// Import wstawia sam tekst — bez numerów i czasów — do tego samego okna, gdzie można go poprawić przed zapisem.
// Gdy w oknie był już tekst, import go zastępuje, a „Cofnij” przywraca poprzednią wersję.
const MAX = 512 * 1024;

export default function LyricsField({ value, onChange }) {
  const fileRef = useRef(null);
  const [info, setInfo] = useState(null); // { msg, prev } albo { err }

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX) { setInfo({ err: "Plik jest za duży jak na tekst piosenki (najwyżej 512 KB)." }); return; }
    try {
      const r = lyricsFromFile(file.name, await file.text());
      const prev = value;
      onChange(r.tekst);
      setInfo({ msg: `Wczytano ${r.linie} ${r.linie === 1 ? "linię" : r.linie % 10 >= 2 && r.linie % 10 <= 4 && (r.linie % 100 < 10 || r.linie % 100 >= 20) ? "linie" : "linii"} z pliku ${file.name} (${r.format}). Sprawdź tekst przed zapisem.`, prev: prev.trim() ? prev : null });
    } catch (err) {
      setInfo({ err: err?.message || "Nie udało się odczytać pliku." });
    }
  };

  return (
    <div className={lbl}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="song-lyrics">Tekst utworu (pokazuje się jako rozwijany „Tekst utworu”)</label>
        <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost !min-h-[32px] !px-3 !py-1 text-[12px]">
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" />Importuj z pliku SRT
        </button>
        <input ref={fileRef} type="file" accept=".srt,.vtt,.lrc,.txt,application/x-subrip,text/vtt,text/plain" className="hidden" onChange={pick} />
      </div>
      <textarea id="song-lyrics" rows={8} className={inp} value={value} onChange={(e) => { onChange(e.target.value); if (info?.prev) setInfo((x) => x && { msg: x.msg }); }}
        placeholder="Wpisz tekst albo zaimportuj plik .srt (także .lrc, .vtt, .txt) — numery i czasy napisów zostaną pominięte." />
      {info?.msg && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-foreground/60" role="status">
          <span>{info.msg}</span>
          {info.prev && (
            <button type="button" onClick={() => { onChange(info.prev); setInfo(null); }} className="inline-flex items-center gap-1 text-[#C9A24A] hover:underline">
              <Undo2 className="h-3 w-3" aria-hidden="true" />Cofnij (przywróć poprzedni tekst)
            </button>
          )}
        </p>
      )}
      {info?.err && <p className="text-[12px] blood-text" role="alert">{info.err}</p>}
    </div>
  );
}
