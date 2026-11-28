import React, { useEffect, useMemo, useState } from "react";
import { X, Loader2, Plus, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { isTestProduct } from "@/components/admin/ui/testProducts";
import { unitPrice } from "@/lib/productPrice";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { Notice } from "@/components/admin/ui/kit";

// Zamówienie ręczne (28.11.2026): sprzedaż poza stroną. Po zapisie zamówienie jest opłacone i realizowane
// jak ze sklepu: dostęp, mail do klienta z materiałami, faktura automatycznie (o ile włączona) albo bez faktury.
const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
const lbl = "technical text-[10px] text-foreground/50 block mb-1.5";
const zl = (n) => `${Number(n || 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const METHODS = [["przelew", "Przelew"], ["gotowka", "Gotówka"], ["blik", "BLIK"], ["inne", "Inna forma"]];

export default function ManualOrderDialog({ onClose, onDone }) {
  const [products, setProducts] = useState(null);
  const [f, setF] = useState({ email: "", name: "", method: "przelew", note: "", invoiceMode: "auto" });
  const [inv, setInv] = useState({ company: "", nip: "", address: "", post_code: "", city: "" });
  const [lines, setLines] = useState([]);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    base44.functions.invoke("adminProducts", { action: "list" })
      .then((r) => setProducts((r.data.products || []).filter((p) => !p.archiwum && p.product_type !== "karta" && !isTestProduct(p))))
      .catch(() => setProducts([]));
  }, []);
  const byId = useMemo(() => new Map((products || []).map((p) => [String(p.id), p])), [products]);
  const add = () => {
    const p = byId.get(pick);
    if (!p || lines.some((l) => l.id === pick)) return;
    setLines((l) => [...l, { id: pick, name: p.name, price: String(p.is_free ? 0 : unitPrice(p)).replace(".", ","), qty: 1 }]);
    setPick("");
  };
  const total = lines.reduce((s, l) => s + (Number(String(l.price).replace(",", ".")) || 0) * (Number(l.qty) || 1), 0);

  const save = async () => {
    setErr("");
    if (!f.email.trim()) return setErr("Podaj e-mail kupującego.");
    if (!lines.length) return setErr("Dodaj co najmniej jeden produkt.");
    if (!(total > 0)) return setErr("Kwota musi być większa od zera. Darmowy dostęp nadasz w karcie klienta.");
    const invoiceTxt = f.invoiceMode === "firma" ? "faktura na firmę" : f.invoiceMode === "brak" ? "bez faktury" : "faktura według ustawień (automatycznie)";
    if (!(await confirmDialog(`Dodać opłacone zamówienie na ${zl(total)} dla ${f.email.trim()}? Klient od razu dostanie dostęp i maila z materiałami; ${invoiceTxt}.`, "Dodaj zamówienie"))) return;
    setBusy(true);
    try {
      const r = await base44.functions.invoke("adminOrders", {
        action: "manual_create", email: f.email.trim(), name: f.name.trim(), method: f.method, note: f.note,
        items: lines.map((l) => ({ id: l.id, price: l.price, qty: l.qty })),
        invoice: f.invoiceMode === "firma" ? { want: true, ...inv } : null, no_invoice: f.invoiceMode === "brak",
      });
      onDone?.(r.data.fulfilled ? `Zamówienie dodane (${zl(r.data.total)}): dostęp nadany, mail wysłany.` : `Zamówienie dodane, ale realizacja się nie udała: ${r.data.error}. Użyj „Wznów realizację” w zamówieniu.`);
    } catch (e) { setErr(e?.response?.data?.error || "Nie udało się dodać zamówienia."); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Zamówienie ręczne">
      <div className="absolute inset-0 bg-[#0A0A0B]/85" onClick={busy ? undefined : onClose} />
      <div className="relative w-full max-w-2xl border border-[#C9A24A]/30 bg-[#0D0D0E] p-6 md:p-8 my-8 space-y-5">
        <button onClick={onClose} disabled={busy} className="absolute top-4 right-4 text-foreground/40 hover:text-foreground" aria-label="Zamknij"><X className="h-4 w-4" /></button>
        <div>
          <p className="technical text-[9px] gold-text mb-2">ZAMÓWIENIE RĘCZNE</p>
          <p className="text-sm text-foreground/60">Sprzedaż poza stroną, np. przelew albo płatność na spotkaniu. Zamówienie trafi do listy i statystyk jak każde inne.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label><span className={lbl}>E-MAIL KUPUJĄCEGO</span><input type="email" value={f.email} onChange={set("email")} className={inp} /></label>
          <label><span className={lbl}>IMIĘ I NAZWISKO</span><input value={f.name} onChange={set("name")} className={inp} /></label>
        </div>
        <div>
          <span className={lbl}>PRODUKTY</span>
          <div className="flex gap-2">
            <select value={pick} onChange={(e) => setPick(e.target.value)} className={inp} aria-label="Wybierz produkt">
              <option value="">{products === null ? "Wczytuję…" : "Wybierz produkt…"}</option>
              {(products || []).map((p) => <option key={p.id} value={String(p.id)}>{p.name}{p.active === false ? " (ukryty)" : ""}</option>)}
            </select>
            <button type="button" onClick={add} disabled={!pick} className="btn-ghost !px-3 !py-2 text-[10px] disabled:opacity-40"><Plus className="h-4 w-4" /> Dodaj</button>
          </div>
          {lines.length > 0 && (
            <div className="border hairline mt-3 divide-y divide-[#3D3D3F]/50">
              {lines.map((l, i) => (
                <div key={l.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className="flex-1 min-w-[160px] text-sm">{l.name}</span>
                  <label className="flex items-center gap-1.5 text-xs text-foreground/55">szt.
                    <input type="number" min="1" max="20" value={l.qty} onChange={(e) => setLines((x) => x.map((y, j) => (j === i ? { ...y, qty: e.target.value } : y)))} className={`${inp} w-16 font-mono`} /></label>
                  <label className="flex items-center gap-1.5 text-xs text-foreground/55">cena zł
                    <input value={l.price} onChange={(e) => setLines((x) => x.map((y, j) => (j === i ? { ...y, price: e.target.value } : y)))} className={`${inp} w-24 font-mono`} /></label>
                  <button type="button" onClick={() => setLines((x) => x.filter((_, j) => j !== i))} className="text-foreground/40 hover:blood-text p-1" aria-label="Usuń pozycję"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              <p className="flex justify-between p-3 text-sm"><span className="text-foreground/55">Razem</span><span className="font-mono gold-text">{zl(total)}</span></p>
            </div>
          )}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label><span className={lbl}>FORMA PŁATNOŚCI</span>
            <select value={f.method} onChange={set("method")} className={inp}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label><span className={lbl}>FAKTURA</span>
            <select value={f.invoiceMode} onChange={set("invoiceMode")} className={inp}>
              <option value="auto">Jak w sklepie (automatycznie, według ustawień)</option>
              <option value="firma">Faktura na firmę (podaj dane)</option>
              <option value="brak">Bez faktury</option>
            </select></label>
        </div>
        {f.invoiceMode === "firma" && (
          <div className="grid sm:grid-cols-2 gap-3">
            {[["company", "NAZWA FIRMY"], ["nip", "NIP"], ["address", "ULICA I NUMER"], ["post_code", "KOD POCZTOWY"], ["city", "MIEJSCOWOŚĆ"]].map(([k, l]) => (
              <label key={k}><span className={lbl}>{l}</span><input value={inv[k]} onChange={(e) => setInv((x) => ({ ...x, [k]: e.target.value }))} className={inp} /></label>
            ))}
          </div>
        )}
        <label className="block"><span className={lbl}>NOTATKA WEWNĘTRZNA (OPCJONALNIE)</span><textarea value={f.note} onChange={set("note")} rows={2} className={inp} /></label>
        {err && <Notice tone="error">{err}</Notice>}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={save} disabled={busy} className="btn-relic !px-5 !py-3 disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Dodaj zamówienie"}</button>
          <button type="button" onClick={onClose} disabled={busy} className="btn-ghost !px-5 !py-3">Anuluj</button>
        </div>
      </div>
    </div>
  );
}
