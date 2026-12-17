import { createClientFromRequest } from "../_shared/compat.ts";
import { cancelRegTicket, regTicket } from "../_shared/tickets.ts";
import { waitUntil } from "../_shared/shim.ts";
import { runSql, escStr, textField, requireAdmin } from "../_shared/supabase.ts";
import { getSetting, loadAppUrl } from "../_shared/settings.ts";
import { clearSnap } from "../_shared/snapshot.ts";
import {
  sendBroadcastMail,
  sendCancelledMail,
  sendSpotFreedMail,
  sendReminderMail,
  sendRecordingMail,
  sendRescheduleMail,
} from "../_shared/events.ts";
import { requireMail, inPool } from "../_shared/smtp.ts";

// Administracja wydarzeniami: lista, szczegóły z uczestnikami, zapis/edycja,
// duplikacja, powtarzanie (Wieczory powrotu), odwołanie, usuwanie, obecność,
// awans z listy rezerwowej, przypomnienie „teraz", wysyłka nagrania,
// usuwanie danych uczestnika i wiadomości do zapisanych.

const EVENT_TYPES = [
  "Spotkanie otwarte",
  "Wieczór powrotu",
  "Live",
  "Webinar",
  "Warsztat",
  "Warsztat online",
  "Krąg",
  "Retreat",
  "Spotkanie stacjonarne",
  "Inne",
];
const FORMATS = ["Online", "Stacjonarnie"];
const REG_TYPES = ["Zapis na stronie", "Link zewnętrzny", "Bez zapisu"];
const STATUSES = ["Opublikowane", "Szkic", "Odwołane"];
const STAGES = ["Śmierć", "Próg", "Powrót", "Inny", "Wszystkie"];

const pick = (list, value, fallback) => (list.includes(value) ? value : fallback);

function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}

function numOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function dtOrNull(v) {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

function escDt(v) {
  const iso = dtOrNull(v);
  return iso ? `${escStr(iso)}::timestamptz` : "NULL";
}

// Dodatkowe kolumny modułu spotkań (idempotentnie).
// Okładka: źródło + kadry (adresy https), opis, punkt skupienia, przyciemnienie.
function cleanCover(c) {
  if (!c || typeof c !== "object" || !c.src) return null;
  const url = (u) => (typeof u === "string" && /^https:\/\//.test(u) ? u.slice(0, 1000) : null);
  const num = (v, min, max, d) => Math.min(max, Math.max(min, Number.isFinite(Number(v)) ? Number(v) : d));
  const crops = {};
  for (const k of ["wide", "tall", "tile", "og", "mail"]) if (url(c.crops?.[k])) crops[k] = url(c.crops[k]);
  return {
    src: url(c.src), alt: String(c.alt || "").trim().slice(0, 300),
    fx: num(c.fx, 0, 1, 0.5), fy: num(c.fy, 0, 1, 0.5), dim: num(c.dim, 0, 80, 45),
    source: c.source === "szablon" ? "szablon" : "wgrana", variant: num(c.variant, 0, 2, 0), crops,
  };
}

export async function ensureEventColumns(base44) {
  await runSql(
    base44,
    `ALTER TABLE public.events
       ADD COLUMN IF NOT EXISTS cancel_reason text,
       ADD COLUMN IF NOT EXISTS registration_deadline timestamptz,
       ADD COLUMN IF NOT EXISTS recording_until timestamptz,
       ADD COLUMN IF NOT EXISTS mailing_group text,
       ADD COLUMN IF NOT EXISTS what_registered text,
       ADD COLUMN IF NOT EXISTS join_password text,
       ADD COLUMN IF NOT EXISTS cover jsonb,
       ADD COLUMN IF NOT EXISTS tickets boolean DEFAULT false,
       ADD COLUMN IF NOT EXISTS ticket_template jsonb,
       ADD COLUMN IF NOT EXISTS open_minutes int DEFAULT 15,
       ADD COLUMN IF NOT EXISTS zoom_faq boolean DEFAULT true,
       ADD COLUMN IF NOT EXISTS kto_prowadzi boolean DEFAULT true,
       ADD COLUMN IF NOT EXISTS short_path text,
       ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'exlive'`
  );
}

// Godzina 20:00 w Europe/Warsaw dla danego dnia → ISO.
function warsawEvening(y, m, day) {
  for (const off of [2, 1]) {
    const d = new Date(
      `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}T20:00:00+0${off}:00`
    );
    const parts = {};
    for (const p of new Intl.DateTimeFormat("pl-PL", {
      timeZone: "Europe/Warsaw",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(d)) {
      parts[p.type] = p.value;
    }
    if (
      Number(parts.year) === y &&
      Number(parts.month) === m &&
      Number(parts.day) === day &&
      `${parts.hour}:${parts.minute}` === "20:00"
    ) {
      return d.toISOString();
    }
  }
  return new Date(`${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}T19:00:00Z`).toISOString();
}

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    await loadAppUrl(base44);
    await requireAdmin(base44);
    const body = await req.json().catch(() => ({}));
    if (body.action !== "list" && body.action !== "get" && body.action !== "listyMetryki") await clearSnap(base44, "events");

    // --- Listy powrotu: zagregowane wskaźniki potwierdzeń (10.12.2026) ---
    // Wyłącznie liczby. (1) Zgody z zapisów na spotkania — liczone na żywo z danych, które i tak są przechowywane
    // (zapisy + baza Listy); „wygasłe” = zgoda bez rekordu w bazie Listy (niepotwierdzone, usunięte po 7 dniach).
    // (2) Wszystkie zapisy na Listy od wdrożenia liczników — dzienne sumy z site_stats (zdarzenia listy_*), bez adresów.
    if (body.action === "listyMetryki") {
      const dni = [7, 30, 90, 3650].includes(Number(body.dni)) ? Number(body.dni) : 30;
      const od = `now() - interval '${dni} days'`;
      const [sp] = await runSql(base44, `WITH z AS (
          SELECT DISTINCT lower(email) AS e FROM public.registrations WHERE listy_zgoda_at IS NOT NULL AND listy_zgoda_at > ${od})
        SELECT count(*)::int AS zgody,
          count(*) FILTER (WHERE s.status IN ('active','unsubscribed') AND s.confirmed_at IS NOT NULL)::int AS potwierdzone,
          count(*) FILTER (WHERE s.status = 'pending')::int AS oczekujace,
          count(*) FILTER (WHERE s.id IS NULL)::int AS wygasle
        FROM z LEFT JOIN public.subscribers s ON lower(s.email) = z.e`, true);
      const lic = await runSql(base44, `SELECT replace(name, 'listy_', '') AS name, sum(n)::int AS n FROM public.site_stats WHERE kind = 'zdarzenie' AND name IN ('listy_zgoda','listy_potwierdzenie','listy_wygasle') AND day > (now() AT TIME ZONE 'Europe/Warsaw')::date - ${dni} GROUP BY name`, true).catch(() => []);
      const L = Object.fromEntries(lic.map((r) => [r.name, r.n]));
      const [cal] = await runSql(base44, `SELECT count(*) FILTER (WHERE status = 'pending')::int AS oczekujace,
          count(*) FILTER (WHERE status = 'active')::int AS aktywni,
          count(*) FILTER (WHERE confirmed_at > ${od})::int AS potwierdzone_okres
        FROM public.subscribers`, true);
      const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
      return Response.json({
        dni,
        spotkania: { ...sp, wspolczynnik: pct(sp.potwierdzone, sp.zgody) },
        wszystkie: { zgody: L.zgoda || 0, wygasle: L.wygasle || 0, potwierdzone: cal.potwierdzone_okres, oczekujace: cal.oczekujace, aktywni: cal.aktywni,
          wspolczynnik: pct(cal.potwierdzone_okres, L.zgoda || 0), liczniki_od: "2026-12-10" },
      });
    }

    // --- Lista wydarzeń z licznikami zapisów ---
    if (body.action === "list") {
      await ensureEventColumns(base44);
      const rows = await runSql(
        base44,
        `SELECT e.*,
           (SELECT COUNT(*) FROM public.registrations r
             WHERE r.event_id = e.id AND r.status IN ('Zapisany','Obecny'))::int AS registered,
           (SELECT COUNT(*) FROM public.registrations r
             WHERE r.event_id = e.id AND r.status = 'Lista rezerwowa')::int AS waitlist,
           (SELECT COUNT(*) FROM public.registrations r
             WHERE r.event_id = e.id AND (r.joined_at IS NOT NULL OR r.status = 'Obecny'))::int AS attended
         FROM public.events e
         ORDER BY COALESCE(e.start_datetime, e.created_at) DESC`,
        true
      );
      // Bilety: sprzedane i wykorzystane (tabela powstaje przy pierwszym użyciu biletów — wcześniej zera).
      const tk = await runSql(base44, `SELECT event_id, count(*) FILTER (WHERE status <> 'anulowany')::int AS sold,
          count(*) FILTER (WHERE status = 'wykorzystany')::int AS checked FROM public.event_tickets GROUP BY event_id`, true).catch(() => []);
      const tkBy = new Map((tk || []).map((r) => [String(r.event_id), r]));
      for (const e of rows || []) { const t = tkBy.get(String(e.id)); e.tickets_sold = t?.sold || 0; e.tickets_checked = t?.checked || 0; }
      return Response.json({ events: rows || [] });
    }

    // --- EXLIVE (17.12.2026): wysyłki spotkania — liczby wg rodzaju i stanu oraz ostatnie błędy (adresy zamaskowane) ---
    if (body.action === "exliveMails") {
      const id = String(body.id || "");
      if (!id) return Response.json({ error: "Brak id" }, { status: 400 });
      const refs = `(SELECT id::text FROM public.registrations WHERE event_id = ${escStr(id)})`;
      const [sum, errs] = await Promise.all([
        runSql(base44, `SELECT data->>'kind' AS kind, data->>'status' AS status, COUNT(*)::int AS n, MAX(created_date) AS last
           FROM public.exm_mailqueue WHERE data->>'ref' IN ${refs} GROUP BY 1, 2 ORDER BY 1, 2`, true),
        runSql(base44, `SELECT data->>'to_email' AS email, data->>'kind' AS kind, data->>'status' AS status, LEFT(COALESCE(data->>'blad', ''), 200) AS blad, created_date AS at
           FROM public.exm_mailqueue WHERE data->>'ref' IN ${refs} AND data->>'status' IN ('blad', 'kolejka') ORDER BY created_date DESC LIMIT 20`, true),
      ]);
      const mask = (e: string) => { const [u, d] = String(e || "").split("@"); return d ? `${u.slice(0, 2)}***@${d}` : "***"; };
      return Response.json({ summary: sum || [], problems: (errs || []).map((r: any) => ({ ...r, email: mask(r.email) })) });
    }

    // --- EXLIVE (17.12.2026): statystyki spotkania — same liczby, bez treści rozmów i bez danych osób ---
    if (body.action === "exliveStats") {
      const id = String(body.id || "");
      if (!id) return Response.json({ error: "Brak id" }, { status: 400 });
      const q = (sql: string) => runSql(base44, sql, true).then((r) => r?.[0] || {}).catch(() => ({}));
      const ev = escStr(id);
      const rooms = `(SELECT id FROM public.video_rooms WHERE event_id = ${ev})`;
      const [reg, room, ses, msg, poll, pres, extra] = await Promise.all([
        q(`SELECT COUNT(*) FILTER (WHERE r.status IN ('Zapisany','Obecny'))::int AS registered,
             COUNT(*) FILTER (WHERE r.joined_at IS NOT NULL OR r.status = 'Obecny')::int AS attended,
             COUNT(*) FILTER (WHERE r.joined_at IS NOT NULL AND r.joined_at < e.start_datetime)::int AS j_before,
             COUNT(*) FILTER (WHERE r.joined_at >= e.start_datetime AND r.joined_at < e.start_datetime + interval '10 minutes')::int AS j_0_10,
             COUNT(*) FILTER (WHERE r.joined_at >= e.start_datetime + interval '10 minutes' AND r.joined_at < e.start_datetime + interval '30 minutes')::int AS j_10_30,
             COUNT(*) FILTER (WHERE r.joined_at >= e.start_datetime + interval '30 minutes')::int AS j_after_30
           FROM public.events e LEFT JOIN public.registrations r ON r.event_id = e.id WHERE e.id = ${ev}`),
        q(`SELECT MIN(started_at) AS started_at, MAX(ended_at) AS ended_at, COUNT(*)::int AS rooms FROM public.video_rooms WHERE event_id = ${ev}`),
        q(`SELECT COUNT(DISTINCT registration_id) FILTER (WHERE admitted)::int AS reg_in,
             COUNT(DISTINCT guest_id) FILTER (WHERE admitted)::int AS guests_in,
             COUNT(*) FILTER (WHERE kicked)::int AS removed
           FROM public.studio_room_sessions WHERE room_id IN ${rooms} AND admin_user_id IS NULL`),
        q(`SELECT COUNT(*) FILTER (WHERE message_type = 'chat')::int AS chat, COUNT(*) FILTER (WHERE message_type = 'question')::int AS questions,
             COUNT(*) FILTER (WHERE message_type = 'reaction')::int AS reactions, COUNT(DISTINCT user_id)::int AS writers
           FROM public.video_room_messages WHERE room_id IN ${rooms}`),
        q(`SELECT COUNT(DISTINCT p.id)::int AS polls, COUNT(v.voter)::int AS votes, COUNT(DISTINCT v.voter)::int AS voters
           FROM public.studio_polls p LEFT JOIN public.studio_poll_votes v ON v.poll_id = p.id WHERE p.room_id IN ${rooms}`),
        // Obecność minutowa (studio_presence): czas obecności i maks. jednocześnie — bez prowadzącego. Brak tabeli = puste pola.
        q(`WITH p AS (SELECT user_id, minute FROM public.studio_presence WHERE room_id IN ${rooms} AND NOT is_host),
             u AS (SELECT user_id, COUNT(*) AS m FROM p GROUP BY user_id),
             t AS (SELECT minute, COUNT(*) AS n FROM p GROUP BY minute)
           SELECT (SELECT COUNT(*) FROM u)::int AS unique_in, (SELECT ROUND(AVG(m))::int FROM u) AS avg_minutes,
             (SELECT MAX(n)::int FROM t) AS max_concurrent, (SELECT MIN(minute) FROM t WHERE n = (SELECT MAX(n) FROM t)) AS peak_at`),
        // Kliknięcia w przycisk akcji (anonimowy licznik dzienny site_stats) i prośby o rozmowę — w dniu spotkania (czas polski).
        q(`WITH d AS (SELECT (start_datetime AT TIME ZONE 'Europe/Warsaw')::date AS day, start_datetime AS s FROM public.events WHERE id = ${ev})
           SELECT (SELECT COALESCE(SUM(n), 0)::int FROM public.site_stats, d WHERE kind = 'zdarzenie' AND name LIKE 'exlive_akcja%' AND site_stats.day = d.day) AS cta_clicks,
             (SELECT COUNT(*)::int FROM public.contact_messages c, d WHERE c.message LIKE '[Prośba o rozmowę]%'
                AND c.created_date >= d.s - interval '2 hours' AND c.created_date < d.s + interval '2 days') AS contact_requests`),
      ]);
      return Response.json({ stats: { ...reg, ...room, ...ses, ...msg, ...poll, ...pres, ...extra } });
    }

    // --- Szczegóły wydarzenia + uczestnicy ---
    if (body.action === "get") {
      const id = String(body.id || "");
      const evRows = await runSql(base44, `SELECT * FROM public.events WHERE id = ${escStr(id)}`, true);
      const parts = await runSql(
        base44,
        `SELECT id, first_name, email, question_for_dawid, status, source, created_at, to_jsonb(r)->>'joined_at' AS joined_at
         FROM public.registrations r WHERE event_id = ${escStr(id)}
         ORDER BY created_at ASC`,
        true
      );
      // Znacznik „mail niewysłany”: potwierdzenie zapisu w kolejce albo z błędem.
      const ids = (parts || []).map((p) => p.id);
      const pending = ids.length
        ? await base44.asServiceRole.entities.MailQueue.filter({ kind: "zapis", ref: { $in: ids }, status: { $in: ["kolejka", "blad"] } }, "-created_date", 1000)
        : [];
      const unsent = new Set(pending.map((m) => m.ref));
      for (const p of parts || []) p.mail_unsent = unsent.has(p.id);
      return Response.json({ event: (evRows && evRows[0]) || null, participants: parts || [] });
    }

    // --- Zapis nowego lub istniejącego wydarzenia ---
    if (body.action === "save") {
      await ensureEventColumns(base44);
      const ev = body.event;
      if (!ev || typeof ev !== "object") {
        return Response.json({ error: "Brak danych wydarzenia" }, { status: 400 });
      }
      const title = textField(ev, "title", { max: 200 });
      const manualSlug = typeof ev.slug === "string" && ev.slug.trim() !== "";
      let slug = (manualSlug ? ev.slug.trim() : slugify(title)).slice(0, 200);
      // Zajęty adres (3.12.2026): wpisany ręcznie — czytelny komunikat; utworzony z tytułu — dopisujemy datę spotkania,
      // a gdy i ta jest zajęta — krótki losowy dopisek. Wcześniej zapis kończył się błędem bazy „duplicate key”.
      {
        const taken = async (s: string) => (await runSql(base44, `SELECT 1 FROM public.events WHERE slug = ${escStr(s)}${ev.id ? ` AND id <> ${escStr(String(ev.id))}` : ""} LIMIT 1`, true)).length > 0;
        if (await taken(slug)) {
          if (manualSlug) throw new Error("Ten adres ma już inne spotkanie — zmień go (np. dopisz datę) albo zostaw pole puste.");
          const d = ev.start_datetime ? new Date(ev.start_datetime) : null;
          const day = d && !isNaN(d.getTime()) ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(d) : "";
          let next = day ? `${slug.slice(0, 188)}-${day}` : "";
          if (!next || await taken(next)) next = `${slug.slice(0, 190)}-${crypto.randomUUID().slice(0, 6)}`;
          slug = next;
        }
      }
      const subtitle = textField(ev, "subtitle", { required: false, max: 500 });
      const event_type = pick(EVENT_TYPES, ev.event_type, "Spotkanie otwarte");
      const format = pick(FORMATS, ev.format, "Online");
      const duration = Math.max(5, Math.round(Number(ev.duration_minutes) || 60));
      const location = textField(ev, "location", { required: false, max: 300 });
      const description = textField(ev, "description", { required: false, max: 20000 });
      const for_whom = textField(ev, "for_whom", { required: false, max: 300 });
      const price = Math.max(0, Number(ev.price) || 0);
      const checkout_url = textField(ev, "checkout_url", { required: false, max: 500 });
      const capacity = numOrNull(ev.capacity);
      const registration_type = pick(REG_TYPES, ev.registration_type, "Zapis na stronie");
      const external_url = textField(ev, "external_url", { required: false, max: 1000 });
      const join_link = textField(ev, "join_link", { required: false, max: 1000 });
      const join_password = textField(ev, "join_password", { required: false, max: 100 });
      const recording_url = textField(ev, "recording_url", { required: false, max: 1000 });
      const what_registered = textField(ev, "what_registered", { required: false, max: 500 });
      const mailing_group = textField(ev, "mailing_group", { required: false, max: 200 });
      const cancel_reason = textField(ev, "cancel_reason", { required: false, max: 1000 });
      const stage = pick(STAGES, ev.stage, "Wszystkie");
      const cover = cleanCover(ev.cover);
      const cover_image = cover?.crops?.wide || textField(ev, "cover_image", { required: false, max: 1000 });
      if (cover && !cover.alt) throw new Error("Dodaj opis okładki (tekst alternatywny).");
      const status = pick(STATUSES, ev.status, "Szkic");
      if (format === "Online" && join_link && !/^https:\/\/([a-z0-9-]+\.)*zoom\.us\//i.test(join_link)) throw new Error("To nie wygląda na link do Zoom");
      const open_minutes = Math.min(120, Math.max(0, Math.round(Number(ev.open_minutes ?? 15))));
      const zoom_faq = ev.zoom_faq !== false;
      const kto_prowadzi = ev.kto_prowadzi !== false;
      const short_path = String(ev.short_path || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 80);
      // Platforma (17.12.2026): EXLIVE (własny pokój) albo Zoom awaryjnie. Brak pola = bez zmiany (starsze formularze).
      const platform = ev.platform === "zoom" ? "zoom" : ev.platform === "exlive" ? "exlive" : null;

      let startSql = "NULL";
      if (ev.start_datetime) {
        const d = new Date(ev.start_datetime);
        if (isNaN(d.getTime())) throw new Error("Niepoprawna data");
        startSql = `${escStr(d.toISOString())}::timestamptz`;
      }

      // Walidacja przy publikacji.
      if (status === "Opublikowane") {
        if (!ev.start_datetime) throw new Error("Ustaw datę, zanim opublikujesz wydarzenie.");
        if (new Date(ev.start_datetime) < new Date()) throw new Error("Data nie może być w przeszłości.");
        if (price > 0 && !checkout_url && !(ev.tickets === true && format !== "Online")) {
          throw new Error("Wydarzenie płatne wymaga ceny i linku płatności.");
        }
      }

      const cols = `title, slug, subtitle, event_type, format, start_datetime, duration_minutes,
        location, description, for_whom, price, checkout_url, capacity, registration_type,
        external_url, join_link, join_password, recording_url, recording_until,
        registration_deadline, what_registered, mailing_group, stage, cover_image,
        cancel_reason, status, cover, open_minutes, zoom_faq, short_path, tickets, kto_prowadzi${platform ? ", platform" : ""}`;
      const vals = `${escStr(title)}, ${escStr(slug)}, ${subtitle ? escStr(subtitle) : "NULL"},
        ${escStr(event_type)}, ${escStr(format)}, ${startSql}, ${duration},
        ${location ? escStr(location) : "NULL"}, ${description ? escStr(description) : "NULL"},
        ${for_whom ? escStr(for_whom) : "NULL"}, ${price}, ${checkout_url ? escStr(checkout_url) : "NULL"},
        ${capacity === null ? "NULL" : String(capacity)}, ${escStr(registration_type)},
        ${external_url ? escStr(external_url) : "NULL"}, ${join_link ? escStr(join_link) : "NULL"},
        ${join_password ? escStr(join_password) : "NULL"}, ${recording_url ? escStr(recording_url) : "NULL"},
        ${escDt(ev.recording_until)}, ${escDt(ev.registration_deadline)},
        ${what_registered ? escStr(what_registered) : "NULL"},
        ${mailing_group ? escStr(mailing_group) : "NULL"}, ${escStr(stage)},
        ${cover_image ? escStr(cover_image) : "NULL"},
        ${cancel_reason ? escStr(cancel_reason) : "NULL"}, ${escStr(status)},
        ${cover ? `${escStr(JSON.stringify(cover))}::jsonb` : "NULL"}, ${open_minutes}, ${zoom_faq}, ${short_path ? escStr(short_path) : "NULL"}, ${ev.tickets === true && format !== "Online" ? "TRUE" : "FALSE"}, ${kto_prowadzi}${platform ? `, ${escStr(platform)}` : ""}`;

      let rows;
      let rescheduled = 0;
      if (ev.id) {
        // Nowy termin: przypomnienia liczą się od nowa; panel pyta o powiadomienie zapisanych.
        const old = (await runSql(base44, `SELECT start_datetime FROM public.events WHERE id = ${escStr(ev.id)}`, true))[0];
        if (old?.start_datetime && ev.start_datetime && new Date(old.start_datetime).getTime() !== new Date(ev.start_datetime).getTime()) {
          const r = await runSql(base44, `UPDATE public.registrations SET reminder_24h_sent = FALSE, reminder_1h_sent = FALSE
            WHERE event_id = ${escStr(ev.id)} AND status IN ('Zapisany','Obecny') RETURNING 1`);
          rescheduled = r.length || -1;
        }
        rows = await runSql(
          base44,
          `UPDATE public.events SET (${cols}) = (${vals}) WHERE id = ${escStr(ev.id)} RETURNING id, slug`
        );
      } else {
        rows = await runSql(
          base44,
          `INSERT INTO public.events (id, ${cols}) VALUES (gen_random_uuid()::text, ${vals}) RETURNING id, slug`
        );
      }
      return Response.json({ ok: true, event: rows && rows[0], rescheduled: Math.max(0, rescheduled) });
    }

    // --- Informacja o zmianie terminu (z nowym .ics) ---
    if (body.action === "notifyReschedule") {
      const id = String(body.id || "");
      const ev = (await runSql(base44, `SELECT * FROM public.events WHERE id = ${escStr(id)}`, true))[0];
      if (!ev) throw new Error("Nie znaleziono wydarzenia");
      const recs = await runSql(base44, `SELECT id, first_name, email, cancel_token FROM public.registrations
        WHERE event_id = ${escStr(id)} AND status IN ('Zapisany','Obecny','Lista rezerwowa')`, true);
      let n = 0;
      await inPool(recs, async (r) => { try { await sendRescheduleMail(base44, ev, r); n += 1; } catch {} });
      return Response.json({ ok: true, queued: n });
    }

    // --- Duplikacja (spotkania cykliczne): wszystko poza datą i zapisami ---
    if (body.action === "duplicate") {
      await ensureEventColumns(base44);
      const id = String(body.id || "");
      const rows = await runSql(
        base44,
        `INSERT INTO public.events
           (id, title, slug, subtitle, event_type, format, start_datetime, duration_minutes,
            location, description, for_whom, price, checkout_url, capacity, registration_type,
            external_url, join_password, recording_url, recording_until, registration_deadline,
            what_registered, mailing_group, stage, cover_image, cover, status, created_at, kto_prowadzi)
         SELECT gen_random_uuid()::text, title,
            slug || '-kopia-' || substr(md5(random()::text), 1, 6),
            subtitle, event_type, format, NULL, duration_minutes,
            location, description, for_whom, price, checkout_url, capacity, registration_type,
            external_url, NULL, NULL, NULL, NULL,
            what_registered, mailing_group, stage, cover_image, cover, 'Szkic', now(), COALESCE(kto_prowadzi, TRUE)
         FROM public.events WHERE id = ${escStr(id)}
         RETURNING id, slug, title`
      );
      return Response.json({ ok: true, event: rows && rows[0] });
    }

    // --- Powtarzaj: szkicy Wieczorów powrotu — pierwszy czwartek miesiąca, 20:00 ---
    if (body.action === "repeat") {
      await ensureEventColumns(base44);
      const id = String(body.id || "");
      const months = Math.min(24, Math.max(1, Math.round(Number(body.months) || 6)));
      const src = await runSql(base44, `SELECT * FROM public.events WHERE id = ${escStr(id)}`, true);
      const ev = src && src[0];
      if (!ev) throw new Error("Nie znaleziono wydarzenia");
      const now = new Date();
      let m = now.getUTCMonth() + 1;
      let y = now.getUTCFullYear();
      const created = [];
      for (let i = 0; i < months; i++) {
        m += 1;
        if (m > 12) { m = 1; y += 1; }
        let day = null;
        for (let d = 1; d <= 7; d++) {
          if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 4) { day = d; break; }
        }
        const iso = warsawEvening(y, m, day);
        const ins = await runSql(
          base44,
          `INSERT INTO public.events
             (id, title, slug, subtitle, event_type, format, start_datetime, duration_minutes,
              location, description, for_whom, price, checkout_url, capacity, registration_type,
              external_url, join_password, recording_url, recording_until, registration_deadline,
              what_registered, mailing_group, stage, cover_image, cover, status, created_at, kto_prowadzi)
           SELECT gen_random_uuid()::text, title,
              ${escStr((ev.slug || slugify(ev.title) || "wieczor") + "-" + y + "-" + String(m).padStart(2, "0"))},
              subtitle, event_type, format, ${escStr(iso)}::timestamptz, duration_minutes,
              location, description, for_whom, price, checkout_url, capacity, registration_type,
              external_url, NULL, NULL, NULL, NULL,
              what_registered, mailing_group, stage, cover_image, cover, 'Szkic', now(), COALESCE(kto_prowadzi, TRUE)
           FROM public.events WHERE id = ${escStr(id)}
           RETURNING id, slug, title`
        );
        if (ins && ins[0]) created.push(ins[0]);
      }
      return Response.json({ ok: true, created });
    }

    // --- Odwołanie: status + powód + e-mail do zapisanych ---
    if (body.action === "cancel") {
      const id = String(body.id || "");
      const reason = textField(body, "reason", { required: false, max: 1000 });
      const evRows = await runSql(
        base44,
        `SELECT id, title, subtitle, event_type, format, start_datetime, duration_minutes, location
         FROM public.events WHERE id = ${escStr(id)}`,
        true
      );
      const ev = evRows && evRows[0];
      if (!ev) throw new Error("Nie znaleziono wydarzenia");
      await runSql(
        base44,
        `UPDATE public.events SET status = 'Odwołane', cancel_reason = ${
          reason ? escStr(reason) : "NULL"
        } WHERE id = ${escStr(id)}`
      );
      const recs = await runSql(
        base44,
        `SELECT id, first_name, email, cancel_token FROM public.registrations
         WHERE event_id = ${escStr(id)} AND status IN ('Zapisany','Obecny')`,
        true
      );
      // Partiami: przy dużym spotkaniu sekwencyjna pętla przekraczała czas życia funkcji.
      waitUntil(inPool(recs, (r) => sendCancelledMail(base44, ev, r, reason).catch(() => {})));
      return Response.json({ ok: true, notified: recs.length });
    }

    // --- Awans pierwszej osoby z listy rezerwowej ---
    if (body.action === "promote") {
      const id = String(body.id || "");
      const evRows = await runSql(
        base44,
        `SELECT id, title, slug, subtitle, format, start_datetime, duration_minutes, location, join_link, external_url, short_path
         FROM public.events WHERE id = ${escStr(id)}`,
        true
      );
      const ev = evRows && evRows[0];
      if (!ev) throw new Error("Nie znaleziono wydarzenia");
      const promoted = await runSql(
        base44,
        `UPDATE public.registrations SET status = 'Zapisany'
         WHERE id = (
           SELECT id FROM public.registrations
           WHERE event_id = ${escStr(id)} AND status = 'Lista rezerwowa'
           ORDER BY created_at ASC LIMIT 1
         )
         RETURNING id, first_name, email, cancel_token`
      );
      if (promoted && promoted.length > 0) {
        waitUntil(sendSpotFreedMail(base44, ev, promoted[0]).catch(() => {}));
        return Response.json({ ok: true, promoted: promoted[0].first_name });
      }
      return Response.json({ ok: true, promoted: null });
    }

    // --- Przypomnienie wysłane ręcznie z panelu ---
    if (body.action === "remindNow") {
      const id = String(body.id || "");
      const evRows = await runSql(
        base44,
        `SELECT id, title, slug, subtitle, event_type, format, start_datetime, duration_minutes,
           location, join_link, external_url, short_path, platform
         FROM public.events WHERE id = ${escStr(id)}`,
        true
      );
      const ev = evRows && evRows[0];
      if (!ev) throw new Error("Nie znaleziono wydarzenia");
      const recs = await runSql(
        base44,
        `SELECT id, first_name, email, cancel_token FROM public.registrations
         WHERE event_id = ${escStr(id)} AND status IN ('Zapisany','Obecny')`,
        true
      );
      await requireMail(base44);
      let sent = 0;
      await inPool(recs, async (r) => { try { await sendReminderMail(base44, ev, r, "now"); sent += 1; } catch {} });
      return Response.json({ ok: true, sent, total: recs.length });
    }

    // --- Wysyłka nagrania do zapisanych ---
    if (body.action === "sendRecording") {
      const id = String(body.id || "");
      const evRows = await runSql(base44, `SELECT * FROM public.events WHERE id = ${escStr(id)}`, true);
      const ev = evRows && evRows[0];
      if (!ev) throw new Error("Nie znaleziono wydarzenia");
      if (!ev.recording_url) throw new Error("Najpierw wpisz link do nagrania.");
      if (!ev.recording_until || new Date(ev.recording_until) <= new Date()) throw new Error("Najpierw udostępnij nagranie w kontach (np. „24 h od teraz”) i zapisz spotkanie.");
      const recs = await runSql(
        base44,
        `SELECT id, first_name, email, cancel_token FROM public.registrations
         WHERE event_id = ${escStr(id)} AND status IN ('Zapisany','Obecny') AND recording_sent = FALSE`,
        true
      );
      await requireMail(base44);
      let sent = 0;
      await inPool(recs, async (r) => {
        try {
          await sendRecordingMail(base44, ev, r, "");
          await runSql(base44, `UPDATE public.registrations SET recording_sent = TRUE WHERE id = ${escStr(r.id)}`);
          sent += 1;
        } catch {}
      });
      return Response.json({ ok: true, sent, total: recs.length });
    }

    // --- Usunięcie danych uczestnika (na żądanie) ---
    if (body.action === "deleteParticipant") {
      await runSql(
        base44,
        `DELETE FROM public.registrations WHERE id = ${escStr(String(body.id || ""))}`
      );
      return Response.json({ ok: true });
    }

    // --- Usunięcie wydarzenia (tylko szkice) ---
    if (body.action === "delete") {
      const id = String(body.id || "");
      const st = await runSql(base44, `SELECT status FROM public.events WHERE id = ${escStr(id)}`, true);
      if (!st || st.length === 0) throw new Error("Nie znaleziono wydarzenia");
      if (st[0].status !== "Szkic") throw new Error("Usunąć można tylko szkic — inne wydarzenia odwołaj lub zostaw jako archiwum.");
      await runSql(base44, `DELETE FROM public.registrations WHERE event_id = ${escStr(id)}`);
      await runSql(base44, `DELETE FROM public.events WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }

    // --- Zmiana statusu uczestnika (np. „Obecny") ---
    if (body.action === "present") {
      const id = String(body.id || "");
      const status = pick(["Obecny", "Zapisany", "Wypisany", "Lista rezerwowa"], body.status, "Obecny");
      const upd = await runSql(
        base44,
        `UPDATE public.registrations SET status = ${escStr(status)} WHERE id = ${escStr(id)} RETURNING id, event_id, first_name, email`
      );
      // Bilet z zapisu (darmowe stacjonarne): wypisanie anuluje, przywrócenie wydaje/przywraca.
      const r0 = upd?.[0];
      if (r0) {
        // Import statyczny (29.11.2026) — dynamiczny mógł nie trafić do paczki wdrożenia.
        const tk = { cancelRegTicket, regTicket };
        await (status === "Wypisany" ? tk.cancelRegTicket(base44, r0.id) : status === "Lista rezerwowa" ? Promise.resolve() : tk.regTicket(base44, r0.event_id, r0)).catch((e) => console.error("bilet zapisu:", e?.message));
      }
      return Response.json({ ok: true });
    }

    // --- Wiadomość do zapisanych (np. zmiana godziny) ---
    if (body.action === "broadcast") {
      const id = String(body.id || "");
      const subject = textField(body, "subject", { max: 200 });
      const text = textField(body, "text", { max: 10000 });
      const evRows = await runSql(base44, `SELECT title FROM public.events WHERE id = ${escStr(id)}`, true);
      const ev = evRows && evRows[0];
      const recipients = await runSql(
        base44,
        `SELECT email, first_name, cancel_token FROM public.registrations
         WHERE event_id = ${escStr(id)} AND status IN ('Zapisany','Obecny','Lista rezerwowa')`,
        true
      );
      await requireMail(base44);
      let sent = 0;
      await inPool(recipients, async (r) => {
        try { await sendBroadcastMail(base44, ev || { title: "Spotkanie" }, r, subject, text); sent += 1; } catch {}
      });
      return Response.json({ ok: true, sent, total: recipients.length });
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