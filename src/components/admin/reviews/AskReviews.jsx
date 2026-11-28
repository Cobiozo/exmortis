import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { confirmDialog, alertDialog } from "@/components/admin/ui/confirmDialog";

// Poproś o opinię (28.11.2026): opłacone zamówienia sprzed 7+ dni, bez opinii. Jeden mail na zamówienie, tylko po kliknięciu.
const day = (d) => (d ? new Date(d).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function AskReviews() {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState("");
  const load = () => base44.functions.invoke("reviewsAdmin", { action: "ask_list" }).then((r) => setItems(r.data.items || [])).catch(() => setItems([]));
  useEffect(() => { load(); }, []);
  if (!items || !items.length) return null;
  const ask = async (o) => {
    if (!(await confirmDialog(`Wysłać prośbę o opinię do ${o.buyer_name || o.email} (${o.products})? To jedna wiadomość — drugi raz do tego zamówienia nie pójdzie.`, "Wyślij prośbę"))) return;
    setBusy(o.order_id);
    try {
      await base44.functions.invoke("reviewsAdmin", { action: "ask_send", order_id: o.order_id });
      await load();
    } catch (e) {
      await alertDialog(e?.response?.data?.error || "Nie udało się wysłać.");
    }
    setBusy("");
  };
  const open = items.filter((o) => !o.review_asked_at).length;
  return (
    <section className="border hairline p-5 mb-8 space-y-3">
      <p className="technical text-[10px] gold-text">POPROŚ O OPINIĘ · {open} BEZ PROŚBY</p>
      <p className="text-xs text-foreground/50">Opłacone zamówienia sprzed co najmniej 7 dni, bez opinii (bez testów, kart i usług). Mail wychodzi tylko po kliknięciu, raz na zamówienie. Treść zmienisz w Ustawieniach → Maile do klientów.</p>
      <ul className="divide-y divide-[#3D3D3F]/50">
        {items.map((o) => (
          <li key={o.order_id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
            <span className="min-w-0">
              <span className="block text-foreground/85">{o.buyer_name || o.email} <span className="text-xs text-foreground/45">· {o.products}</span></span>
              <span className="block text-xs text-foreground/45">{o.email} · zakup {day(o.created_date)}{o.konto ? "" : " · bez konta"}</span>
            </span>
            {o.review_asked_at
              ? <span className="text-xs text-foreground/45">poproszono {day(o.review_asked_at)}</span>
              : <button type="button" onClick={() => ask(o)} disabled={!!busy} className="btn-ghost !px-3 !py-1.5 text-[10px] disabled:opacity-50">{busy === o.order_id ? "Wysyłam…" : "Poproś o opinię"}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
