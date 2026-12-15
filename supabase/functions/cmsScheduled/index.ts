import { createClientFromRequest } from "../_shared/compat.ts";
import { recordPrices, warsawToday } from "../_shared/productPrice.ts";
import { runSql, escStr } from "../_shared/supabase.ts";
import { ensureWaitlistCols, notifyBatch } from "../_shared/waitlist.ts";
import { requireMail } from "../_shared/smtp.ts";
import { clearSnap } from "../_shared/snapshot.ts";
import { unpaidReminders } from "../_shared/unpaidReminder.ts";
import { safeEqual } from "../_shared/libraryAccess.ts";
import { applyDataPatches } from "../_shared/dataPatches.ts";
import { expireStaleCreating } from "../_shared/orders.ts";
import { markPaid, fulfillPaid, drainPayuEvents, retryUnfulfilled, alertStale, captureWaiting } from "../_shared/payuQueue.ts";
import { loadAppUrl } from "../_shared/settings.ts";
import { issueWelcomeCodes } from "../_shared/welcomeCode.ts";
import { accessReminders } from "../_shared/orderLinks.ts";
import { limitAlert } from "../_shared/limitAlert.ts";

// Zamówienia za 0 zł (całość pokryta kartą/kodem) nie mają powiadomienia PayU, które by je ponowiło.
// Gdy realizacja w kasie się nie udała, zamówienie zostaje PENDING — tu dokańczamy je (najwyżej 5 na przebieg, do doby wstecz).
async function retryFreeOrders(base44) {
  const rows = await runSql(base44, `SELECT payu_order_id FROM public.orders WHERE status = 'PENDING' AND payu_order_id LIKE 'FREE-%'
    AND created_date < now() - interval '3 minutes' AND created_date > now() - interval '1 day' ORDER BY created_date LIMIT 5`, true);
  let done = 0;
  for (const r of rows) {
    await markPaid(base44, r.payu_order_id);
    await fulfillPaid(base44, r.payu_order_id).then((f) => { if (f.fulfilled) done++; }).catch((e) => console.error("zamówienie 0 zł:", e?.message));
  }
  return done;
}

// Higiena listy oczekujących (raz na dobę na instancję): 90 dni po powiadomieniu, a bez powiadomienia po 12 miesiącach.
let lastHygiene = "";
// Kopie publicznych danych (PublicSnapshot): katalog ma klucz z datą, więc codziennie przybywa wiersz,
// a równoległe pierwsze odczyty potrafią założyć duplikaty. Raz na dobę: zostaje najnowszy wiersz każdego
// klucza, a kopie katalogu starsze niż 3 dni znikają. Najwyżej 100 usunięć na przebieg.
async function pruneSnapshots(base44) {
  const lock = await runSql(base44, `INSERT INTO public.app_settings (key, value, updated_date)
      VALUES ('snap_prune', jsonb_build_object('at', now()), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now()
      WHERE public.app_settings.updated_date < now() - interval '1 day'
    RETURNING key`).catch(() => []);
  if (!lock?.length) return 0;
  const ent = base44.asServiceRole.entities.PublicSnapshot;
  const rows = await ent.list("-refreshed_at", 1000).catch(() => []);
  const cutoff = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const seen = new Set();
  const del = [];
  for (const r of rows || []) {
    const k = String(r.key || "");
    const oldDay = /^products:\d{4}-\d{2}-\d{2}$/.test(k) && k.slice(9) < cutoff;
    if (oldDay || seen.has(k)) del.push(r.id); else seen.add(k);
  }
  let n = 0;
  for (const id of del.slice(0, 100)) { await ent.delete(id).then(() => n++).catch(() => {}); }
  return n;
}

async function waitlistHygiene(base44) {
  const day = new Date().toISOString().slice(0, 10);
  if (lastHygiene === day) return;
  lastHygiene = day;
  await runSql(base44, `ALTER TABLE public.waitlist ADD COLUMN IF NOT EXISTS notified_at timestamptz`);
  await runSql(base44, `DELETE FROM public.waitlist WHERE (notified_at IS NOT NULL AND notified_at < now() - interval '90 days')
    OR (notified_at IS NULL AND created_at < now() - interval '12 months')`);
  // Kopie katalogu Skarbca z poprzednich dni (klucz products:RRRR-MM-DD) — to tylko pamięć podręczna.
  const snaps = base44.asServiceRole.entities.PublicSnapshot;
  const old = await snaps.filter({ key: { $regex: "^products:" } }, "-refreshed_at", 200).catch(() => []);
  const keep = `products:${warsawToday()}`;
  await Promise.all(old.filter((r) => r.key !== keep && r.key !== `${keep}:pricing`).map((r) => snaps.delete(r.id).catch(() => {})));
}

// Premiera o czasie: „wkrótce” → „dostępny” po terminie, potem lista oczekujących partiami (gdy działa poczta).
async function releaseDue(base44) {
  await ensureWaitlistCols(base44);
  const due = await runSql(base44, `UPDATE public.products SET status = 'dostępny', available_at = COALESCE(available_at, now()),
      release_at = NULL, release_notify = TRUE
    WHERE status = 'wkrótce' AND active = TRUE AND release_at IS NOT NULL AND release_at <= now() RETURNING slug`);
  if (due.length) await clearSnap(base44, "products:").catch(() => {});
  const ready = await requireMail(base44).then(() => true).catch(() => false);
  if (!ready) return due.map((r) => r.slug);
  const pend = await runSql(base44, `SELECT id, release_note FROM public.products WHERE release_notify = TRUE LIMIT 5`, true);
  for (const p of pend) {
    const r = await notifyBatch(base44, p.id, String(p.release_note || ""), 40).catch(() => ({ left: 0 }));
    if (!r.left) await runSql(base44, `UPDATE public.products SET release_notify = FALSE WHERE id = ${escStr(p.id)}`);
  }
  return due.map((r) => r.slug);
}

// Publikuje strony zaplanowane na termin, który już minął (wywoływane cyklicznie).
// Działa tylko na tym, co admin zaplanował — bezpieczne do wywołania bez logowania.
const handler = async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    // Dostęp: administrator albo zadanie cykliczne z tokenem (mb_settings.tick_token).
    const body = await req.json().catch(() => ({}));
    const me = await base44.auth.me().catch(() => null);
    let allowed = me?.role === "admin";
    if (!allowed) {
      const rows = await runSql(base44, `SELECT tick_token FROM public.mb_settings WHERE id = 1`, true).catch(() => null);
      const stored = rows?.[0]?.tick_token;
      const given = typeof body.tick_token === "string" ? body.tick_token : "";
      allowed = !!stored && !!given && safeEqual(given, stored);
    }
    if (!allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    // Rozgrzewanie funkcji pulpitu panelu (co 5 min) — panel admina otwiera się bez „zimnego startu”.
    // Wywołanie "warm" nie zwraca żadnych danych; błąd nie wpływa na resztę przebiegu.
    const warm = base44.functions.invoke("adminDashboard", { action: "warm" }).then(() => 1).catch(() => 0);
    const db = base44.asServiceRole.entities;
    const now = new Date().toISOString();
    // Budżet czasu: cronTick czeka najwyżej 110 s. Kroki zależne od PayU i poboczne pomijamy, gdy przebieg się przeciąga
    // (wrócą w kolejnym przebiegu za 5 minut) — dzięki temu wolne API PayU nie kończy się alarmem.
    const T0 = Date.now();
    const czas = () => Date.now() - T0;
    const due = await db.SitePage.filter({ status: "zaplanowana", publikacja: { $lte: now } }, { limit: 20 });
    const done = [];
    for (const page of due.items) {
      const bloki = page.plan_bloki || page.bloki || [];
      const wersja = (page.wersja || 0) + 1;
      const kto = page.plan_kto || "";
      const opis = `publikacja zaplanowana · ${bloki.length} bloków`;
      await db.PublishedPage.upsert([{ slug: page.slug, tytul: page.tytul, seo_title: page.seo_title || "", seo_description: page.seo_description || "",
        seo_image: page.seo_image || "", noindex: !!page.noindex, bloki, wersja }], { key: "slug" });
      await db.SitePage.update(page.id, { status: "opublikowana", wersja, opublikowano_at: now, plan_bloki: [], publikacja: null });
      await db.PageVersion.create({ slug: page.slug, wersja, tytul: page.tytul, bloki, kto, opis });
      await db.ContentLog.create({ page_slug: page.slug, akcja: "publikacja", wersja, kto, opis });
      done.push(page.slug);
    }
    // Jednorazowe poprawki danych zapisane w kodzie (base44/shared/dataPatches.ts).
    const patched = await applyDataPatches(base44).catch((e) => { console.error("poprawki danych:", e.message); return []; });
    // Przy okazji (najwyżej raz na godzinę): dzisiejsze ceny produktów do historii — podstawa informacji Omnibus.
    const prices = await recordPrices(base44, patched.length > 0).catch(() => -1);
    await waitlistHygiene(base44).catch(() => {});
    const released = await releaseDue(base44).catch((e) => { console.error("premiera:", e.message); return []; });
    await loadAppUrl(base44).catch(() => {});
    const freeDone = await retryFreeOrders(base44).catch((e) => { console.error("zamówienia 0 zł:", e.message); return 0; });
    // Zamówienia utknięte w CREATING (przerwana kasa) — zamykane po 15 minutach.
    const expired = await expireStaleCreating(base44).catch(() => 0);
    // Kolejka powiadomień PayU i opłacone, a niezrealizowane zamówienia — niezależnie od nadejścia kolejnego webhooka.
    const payuQueue = czas() > 60000 ? 0 : await drainPayuEvents(base44, 10).catch((e) => { console.error("kolejka PayU:", e?.message); return 0; });
    // Płatności „oczekuje na odbiór” (POS bez automatycznego odbioru) — weryfikacja i odbiór w PayU.
    const captured = czas() > 60000 ? 0 : await captureWaiting(base44, 5).catch((e) => { console.error("odbiór PayU:", e?.message); return 0; });
    const refulfilled = czas() > 70000 ? 0 : await retryUnfulfilled(base44, 5).catch((e) => { console.error("realizacje:", e?.message); return 0; });
    // Jednorazowe alerty: realizacje nieudane kilka razy i zaległe powiadomienia PayU.
    const alerts = czas() > 80000 ? 0 : await alertStale(base44).catch((e) => { console.error("alerty PayU:", e?.message); return 0; });
    const pruned = czas() > 85000 ? 0 : await pruneSnapshots(base44).catch((e) => { console.error("kopie:", e.message); return 0; });
    const ready = await requireMail(base44).then(() => true).catch(() => false);
    const reminded = ready && czas() < 85000 ? await unpaidReminders(base44).catch((e) => { console.error("przypomnienia:", e.message); return 0; }) : 0;
    // Kody powitalne dla nowych, potwierdzonych kont (20 zł od 49 zł, 7 dni od założenia konta).
    const welcome = ready && czas() < 90000 ? await issueWelcomeCodes(base44).catch((e) => { console.error("kody powitalne:", e?.message); return 0; }) : 0;
    // Przypomnienie o materiałach z zakupu bez konta (raz, po 3 dniach).
    const accessRemind = ready && czas() < 95000 ? await accessReminders(base44).catch((e) => { console.error("przypomnienia o materiałach:", e?.message); return 0; }) : 0;
    // Alert: nietypowo dużo zdarzeń limitów z jednego adresu (np. zmiana adresu serwera strony) — audyt 16.11.2026.
    const limitAlerts = czas() < 100000 ? await limitAlert(base44).catch((e) => { console.error("alert limitów:", e?.message); return 0; }) : 0;
    const warmed = await warm;
    return Response.json({ ok: true, published: done, prices, released, reminded, patched, freeDone, expired, payuQueue, captured, refulfilled, alerts, pruned, welcome, accessRemind, limitAlerts, warmed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// === Supabase Edge (wygenerowane przez docs/tech/migruj.mjs) ===
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const res = await handler(req);
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) h.set(k, v);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) {
    const msg = String(e?.message || e);
    const status = msg === "FORBIDDEN" ? 403 : e && e.isValidation ? 400 : 500;
    console.error("edge:", msg.slice(0, 300));
    return Response.json({ error: msg.slice(0, 300) }, { status, headers: CORS });
  }
});