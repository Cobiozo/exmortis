import { runSql, escStr } from "./supabase.ts";

// Powiadomienie o nowym produkcie (decyzja właściciela 2.12.2026): przy zapisie produktu z zaznaczonym
// „Powiadom subskrybentów” powstaje kampania do wszystkich aktywnych subskrybentów Listów. Każda osoba dostaje
// osobisty, jednorazowy kod −25% TYLKO na ten produkt, ważny 7 dni, przypisany do adresu, bez progu 49 zł.
// Kampania: campaigns.product_code = { product_id, percent, days }; w treści znaczniki {{KOD}} i {{KOD_DO}}.
export const NEW_PRODUCT_CODE = { percent: 25, days: 7 };

const warsawDate = (ms: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date(ms));
export const plDay = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Warsaw" });
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return "NOWOSC-" + [...b].map((x) => abc[x % abc.length]).join("");
}

export const fillCode = (content: string, code: string, until: string) =>
  String(content || "").split("{{KOD}}").join(esc(code)).split("{{KOD_DO}}").join(esc(plDay(until)));

export const sampleCode = () => ({ code: "NOWOSC-PRZYKL", until: warsawDate(Date.now() + NEW_PRODUCT_CODE.days * 86400000) });

// Jeden kod na kampanię i adres (znacznik kampania_kod) — ponowna partia wysyłki dostaje ten sam kod.
export async function issueProductCode(base44, campaignId: string, pc, rawEmail: string) {
  const email = String(rawEmail || "").trim().toLowerCase();
  const pid = String(pc?.product_id || "");
  if (!email || !pid) return null;
  const marker = `${campaignId}:${email}`;
  const E = base44.asServiceRole.entities.DiscountCode;
  const has = await E.filter({ kampania_kod: marker }, "-created_date", 1);
  if (has?.length) return { code: String(has[0].code), until: String(has[0].valid_until) };
  const percent = Math.min(90, Math.max(1, Number(pc.percent) || NEW_PRODUCT_CODE.percent));
  const days = Math.min(60, Math.max(1, Number(pc.days) || NEW_PRODUCT_CODE.days));
  const until = warsawDate(Date.now() + days * 86400000);
  const code = newCode();
  await E.create({
    code, kind: "procent", value: percent, valid_until: until, max_uses: 1, uses: 0, active: true,
    email, product_ids: [pid], bez_progu: true, kampania_kod: marker, w_powiadomieniach: false,
    opis: `Nowość w Skarbcu: ${percent}% na nowy produkt przez ${days} dni`,
  });
  return { code, until };
}

// Treść kampanii o nowym produkcie (rzeczowa, bez potocznych zwrotów). CTA = strona produktu.
export async function newProductCampaign(base44, productId: string, appUrl: string) {
  const [p] = await runSql(base44, `SELECT id::text AS id, name, slug, subtitle, description, price::float8 AS price,
    COALESCE(cover_image, image_url) AS img FROM public.products WHERE id::text = ${escStr(productId)} LIMIT 1`, true);
  if (!p) throw new Error("Nie znaleziono produktu");
  const { percent, days } = NEW_PRODUCT_CODE;
  const url = `${appUrl}/skarbiec/${p.slug}`;
  const intro = p.subtitle || p.description || "";
  const withCode = Number(p.price) > 0; // bezpłatny produkt — sama informacja, bez kodu
  const codePart = withCode ? [
    `<p>Jako subskrybent Listów powrotu otrzymujesz osobisty kod rabatowy <strong>−${percent}%</strong> na ten produkt:</p>`,
    `<p style="font-family:monospace;font-size:22px;letter-spacing:3px;color:#C9A24A;">{{KOD}}</p>`,
    `<p style="font-size:14px;color:#A3A3A6;">Kod jest jednorazowy, ważny do {{KOD_DO}} włącznie (${days} dni) i działa wyłącznie z Twoim adresem e-mail, na produkt „${esc(p.name)}”. Kod należy wpisać w kasie w polu „Kod rabatowy”.</p>`,
  ] : [`<p>Materiał jest bezpłatny.</p>`];
  const content = [
    `<p>W Skarbcu exmortis pojawił się nowy materiał: <strong>${esc(p.name)}</strong>.</p>`,
    intro ? `<p>${esc(String(intro).slice(0, 600))}</p>` : "",
    p.img ? `<p><a href="${esc(url)}"><img src="${esc(p.img)}" alt="${esc(p.name)}" style="max-width:100%;height:auto;border:0;"></a></p>` : "",
    ...codePart,
    `<p>Z wyrazami szacunku<br>Dawid</p>`,
  ].filter(Boolean).join("");
  return {
    withCode,
    subject: withCode ? `Nowość w Skarbcu: ${p.name} — ${percent}% dla Ciebie przez ${days} dni` : `Nowość w Skarbcu: ${p.name}`,
    preheader: withCode ? `Osobisty kod −${percent}% na „${p.name}”, ważny ${days} dni.` : `Nowy bezpłatny materiał: „${p.name}”.`,
    content, cta_label: "Zobacz produkt", cta_url: url, buttons: [{ label: "Zobacz produkt", url }],
  };
}

// Sprzątanie (cronTick, raz dziennie): osobiste kody z automatów usuwane 7 dni po wygaśnięciu albo wykorzystaniu.
// Kody tworzone ręcznie w panelu (bez znaczników) zostają. Statystyki kodów liczą się z zamówień (tekst kodu), nie z tej tabeli.
const AUTO_DONE = `(COALESCE((c.data->>'powitalny')::boolean, false) OR COALESCE((c.data->>'listy')::boolean, false)
    OR COALESCE((c.data->>'opinia')::boolean, false) OR c.data ? 'spotkanie_reg' OR c.data ? 'kampania_kod')
  AND ((c.data->>'valid_until' ~ '^\\d{4}-\\d{2}-\\d{2}$' AND (c.data->>'valid_until')::date < (now() AT TIME ZONE 'Europe/Warsaw')::date - 7)
    OR (COALESCE((c.data->>'uses')::int, 0) >= COALESCE(NULLIF(c.data->>'max_uses', '')::int, 1) AND c.updated_date < now() - interval '7 days'))`;
export async function cleanupAutoCodes(base44) {
  const [r] = await runSql(base44, `SELECT count(*)::int AS n FROM public.exm_discountcode c WHERE ${AUTO_DONE}`, true);
  const n = Number(r?.n) || 0;
  if (n > 0) await runSql(base44, `DELETE FROM public.exm_discountcode c WHERE ${AUTO_DONE}`);
  return n;
}
