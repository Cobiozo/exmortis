import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X } from "lucide-react";
import { alertDialog } from "@/components/admin/ui/confirmDialog";

// Raport miesięczny (28.11.2026): sam przychodzi 1. dnia miesiąca o 8:00; tu podgląd i wysyłka do siebie od ręki.
export default function MonthlyReportBox() {
  const [pv, setPv] = useState(null);
  const [busy, setBusy] = useState(false);
  const show = async (current) => {
    setBusy(true);
    try { const r = await base44.functions.invoke("adminDashboard", { action: "monthly_report", current }); setPv(r.data); }
    catch (e) { await alertDialog(e?.response?.data?.error || "Nie udało się przygotować raportu."); }
    setBusy(false);
  };
  const send = async () => {
    setBusy(true);
    try { const r = await base44.functions.invoke("adminDashboard", { action: "monthly_report", current: true, send: true }); await alertDialog(`Wysłano raport (${r.data?.label}) na ${r.data?.to}.`); }
    catch (e) { await alertDialog(e?.response?.data?.error || "Nie udało się wysłać."); }
    setBusy(false);
  };
  return (
    <section className="border hairline p-5 space-y-3">
      <p className="technical text-[11px] gold-text">RAPORT MIESIĘCZNY</p>
      <p className="text-sm text-foreground/60">Przychodzi sam mailem 1. dnia każdego miesiąca o 8:00: sprzedaż, najlepsze produkty, źródła, Listy powrotu, spotkania. Bez danych osób i bez testów.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => show(true)} disabled={busy} className="btn-ghost !px-4 !py-2 disabled:opacity-60">Podgląd — ten miesiąc</button>
        <button type="button" onClick={() => show(false)} disabled={busy} className="btn-ghost !px-4 !py-2 disabled:opacity-60">Podgląd — poprzedni miesiąc</button>
        <button type="button" onClick={send} disabled={busy} className="btn-ghost !px-4 !py-2 disabled:opacity-60">Wyślij mi teraz (ten miesiąc)</button>
      </div>
      {pv && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex flex-col items-center p-4 overflow-auto" role="dialog" aria-modal="true" aria-label="Podgląd raportu">
          <div className="flex items-center gap-3 mb-3">
            <p className="text-sm text-foreground/70">Raport: {pv.label}</p>
            <button onClick={() => setPv(null)} className="btn-ghost !px-4 !py-2" aria-label="Zamknij podgląd"><X className="h-4 w-4" /></button>
          </div>
          <iframe title="Podgląd raportu" srcDoc={pv.html} sandbox="" className="bg-[#0A0A0B] border hairline" style={{ width: Math.min(720, typeof window !== "undefined" ? window.innerWidth - 32 : 720), height: "80vh" }} />
        </div>
      )}
    </section>
  );
}
