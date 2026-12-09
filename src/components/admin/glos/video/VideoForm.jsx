import React, { useEffect, useState } from "react";
import { Loader2, Trash2, Upload } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { uploadPrivateWithProgress } from "@/api/exmStorage";

const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const MAX = 500 * 1024 * 1024;

const embedOf = (u) => {
  const yt = String(u || "").match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = String(u || "").match(/vimeo\.com\/(?:video\/)?(\d{6,})/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
};
const duration = (file) => new Promise((res) => {
  const el = document.createElement("video");
  el.preload = "metadata";
  el.onloadedmetadata = () => { res(Math.round(el.duration || 0)); URL.revokeObjectURL(el.src); };
  el.onerror = () => res(0);
  el.src = URL.createObjectURL(file);
});
const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String((s || 0) % 60).padStart(2, "0")}`;

// „Publikacja od” (9.12.2026): pole datetime-local pokazuje i przyjmuje czas polski (przeglądarki), a do serwera idzie
// pełny czas ze strefą. Wcześniej serwer czytał „19:00” jako UTC — film pojawiał się o 20:00, a edycja pokazywała 18:00.
const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const toLocalInput = (v) => {
  if (!v) return "";
  if (LOCAL_RE.test(String(v))) return String(v);
  const d = new Date(v);
  if (isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const toIso = (v) => {
  if (!v) return null;
  const d = new Date(v); // „RRRR-MM-DDTGG:MM” bez strefy = czas lokalny przeglądarki
  return isNaN(d.getTime()) ? null : d.toISOString();
};

function L({ id, label, hint, children }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="technical text-[10px] text-foreground/55 block mb-2">{label}</label>
      {children}
      {hint && <p className="text-xs text-foreground/45 mt-1.5">{hint}</p>}
    </div>
  );
}

// Formularz filmu w Głosie → Wideo: plik z magazynu prywatnego (do 500 MB) albo link do odtwarzacza.
export default function VideoForm({ id, initial, kolekcje, onDone, onCancel }) {
  const [f, setF] = useState({ status: "szkic", ...(initial || {}) });
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [test, setTest] = useState("");
  const [up, setUp] = useState(null); // wgrywanie pliku: { p: 0–1, name, abort }
  useEffect(() => {
    if (!up) return undefined;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [up]);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  useEffect(() => { setMsg(""); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickVideo = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (file.size > MAX) { setMsg("Plik jest większy niż 500 MB. Wgraj krótsze nagranie albo podaj link z własnego serwera / Vimeo."); e.target.value = ""; return; }
    e.target.value = "";
    setBusy("plik"); setMsg("");
    const dlP = duration(file);
    const job = uploadPrivateWithProgress(file, (p) => setUp((u) => (u ? { ...u, p } : u)));
    setUp({ p: 0, name: file.name, abort: job.abort });
    try {
      const { file_uri } = await job.promise;
      const dl = await dlP;
      set({ plik_uri: file_uri, plik_nazwa: file.name, dlugosc_s: dl || f.dlugosc_s || 0, zrodlo_url: "" });
      setMsg(/\.mov$/i.test(file.name)
        ? `Wgrano ${file.name}. Uwaga: plik MOV (np. z iPhone’a) często nie odtwarza się w Chrome i na Androidzie — bezpieczniej wyeksportować MP4 (H.264 + AAC). Zapisz film, żeby zachować zmianę.`
        : `Wgrano ${file.name}. Zapisz film, żeby zachować zmianę.`);
    } catch (err) { if (!err?.aborted) setMsg(err?.message || "Nie udało się wgrać pliku."); }
    setUp(null); setBusy("");
  };
  const pickCover = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy("okladka"); setMsg("");
    try { const { file_url } = await base44.integrations.Core.UploadPublicFile({ file }); set({ okladka: file_url }); }
    catch (err) { setMsg(err?.message || "Nie udało się wgrać okładki."); }
    setBusy(""); e.target.value = "";
  };
  const save = async () => {
    setMsg(""); setBusy("save");
    try {
      const r = await base44.functions.invoke("glosWideo", { action: "save", id: id || undefined, dane: { ...f, publikacja_od: toIso(toLocalInput(f.publikacja_od)) } });
      if (r?.data?.error) throw new Error(r.data.error);
      onDone(r.data || {});
    } catch (err) {
      setMsg(err?.response?.data?.error || err?.message || "Nie udało się zapisać filmu.");
      setBusy("");
    }
  };

  const embed = f.zrodlo_url ? embedOf(f.zrodlo_url) : null;

  return (
    <div className="space-y-5 border hairline p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="technical text-[10px] gold-text">{id ? "EDYCJA FILMU" : "NOWY FILM"}</p>
        <button type="button" onClick={onCancel} className="text-sm text-foreground/55 hover:text-foreground">Zamknij</button>
      </div>

      <L id="tytul" label="TYTUŁ"><input id="tytul" value={f.tytul || ""} onChange={(e) => set({ tytul: e.target.value })} maxLength={200} className={inp} /></L>
      <L id="opis" label="OPIS" hint="Widoczny pod odtwarzaczem i w podglądzie linku."><textarea id="opis" rows={4} value={f.opis || ""} onChange={(e) => set({ opis: e.target.value })} maxLength={4000} className={inp} /></L>

      <div className="grid gap-4 sm:grid-cols-2">
        <L id="okladka" label="OKŁADKA" hint="Adres z Biblioteki mediów albo wgranie pliku.">
          <div className="flex gap-2">
            <input id="okladka" value={f.okladka || ""} onChange={(e) => set({ okladka: e.target.value })} className={inp} />
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 border hairline px-3 text-xs text-foreground/70 hover:border-[#C9A24A]">
              {busy === "okladka" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Wgraj
              <input type="file" accept="image/*" onChange={pickCover} disabled={!!busy} className="hidden" />
            </label>
          </div>
          {f.okladka && <img src={f.okladka} alt="" className="mt-2 aspect-video w-full max-w-[240px] object-cover" />}
        </L>
        <L id="kolekcja" label="KOLEKCJA" hint="Puste = bez kolekcji.">
          <select id="kolekcja" value={f.kolekcja_id || ""} onChange={(e) => set({ kolekcja_id: e.target.value })} className={inp}>
            <option value="">Bez kolekcji</option>
            {(kolekcje || []).map((k) => <option key={k.id} value={k.id}>{k.tytul}</option>)}
          </select>
        </L>
      </div>

      <div className="space-y-3 border hairline p-4">
        <p className="technical text-[10px] text-foreground/55">NAGRANIE</p>
        {f.plik_uri ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-foreground/70">
            <span>Plik: {f.plik_nazwa || f.plik_uri}{f.dlugosc_s ? ` · ${mmss(f.dlugosc_s)}` : ""}</span>
            <button type="button" onClick={() => set({ plik_uri: "", plik_nazwa: "" })} className="inline-flex items-center gap-1 text-xs text-[#E8676A]"><Trash2 className="h-3.5 w-3.5" />Usuń plik</button>
          </div>
        ) : (
          up ? (
            <div className="space-y-2" aria-live="polite">
              <p className="text-sm text-foreground/75">Wgrywanie: {up.name} — {Math.round(up.p * 100)}%</p>
              <div className="h-2 bg-foreground/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(up.p * 100)}>
                <div className="h-full bg-[#C9A24A] transition-[width]" style={{ width: `${Math.round(up.p * 100)}%` }} />
              </div>
              <p className="text-xs text-foreground/50">{up.p >= 1 ? "Serwer zapisuje plik…" : "Nie zamykaj tej karty do końca wgrywania."}</p>
              <button type="button" onClick={up.abort} className="btn-ghost !px-3 !py-1.5 text-[11px]">Przerwij</button>
            </div>
          ) : <>
            <label className="inline-flex cursor-pointer items-center gap-2 border hairline px-4 py-2 text-sm text-foreground/75 hover:border-[#C9A24A]">
              {busy === "plik" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Wgraj plik wideo
              <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={pickVideo} disabled={!!busy} className="hidden" />
            </label>
            <p className="text-xs text-foreground/45">Do 500 MB. Godzina w 720p (H.264, ~1 Mb/s + AAC 128 kb/s) to około 500 MB. Większe pliki: link z własnego serwera albo Vimeo.</p>
            <L id="zrodlo_url" label="ALBO LINK DO NAGRANIA" hint="Plik MP4 z zaufanej domeny (Biblioteka → ustawienia), Vimeo albo YouTube niepubliczne.">
              <input id="zrodlo_url" value={f.zrodlo_url || ""} onChange={(e) => set({ zrodlo_url: e.target.value, test: "" })} placeholder="https://…" className={inp} />
            </L>
            {f.zrodlo_url && (
              <button type="button" onClick={() => setTest((t) => (t ? "" : f.zrodlo_url))} className="btn-ghost !px-3 !py-1.5 text-[10px]">{test ? "Zamknij podgląd" : "Sprawdź odtwarzanie"}</button>
            )}
            {test && (
              embed ? <iframe src={embed} title="Podgląd" allowFullScreen className="aspect-video w-full max-w-lg border hairline" />
                : <video src={test} controls preload="metadata" playsInline className="aspect-video w-full max-w-lg bg-black" onLoadedMetadata={() => setMsg("Odtwarzanie działa.")} onError={() => setMsg("Nie udało się odtworzyć. Sprawdź adres i format (MP4: H.264 + AAC).")} />
            )}
          </>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <L id="data_nagrania" label="DATA NAGRANIA"><input id="data_nagrania" type="date" value={f.data_nagrania || ""} onChange={(e) => set({ data_nagrania: e.target.value })} className={`${inp} dt-input`} /></L>
        <L id="publikacja_od" label="PUBLIKACJA OD (OPCJONALNIE)" hint="Czas polski. Puste = od razu po publikacji."><input id="publikacja_od" type="datetime-local" value={toLocalInput(f.publikacja_od)} onChange={(e) => set({ publikacja_od: e.target.value })} className={`${inp} dt-input`} /></L>
      </div>

      <L id="czesci" label="CZĘŚCI NAGRANIA (OPCJONALNIE)" hint="Jedna w linii: „07:00 — Część pierwsza”">
        <textarea id="czesci" rows={4} value={f.czesci || ""} onChange={(e) => set({ czesci: e.target.value })} className={`${inp} font-mono`} placeholder={"00:00 — Powitanie\n07:00 — Część pierwsza"} />
      </L>

      <div className="grid gap-4 sm:grid-cols-2">
        <L id="status" label="STAN">
          <select id="status" value={f.status || "szkic"} onChange={(e) => set({ status: e.target.value })} className={inp}>
            <option value="szkic">Szkic</option>
            <option value="opublikowane">Opublikowane</option>
            <option value="ukryte">Ukryte</option>
          </select>
        </L>
        <L id="kolejnosc" label="KOLEJNOŚĆ" hint="Mniejsza liczba = wyżej na liście."><input id="kolejnosc" type="number" value={f.kolejnosc ?? 0} onChange={(e) => set({ kolejnosc: Number(e.target.value) || 0 })} className={inp} /></L>
      </div>

      <label className="flex items-start gap-3 border hairline p-4 text-sm text-foreground/75">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-[#C9A24A]" checked={!!f.bez_uczestnikow_ok} onChange={(e) => set({ bez_uczestnikow_ok: e.target.checked })} />
        <span>Sprawdziłem: na nagraniu nie ma uczestników — tylko moja część (Regulamin §12 ust. 3 i §18). Bez tego zaznaczenia publikacja jest zablokowana.</span>
      </label>

      {f.status === "opublikowane" && (!f.plik_uri && !f.zrodlo_url) && <p className="text-xs text-[#E8C547]">Do publikacji potrzebny jest plik albo link do nagrania.</p>}
      {msg && <p className="text-sm text-[#E8C547]">{msg}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn-ghost !px-4 !py-2 text-[13px]">Anuluj</button>
        <button type="button" onClick={save} disabled={!!busy || !String(f.tytul || "").trim()} className="btn-relic !px-5 !py-2 text-[13px] disabled:opacity-50">
          {busy === "save" ? "Zapisuję…" : "Zapisz film"}
        </button>
      </div>
    </div>
  );
}