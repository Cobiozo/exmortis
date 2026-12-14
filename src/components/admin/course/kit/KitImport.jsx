import React, { useState } from "react";
import { Loader2, Upload, Download, CheckCircle2, AlertTriangle } from "lucide-react";
import { kit, errText, downloadJson } from "@/lib/kurs";

// Import pakietu EXMORTIS Course Package: wklejenie albo plik → podgląd → zatwierdzenie jednym przyciskiem.
// Podgląd i zapis liczy serwer; zapis jest atomowy. Pierwszy import tworzy szkic, kolejne zachowują status kursu.
const Stat = ({ n, label, warn }) => (
  <div className={`border hairline p-3 ${warn ? "border-[#E8C547]/60" : ""}`}>
    <p className={`font-mono text-xl ${warn ? "text-[#E8C547]" : "text-[#F5EFE1]"}`}>{n}</p>
    <p className="technical text-[9px] text-foreground/55 mt-1">{label}</p>
  </div>
);

function List({ title, items, warn }) {
  if (!items?.length) return null;
  return (
    <details className="border hairline p-3" open={items.length <= 6}>
      <summary className={`cursor-pointer text-sm ${warn ? "text-[#E8C547]" : "text-foreground/80"}`}>{title} ({items.length})</summary>
      <ul className="mt-2 space-y-1 text-[13px] text-foreground/70 list-disc pl-5">{items.slice(0, 200).map((x, i) => <li key={i}>{x}</li>)}</ul>
    </details>
  );
}

export function Summary({ s }) {
  if (!s) return null;
  return (
    <div className="grid gap-2 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
      <Stat n={s.modules} label="MODUŁY" /><Stat n={s.lessons} label="LEKCJE" /><Stat n={s.videos} label="NAGRANIA" />
      <Stat n={s.cards} label="KARTY" /><Stat n={s.questions} label="PYTANIA" /><Stat n={s.links} label="POWIĄZANIA" />
      <Stat n={s.review?.length || 0} label="DO ODBIORU" warn={s.review?.length > 0} />
    </div>
  );
}

export default function KitImport({ productId, state, onDone }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [prev, setPrev] = useState(null);
  const [msg, setMsg] = useState(null);
  const [archive, setArchive] = useState(false);

  const readFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 1_500_000) { setMsg({ err: "Plik jest za duży (limit 1,5 MB)." }); return; }
    f.text().then((t) => { setText(t); setPrev(null); setMsg(null); });
  };

  const check = async () => {
    setBusy("check"); setMsg(null); setPrev(null);
    try {
      const r = await kit("admin_import_preview", { product_id: productId, package: text, archive_missing: archive });
      setPrev(r);
    } catch (e) { setMsg({ err: errText(e) }); } finally { setBusy(""); }
  };

  const apply = async () => {
    setBusy("apply"); setMsg(null);
    try {
      const r = await kit("admin_import_apply", { product_id: productId, package: text, base_hash: prev.base_hash, archive_missing: archive });
      if (!r.ok) {
        setPrev(r);
        return;
      }
      // Serwer nie zawsze zwraca liczniki (zapis atomowy wykonuje się jako jedno polecenie) — wtedy liczby z podglądu,
      // który był podstawą zapisu (strażnik gwarantuje, że kurs od tego czasu się nie zmienił).
      const res = r.result || { inserted: prev.diff.added.length, updated: prev.diff.changed.length + prev.diff.unchanged, archived: archive ? prev.diff.archive.length : 0 };
      setMsg({ ok: `Zapisano: nowe lekcje ${res.inserted}, zaktualizowane ${res.updated}${res.archived ? `, zarchiwizowane ${res.archived}` : ""}. ${prev.diff.firstImport ? "Kurs ma status „Szkic”." : "Status kursu bez zmian."}` });
      setPrev(null); setText("");
      await onDone();
    } catch (e) { setMsg({ err: errText(e) }); } finally { setBusy(""); }
  };

  const exportPkg = async () => {
    setBusy("export");
    try { const r = await kit("admin_export", { product_id: productId }); downloadJson(r.package, `${r.package.course?.key || "kurs"}_pakiet.json`); }
    catch (e) { setMsg({ err: errText(e) }); } finally { setBusy(""); }
  };

  const ok = prev?.ok;
  return (
    <div className="space-y-5">
      {state.summary && (
        <div className="space-y-2">
          <p className="technical text-[10px] text-foreground/55">STAN KURSU</p>
          <Summary s={state.summary} />
          <List title="Karty bez przypisanej lekcji" items={state.summary.unassigned} warn />
          <List title="Do odbioru redakcyjnego" items={state.summary.review} warn />
        </div>
      )}

      <div className="space-y-2">
        <p className="technical text-[10px] text-foreground/55">IMPORT PAKIETU JSON</p>
        <p className="text-[13px] text-foreground/60">Wklej pakiet albo wybierz plik. Podgląd pokaże, które moduły i lekcje zostaną dodane lub zaktualizowane. Ponowny import zachowuje przydzielone pliki i kolejność istniejących lekcji.</p>
        <textarea value={text} onChange={(e) => { setText(e.target.value); setPrev(null); }} rows={8} spellCheck={false}
          aria-label="Pakiet kursu JSON" placeholder='{ "schemaVersion": "1.0", "course": { … } }'
          className="w-full bg-[#0A0A0B] border hairline px-3 py-2 font-mono text-[12px] focus:border-[#C9A24A] focus:outline-none" />
        <div className="flex flex-wrap gap-2">
          <label className="btn-ghost cursor-pointer !px-3 !py-2 text-[12px]"><Upload className="h-4 w-4" /> Wybierz plik .json
            <input type="file" accept=".json,application/json" className="hidden" onChange={readFile} />
          </label>
          <button type="button" onClick={check} disabled={!text.trim() || !!busy} className="btn-relic !px-4 !py-2 text-[12px]">
            {busy === "check" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Sprawdź pakiet
          </button>
          {(state.spec || (state.program_revision && (state.modules?.length || state.lessons?.length))) ? (
            <button type="button" onClick={exportPkg} disabled={!!busy} className="btn-ghost !px-3 !py-2 text-[12px]">
              {busy === "export" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Eksportuj obecny kurs
            </button>
          ) : null}
        </div>
      </div>

      {prev && !ok && (
        <div className="border border-[#E8C547]/60 p-4 space-y-2" role="alert">
          <p className="text-sm text-[#E8C547] flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Pakiet ma błędy — nic nie zostało zapisane.</p>
          <ul className="text-[13px] text-foreground/75 space-y-1">{prev.errors.map((e, i) => <li key={i}><span className="font-mono text-foreground/50">{e.path || "plik"}</span> — {e.msg}</li>)}</ul>
        </div>
      )}

      {ok && (
        <div className="border hairline p-4 space-y-4">
          <p className="technical text-[10px] gold-text">PODGLĄD IMPORTU</p>
          <Summary s={prev.summary} />
          {prev.lessons_in_package && (
            <p className="text-[13px] text-foreground/70">Lekcje: nowe {prev.diff.added.length}, zmienione {prev.diff.changed.length}, bez zmian {prev.diff.unchanged}{prev.diff.archive.length ? `, spoza pakietu ${prev.diff.archive.length}` : ""}.
              {prev.legacy_lessons ? ` Lekcje dodane ręcznie (${prev.legacy_lessons}) zostają bez zmian.` : ""}</p>
          )}
          {!prev.lessons_in_package && <p className="text-[13px] text-foreground/70">Pakiet nie zawiera lekcji — lekcje zostają bez zmian.{prev.workbook ? " Zostanie zaktualizowany zeszyt uczestnika." : ""}</p>}
          {prev.diff.published && prev.diff.cardsRemoved?.length ? (
            <p className="text-[13px] text-[#E8C547] flex items-start gap-2" role="alert"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /> Ten kurs jest opublikowany. Zmiany w zeszycie pojawią się od razu po imporcie.</p>
          ) : null}
          <List title="Karty zeszytu do usunięcia" items={prev.diff.cardsRemoved} warn />
          <List title="Istniejące lekcje powiązane z pakietem" items={prev.diff.linkedLegacy} />
          <List title="Zmienione lekcje" items={prev.diff.changed} />
          {state.program_revision && prev.diff.published && prev.diff.added.length > 0 && (
            <p className="text-[13px] text-foreground/65">Nowe lekcje pozostaną szkicami do czasu oznaczenia ich jako widoczne.</p>
          )}
          <List title="Lekcje spoza pakietu" items={prev.diff.archive} warn />
          {prev.diff.archive.length > 0 && (
            <label className="flex items-start gap-2 text-[13px] text-foreground/75">
              <input type="checkbox" checked={archive} onChange={(e) => { setArchive(e.target.checked); }} className="mt-1" />
              Zarchiwizuj lekcje spoza pakietu (znikną z kursu, postęp uczestników zostaje). Bez zaznaczenia zostają bez zmian.
            </label>
          )}
          <List title="Brakujące nagrania (dodasz w zakładce „Nagrania”)" items={prev.missing_videos} warn />
          <List title="Brakujące materiały (zakładka „Materiały”)" items={prev.summary.missingMaterials} warn />
          <List title="Karty bez przypisanej lekcji" items={prev.summary.unassigned} warn />
          <List title="Elementy do odbioru redakcyjnego" items={prev.summary.review} warn />
          <List title="Uwagi" items={prev.warnings.map((w) => `${w.path}: ${w.msg}`)} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={apply} disabled={!!busy} className="btn-relic !px-5 !py-2.5 text-[12px]">
              {busy === "apply" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Zatwierdź import
            </button>
            <span className="text-[12px] text-foreground/55">Zapis jest atomowy: zapisze się całość albo nic. {prev.diff.firstImport ? "Kurs powstanie jako szkic." : "Status kursu się nie zmieni."}</span>
          </div>
        </div>
      )}

      {msg?.ok && <p className="text-sm gold-text" role="status">{msg.ok}</p>}
      {msg?.err && <p className="text-sm text-[#E8C547]" role="alert">{msg.err}</p>}
    </div>
  );
}
