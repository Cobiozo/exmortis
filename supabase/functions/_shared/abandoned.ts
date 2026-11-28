// Przerwane płatności (28.11.2026, decyzja Dawida: przycisk w panelu + jedno automatyczne przypomnienie).
// Przerwana = zamówienie płatne (nie testowe), które nie zostało opłacone (CANCELED albo PENDING po 1 h),
// a kupujący nie opłacił później innego zamówienia. Jedna pozycja na osobę (najnowsza próba z 60 dni),
// bez wersji testowych produktów (nazwa z „TEST”) — 28.11.2026. Link prowadzi do kasy z tymi samymi produktami (/kasa?wroc=…).
// Mail transakcyjny o rozpoczętym zakupie: jeden na zamówienie, bez kodów i bez marketingu.
import { runSql, escStr } from "./supabase.ts";
import { APP_URL } from "./settings.ts";
import { emailButton } from "./emailLayout.ts";
import { sendMail } from "./smtp.ts";

// Produkty, które da się ponownie włożyć do koszyka linkiem (bez kart, biletów i usług z osobnym procesem).
const RESTORABLE = ["pdf", "audio", "wideo", "kurs", "zestaw", "pakiet"];

export const ABANDONED_WHERE = `o.status IN ('CANCELED', 'PENDING') AND COALESCE(o.total, 0) > 0
  AND o.created_date < now() - interval '1 hour' AND o.created_date > now() - interval '60 days'
  AND NOT public.exm_test_order(o) AND COALESCE(o.buyer_email, '') <> ''
  AND COALESCE(o.payu_order_id, '') NOT LIKE 'RECZNE-%'
  AND NOT EXISTS (SELECT 1 FROM public.orders o2 WHERE lower(o2.buyer_email) = lower(o.buyer_email)
                  AND o2.status = 'COMPLETED' AND o2.created_date > o.created_date)
  AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.items::jsonb) = 'array' THEN o.items::jsonb ELSE '[]'::jsonb END) it
                  WHERE COALESCE(it->>'name', '') LIKE '%TEST%' OR lower(COALESCE(it->>'name', '')) LIKE 'test sprzeda%')
  AND NOT EXISTS (SELECT 1 FROM public.orders o3 WHERE lower(o3.buyer_email) = lower(o.buyer_email) AND o3.id <> o.id
                  AND o3.status IN ('CANCELED', 'PENDING') AND COALESCE(o3.total, 0) > 0 AND o3.created_date > o.created_date
                  AND o3.created_date > now() - interval '60 days' AND NOT public.exm_test_order(o3))`;

export async function listAbandoned(base44) {
  return await runSql(base44, `SELECT o.id::text AS id, o.created_date, o.buyer_name, o.buyer_email, o.total::float8 AS total, o.status,
      o.items, o.recover_sent_at, o.recover_kind, o.source
    FROM public.orders o WHERE ${ABANDONED_WHERE} ORDER BY o.created_date DESC LIMIT 200`, true);
}

// Adresy produktów z zamówienia, które można przywrócić do koszyka (aktywne, w sprzedaży, nie archiwum).
async function restorable(base44, items) {
  const ids = (Array.isArray(items) ? items : []).map((i) => String(i?.product_id || "")).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (!ids.length) return [];
  return await runSql(base44, `SELECT slug, name FROM public.products
    WHERE id::text IN (${ids.map(escStr).join(",")}) AND active = TRUE AND COALESCE(status, 'dostępny') = 'dostępny'
      AND NOT COALESCE(archiwum, FALSE) AND product_type IN (${RESTORABLE.map(escStr).join(",")})`, true).catch(() => []);
}

export async function recoverLink(base44, items) {
  const rows = await restorable(base44, items);
  return rows.length ? { url: `${APP_URL}/kasa?wroc=${rows.map((r) => encodeURIComponent(r.slug)).join(",")}`, names: rows.map((r) => r.name) } : null;
}

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Wysyłka jednego przypomnienia. Zwraca { ok, email } albo rzuca z czytelnym powodem.
export async function sendRecover(base44, orderId: string, kind: "auto" | "reczne") {
  const [o] = await runSql(base44, `SELECT o.id::text AS id, o.buyer_name, o.buyer_email, o.items, o.recover_sent_at
    FROM public.orders o WHERE o.id::text = ${escStr(orderId)} AND ${ABANDONED_WHERE}`, true);
  if (!o) throw new Error("To zamówienie nie jest już przerwaną płatnością (opłacone później albo testowe).");
  if (kind === "auto" && o.recover_sent_at) return { ok: false, skipped: true };
  const link = await recoverLink(base44, o.items);
  if (!link) throw new Error("Produktów z tego zamówienia nie da się teraz kupić linkiem (ukryte, zapowiedź albo usługa).");
  // Najpierw znacznik (raz na zamówienie także przy równoległym przebiegu), potem mail.
  const mark = await runSql(base44, `UPDATE public.orders SET recover_sent_at = now(), recover_kind = ${escStr(kind)}
    WHERE id::text = ${escStr(o.id)} ${kind === "auto" ? "AND recover_sent_at IS NULL" : ""} RETURNING id`);
  if (!mark?.length) return { ok: false, skipped: true };
  const first = String(o.buyer_name || "").trim().split(/\s+/)[0];
  const list = link.names.map((n) => `<li>${esc(n)}</li>`).join("");
  await sendMail(base44, {
    kind: "zamowienie_dokoncz", ref: o.id, to: o.buyer_email,
    subject: "EXMORTIS — Twoje zamówienie czeka na dokończenie",
    html: `<h1>${first ? `${esc(first)}, ` : ""}zamówienie czeka</h1>
      <p>Płatność za zamówienie nie została dokończona, więc nic nie zostało pobrane z Twojego konta.</p>
      <ul>${list}</ul>
      <p>Jeśli chcesz je dokończyć, poniższy przycisk otworzy kasę z tymi samymi materiałami.</p>
      ${emailButton("DOKOŃCZ ZAMÓWIENIE", link.url)}
      <p style="font-size:13px;opacity:.75;">To jedyna wiadomość w tej sprawie. Jeśli zakup nie jest już aktualny — po prostu ją zignoruj. Gdyby coś nie działało przy płatności, odpisz na tego maila.</p>`,
  });
  return { ok: true, email: o.buyer_email };
}

// Automat: zamówienia przerwane 24–72 h temu, jeszcze bez przypomnienia; najwyżej 5 na przebieg, 8–20 czasu polskiego.
export async function abandonedTick(base44) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  if (h < 8 || h >= 20) return { sent: 0 };
  const rows = await runSql(base44, `SELECT o.id::text AS id FROM public.orders o
    WHERE ${ABANDONED_WHERE} AND o.recover_sent_at IS NULL
      AND o.created_date < now() - interval '24 hours' AND o.created_date > now() - interval '72 hours'
      AND o.created_date > '2026-11-28T15:00:00Z'
    ORDER BY o.created_date LIMIT 5`, true).catch(() => []);
  let sent = 0;
  for (const r of rows) {
    try { const x = await sendRecover(base44, r.id, "auto"); if (x.ok) sent++; }
    catch (e) {
      // Nie da się przywrócić koszyka — oznaczamy, żeby automat nie wracał co 15 minut.
      await runSql(base44, `UPDATE public.orders SET recover_sent_at = now(), recover_kind = 'pominiete' WHERE id::text = ${escStr(r.id)} AND recover_sent_at IS NULL`).catch(() => {});
      console.error("przerwana płatność:", String(e?.message || e).slice(0, 120));
    }
  }
  return { sent };
}
