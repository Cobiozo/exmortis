import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Eye } from "lucide-react";
import { kit, errText } from "@/lib/kurs";
import KitImport from "./KitImport";
import KitVideos from "./KitVideos";
import KitMaterials from "./KitMaterials";
import KitReadiness from "./KitReadiness";

// Kurs online — jeden widok w edytorze produktu: import i eksport, nagrania, materiały, gotowość.
// Ręczna lista lekcji (LessonsManager) zostaje pod spodem do pojedynczych poprawek.
const TABS = [["import", "Program i import"], ["nagrania", "Nagrania"], ["materialy", "Materiały"], ["gotowosc", "Gotowość i publikacja"]];

export default function CourseKitPanel({ productId }) {
  const [state, setState] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("import");
  const load = useCallback(() => {
    setErr("");
    return kit("admin_state", { product_id: productId }).then(setState).catch((e) => setErr(errText(e, "Nie udało się wczytać kursu.")));
  }, [productId]);
  useEffect(() => { load(); }, [load]);

  if (err) return <div className="mb-10 border hairline p-4 text-sm text-[#E8C547]">{err} <button type="button" onClick={load} className="underline ml-2">Spróbuj ponownie</button></div>;
  if (!state) return <div className="mb-10 h-24 border hairline flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin gold-text" /></div>;

  const spec = state.spec;
  const statusLabel = { szkic: "Szkic", gotowy: "Gotowy do odbioru", opublikowany: "Opublikowany", archiwum: "Archiwum" }[spec?.status] || "Brak pakietu";
  return (
    <section className="mb-10 border hairline" aria-labelledby="kurs-kit-h">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
        <div>
          <p id="kurs-kit-h" className="technical text-[10px] gold-text">KURS ONLINE {spec?.course?.key ? `· ${spec.course.key}` : ""}</p>
          <p className="text-sm text-foreground/70 mt-1">
            {spec ? <>{spec.course?.title} · wersja treści {spec.course?.contentVersion || "—"} · <span className="text-foreground/90">{statusLabel}</span></> : "Pakiet JSON tworzy cały kurs (moduły, lekcje, zeszyt) jednym krokiem. Moduły i lekcje możesz też dodać ręcznie w sekcji „Moduły i lekcje” poniżej — bez importu."}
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
      <div className="p-4">
        {tab === "import" && <KitImport productId={productId} state={state} onDone={load} />}
        {tab === "nagrania" && <KitVideos productId={productId} state={state} onDone={load} />}
        {tab === "materialy" && <KitMaterials productId={productId} state={state} onDone={load} />}
        {tab === "gotowosc" && <KitReadiness productId={productId} state={state} onDone={load} goTo={setTab} />}
      </div>
    </section>
  );
}