import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Scale } from "lucide-react";
import { plDate } from "@/lib/legalFill";
import { renderAll } from "@/lib/legalRender";
import { useFirma } from "@/lib/useSiteSettings";

// Pola w osobnych grupach (29.11.2026, decyzja właściciela: rozdzielić, nie chować):
// dokumenty ogólnie, płatności (PayU), dostawcy usług do Polityki prywatności.
const GROUPS = [
  ["Dokumenty — ogólne", "Data wejścia w życie i termin przełożenia sesji.", [
    ["data_od", "Data wejścia w życie", "np. 1 listopada 2026"], ["przelozenie_h", "Termin przełożenia sesji (godziny)", "24"],
  ]],
  ["Płatności (PayU)", "Operator i metody płatności. Regulamin (§7 ust. 6) wymienia PayU S.A., BLIK, szybkie przelewy, przelew bankowy i płatność odroczoną PayPo — przy zmianie operatora albo metod daj znać, żeby poprawić też tekst Regulaminu.", [
    ["operator_nazwa", "Operator płatności — nazwa"], ["operator_adres", "Operator płatności — adres"],
    ["metody", "Metody płatności", "BLIK, szybkie przelewy, przelew bankowy, PayPo"],
  ]],
  ["Dostawcy usług (Polityka prywatności)", "Firmy, które przetwarzają dane w Twoim imieniu.", [
    ["poczta", "Dostawca poczty e-mail"], ["newsletter", "Narzędzie do newslettera", "np. MailerLite"], ["biuro", "Biuro rachunkowe"],
    ["turn", "Serwer pośredniczący połączeń wideo (ExpressTURN) — firma i siedziba", "pełna nazwa firmy, adres"],
  ]],
];
const NAMES = { regulamin: "Regulamin", prywatnosc: "Polityka prywatności", cookies: "Polityka cookies", umowa_powrot: "Umowa POWRÓT" };
const inp = "w-full bg-transparent border hairline px-4 py-3 focus:border-[#C9A24A] focus:outline-none placeholder:text-foreground/30";

// Dokumenty prawne → Dane do dokumentów. Zapis tworzy nową wersję dokumentów, których tekst się zmienił.
export default function LegalDocsSettings({ initial }) {
  const [d, setD] = useState(initial);
  const [f, setF] = useState(initial?.pola || {});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const qc = useQueryClient();
  const firma = useFirma();
  const save = async (pola = f) => {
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
      <div className="flex items-center gap-3 mb-2"><Scale className="h-5 w-5 gold-text" /><h2 className="relic-heading text-xl">Dokumenty prawne — dane do dokumentów</h2></div>
      <p className="text-sm text-foreground/50 mb-4">Każda zmiana gotowego tekstu dokumentu tworzy po zapisaniu nową wersję (+0.1) z pełną treścią w archiwum. Po zmianie tekstu dokumentu kliknij „Zapisz”, żeby utrwalić nową wersję.</p>
      <ul className="text-sm text-foreground/70 mb-6 space-y-1">
        {Object.entries(d?.docs || {}).map(([k, x]) => <li key={k}>{NAMES[k]}: wersja {x.version}{x.date && ` z ${plDate(x.date)}`}</li>)}
      </ul>
      <div className="space-y-8">
        {GROUPS.map(([title, hint, fields]) => (
          <div key={title} className="border-t hairline pt-5">
            <h3 className="relic-heading text-lg">{title}</h3>
            <p className="text-xs text-foreground/50 mt-1 mb-4 max-w-3xl leading-relaxed">{hint}</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {fields.map(([k, l, ph]) => (
                <label key={k} className="block"><span className="block technical text-[10px] text-foreground/60 mb-2">{l}</span>
                  <input value={f[k] || ""} placeholder={ph ? `[${ph}]` : "[w nawiasie]"} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={inp} /></label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4 mt-6">
        <button onClick={() => save()} disabled={busy} className="btn-relic">{busy ? "Zapisuję…" : "Zapisz dane do dokumentów"}</button>
        {msg && <span className={`text-sm ${msg.ok ? "gold-text" : "blood-text"}`}>{msg.text}</span>}
      </div>
    </section>
  );
}
