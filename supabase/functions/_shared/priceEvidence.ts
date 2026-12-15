import { escStr, runSql } from "./supabase.ts";
import { moveDay, polishDay, polishMidnight, readPricePlan, validPriceDay } from "./pricePolicy.ts";
import { priceReference, unitPrice } from "./productPrice.ts";

export type PriceEvidence = { price: number; period: "30_days" | "since_launch" };
type PriceEvent = { product_id: string; observed_at: string; event_kind: string; configuration: any };
type DiscountEvent = { discount_id: string; event_kind?: string; observed_at: string; ends_at: string | null; offer: any };

export function priceAt(config: any, day: string) {
  if (config.active !== true || config.status === "wkrótce" || config.status === "ukryty") return null;
  if (config.is_free) return 0;
  const price = unitPrice({
    price: config.price_cents / 100, price_regular: config.regular_cents == null ? null : config.regular_cents / 100,
    price_start: config.start_cents == null ? null : config.start_cents / 100, promo_end_date: config.promo_end_date,
    price_steps: (config.price_steps || []).map((s) => ({ do: s.do, cena: s.cents / 100 })),
    price_policy: config.price_policy,
  }, day);
  return Number.isFinite(price) && price >= 0 ? Math.round(price * 100) : null;
}

function codeCouldApply(entry: DiscountEvent, product: any, from: number, until: number) {
  const rule = entry.offer;
  if (rule?.active !== true) return false;
  const starts = Math.max(Date.parse(entry.observed_at), validPriceDay(rule.from) ? polishMidnight(rule.from) : -Infinity);
  const ends = Math.min(entry.ends_at ? Date.parse(entry.ends_at) : Infinity,
    validPriceDay(rule.until) ? polishMidnight(moveDay(rule.until, 1)) : Infinity);
  if (!(starts < until && ends > from && starts < ends)) return false;
  const ids = Array.isArray(rule.products) ? rule.products.map(String) : [];
  const excluded = Array.isArray(rule.excluded) ? rule.excluded.map(String) : [];
  const types = Array.isArray(rule.types) ? rule.types.map(String) : [];
  const id = String(product.id);
  return !excluded.includes(id) && (!ids.length || ids.includes(id))
    && (!types.length || types.includes(product.product_type))
    && (product.product_type !== "usluga" || ids.includes(id))
    && product.product_type !== "karta" && product.bez_kodow !== true;
}

export function evidenceAt(product: any, day: string, events: PriceEvent[], codes: DiscountEvent[], excludeCodeId = ""): PriceEvidence | null {
  if (!validPriceDay(day)) return null;
  const until = polishMidnight(day);
  const windowFrom = polishMidnight(moveDay(day, -30));
  const history = events.filter((event) => Date.parse(event.observed_at) < until);
  const first = history[0];
  if (!first) return null;
  const firstAt = Date.parse(first.observed_at);
  if (firstAt > windowFrom && first.event_kind !== "created") return null;
  const from = Math.max(windowFrom, firstAt);
  // Zależności koszykowe i łączenie ofert wymagają potwierdzenia przez administratora.
  if (codes.some((code) => code.discount_id !== excludeCodeId && codeCouldApply(code, product, from, until))) return null;

  const values: number[] = [];
  let startedBeforeWindow = false;
  for (const [i, event] of history.entries()) {
    const start = Date.parse(event.observed_at);
    const end = history[i + 1] ? Date.parse(history[i + 1].observed_at) : until;
    const cfg = event.configuration;
    if (start < windowFrom && priceAt(cfg, polishDay(new Date(start))) != null) startedBeforeWindow = true;
    if (end <= from || start >= until || end <= start) continue;
    const left = Math.max(start, from);
    const right = Math.min(end, until);
    for (let d = polishDay(new Date(left)); polishMidnight(d) < right; d = moveDay(d, 1)) {
      const price = priceAt(cfg, d);
      if (price != null) values.push(price);
    }
  }
  if (!values.length) return null;
  return { price: Math.min(...values) / 100, period: first.event_kind === "created" && !startedBeforeWindow ? "since_launch" : "30_days" };
}

export async function priceEvidenceData(base44: unknown, ids: string[]) {
  const result = { events: new Map<string, PriceEvent[]>(), codes: [] as DiscountEvent[], available: false };
  if (!ids.length) return result;
  try {
    const [events, codes] = await Promise.all([
      runSql(base44, `SELECT product_id, observed_at, event_kind, configuration FROM public.product_price_events
        WHERE product_id IN (${ids.map(escStr).join(",")}) ORDER BY observed_at, seq`, true),
      runSql(base44, `SELECT discount_id, event_kind, observed_at, lead(observed_at) OVER (PARTITION BY discount_id ORDER BY observed_at, seq) AS ends_at,
        offer FROM public.public_discount_events`, true),
    ]);
    for (const event of events) {
      if (!result.events.has(event.product_id)) result.events.set(event.product_id, []);
      result.events.get(event.product_id)!.push(event);
    }
    result.codes = codes;
    result.available = true;
  } catch { /* Bez dostępu do danych nie potwierdzamy ceny odniesienia. */ }
  return result;
}

export function legacyCodeRisk(product: any, fromDay: string, untilDay: string, codes: DiscountEvent[]) {
  return codes.some((code) => {
    const rule = code.offer;
    // Podczas pierwszej obserwacji kod mógł już działać przed migracją.
    const observed = { ...code, observed_at: validPriceDay(rule?.from) ? rule.from + "T00:00:00Z" : "2000-01-01T00:00:00Z" };
    return codeCouldApply(observed, product, polishMidnight(fromDay), polishMidnight(untilDay));
  });
}

export function discountEvidence(product: any, record: any, data: Awaited<ReturnType<typeof priceEvidenceData>>) {
  if (!data.available || !record?.id) return null;
  const observed = data.codes.filter((event) => event.discount_id === String(record.id)).at(-1);
  if (!observed || observed.offer?.active !== true) return null;
  const created = polishDay(new Date(observed.observed_at));
  const asked = validPriceDay(record.od) ? record.od : created;
  if (observed.event_kind === "observed" && (!validPriceDay(record.od) || asked <= created)) return null;
  const start = asked > created ? asked : created;
  return evidenceAt(product, start, data.events.get(String(product.id)) || [], data.codes, String(record.id));
}

export function offerReference(product: any, days: { day: string; price: number }[], data: Awaited<ReturnType<typeof priceEvidenceData>>, today: string) {
  if (!data.available || product.price_quote?.phase !== "reduction" || product.price_quote.cents == null) return null;
  const plan = readPricePlan(product.price_policy);
  const start = plan?.kind === "reduction" && plan.from <= today ? plan.from : product.promo_started_on;
  const events = data.events.get(String(product.id)) || [];
  const exact = start ? evidenceAt(product, start, events, data.codes) : null;
  if (exact) return product.price_quote.cents < Math.round(exact.price * 100) ? exact : null;
  const to = start || today;
  if (legacyCodeRisk(product, moveDay(to, -30), to, data.codes)) return null;
  const legacyAnchor = plan?.kind === "reduction" && start ? {
    ...product, price_start: product.price_quote.cents / 100, promo_started_on: start,
  } : product;
  const legacy = priceReference(days, legacyAnchor, today);
  return legacy && product.price_quote.cents < Math.round(legacy.price * 100) ? legacy : null;
}
