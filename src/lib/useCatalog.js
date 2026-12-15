import { useCallback, useEffect, useState } from "react";
import usePriceRefresh from "./usePriceRefresh";
import { base44 } from "@/api/base44Client";

// Katalog produktów (shopProducts) pobierany raz na wejście — wspólny dla sekcji strony głównej
// (pierwszy krok, współpraca). Ceny zawsze z tego samego źródła co Skarbiec i kasa.
let pending = null;
let fetchedAt = 0;

export function loadCatalog() {
  if (!pending || fetchedAt && performance.now() - fetchedAt > 30000) {
    fetchedAt = 0;
    pending = base44.functions.invoke("shopProducts", {})
      .then((r) => { fetchedAt = performance.now(); return r?.data?.products || []; })
      .catch(() => { pending = null; return []; });
  }
  return pending;
}

export default function useCatalog() {
  const [products, setProducts] = useState(null);
  useEffect(() => {
    let live = true;
    loadCatalog().then((p) => { if (live) setProducts(p); });
    return () => { live = false; };
  }, []);
  const refresh = useCallback(() => { loadCatalog().then(setProducts); }, []);
  usePriceRefresh(refresh);
  const bySlug = (slug) => (products || []).find((p) => p.slug === slug) || null;
  return { products, bySlug };
}