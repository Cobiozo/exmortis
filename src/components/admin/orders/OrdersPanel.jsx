import React, { useEffect, useRef, useState } from "react";
import { Loader2, Download, ChevronDown, FileText, Check, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { STATUS_LABEL } from "@/components/account/accountUtils";
import SalesStats from "./SalesStats";
import RefundBox, { refundLabel } from "./RefundBox";
import FakturaBlock from "./FakturaBlock";
import RefundDialog from "./RefundDialog";
import FreeDownloadsPanel from "./FreeDownloadsPanel";
import FixEmailBox from "./FixEmailBox";
import BouncesBox from "./BouncesBox";
import AbandonedPanel from "./AbandonedPanel";
import ManualOrderDialog from "./ManualOrderDialog";
import { ViewTabs, FilterChips, SearchField, Toolbar, Toggle, EmptyState, SkeletonList, Notice } from "@/components/admin/ui/kit";

const zl = (n) => `${Number(n || 0).toFixed(2).replace(".", ",")} zł`;
const when = (iso) => (iso ? new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const shortNo = (id) => String(id || "").slice(0, 8).toUpperCase();
const nipPretty = (n) => String(n || "").replace(/^(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1-$2-$3-$4");
const STATUS_CLS = { COMPLETED: "text-[#9FD3A0] border-[#9FD3A0]/40", CANCELED: "text-foreground/45 border-foreground/20",
  CREATING: "text-foreground/45 border-foreground/20", FAILED: "text-[#E57373] border-[#E57373]/40" };
// Opłacone, ale realizacja (dostęp, bilety, maile) jeszcze niezakończona albo płatność niezgodna z zamówieniem.
const payNote = (o) => `${o.is_test || o.test ? " · TEST" : ""}${o.payu_status === "MISMATCH" ? " · NIEZGODNA" : o.status === "COMPLETED" && !o.fulfilled_at && (o.fulfill_error || o.fulfill_review) ? " · DO REALIZACJI" : ""}`;
// Wznowienie dotyczy zamówień z numerem PayU (albo FREE-), jeszcze niezrealizowanych; sporne wymagają drugiego kliknięcia.
const canResume = (o) => !o.fulfilled_at && !!o.payu_order_id && (o.status === "COMPLETED" || o.payu_status === "MISMATCH" || ["PENDING", "NEW", "WAITING_FOR_CONFIRMATION", "FAILED", "CANCELED"].includes(o.status));

// Notatka wewnętrzna przy zamówieniu (28.11.2026): zapis po wyjściu z pola; widoczna też na karcie osoby.
function AdminNote({ o }) {
  const [v, setV] = useState(o.admin_note || "");
  const [saved, setSaved] = useState("");
  const save = async () => {
    if (v.trim() === (o.admin_note || "").trim()) return;
    try {
      await base44.functions.invoke("adminOrders", { action: "note_save", id: o.id, note: v });
      o.admin_note = v.trim();
      setSaved("Zapisano"); setTimeout(() => setSaved(""), 2000);
    } catch { setSaved("Nie zapisano"); }
  };
  return (
    <label className="block pt-3">
      <span className="flex justify-between technical text-[10px] text-foreground/45"><span>NOTATKA WEWNĘTRZNA</span>{saved && <span className="gold-text">{saved}</span>}</span>
      <textarea value={v} onChange={(e) => setV(e.target.value)} onBlur={save} rows={2} placeholder="Np. klient pytał o fakturę — wysłana mailem 29.11"
        className="mt-1 w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none" />
    </label>
  );
}

function ResumeBox({ o, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(false);
  if (!canResume(o)) return null;
  const run = async (withConfirm) => {
    setBusy(true); setMsg("");
    try {
      const r = await base44.functions.invoke("adminOrders", { action: "resume_fulfillment", id: o.id, confirm: withConfirm });
      if (r.data.needsConfirm) { setConfirm(true); setMsg(`Zamówienie sporne. ${r.data.check || ""}. Potwierdź, że chcesz je zrealizować.`); }
      else if (r.data.already) setMsg("To zamówienie jest już zrealizowane.");
      else { setMsg(r.data.fulfilled ? `Zrealizowane (${r.data.check}).` : "Realizacja w toku — sprawdź za chwilę."); onDone(); }
    } catch (e) { setMsg(e?.response?.data?.error || "Nie udało się wznowić realizacji."); }
    setBusy(false);
  };
  return (
    <div className="border hairline p-4 space-y-3">
      <p className="technical text-[10px] gold-text">REALIZACJA</p>
      {o.fulfill_review && <p className="text-xs text-foreground/60">{o.fulfill_review}</p>}
      {o.fulfill_error && <p className="text-xs text-[#E8C547]">Ostatni błąd: {o.fulfill_error}</p>}
      <p className="text-xs text-foreground/50">Przed wznowieniem sprawdzam płatność w PayU (status, kwota, waluta, POS). Bez potwierdzenia nic się nie zmienia.</p>
      <div className="flex flex-wrap gap-3">
        {!confirm && <button onClick={() => run(false)} disabled={busy} className="btn-ghost !px-4 !py-2 text-[10px]">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Wznów realizację"}</button>}
        {confirm && <button onClick={() => run(true)} disabled={busy} className="btn-relic !px-4 !py-2 text-[10px]">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Potwierdzam — zrealizuj zamówienie sporne"}</button>}
      </div>
      {msg && <p className="text-xs text-foreground/70" role="status">{msg}</p>}
    </div>
  );
}

const FILTERS = [["", "Wszystkie"], ["paid", "Opłacone"], ["pending", "Oczekujące"], ["unfulfilled", "Do realizacji"], ["failed", "Przerwane"], ["canceled", "Anulowane"]];

// Plik CSV dla księgowości (średnik + BOM — otwiera się poprawnie w Excelu).
function exportCsv(orders) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Numer", "Data", "Status", "Kupujący", "E-mail", "Produkty", "Kwota", "Firma", "NIP", "Adres firmy", "Faktura wystawiona", "Nr faktury"];
  const rows = orders.map((o) => [
    shortNo(o.id), when(o.created_date), STATUS_LABEL[o.status] || o.status, o.buyer_name, o.buyer_email,
    (o.items || []).map((i) => `${i.name} × ${i.quantity}`).join(", "), String(Number(o.total || 0).toFixed(2)).replace(".", ","),
    o.invoice?.company || "", o.invoice?.nip ? nipPretty(o.invoice.nip) : "", o.invoice?.address || "",
    o.invoice?.nip ? (o.invoice.wystawiona ? "tak" : "nie") : "", o.invoice?.numer || "",
  ]);
  const csv = "﻿" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `zamowienia_exmortis_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function InvoiceBox({ o, onSaved }) {
  const inv = o.invoice;
  const [num, setNum] = useState(inv?.numer || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!inv?.nip) return <p className="text-xs text-foreground/45">Bez faktury (osoba prywatna).</p>;
  const save = async (issued) => {
    setBusy(true); setErr("");
    try {
      const r = await base44.functions.invoke("adminOrders", { action: "invoice_issued", id: o.id, issued, number: num });
      onSaved(r.data.invoice);
    } catch (e) { setErr(e?.response?.data?.error || "Nie udało się zapisać."); }
    setBusy(false);
  };
  return (
    <div className="border hairline p-4 space-y-3">
      <p className="technical text-[10px] gold-text flex items-center gap-2"><FileText className="h-3.5 w-3.5" /> DANE DO FAKTURY</p>
      <p className="text-sm text-[#F5EFE1] leading-relaxed">{inv.company}<br />NIP {nipPretty(inv.nip)}<br />{inv.address}</p>
      {inv.wystawiona ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-[#9FD3A0] flex items-center gap-1.5"><Check className="h-4 w-4" /> Wystawiona{inv.numer ? `: ${inv.numer}` : ""}{inv.data ? ` (${inv.data})` : ""}</span>
          <button onClick={() => save(false)} disabled={busy} className="btn-ghost !px-3 !py-1.5 text-[10px]">Cofnij</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <input value={num} onChange={(e) => setNum(e.target.value)} placeholder="Nr faktury (opcjonalnie)" className="bg-transparent border hairline px-3 py-2 text-sm min-w-0 basis-full sm:basis-auto flex-1 focus:border-[#C9A24A] focus:outline-none" />
          <button onClick={() => save(true)} disabled={busy} className="btn-relic !px-4 !py-2 text-[10px]">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Oznacz jako wystawioną"}</button>
        </div>
      )}
      {err && <p className="text-xs text-[#E8C547]">{err}</p>}
    </div>
  );
}

function SalesPanel() {
  const [status, setStatus] = useState("");
  const [todo, setTodo] = useState(false);
  const [withTest, setWithTest] = useState(false); // zamówienia testowe domyślnie ukryte (28.11.2026)
  const [q, setQ] = useState(() => { try { return new URLSearchParams(window.location.search).get("q") || ""; } catch { return ""; } });
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);
  const [refund, setRefund] = useState(null);
  const [manual, setManual] = useState(false);
  const [notice, setNotice] = useState("");
  const seq = useRef(0);

  const load = () => {
    const my = ++seq.current;
    setErr("");
    base44.functions.invoke("adminOrders", { action: "list", status, invoice: todo ? "todo" : "", q, include_test: withTest })
      .then((r) => { if (my === seq.current) setData(r.data); })
      .catch((e) => { if (my === seq.current) setErr(e?.response?.data?.error || "Nie udało się wczytać zamówień."); });
  };
  useEffect(() => { const t = setTimeout(load, q ? 350 : 0); return () => clearTimeout(t); }, [status, todo, q, withTest]); // eslint-disable-line react-hooks/exhaustive-deps
  // CSV dla księgowości zawsze ze WSZYSTKIMI zamówieniami (także testowymi — to też prawdziwe płatności).
  const exportAll = async () => {
    try {
      const r = await base44.functions.invoke("adminOrders", { action: "list", status, invoice: todo ? "todo" : "", q, include_test: true });
      exportCsv(r.data?.orders || []);
    } catch { setErr("Nie udało się przygotować pliku CSV."); }
  };

  const s = data?.summary || {};
  const orders = data?.orders || [];
  const patch = (id, invoice) => setData((d) => ({ ...d, orders: d.orders.map((o) => (o.id === id ? { ...o, invoice } : o)) }));
  const refundsOf = (id) => (data?.refunds || []).filter((r) => r.order_id === id);
  const afterRefund = () => { setRefund(null); load(); };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#3D3D3F]/40 border hairline">
        {[["Przychód w tym miesiącu", data ? zl(s.revenue_month) : "…"], ["Opłacone w tym miesiącu", data ? s.paid_month ?? 0 : "…"],
          ["Faktury do wystawienia", data ? s.invoices_todo ?? 0 : "…"], ["Przychód łącznie", data ? zl(s.revenue_all) : "…"]].map(([k, v]) => (
          <div key={k} className="bg-[#0A0A0B] p-5">
            <p className="technical text-[9px] text-foreground/45">{k.toUpperCase()}</p>
            <p className="font-mono text-xl sm:text-2xl gold-text mt-2 whitespace-nowrap">{v}</p>
          </div>
        ))}
      </div>

      <p className="-mt-6 text-xs text-foreground/45">Przychody i statystyki bez zamówień testowych. Faktury do wystawienia i plik CSV — ze wszystkimi.</p>

      <SalesStats />

      <BouncesBox onPick={(email) => { setStatus(""); setTodo(false); setQ(email); }} />

      <div className="space-y-3">
        <FilterChips items={FILTERS} value={status} onChange={setStatus} label="Status" />
        <Toolbar>
          <SearchField value={q} onChange={setQ} placeholder="Szukaj: e-mail, imię, numer, produkt" label="Szukaj zamówień" className="flex-1" />
          <Toggle checked={todo} onChange={setTodo}>Tylko faktury do wystawienia</Toggle>
          <Toggle checked={withTest} onChange={setWithTest} title="Twoje adresy z „+…”, kody z TEST w nazwie, produkty „test…”">Pokaż testowe</Toggle>
          <button onClick={exportAll} className="btn-ghost !px-4 !py-2.5 text-[10px]" title="Plik zawiera wszystkie zamówienia z filtra, także testowe">
            <Download className="h-4 w-4" /> CSV DLA KSIĘGOWOŚCI
          </button>
          <button onClick={() => setManual(true)} className="btn-ghost !px-4 !py-2.5 text-[10px]" title="Sprzedaż poza stroną: przelew, gotówka, BLIK">
            <Plus className="h-4 w-4" /> ZAMÓWIENIE RĘCZNE
          </button>
        </Toolbar>
      </div>

      {notice && <Notice>{notice}</Notice>}
      {err ? <Notice tone="error">{err}</Notice> : !data ? <SkeletonList rows={5} /> : orders.length === 0 ? (
        <EmptyState>Brak zamówień{status || todo || q ? " dla tego filtra" : ""}. Płatne zamówienia pojawią się tu po rozpoczęciu płatności w kasie.</EmptyState>
      ) : (
        <div className="border hairline divide-y divide-[#3D3D3F]/60">
          {orders.map((o) => {
            const isOpen = open === o.id;
            return (
              <div key={o.id}>
                <button onClick={() => setOpen(isOpen ? null : o.id)} aria-expanded={isOpen}
                  className="w-full text-left p-4 grid grid-cols-[1fr_auto] md:grid-cols-[150px_1fr_1fr_110px_140px_20px] gap-x-4 gap-y-1 items-center hover:bg-[#0F0F10]">
                  <span className="text-xs text-foreground/50 order-3 md:order-none">{when(o.created_date)}</span>
                  <span className="min-w-0">
                    <span className="block text-sm text-[#F5EFE1] truncate">{o.buyer_name || "—"}</span>
                    <span className="block text-xs text-foreground/50 truncate">{o.buyer_email}</span>
                  </span>
                  <span className="hidden md:block text-sm text-foreground/70 truncate">{(o.items || []).map((i) => i.name).join(", ")}</span>
                  <span className="font-mono text-sm gold-text md:text-right">{zl(o.total)}</span>
                  <span className={`justify-self-start md:justify-self-end technical text-[9px] border px-2 py-1 ${STATUS_CLS[o.status] || "text-[#E8C547] border-[#E8C547]/40"}`}>
                    {(STATUS_LABEL[o.status] || o.status || "").toUpperCase()}{payNote(o)}{refundLabel(o)}{o.invoice?.nip && !o.invoice.wystawiona && o.status === "COMPLETED" ? " · FV" : ""}
                  </span>
                  <ChevronDown className={`hidden md:block h-4 w-4 text-foreground/40 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div className="px-4 pb-5 grid md:grid-cols-2 gap-6">
                    <div className="space-y-2 text-sm">
                      <p className="technical text-[10px] text-foreground/45">ZAMÓWIENIE {shortNo(o.id)}</p>
                      {(o.items || []).map((i, k) => (
                        <p key={k} className="flex justify-between gap-4"><span className="text-foreground/80">{i.name} × {i.quantity}</span><span className="font-mono text-foreground/60">{zl((Number(i.unitPrice) * (Number(i.quantity) || 1)) / 100)}</span></p>
                      ))}
                      <p className="flex justify-between gap-4 border-t hairline pt-2"><span className="text-foreground/50">Razem</span><span className="font-mono gold-text">{zl(o.total)}</span></p>
                      {o.note && <p className="text-xs text-foreground/50 whitespace-pre-line pt-2">{o.note}</p>}
                      <AdminNote o={o} />
                      <p className="text-xs text-foreground/35 pt-2 break-all">Pełny numer: {o.id}{o.payu_order_id ? ` · PayU: ${o.payu_order_id}` : ""}</p>
                    </div>
                    <div className="space-y-4">
                      <FixEmailBox o={o} onDone={load} />
                      <ResumeBox o={o} onDone={load} />
                      <FakturaBlock o={o} />
                      <InvoiceBox o={o} onSaved={(inv) => patch(o.id, inv)} />
                      <RefundBox order={o} refunds={refundsOf(o.id)} onOpen={setRefund} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {refund && <RefundDialog order={refund} onClose={() => setRefund(null)} onDone={afterRefund} />}
      {manual && <ManualOrderDialog onClose={() => setManual(false)} onDone={(m) => { setManual(false); setNotice(m); load(); }} />}
    </div>
  );
}

// Zamówienia: sprzedaż (płatne) i osobno darmowe pobrania — kwoty 0 zł nie mieszają się ze sprzedażą.
export default function OrdersPanel() {
  const [view, setView] = useState(() => { try { return new URLSearchParams(window.location.search).get("widok") === "przerwane" ? "abandoned" : "sales"; } catch { return "sales"; } });
  return (
    <div className="space-y-8">
      <ViewTabs tabs={[["sales", "Sprzedaż"], ["abandoned", "Przerwane płatności"], ["free", "Darmowe pobrania"]]} value={view} onChange={setView} label="Rodzaj" />
      {view === "sales" ? <SalesPanel /> : view === "abandoned" ? <AbandonedPanel /> : <FreeDownloadsPanel />}
    </div>
  );
}
