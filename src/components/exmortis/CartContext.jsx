import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { unitPrice, priceOnRequest, cartPriceReference } from "@/lib/productPrice";
import { track } from "@/lib/track";
import { FUNNEL } from "@/lib/funnelEvents";

const MAX_QTY = 20; // tyle przyjmuje kasa na serwerze

const CartContext = createContext(null);

const STORAGE_KEY = "exmortis_cart";

// Karta podarunkowa: kwoty do wyboru (price_options) albo zwykła cena; każda karta to osobna pozycja (inne imię i słowa).
export const cardAmounts = (p) => {
  const o = Array.isArray(p?.price_options) ? p.price_options.map(Number).filter((n) => n > 0) : [];
  return o.length ? [...new Set(o)].sort((a, b) => a - b) : [unitPrice(p)].filter((n) => n > 0);
};
export const lineKey = (i) => i.key || i.id;

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      // Starsze koszyki: osobisty PDF zawsze w 1 sztuce.
      return Array.isArray(list) ? list.map((i) => ((i?.product_type === "pdf" || i?.product_type === "pakiet") && i.qty > 1 ? { ...i, qty: 1 } : i)) : [];
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* ignore */
    }
  }, [items]);

  // Osobisty PDF (znak wodny z adresem kupującego) — zawsze 1 sztuka; prezent: karta podarunkowa (audyt 17.11.2026, X-34).
  // Pakiet też w 1 sztuce (dostęp do produktów, nie egzemplarze) — kasa przyjmuje pakiet tylko pojedynczo.
  const maxQty = (t) => (t === "pdf" || t === "pakiet" ? 1 : MAX_QTY);

  const addItem = useCallback((product, qty = 1, gift = null) => {
    if (product.seats && product.seats.left <= 0) return; // limit miejsc wykorzystany (kasa i tak by odrzuciła)
    track(FUNNEL.addToCart, { slug: product.slug });
    if (product.product_type === "karta" && gift) {
      const amount = Number(gift.amount);
      setItems((prev) => [...prev, {
        key: `${product.id}:${amount}:${Date.now().toString(36)}`,
        id: product.id, name: product.name, price: amount, image_url: product.image_url, slug: product.slug,
        product_type: product.product_type, qty: 1,
        gift: { amount, to_name: String(gift.to_name || "").slice(0, 60), message: String(gift.message || "").slice(0, 200) },
      }]);
      setOpen(true);
      return;
    }
    setItems((prev) => {
      const existing = prev.find((i) => !i.key && i.id === product.id);
      if (existing) {
        return prev.map((i) =>
          !i.key && i.id === product.id ? { ...i, price: unitPrice(product), omnibus_reference: cartPriceReference(product), qty: Math.min(maxQty(i.product_type), i.qty + qty) } : i
        );
      }
      return [
        ...prev,
        {
          id: product.id,
          name: product.name,
          price: unitPrice(product),
          omnibus_reference: cartPriceReference(product),
          image_url: product.image_url,
          slug: product.slug,
          product_type: product.product_type,
          access_months: product.access_months,
          ...(product.product_type === "pakiet" && product.bundle?.items ? { bundle_ids: product.bundle.items.map((c) => String(c.id)) } : {}),
          qty: Math.min(maxQty(product.product_type), qty),
        },
      ];
    });
    setOpen(true);
  }, []);

  // Bilety na wydarzenie: jedna pozycja na zakup (liczba = liczba osób; każda osoba ma imię i nazwisko na bilecie).
  const addTickets = useCallback((ev, holders) => {
    const list = (holders || []).map((h) => String(h || "").trim().slice(0, 80)).filter(Boolean).slice(0, 10);
    if (!list.length) return;
    setItems((prev) => [...prev.filter((i) => !(i.kind === "bilet" && i.id === ev.id)), {
      key: `bilet:${ev.id}`, kind: "bilet", id: ev.id, slug: ev.slug, name: `Bilet — ${ev.title}`, price: Number(ev.price) || 0,
      image_url: ev.cover_image || null, start_datetime: ev.start_datetime || null, qty: list.length, holders: list,
    }]);
  }, []);

  // Pozycje rozpoznawane po kluczu (karty podarunkowe) albo po id produktu.
  const removeItem = useCallback((k) => {
    setItems((prev) => prev.filter((i) => lineKey(i) !== k));
  }, []);

  const updateQty = useCallback((k, qty) => {
    if (qty < 1) return;
    if (String(k).startsWith("bilet:")) return; // liczba biletów = liczba osób z imionami (zmiana na stronie wydarzenia)
    setItems((prev) => prev.map((i) => (lineKey(i) === k ? { ...i, qty: Math.min(maxQty(i.product_type), qty) } : i)));
  }, []);

  // Aktualne ceny i dostępność z serwera (np. koniec promocji, produkt wycofany) — zwraca true, gdy coś się zmieniło.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const refresh = useCallback((products) => {
    const byId = new Map((products || []).map((p) => [String(p.id), p]));
    let changed = false;
    let referenceChanged = false;
    const next = [];
    for (const i of itemsRef.current) {
      // Bilety sprawdza kasa na serwerze (cena, miejsca, termin sprzedaży) — tu tylko usuwamy te po wydarzeniu.
      if (i.kind === "bilet") {
        if (i.start_datetime && Date.parse(i.start_datetime) < Date.now()) { changed = true; continue; }
        next.push(i); continue;
      }
      const p = byId.get(String(i.id));
      if (!p || p.status === "wkrótce" || p.status === "ukryty" || p.is_free || (priceOnRequest(p) && !i.gift)) { changed = true; continue; }
      if (i.gift) {
        // Karta: kwota musi nadal być w ofercie — inaczej pozycja znika (serwer i tak by ją odrzucił).
        if (p.product_type !== "karta" || !cardAmounts(p).includes(Number(i.gift.amount))) { changed = true; continue; }
        if (p.name !== i.name) changed = true;
        next.push({ ...i, name: p.name, image_url: p.image_url, price: Number(i.gift.amount) });
        continue;
      }
      const price = unitPrice(p);
      if (price !== i.price || p.name !== i.name) changed = true;
      const reference = cartPriceReference(p);
      const old = i.omnibus_reference;
      if (reference?.price !== old?.price || reference?.period !== old?.period || reference?.end !== old?.end) referenceChanged = true;
      next.push({ ...i, price, omnibus_reference: reference, name: p.name, image_url: p.image_url, product_type: p.product_type, access_months: p.access_months,
        ...(p.product_type === "pakiet" && p.bundle?.items ? { bundle_ids: p.bundle.items.map((c) => String(c.id)) } : {}) });
    }
    if (changed || referenceChanged) setItems(next);
    return changed;
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const count = items.reduce((s, i) => s + i.qty, 0);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);

  return (
    <CartContext.Provider
      value={{ items, addItem, addTickets, removeItem, updateQty, refresh, clear, count, total, open, setOpen }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}