import React, { useEffect, useState } from "react";
import { lib, plDateTime, inputCls } from "./libApi";
import { SkeletonList, EmptyState } from "@/components/admin/ui/kit";

// Historia zmian (mb_log): filtr po rodzaju działania i okresie. Adresy e-mail przychodzą zamaskowane z serwera.
// Czytelne nazwy działań (28.11.2026) — w bazie zostają nazwy techniczne.
const ACTIONS = {
  grupa_dodana: "Dodano grupę", grupa_dodanie: "Dodano osobę do grupy", grupa_usunieta: "Usunięto grupę", grupa_zatwierdzona: "Zatwierdzono grupę",
  kolekcja_dodana: "Dodano kolekcję", kolekcja_usunieta: "Usunięto kolekcję",
  material_dodany: "Dodano materiał", material_usuniety: "Usunięto materiał", material_zmiana: "Zmieniono materiał",
  migracja: "Migracja danych", plik_odrzucony: "Odrzucono plik", plik_wgrany: "Wgrano plik", podglad_klienta: "Podgląd konta klienta",
  powiadomienie_ponowne: "Ponowne powiadomienie", przydzial: "Przydzielono materiał", przydzial_odebrany: "Odebrano przydział",
  przydzial_zbiorczy: "Przydział zbiorczy", test_1c: "Test techniczny", ustawienia: "Zmiana ustawień",
  wiadomosc_anulowana: "Anulowano wiadomość", wiadomosc_poprawiona: "Poprawiono wiadomość", wiadomosc_szkic: "Zapisano szkic wiadomości",
  wiadomosc_usunieta: "Usunięto wiadomość", wiadomosc_wycofana: "Wycofano wiadomość", wiadomosc_wyslana: "Wysłano wiadomość",
  wiadomosc_zmiana: "Zmieniono wiadomość", zmiana_adresu: "Zmiana adresu e-mail",
  produkt_dodany: "Dodano produkt", produkt_zmiana: "Zmieniono produkt", produkt_kopia: "Skopiowano produkt", produkt_usuniety: "Usunięto produkt",
  zamowienie_notatka: "Notatka przy zamówieniu",
};
// Szukanie w opisie (28.11.2026), także z linku „Historia zmian tego produktu” (?q=…).
const initialQ = () => { try { return new URLSearchParams(window.location.search).get("q") || ""; } catch { return ""; } };
const actionLabel = (a) => ACTIONS[a] || String(a || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export default function HistoryPanel() {
  const shown = (data) => { const t = q.trim().toLowerCase(); return t ? data.items.filter((r) => String(r.summary || "").toLowerCase().includes(t)) : data.items; };
  const [d, setD] = useState(null);
  const [action, setAction] = useState("");
  const [days, setDays] = useState("30");
  const [err, setErr] = useState("");
  const [q, setQ] = useState(initialQ);

  useEffect(() => {
    setErr("");
    lib("history", { action_filter: action, days: Number(days) }).then(setD).catch((e) => { setErr(e.message); setD({ items: [], akcje: [] }); });
  }, [action, days]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <select value={action} onChange={(e) => setAction(e.target.value)} className={`${inputCls} max-w-[280px]`}>
          <option value="">Wszystkie działania</option>
          {(d?.akcje || []).map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Szukaj w opisie, np. nazwa produktu" aria-label="Szukaj w historii" className={`${inputCls} max-w-[280px]`} />
        <select value={days} onChange={(e) => setDays(e.target.value)} className={`${inputCls} max-w-[200px]`}>
          <option value="7">Ostatnie 7 dni</option>
          <option value="30">Ostatnie 30 dni</option>
          <option value="365">Ostatni rok</option>
          <option value="3650">Wszystko</option>
        </select>
      </div>

      {err && <p className="text-sm blood-text">{err}</p>}
      <p className="text-xs text-foreground/45">Bez treści wiadomości. Adresy e-mail są maskowane (da***@gmail.com).</p>

      {!d ? <SkeletonList rows={3} /> : shown(d).length === 0 ? (
        <EmptyState>Brak wpisów dla tych filtrów.</EmptyState>
      ) : (
        <div className="border hairline divide-y divide-[#3D3D3F]/60">
          {shown(d).map((r, i) => (
            <div key={`${r.at}-${i}`} className="p-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-[11px] text-foreground/40 w-[150px]">{plDateTime(r.at)}</span>
              <span className="text-xs gold-text min-w-[150px]">{actionLabel(r.action)}</span>
              <span className="text-xs text-foreground/60 min-w-0 flex-1">{r.summary || "—"}</span>
              <span className="text-[11px] text-foreground/35">{r.actor}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}