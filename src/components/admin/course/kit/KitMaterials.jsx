import React, { useState } from "react";
import { Loader2, Upload, Trash2, Plus } from "lucide-react";
import { uploadPrivateWithProgress } from "@/api/exmStorage";
import { kit, errText, fmtSize } from "@/lib/kurs";

// Materiały kursu (np. oryginalny zeszyt PDF): plik prywatny, pobieranie tylko z podpisanym linkiem po sprawdzeniu dostępu.
export default function KitMaterials({ productId, state, onDone }) {
  const mats = state.spec?.materials || [];
  const linked = new Map((state.attached_materials || []).filter((m) => m.lesson).map((m) => [m.key, m]));
  const [busy, setBusy] = useState("");
  const [pct, setPct] = useState(0);
  const [msg, setMsg] = useState(null);
  const [nw, setNw] = useState({ key: "", title: "" });

  if (!state.spec) return <p className="text-sm text-foreground/60">Zapisz program kursu, aby dodać materiały.</p>;

  const upload = async (m, e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && m.kind !== "inne") { setMsg({ err: "Ten materiał przyjmuje plik PDF." }); return; }
    if (f.size > 100 * 1048576) { setMsg({ err: "PDF może mieć najwyżej 100 MB." }); return; }
    if (m.file && f.name !== m.file) setMsg({ warn: `Uwaga: pakiet wskazuje plik „${m.file}”, wybrano „${f.name}”.` }); else setMsg(null);
    setBusy(m.key); setPct(0);
    try {
      const up = uploadPrivateWithProgress(f, setPct);
      const r = await up.promise;
      await kit("admin_material_set", { product_id: productId, key: m.key, file_uri: r.file_uri, file_name: f.name, size: r.size || f.size });
      setMsg((x) => (x?.warn ? x : { ok: `Wgrano: ${f.name}` }));
      onDone();
    } catch (er) { setMsg({ err: errText(er, er.message) }); } finally { setBusy(""); }
  };

  const remove = async (m) => {
    setBusy(m.key);
    try { await kit("admin_material_set", { product_id: productId, key: m.key, remove: true }); onDone(); } catch (er) { setMsg({ err: errText(er) }); } finally { setBusy(""); }
  };

  const add = async () => {
    setBusy("new");
    try { await kit("admin_material_set", { product_id: productId, key: nw.key.trim(), title: nw.title.trim() }); setNw({ key: "", title: "" }); onDone(); }
    catch (er) { setMsg({ err: errText(er) }); } finally { setBusy(""); }
  };

  return (
    <div className="space-y-5">
      <ul className="border hairline divide-y divide-[#3D3D3F]/60">
        {mats.length === 0 && <li className="px-3 py-3 text-sm text-foreground/55">Kurs nie ma jeszcze materiałów.</li>}
        {mats.map((m) => (
          <li key={m.key} className="px-3 py-3 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <p className="text-[13px] text-foreground/85">{m.title} {m.version ? <span className="text-foreground/50">· wersja {m.version}</span> : null}</p>
              <p className="text-[11px] text-foreground/50"><span className="font-mono">{m.key}</span> · {linked.has(m.key) ? `${linked.get(m.key).file_name} · plik z lekcji „${linked.get(m.key).lesson}”` : m.file_uri ? `${m.file_name}${m.size ? ` · ${fmtSize(m.size)}` : ""}` : <span className="text-[#E8C547]">brak pliku{m.file ? ` (oczekiwany: ${m.file})` : ""}</span>}</p>
            </div>
            {linked.has(m.key) ? <span className="text-[12px] text-foreground/60">Plik zmienisz w edycji tej lekcji.</span> : busy === m.key ? <span className="text-[12px] gold-text inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {Math.round(pct * 100)}%</span> : (
              <>
                <label className="btn-ghost cursor-pointer !px-3 !py-2 text-[12px]"><Upload className="h-4 w-4" /> {m.file_uri ? "Zmień plik" : "Wgraj plik"}
                  <input type="file" accept={m.kind === "inne" ? undefined : "application/pdf,.pdf"} className="hidden" onChange={(e) => upload(m, e)} disabled={!!busy} />
                </label>
                {m.file_uri && <button type="button" onClick={() => remove(m)} disabled={!!busy} className="btn-ghost !px-3 !py-2 text-[12px]"><Trash2 className="h-4 w-4" /> Odepnij</button>}
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[12px] text-foreground/60">Klucz<input value={nw.key} onChange={(e) => setNw({ ...nw, key: e.target.value })} placeholder="M01-DODATEK" className="block mt-1 bg-[#0A0A0B] border hairline px-2 py-2 text-[13px] w-40" /></label>
        <label className="text-[12px] text-foreground/60 flex-1 min-w-[180px]">Tytuł<input value={nw.title} onChange={(e) => setNw({ ...nw, title: e.target.value })} className="block mt-1 w-full bg-[#0A0A0B] border hairline px-2 py-2 text-[13px]" /></label>
        <button type="button" onClick={add} disabled={!nw.key.trim() || !nw.title.trim() || !!busy} className="btn-ghost !px-3 !py-2 text-[12px]"><Plus className="h-4 w-4" /> Dodaj materiał</button>
      </div>
      <p className="text-[12px] text-foreground/50">Uczestnik widzi tylko materiały z wgranym plikiem: nazwę, wersję i rozmiar. Każdy PDF jest pobierany jako osobista kopia ze znakiem wodnym.</p>
      {msg?.ok && <p className="text-sm gold-text" role="status">{msg.ok}</p>}
      {msg?.warn && <p className="text-sm text-[#E8C547]" role="status">{msg.warn}</p>}
      {msg?.err && <p className="text-sm text-[#E8C547]" role="alert">{msg.err}</p>}
    </div>
  );
}
