import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import SlotPicker from "@/components/booking/SlotPicker";
import { bk, inputCls } from "./api";

// Umów sesję z pakietu w imieniu klienta (17.12.2026). Odstęp między sesjami obowiązuje także admina —
// „Zarezerwuj mimo odstępu” wymaga powodu, który zapisuje się w historii (Rezerwacje → Historia zmian).
export default function BookFromPackage({ p, onDone }) {
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState(null);
  const [pick, setPick] = useState(null);
  const [gap, setGap] = useState(null); // { min_days } — po odmowie z powodu odstępu
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setOpen(true); setErr(""); setMsg(""); setGap(null);
    const r = await bk("slots", { type_id: p.type_id }).catch((e) => { setErr(e.message); return { slots: [] }; });
    setSlots(r.slots || []);
  };
  const book = async (override) => {
    if (!pick || busy) return;
    setBusy(true); setErr("");
    try {
      await base44.functions.invoke("bookingAdmin", { action: "book_package", package_id: p.id, starts_at: pick.start, override_gap: !!override, reason: override ? reason : undefined });
      setMsg(override ? "Umówione jako wyjątek od odstępu. Powód zapisany w historii, klient dostał potwierdzenie." : "Umówione. Klient dostał potwierdzenie.");
      setOpen(false); setSlots(null); setPick(null); setGap(null); setReason("");
      onDone?.();
    } catch (e) {
      const d = e?.response?.data || {};
      if (d.code === "gap") setGap({ min_days: d.min_days });
      setErr(d.error || "Nie udało się zarezerwować.");
    }
    setBusy(false);
  };

  if (!open) return (
    <div className="space-y-1">
      <button onClick={start} className="btn-ghost text-[10px]">Umów sesję</button>
      {msg && <p className="text-xs gold-text" role="status">{msg}</p>}
    </div>
  );
  return (
    <div className="w-full border hairline p-4 space-y-4">
      <p className="text-sm">Umów sesję z pakietu dla {p.email}. Klient dostanie standardowe potwierdzenie.</p>
      {slots === null ? <p className="technical text-xs gold-text">WCZYTUJĘ TERMINY…</p> : <SlotPicker slots={slots} value={pick} onPick={(s) => { setPick(s); setGap(null); setErr(""); }} />}
      {!gap && (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => book(false)} disabled={!pick || busy} className="btn-relic !py-3 text-[10px] disabled:opacity-50">{busy ? "Zapisuję…" : "Umów i wyślij potwierdzenie"}</button>
          <button onClick={() => setOpen(false)} className="btn-ghost text-[10px]">Anuluj</button>
        </div>
      )}
      {gap && (
        <div className="border border-[#C9A24A]/50 p-4 space-y-3">
          <p className="text-sm">Ten termin jest bliżej niż {gap.min_days} dni od innej sesji z pakietu. Możesz go zarezerwować jako wyjątek — powód zapisze się w historii.</p>
          <label className="block text-xs text-foreground/70 space-y-1">
            <span>Powód wyjątku</span>
            <input className={inputCls} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="np. pilna sytuacja, klient poprosił o wcześniejszą rozmowę" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => book(true)} disabled={busy || reason.trim().length < 5} className="btn-relic !py-3 text-[10px] disabled:opacity-50">{busy ? "Zapisuję…" : "Zarezerwuj mimo odstępu"}</button>
            <button onClick={() => { setGap(null); setPick(null); setErr(""); }} className="btn-ghost text-[10px]">Wybierz inny termin</button>
          </div>
        </div>
      )}
      {err && !gap && <p className="text-sm text-[#E8C547]" role="alert">{err}</p>}
    </div>
  );
}
