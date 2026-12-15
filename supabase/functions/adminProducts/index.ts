import { createClientFromRequest } from "../_shared/compat.ts";
import { waitUntil } from "../_shared/shim.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";
import { recordPrices, readSteps, unitPrice, warsawToday, productQuote, priceReference, omnibusPrices } from "../_shared/productPrice.ts";
import { moveDay, readPricePlan } from "../_shared/pricePolicy.ts";
import { evidenceAt, legacyCodeRisk, priceAt, priceEvidenceData } from "../_shared/priceEvidence.ts";
import { DIGITAL } from "../_shared/access.ts";
import { requireMail } from "../_shared/smtp.ts";
import { ensureWaitlistCols, notifyBatch, waitlistPending, notifyAll } from "../_shared/waitlist.ts";
import { clearSnap } from "../_shared/snapshot.ts";
import { productSeats } from "../_shared/seats.ts";
import { newProductCampaign, NEW_PRODUCT_CODE } from "../_shared/productCode.ts";
import { loadAppUrl } from "../_shared/settings.ts";

// Powiadomienie subskrybentów o nowym produkcie (2.12.2026): kampania „zaplanowana na teraz” — wysyła ją zadanie cykliczne
// newslettera partiami. Raz na produkt (powiadom_nowosc_at). Tylko produkt dostępny, aktywny i nie w archiwum.
async function notifyNewProduct(base44, slugSql) {
  await runSql(base44, `ALTER TABLE public.products ADD COLUMN IF NOT EXISTS powiadom_nowosc_at timestamptz`);
  await runSql(base44, `ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS product_code jsonb`);
  const [row] = await runSql(base44, `SELECT id::text AS id, COALESCE(status, 'dostępny') AS status, active, COALESCE(archiwum, FALSE) AS archiwum, powiadom_nowosc_at
    FROM public.products WHERE slug = ${slugSql} LIMIT 1`, true);
  if (!row) return { notify: "brak" };
  if (row.powiadom_nowosc_at) return { notify: "juz" };
  if (row.status !== "dostępny" || row.active === false || row.archiwum === true) return { notify: "niedostepny" };
  const appUrl = await loadAppUrl(base44);
  const c = await newProductCampaign(base44, row.id, appUrl);
  const pc = c.withCode ? { product_id: row.id, percent: NEW_PRODUCT_CODE.percent, days: NEW_PRODUCT_CODE.days } : null;
  const [{ n }] = await runSql(base44, `SELECT count(*)::int AS n FROM public.subscribers WHERE status = 'active'`, true);
  await runSql(base44, `INSERT INTO public.campaigns (id, subject, content, preheader, cta_label, cta_url, buttons, product_code, status, scheduled_at, series_name)
    VALUES (gen_random_uuid()::text, ${escStr(c.subject)}, ${escStr(c.content)}, ${escStr(c.preheader)}, ${escStr(c.cta_label)}, ${escStr(c.cta_url)},
      ${escStr(JSON.stringify(c.buttons))}::jsonb, ${pc ? `${escStr(JSON.stringify(pc))}::jsonb` : "NULL"}, 'scheduled', now(), 'Nowości w Skarbcu')`);
  await runSql(base44, `UPDATE public.products SET powiadom_nowosc_at = now() WHERE id::text = ${escStr(row.id)}`);
  return { notify: "wyslano", odbiorcy: Number(n) || 0 };
}

const CATEGORIES = ["ebook", "warsztat", "mentoring", "mastermind", "retreat", "darmowe"];
const STAGES = ["Śmierć", "Próg", "Powrót", "Inny", "Wszystkie"];
const FORMS = ["Czytam", "Słucham", "Oglądam", "Uczestniczę", "Idę głęboko"];
const STATUSES = ["dostępny", "wkrótce", "ukryty"];
const TYPES = ["pdf", "audio", "wideo", "kurs", "zestaw", "usluga", "karta", "pakiet"];
// Limit miejsc ma sens tylko dla typów, które mają „miejsca” (kohorta, kurs na żywo, warsztat).
const SEAT_TYPES = ["kurs", "wideo", "usluga"];
const AUDIENCES = ["Mężczyzna", "Kobieta", "Ojciec", "Matka", "Mąż", "Żona", "Lider"];

// Tekst opcjonalny → NULL; obcięty do max.
function textVal(v, max) {
  if (v === undefined || v === null || String(v).trim() === "") return "NULL";
  return escStr(String(v).slice(0, max));
}

// Tablica stringów → jsonb; [] → puste jsonb; brak → NULL.
function arrVal(v) {
  if (!Array.isArray(v)) return "NULL";
  const items = v.filter((x) => typeof x === "string").slice(0, 50);
  return items.length ? `${escStr(JSON.stringify(items))}::jsonb` : "'[]'::jsonb";
}

// Liczba >= 0 → wartość; w przeciym razie NULL.
function numVal(v) {
  if (v === "" || v === null || v === undefined) return "NULL";
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? String(n) : "NULL";
}

// Integer z przedziału; poza nim NULL.
function intVal(v, min, max) {
  if (v === "" || v === null || v === undefined) return "NULL";
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? String(n) : "NULL";
}

// Data YYYY-MM-DD albo NULL.
function dateVal(v) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? escStr(v.trim()) : "NULL";
}

// Drabinka cen: [{ do: "RRRR-MM-DD", cena }] — posortowana, bez duplikatów dat, najwyżej 6 progów; pusta → NULL.
function stepsVal(v) {
  const steps = readSteps({ price_steps: v });
  const seen = new Set();
  const clean = steps.filter((s) => !seen.has(s.do) && seen.add(s.do)).slice(0, 6);
  if (Array.isArray(v) && v.length && clean.length !== v.length) throw new Error("Drabinka cen: każdy próg potrzebuje daty „do” i ceny (bez powtórzeń dat, najwyżej 6 progów).");
  return clean.length ? `${escStr(JSON.stringify(clean))}::jsonb` : "NULL";
}

// Premiera o czasie: ISO albo NULL (tylko przyszłość ma sens, ale przeszła data po prostu wykona się przy najbliższym przebiegu).
function releaseVal(v) {
  if (!v) return "NULL";
  const d = new Date(v);
  return isNaN(d.getTime()) ? "NULL" : `${escStr(d.toISOString())}::timestamptz`;
}

// Karta podarunkowa: kwoty do wyboru, np. [97, 197, 497] — do 6, każda 10–5000 zł; dla innych typów NULL.
function optionsVal(p) {
  if (p.product_type !== "karta") return "NULL";
  const raw = Array.isArray(p.price_options) ? p.price_options : String(p.price_options || "").split(/[,;\s]+/);
  const nums = [...new Set(raw.map((x) => Math.round(Number(String(x).replace(",", ".")) * 100) / 100).filter((n) => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
  if (nums.some((n) => n < 10 || n > 5000)) throw new Error("Kwoty karty: każda od 10 do 5000 zł.");
  if (nums.length > 6) throw new Error("Kwoty karty: najwyżej 6.");
  return nums.length ? `${escStr(JSON.stringify(nums))}::jsonb` : "NULL";
}

// Pakiet: 2–10 produktów cyfrowych (PDF/audio/wideo/kurs) — bez pakietów, kart, usług i samego siebie.
// Pakiety (26.11.2026): składniki muszą być w sprzedaży (aktywne, „dostępny”), a cena pakietu niższa niż suma osobno.
// Wyjątek: pakiet zapisywany jako ukryty (szkic) — wtedy tylko podstawowe sprawdzenie składu.
async function bundleVal(base44, p, selfId) {
  if (p.product_type !== "pakiet") return "'[]'::jsonb";
  const raw = Array.isArray(p.bundle_items) ? p.bundle_items : [];
  const ids = [...new Set(raw.map((x) => String(x || "").trim()).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))];
  if (ids.length < 2) throw new Error("Pakiet: wybierz co najmniej 2 produkty.");
  if (ids.length > 10) throw new Error("Pakiet: składników może być najwyżej 10.");
  if (selfId && ids.includes(String(selfId))) throw new Error("Pakiet nie może zawierać samego siebie.");
  const rows = await runSql(base44, `SELECT id::text AS id, name, product_type, active, COALESCE(status, 'dostępny') AS status, is_free,
      price::float8 AS price, price_regular::float8 AS price_regular, price_start::float8 AS price_start,
      promo_end_date::text AS promo_end_date, to_jsonb(p)->'price_steps' AS price_steps, to_jsonb(p)->'price_policy' AS price_policy
    FROM public.products p WHERE id::text IN (${ids.map(escStr).join(",")})`, true);
  if (!rows || rows.length !== ids.length) throw new Error("Pakiet: jeden ze składników nie istnieje.");
  if (rows.some((r) => !DIGITAL.includes(r.product_type))) throw new Error("Pakiet: składnikami mogą być tylko produkty cyfrowe (PDF, audio, wideo, kurs).");
  const draft = p.active === false || p.status === "ukryty";
  if (!draft) {
    const off = rows.filter((r) => r.active === false || r.status !== "dostępny");
    if (off.length) throw new Error(`Pakiet: ${off.map((r) => `„${r.name}”`).join(", ")} nie jest w sprzedaży. Pakiet może zawierać tylko dostępne produkty (albo zapisz go jako ukryty).`);
    if (!p.is_free) {
      const sum = rows.reduce((s, r) => s + (r.is_free ? 0 : unitPrice(r)), 0);
      const own = unitPrice({ price: p.price, price_regular: p.price_regular, price_start: p.price_start, promo_end_date: p.promo_end_date, price_steps: p.price_steps, price_policy: p.price_policy });
      if (!(own > 0)) throw new Error("Pakiet: ustaw cenę pakietu.");
      if (own >= sum) throw new Error(`Pakiet: cena (${own} zł) musi być niższa niż suma produktów osobno (${Math.round(sum * 100) / 100} zł).`);
    }
  }
  return `${escStr(JSON.stringify(ids))}::jsonb`;
}

// Wartość z listy dozwolonych albo NULL.
function pickVal(v, allowed) {
  return allowed.includes(v) ? escStr(v) : "NULL";
}

// Wyróżnienie na karcie: ręczne ustawienie właściciela; każda inna wartość = „auto”.
const HIGHLIGHTS = ["auto", "brak", "nowosc", "promocja", "rabat"];
function highlightVal(v) {
  return HIGHLIGHTS.includes(v) ? escStr(v) : "'auto'";
}

// Limit miejsc: 1–1000 dla typów z miejscami; pusty albo inny typ → NULL (bez limitu).
function capacityVal(p) {
  if (!SEAT_TYPES.includes(p.product_type)) return "NULL";
  const v = p.capacity;
  if (v === "" || v === null || v === undefined) return "NULL";
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 1000) throw new Error("Limit miejsc: liczba od 1 do 1000.");
  return String(n);
}

function buildValues(p, name, slug, price, oldPrice, category) {
  return {
    // Pola klasyczne (strona produktu, koszyk)
    name: escStr(name),
    slug: escStr(slug),
    subtitle: textVal(p.subtitle, 300),
    description: textVal(p.description, 3000),
    long_description: textVal(p.long_description, 60000),
    price,
    old_price: oldPrice === null ? "NULL" : oldPrice,
    category: escStr(category),
    image_url: textVal(p.image_url, 1000),
    gallery: arrVal(p.gallery),
    featured: p.featured ? "TRUE" : "FALSE",
    active: p.active === false || p.archiwum === true ? "FALSE" : "TRUE",
    details: arrVal(p.details),
    format: textVal(p.format, 200),
    duration: textVal(p.duration, 200),
    spots: textVal(p.spots, 200),
    // Pola Skarbca (drabina powrotu)
    level: intVal(p.level, 0, 5),
    stage: pickVal(p.stage, STAGES),
    form: pickVal(p.form, FORMS),
    audience_tags: arrVal(p.audience_tags),
    promise: textVal(p.promise, 500),
    for_whom: textVal(p.for_whom, 300),
    format_details: textVal(p.format_details, 200),
    price_start: numVal(p.price_start),
    price_regular: numVal(p.price_regular),
    is_free: p.is_free ? "TRUE" : "FALSE",
    status: p.status && STATUSES.includes(p.status) ? escStr(p.status) : "'dostępny'",
    promo_end_date: dateVal(p.promo_end_date),
    button_label: textVal(p.button_label, 200),
    checkout_url: textVal(p.checkout_url, 1000),
    next_step: textVal(p.next_step, 300),
    is_featured: p.is_featured ? "TRUE" : "FALSE",
    sort_order: intVal(p.sort_order, 0, 9999),
    cover_image: textVal(p.cover_image, 1000),
    file_url: textVal(p.file_url, 1000),
    product_type: pickVal(p.product_type, TYPES) === "NULL" ? "'usluga'" : pickVal(p.product_type, TYPES),
    access_months: intVal(p.access_months, 1, 120),
    private_file_uri: textVal(p.private_file_uri, 1000),
    private_file_name: textVal(p.private_file_name, 300),
    price_steps: stepsVal(p.price_steps),
    capacity: capacityVal(p),
    wyroznienie: highlightVal(p.wyroznienie),
  };
}

const SHOP_COLUMNS = `name, slug, subtitle, description, long_description, price, old_price, category, image_url,
  gallery, featured, active, details, format, duration, spots,
  level, stage, form, audience_tags, promise, for_whom, format_details,
  price_start, price_regular, is_free, status, promo_end_date,
  button_label, checkout_url, next_step, is_featured, sort_order, cover_image, file_url,
  product_type, access_months, private_file_uri, private_file_name, price_steps, bundle_items, capacity, wyroznienie, price_policy, price_actor`;

const SHOP_SELECT = `id, name, slug, subtitle, description, long_description,
  price::float8 AS price, old_price::float8 AS old_price, category, image_url, gallery,
  featured, active, details, format, duration, spots,
  level, stage, form, audience_tags, promise, for_whom, format_details,
  price_start::float8 AS price_start, price_regular::float8 AS price_regular,
  is_free, status, promo_end_date::text AS promo_end_date,
  button_label, checkout_url, next_step, is_featured, sort_order, cover_image, created_date, updated_date,
  to_jsonb(p)->>'release_at' AS release_at, to_jsonb(p)->>'release_note' AS release_note,
  (SELECT COUNT(*)::int FROM public.waitlist w WHERE w.product_id = p.id) AS waitlist_count`;

// Dziennik zmian produktów (28.11.2026) — wpis w mb_log, widoczny w Panelu → Historia zmian. Błąd zapisu nie blokuje zmiany.
const plog = (base44, actor, action, id, summary) => runSql(base44, `INSERT INTO public.mb_log (at, actor, action, object_type, object_id, summary)
  VALUES (now(), ${escStr(String(actor || ""))}, ${escStr(action)}, 'produkt', ${escStr(String(id || ""))}, ${escStr(String(summary || "").slice(0, 300))})`).catch(() => {});

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireAdmin(base44);
    const body = await req.json().catch(() => ({}));

    if (body.action === "price_preview") {
      const proposed = body.product || {};
      const plan = readPricePlan(proposed.price_policy);
      if (proposed.price_policy && !plan) return Response.json({ error: "Plan cenowy ma błędne kwoty lub terminy." }, { status: 400 });
      const today = warsawToday();
      const quote = productQuote(proposed, today);
      const id = String(proposed.id || "");
      let reference = null;
      let history: any[] = [];
      if (id) {
        const [stored] = await runSql(base44, `SELECT p.id, p.product_type, p.created_date, p.status,
          to_jsonb(p)->>'available_at' AS available_at, to_jsonb(p)->>'promo_started_on' AS promo_started_on,
          COALESCE((to_jsonb(p)->>'bez_kodow')::boolean, false) AS bez_kodow
          FROM public.products p WHERE id::text = ${escStr(id)}`, true);
        if (!stored) return Response.json({ error: "Produkt nie istnieje." }, { status: 404 });
        const evidence = await priceEvidenceData(base44, [id]);
        const recorded = evidence.events.get(id) || [];
        history = recorded.slice(-35).reverse().map((row, i, entries) => ({
          ...row, effective_cents: priceAt(row.configuration, warsawToday(new Date(row.observed_at))),
          closed_at: i > 0 ? entries[i - 1].observed_at : null,
        }));
        if (evidence.available && (plan?.kind === "reduction" || quote.phase === "reduction")) {
          const start = plan?.from || stored.promo_started_on || today;
          reference = evidenceAt(stored, start, recorded, evidence.codes);
          if (!reference && !plan && !legacyCodeRisk(stored, moveDay(today, -30), today, evidence.codes)) {
            const days = await omnibusPrices(base44, [id]);
            reference = priceReference(days.get(id) || [], { ...stored, ...proposed }, today);
          }
          if (reference && (plan?.cents ?? quote.cents ?? 0) >= Math.round(reference.price * 100)) reference = null;
        }
      }
      return Response.json({ price_quote: quote, omnibus_reference: reference, history,
        review: (plan?.kind === "reduction" || quote.phase === "reduction") && !reference });
    }

    if (body.action === "list") {
      const products = await runSql(
        base44,
        `SELECT p.id, p.name, p.slug, p.subtitle, p.description, p.long_description,
                p.price::float8 AS price, p.old_price::float8 AS old_price, p.category, p.image_url, p.gallery,
                p.featured, p.active, p.details, p.format, p.duration, p.spots,
                p.level, p.stage, p.form, p.audience_tags, p.promise, p.for_whom, p.format_details,
                p.price_start::float8 AS price_start, p.price_regular::float8 AS price_regular,
                p.is_free, p.status, p.promo_end_date::text AS promo_end_date,
                p.button_label, p.checkout_url, p.next_step, p.is_featured, p.sort_order, p.cover_image, p.file_url,
                p.product_type, p.access_months, p.private_file_uri, p.private_file_name, to_jsonb(p)->>'capacity' AS capacity,
                to_jsonb(p)->'price_steps' AS price_steps, to_jsonb(p)->'price_policy' AS price_policy, to_jsonb(p)->'price_options' AS price_options,
                to_jsonb(p)->'bundle_items' AS bundle_items, COALESCE((to_jsonb(p)->>'show_home')::boolean, FALSE) AS show_home,
                COALESCE((to_jsonb(p)->>'bez_kodow')::boolean, FALSE) AS bez_kodow,
                COALESCE((to_jsonb(p)->>'archiwum')::boolean, FALSE) AS archiwum,
                COALESCE(NULLIF(to_jsonb(p)->>'wyroznienie', ''), 'auto') AS wyroznienie,
                to_jsonb(p)->>'wyroznienie_od' AS wyroznienie_od, to_jsonb(p)->>'available_at' AS available_at,
                to_jsonb(p)->>'powiadom_nowosc_at' AS powiadom_nowosc_at, to_jsonb(p)->>'seria' AS seria,
                -- data premiery: bez niej edytor otwierał się z pustym polem i zapis kasował premierę
                to_jsonb(p)->>'release_at' AS release_at, to_jsonb(p)->>'release_note' AS release_note,
                p.created_date, p.updated_date,
                (SELECT COUNT(*)::int FROM public.waitlist w WHERE w.product_id = p.id) AS waitlist_count,
                -- Wynik produktu (28.11.2026): sprzedaż bez testów — kwota faktycznie zapłacona (rabat zamówienia rozłożony
                -- proporcjonalnie na jego pozycje), posiadacze dostępu, oceny.
                (SELECT json_build_object('units', COALESCE(SUM(z.q), 0)::int, 'value', COALESCE(SUM(z.v), 0)::float8,
                    'value30', COALESCE(SUM(z.v) FILTER (WHERE z.d > now() - interval '30 days'), 0)::float8)
                  FROM (SELECT x.q, CASE WHEN x.v_order > 0 THEN x.v_item * x.total / x.v_order ELSE 0 END AS v, x.d
                        FROM (SELECT COALESCE((it->>'quantity')::int, 1) AS q,
                                COALESCE((it->>'unitPrice')::numeric, 0) * COALESCE((it->>'quantity')::int, 1) / 100 AS v_item,
                                SUM(COALESCE((it->>'unitPrice')::numeric, 0) * COALESCE((it->>'quantity')::int, 1) / 100) OVER (PARTITION BY o.id) AS v_order,
                                COALESCE(o.total, 0)::numeric AS total, o.created_date AS d, it->>'product_id' AS pid
                              FROM public.orders o, jsonb_array_elements(CASE WHEN jsonb_typeof(o.items::jsonb) = 'array' THEN o.items::jsonb ELSE '[]'::jsonb END) it
                              WHERE o.status = 'COMPLETED' AND COALESCE(o.total, 0) > 0 AND NOT public.exm_test_order(o)) x
                        WHERE x.pid = p.id::text) z) AS sales,
                (SELECT COUNT(DISTINCT lower(a.data->>'user_email'))::int FROM public.exm_access a
                  WHERE a.data->>'product_id' = p.id::text AND COALESCE((a.data->>'revoked')::boolean, false) = false
                    AND COALESCE((a.data->>'is_sample')::boolean, false) = false AND NOT public.exm_test_email(a.data->>'user_email')
                    AND (COALESCE(a.data->>'valid_until', '') = '' OR (a.data->>'valid_until')::timestamptz > now())) AS holders,
                (SELECT json_build_object('avg', ROUND(AVG(r.rating)::numeric, 1)::float8, 'n', COUNT(*)::int)
                  FROM public.product_reviews r WHERE r.product_id = p.id::text AND r.status = 'opublikowana') AS rating
         FROM public.products p
         ORDER BY p.level ASC NULLS LAST, p.sort_order ASC NULLS LAST, p.created_date DESC
         LIMIT 500`,
        true
      );
      // Licznik „sprzedane / limit” dla produktów z limitem miejsc.
      const seats = await productSeats(base44, (products || []).map((p) => p.id)).catch(() => new Map());
      for (const p of products || []) {
        const s = seats.get(String(p.id));
        if (s) p.seats = s;
        p.price_quote = productQuote(p);
      }
      return Response.json({ products });
    }

    if (body.action === "save") {
      const p = body.product || {};
      const name = String(p.name || "").trim().slice(0, 200);
      if (!name) throw new Error("Produkt musi mieć nazwę");

      let slug = String(p.slug || "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
      if (!slug) slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
      if (!slug) slug = `produkt-${Date.now()}`;

      let plan = readPricePlan(p.price_policy);
      if (p.price_policy != null && !plan) throw new Error("Plan cenowy ma błędne kwoty lub terminy.");
      const actor = escStr(String(user.id) + "/" + crypto.randomUUID());
      let planSql = plan ? `${escStr(JSON.stringify(plan))}::jsonb` : "NULL";
      const price = Number(p.price);
      if (!Number.isFinite(price) || price < 0) throw new Error("Niepoprawna cena");
      const oldPrice = p.old_price === "" || p.old_price === null || p.old_price === undefined ? null : Number(p.old_price);
      if (oldPrice !== null && (!Number.isFinite(oldPrice) || oldPrice < 0)) throw new Error("Niepoprawna cena przekreślona");
      const category = CATEGORIES.includes(p.category) ? p.category : "ebook";

      const optionsSql = optionsVal(p); // walidacja przed zapisem, żeby błąd nie zostawił połowy zmian
      const bundleSql = await bundleVal(base44, p, p.id); // pakiet: składniki sprawdzone przed zapisem
      const v = { ...buildValues(p, name, slug, price, oldPrice, category), bundle_items: bundleSql };

      await runSql(
        base44,
        `ALTER TABLE public.products ADD COLUMN IF NOT EXISTS file_url text, ADD COLUMN IF NOT EXISTS price_steps jsonb, ADD COLUMN IF NOT EXISTS available_at timestamptz, ADD COLUMN IF NOT EXISTS bundle_items jsonb DEFAULT '[]', ADD COLUMN IF NOT EXISTS capacity int, ADD COLUMN IF NOT EXISTS promo_started_on date`
      );

      // Status PRZED zapisem — po nim wiadomo, czy produkt właśnie wychodzi z „wkrótce”.
      let previous = null;
      if (p.id) {
        [previous] = await runSql(base44, `SELECT COALESCE(status, 'dostępny') AS status, price::float8 AS price,
          price_start::float8 AS price_start, price_regular::float8 AS price_regular, promo_end_date::text AS promo_end_date,
          to_jsonb(products)->'price_policy' AS price_policy, active, to_jsonb(products)->>'available_at' AS available_at
          FROM public.products WHERE id = ${escStr(String(p.id))}`, true);
      }
      const prevStatus = previous?.status ?? null;
      const newStatus = p.status && STATUSES.includes(p.status) ? p.status : "dostępny";
      const today = warsawToday();
      const oldPlan = readPricePlan(previous?.price_policy);
      if (!Object.hasOwn(p, "price_policy") && oldPlan) {
        plan = oldPlan;
        planSql = `${escStr(JSON.stringify(oldPlan))}::jsonb`;
      }
      if (JSON.stringify(plan) !== JSON.stringify(oldPlan)) {
        const regularCents = Math.round(Number(p.price_regular ?? price) * 100);
        const sameOffer = !!(oldPlan && plan && oldPlan.kind === plan.kind && oldPlan.from === plan.from && oldPlan.cents === plan.cents);
        if (oldPlan && oldPlan.from <= today && (!oldPlan.through || oldPlan.through >= today)
          && !sameOffer && plan && plan.from !== today) throw new Error("Aby zmienić aktywną cenę, podaj dzisiejszy początek albo ustaw cenę po jej zakończeniu.");
        if (plan && ((!sameOffer && plan.from < today) || p.is_free || p.product_type === "karta"
          || !Number.isFinite(regularCents) || regularCents <= 0)) throw new Error("Wybierz płatny produkt z ceną regularną i aktualny termin.");
        if (plan && (readSteps(p).some((step) => step.do >= plan.from)
          || (v.price_start !== "NULL" && String(p.promo_end_date || "") >= plan.from))) {
          throw new Error("Plan pokrywa się z ustawioną promocją lub drabinką cen.");
        }
        if (plan?.kind === "reduction" && plan.cents >= regularCents) throw new Error("Cena obniżona musi być niższa od regularnej.");
        if (plan?.kind === "increase" && plan.cents <= (oldPlan ? Math.round(unitPrice(previous, today) * 100) : regularCents)) {
          throw new Error("Zaplanowana cena musi być wyższa od obecnej.");
        }
        if (plan?.kind === "launch" && !sameOffer && (previous?.available_at || (previous?.active && previous?.status === "dostępny") || newStatus === "dostępny")) {
          throw new Error("Cenę premierową ustaw dla produktu, który jeszcze nie był dostępny.");
        }
      }
      const scheduledPrice = v.price_start !== "NULL" || v.promo_end_date !== "NULL";
      const priceChanged = !previous || v.price_start !== numVal(previous.price_start)
        || v.price_regular !== numVal(previous.price_regular) || v.promo_end_date !== dateVal(previous.promo_end_date)
        || Number(previous.price) !== price;
      if (!p.is_free && v.price_steps === "NULL" && scheduledPrice && priceChanged
        && (!(Number(v.price_start) > 0 && Number(v.price_start) < Number(p.price_regular ?? price))
          || v.promo_end_date === "NULL" || String(p.promo_end_date) < today)) {
        throw new Error("Podaj cenę promocyjną niższą od regularnej i aktualną datę zakończenia.");
      }

      if (p.id) {
        const previousPlanSql = oldPlan ? `${escStr(JSON.stringify(oldPlan))}::jsonb` : "NULL";
        const savedRows = await runSql(
          base44,
          `UPDATE public.products SET
             name = ${v.name}, slug = ${v.slug}, subtitle = ${v.subtitle}, description = ${v.description},
             long_description = ${v.long_description}, price = ${v.price}, old_price = ${v.old_price},
             category = ${v.category}, image_url = ${v.image_url}, gallery = ${v.gallery},
             featured = ${v.featured}, active = ${v.active}, details = ${v.details},
             format = ${v.format}, duration = ${v.duration}, spots = ${v.spots},
             level = ${v.level}, stage = ${v.stage}, form = ${v.form}, audience_tags = ${v.audience_tags},
             promise = ${v.promise}, for_whom = ${v.for_whom}, format_details = ${v.format_details},
             price_start = ${v.price_start}, price_regular = ${v.price_regular}, is_free = ${v.is_free},
             promo_started_on = CASE
               WHEN ${v.active} IS NOT TRUE OR ${v.status} <> 'dostępny' OR ${v.is_free} IS TRUE
                 OR (${v.price_steps})::jsonb IS NOT NULL OR (${v.price_start})::numeric IS NULL
                 OR (${v.promo_end_date})::date IS NULL OR (${v.promo_end_date})::date < ${escStr(today)}::date THEN NULL
               WHEN active IS NOT TRUE OR COALESCE(status, 'dostępny') <> 'dostępny'
                 OR is_free IS TRUE OR COALESCE(price_steps::text, '[]') NOT IN ('[]', 'null')
                 OR price_start IS DISTINCT FROM (${v.price_start})::numeric
                 OR promo_end_date IS NULL OR promo_end_date < ${escStr(today)}::date THEN ${escStr(today)}::date
               ELSE promo_started_on END,
             status = ${v.status}, promo_end_date = ${v.promo_end_date},
             button_label = ${v.button_label}, checkout_url = ${v.checkout_url}, next_step = ${v.next_step},
             is_featured = ${v.is_featured}, sort_order = ${v.sort_order}, cover_image = ${v.cover_image},
             file_url = ${v.file_url},
             product_type = ${v.product_type}, access_months = ${v.access_months},
             private_file_uri = ${v.private_file_uri}, private_file_name = ${v.private_file_name},
             price_steps = ${v.price_steps},
             price_policy = ${planSql}, price_actor = ${actor},
             bundle_items = ${v.bundle_items},
             capacity = ${v.capacity},
             wyroznienie = ${v.wyroznienie},
             -- Nowość trwa 30 dni od zaznaczenia (25.11.2026): data zapisuje się przy zmianie na „Nowość”.
             wyroznienie_od = CASE WHEN ${v.wyroznienie} = 'nowosc' AND COALESCE(wyroznienie, 'auto') <> 'nowosc' THEN now()
                                   WHEN ${v.wyroznienie} = 'nowosc' THEN COALESCE(wyroznienie_od, now()) ELSE NULL END,
             -- chwila premiery („wkrótce”/ukryty → „dostępny”) — dla powiadomień klientów o nowościach
             available_at = CASE WHEN ${v.status} = 'dostępny' AND COALESCE(status, 'dostępny') <> 'dostępny' THEN now() ELSE available_at END,
             updated_date = now()
           WHERE id = ${escStr(String(p.id))} AND price_policy IS NOT DISTINCT FROM ${previousPlanSql}
           RETURNING id`
        );
        if (!savedRows.length) return Response.json({ error: "Plan cenowy zmienił się w międzyczasie. Otwórz produkt ponownie." }, { status: 409 });
      } else {
        await runSql(
          base44,
          `INSERT INTO public.products
             (id, ${SHOP_COLUMNS}, created_by_id)
           VALUES (gen_random_uuid()::text, ${v.name}, ${v.slug}, ${v.subtitle}, ${v.description}, ${v.long_description}, ${v.price}, ${v.old_price},
                   ${v.category}, ${v.image_url}, ${v.gallery}, ${v.featured}, ${v.active}, ${v.details},
                   ${v.format}, ${v.duration}, ${v.spots},
                   ${v.level}, ${v.stage}, ${v.form}, ${v.audience_tags}, ${v.promise}, ${v.for_whom}, ${v.format_details},
                   ${v.price_start}, ${v.price_regular}, ${v.is_free}, ${v.status}, ${v.promo_end_date},
                   ${v.button_label}, ${v.checkout_url}, ${v.next_step}, ${v.is_featured}, ${v.sort_order}, ${v.cover_image},
                   ${v.file_url}, ${v.product_type}, ${v.access_months}, ${v.private_file_uri}, ${v.private_file_name},
                   ${v.price_steps}, ${v.bundle_items}, ${v.capacity}, ${v.wyroznienie}, ${planSql}, ${actor}, ${escStr(user.id)})`
        );
        await runSql(
          base44,
          `UPDATE public.products SET available_at = now() WHERE slug = ${v.slug} AND available_at IS NULL AND COALESCE(status, 'dostępny') = 'dostępny' AND active = TRUE`
        );
        await runSql(base44, `UPDATE public.products SET wyroznienie_od = now() WHERE slug = ${v.slug} AND wyroznienie = 'nowosc' AND wyroznienie_od IS NULL`);
      }
      await ensureWaitlistCols(base44);
      const rel = p.status === "wkrótce" ? releaseVal(p.release_at) : "NULL";
      await runSql(base44, `UPDATE public.products SET release_at = ${rel}, release_note = ${rel === "NULL" ? "NULL" : textVal(p.release_note, 1500)} WHERE slug = ${v.slug}`);
      await runSql(base44, `ALTER TABLE public.products ADD COLUMN IF NOT EXISTS price_options jsonb`);
      await runSql(base44, `UPDATE public.products SET price_options = ${optionsSql} WHERE slug = ${v.slug}`);
      // Seria (2.12.2026): produkty o tej samej nazwie serii Skarbiec pokazuje razem (filtr serii, link z karty produktu).
      await runSql(base44, `ALTER TABLE public.products ADD COLUMN IF NOT EXISTS seria text`);
      const seria = String(p.seria || "").replace(/\s+/g, " ").trim().slice(0, 80);
      await runSql(base44, `UPDATE public.products SET seria = ${seria ? escStr(seria) : "NULL"} WHERE slug = ${v.slug}`);
      // „Pokaż na stronie głównej” — moduł Skarbca na stronie głównej.
      await runSql(base44, `ALTER TABLE public.products ADD COLUMN IF NOT EXISTS show_home boolean DEFAULT false`);
      await runSql(base44, `UPDATE public.products SET show_home = ${p.show_home ? "TRUE" : "FALSE"} WHERE slug = ${v.slug}`);
      // Pakiet: „bez kodów rabatowych” (kolumna z migracji products_bez_kodow). Inne typy — zawsze FALSE.
      await runSql(base44, `UPDATE public.products SET bez_kodow = ${p.product_type === "pakiet" && p.bez_kodow ? "TRUE" : "FALSE"} WHERE slug = ${v.slug}`);
      // Archiwum (28.11.2026): wycofany produkt — zawsze niewidoczny w sklepie; dostępy klientów bez zmian.
      await runSql(base44, `UPDATE public.products SET archiwum = ${p.archiwum === true ? "TRUE" : "FALSE"}${p.archiwum === true ? ", active = FALSE" : ""} WHERE slug = ${v.slug}`);
      await recordPrices(base44, true).catch(() => {}); // historia cen (Omnibus) od razu po zmianie
      await clearSnap(base44, "products:").catch(() => {}); // katalog w Skarbcu odświeży się przy najbliższym wejściu

      // Premiera „wkrótce” → „dostępny”: cała lista dostaje mail w tle, każda osoba najwyżej raz.
      // Panel od razu wie, ile osób jest w kolejce (waitlist_auto), a wysyłka nie blokuje odpowiedzi.
      let waitlistAuto = 0;
      if (p.id && prevStatus === "wkrótce" && newStatus === "dostępny") {
        waitlistAuto = await waitlistPending(base44, String(p.id)).catch(() => 0);
        if (waitlistAuto > 0) {
          waitUntil(notifyAll(base44, String(p.id), "").catch((e) => console.error("lista: premiera", String(e?.message || e).slice(0, 200))));
        }
      }
      await plog(base44, user?.email, p.id ? "produkt_zmiana" : "produkt_dodany", p.id || "", `${p.id ? "Zmieniono" : "Dodano"} produkt „${String(p.name || "").slice(0, 120)}”`);
      let nowosc = null;
      if (p.powiadom_nowosc === true) {
        nowosc = await notifyNewProduct(base44, v.slug);
        if (nowosc.notify === "wyslano") await plog(base44, user?.email, "produkt_powiadomienie", p.id || "", `Powiadomienie o nowym produkcie „${String(p.name || "").slice(0, 120)}” do ${nowosc.odbiorcy} subskrybentów`);
      }
      // id zapisanego produktu — edytor nowego kursu od razu pokazuje sekcję lekcji (6.12.2026).
      const [saved] = await runSql(base44, `SELECT id FROM public.products WHERE slug = ${v.slug} LIMIT 1`, true).catch(() => []);
      return Response.json({ ok: true, id: p.id || saved?.id || null, waitlist_auto: waitlistAuto, nowosc });
    }

    // Lista oczekujących produktu: kto, kiedy, czy już powiadomiony.
    // Kto ma ten produkt (28.11.2026): aktywne dostępy (bez próbek i kont testowych) + czy osoba ma konto.
    if (body.action === "holders") {
      const id = String(body.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Brak produktu" }, { status: 400 });
      const rows = await runSql(base44, `SELECT lower(a.data->>'user_email') AS email, MIN(a.created_date) AS since,
          string_agg(DISTINCT a.data->>'source', ', ') AS source, MAX(a.data->>'valid_until') AS valid_until,
          EXISTS (SELECT 1 FROM public.exm_user u WHERE lower(u.data->>'email') = lower(a.data->>'user_email')) AS has_account
        FROM public.exm_access a
        WHERE a.data->>'product_id' = ${escStr(id)} AND COALESCE((a.data->>'revoked')::boolean, false) = false
          AND COALESCE((a.data->>'is_sample')::boolean, false) = false AND NOT public.exm_test_email(a.data->>'user_email')
          AND (COALESCE(a.data->>'valid_until', '') = '' OR (a.data->>'valid_until')::timestamptz > now())
        GROUP BY 1, 5 ORDER BY 2 DESC LIMIT 1000`, true);
      return Response.json({ holders: rows });
    }

    if (body.action === "waitlist") {
      const id = String(body.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Brak produktu");
      await ensureWaitlistCols(base44);
      const rows = await runSql(base44, `SELECT email, first_name, created_at::text AS created_at, notified_at::text AS notified_at
        FROM public.waitlist WHERE product_id = ${escStr(id)} ORDER BY created_at ASC LIMIT 5000`, true);
      return Response.json({ rows });
    }

    // Powiadomienie „już dostępne”: partia do 20 osób na wywołanie (panel woła w pętli), każda osoba najwyżej raz.
    if (body.action === "waitlist_notify") {
      const id = String(body.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Brak produktu");
      await requireMail(base44);
      return Response.json(await notifyBatch(base44, id, String(body.note || "").slice(0, 1500).trim()));
    }

    // Okładka AI dla produktów bez własnej okładki (nie-ebooki) — styl marki, bez tekstu.
    if (body.action === "cover_ai") {
      const name = String(body.name || "").slice(0, 200).trim();
      if (!name) throw new Error("Najpierw wpisz nazwę produktu");
      const about = String(body.about || "").slice(0, 600);
      const extra = String(body.hint || "").slice(0, 400);
      const prompt = `Square cover artwork for a product called "${name}" (${String(body.category || "").slice(0, 40)}). ${about} ${extra}
Style: brutalist sanctum — obsidian black, raw stone and concrete textures, dramatic chiaroscuro lighting, accents of aged gold (#C9A24A) and deep burgundy (#BC1E22). Symbolic, cinematic, minimal composition, theme of rebirth and returning to life. Absolutely no text, letters, logos or watermarks.`;
      const r = await base44.asServiceRole.integrations.Core.GenerateImage({ prompt });
      return Response.json({ url: r.url });
    }

    // Kopia produktu (28.11.2026): wszystkie pola, nowy adres „…-kopia”, zawsze ukryta; bez sprzedaży, opinii i listy oczekujących.
    if (body.action === "duplicate") {
      const id = String(body.id || "");
      const [src] = await runSql(base44, `SELECT name, slug FROM public.products WHERE id = ${escStr(id)}`, true);
      if (!src) return Response.json({ error: "Nie ma takiego produktu" }, { status: 404 });
      const base = `${String(src.slug || "produkt").replace(/-kopia(-\d+)?$/, "")}-kopia`;
      const taken = new Set(((await runSql(base44, `SELECT slug FROM public.products WHERE slug LIKE ${escStr(base + "%")}`, true)) || []).map((r) => r.slug));
      let slug = base; let n = 2;
      while (taken.has(slug)) slug = `${base}-${n++}`;
      const newId = crypto.randomUUID();
      const name = `${String(src.name || "").slice(0, 180)} (kopia)`;
      await runSql(base44, `INSERT INTO public.products
        SELECT (jsonb_populate_record(NULL::public.products, to_jsonb(p) || jsonb_build_object(
          'id', ${escStr(newId)}, 'slug', ${escStr(slug)}, 'name', ${escStr(name)}, 'active', false, 'archiwum', false,
          'featured', false, 'is_featured', false, 'show_home', false, 'wyroznienie', 'auto', 'wyroznienie_od', NULL,
          'available_at', NULL, 'release_notify', false, 'created_date', now(), 'updated_date', now(), 'created_by_id', ${escStr(String(user?.id || ""))}))).*
        FROM public.products p WHERE p.id = ${escStr(id)}`);
      await clearSnap(base44, "products:").catch(() => {});
      await plog(base44, user?.email, "produkt_kopia", newId, `Kopia produktu „${String(src.name || "").slice(0, 120)}” → ${slug}`);
      return Response.json({ ok: true, id: newId, slug, name });
    }
    if (body.action === "delete") {
      const id = String(body.id || "");
      if (!id) throw new Error("Brak id produktu");
      const [gone] = await runSql(base44, `SELECT name FROM public.products WHERE id = ${escStr(id)}`, true).catch(() => []);
      await runSql(base44, `DELETE FROM public.products WHERE id = ${escStr(id)}`);
      await plog(base44, user?.email, "produkt_usuniety", id, `Usunięto produkt „${String(gone?.name || id).slice(0, 120)}”`);
      await clearSnap(base44, "products:").catch(() => {});
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Nieznana akcja" }, { status: 400 });
  } catch (error) {
    if (error && error.message === "FORBIDDEN") {
      return Response.json({ error: "Brak dostępu" }, { status: 403 });
    }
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