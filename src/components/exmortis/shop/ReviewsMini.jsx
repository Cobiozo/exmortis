import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Stars } from "./Stars";

// Skrót prawdziwych opinii (10.12.2026) przy książce i przy Rozmowie na progu na stronie głównej.
// Te same opublikowane opinie co na karcie produktu (funkcja „reviews”, tylko zweryfikowani kupujący, za zgodą autora).
// Informacja o weryfikacji i o kodzie za opinię jest obowiązkowa przy każdym miejscu, gdzie opinie są pokazane (upnpr).
const ile = (n) => (n === 1 ? "opinia" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "opinie" : "opinii");
const cache = new Map();

export default function ReviewsMini({ productId, slug, max = 2, compact = false, className = "" }) {
  const [data, setData] = useState(() => cache.get(productId) || null);
  useEffect(() => {
    if (!productId || cache.has(productId)) return;
    base44.functions.invoke("reviews", { action: "product", product_id: productId })
      .then((r) => { cache.set(productId, r.data); setData(r.data); })
      .catch(() => setData({ reviews: [], count: 0 }));
  }, [productId]);
  if (!data?.count) return null;
  const list = (data.reviews || []).slice(0, max);

  return (
    <div className={className}>
      {!compact && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-exm-muted">
          <Stars value={data.avg} className="gold-text" />
          <span className="text-exm-ivory">{Number(data.avg || 0).toFixed(1).replace(".", ",")}</span>
          <span>· {data.count} {ile(data.count)} kupujących</span>
        </p>
      )}
      <div className={`${compact ? "" : "mt-4"} grid gap-3 ${!compact && list.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {list.map((r, i) => (
          <figure key={i} className="rounded-[var(--exm-r-field)] border border-exm-line bg-exm-bg/60 p-4">
            <blockquote className="line-clamp-5 font-exm-serif text-[15px] leading-relaxed text-[#e4dccb]">„{r.body}”</blockquote>
            <figcaption className="mt-3 flex items-center gap-2 text-[13px] text-exm-muted">
              <span className="text-exm-ivory">{r.display_name}</span> <Stars value={r.rating} className="gold-text" />
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-exm-muted">
        Opinie wyłącznie od osób, które kupiły {compact ? "usługę" : "produkt"} (sprawdzamy to po zamówieniu); publikujemy pozytywne i negatywne. Autor każdej opinii otrzymuje kod rabatowy 15 zł.
        {slug ? <> <Link to={`/skarbiec/${slug}?src=home-opinie#opinie`} className="underline underline-offset-4 hover:text-exm-gold">Wszystkie opinie</Link></> : null}
      </p>
    </div>
  );
}
