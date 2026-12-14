import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Eye } from "lucide-react";
import { kit, errText } from "@/lib/kurs";
import KitImport from "./KitImport";
import KitVideos from "./KitVideos";
import KitMaterials from "./KitMaterials";
import KitReadiness from "./KitReadiness";
import LessonsManager from "../LessonsManager";

const TABS = [["program", "Moduły i lekcje"], ["import", "Import JSON"], ["nagrania", "Nagrania"], ["materialy", "Materiały"], ["gotowosc", "Gotowość i publikacja"]];

export default function CourseKitPanel({ productId }) {
  const [state, setState] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("program");
  const [savingProgram, setSavingProgram] = useState(false);
  const [programError, setProgramError] = useState("");
  const [version, setVersion] = useState(0);
  const load = useCallback(() => {
    setErr("");
    return kit("admin_state", { product_id: productId }).then((data) => {
      setState(data);
      setVersion((n) => n + 1);
    }).catch((e) => setErr(errText(e, "Nie udało się wczytać kursu.")));
  }, [productId]);
  useEffect(() => { load(); }, [load]);

  if (err) return <>
    <div className="mb-4 border hairline p-4 text-sm text-[#E8C547]" role="alert">{err} <button type="button" onClick={load} className="underline ml-2">Spróbuj ponownie</button></div>
    <LessonsManager productId={productId} />
  </>;
  if (!state) return <div className="mb-10 h-24 border hairline flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin gold-text" /></div>;

  const spec = state.spec;
  const saveProgram = async () => {
    setSavingProgram(true);
    setProgramError("");
    try {
      // Ręczny zapis lekcji może zakończyć się tuż przed odświeżeniem panelu.
      const current = await kit("admin_state", { product_id: productId });
      if (!current.spec || current.needs_reconcile) {
        await kit("admin_program_save", { product_id: productId, program_revision: current.program_revision });
      }
      await load();
    } catch (e) {
      setProgramError(errText(e, "Nie udało się zapisać programu."));
      await load();
    } finally { setSavingProgram(false); }
  };
  const statusLabel = { szkic: "Szkic", gotowy: "Gotowy do odbioru", opublikowany: "Opublikowany", archiwum: "Archiwum" }[spec?.status] || "Brak pakietu";
  return (
    <section className="mb-10 border hairline" aria-labelledby="kurs-kit-h">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
        <div>
          <p id="kurs-kit-h" className="technical text-[10px] gold-text">KURS ONLINE {spec?.course?.key ? `· ${spec.course.key}` : ""}</p>
          <p className="text-sm text-foreground/70 mt-1">
            {spec ? <>{spec.course?.title}{spec.course?.contentVersion && ` · wersja ${spec.course.contentVersion}`} · <span className="text-foreground/90">{statusLabel}</span></> : "Dodaj moduły i lekcje albo wczytaj gotowy pakiet w zakładce Import JSON."}
          </p>
        </div>
        {spec && (
          <Link to={`/konto/kurs/podglad/${productId}`} target="_blank" rel="noopener" className="btn-ghost !px-3 !py-2 text-[12px]">
            <Eye className="h-4 w-4" /> Podgląd uczestnika
          </Link>
        )}
      </div>
      <div className="mt-4 flex flex-wrap border-y hairline" role="tablist" aria-label="Kurs online">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`px-4 py-3 text-[13px] min-h-11 ${tab === k ? "text-[#0B0B0C] bg-[#C9A24A]" : "text-foreground/70 hover:gold-text"}`}>
            {label}
          </button>
        ))}
      </div>
      {state.program_revision && (!spec || state.needs_reconcile) && (
        <div className="mx-4 mt-4 border hairline p-3 flex flex-wrap items-center gap-3">
          <p className="flex-1 text-[13px] text-foreground/75">{state.needs_reconcile
            ? "Zapisz powiązania istniejących modułów i lekcji, aby udostępnić ten sam program w edytorze i na koncie uczestnika."
            : "Włącz materiały kursu, podgląd uczestnika i publikację treści."}</p>
          <button type="button" disabled={savingProgram} onClick={saveProgram} className="btn-ghost !px-3 !py-2 text-[12px]">
            {savingProgram ? "Zapisuję…" : "Zapisz program kursu"}
          </button>
          {programError && <p className="w-full text-[13px] text-[#E8C547]" role="alert">{programError}</p>}
        </div>
      )}
      <div className="p-4">
        {tab === "program" && <LessonsManager productId={productId} revision={version} onChange={load} sharedProgram={!!state.program_revision} reorderRevision={state.supports_lesson_order ? state.program_revision : ""} />}
        {tab === "import" && <KitImport productId={productId} state={state} onDone={load} />}
        {tab === "nagrania" && <KitVideos productId={productId} state={state} onDone={load} />}
        {tab === "materialy" && <KitMaterials productId={productId} state={state} onDone={load} />}
        {tab === "gotowosc" && <KitReadiness productId={productId} state={state} onDone={load} goTo={setTab} />}
      </div>
    </section>
  );
}