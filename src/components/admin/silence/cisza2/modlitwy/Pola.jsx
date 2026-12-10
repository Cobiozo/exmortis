import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Pause, Play, RotateCcw, Trash2, Upload } from "lucide-react";
import FocusPicker from "../../backgrounds/FocusPicker";
import { inp, lbl } from "../api";
import { fmt, uwagaAudio, wgrajAudio, wgrajObraz } from "./mUtils";

// Pola edytora Różańca i Koronki (10.12.2026): slot nagrania (wgraj, odsłuch, zastąp, usuń) i slot obrazu (seria / własny, punkt skupienia, podgląd kadrów).

export function SlotAudio({ label, hint, value, onChange, rodzaj, dziedziczy }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [gra, setGra] = useState(false);
  const a = useRef(null);
  const file = useRef(null);
  useEffect(() => () => a.current?.pause(), []);
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    setBusy(true); setErr("");
    try { const r = await wgrajAudio(f); onChange({ url: r.url, s: r.s }); } catch (x) { setErr(x.message || "Nie udało się wgrać pliku."); }
    setBusy(false);
  };
  const toggle = () => {
    if (!value?.url) return;
    if (!a.current) { a.current = new Audio(); a.current.onended = () => setGra(false); }
    if (gra) { a.current.pause(); setGra(false); return; }
    if (a.current.src !== value.url) a.current.src = value.url;
    a.current.play().then(() => setGra(true)).catch(() => setErr("Nie udało się odtworzyć pliku."));
  };
  const uwaga = uwagaAudio(value, rodzaj);
  return (
    <div className="border hairline p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-foreground/85">{label}{value?.s ? <span className="text-foreground/50"> · {fmt(value.s)}</span> : null}</p>
        {value?.url ? (
          <>
            <button type="button" onClick={toggle} className="inline-flex min-h-9 items-center gap-1.5 border hairline px-3 text-xs hover:border-[#C9A24A]" aria-label={gra ? "Zatrzymaj odsłuch" : "Odsłuchaj"}>{gra ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} Odsłuch</button>
            <button type="button" onClick={() => file.current?.click()} disabled={busy} className="inline-flex min-h-9 items-center gap-1.5 border hairline px-3 text-xs hover:border-[#C9A24A]">Zastąp</button>
            <button type="button" onClick={() => { a.current?.pause(); setGra(false); onChange(null); }} className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-red-300" aria-label={`Usuń nagranie: ${label}`}><Trash2 className="h-4 w-4" /></button>
          </>
        ) : (
          <button type="button" onClick={() => file.current?.click()} disabled={busy} className="inline-flex min-h-9 items-center gap-1.5 border border-[#C9A24A]/50 px-3 text-xs gold-text hover:bg-[#C9A24A]/10">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} {busy ? "Wgrywanie…" : "Wgraj nagranie"}
          </button>
        )}
        <input ref={file} type="file" accept=".mp3,.m4a,.aac,audio/mpeg,audio/mp4,audio/aac" className="hidden" onChange={pick} />
      </div>
      {!value?.url && dziedziczy && <p className="mt-1.5 text-xs text-foreground/50">{dziedziczy}</p>}
      {hint && <p className="mt-1.5 text-xs text-foreground/45">{hint}</p>}
      {uwaga && <p className="mt-1.5 text-xs gold-text">{uwaga}</p>}
      {err && <p role="alert" className="mt-1.5 text-xs text-red-300">{err}</p>}
    </div>
  );
}

export function SlotObraz({ seria, seriaAlt, obraz, alt, fokus, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const file = useRef(null);
  const src = obraz || seria;
  const pos = `${fokus?.x ?? 50}% ${fokus?.y ?? 50}%`;
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    setBusy(true); setErr("");
    try { onChange({ obraz: await wgrajObraz(f), obraz_alt: "", fokus: { x: 50, y: 50 } }); } catch (x) { setErr(x.message || "Nie udało się wgrać obrazu."); }
    setBusy(false);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-foreground/85">Obraz {obraz ? <span className="text-foreground/50">· własny</span> : seria ? <span className="text-foreground/50">· z serii symbolicznej</span> : <span className="text-foreground/50">· brak</span>}</p>
        <button type="button" onClick={() => file.current?.click()} disabled={busy} className="inline-flex min-h-9 items-center gap-1.5 border hairline px-3 text-xs hover:border-[#C9A24A]">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />} {obraz ? "Zastąp obraz" : "Wgraj własny obraz"}
        </button>
        {obraz && seria && <button type="button" onClick={() => onChange({ obraz: "", obraz_alt: "", fokus: { x: 50, y: 50 } })} className="inline-flex min-h-9 items-center gap-1.5 border hairline px-3 text-xs hover:border-[#C9A24A]"><RotateCcw className="h-3.5 w-3.5" /> Przywróć obraz serii</button>}
        {obraz && !seria && <button type="button" onClick={() => onChange({ obraz: "", obraz_alt: "" })} className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-red-300" aria-label="Usuń obraz"><Trash2 className="h-4 w-4" /></button>}
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} />
      </div>
      {src && (
        <div className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
          <FocusPicker src={src} x={fokus?.x ?? 50} y={fokus?.y ?? 50} onChange={(x, y) => onChange({ fokus: { x, y } })} />
          <div>
            <p className="mb-2 text-xs text-foreground/50">Podgląd kadrów: telefon (pas nad tekstem), kwadrat (lista), komputer (kolumna)</p>
            <div className="flex flex-wrap items-end gap-3">
              <img src={src} alt="" className="h-16 w-36 object-cover" style={{ objectPosition: pos }} />
              <img src={src} alt="" className="h-16 w-16 object-cover" style={{ objectPosition: pos }} />
              <img src={src} alt="" className="h-28 w-[88px] object-cover" style={{ objectPosition: pos }} />
            </div>
          </div>
        </div>
      )}
      {obraz ? (
        <label className={lbl}><span>Opis obrazu (dla czytników ekranu) — wymagany</span>
          <input className={inp} value={alt || ""} maxLength={200} onChange={(e) => onChange({ obraz_alt: e.target.value })} placeholder="Np. Kamienne stągwie, z jednej przelewa się wino" />
        </label>
      ) : seriaAlt ? <p className="text-xs text-foreground/45">Opis obrazu serii: {seriaAlt}</p> : null}
      {err && <p role="alert" className="text-xs text-red-300">{err}</p>}
    </div>
  );
}
