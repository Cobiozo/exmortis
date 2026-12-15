// Jedna cena produktu dla karty, strony produktu i koszyka — liczona tak samo jak na serwerze
// (base44/shared/productPrice.ts). Promocja trwa do końca dnia promo_end_date czasu polskiego.
export const warsawToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());

export function isPromoActive(p) {
  if (p?.price_quote) return p.price_quote.phase === "reduction" || p.price_quote.phase === "launch";
  return !!(p && p.promo_end_date && p.price_start != null && String(p.promo_end_date).slice(0, 10) >= warsawToday());
}

// Przedsprzedaż z drabinką cen (serwer podaje next_price): cena rośnie według harmonogramu, więc NIE pokazujemy
// przekreślonej „ceny regularnej”, która nie była jeszcze stosowana (Omnibus, audyt 17.11.2026, X-04).
export function isPresale(p) {
  if (p?.price_quote) return p.price_quote.phase === "launch";
  return isPromoActive(p) && !!(p?.next_price && Number(p.next_price.cena) > 0);
}

export function regularPrice(p) {
  const v = p?.price_regular != null ? Number(p.price_regular) : Number(p?.price);
  return Number.isFinite(v) ? v : 0;
}

export function unitPrice(p) {
  if (p?.price_quote) return p.price_quote.cents == null ? 0 : p.price_quote.cents / 100;
  return isPromoActive(p) ? Number(p.price_start) : regularPrice(p);
}

// Historia z serwera jest jedynym źródłem ceny odniesienia.
export function lowestPrice30(p) {
  const reference = p?.omnibus_reference;
  return reference && ["30_days", "since_launch"].includes(reference.period)
    && typeof reference.price === "number" && Number.isFinite(reference.price) && reference.price > 0
    ? reference.price : null;
}

export const lowestPriceLabel = (period) => period === "since_launch"
  ? "Najniższa cena od wprowadzenia do sprzedaży"
  : "Najniższa cena z 30 dni przed obniżką";

export function isReduction(p) {
  const lowest = lowestPrice30(p);
  return isPromoActive(p) && !isPresale(p) && lowest !== null && unitPrice(p) < lowest;
}

export const showsPromo = (p) => isReduction(p);

export function cartPriceReference(product) {
  return isReduction(product) ? { ...product.omnibus_reference, end: product.price_quote ? product.price_quote.ends_on : String(product.promo_end_date).slice(0, 10) } : null;
}

export function visibleCartPriceReference(item) {
  const reference = item.omnibus_reference;
  return reference && (!reference.end || reference.end >= warsawToday()) && item.price < reference.price ? reference : null;
}

export function scheduledRegularPrice(p) {
  if (!isPromoActive(p) || isPresale(p) || !(regularPrice(p) > unitPrice(p))) return null;
  const day = new Date(`${String(p.promo_end_date).slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(day.getTime())) return null;
  day.setUTCDate(day.getUTCDate() + 1);
  return { od: day.toISOString().slice(0, 10), cena: regularPrice(p) };
}
// Drabinka cen (przedsprzedaż): serwer podaje następny próg { od: "RRRR-MM-DD", cena } → „Od 23 listopada: 77 zł”.
export function nextPriceText(p) {
  const n = p?.price_quote ? p.price_quote.next : p?.next_price || scheduledRegularPrice(p);
  if (!n || !n.od || !(Number(n.cena) > 0) || (!p?.price_quote && !isPromoActive(p))) return "";
  const d = new Date(`${String(n.od).slice(0, 10)}T12:00:00`).toLocaleDateString("pl-PL", { day: "numeric", month: "long" });
  return `Od ${d}: ${zl(n.cena)}`;
}
// Kwota po polsku: „7 999”, „3 490”, „49,90” (twarda spacja tysięcy — jeden zapis ceny w całym serwisie).
export const kwota = (n) => {
  const [i, d] = Number(n || 0).toFixed(2).split(".");
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return d === "00" ? g : `${g},${d}`;
};
export const zl = (n) => `${kwota(n)} zł`;

// Produkt płatny bez ceny (np. mentoring „po rozmowie”) — nie trafia do koszyka.
export const priceOnRequest = (p) => !p?.is_free && !(unitPrice(p) > 0);