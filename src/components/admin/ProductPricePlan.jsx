import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import ShopPrice from "@/components/exmortis/shop/vault/ShopPrice";
import { warsawToday, zl } from "@/lib/productPrice";

const labels = {
  launch: "Cena premierowa",
  reduction: "Obniżka",
  increase: "Zaplanowana podwyżka",
};
const initial = () => ({ kind: "reduction", from: warsawToday(), through: null, cents: null, after_cents: null });
const parseCents = (input) => /^\d+(?:[.,]\d{0,2})?$/.test(input) ? Math.round(Number(input.replace(",", ".")) * 100) : null;

export default function ProductPricePlan({ form, productId, onChange, inputCls, labelCls }) {
  const plan = form.price_policy;
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { setPreview(null); setError(""); }, [plan, form.price_start, form.price_regular, form.price, form.promo_end_date, form.price_steps, form.is_free]);
  const set = (key, value) => onChange({ ...plan, [key]: value });
  const switchKind = (kind) => onChange({ ...initial(), kind, from: plan.from, cents: plan.cents });

  const showPreview = async () => {
    setBusy(true); setError("");
    try {
      const result = await base44.functions.invoke("adminProducts", { action: "price_preview", product: {
        id: productId, name: form.name, product_type: form.product_type, is_free: form.is_free,
        price: Number(form.price), price_regular: form.price_regular === "" ? null : Number(form.price_regular),
        price_start: form.price_start === "" ? null : Number(form.price_start),
        promo_end_date: form.promo_end_date, price_steps: form.price_steps, price_policy: plan,
      } });
      setPreview(result.data);
    } catch (e) { setError(e?.response?.data?.error || "Podgląd cen jest chwilowo niedostępny."); }
    finally { setBusy(false); }
  };

  return (
    <div className="mb-6 space-y-4 rounded-lg border hairline p-4">
      <h4 className="text-sm font-medium">Plan cenowy</h4>
      {!plan ? (
        <button type="button" className="btn-ghost !px-4 !py-2" onClick={() => onChange(initial())}>Zaplanuj zmianę ceny</button>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label>
              <span className={labelCls}>Rodzaj zmiany</span>
              <select className={`${inputCls} bg-[#0A0A0A]`} value={plan.kind} onChange={(e) => switchKind(e.target.value)}>
                {Object.entries(labels).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Obowiązuje od</span>
              <input type="date" className={inputCls} value={plan.from} onChange={(e) => set("from", e.target.value)} />
            </label>
            <label>
              <span className={labelCls}>Nowa cena (zł)</span>
              <input inputMode="decimal" type="number" min="0.01" step="0.01" className={inputCls}
                value={plan.cents == null ? "" : plan.cents / 100} onChange={(e) => set("cents", parseCents(e.target.value))} />
            </label>
            {plan.kind !== "increase" && (
              <>
                <label>
                  <span className={labelCls}>{plan.kind === "launch" ? "Cena premierowa do" : "Obniżka do (opcjonalnie)"}</span>
                  <input type="date" className={inputCls} value={plan.through || ""} onChange={(e) => onChange({
                    ...plan, through: e.target.value || null, after_cents: e.target.value ? plan.after_cents : null,
                  })} />
                </label>
                {plan.through && <label>
                  <span className={labelCls}>Cena po zakończeniu (zł)</span>
                  <input inputMode="decimal" type="number" min="0.01" step="0.01" className={inputCls}
                    placeholder={plan.kind === "reduction" ? "Cena regularna" : undefined}
                    value={plan.after_cents == null ? "" : plan.after_cents / 100} onChange={(e) => set("after_cents", parseCents(e.target.value))} />
                </label>}
              </>
            )}
          </div>
          <p className="text-xs text-foreground/60">Daty odnoszą się do czasu w Polsce. Zmiany zaczynają obowiązywać o północy.</p>
          <button type="button" className="text-sm underline underline-offset-4" onClick={() => onChange(null)}>
            {plan.from > warsawToday() ? "Anuluj zaplanowaną zmianę" : "Usuń plan z formularza"}
          </button>
        </>
      )}
      <div>
        <button type="button" disabled={busy} className="btn-ghost !px-4 !py-2" onClick={showPreview}>{busy ? "Sprawdzam…" : "Podgląd ceny i historia"}</button>
      </div>
      {error && <p role="alert" className="text-sm text-exm-gold">{error}</p>}
      {preview && (
        <div className="space-y-3 rounded-md border hairline p-4">
          <h5 className="text-lg">{form.name || "Podgląd karty produktu"}</h5>
          <ShopPrice p={{ ...form, status: "dostępny", price_quote: preview.price_quote, omnibus_reference: preview.omnibus_reference }} showEnd />
          {preview.review && <p className="text-sm text-exm-gold">Cena odniesienia wymaga weryfikacji. Karta pokaże kwotę sprzedaży bez oznaczenia obniżki.</p>}
          <h5 className="text-sm font-medium">Zarejestrowane zmiany oferty</h5>
          {preview.history.length ? <ul className="divide-y divide-white/10">
            {preview.history.map((entry, i) => <li key={entry.observed_at + i} className="py-2 text-sm text-foreground/70">
              {new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(new Date(entry.observed_at))}
              {" · "}{entry.event_kind === "observed" ? "Stan zaobserwowany" : entry.event_kind === "created" ? "Utworzenie" : "Zmiana"}
              {entry.effective_cents != null && <> · {zl(entry.effective_cents / 100)}</>}
            </li>)}
          </ul> : <p className="text-sm text-foreground/65">Brak zapisów w nowej historii.</p>}
        </div>
      )}
    </div>
  );
}
