import { getSetting, APP_URL, loadAppUrl } from "./settings.ts";
import { sendMail } from "./smtp.ts";
import { emailButton } from "./emailLayout.ts";
import { runSql } from "./supabase.ts";

// Kod za opinię (decyzja właściciela 29.11.2026): każda opinia wystawiona z opłaconego zamówienia daje jednorazowy kod 15 zł,
// niezależnie od oceny (nagroda nie może zależeć od treści opinii). Jeden kod na zamówienie — przy kilku produktach
// z jednego zamówienia kod przychodzi po pierwszej opinii. Kod przypisany do adresu e-mail, ważny 90 dni, od 49 zł
// (wspólny próg wszystkich kodów). Obejmuje wszystkie produkty oprócz programu POWRÓT (mentoring i w kręgu)
// i Rozmowy na progu; jak każdy kod — bez kart podarunkowych i pakietów „bez kodów”.
// Wyłącznik: app_settings „opinia_kod” { wlaczony: false }.
export const REVIEW_CODE = { value: 15, min: 49, days: 90 };
export const REVIEW_CODE_TEXT = "Za opinię: 15 zł rabatu (zamówienie od 49 zł, bez programu POWRÓT i Rozmowy na progu)";

const warsawDate = (ms: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date(ms));
const plDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Warsaw" });
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const P = (t) => `<p style="margin:0 0 18px;">${t}</p>`;

function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bez 0/O i 1/I
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return "OPINIA-" + [...b].map((x) => abc[x % abc.length]).join("");
}

export async function reviewCodeEnabled(base44) {
  const s = await getSetting(base44, "opinia_kod").catch(() => null);
  return s?.wlaczony !== false;
}

// Produkty wyłączone: program POWRÓT (oba warianty) i Rozmowa na progu — po nazwie, w chwili wydania kodu.
export async function excludedIds(base44) {
  const rows = await runSql(base44, `SELECT id::text AS id FROM public.products
    WHERE name ~* '^\\s*POWR[ÓO]T' OR name ~* '^\\s*Rozmowa na progu'`, true);
  return (rows || []).map((r) => String(r.id));
}

// Wywołanie: reviews „save” — po zapisaniu opinii. Zwraca kod albo null (wyłączone, kod za to zamówienie już był, błąd).
export async function issueReviewCode(base44, rawEmail: string, orderId: string, productName: string) {
  const email = String(rawEmail || "").trim().toLowerCase();
  const order = String(orderId || "");
  if (!email || !order || !(await reviewCodeEnabled(base44))) return null;
  const E = base44.asServiceRole.entities.DiscountCode;
  const has = await E.filter({ opinia_order: order }, "-created_date", 1).catch(() => null);
  if (!has || has.length) return null;
  const bez_ids = await excludedIds(base44);
  if (bez_ids.length < 3) throw new Error("kod za opinię: nie znaleziono produktów do wyłączenia");
  const until = warsawDate(Date.now() + REVIEW_CODE.days * 86400000);
  const code = newCode();
  await E.create({
    code, kind: "kwota", value: REVIEW_CODE.value, min_zl: REVIEW_CODE.min, valid_until: until, max_uses: 1, uses: 0, active: true,
    email, opinia: true, opinia_order: order, bez_ids, w_powiadomieniach: false, opis: REVIEW_CODE_TEXT,
  });
  await loadAppUrl(base44).catch(() => {});
  const html = [
    `<h1>Dziękuję za opinię</h1>`,
    P(`Opinia o produkcie <strong>${esc(productName)}</strong> została zapisana. Każdą opinię sprawdzam przed publikacją na stronie produktu.`),
    P(`W podziękowaniu przesyłam kod rabatowy o wartości ${REVIEW_CODE.value} zł:`),
    `<p style="font-family:monospace;font-size:22px;letter-spacing:3px;color:#C9A24A;border:1px dashed #C9A24A;padding:12px 16px;display:inline-block">${code}</p>`,
    P(`<span style="font-size:14px;color:#A3A3A6;">Warunki: kod jest jednorazowy, ważny do ${plDate(until)} włącznie i działa z adresem e-mail ${esc(email)} przy zamówieniu od ${REVIEW_CODE.min} zł. Obejmuje produkty ze Skarbca z wyjątkiem programu POWRÓT (mentoring indywidualny i w kręgu) oraz Rozmowy na progu. Nie dotyczy kart podarunkowych ani pakietów oznaczonych jako wyłączone z kodów. W jednym zamówieniu można użyć jednego kodu. Kod należy wpisać w kasie w polu „Kod rabatowy”.</span>`),
    P(`<span style="font-size:14px;color:#A3A3A6;">Kod otrzymuje każda osoba, która wystawi opinię, niezależnie od oceny.</span>`),
    emailButton("Przejdź do Skarbca", `${APP_URL}/skarbiec`),
    `<p style="margin:30px 0 0;">Dawid</p>`,
  ].join("");
  await sendMail(base44, { kind: "opinia_kod", ref: code, to: email, subject: `EXMORTIS · Dziękuję za opinię — kod rabatowy ${REVIEW_CODE.value} zł`, html, preheader: `W podziękowaniu za opinię przesyłam kod rabatowy ${REVIEW_CODE.value} zł, ważny ${REVIEW_CODE.days} dni.` })
    .catch((e) => console.error("kod za opinię — mail:", e?.message));
  return code;
}
