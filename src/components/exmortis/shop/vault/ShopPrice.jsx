import React from "react";
import { cn } from "@/lib/utils";
import { isReduction, isPresale, priceOnRequest, unitPrice, lowestPrice30, lowestPriceLabel, nextPriceText, zl, kwota } from "@/lib/productPrice";

// Cena produktu w Skarbcu — jedno miejsce dla kart, wyróżnienia i strony produktu.
// Promocja zawsze z najniższą ceną z 30 dni przed obniżką; ceny wyłącznie z danych produktu.
// Użycie: <ShopPrice p={product} />  ·  <ShopPrice p={product} size="large" showEnd />
const endDate = (day) =>
  new Date(`${String(day).slice(0, 10)}T12:00:00`).toLocaleDateString("pl-PL", { day: "numeric", month: "long" });

export default function ShopPrice({ p, size = "card", showEnd = false, className = "" }) {
  if (!p || p.status === "wkrótce") return null;
  const big = size === "large";
  const value = big ? "font-exm-serif text-3xl text-exm-gold" : "text-lg text-exm-gold";

  if (p.is_free) {
    return <span className={cn(big ? "font-exm-serif text-2xl text-exm-ivory" : "text-[15px] text-exm-ivory", className)}>Bezpłatnie</span>;
  }

  // Karta podarunkowa: kwoty do wyboru z danych produktu.
  const amounts = Array.isArray(p.price_options)
    ? [...new Set(p.price_options.map(Number).filter((n) => n > 0))].sort((a, b) => a - b)
    : [];
  if (p.product_type === "karta" && amounts.length > 1) {
    return (
      <span className={cn(big ? "font-exm-serif text-2xl text-exm-gold" : "text-[15px] text-exm-ivory", className)}>
        {amounts.map(kwota).join(" · ")} zł
      </span>
    );
  }

  const reduction = isReduction(p);
  const next = nextPriceText(p);
  const end = p.price_quote ? p.price_quote.ends_on : p.promo_end_date;
  if (reduction || next || (isPresale(p) && end)) {
    return (
      <span className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1", className)}>
        <span className={value}>{zl(unitPrice(p))}</span>
        {end && (showEnd || isPresale(p)) && (reduction || isPresale(p)) && (
          <span className="technical text-[10px] text-exm-muted">{isPresale(p) ? "Cena premierowa do " : "Cena obowiązuje do "}{endDate(end)}</span>
        )}
        {reduction && <span className="basis-full text-[12px] text-exm-muted">
          {lowestPriceLabel(p.omnibus_reference.period)} <s>{zl(lowestPrice30(p))}</s>
        </span>}
        {next && <span className="basis-full text-[12px] text-exm-muted">{next}</span>}
      </span>
    );
  }

  if (priceOnRequest(p)) {
    return <span className={cn("technical text-[11px] text-exm-muted", className)}>Po rozmowie</span>;
  }

  const regular = unitPrice(p);
  // Pakiet: pod ceną „Osobno X zł · taniej o Y zł (Z%)” — porównanie z sumą cen produktów, bez przekreślenia (26.11.2026).
  const b = p.product_type === "pakiet" ? p.bundle : null;
  if (regular > 0 && b && Number(b.save) > 0 && Number(b.separately) > 0) {
    return (
      <span className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1", className)}>
        <span className={value}>{zl(regular)}</span>
        <span className="basis-full text-[12px] text-exm-muted">
          Osobno {zl(b.separately)} · <span className="text-exm-gold">taniej o {zl(b.save)} ({Math.round((Number(b.save) / Number(b.separately)) * 100)}%)</span>
        </span>
      </span>
    );
  }
  return regular > 0 ? <span className={cn(value, className)}>{zl(regular)}</span> : null;
}