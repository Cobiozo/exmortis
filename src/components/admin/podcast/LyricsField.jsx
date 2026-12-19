import React, { useRef, useState } from "react";
import { FileUp, Undo2, Timer, X } from "lucide-react";
import { lyricsFromFile, remapTimes, brokenLines } from "@/lib/lyricsImport";
import SyncedLyrics, { syncOf } from "@/components/exmortis/glos/SyncedLyrics";
import { inp, lbl } from "./podAdmin";

// Tekst utworu (19.12.2026): wpisywany w oknie jak dotąd ALBO wczytany z pliku (.srt, także .lrc, .vtt, .txt).
// Plik z czasami (SRT/LRC/VTT) zapisuje też synchronizację (tekst_czasy) — na stronie tekst podąża wtedy za muzyką.
// Ręczna poprawka tekstu zachowuje czasy, dopóki liczba linii się zgadza; inaczej synchronizacja jest zdejmowana.
// „Sprawdź synchronizację” odtwarza audio utworu z podświetlaniem; „Przesunięcie” koryguje cały tekst naraz.
const MAX = 512 * 1024;
const plLines = (n) => (n === 1 ? "linię" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "linie" : "linii");

export default function LyricsField({ tekst, czasy, offset, audioUrl, onChange }) {
  const fileRef = useRef(null);
  const audioRef = useRef(null);
  const [info, setInfo] = useState(null); // { msg, prev } | { err } | { warn }
  const [preview, setPreview] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [tick, setTick] = useState(0);
  const sync = syncOf({ tekst_czasy: czasy });

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX) { setInfo({ err: "Plik jest za duży jak na tekst piosenki (najwyżej 512 KB)." }); return; }
    try {
      const r = lyricsFromFile(file.name, await file.text());
      const prev = { tekst, czasy: czasy || null };
      onChange({ tekst: r.tekst, tekst_czasy: r.czasy });
      const timed = r.czasy ? " z czasami — tekst będzie podświetlał się razem z muzyką" : " (bez czasów — zwykły tekst)";
      const bad = brokenLines(r.czasy || []);
      setInfo({ msg: `Wczytano ${r.linie} ${plLines(r.linie)} z pliku ${file.name}${timed}. Sprawdź tekst przed zapisem.`, prev: prev.tekst.trim() ? prev : null,
        warn: bad.length ? `Plik ma pocięte słowa (linie: ${bad.slice(0, 8).join(", ")}${bad.length > 8 ? "…" : ""}). To błąd programu, który zrobił napisy. Popraw te linie w polu obok albo wklej cały poprawny tekst — przy tej samej liczbie linii czasy zostaną zachowane.` : undefined });
    } catch (err) {
      setInfo({ err: err?.message || "Nie udało się odczytać pliku." });
    }
  };

  const edit = (value) => {
    if (!sync) { onChange({ tekst: value }); return; }
    const kept = remapTimes(sync, value);
    onChange({ tekst: value, tekst_czasy: kept });
    if (!kept) setInfo({ warn: "Liczba linii nie zgadza się już z czasami z pliku — synchronizacja została zdjęta. Cofnij zmianę albo zaimportuj plik ponownie." });
    else if (info?.prev || info?.warn) setInfo(null);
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
      <textarea id="song-lyrics" rows={8} className={inp} value={tekst} onChange={(e) => edit(e.target.value)}
        placeholder="Wpisz tekst albo zaimportuj plik .srt (także .lrc, .vtt, .txt) — numery i czasy napisów zostaną pominięte w tekście, a czasy posłużą do synchronizacji." />

      {info?.msg && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-foreground/60" role="status">
          <span>{info.msg}</span>
          {info.prev && (
            <button type="button" onClick={() => { onChange({ tekst: info.prev.tekst, tekst_czasy: info.prev.czasy }); setInfo(null); }} className="inline-flex items-center gap-1 text-[#C9A24A] hover:underline">
              <Undo2 className="h-3 w-3" aria-hidden="true" />Cofnij (przywróć poprzedni tekst)
            </button>
          )}
        </p>
      )}
      {info?.warn && <p className="text-[12px] text-[#E8C547]" role="status">{info.warn}</p>}
      {info?.err && <p className="text-[12px] blood-text" role="alert">{info.err}</p>}

      {sync && (
        <div className="space-y-3 border hairline p-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[#C9A24A]"><Timer className="h-3.5 w-3.5" aria-hidden="true" />Tekst zsynchronizowany · {sync.length} {plLines(sync.length)} z czasami</span>
            <label className="inline-flex items-center gap-2 text-[12px]">Przesunięcie
              <input type="number" step={0.1} min={-10} max={10} value={offset ?? 0} onChange={(e) => onChange({ tekst_przesuniecie: Math.max(-10, Math.min(10, Number(e.target.value) || 0)) })} className={`${inp} !w-20 !py-1`} aria-describedby="lyr-offset-hint" />
              <span id="lyr-offset-hint" className="text-foreground/45">s (+ wcześniej, − później)</span>
            </label>
            {audioUrl && <button type="button" onClick={() => { setPreview((v) => !v); audioRef.current?.pause(); }} className="btn-ghost !min-h-[30px] !px-3 !py-1 text-[12px]">{preview ? "Zamknij podgląd" : "Sprawdź synchronizację"}</button>}
            <button type="button" onClick={() => { onChange({ tekst_czasy: null }); setPreview(false); }} className="inline-flex items-center gap-1 text-[12px] text-foreground/50 hover:text-[#E8C547]">
              <X className="h-3 w-3" aria-hidden="true" />Usuń synchronizację
            </button>
          </div>
          {preview && audioUrl && (
            <div className="space-y-2">
              <audio ref={audioRef} src={audioUrl} controls preload="metadata" className="w-full"
                onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onSeeked={() => setTick((n) => n + 1)} />
              <SyncedLyrics czasy={sync} offset={Number(offset) || 0} getTime={() => audioRef.current?.currentTime || 0} playing={playing} tick={tick}
                onSeek={(t) => { if (audioRef.current) { audioRef.current.currentTime = t; audioRef.current.play().catch(() => {}); } }} className="h-[260px] rounded bg-black/40 px-3" />
              <p className="text-[11px] text-foreground/45">Kliknij linię, żeby przeskoczyć. Jeśli cały tekst zapala się za późno, ustaw dodatnie przesunięcie (np. 0,3 s); jeśli za wcześnie — ujemne.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
