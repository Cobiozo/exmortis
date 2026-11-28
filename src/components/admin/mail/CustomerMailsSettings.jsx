import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Maile do klientów (28.11.2026): własny temat i słowa na początku / końcu najważniejszych maili.
// Treść automatyczna (materiały, przyciski, kwoty, linki) zostaje — tak, żeby żadna zmiana nie zepsuła działania maila.
const call = (body) => base44.functions.invoke("mailAdmin", body).then((r) => r.data);
const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const lbl = "technical text-[10px] text-foreground/50 block mb-1.5";

export default function CustomerMailsSettings() {
  const [kinds, setKinds] = useState(null);
  const [texts, setTexts] = useState({});
  const [kind, setKind] = useState("zamowienie");
  const [prev, setPrev] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { call({ action: "texts_get" }).then((d) => { setKinds(d.kinds || {}); setTexts(d.texts || {}); }).catch(() => setKinds({})); }, []);
  const cur = texts[kind] || {};
  const set = (k, v) => setTexts((t) => ({ ...t, [kind]: { ...(t[kind] || {}), [k]: v } }));
  useEffect(() => {
    if (!kinds) return undefined;
    const id = setTimeout(() => { call({ action: "texts_preview", kind, text: texts[kind] || {} }).then(setPrev).catch(() => setPrev(null)); }, 400);
    return () => clearTimeout(id);
  }, [kind, texts, kinds]);
  const save = async () => {
    setBusy(true); setMsg("");
    try { const d = await call({ action: "texts_save", texts }); setTexts(d.texts || {}); setMsg("Zapisane — kolejne maile wyjdą z nowymi słowami."); }
    catch (e) { setMsg(e?.response?.data?.error || "Nie udało się zapisać."); }
    setBusy(false);
  };
  if (!kinds) return <section className="border hairline p-6 md:p-8"><p className="text-sm text-foreground/50">Wczytuję maile…</p></section>;
  const def = kinds[kind] || {};
  const changed = Object.keys(texts).filter((k) => kinds[k] && (texts[k].subject || texts[k].intro || texts[k].outro));
  return (
    <section className="border hairline p-6 md:p-8 space-y-5">
      <div>
        <p className="technical text-[10px] gold-text">MAILE DO KLIENTÓW</p>
        <p className="text-sm text-foreground/60 mt-2 max-w-3xl">
          Własny temat i Twoje słowa na początku i na końcu najważniejszych maili. Część automatyczna (materiały, przyciski, kwoty, linki) zostaje,
          więc mail zawsze działa. Pusty tekst = treść domyślna. Zmienione: {changed.length ? changed.map((k) => kinds[k].label).join(", ") : "żaden"}.
        </p>
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <label className="block"><span className={lbl}>MAIL</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={inp}>
              {Object.entries(kinds).map(([k, v]) => <option key={k} value={k}>{v.label}{texts[k]?.subject || texts[k]?.intro || texts[k]?.outro ? " · zmieniony" : ""}</option>)}
            </select></label>
          <label className="block"><span className={lbl}>TEMAT</span>
            <input value={cur.subject || ""} onChange={(e) => set("subject", e.target.value)} placeholder={def.subject} className={inp} /></label>
          <label className="block"><span className={lbl}>TWOJE SŁOWA NA POCZĄTKU</span>
            <textarea value={cur.intro || ""} onChange={(e) => set("intro", e.target.value)} rows={5} className={inp} placeholder="Np. Dziękuję, że jesteś. Ten materiał powstał z mojej własnej drogi…" /></label>
          <label className="block"><span className={lbl}>TWOJE SŁOWA NA KOŃCU</span>
            <textarea value={cur.outro || ""} onChange={(e) => set("outro", e.target.value)} rows={4} className={inp} placeholder="Np. Gdyby coś było potrzebne — po prostu odpisz. Dawid" /></label>
          <p className="text-[11px] text-foreground/45">Pusta linia rozdziela akapity. Treść automatyczna tego maila: {def.sample}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={save} disabled={busy} className="btn-relic !py-2 !px-5 text-[11px] disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Zapisz wszystkie"}</button>
            {(cur.subject || cur.intro || cur.outro) && <button type="button" onClick={() => setTexts((t) => ({ ...t, [kind]: {} }))} className="text-xs text-foreground/50 underline">Przywróć domyślne dla tego maila</button>}
            {msg && <span className="text-xs gold-text">{msg}</span>}
          </div>
        </div>
        <div className="space-y-2">
          <p className={lbl}>PODGLĄD{prev ? ` · temat: ${prev.subject}` : ""}</p>
          {prev ? <iframe title="Podgląd maila" srcDoc={prev.html} sandbox="" className="w-full h-[560px] border hairline bg-white" /> : <p className="text-sm text-foreground/50">Ładuję podgląd…</p>}
        </div>
      </div>
    </section>
  );
}
