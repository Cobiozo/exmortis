import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Send, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { SkeletonList, EmptyState, Notice } from "@/components/admin/ui/kit";

// Przerwane płatności (28.11.2026): zamówienia nieopłacone, po których kupujący nie opłacił innego.
// „Wyślij link” — mail z przyciskiem do kasy z tymi samymi produktami. Automat wysyła jedno przypomnienie po 24 h.
const zl = (n) => `${Number(n || 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const when = (s) => (s ? new Date(s).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const KIND = { auto: "automatycznie", reczne: "z panelu", pominiete: "pominięte (produktów nie da się kupić linkiem)" };

export default function AbandonedPanel() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const load = () => base44.functions.invoke("adminOrders", { action: "abandoned" })
    .then((r) => setRows(r.data.orders || []))
    .catch((e) => setErr(e?.response?.data?.error || "Nie udało się wczytać listy."));
  useEffect(() => { load(); }, []);

  const send = async (o) => {
    const again = o.recover_sent_at && o.recover_kind !== "pominiete";
    if (!(await confirmDialog(`${again ? "Link był już wysłany. Wysłać ponownie" : "Wysłać"} do ${o.buyer_email} maila z linkiem do dokończenia zamówienia (${zl(o.total)})?`, "Wyślij"))) return;
    setBusy(o.id); setMsg("");
    try { const r = await base44.functions.invoke("adminOrders", { action: "abandoned_send", id: o.id }); setMsg(`Wysłane na ${r.data.email}.`); load(); }
    catch (e) { setMsg(e?.response?.data?.error || "Nie udało się wysłać."); }
    setBusy("");
  };

  if (err) return <Notice tone="error">{err}</Notice>;
  if (!rows) return <SkeletonList rows={4} />;
  const open = rows.filter((r) => !r.recover_sent_at);
  return (
    <div className="space-y-5">
      <p className="text-sm text-foreground/60 max-w-3xl">
        Zamówienia z ostatnich 60 dni, za które nikt nie zapłacił, a ta osoba nie kupiła później niczego innego.
        Automat wysyła jedno przypomnienie 24–72 godziny po próbie (w godzinach 8–20, od 28.11.2026). Link możesz też wysłać ręcznie.
        Łącznie: <span className="gold-text">{zl(rows.reduce((s, r) => s + Number(r.total || 0), 0))}</span>, bez przypomnienia: {open.length}.
      </p>
      {msg && <Notice>{msg}</Notice>}
      {!rows.length ? <EmptyState>Brak przerwanych płatności — wszystkie rozpoczęte zamówienia zostały opłacone.</EmptyState> : (
        <div className="border hairline divide-y divide-[#3D3D3F]/60">
          {rows.map((o) => (
            <div key={o.id} className="p-4 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-[220px] space-y-1">
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                  <span className="text-foreground/50 text-xs">{when(o.created_date)}</span>
                  <Link to={`/admin/klienci?email=${encodeURIComponent(o.buyer_email)}`} className="text-[#F5EFE1] hover:gold-text">{o.buyer_name || o.buyer_email}</Link>
                  <span className="font-mono gold-text">{zl(o.total)}</span>
                </p>
                <p className="text-xs text-foreground/55 truncate">{(o.items || []).map((i) => i.name).join(", ")}</p>
                <p className="text-xs text-foreground/45">
                  {o.recover_sent_at ? `Przypomnienie: ${KIND[o.recover_kind] || o.recover_kind}, ${when(o.recover_sent_at)}` : "Bez przypomnienia"}
                  {!o.restorable ? " · tych produktów nie da się teraz kupić linkiem (ukryte, zapowiedź, usługa lub bilet)" : ""}
                </p>
              </div>
              {o.restorable && (
                <button onClick={() => send(o)} disabled={busy === o.id} className="btn-ghost !px-3 !py-1.5 text-[10px] disabled:opacity-50">
                  {busy === o.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} {o.recover_sent_at && o.recover_kind !== "pominiete" ? "Wyślij ponownie" : "Wyślij link"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
