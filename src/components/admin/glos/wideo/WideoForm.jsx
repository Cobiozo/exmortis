import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Film, ImagePlus, Link2, Loader2, Upload, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { uploadPrivateWithProgress } from "@/api/exmStorage";
import { MAX_MB, STATUS, durText, inp, lbl, toLocalInput, wideo } from "./wideoApi";

const EMPTY = {
  tytul: "", slug: "", opis: "", okladka: "", plik_uri: "", plik_nazwa: "", zrodlo_url: "", dlugosc_s: null, czesci: "",
  kolekcja_id: "", data_nagrania: "", status: "szkic", publikacja_od: "", event_id: "", bez_uczestnikow_ok: false, kolejnosc: 0,
};
const VIDEO_EXT = /\.(mp4|m4v|webm)$/i;

// Czas filmu z pliku na komputerze (bez wysyłania): metadane elementu <video>.
const readDuration = (file) => new Promise((resolve) => {
  try {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (x) => { URL.revokeObjectURL(url); resolve(x); };
    v.preload = "metadata";
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? Math.round(v.duration) : null);
    v.onerror = () => done(null);
    setTimeout(() => done(null), 15000);
    v.src = url;
  } catch { resolve(null); }
});

export default function WideoForm({ item, kolekcje, onDone, onCancel }) {
  const [f, setF] = useState(() => ({ ...EMPTY, ...(item || {}), publikacja_od: toLocalInput(item?.publikacja_od), kolekcja_id: item?.kolekcja_id || "", event_id: item?.event_id || "" }));
  const [src, setSrc] = useState(() => (item?.zrodlo_url && !item?.plik_uri ? "link" : "plik"));
  const [up, setUp] = useState(null); // { p, name, abort }
  const [coverBusy, setCoverBusy] = useState(false);
  const [test, setTest] = useState(null); // { url, state } | { msg }
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const top = useRef(null);
  const set = (p) => { setF((x) => ({ ...x, ...p })); setDirty(true); };

  useEffect(() => {
    if (!dirty && !up) return undefined;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, up]);

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!VIDEO_EXT.test(file.name)) { setMsg("Wybierz plik MP4 (H.264 + AAC), M4V albo WebM."); return; }
    if (file.size > MAX_MB * 1048576) {
      setMsg(`Plik ma ${Math.round(file.size / 1048576)} MB, a limit to ${MAX_MB} MB. Wyeksportuj go w 720p (H.264, ok. 1 Mb/s, dźwięk AAC 128 kb/s) albo wgraj na Vimeo i wklej link.`);
      return;
    }
    setMsg(""); setTest(null);
    const dur = readDuration(file);
    const job = uploadPrivateWithProgress(file, (p) => setUp((u) => (u ? { ...u, p } : u)));
    setUp({ p: 0, name: file.name, abort: job.abort });
    try {
      const r = await job.promise;
      const d = await dur;
      set({ plik_uri: r.file_uri, plik_nazwa: file.name, zrodlo_url: "", ...(d ? { dlugosc_s: d } : {}) });
      setMsg(`Wgrano ${file.name}. Zapisz film, żeby zachować zmianę.`);
    } catch (err) {
      if (!err.aborted) setMsg(err.message);
    } finally { setUp(null); }
  };

  const pickCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCoverBusy(true);
    try { set({ okladka: (await base44.integrations.Core.UploadPublicFile({ file })).file_url }); }
    catch { setMsg("Nie udało się wgrać okładki. Spróbuj pliku JPG lub PNG."); }
    finally { setCoverBusy(false); }
  };

  const check = async () => {
    if (test) { setTest(null); return; }
    try {
      if (src === "plik" && f.plik_uri) {
        const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: f.plik_uri, expires_in: 900 });
        setTest({ url: signed_url, state: "load" });
      } else if (src === "link" && /^https:\/\/.+\.(mp4|m4v|webm)(\?|$)/i.test(f.zrodlo_url.trim())) {
        const r = await base44.functions.invoke("adminSettings", { action: "video_sign_preview", url: f.zrodlo_url.trim() }).catch(() => null);
        setTest({ url: r?.data?.url || f.zrodlo_url.trim(), state: "load" });
      } else if (src === "link" && f.zrodlo_url.trim()) {
        setTest({ msg: "Link YouTube / Vimeo sprawdzę przy zapisie. Po zapisaniu otwórz film przyciskiem „Zobacz na stronie”." });
      }
    } catch { setTest({ msg: "Nie udało się przygotować podglądu." }); }
  };

  const save = async (status = f.status) => {
    setMsg(""); setBusy(true);
    const dane = {
      ...f, status,
      plik_uri: src === "plik" ? f.plik_uri : "", plik_nazwa: src === "plik" ? f.plik_nazwa : "",
      zrodlo_url: src === "link" ? f.zrodlo_url.trim() : "",
      publikacja_od: status === "opublikowane" && f.publikacja_od ? new Date(f.publikacja_od).toISOString() : null,
    };
    try {
      await wideo("save", { id: item?.id || "", dane });
      setDirty(false);
      onDone();
    } catch (e) {
      setMsg(e.message);
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } finally { setBusy(false); }
  };

  const hasSource = src === "plik" ? !!f.plik_uri : !!f.zrodlo_url.trim();
  const blockers = [!f.tytul.trim() && "tytuł", !hasSource && "plik albo link", !f.bez_uczestnikow_ok && "potwierdzenie, że na nagraniu nie ma uczestników"].filter(Boolean);
  const scheduled = f.status === "opublikowane" && f.publikacja_od && new Date(f.publikacja_od) > new Date();
  const chip = (on) => `px-4 py-2 border text-sm ${on ? "border-[#C9A24A] text-[#C9A24A]" : "hairline text-foreground/60 hover:text-foreground"}`;

  return (
    <div className="space-y-6 max-w-3xl" ref={top}>
      <button type="button" onClick={() => { if (!dirty || window.confirm("Masz niezapisane zmiany. Wyjść bez zapisywania?")) onCancel(); }} className="inline-flex items-center gap-2 text-sm text-foreground/60 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Wszystkie filmy
      </button>
      <h2 className="shop-heading text-2xl text-[#F5EFE1]">{item?.id ? "Edycja filmu" : "Nowy film"}</h2>
      {msg && <p role="status" className="text-sm border hairline p-3 text-[#E8C547]">{msg}</p>}

      <section className="border hairline p-5 space-y-4">
        <label className={lbl}><span>Tytuł *</span><input className={inp} value={f.tytul} maxLength={200} onChange={(e) => set({ tytul: e.target.value })} placeholder="np. Wieczór powrotu — Kiedy wszystko się zmienia" /></label>
        <label className={lbl}><span>Opis (pod filmem)</span><textarea className={inp} rows={4} maxLength={4000} value={f.opis || ""} onChange={(e) => set({ opis: e.target.value })} /></label>
        <label className={lbl}><span>Adres (opcjonalnie)</span>
          <input className={inp} value={f.slug || ""} onChange={(e) => set({ slug: e.target.value })} placeholder="puste — powstanie z tytułu" />
          <span className="block text-foreground/45">/glos/wideo/{f.slug || "…"}</span>
        </label>
      </section>

      <section className="border hairline p-5 space-y-4">
        <p className="technical text-[10px] text-foreground/55">NAGRANIE *</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Źródło nagrania">
          <button type="button" role="radio" aria-checked={src === "plik"} className={chip(src === "plik")} onClick={() => { setSrc("plik"); setTest(null); setDirty(true); }}><Upload className="inline h-4 w-4 mr-2" />Plik z komputera</button>
          <button type="button" role="radio" aria-checked={src === "link"} className={chip(src === "link")} onClick={() => { setSrc("link"); setTest(null); setDirty(true); }}><Link2 className="inline h-4 w-4 mr-2" />Link (serwer, Vimeo, YouTube)</button>
        </div>
        {src === "plik" ? (
          <div className="space-y-3">
            {up ? (
              <div className="space-y-2" aria-live="polite">
                <p className="text-sm">Wgrywanie: {up.name} — {Math.round(up.p * 100)}%</p>
                <div className="h-2 bg-foreground/10"><div className="h-full bg-[#C9A24A] transition-[width]" style={{ width: `${Math.round(up.p * 100)}%` }} /></div>
                <p className="text-xs text-foreground/50">Nie zamykaj tej karty do końca wgrywania.</p>
                <button type="button" onClick={up.abort} className="btn-ghost !px-3 !py-1.5 text-[11px]">Przerwij</button>
              </div>
            ) : (
              <>
                {f.plik_uri && <p className="text-sm flex items-center gap-2"><Film className="h-4 w-4 text-[#C9A24A]" /> {f.plik_nazwa || "Plik wgrany"}{f.dlugosc_s ? ` · ${durText(f.dlugosc_s)}` : ""}</p>}
                <label className="btn-ghost !px-4 !py-2 text-[12px] inline-flex items-center gap-2 cursor-pointer">
                  <Upload className="h-4 w-4" /> {f.plik_uri ? "Wgraj inny plik" : "Wybierz plik wideo"}
                  <input type="file" accept="video/mp4,video/webm,.mp4,.m4v,.webm" className="sr-only" onChange={pickFile} />
                </label>
                <p className="text-xs text-foreground/45 leading-relaxed">MP4 do {MAX_MB} MB. Godzina w 720p (H.264, ok. 1 Mb/s, dźwięk AAC 128 kb/s) mieści się w limicie. Plik trafia do magazynu prywatnego — widzowie dostają tylko link ważny godzinę, ze znakiem wodnym.</p>
              </>
            )}
          </div>
        ) : (
          <label className={lbl}><span>Adres nagrania</span>
            <input className={inp} type="url" inputMode="url" value={f.zrodlo_url || ""} onChange={(e) => { set({ zrodlo_url: e.target.value }); setTest(null); }} placeholder="https://wideo.exmortis.pl/v/wieczor.mp4 albo link Vimeo / YouTube niepubliczny" />
            <span className="block text-foreground/45">Plik z własnego serwera musi być z domeny zaufanej (Biblioteka → ustawienia).</span>
          </label>
        )}
        {hasSource && !up && <button type="button" onClick={check} className="btn-ghost !px-3 !py-1.5 text-[11px]">{test ? "Zamknij podgląd" : "Sprawdź odtwarzanie"}</button>}
        {test?.msg && <p className="text-xs text-foreground/60">{test.msg}</p>}
        {test?.url && (
          <div className="space-y-2">
            <video src={test.url} controls preload="metadata" playsInline className="w-full max-w-md bg-black aspect-video"
              onLoadedMetadata={(e) => { setTest((t) => ({ ...t, state: "ok" })); const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0 && !f.dlugosc_s) set({ dlugosc_s: Math.round(d) }); }}
              onError={() => setTest((t) => ({ ...t, state: "err" }))} />
            {test.state === "ok" && <p className="text-xs text-[#9FD3A0]">Działa. Przewiń nagranie i sprawdź, czy nie ma na nim uczestników.</p>}
            {test.state === "err" && <p className="text-xs text-[#E8C547]">Nie udało się odtworzyć. Sprawdź adres i format (MP4: H.264 + AAC).</p>}
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-4">
          <label className={lbl}><span>Czas trwania (min)</span>
            <input className={inp} type="number" min="1" inputMode="numeric" value={f.dlugosc_s ? Math.round(f.dlugosc_s / 60) : ""} onChange={(e) => set({ dlugosc_s: e.target.value ? Number(e.target.value) * 60 : null })} placeholder="uzupełni się z pliku" />
          </label>
          <label className={lbl}><span>Data nagrania</span><input className={inp} type="date" value={f.data_nagrania || ""} onChange={(e) => set({ data_nagrania: e.target.value })} /></label>
        </div>
        <label className={lbl}><span>Części nagrania (opcjonalnie) — jedna w linii: „07:00 — Część pierwsza”</span>
          <textarea rows={4} value={f.czesci || ""} onChange={(e) => set({ czesci: e.target.value })} className={`${inp} font-mono`} placeholder={"00:00 — Powitanie\n07:00 — Część pierwsza\n47:00 — Pytania"} />
        </label>
      </section>

      <section className="border hairline p-5 space-y-4">
        <p className="technical text-[10px] text-foreground/55">OKŁADKA I KOLEKCJA</p>
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-48 aspect-video border hairline bg-black/40 grid place-items-center overflow-hidden">
            {f.okladka ? <img src={f.okladka} alt="" className="h-full w-full object-cover" /> : <span className="text-xs text-foreground/40 px-3 text-center">Bez okładki — pokaże się tytuł na ciemnym tle</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="btn-ghost !px-3 !py-1.5 text-[11px] inline-flex items-center gap-2 cursor-pointer">
              {coverBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {f.okladka ? "Zmień okładkę" : "Dodaj okładkę (16:9)"}
              <input type="file" accept="image/*" className="sr-only" onChange={pickCover} disabled={coverBusy} />
            </label>
            {f.okladka && <button type="button" onClick={() => set({ okladka: "" })} className="btn-ghost !px-3 !py-1.5 text-[11px]">Usuń okładkę</button>}
          </div>
        </div>
        <label className={lbl}><span>Kolekcja</span>
          <select className={`${inp} bg-black`} value={f.kolekcja_id || ""} onChange={(e) => set({ kolekcja_id: e.target.value })}>
            <option value="">Bez kolekcji</option>
            {kolekcje.map((k) => <option key={k.id} value={k.id}>{k.tytul}{k.status === "ukryta" ? " (ukryta)" : ""}</option>)}
          </select>
          {!kolekcje.length && <span className="block text-foreground/45">Kolekcje dodasz w zakładce „Kolekcje wideo”. Na razie film pojawi się na liście bez kolekcji.</span>}
        </label>
        {f.event_id && (
          <p className="text-xs text-foreground/55 flex flex-wrap items-center gap-2">Z spotkania: {item?.ev_title || "powiązane spotkanie"}
            <button type="button" onClick={() => set({ event_id: "" })} className="underline hover:text-foreground">Odłącz</button>
            <span className="text-foreground/40">— film działa niezależnie od spotkania, także po jego archiwizacji.</span>
          </p>
        )}
      </section>

      <section className="border hairline p-5 space-y-4">
        <p className="technical text-[10px] text-foreground/55">PUBLIKACJA</p>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 accent-[#C9A24A]" checked={!!f.bez_uczestnikow_ok} onChange={(e) => set({ bez_uczestnikow_ok: e.target.checked })} />
          <span>Sprawdziłem nagranie: nie ma na nim uczestników — ich głosu, twarzy, imion ani wiadomości z czatu. <span className="text-foreground/50">(Regulamin §12 ust. 3 i §18)</span></span>
        </label>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Status">
          {Object.entries(STATUS).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={f.status === k} className={chip(f.status === k)} onClick={() => set({ status: k })}>{l}</button>)}
        </div>
        {f.status === "opublikowane" && (
          <label className={lbl}><span>Publikacja o wybranej godzinie (opcjonalnie)</span>
            <input className={inp} type="datetime-local" value={f.publikacja_od || ""} onChange={(e) => set({ publikacja_od: e.target.value })} />
            <span className="block text-foreground/45">{scheduled ? `Film pojawi się w Głosie ${new Date(f.publikacja_od).toLocaleString("pl-PL", { dateStyle: "long", timeStyle: "short" })}.` : "Puste — widoczny od razu po zapisaniu."}</span>
          </label>
        )}
        <p className="text-xs text-foreground/50">Szkic i ukryty film widzisz tylko Ty. Opublikowany: lista w Głosie → Wideo jest publiczna, oglądanie po zalogowaniu, ze znakiem wodnym.</p>
        {f.status === "opublikowane" && blockers.length > 0 && <p className="text-xs text-[#E8C547]">Do publikacji brakuje: {blockers.join(", ")}.</p>}
      </section>

      <div className="flex flex-wrap gap-3 sticky bottom-0 bg-[#0A0A0B]/95 py-4 border-t hairline">
        <button type="button" disabled={busy || !!up || (f.status === "opublikowane" && blockers.length > 0)} onClick={() => save()} className="btn-relic !px-6 !py-3 disabled:opacity-40">
          {busy ? "Zapisywanie…" : f.status === "opublikowane" ? (scheduled ? "Zapisz i zaplanuj" : "Zapisz i opublikuj") : "Zapisz"}
        </button>
        <button type="button" onClick={() => { if (!dirty || window.confirm("Masz niezapisane zmiany. Wyjść bez zapisywania?")) onCancel(); }} className="btn-ghost !px-5 !py-3"><X className="inline h-4 w-4 mr-1" />Anuluj</button>
        {item?.slug && item.status === "opublikowane" && <a href={`/glos/wideo/${item.slug}`} target="_blank" rel="noreferrer" className="btn-ghost !px-5 !py-3 inline-flex items-center gap-2"><ExternalLink className="h-4 w-4" />Zobacz na stronie</a>}
      </div>
    </div>
  );
}
