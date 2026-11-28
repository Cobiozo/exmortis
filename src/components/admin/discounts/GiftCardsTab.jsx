import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Send, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { SITE_URL } from "@/config/site";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { FilterChips, SearchField, SkeletonList, EmptyState, Notice } from "@/components/admin/ui/kit";

// Karty podarunkowe (28.11.2026): kto kupił, dla kogo, kwota, stan, ważność; podgląd karty i ponowna wysyłka.
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
const zl = (n) => `${Number(n || 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const day = (s) => (s ? new Date(`${String(s).slice(0, 10)}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "—");
function cardState(c, d) {
  if (!c.active) return "wyłączona";
  if ((c.uses || 0) >= (c.max_uses || 1)) return "wykorzystana";
  if (c.valid_until && c.valid_until < d) return "wygasła";
  return "do wykorzystania";
}
const orderNo = (opis) => (String(opis || "").match(/zamówienie ([0-9A-F]{8})/i) || [])[1] || "";

export default function GiftCardsTab() {
  const [cards, setCards] = useState(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [f, setF] = useState("do wykorzystania");
  const [q, setQ] = useState("");
  useEffect(() => {
    base44.functions.invoke("adminOrders", { action: "gift_cards" })
      .then((r) => setCards(r.data.cards || []))
      .catch((e) => setErr(e?.response?.data?.error || "Nie udało się wczytać kart."));
  }, []);

  const resend = async (c) => {
    if (!(await confirmDialog(`Wysłać ponownie kartę ${c.code} (${zl(c.value)}) na ${c.buyer_email}?`, "Wyślij"))) return;
    setBusy(c.id); setMsg("");
    try { const r = await base44.functions.invoke("adminOrders", { action: "gift_resend", id: c.id }); setMsg(`Karta ${c.code} wysłana na ${r.data.email}.`); }
    catch (e) { setMsg(e?.response?.data?.error || "Nie udało się wysłać."); }
    setBusy("");
  };

  if (err) return <Notice tone="error">{err}</Notice>;
  if (!cards) return <SkeletonList rows={3} />;
  const d = today();
  const withState = cards.map((c) => ({ ...c, st: cardState(c, d) }));
  const count = (k) => withState.filter((c) => c.st === k).length;
  const open = withState.filter((c) => c.st === "do wykorzystania");
  const needle = q.trim().toLowerCase();
  const shown = withState.filter((c) => (f === "wszystkie" || c.st === f)
    && (!needle || [c.code, c.buyer_email, c.gift_to, orderNo(c.opis)].some((v) => String(v || "").toLowerCase().includes(needle))));

  return (
    <div className="space-y-4">
      <p className="text-xs text-foreground/50">
        Do wykorzystania: <span className="text-foreground/80">{open.length}</span> na łączną kwotę <span className="gold-text">{zl(open.reduce((s, c) => s + Number(c.value || 0), 0))}</span>.
        Karta to jednorazowy kod kwotowy, ważny 6 miesięcy od zakupu.
      </p>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterChips value={f} onChange={setF} label="Stan kart" items={[
          ["do wykorzystania", "Do wykorzystania", count("do wykorzystania")], ["wykorzystana", "Wykorzystane", count("wykorzystana")],
          ["wygasła", "Wygasłe", count("wygasła")], ["wszystkie", "Wszystkie", withState.length],
        ]} />
        <SearchField value={q} onChange={setQ} placeholder="Kod, kupujący, odbiorca, nr zamówienia" className="lg:w-72" />
      </div>
      {msg && <Notice>{msg}</Notice>}
      {!shown.length ? (
        <EmptyState>{cards.length ? "Brak kart w tym widoku." : "Nikt jeszcze nie kupił karty podarunkowej. Karty pojawią się tu same po opłaceniu zamówienia."}</EmptyState>
      ) : (
        <div className="border hairline divide-y divide-[#3D3D3F]/60">
          {shown.map((c) => (
            <div key={c.id} className={`p-4 flex flex-wrap items-center gap-4 ${c.st === "do wykorzystania" ? "" : "opacity-60"}`}>
              <div className="flex-1 min-w-[220px] space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-mono gold-text">{c.code}</span>
                  <span className="font-mono text-sm">{zl(c.value)}</span>
                  <span className={`technical text-[9px] border px-2 py-0.5 ${c.st === "do wykorzystania" ? "border-[#C9A24A]/60 gold-text" : "hairline text-foreground/45"}`}>{c.st.toUpperCase()}</span>
                </p>
                <p className="text-xs text-foreground/55">
                  {c.gift_to ? <>Dla: <span className="text-foreground/80">{c.gift_to}</span> · </> : null}
                  Kupił(a): {c.buyer_email ? <Link to={`/admin/klienci?email=${encodeURIComponent(c.buyer_email)}`} className="underline hover:gold-text">{c.buyer_email}</Link> : "—"}
                  {orderNo(c.opis) ? <> · zamówienie <Link to={`/admin/zamowienia?q=${encodeURIComponent(c.buyer_email || "")}`} className="underline hover:gold-text">{orderNo(c.opis)}</Link></> : null}
                </p>
                <p className="text-xs text-foreground/45">Kupiona {day(c.created_date)} · ważna do {day(c.valid_until)}</p>
              </div>
              {c.token && (
                <a href={`${SITE_URL}/karta#t=${c.token}`} target="_blank" rel="noreferrer" className="btn-ghost !px-3 !py-1.5 text-[10px]"><ExternalLink className="h-3.5 w-3.5" /> Karta</a>
              )}
              {c.buyer_email && c.st === "do wykorzystania" && (
                <button onClick={() => resend(c)} disabled={busy === c.id} className="btn-ghost !px-3 !py-1.5 text-[10px] disabled:opacity-50">
                  {busy === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Wyślij ponownie
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
