import { runSql, escStr } from "./supabase.ts";
import { excludedIds } from "./reviewCode.ts";

// Kod w liście „Tydzień po wieczorze” (decyzja właściciela 29.11.2026): osobisty, jednorazowy kod 15 zł, ważny 7 dni,
// od 49 zł, na materiały — bez programu POWRÓT i Rozmowy na progu (jak kod za opinię), bez kart podarunkowych.
// Tylko dla osób, które jeszcze nic nie kupiły (opłacone zamówienie > 0 zł, bez testów). Jeden kod na zapis na spotkanie;
// ponowna próba wysyłki listu dostaje ten sam kod (znacznik „spotkanie_reg”).
export const MEETING_CODE = { value: 15, min: 49, days: 7 };
export const MEETING_CODE_TEXT = "Po spotkaniu: 15 zł rabatu na materiały (zamówienie od 49 zł, bez programu POWRÓT i Rozmowy na progu)";

const warsawDate = (ms: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date(ms));
export const plDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "long", timeZone: "Europe/Warsaw" });

function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return "WIECZOR-" + [...b].map((x) => abc[x % abc.length]).join("");
}

// Zwraca { code, until } albo null (osoba już kupowała).
export async function issueMeetingCode(base44, rawEmail: string, regId: string) {
  const email = String(rawEmail || "").trim().toLowerCase();
  const reg = String(regId || "");
  if (!email || !reg) return null;
  const E = base44.asServiceRole.entities.DiscountCode;
  const has = await E.filter({ spotkanie_reg: reg }, "-created_date", 1);
  if (has?.length) return { code: String(has[0].code), until: String(has[0].valid_until) };
  const [b] = await runSql(base44, `SELECT EXISTS (SELECT 1 FROM public.orders o WHERE lower(o.buyer_email) = ${escStr(email)}
    AND o.status = 'COMPLETED' AND COALESCE(o.total, 0) > 0 AND NOT public.exm_test_order(o)) AS bought`, true);
  if (b?.bought) return null;
  const bez_ids = await excludedIds(base44);
  if (bez_ids.length < 3) throw new Error("kod po spotkaniu: nie znaleziono produktów do wyłączenia");
  const until = warsawDate(Date.now() + MEETING_CODE.days * 86400000);
  const code = newCode();
  await E.create({
    code, kind: "kwota", value: MEETING_CODE.value, min_zl: MEETING_CODE.min, valid_until: until, max_uses: 1, uses: 0, active: true,
    email, spotkanie_reg: reg, bez_ids, w_powiadomieniach: false, opis: MEETING_CODE_TEXT,
  });
  return { code, until };
}
