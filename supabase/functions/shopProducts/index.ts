import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr } from "../_shared/supabase.ts";
import { withSteps, unitPrice, omnibusPrices, priceReference, productQuote, warsawToday } from "../_shared/productPrice.ts";
import { getSnap } from "../_shared/snapshot.ts";
import { ratingMap } from "../_shared/reviews.ts";
import { productSeats } from "../_shared/seats.ts";
import { accessFilter } from "../_shared/mirror.ts";
import { moveDay, readPricePlan } from "../_shared/pricePolicy.ts";
import { evidenceAt, legacyCodeRisk, priceEvidenceData } from "../_shared/priceEvidence.ts";
import { isActive } from "../_shared/access.ts";

// Katalog z kopii (PublicSnapshot, odświeżanej w tle co minutę) — bez czekania na Supabase przy każdym wejściu.
// Klucz zawiera dzisiejszą datę (czas polski), więc po północy ceny z drabinki nigdy nie są wczorajsze.
// Zapis produktu w panelu oznacza kopie jako stare (clearSnap "products:").
// Strona produktu korzysta z tej samej kopii (filtr po adresie) — jedna kopia na dzień, bez wpisów dla dowolnych adresów.
async function loadCatalog(base44, slug: string, today: string) {
  let where = "active = TRUE AND COALESCE(status, 'dostępny') <> 'ukryty'";
  if (slug) where += ` AND slug = ${escStr(slug)}`;
  const products = await runSql(
    base44,
    `SELECT id, name, slug, subtitle, description, long_description,
            price::float8 AS price, old_price::float8 AS old_price, category, image_url, gallery,
            featured, active, details, format, duration, spots,
            level, stage, form, audience_tags, promise, for_whom, format_details,
            price_start::float8 AS price_start, price_regular::float8 AS price_regular,
            is_free, status, promo_end_date::text AS promo_end_date,
            button_label, checkout_url, next_step, is_featured, sort_order, cover_image,
            product_type, access_months, to_jsonb(p)->>'capacity' AS capacity,
            to_jsonb(p)->'price_steps' AS price_steps, to_jsonb(p)->'price_policy' AS price_policy, to_jsonb(p)->'price_options' AS price_options,
            to_jsonb(p)->'bundle_items' AS bundle_items, COALESCE((to_jsonb(p)->>'show_home')::boolean, FALSE) AS show_home,
            COALESCE((to_jsonb(p)->>'bez_kodow')::boolean, FALSE) AS bez_kodow,
            to_jsonb(p)->>'release_at' AS release_at,
            COALESCE(NULLIF(to_jsonb(p)->>'wyroznienie', ''), 'auto') AS wyroznienie,
            to_jsonb(p)->>'available_at' AS available_at,
            to_jsonb(p)->>'promo_started_on' AS promo_started_on,
            to_jsonb(p)->>'wyroznienie_od' AS wyroznienie_od,
            NULLIF(to_jsonb(p)->>'seria', '') AS seria,
            created_date, updated_date
     FROM public.products p
     WHERE ${where}
     ORDER BY level ASC NULLS LAST, sort_order ASC NULLS LAST, created_date ASC
     LIMIT 200`,
    true
  );
  // Drabinka cen → bieżący próg jako zwykła promocja (+ next_price: od kiedy i ile). Omnibus z historii cen.
  const out = (products || []).map((p) => ({ ...withSteps(p, today), price_quote: productQuote(p, today) }));
  const candidates = out.filter((p) => !p.is_free && p.status !== "wkrótce" && p.price_quote.phase === "reduction");
  const ids = candidates.map((p) => String(p.id));
  const [history, evidence] = await Promise.all([omnibusPrices(base44, ids), priceEvidenceData(base44, ids)]);
  for (const p of candidates) {
    const plan = readPricePlan(p.price_policy);
    const start = plan?.kind === "reduction" && plan.from <= today ? plan.from : p.promo_started_on;
    let verified = evidence.available && start
      ? evidenceAt(p, start, evidence.events.get(String(p.id)) || [], evidence.codes)
      : null;
    if (!verified && !plan && evidence.available && !legacyCodeRisk(p, moveDay(today, -30), today, evidence.codes)) {
      verified = priceReference(history.get(String(p.id)) || [], p, today);
    }
    if (verified && p.price_quote.cents < Math.round(verified.price * 100)) p.omnibus_reference = verified;
  }
  for (const p of out) { delete p.price_steps; delete p.promo_started_on; }
  // Średnia ocen i liczba opinii liczone w kopii katalogu (odświeżanej w tle) — nie przy wejściu gościa.
  const ratings = await ratingMap(base44, out.map((p) => String(p.id))).catch(() => new Map());
  for (const p of out) {
    const r = ratings.get(String(p.id));
    if (r) { p.rating_avg = r.avg; p.rating_count = r.count; }
  }
  // Miejsca (limit, sprzedane, w trakcie płatności) liczone w kopii katalogu — świeżość do minuty.
  // Kasa i tak sprawdza limit przy zakupie, więc opóźnienie kopii niczego nie przepuszcza.
  const seats = await productSeats(base44, out.filter((p) => p.capacity != null).map((p) => String(p.id))).catch(() => new Map());
  for (const p of out) {
    const s = seats.get(String(p.id));
    if (s) p.seats = s;
  }
  // Pakiety: składniki (nazwa, typ, adres, cena) i odwrotne „taniej w pakiecie” — liczone w kopii katalogu.
  const catalogIds = new Set(out.map((p) => String(p.id)));
  const pkgs = out.filter((p) => p.product_type === "pakiet" && Array.isArray(p.bundle_items) && p.bundle_items.length);
  const compIds = [...new Set(pkgs.flatMap((p) => p.bundle_items.map(String)))];
  const comps = compIds.length
    ? await runSql(base44, `SELECT id::text AS id, name, slug, product_type,
        price::float8 AS price, price_regular::float8 AS price_regular, price_start::float8 AS price_start,
        promo_end_date::text AS promo_end_date, to_jsonb(p)->'price_steps' AS price_steps, to_jsonb(p)->'price_policy' AS price_policy
       FROM public.products WHERE id::text IN (${compIds.map(escStr).join(",")})`, true).catch(() => [])
    : [];
  const compById = new Map((comps || []).map((c) => [String(c.id), withSteps(c)]));
  const inPkg = new Map();
  for (const p of pkgs) {
    const items = p.bundle_items.map(String).map((id) => compById.get(id)).filter(Boolean).map((c) => ({
      id: String(c.id), name: c.name, slug: c.slug, product_type: c.product_type,
      price: unitPrice(c), available: catalogIds.has(String(c.id)),
    }));
    if (!items.length) continue;
    const separately = Math.round(items.reduce((s, c) => s + (Number(c.price) || 0), 0) * 100) / 100;
    const now = unitPrice(p);
    p.bundle = { items, separately, save: Math.round((separately - now) * 100) / 100 };
    if (p.status === "wkrótce") continue; // pakiet jeszcze niedostępny — nie proponujemy go pod składnikiem
    for (const c of items) {
      const l = inPkg.get(c.id) || [];
      // Ramka „W pakiecie taniej” na stronie składnika: cena, oszczędność i pozostałe produkty z pakietu.
      l.push({ slug: p.slug, name: p.name, price: now, separately, save: Math.round((separately - now) * 100) / 100,
        count: items.length, others: items.filter((x) => x.id !== c.id).map((x) => x.name) });
      inPkg.set(c.id, l);
    }
  }
  for (const p of out) { delete p.bundle_items; delete p.price_policy; const ip = inPkg.get(String(p.id)); if (ip) p.in_packages = ip; }
  return out;
}

// Publiczny katalog Skarbca: produkty dostępne i "wkrótce", posortowane po poziomie drabiny.
const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    // Program kursu na stronie produktu: tylko widoczne lekcje (moduł, tytuł, czas) — bez adresów wideo.
    if (body.action === "curriculum") {
      const pid = String(body.product_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(pid)) return Response.json({ lessons: [] });
      const ok = await runSql(base44, `SELECT 1 FROM public.products WHERE id::text = ${escStr(pid)} AND active = TRUE AND product_type IN ('kurs', 'wideo', 'zestaw') AND COALESCE(status, 'dostępny') <> 'ukryty'`, true);
      if (!ok.length) return Response.json({ lessons: [] });
      const list = await base44.asServiceRole.entities.CourseLesson.filter({ product_id: pid, published: true }, "order", 300);
      return Response.json({ lessons: list.map((l) => ({ module: l.module || "", title: l.title, duration_min: l.duration_min || null, kind: l.media_kind === "audio" ? "audio" : "wideo" })) });
    }

    const raw = typeof body.slug === "string" ? body.slug.trim() : "";
    const slug = raw && /^[a-z0-9-]{1,120}$/.test(raw) ? raw : "";
    const today = warsawToday();
    let out;
    try {
      out = await getSnap(base44, `products:${today}:pricing`, () => loadCatalog(base44, "", today));
      if (slug) out = (out || []).filter((p) => p.slug === slug);
    } catch {
      out = await loadCatalog(base44, slug, today); // pierwsze wejście dnia przy wolnym Supabase — wolniej, ale zawsze z odpowiedzią
    }
    // Na stronie produktu: które składniki pakietu osoba już ma (kopia katalogu jest wspólna, więc liczone osobno).
    if (slug && out?.length) {
      const me = await base44.auth.me().catch(() => null);
      const mail = me?.email ? String(me.email).toLowerCase() : "";
      if (mail) {
        const access = await accessFilter(base44, { user_email: mail }, "-created_date", 300).catch(() => []);
        const owned = new Set(access.filter(isActive).map((a) => String(a.product_id))); // aktywny dostęp (bez wygasłych)
        out = out.map((p) => p.bundle
          ? { ...p, bundle: { ...p.bundle, items: p.bundle.items.map((c) => ({ ...c, owned: owned.has(String(c.id)) })) } }
          : p);
      }
    }
    return Response.json({ products: out || [] });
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