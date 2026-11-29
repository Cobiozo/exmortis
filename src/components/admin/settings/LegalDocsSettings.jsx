import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Scale } from "lucide-react";
import { plDate } from "@/lib/legalFill";
import { renderAll } from "@/lib/legalRender";
import { useFirma } from "@/lib/useSiteSettings";

const NAMES = { regulamin: "Regulamin", prywatnosc: "Polityka prywatności", cookies: "Polityka cookies", umowa_powrot: "Umowa POWRÓT" };

// Dokumenty prawne → wersje (29.11.2026). Dawne pola („operator płatności”, „metody”, „data wejścia w życie”, dostawcy)
// nie trafiały już do żadnego dokumentu — PayU, metody płatności i daty są wpisane w treść dokumentów. Pola usunięte z widoku,
// zapisane wartości zostają w bazie bez wpływu na treść. „Zapisz” utrwala nową wersję po zmianie tekstu dokumentu.
export default function LegalDocsSettings({ initial }) {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const qc = useQueryClient();
  const firma = useFirma();
  const pola = initial?.pola || {};
  const save = async () => {
    setBusy(true); setMsg(null);
    await base44.functions.invoke("adminSettings", { action: "save", target: "dokumenty", data: pola, snapshots: renderAll(firma || {}, pola) })
      .then((r) => {
        setD(r.data.dokumenty);
        setMsg({ ok: true, text: r.data.created?.length ? `Zapisano. Nowe wersje: ${r.data.created.join(", ")}.` : "Zapisano. Treść bez zmian — wersje te same." });
        qc.invalidateQueries({ queryKey: ["siteSettings"] }); qc.invalidateQueries({ queryKey: ["legalVersions"] });
      })
      .catch((e) => setMsg({ ok: false, text: e?.response?.data?.error || "Nie udało się zapisać." }));
    setBusy(false);
  };
  return (
    <section className="border hairline p-6 md:p-8">
      <div className="flex items-center gap-3 mb-2"><Scale className="h-5 w-5 gold-text" /><h2 className="relic-heading text-xl">Dokumenty prawne — wersje</h2></div>
      <p className="text-sm text-foreground/50 mb-4">
        Każda zmiana tekstu dokumentu tworzy po zapisaniu nową wersję (+0.1) z pełną treścią w archiwum („Poprzednie wersje” na stronie dokumentu).
        Po zmianie tekstu dokumentu kliknij „Zapisz nową wersję”. Dane firmy pochodzą z sekcji Dane firmy.
      </p>
      <ul className="text-sm text-foreground/70 mb-6 space-y-1">
        {Object.entries(d?.docs || {}).map(([k, x]) => <li key={k}>{NAMES[k]}: wersja {x.version}{x.date && ` z ${plDate(x.date)}`}</li>)}
      </ul>
      <div className="flex flex-wrap items-center gap-4">
        <button onClick={save} disabled={busy} className="btn-relic">{busy ? "Zapisuję…" : "Zapisz nową wersję"}</button>
        {msg && <span className={`text-sm ${msg.ok ? "gold-text" : "blood-text"}`}>{msg.text}</span>}
      </div>
      <div className="border-t hairline pt-5 mt-8">
        <h3 className="relic-heading text-lg">Płatności (PayU) — osobno</h3>
        <p className="text-sm text-foreground/60 mt-2 max-w-3xl leading-relaxed">
          Operator i metody płatności są wpisane w Regulaminie (§7 ust. 6): PayU S.A., ul. Grunwaldzka 186, 60-166 Poznań; metody udostępnione
          przez PayU, w szczególności BLIK, szybkie przelewy i przelew bankowy, z aktualną listą na stronie PayU przy płatności.
          Klucze i ustawienia konta PayU są w Integracjach — zmiana tam nie zmienia dokumentów.
        </p>
      </div>
    </section>
  );
}
