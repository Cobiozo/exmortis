// Jedna cena produktu dla karty, strony produktu i koszyka — liczona tak samo jak na serwerze
// (base44/shared/productPrice.ts). Promocja trwa do końca dnia promo_end_date czasu polskiego.
export const warsawToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());

export function isPromoActive(p) {
  return !!(p && p.promo_end_date && p.price_start != null && String(p.promo_end_date).slice(0, 10) >= warsawToday());
}

// Przedsprzedaż z drabinką cen (serwer podaje next_price): cena rośnie według harmonogramu, więc NIE pokazujemy
// przekreślonej „ceny regularnej”, która nie była jeszcze stosowana (Omnibus, audyt 17.11.2026, X-04).
export function isPresale(p) {
  return isPromoActive(p) && !!(p?.next_price && Number(p.next_price.cena) > 0);
}

export function regularPrice(p) {
  const v = p?.price_regular != null ? Number(p.price_regular) : Number(p?.price);
  return Number.isFinite(v) ? v : 0;
}

export function unitPrice(p) {
  return isPromoActive(p) ? Number(p.price_start) : regularPrice(p);
}

// Omnibus: najniższa cena z 30 dni przed obniżką (pole omnibus_price, jeśli kiedyś powstanie; inaczej cena regularna —
// prawdziwa, dopóki w ostatnich 30 dniach przed promocją nie było innej obniżki).
export const lowestPrice30 = (p) => (p?.omnibus_price != null ? Number(p.omnibus_price) : regularPrice(p));

// Obniżka w rozumieniu ustawy o informowaniu o cenach (11.12.2026): cena promocyjna niższa od najniższej ceny
// z 30 dni przed jej wprowadzeniem (historia cen z serwera). Gdy nie jest niższa, pokazujemy zwykłą bieżącą cenę:
// bez przekreślenia, znaczka „Promocja” i terminu. Kwota w kasie bez zmian (unitPrice).
export function isReduction(p) {
  return isPromoActive(p) && !isPresale(p) && Number(p.price_start) < lowestPrice30(p);
}
// Cena w trybie promocji/przedsprzedaży (przekreślenie albo drabinka cen) — wspólne dla kart, strony produktu i znaczków.
export const showsPromo = (p) => isPresale(p) || isReduction(p);
// Drabinka cen (przedsprzedaż): serwer podaje następny próg { od: "RRRR-MM-DD", cena } → „Od 23 listopada: 77 zł”.
export function nextPriceText(p) {
  const n = p?.next_price;
  if (!n || !n.od || !(Number(n.cena) > 0) || !isPromoActive(p)) return "";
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