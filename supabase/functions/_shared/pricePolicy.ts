export type PricePlan = {
  kind: "launch" | "reduction" | "increase";
  from: string;
  through: string | null;
  cents: number;
  after_cents: number | null;
};

const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" });
export const polishDay = (instant = new Date()) => formatter.format(instant);

export function moveDay(day: string, delta: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function validPriceDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Polska północ wypada o 22:00 albo 23:00 UTC poprzedniego dnia.
export function polishMidnight(day: string): number {
  const utc = Date.parse(day + "T00:00:00Z");
  return [2, 1].map((hours) => utc - hours * 3600000).find((stamp) => polishDay(new Date(stamp)) === day) ?? utc;
}

export const priceCents = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 100000000;

export function readPricePlan(value: unknown): PricePlan | null {
  if (!value || typeof value !== "object") return null;
  const plan = value as PricePlan;
  if (!["launch", "reduction", "increase"].includes(plan.kind) || !validPriceDay(plan.from) || !priceCents(plan.cents)) return null;
  if (plan.through != null && (!validPriceDay(plan.through) || plan.through < plan.from)) return null;
  if (plan.after_cents != null && (!priceCents(plan.after_cents) || plan.after_cents <= plan.cents)) return null;
  if (plan.kind === "increase" && (plan.through != null || plan.after_cents != null)) return null;
  if (plan.kind === "launch" && (!plan.through || !plan.after_cents)) return null;
  if (!plan.through && plan.after_cents != null) return null;
  return { kind: plan.kind, from: plan.from, through: plan.through ?? null, cents: plan.cents, after_cents: plan.after_cents ?? null };
}

export function plannedPrice(plan: PricePlan | null, baseCents: number, today: string) {
  if (!plan || today < plan.from) {
    return { cents: baseCents, phase: "regular", end: null, next: plan?.kind === "increase" && plan.cents > baseCents ? { od: plan.from, cena: plan.cents / 100 } : null };
  }
  if (plan.through && plan.through < today) {
    return { cents: plan.after_cents ?? baseCents, phase: "regular", end: null, next: null };
  }
  const after = plan.after_cents ?? baseCents;
  return {
    cents: plan.cents,
    phase: plan.kind === "increase" ? "regular" : plan.kind,
    end: plan.through,
    next: plan.through && after > plan.cents ? { od: moveDay(plan.through, 1), cena: after / 100 } : null,
  };
}

export function isIndividualDiscount(record: any) {
  return !!(String(record?.email || "").trim() || record?.emails?.some?.((email: unknown) => typeof email === "string" && email.trim()));
}

export function isGiftTender(record: any) {
  return String(record?.opis || "").startsWith("Karta podarunkowa");
}
