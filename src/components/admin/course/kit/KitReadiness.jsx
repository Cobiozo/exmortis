import React, { useState } from "react";
import { CheckCircle2, Circle, AlertTriangle, Loader2 } from "lucide-react";
import { kit, errText } from "@/lib/kurs";

// Lista gotowości. Komplet techniczny NIE publikuje kursu — status zmienia wyłącznie właściciel.
const STATUS = [
  ["szkic", "Szkic", "Lekcje niewidoczne dla uczestników i na stronie produktu."],
  ["gotowy", "Gotowy do odbioru", "Nadal niewidoczny — do recenzji, pilotażu i testów."],
  ["opublikowany", "Opublikowany", "Lekcje widoczne dla osób z dostępem; program na stronie produktu. Sprzedaż zależy osobno od stanu produktu w Skarbcu."],
  ["archiwum", "Archiwum", "Kurs wycofany: lekcje niewidoczne."],
];

export default function KitReadiness({ productId, state, onDone, goTo }) {
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState(null);
  const cur = state.spec?.status || "";

  const setStatus = async (s) => {
    setBusy(s); setMsg(null);
    try { await kit("admin_status_set", { product_id: productId, status: s }); setConfirm(""); onDone(); } catch (e) { setMsg(errText(e)); } finally { setBusy(""); }
  };

  return (
    <div className="space-y-6">
      <ul className="border hairline divide-y divide-[#3D3D3F]/60">
        {state.readiness.map((r) => (
          <li key={r.key} className="px-3 py-2.5 flex items-center gap-3 text-[13px]">
            {r.ok ? <CheckCircle2 className="h-4 w-4 gold-text shrink-0" aria-label="Gotowe" /> : r.manual ? <Circle className="h-4 w-4 text-foreground/40 shrink-0" aria-label="Do sprawdzenia ręcznie" /> : <AlertTriangle className="h-4 w-4 text-[#E8C547] shrink-0" aria-label="Brak" />}
            <span className="flex-1 text-foreground/80">{r.label}{r.manual && !r.ok ? <span className="text-foreground/45"> · do potwierdzenia przez Ciebie</span> : null}</span>
            {!r.ok && r.tab && <button type="button" onClick={() => goTo(r.tab)} className="text-[12px] gold-text underline underline-offset-4">Uzupełnij</button>}
          </li>
        ))}
      </ul>

      {state.spec && (
        <div className="space-y-3">
          <p className="technical text-[10px] text-foreground/55">STATUS KURSU</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {STATUS.map(([k, label, note]) => (
              <div key={k} className={`border p-3 ${cur === k ? "border-[#C9A24A]" : "hairline"}`}>
                <p className="text-[13px] text-foreground/90">{label}{cur === k ? <span className="gold-text"> · obecny</span> : null}</p>
                <p className="text-[12px] text-foreground/55 mt-1">{note}</p>
                {cur !== k && (confirm === k ? (
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => setStatus(k)} disabled={!!busy} className="btn-relic !px-3 !py-1.5 text-[12px]">{busy === k ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Potwierdzam</button>
                    <button type="button" onClick={() => setConfirm("")} className="btn-ghost !px-3 !py-1.5 text-[12px]">Anuluj</button>
                  </div>
                ) : <button type="button" onClick={() => setConfirm(k)} className="mt-2 btn-ghost !px-3 !py-1.5 text-[12px]">Ustaw</button>)}
              </div>
            ))}
          </div>
          <p className="text-[12px] text-foreground/50">Cena, opis i widoczność produktu w Skarbcu ustawiasz w edytorze produktu powyżej. Ten status dotyczy wyłącznie treści kursu.</p>
          {msg && <p className="text-sm text-[#E8C547]" role="alert">{msg}</p>}
        </div>
      )}
    </div>
  );
}
