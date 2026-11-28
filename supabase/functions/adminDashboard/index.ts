import { createClientFromRequest } from "../_shared/compat.ts";
import { googleConnected } from "../_shared/googleCal.ts";
import { ABANDONED_WHERE } from "../_shared/abandoned.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";
import { getSetting } from "../_shared/settings.ts";
import { mailReady, sendMail } from "../_shared/smtp.ts";
import { textToHtml } from "../_shared/mailTexts.ts";
import { cleanFaktury, fakturyToken, FAKTURY_DEFAULT, DOKUMENT_OSOBA } from "../_shared/invoices.ts";
import { freeStats } from "../_shared/freeMaterials.ts";
import { libSettings } from "../_shared/libraryAccess.ts";
import { loadKeys } from "../_shared/booking.ts";
import { monthlyReportData, monthlyReportHtml, sendMonthlyReport } from "../_shared/monthlyReport.ts";
import { emailLayout } from "../_shared/emailLayout.ts";
import { APP_URL as APP_URL_R, loadAppUrl as loadAppUrlR } from "../_shared/settings.ts";

const STATS_SQL = `SELECT
  (SELECT COUNT(*)::int FROM public.events WHERE status = 'Opublikowane' AND start_datetime > now()) AS upcoming_events,
  (SELECT COUNT(*)::int FROM public.registrations r JOIN public.events e ON e.id = r.event_id
     WHERE e.start_datetime > now() AND COALESCE(r.status, '') NOT ILIKE 'wycof%') AS upcoming_registrations,
  (SELECT COUNT(*)::int FROM public.events WHERE status = 'Szkic') AS draft_events,
  (SELECT COALESCE(json_agg(json_build_object('title', title, 'start', start_datetime) ORDER BY start_datetime), '[]'::json)
     FROM public.events WHERE status = 'Opublikowane' AND format = 'Online' AND COALESCE(join_link, '') = ''
       AND start_datetime > now() - interval '3 hours' AND start_datetime < now() + interval '48 hours') AS zoom_missing,
  (SELECT row_to_json(s) FROM (SELECT intro_uri, outro_uri, background_uri FROM public.silence_settings LIMIT 1) s) AS silence,
  (SELECT COUNT(*)::int FROM public.products WHERE active = TRUE AND COALESCE(status, 'dostępny') NOT IN ('wkrótce', 'ukryty')) AS products_available,
  (SELECT COUNT(*)::int FROM public.products WHERE active = TRUE AND status = 'wkrótce') AS products_soon,
  (SELECT COUNT(*)::int FROM public.products WHERE active = FALSE OR status = 'ukryty') AS products_hidden,
  (SELECT COUNT(*)::int FROM public.registrations WHERE created_at > now() - interval '30 days') AS reg_30,
  (SELECT COUNT(*)::int FROM public.orders WHERE COALESCE(total, 0) = 0 AND created_date > now() - interval '30 days') AS downloads_30,
  (SELECT COUNT(*)::int FROM public.silence_sessions WHERE created_at > now() - interval '30 days') AS silence_30,
  (SELECT COUNT(*)::int FROM public.orders o WHERE status = 'COMPLETED' AND COALESCE(total, 0) > 0 AND created_date > now() - interval '30 days' AND NOT public.exm_test_order(o)) AS paid_30,
  (SELECT COUNT(*)::int FROM public.orders o WHERE o.status = 'COMPLETED' AND jsonb_typeof(to_jsonb(o)->'invoice') = 'object'
     AND COALESCE((to_jsonb(o)->'invoice'->>'wystawiona')::boolean, false) = false
     AND COALESCE(to_jsonb(o)->'invoice'->>'bez_faktury', '') <> 'true') AS invoices_todo`; // faktury: także testowe (obowiązek księgowy)

const CONTACTS_SQL = `SELECT * FROM (
  SELECT 'Kontakt' AS source, cm.name, cm.email, NULL::text AS phone, cm.created_date::timestamptz AS at, COALESCE((to_jsonb(cm)->>'pilne')::boolean, false) AS pilne FROM public.contact_messages cm
  UNION ALL SELECT 'Podcast', pa.full_name, pa.email, pa.phone, pa.created_date::timestamptz, COALESCE((to_jsonb(pa)->>'pilne')::boolean, false) FROM public.podcast_applications pa
  UNION ALL SELECT 'Powrót', po.full_name, po.email, po.phone, po.created_date::timestamptz, COALESCE((to_jsonb(po)->>'pilne')::boolean, false) FROM public.powrot_applications po
  UNION ALL SELECT 'Zamówienie', o.buyer_name, o.buyer_email, o.buyer_phone, o.created_date::timestamptz, false FROM public.orders o WHERE NOT public.exm_test_order(o)
  UNION ALL SELECT 'Spotkanie', r.first_name, r.email, NULL, r.created_at::timestamptz, false FROM public.registrations r
  UNION ALL SELECT 'Lista oczekujących', w.first_name, w.email, NULL, w.created_at::timestamptz, false FROM public.waitlist w
  UNION ALL SELECT 'Newsletter', s.name, s.email, NULL, s.created_date::timestamptz, false FROM public.subscribers s
) c WHERE NOT public.exm_test_email(c.email) ORDER BY pilne DESC, at DESC NULLS LAST LIMIT 2000`;

// ============ Gotowość platformy ============
// Lista kontrolna: co jeszcze trzeba ustawić, żeby sprzedaż, maile i spotkania działały.
// Zwracamy WYŁĄCZNIE wartości tak/nie i liczby — nigdy treści kluczy, haseł ani adresów.
// Jedno wywołanie przy otwarciu pulpitu; wynik trzymany 60 s w pamięci instancji.
const READY_SQL = `SELECT
  (SELECT COUNT(*)::int FROM public.events
     WHERE status = 'Opublikowane' AND format = 'Online' AND COALESCE(join_link, '') = ''
       AND start_datetime >= now() AND start_datetime < now() + interval '14 days') AS events_no_link,
  (SELECT COUNT(*)::int FROM public.products
     WHERE active = TRUE AND COALESCE(status, 'dostępny') NOT IN ('wkrótce', 'ukryty')
       AND COALESCE(is_free, false) = FALSE AND product_type IN ('pdf', 'audio', 'wideo')
       AND COALESCE(private_file_uri, '') = '' AND COALESCE(file_url, '') = '') AS products_no_file,
  (SELECT COUNT(*)::int FROM public.bk_types WHERE active = TRUE AND COALESCE(zoom_link, '') = '') AS bk_no_zoom,
  (SELECT mode FROM public.bk_settings WHERE id = 1) AS bk_mode,
  (SELECT COALESCE(google_calendar_id, '') <> '' FROM public.bk_settings WHERE id = 1) AS gcal_used,
  (SELECT google_status FROM public.bk_settings WHERE id = 1) AS gcal_status,
  (SELECT google_error IS NOT NULL FROM public.bk_settings WHERE id = 1) AS gcal_error,
  (SELECT COUNT(*)::int FROM public.orders o
     WHERE o.status = 'COMPLETED' AND COALESCE(o.total, 0) > 0
       AND COALESCE(to_jsonb(o)->>'invoice_id', '') = ''
       AND COALESCE(o.payu_order_id, '') NOT LIKE 'FREE-%'
       AND COALESCE(to_jsonb(o)->'invoice'->>'bez_faktury', '') <> 'true'
       AND o.updated_date < now() - interval '10 minutes'
       AND o.updated_date > now() - interval '7 days') AS invoices_missing,
  (SELECT COUNT(*)::int FROM public.exm_mailqueue q
     WHERE q.data->>'status' = 'blad' AND q.updated_date > now() - interval '14 days') AS mail_errors`;

// Domyślne gotowe odpowiedzi Skrzynki (do zmiany w panelu).
const DEFAULT_TEMPLATES = [
  { name: "Nie widzę maila z materiałami", body: "Dzień dobry {imie},\n\ndziękuję za wiadomość. Wysłałem ponownie link do Twoich materiałów na adres, z którego piszesz. Jeśli nie widzisz go w ciągu kilku minut, zajrzyj proszę do folderu Oferty lub Spam.\n\nPozdrawiam\nDawid" },
  { name: "Faktura", body: "Dzień dobry {imie},\n\ndziękuję za wiadomość. Fakturę przygotuję i wyślę na ten adres w ciągu 2 dni roboczych. Jeśli potrzebujesz innych danych na fakturze, odpisz proszę z nazwą firmy, NIP i adresem.\n\nPozdrawiam\nDawid" },
  { name: "Zwrot / odstąpienie", body: "Dzień dobry {imie},\n\notrzymałem Twoją prośbę. Zwrot przyjmę i zlecę w ciągu 14 dni na to samo konto, z którego przyszła płatność. Dam znać, gdy zostanie wysłany.\n\nPozdrawiam\nDawid" },
  { name: "Dziękuję za wiadomość", body: "Dzień dobry {imie},\n\ndziękuję za Twoją wiadomość. Przeczytałem ją i wrócę z odpowiedzią najpóźniej w ciągu 2 dni.\n\nPozdrawiam\nDawid" },
];

let READY = null, READY_AT = 0;

async function readiness(base44) {
  if (READY && Date.now() - READY_AT < 60000) return READY;
  const [row] = await runSql(base44, READY_SQL, true);
  const [payu, smtp, firma, zoom, fakturyRaw] = (await Promise.all([
    getSetting(base44, "payu").catch(() => null),
    getSetting(base44, "smtp").catch(() => null),
    getSetting(base44, "firma").catch(() => null),
    getSetting(base44, "zoom_staly").catch(() => null),
    getSetting(base44, "faktury").catch(() => null),
  ])) as any[];
  // Kolejka maili: ten sam odczyt co w panelu poczty (kolejka jest krótka — same oczekujące wiadomości).
  const queued = (await base44.asServiceRole.entities.MailQueue
    .filter({ status: "kolejka" }, "created_date", 1000).catch(() => [])).length;
  // Ostatnia kopia zapasowa — tylko data i rozmiar, bez treści.
  const lastBackup = (await base44.asServiceRole.entities.BackupFile
    .filter({ status: "gotowa" }, "-created_date", 1).catch(() => []))[0] || null;
  // Łącznik Google Calendar: sprawdzamy samo połączenie (token zostaje na serwerze).
  const gcalConn = await googleConnected(base44).catch(() => false);

  const mailOk = mailReady(smtp);
  const payuMissing = [["posId", "POS ID"], ["clientId", "Client ID"], ["clientSecret", "Client Secret"], ["secondKey", "klucz drugi"]]
    .filter(([k]) => !payu?.[k]).map(([, l]) => l);
  const firmaMissing = [["nazwa", "nazwa firmy"], ["adres", "adres"], ["nip", "NIP"]]
    .filter(([k]) => !String(firma?.[k] || "").trim()).map(([, l]) => l);

  const hasFixedZoom = !!String(zoom?.link || "").trim();
  const bkOff = String(row?.bk_mode || "off") === "off";
  const bkNoZoom = Number(row?.bk_no_zoom || 0);
  const bkParts = [];
  if (!hasFixedZoom) bkParts.push("brak stałego linku Zoom");
  if (bkNoZoom > 0) bkParts.push(`brak linku w ${bkNoZoom} aktywnych rodzajach (Rezerwacje → Rodzaje i godziny → edytuj rodzaj → „Mój stały link”)`);
  if (bkOff) bkParts.push("rezerwacje wyłączone");

  // 28.11.2026: tylko własne połączenie OAuth — sam zapisany identyfikator kalendarza (np. z czasów Base44) to nie połączenie.
  const gcalConnected = gcalConn;
  const mailErrors = Number(row?.mail_errors || 0);
  const gcalErr = String(row?.gcal_status || "") === "error" || !!row?.gcal_error;
  const eventsNoLink = Number(row?.events_no_link || 0);
  const productsNoFile = Number(row?.products_no_file || 0);
  const backupAt = lastBackup?.created_at || lastBackup?.created_date || null;
  const backupDays = backupAt ? Math.floor((Date.now() - Date.parse(backupAt)) / 86400000) : null;

  // Faktury: włączone + token + nazwa konta = gotowe. Zaległe dokumenty to ostrzeżenie, nie błąd.
  let fak: any;
  try {
    fak = cleanFaktury(fakturyRaw);
  } catch {
    fak = { ...FAKTURY_DEFAULT };
  }
  const fakToken = fakturyToken();
  const fakOn = fak.wlaczona && !!fakToken && !!fak.subdomena;
  const fakMissing = [!fakToken ? "token API" : "", !fak.subdomena ? "nazwa konta" : ""].filter(Boolean).join(", ");
  const invoicesMissing = Number(row?.invoices_missing || 0);

  const items = [
    {
      id: "email",
      title: "Wysyłka e-mail",
      status: !mailOk ? "err" : queued > 0 || mailErrors > 0 ? "warn" : "ok",
      detail: !mailOk
        ? "Nieskonfigurowana albo ostatni test się nie udał — maile czekają w kolejce."
        : mailErrors > 0
        ? `Działa, ale ${mailErrors} ${mailErrors === 1 ? "mail nie został wysłany" : "maile nie zostały wysłane"} z powodu błędu (14 dni) — sprawdź dziennik poczty.`
        : queued > 0
        ? `Działa. W kolejce czeka ${queued} wiadomości.`
        : "Działa, ostatni test udany. Kolejka pusta.",
      to: "/admin/ustawienia",
    },
    {
      id: "payu",
      title: "Płatności PayU",
      status: payuMissing.length ? "err" : "ok",
      detail: payuMissing.length
        ? `Brakuje: ${payuMissing.join(", ")}.`
        : `Klucze ustawione · tryb: ${payu?.env === "sandbox" ? "sandbox (testowy)" : "produkcja"}.`,
      to: "/admin/integracje",
    },
    {
      id: "faktury",
      title: "Faktury (Fakturownia)",
      status: !fak.wlaczona ? "ok" : !fakOn ? "err" : invoicesMissing ? "warn" : "ok",
      detail: !fak.wlaczona
        ? "Wyłączone — faktury wystawiasz ręcznie."
        : !fakOn
        ? `Włączone, ale brakuje: ${fakMissing}.`
        : invoicesMissing
        ? `Działa. ${invoicesMissing} opłaconych zamówień czeka na fakturę — sprawdź Zamówienia.`
        : `Działa · konto ${fak.subdomena} · osoba prywatna: ${DOKUMENT_OSOBA[fak.dokument_osoba]}.`,
      to: "/admin/ustawienia",
    },
    {
      id: "firma",
      title: "Dane firmy",
      status: firmaMissing.length ? "warn" : "ok",
      detail: firmaMissing.length
        ? `Brakuje: ${firmaMissing.join(", ")} — na stronach prawnych widać „…”.`
        : "Nazwa, adres i NIP wypełnione.",
      to: "/admin/ustawienia",
    },
    {
      id: "rezerwacje",
      title: "Rezerwacje i link Zoom",
      status: bkOff ? "warn" : bkParts.length ? "err" : "ok",
      detail: bkParts.length ? `${bkParts.join(", ")}.` : "Stały link Zoom i wszystkie aktywne rodzaje mają link.",
      to: "/admin/rezerwacje",
    },
    {
      id: "google",
      title: "Kalendarz Google",
      status: !gcalConnected ? "warn" : gcalErr ? "warn" : "ok",
      detail: !gcalConnected
        ? "Niepodłączony — rezerwacje nie trafiają do kalendarza."
        : gcalErr
        ? "Podłączony, ale ostatnia synchronizacja zgłosiła błąd."
        : "Podłączony, kalendarz się synchronizuje.",
      to: "/admin/rezerwacje",
    },
    {
      id: "events",
      title: "Spotkania online z linkiem",
      status: eventsNoLink ? "err" : "ok",
      detail: eventsNoLink
        ? `${eventsNoLink} spotkań online bez linku do dołączenia (najbliższe 14 dni).`
        : "Wszystkie najbliższe spotkania online mają link.",
      to: "/admin/spotkania",
    },
    {
      id: "backup",
      title: "Kopia zapasowa danych",
      status: !lastBackup || backupDays > 8 ? "warn" : "ok",
      detail: !lastBackup
        ? "Jeszcze nie ma kopii — powstanie w niedzielę ok. 3:30 albo zrób ją w panelu."
        : `Ostatnia ${backupDays === 0 ? "dziś" : backupDays === 1 ? "wczoraj" : `${backupDays} dni temu`} · ${(Number(lastBackup.size || 0) / 1024 / 1024).toFixed(1)} MB.`,
      to: "/admin/ustawienia",
    },
    {
      id: "products",
      title: "Pliki w płatnych produktach",
      status: productsNoFile ? "err" : "ok",
      detail: productsNoFile
        ? `${productsNoFile} płatnych produktów bez pliku i bez dostępu.`
        : "Wszystkie płatne produkty mają plik albo dostęp.",
      to: "/admin/skarbiec",
    },
  ];

  READY = { items, ok: items.filter((i) => i.status === "ok").length, total: items.length };
  READY_AT = Date.now();
  return READY;
}

// ============ Pulpit w jednym zapytaniu (16.11.2026) ============
// Zamiast ~9 osobnych wywołań z przeglądarki: jedno, a serwer pobiera wszystko równolegle.
// Wynik trzymany 60 s w pamięci instancji („Odśwież” w panelu wysyła fresh: true i omija pamięć).
// Każda część osobno: błąd jednej daje null tylko w tym miejscu, reszta pulpitu działa.
const AGENDA_SQL = `SELECT e.id, e.title, e.slug, e.status, e.format, e.start_datetime,
    to_jsonb(e)->>'duration_minutes' AS duration_minutes, to_jsonb(e)->>'open_minutes' AS open_minutes,
    to_jsonb(e)->>'short_path' AS short_path,
    (SELECT COUNT(*) FROM public.registrations r WHERE r.event_id = e.id AND r.status IN ('Zapisany','Obecny'))::int AS registered,
    (SELECT COUNT(*) FROM public.registrations r WHERE r.event_id = e.id AND r.status = 'Lista rezerwowa')::int AS waitlist
  FROM public.events e
  WHERE e.status IN ('Opublikowane', 'Odwołane') AND e.start_datetime > now() - interval '1 day'
  ORDER BY e.start_datetime LIMIT 50`;

const ORDERS_SQL = `SELECT o.id, o.created_date, o.buyer_name, o.items, o.total::float8 AS total, o.status,
    COALESCE((to_jsonb(o)->>'is_test')::boolean, false) AS is_test
  FROM public.orders o WHERE COALESCE(o.total, 0) > 0 AND NOT public.exm_test_order(o) ORDER BY o.created_date DESC LIMIT 5`;

const ORDER_SUM_SQL = `SELECT
  COALESCE(SUM(total) FILTER (WHERE status = 'COMPLETED' AND created_date >= date_trunc('month', now() AT TIME ZONE 'Europe/Warsaw') AT TIME ZONE 'Europe/Warsaw'), 0)::float8 AS revenue_month,
  COUNT(*) FILTER (WHERE status = 'COMPLETED' AND created_date >= date_trunc('month', now() AT TIME ZONE 'Europe/Warsaw') AT TIME ZONE 'Europe/Warsaw')::int AS paid_month,
  COUNT(*) FILTER (WHERE status = 'COMPLETED' AND COALESCE(to_jsonb(o)->>'fulfill_error', '') <> '')::int AS fulfill_failed
  FROM public.orders o WHERE COALESCE(o.total, 0) > 0 AND NOT public.exm_test_order(o)`;

// „Do zrobienia” — rzeczy czekające na Dawida (28.11.2026). Każda tabela może jeszcze nie istnieć → osobne zapytania z zapasem 0.
const TODO_PARTS = {
  contacts_new: `SELECT COUNT(*)::int AS n FROM public.contact_messages c WHERE COALESCE(to_jsonb(c)->>'status', 'nowa') = 'nowa' AND NOT public.exm_test_email(c.email)`,
  reviews_pending: `SELECT COUNT(*)::int AS n FROM public.product_reviews r WHERE r.status = 'oczekuje'`,
  powrot_decision: `SELECT COUNT(*)::int AS n FROM public.powrot_applications a WHERE to_jsonb(a)->>'status' IN ('nowe', 'ankieta_wypelniona', 'rozmowa_odbyta') AND NOT public.exm_test_email(a.email)`,
  prog_todo: `SELECT COUNT(*)::int AS n FROM public.prog_applications p WHERE p.status IN ('oplacone', 'odbyta') AND NOT public.exm_test_email(p.email)`,
  bounces_7: `SELECT COUNT(DISTINCT lower(email))::int AS n FROM public.mail_undeliverable WHERE created_at > now() - interval '7 days'`,
  // Okazje sprzedażowe (28.11.2026) — liczby do kafla na pulpicie, bez testów.
  chance_abandoned: `SELECT COUNT(*)::int AS n FROM public.orders o WHERE ${ABANDONED_WHERE} AND o.created_date > now() - interval '14 days'`,
  chance_abandoned_sum: `SELECT COALESCE(SUM(o.total), 0)::int AS n FROM public.orders o WHERE ${ABANDONED_WHERE} AND o.created_date > now() - interval '14 days'`,
  chance_expiring: `SELECT COUNT(DISTINCT lower(a.data->>'user_email'))::int AS n FROM public.exm_access a
    WHERE COALESCE((a.data->>'revoked')::boolean, false) = false AND COALESCE(a.data->>'valid_until', '') <> ''
      AND (a.data->>'valid_until')::timestamptz BETWEEN now() AND now() + interval '14 days' AND NOT public.exm_test_email(a.data->>'user_email')`,
  chance_waitlist: `SELECT COUNT(*)::int AS n FROM public.waitlist w JOIN public.products p ON p.id::text = w.product_id::text
    WHERE to_jsonb(w)->>'notified_at' IS NULL AND p.active = TRUE AND COALESCE(p.status, 'dostępny') = 'dostępny'`,
  chance_subs: `SELECT COUNT(*)::int AS n FROM public.subscribers s WHERE s.status = 'active' AND s.created_date > now() - interval '60 days'
    AND NOT public.exm_test_email(s.email)
    AND NOT EXISTS (SELECT 1 FROM public.orders o WHERE lower(o.buyer_email) = lower(s.email) AND o.status = 'COMPLETED' AND COALESCE(o.total, 0) > 0)`,
};
async function todoCounts(base44) {
  const out = {};
  await Promise.all(Object.entries(TODO_PARTS).map(([k, sql]) =>
    runSql(base44, sql, true).then((r) => { out[k] = Number(r?.[0]?.n || 0); }).catch(() => { out[k] = 0; })));
  return out;
}

// Te same reguły co w panelu POWRÓT (surveyState): „do wysłania” = nie wysłano albo link wygasł.
const POWROT_SQL = `SELECT
  COUNT(*) FILTER (WHERE a.created_date >= now() - interval '7 days')::int AS fresh,
  COUNT(*) FILTER (WHERE COALESCE(to_jsonb(a)->>'survey_done_at', '') = '' AND (
    COALESCE(to_jsonb(a)->>'survey_sent_at', '') = ''
    OR COALESCE(to_jsonb(a)->>'survey_expires_at', '') = ''
    OR (to_jsonb(a)->>'survey_expires_at')::timestamptz <= now()))::int AS todo,
  COUNT(*) FILTER (WHERE COALESCE(to_jsonb(a)->>'survey_done_at', '') <> '')::int AS done
  FROM public.powrot_applications a`;

const PODCAST_SQL = `SELECT COUNT(*)::int AS n FROM public.podcast_applications p WHERE to_jsonb(p)->>'status' = 'nowe'`;

let SUMMARY = null, SUMMARY_AT = 0;

async function summary(base44, fresh) {
  if (!fresh && SUMMARY && Date.now() - SUMMARY_AT < 60000) return { ...SUMMARY, cached: true };
  if (fresh) READY_AT = 0;
  const part = (p) => p.catch((e) => { console.error("pulpit:", String(e?.message || e).slice(0, 200)); return null; });
  const [stats, ready, events, orders, orderSum, powrot, podcast, lib, keys, tracks, todo] = await Promise.all([
    part(runSql(base44, STATS_SQL, true).then((r) => r[0] || {})),
    part(readiness(base44)),
    part(runSql(base44, AGENDA_SQL, true)),
    part(runSql(base44, ORDERS_SQL, true)),
    part(runSql(base44, ORDER_SUM_SQL, true).then((r) => r[0] || {})),
    part(runSql(base44, POWROT_SQL, true).then((r) => r[0] || {})),
    part(runSql(base44, PODCAST_SQL, true).then((r) => Number(r[0]?.n || 0))),
    part(libSettings(base44, true)),
    part(loadKeys()),
    part(base44.asServiceRole.entities.SilenceTrack.filter({}, { limit: 200 })),
    part(todoCounts(base44)),
  ]);
  const list = Array.isArray(tracks) ? tracks : tracks?.items || null;
  // Ostrzeżenia Ciszy — te same reguły co w panelu (libUtils.trackWarnings).
  const soundWarnings = list ? list.reduce((n, t) => n + (!t.plik ? 1 : 0)
    + (t.dlugosc_s && t.dlugosc_s < 3600 && t.zapetlaj === false && !t.nastepny_id ? 1 : 0), 0) : null;
  SUMMARY = {
    stats, ready, events,
    orders: orders && orderSum ? { list: orders, summary: orderSum } : null,
    powrot, podcastNew: podcast,
    libOn: lib ? lib.library_mode !== "off" || lib.messages_mode !== "off" : null,
    bookingKeys: keys ? !!keys.ok : null,
    soundWarnings,
    todo,
    at: new Date().toISOString(),
  };
  SUMMARY_AT = Date.now();
  return SUMMARY;
}

const handler = async function (req) {
  try {
    const body0 = await req.clone().json().catch(() => ({}));
    // Rozgrzewanie (co 5 min z harmonogramu): uruchamia instancję, nie zwraca żadnych danych.
    if (body0.action === "warm") return Response.json({ ok: true });
    const base44 = createClientFromRequest(req);
    const me = await requireAdmin(base44);
    const body = body0;
    if (body.action === "summary") {
      return Response.json(await summary(base44, body.fresh === true));
    }
    if (body.action === "readiness") {
      return Response.json(await readiness(base44));
    }
    if (body.action === "contacts") {
      return Response.json({ contacts: await runSql(base44, CONTACTS_SQL, true) });
    }
    // Skrzynka (28.11.2026): wiadomości z formularza Kontakt — treść, status, notatka.
    if (body.action === "inbox") {
      const rows = await runSql(base44, `SELECT id::text AS id, name, email, message, created_date, COALESCE(pilne, false) AS pilne,
          COALESCE(status, 'nowa') AS status, status_at, notatka, public.exm_test_email(email) AS test, COALESCE(replies, '[]'::jsonb) AS replies,
          (SELECT COUNT(*)::int FROM public.contact_messages c2 WHERE lower(c2.email) = lower(c.email)) AS count_from
        FROM public.contact_messages c ORDER BY (COALESCE(status, 'nowa') = 'nowa') DESC, COALESCE(pilne, false) DESC, created_date DESC LIMIT 500`, true);
      return Response.json({ messages: rows || [] });
    }
    // Odpowiedź ze Skrzynki (28.11.2026): mail z adresu strony, zapis w historii wiadomości, status „odpowiedziana”.
    if (body.action === "inbox_reply") {
      const id = String(body.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Brak wiadomości" }, { status: 400 });
      const text = String(body.body || "").trim();
      if (text.length < 2) return Response.json({ error: "Wpisz treść odpowiedzi" }, { status: 400 });
      if (text.length > 8000) return Response.json({ error: "Odpowiedź jest za długa (najwyżej 8000 znaków)" }, { status: 400 });
      const [m] = await runSql(base44, `SELECT id::text AS id, name, email, created_date FROM public.contact_messages WHERE id::text = ${escStr(id)}`, true);
      if (!m?.email) return Response.json({ error: "Wiadomość nie ma adresu e-mail" }, { status: 400 });
      const subject = String(body.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 150) || "Odpowiedź na Twoją wiadomość — exmortis";
      const when = new Date(m.created_date).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Warsaw" });
      await sendMail(base44, { kind: "skrzynka_odpowiedz", ref: id, to: m.email, subject,
        html: textToHtml(text) + `<p style="font-size:12px;opacity:.6;margin-top:28px;">W odpowiedzi na Twoją wiadomość przez stronę exmortis.pl z ${when}. Możesz po prostu odpisać na tego maila.</p>` });
      const entry = { at: new Date().toISOString(), by: me?.email || "", subject, body: text };
      await runSql(base44, `UPDATE public.contact_messages SET replies = COALESCE(replies, '[]'::jsonb) || ${escStr(JSON.stringify([entry]))}::jsonb,
        status = 'odpowiedziana', status_at = now(), updated_date = now() WHERE id::text = ${escStr(id)}`);
      SUMMARY = null;
      return Response.json({ ok: true, reply: entry });
    }
    // Gotowe odpowiedzi (szablony) — app_settings „skrzynka_szablony”; {imie} zamieniane na imię nadawcy.
    if (body.action === "inbox_templates" || body.action === "inbox_templates_save") {
      if (body.action === "inbox_templates_save") {
        const list = (Array.isArray(body.templates) ? body.templates : []).slice(0, 20)
          .map((t) => ({ name: String(t?.name || "").trim().slice(0, 60), body: String(t?.body || "").trim().slice(0, 4000) })).filter((t) => t.name && t.body);
        await runSql(base44, `INSERT INTO public.app_settings (key, value, updated_date) VALUES ('skrzynka_szablony', ${escStr(JSON.stringify(list))}::jsonb, now())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now()`);
        return Response.json({ templates: list });
      }
      const [row] = await runSql(base44, `SELECT value FROM public.app_settings WHERE key = 'skrzynka_szablony'`, true).catch(() => []);
      return Response.json({ templates: Array.isArray(row?.value) ? row.value : DEFAULT_TEMPLATES });
    }
    // Tablica „Klienci indywidualni” (28.11.2026): zgłoszenia POWRÓT i Rozmowy na progu w jednym lejku + najbliższe sesje.
    if (body.action === "individual") {
      const part = (sql) => runSql(base44, sql, true).catch(() => []);
      const [powrot, prog, sessions] = await Promise.all([
        part(`SELECT id::text AS id, full_name AS name, email, COALESCE(status, 'nowe') AS status, COALESCE(status_at, created_date) AS since, created_date, COALESCE(pilne, false) AS pilne
          FROM public.powrot_applications WHERE NOT public.exm_test_email(email) ORDER BY created_date DESC LIMIT 300`),
        part(`SELECT id::text AS id, full_name AS name, email, status, COALESCE(status_at, created_date) AS since, created_date
          FROM public.prog_applications WHERE NOT public.exm_test_email(email) ORDER BY created_date DESC LIMIT 300`),
        part(`SELECT b.starts_at, b.status, t.name AS type FROM public.bk_bookings b LEFT JOIN public.bk_types t ON t.id = b.type_id
          WHERE b.starts_at > now() AND b.status = 'POTWIERDZONA' ORDER BY b.starts_at LIMIT 10`),
      ]);
      return Response.json({ powrot, prog, sessions });
    }

    if (body.action === "inbox_update") {
      const id = String(body.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Brak wiadomości" }, { status: 400 });
      const sets = [];
      if (body.status !== undefined) {
        if (!["nowa", "w_toku", "odpowiedziana", "zamknieta"].includes(String(body.status))) return Response.json({ error: "Nieznany status" }, { status: 400 });
        sets.push(`status = ${escStr(String(body.status))}`, "status_at = now()");
      }
      if (body.notatka !== undefined) sets.push(`notatka = ${body.notatka ? escStr(String(body.notatka).slice(0, 4000)) : "NULL"}`);
      if (!sets.length) return Response.json({ ok: true });
      await runSql(base44, `UPDATE public.contact_messages SET ${sets.join(", ")}, updated_date = now() WHERE id::text = ${escStr(id)}`);
      SUMMARY = null; // licznik „Do zrobienia” od razu aktualny
      return Response.json({ ok: true });
    }
    // Raport miesięczny (28.11.2026): podgląd (bieżący albo poprzedni miesiąc) i wysyłka do siebie teraz.
    if (body.action === "monthly_report") {
      const current = body.current === true;
      if (body.send === true) return Response.json({ ok: true, ...(await sendMonthlyReport(base44, current)) });
      await loadAppUrlR(base44).catch(() => {});
      const d = await monthlyReportData(base44, current);
      const firma = await getSetting(base44, "firma").catch(() => null);
      return Response.json({ label: d.label, html: emailLayout(monthlyReportHtml(d, APP_URL_R), { firma, kind: "raport_miesieczny" }) });
    }
    // Kalendarz treści (28.11.2026): spotkania, kampanie, premiery, odcinki podcastu i rezerwacje w jednym miesiącu (bez danych klientów).
    if (body.action === "calendar") {
      const m = /^\d{4}-\d{2}$/.test(String(body.month || "")) ? String(body.month) : new Date().toISOString().slice(0, 7);
      const A = `(${escStr(m + "-01")}::date::timestamp AT TIME ZONE 'Europe/Warsaw')`;
      const Z = `((${escStr(m + "-01")}::date + interval '1 month')::timestamp AT TIME ZONE 'Europe/Warsaw')`;
      const part = (sql) => runSql(base44, sql, true).catch(() => []);
      const [events, campaigns, releases, podcast, bookings] = await Promise.all([
        part(`SELECT 'spotkanie' AS kind, e.title, e.start_datetime AS at, e.status, e.slug,
            (SELECT COUNT(*)::int FROM public.registrations r WHERE r.event_id = e.id AND r.status IN ('Zapisany','Obecny')) AS n
          FROM public.events e WHERE e.start_datetime >= ${A} AND e.start_datetime < ${Z} AND e.title !~ '\\mTEST\\M' ORDER BY e.start_datetime`),
        part(`SELECT 'kampania' AS kind, c.subject AS title, COALESCE(c.sent_date, c.scheduled_at, c.created_date) AS at, c.status, c.sent_count AS n
          FROM public.campaigns c WHERE COALESCE(c.sent_date, c.scheduled_at) >= ${A} AND COALESCE(c.sent_date, c.scheduled_at) < ${Z} AND COALESCE(c.subject, '') !~ '\\mTEST\\M'`),
        part(`SELECT 'premiera' AS kind, p.name AS title, COALESCE(to_jsonb(p)->>'release_at', p.available_at::text)::timestamptz AS at, p.status, p.slug
          FROM public.products p WHERE NOT COALESCE(p.archiwum, false) AND p.name !~ '\\mTEST\\M' AND p.name !~* 'test\\s*sprzeda'
            AND COALESCE(to_jsonb(p)->>'release_at', p.available_at::text)::timestamptz >= ${A}
            AND COALESCE(to_jsonb(p)->>'release_at', p.available_at::text)::timestamptz < ${Z}`),
        part(`SELECT 'podcast' AS kind, x.data->>'tytul' AS title, (x.data->>'publikacja')::timestamptz AS at, x.data->>'status' AS status, x.data->>'slug' AS slug
          FROM public.exm_podcastepisode x WHERE COALESCE(x.data->>'publikacja', '') <> ''
            AND (x.data->>'publikacja')::timestamptz >= ${A} AND (x.data->>'publikacja')::timestamptz < ${Z}`),
        part(`SELECT 'rezerwacja' AS kind, COALESCE(t.name, 'Rezerwacja') AS title, b.starts_at AS at, b.status
          FROM public.bk_bookings b LEFT JOIN public.bk_types t ON t.id = b.type_id
          WHERE b.starts_at >= ${A} AND b.starts_at < ${Z} AND b.status IN ('POTWIERDZONA', 'ODBYTA') AND NOT public.exm_test_email(b.email)`),
      ]);
      const items = [...events, ...campaigns, ...releases, ...podcast, ...bookings].filter((x) => x.at).sort((a, b) => String(a.at).localeCompare(String(b.at)));
      return Response.json({ month: m, items });
    }
    // Dziennik błędów stron (28.11.2026): chwila „przejrzane do…” — wspólna dla wszystkich urządzeń administratora.
    if (body.action === "errors_seen") {
      if (body.set === true) {
        await runSql(base44, `INSERT INTO public.app_settings (key, value, updated_date) VALUES ('bledy_przejrzane', jsonb_build_object('at', now(), 'by', ${escStr(me?.email || "")}), now())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now()`);
      }
      const [row] = await runSql(base44, `SELECT value->>'at' AS at FROM public.app_settings WHERE key = 'bledy_przejrzane'`, true).catch(() => []);
      return Response.json({ at: row?.at || null });
    }
    // Darmowe materiały: tylko agregaty (bez e-maili, bez IP).
    if (body.action === "free_stats") {
      return Response.json(await freeStats(base44));
    }
    const rows = await runSql(base44, STATS_SQL, true);
    return Response.json({ stats: rows[0] || {} });
  } catch (error) {
    const forbidden = error.message === "FORBIDDEN";
    return Response.json({ error: forbidden ? "Brak dostępu" : error.message }, { status: forbidden ? 403 : 500 });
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