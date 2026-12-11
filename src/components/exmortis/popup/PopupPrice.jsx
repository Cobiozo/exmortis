import React from "react";
import useCatalog from "@/lib/useCatalog";
import { isReduction, lowestPrice30, zl } from "@/lib/productPrice";

// Cena w popupie (11.12.2026) — te same zasady co w Skarbcu (ustawa o informowaniu o cenach):
// · bez kodu: przekreślenie tylko przy prawdziwej obniżce, a odniesieniem jest najniższa cena z 30 dni;
// · z kodem: cena po kodzie, cena bez kodu, najniższa cena z 30 dni przed obniżką i termin kampanii.
// Kwoty z popupu (serwer) i z katalogu — nic nie jest liczone na nowo, kasa bez zmian.
const dzien = (iso) => new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", timeZone: "Europe/Warsaw" }).format(new Date(iso));

export default function PopupPrice({ k, prod }) {
  const { products } = useCatalog();
  const item = (products || []).find((p) => String(p.id) === String(prod.id)) || null;
  const low = item ? lowestPrice30(item) : null;

  if (prod.cena_po != null) {
    return (
      <span className="flex flex-col gap-1">
        <span className="flex items-baseline gap-2.5">
          <span className="relic-heading text-[1.7rem] text-[#F1EDE3]">{zl(prod.cena_po)}</span>
          <span className="text-sm text-foreground/70">z kodem {k.kod}</span>
        </span>
        <span className="text-[12px] leading-relaxed text-foreground/65">
          Cena bez kodu: {zl(prod.cena)}
          {low != null && <> · Najniższa cena z 30 dni przed obniżką: {zl(low)}</>}
          {k.do && <> · Kod w tej kampanii do {dzien(k.do)}</>}
        </span>
      </span>
    );
  }

  const red = item && isReduction(item);
  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-baseline gap-2.5">
        <span className="relic-heading text-[1.7rem] text-[#F1EDE3]">{zl(prod.cena)}</span>
        {red && <span className="text-sm text-foreground/50 line-through">{zl(low)}</span>}
      </span>
      {red && <span className="text-[12px] text-foreground/65">Najniższa cena z 30 dni przed obniżką: {zl(low)}</span>}
    </span>
  );
}