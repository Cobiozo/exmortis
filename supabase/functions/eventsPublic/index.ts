import { createClientFromRequest } from "../_shared/compat.ts";
import { waitUntil } from "../_shared/shim.ts";
import { runSql, escStr, textField, emailField, clientIp } from "../_shared/supabase.ts";
import { requireMailDomain } from "../_shared/emailCheck.ts";
import { getSetting, loadAppUrl } from "../_shared/settings.ts";
import { getSnap, clearSnap } from "../_shared/snapshot.ts";
import { rpcRegister, RPC_ERRORS, saveConsents, afterSaved, enqueue, flushQueue, snapEvent, ensureTzColumn } from "../_shared/registrations.ts";
import { sendReminderMail, sendRecordingMail, plWhen, APP_URL, buildIcs, joinState, joinToken } from "../_shared/events.ts";
import { sendMail, adminTo } from "../_shared/smtp.ts";
import { ipAllowed, TOO_MANY } from "../_shared/rateLimit.ts";
import { safeEqual } from "../_shared/libraryAccess.ts";
import { runRetention } from "../_shared/retention.ts";
import { claimFollowups, nextEventAfter, followupMail, followupCtx, attended, claimFollowupsLater, followupLaterMail, surveyForEvent, EXTRA_EVENT, extraGift } from "../_shared/followup.ts";
import { issueMeetingCode } from "../_shared/meetingCode.ts";

const ensureJoinColumns = (base44) => runSql(base44,
  `ALTER TABLE public.events ADD COLUMN IF NOT EXISTS open_minutes int DEFAULT 15,
     ADD COLUMN IF NOT EXISTS zoom_faq boolean DEFAULT true, ADD COLUMN IF NOT EXISTS short_path text,
     ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'exlive'`);

const JOIN_CACHE = new Map();

// Start zapisów na wybrane spotkania (adres spotkania → chwila otwarcia). Na stronie to samo pole:
// listopadDefault.js → LISTOPAD_ZAPISY_OD (formularz ukryty do tej chwili).
const REG_OPENS = { "ze-smierci-o-powrotach-o-ktorych-swiat-nie-mowi": "2026-10-20T00:00:00+02:00" };

// Kto może zobaczyć link / nagranie: zapisani (status Zapisany/Obecny). Lista w pamięci instancji (60 s),
// więc w szczycie każde wejście nie odpytuje bazy. Klucz: e-mail (małe litery) albo osobisty klucz z maila.
const REG_CACHE = new Map();
async function regAccess(base44, eventId, fresh = false) {
  const hit = REG_CACHE.get(eventId);
  if (hit && !fresh && Date.now() - hit.at < 60000) return hit;
  const rows = await runSql(base44,
    `SELECT lower(email) AS email, cancel_token FROM public.registrations
     WHERE event_id = ${escStr(String(eventId))} AND status IN ('Zapisany', 'Obecny')`, true);
  const emails = new Set(rows.map((r) => String(r.email || "")));
  const pairs = await Promise.all(rows.map(async (r) => [await joinToken(r.cancel_token), r.cancel_token]));
  const tokens = new Set(pairs.map(([t]) => t).filter(Boolean));
  // Do zapisu obecności: osobisty klucz / e-mail → klucz zapisu.
  const byToken = new Map(pairs.filter(([t]) => t));
  const byEmail = new Map(rows.map((r) => [String(r.email || ""), r.cancel_token]));
  const out = { at: Date.now(), emails, tokens, byToken, byEmail };
  REG_CACHE.set(eventId, out);
  return out;
}
// Prosty limit prób wpisania e-maila: 12 nietrafionych na 10 min z jednego IP (w pamięci instancji).
const MISSES = new Map();
function tooManyMisses(ip) {
  const m = MISSES.get(ip);
  return !!m && Date.now() - m.at < 600000 && m.n >= 12;
}
function addMiss(ip) {
  if (MISSES.size > 10000) MISSES.clear();
  const m = MISSES.get(ip);
  if (!m || Date.now() - m.at > 600000) MISSES.set(ip, { at: Date.now(), n: 1 }); else m.n++;
}
let joinColsReady = false;

// Obecność: pierwsze otwarcie pokoju przez zapisaną osobę zapisuje godzinę wejścia (raz na osobę i instancję).
const JOINED = new Set();
function markJoined(base44, cancelToken) {
  if (!cancelToken || JOINED.has(cancelToken)) return;
  if (JOINED.size > 20000) JOINED.clear();
  JOINED.add(cancelToken);
  waitUntil(runSql(base44, `UPDATE public.registrations SET joined_at = now()
     WHERE cancel_token = ${escStr(String(cancelToken))} AND joined_at IS NULL`).catch(() => JOINED.delete(cancelToken)));
}

// Pokój otwarty, a linku brak — jeden alarm na spotkanie (kolejka maili = widoczny w panelu).
async function zoomAlarm(base44, ev) {
  const ref = `zoom:${ev.id}`;
  if ((await base44.asServiceRole.entities.MailQueue.filter({ kind: "alarm_zoom", ref }, "-created_date", 1)).length) return;
  const to = await adminTo(base44);
  const subject = `PILNE: brak linku Zoom — ${ev.title}`;
  if (!to) return base44.asServiceRole.entities.MailQueue.create({ to_email: "—", kind: "alarm_zoom", ref, subject, status: "pominiety", blad: "Uzupełnij e-mail firmy w Ustawieniach" });
  await sendMail(base44, { kind: "alarm_zoom", ref, to, subject,
    html: `<p>Pokój spotkania «${ev.title}» jest otwarty, a w panelu nie ma linku do Zoom. Uczestnicy widzą: „Za chwilę podam link”.</p>` });
}

// Publiczny moduł Spotkań: lista nadchodzących/minionych wydarzeń, szczegóły,
// zapisy (z listą rezerwową) oraz przetwarzanie zaległych przypomnień („tick").
// join_link nigdy nie opuszcza serwera — trafia wyłącznie do e-maili zapisanym.

import { PUB_COLS, REG_COUNT, publicEvent } from "../_shared/publicData.ts";


const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    // GET tylko dla pliku kalendarza (?action=ics&slug=…&t=…): telefon (iPhone/Android) otwiera wtedy od razu
    // „Dodaj do kalendarza”, a komputer pobiera plik. Pozostałe akcje wyłącznie POST.
    const isGet = req.method === "GET";
    const body = isGet ? Object.fromEntries(new URL(req.url).searchParams) : await req.json().catch(() => ({}));
    if (isGet && body.action !== "ics") return Response.json({ error: "Method not allowed" }, { status: 405 });
    if (body.ping) return Response.json({ ok: true });

    // --- Lista nadchodzących (Opublikowane + Odwołane) i minionych z nagraniami ---
    // Ile nagrań (wideo/audio) czeka w Bibliotece dla wszystkich kont — do zaproszenia na /spotkania.
    if (body.action === "nagrania") {
      const r = await runSql(base44, `SELECT count(DISTINCT COALESCE(a.material_id::text, a.collection_id::text))::int AS n
        FROM public.mb_assignments a
        JOIN public.mb_groups g ON g.id = a.group_id AND g.kind = 'AUTOMATYCZNA' AND g.rule->>'typ' = 'wszystkie_konta'
        LEFT JOIN public.mb_materials m ON m.id = a.material_id
        LEFT JOIN public.mb_collections c ON c.id = a.collection_id
        WHERE a.revoked_at IS NULL
          AND (a.visible_from IS NULL OR a.visible_from <= now()) AND (a.visible_to IS NULL OR a.visible_to > now())
          AND ((a.material_id IS NOT NULL AND m.deleted_at IS NULL AND m.kind IN ('WIDEO','AUDIO'))
            OR (a.collection_id IS NOT NULL AND c.deleted_at IS NULL))`, true).catch(() => []);
      return Response.json({ n: Number(r?.[0]?.n || 0) });
    }

    if (body.action === "list") {
      const data = await getSnap(base44, "events:list", async () => {
      const [upcoming, past] = await Promise.all([
        runSql(
          base44,
          `SELECT ${PUB_COLS}, ${REG_COUNT}
           FROM public.events e
           WHERE e.status IN ('Opublikowane','Odwołane')
             AND e.start_datetime IS NOT NULL
             AND e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute') >= now()
           ORDER BY e.start_datetime ASC`,
          true
        ),
        runSql(
          base44,
          `SELECT ${PUB_COLS}
           FROM public.events e
           WHERE e.status = 'Opublikowane'
             AND e.recording_url IS NOT NULL
             AND e.start_datetime IS NOT NULL
             AND e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute') < now()
           AND e.recording_until IS NOT NULL AND e.recording_until > now()
           ORDER BY e.start_datetime DESC
           LIMIT 20`,
          true
        ),
      ]);
      return { upcoming: upcoming || [], past: past || [] };
      });
      return Response.json(data);
    }

    // --- Szczegóły jednego wydarzenia (bez join_link) ---
    if (body.action === "get") {
      const slug = textField(body, "slug", { max: 200 });
      const ev = await publicEvent(base44, slug);
      if (!ev) {
        return Response.json({ error: "Nie znaleziono wydarzenia" }, { status: 404 });
      }
      return Response.json({ event: ev });
    }

    // --- Zapis na wydarzenie (z obsługą listy rezerwowej i kolejką na wypadek awarii Supabase) ---
    if (body.action === "register") {
      // Pole-pułapka wypełnione → udajemy sukces, nic nie zapisujemy.
      if (body.website) return Response.json({ ok: true, status: "Zapisany", first_name: String(body.first_name || "").slice(0, 120) });
      const slug = textField(body, "slug", { max: 200 });
      const firstName = textField(body, "first_name", { max: 120 });
      const email = emailField(body).toLowerCase();
      await requireMailDomain(email); // domena musi przyjmować pocztę (25.11.2026)
      const question = textField(body, "question", { required: false, max: 2000 });
      if (body.consent !== true) {
        return Response.json({ error: "Zaznacz, żeby się zapisać." }, { status: 400 });
      }
      // Start zapisów (czas serwera) — przed nim zapisać może się tylko administrator (testy).
      const opens = REG_OPENS[slug];
      if (opens && Date.now() < new Date(opens).getTime() && (await base44.auth.me().catch(() => null))?.role !== "admin") {
        return Response.json({ error: `Zapisy ruszają ${new Date(opens).toLocaleDateString("pl-PL", { day: "numeric", month: "long" })}.`, not_yet: true }, { status: 400 });
      }
      const source = typeof body.source === "string" && body.source.trim() !== "" ? body.source.trim().slice(0, 100) : null;
      const ip = clientIp(req);
      // Zapis wysyła e-mail na podany adres — limit 8 zapisów na godzinę z jednego połączenia (przy błędzie licznika przepuszcza).
      if (!(await ipAllowed(base44, ip, "zapis", 8, 3600000, slug))) return Response.json({ error: TOO_MANY }, { status: 429 });
      const tz = typeof body.tz === "string" ? body.tz.slice(0, 64) : null;
      const d = { slug, first_name: firstName, email, question, listy: body.listy === true, source, ip, tz, at: new Date().toISOString() };
      // Symulacja awarii Supabase — tylko dla administratora (test kolejki).
      const isAdmin = (body.simulate_down === true || body.load_test === true) && (await base44.auth.me().catch(() => null))?.role === "admin";
      const simulate = isAdmin && body.simulate_down === true;

      const closedErr = (ev) => {
        if (ev.status !== "Opublikowane") return "To wydarzenie nie jest już dostępne.";
        if ((ev.tickets === true || ev.tickets === "true") && Number(ev.price) > 0) return "Na to wydarzenie wchodzi się z biletem — kup go na stronie wydarzenia.";
        if (ev.registration_type !== "Zapis na stronie") return "To wydarzenie nie przyjmuje zapisów na stronie.";
        const deadline = ev.registration_deadline ? new Date(ev.registration_deadline)
          : ev.start_datetime ? new Date(new Date(ev.start_datetime).getTime() - 15 * 60000) : null;
        if (deadline && new Date() > deadline) return "Zapisy zamknięte.";
        return null;
      };
      const queued = async (err) => {
        const snap = await snapEvent(base44, slug);
        const e = snap && closedErr(snap);
        if (e) return Response.json({ error: e, closed: e === "Zapisy zamknięte." }, { status: 400 });
        await enqueue(base44, d, err);
        return Response.json({ ok: true, status: "Zapisany", first_name: firstName, pending: true });
      };

      // Płatne wydarzenie z biletami: zapis wyłącznie przez zakup biletu. Darmowe stacjonarne: zwykły zapis, bilet przychodzi w potwierdzeniu.
      const tk = (await runSql(base44, `SELECT e.id, COALESCE((to_jsonb(e)->>'tickets')::boolean, false) AS t, COALESCE(e.price, 0)::float8 AS price FROM public.events e WHERE slug = ${escStr(slug)}`, true).catch(() => []))[0];
      if (tk?.t === true && Number(tk.price) > 0) return Response.json({ error: "Na to wydarzenie wchodzi się z biletem — kup go na stronie wydarzenia." }, { status: 400 });

      let res;
      try {
        if (simulate) throw new Error("Symulowana awaria Supabase");
        res = await rpcRegister(base44, d, isAdmin && body.load_test === true);
      } catch (err) {
        return queued(err);
      }
      if (res.error) {
        const [code, msg] = RPC_ERRORS[res.error] || [400, "Nie udało się zapisać."];
        return Response.json({ error: msg, closed: res.error === "closed" }, { status: code });
      }
      if (res.already) return Response.json({ ok: true, already: true });
      const regRow = res.reg;
      const sp = (await runSql(base44, `SELECT short_path FROM public.events WHERE slug = ${escStr(slug)}`, true).catch(() => []))[0]?.short_path || null;
      const ev = { ...res.ev, id: res.ev?.id || tk?.id, slug: res.ev.slug || slug, short_path: sp };
      const jt = regRow.status === "Zapisany" && ev.format === "Online" ? await joinToken(regRow.cancel_token) : null;
      // Zgody (dowód z datą, godziną i id zapisu) i e-mail potwierdzający — dopiero po udanym zapisie.
      waitUntil(Promise.allSettled([saveConsents(base44, d, regRow.id), loadAppUrl(base44).then(() => afterSaved(base44, ev, regRow, d))]));
      return Response.json({
        ok: true,
        status: regRow.status,
        first_name: regRow.first_name,
        checkout_url: Number(ev.price) > 0 ? ev.checkout_url : null,
        join_url: jt ? `${sp ? `/${sp}/dolacz` : `/spotkania/${slug}/dolacz`}?t=${jt}` : null,
      });
    }

    // --- Strona dołączenia: link i hasło tylko w oknie czasowym (czas serwera) ---
    if (body.action === "join" || body.action === "ics") {
      const key = textField(body, "slug", { max: 200 });
      // Podgląd na żywo (?preview=) tylko dla administratora: gość z tym parametrem omijałby kopię
      // w pamięci i każdym żądaniem trafiał wprost do bazy — łatwe zalanie Supabase w szczycie.
      let admin = false;
      if (body.preview) {
        const me = await base44.auth.me().catch(() => null);
        admin = me?.role === "admin";
      }
      // Kopia wiersza spotkania w pamięci serwera (30 s): w szczycie goście nie trafiają do bazy, stan liczony z zegara.
      let hit = JOIN_CACHE.get(key);
      if (!hit || Date.now() - hit.at > 30000 || (body.preview && admin)) {
        if (!joinColsReady) { await ensureJoinColumns(base44); joinColsReady = true; }
        const rows = await runSql(base44,
          `SELECT id, title, slug, subtitle, format, status, start_datetime, duration_minutes, location, join_link, join_password, price,
             recording_url, recording_until, open_minutes, short_path, platform FROM public.events
           WHERE (slug = ${escStr(key)} OR short_path = ${escStr(key)}) ORDER BY slug = ${escStr(key)} DESC LIMIT 1`, true);
        hit = { at: Date.now(), ev: rows[0] || null };
        if (!(body.preview && admin)) JOIN_CACHE.set(key, hit); // gość z ?preview= też korzysta z kopii
      }
      const ev = hit.ev;
      if (!ev || !ev.start_datetime || (!admin && !["Opublikowane", "Odwołane"].includes(ev.status))) {
        return Response.json({ error: "Nie znaleziono spotkania" }, { status: 404 });
      }
      if (body.action === "ics") {
        await loadAppUrl(base44);
        const it = /^[0-9a-f]{16,64}$/i.test(String(body.t || "")) ? String(body.t) : null;
        const ics = buildIcs(ev, it);
        if (isGet) return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="exmortis-spotkanie.ics"', "Cache-Control": "no-store" } });
        return Response.json({ ics });
      }
      const base = { title: ev.title, slug: ev.slug, start_datetime: ev.start_datetime, duration_minutes: ev.duration_minutes, open_minutes: Number(ev.open_minutes) || 15, platform: ev.platform === "zoom" ? "zoom" : "exlive" };
      if (ev.format !== "Online") return Response.json({ ...base, state: "stacjonarne" });
      // EXLIVE: wejście obsługuje funkcja studioRoom — tu tylko informacja o platformie (bez logiki i alarmów Zooma).
      if (ev.platform !== "zoom") return Response.json({ ...base, platform: "exlive" });
      const state = admin && ["przed", "otwarte", "po"].includes(body.preview) ? body.preview : joinState(ev);
      // Link do pokoju tylko dla zapisanych: osobisty klucz z maila albo e-mail podany przy zapisie.
      // Nagranie nie wychodzi stąd nigdy — jest w koncie zapisanych (Moje konto → Spotkania), w oknie udostępnienia.
      const rec = state === "po" && !!ev.recording_url && !!ev.recording_until && new Date(ev.recording_until) > new Date();
      let okToken = null;
      if (state === "otwarte" && ev.join_link && !admin) {
        const ip = clientIp(req);
        const t = String(body.t || "").trim().toLowerCase();
        const email = String(body.email || "").trim().toLowerCase().slice(0, 200);
        // Spotkanie płatne: wejście wyłącznie osobistym linkiem z maila (sam e-mail nie wystarczy — adres łatwo poznać).
        const paid = Number(ev.price) > 0;
        if (paid && !t) return Response.json({ ...base, state, need: true, token_only: true });
        if (!t && !email) return Response.json({ ...base, state, need: true });
        if (tooManyMisses(ip)) return Response.json({ ...base, state, need: true, error: "Zbyt wiele prób. Spróbuj za kilka minut." });
        let acc = await regAccess(base44, ev.id);
        const byEmail = !paid && !!email;
        let ok = (t && acc.tokens.has(t)) || (byEmail && acc.emails.has(email));
        if (!ok && Date.now() - acc.at > 10000) { acc = await regAccess(base44, ev.id, true); ok = (t && acc.tokens.has(t)) || (byEmail && acc.emails.has(email)); }
        if (!ok) {
          addMiss(ip);
          if (paid) return Response.json({ ...base, state, need: true, token_only: true, error: "Ten link jest nieaktualny. Otwórz osobisty link z e-maila potwierdzającego zakup biletu." });
          return Response.json({ ...base, state, need: true, error: email ? "Nie znajduję zapisu na ten adres. Sprawdź pisownię albo użyj linku z e-maila." : "Ten link jest nieaktualny. Wpisz e-mail podany przy zapisie." });
        }
        okToken = t && acc.tokens.has(t) ? t : null;
        markJoined(base44, (t && acc.byToken?.get(t)) || (byEmail && acc.byEmail?.get(email)) || null);
        if (!okToken && byEmail) {
          const r = (await runSql(base44, `SELECT cancel_token FROM public.registrations WHERE event_id = ${escStr(String(ev.id))} AND lower(email) = ${escStr(email)} AND status IN ('Zapisany', 'Obecny') LIMIT 1`, true).catch(() => []))[0];
          okToken = r ? await joinToken(r.cancel_token) : null;
        }
      }
      if (state === "otwarte") {
        if (!ev.join_link) {
          if (!admin) waitUntil(zoomAlarm(base44, ev).catch((e) => console.error("Alarm Zoom", e.message)));
          return Response.json({ ...base, state, missing: true });
        }
        return Response.json({ ...base, state, join_link: ev.join_link, join_password: ev.join_password || null, ok_token: okToken });
      }
      return Response.json({ ...base, state, recording_in_account: rec, ok_token: okToken });
    }

    // --- Ręczne przeniesienie kolejki (administrator; opcjonalnie z symulacją awarii) ---
    if (body.action === "flush") {
      const me = await base44.auth.me().catch(() => null);
      if (me?.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });
      return Response.json(await flushQueue(base44, { simulateDown: body.simulate_down === true }));
    }

    await loadAppUrl(base44);

    // --- „Przypomnij mi" dla wydarzeń z zewnętrznym linkiem ---
    if (body.action === "remind") {
      const slug = textField(body, "slug", { max: 200 });
      const email = emailField(body);
      const firstName = textField(body, "first_name", { required: false, max: 120 }) || "Nieznajomy";
      const source = typeof body.source === "string" && body.source.trim() !== ""
        ? body.source.trim().slice(0, 100)
        : null;
      // Publiczny adres zapisujący wiersze w bazie — bez limitu dawał się zapełnić dowolnymi adresami.
      if (!(await ipAllowed(base44, clientIp(req), "przypomnij", 5, 3600000))) {
        return Response.json({ error: TOO_MANY }, { status: 429 });
      }

      const evRows = await runSql(
        base44,
        `SELECT ${PUB_COLS} FROM public.events e
         WHERE e.slug = ${escStr(slug)} AND e.status = 'Opublikowane'
           AND e.registration_type = 'Link zewnętrzny'`,
        true
      );
      const ev = evRows && evRows[0];
      if (!ev) return Response.json({ error: "Nie znaleziono wydarzenia" }, { status: 404 });

      await runSql(
        base44,
        `INSERT INTO public.registrations
           (id, event_id, first_name, email, consent, status, source)
         VALUES (gen_random_uuid()::text, ${escStr(ev.id)}, ${escStr(firstName)}, ${escStr(email)},
           TRUE, 'Zapisany', ${source ? escStr(source) : "NULL"})
         ON CONFLICT (event_id, email) DO NOTHING`
      );
      return Response.json({ ok: true });
    }

    // --- Tick: higiena danych (zapisy 90 dni po spotkaniu) + przypomnienia
    //     24 h / 1 h przed oraz podziękowania z nagraniem ---
    if (body.action === "tick") {
      // Dostęp: administrator albo cronTick z tokenem zadania (mb_settings). Anonimowe wywołanie — 403.
      const who = await base44.auth.me().catch(() => null);
      if (who?.role !== "admin") {
        const tk = await runSql(base44, `SELECT tick_token FROM public.mb_settings WHERE id = 1`, true).catch(() => null);
        const stored = String(tk?.[0]?.tick_token || "");
        const given = typeof body.tick_token === "string" ? body.tick_token : "";
        if (!stored || !given || !(await safeEqual(given, stored))) return Response.json({ error: "Forbidden" }, { status: 403 });
      }
      // Najwyżej jeden przebieg na minutę — ponowne wywołania nie mnożą pracy ani wysyłek.
      const lock = await runSql(
        base44,
        `INSERT INTO public.app_settings (key, value, updated_date)
           VALUES ('events_tick', jsonb_build_object('at', now()), now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now()
           WHERE public.app_settings.updated_date < now() - interval '60 seconds'
         RETURNING key`
      ).catch(() => [{ key: "events_tick" }]);
      if (!lock || !lock.length) return Response.json({ ok: true, skipped: true });

      await ensureTzColumn(base44);
      const queue = await flushQueue(base44).catch((e) => ({ error: e.message }));
      // Import statyczny (29.11.2026): dynamiczny import nie trafiał do paczki wdrożenia i przebieg kończył się 500 „Module not found”.
      const retention = await runRetention(base44).catch((e) => ({ error: e.message }));
      const removed = await runSql(
        base44,
        `DELETE FROM public.registrations r USING public.events e
         WHERE r.event_id = e.id
           AND e.start_datetime IS NOT NULL
           AND e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute') + interval '90 days' < now()
         RETURNING r.id`
      );
      // Bilety (imię i nazwisko, e-mail) — usuwane razem z zapisami, 90 dni po spotkaniu.
      await runSql(base44, `DO $t$ BEGIN IF to_regclass('public.event_tickets') IS NOT NULL THEN
          DELETE FROM public.event_tickets t USING public.events e WHERE t.event_id = e.id AND e.start_datetime IS NOT NULL
            AND e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute') + interval '90 days' < now();
        END IF; END $t$`).catch(() => {});
      const evCols = `e.id, e.title, e.slug, e.subtitle, e.event_type, e.format,
        e.start_datetime, e.duration_minutes, e.location, e.join_link, e.external_url, e.recording_url, e.short_path, e.recording_until, e.platform`;

      // Wiersze są PRZEJMOWANE atomowo (flaga ustawiana przed wysyłką, SKIP LOCKED), więc dwa
      // równoległe przebiegi nigdy nie wyślą tego samego przypomnienia. Identyfikator zapisu idzie
      // jako reg_id — wcześniej r.id i e.id miały tę samą nazwę kolumny i nadpisywały się w wyniku.
      const claim = (flag, where, extraSet = "", limit = 100) => runSql(
        base44,
        `WITH c AS (
           SELECT r.id FROM public.registrations r JOIN public.events e ON e.id = r.event_id
            WHERE r.status IN ('Zapisany','Obecny') AND e.status = 'Opublikowane'
              AND e.start_datetime IS NOT NULL AND r.${flag} = FALSE AND ${where}
            ORDER BY e.start_datetime
            LIMIT ${limit}
            FOR UPDATE OF r SKIP LOCKED
         ), u AS (
           UPDATE public.registrations r SET ${flag} = TRUE${extraSet}
             FROM c WHERE r.id = c.id
           RETURNING r.id AS reg_id, r.first_name, r.email, r.cancel_token, r.tz, r.event_id
         )
         SELECT u.reg_id, u.first_name, u.email, u.cancel_token, u.tz, ${evCols}
           FROM u JOIN public.events e ON e.id = u.event_id`
      );
      // Przypomnienia 24 h / 1 h: najpierw sam wybór kandydatów, flagę ustawiamy PO udanej wysyłce.
      // Dzięki temu przerwany przebieg nie gubi przypomnień — niewysłane wracają w kolejnym ticku.
      const pending = (flag, where, limit = 100) => runSql(
        base44,
        `SELECT r.id AS reg_id, r.first_name, r.email, r.cancel_token, r.tz, ${evCols}
           FROM public.registrations r JOIN public.events e ON e.id = r.event_id
          WHERE r.status IN ('Zapisany','Obecny') AND e.status = 'Opublikowane'
            AND e.start_datetime IS NOT NULL AND r.${flag} = FALSE AND ${where}
          ORDER BY e.start_datetime
          LIMIT ${limit}`
      );
      const markSent = (flag, row, extra = "") => runSql(base44,
        `UPDATE public.registrations SET ${flag} = TRUE${extra} WHERE id = ${escStr(row.reg_id)}`
      ).catch(() => {});
      // 24 h: tylko spotkania dalej niż godzinę stąd (bliższe dostaną od razu przypomnienie 1 h, bez dubla).
      const due24 = await pending("reminder_24h_sent",
        `e.start_datetime > now() + interval '1 hour' AND e.start_datetime <= now() + interval '24 hours'`, 150);
      const due1 = await pending("reminder_1h_sent",
        `e.start_datetime > now() AND e.start_datetime <= now() + interval '1 hour'`, 300);
      // Powiadomienie o nagraniu: gdy admin udostępni je w kontach (recording_until w przyszłości), po zakończeniu spotkania.
      // Mail po spotkaniu (obecni / nieobecni) — następnego dnia od 9:00, bez nagrania.
      const dueFollow = await claimFollowups(base44).catch(() => []);
      const dueRec = await claim("recording_sent",
        `e.recording_url IS NOT NULL AND e.recording_until IS NOT NULL AND e.recording_until > now() + interval '30 minutes'
           AND e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute') < now()`);

      const regOf = (row) => ({ id: row.reg_id, first_name: row.first_name, email: row.email, cancel_token: row.cancel_token, tz: row.tz });
      // Nieudana wysyłka oddaje wiersz do kolejnego przebiegu.
      const release = (flag, row) => runSql(base44,
        `UPDATE public.registrations SET ${flag} = FALSE WHERE id = ${escStr(row.reg_id)}`).catch(() => {});
      // Kilka wysyłek naraz — przed spotkaniem liczy się czas.
      const pool = async (rows, fn, n = 10) => {
        let i = 0;
        await Promise.all(Array.from({ length: Math.min(n, rows.length) }, async () => {
          while (i < rows.length) { const row = rows[i++]; await fn(row); }
        }));
      };

      // Wysyłka SYNCHRONICZNIE, przed odpowiedzią: cronTick czeka na wynik, a wysyłka w tle bywała
      // ucinana razem z odpowiedzią — maile nie powstawały, choć flagi już były TRUE.
      const sent = { r1: 0, r24: 0 };
      const failed = { r1: 0, r24: 0 };
      const send = async (key, rows, fn, flag, extra = "") => {
        await pool(rows, async (row) => {
          try { await fn(row); await markSent(flag, row, extra); sent[key]++; }
          catch (e) { failed[key]++; console.error("events tick", key, row.reg_id, e?.message || e); }
        }, 5);
      };
      await send("r1", due1, (row) => sendReminderMail(base44, row, regOf(row), "1h"), "reminder_1h_sent", ", reminder_24h_sent = TRUE");
      await send("r24", due24, (row) => sendReminderMail(base44, row, regOf(row), "24h"), "reminder_24h_sent");

      if (dueFollow.length > 0) {
        const site = APP_URL;
        const nexts = new Map();
        const surveys = new Map();
        for (const row of dueFollow) {
          if (!nexts.has(row.event_id)) nexts.set(row.event_id, await nextEventAfter(base44, row.event_id));
          if (!surveys.has(row.event_id)) surveys.set(row.event_id, await surveyForEvent(base44, row.event_id));
        }
        const gift = dueFollow.some((r) => String(r.event_id) === EXTRA_EVENT) ? await extraGift(base44) : null;
        await pool(dueFollow, async (row) => {
          const variant = attended(row) ? "obecny" : "nieobecny";
          const m = followupMail(variant, { ...followupCtx(row, site, nexts.get(row.event_id)), ankieta: surveys.get(row.event_id), gift });
          try {
            await sendMail(base44, { kind: `po_spotkaniu_${variant}`, ref: row.reg_id, to: row.email, subject: m.subject, html: m.html,
              waznyDo: new Date(Date.now() + 2 * 864e5) });
          } catch { await release("follow_up_sent", row); }
        }, 5);
      }
      // Dalsze listy po spotkaniu (dzień 3 i 7) — tylko gdy włączone w Ustawieniach; nieudana wysyłka oddaje wiersz.
      for (const step of [3, 7] as const) {
        const rowsLater = await claimFollowupsLater(base44, step).catch(() => []);
        if (!rowsLater.length) continue;
        const nextsL = new Map();
        for (const row of rowsLater) if (!nextsL.has(row.event_id)) nextsL.set(row.event_id, await nextEventAfter(base44, row.event_id));
        await pool(rowsLater, async (row) => {
          // Dzień 7: osobisty kod 15 zł dla osób bez zakupu (29.11.2026). Błąd kodu nie blokuje listu.
          let code = null;
          if (step === 7) { try { code = await issueMeetingCode(base44, row.email, String(row.reg_id)); } catch (e) { console.error("kod po spotkaniu:", e?.message); } }
          const m = followupLaterMail(step, { ...followupCtx(row, APP_URL, nextsL.get(row.event_id)), unsub: row.unsub_token ? `${APP_URL}/listy/wypis?t=${row.unsub_token}` : "", code });
          try {
            await sendMail(base44, { kind: `spotkanie_dzien${step}`, ref: row.reg_id, to: row.email, subject: m.subject, html: m.html, waznyDo: new Date(Date.now() + 2 * 864e5) });
          } catch { await release(step === 3 ? "follow_up_3_sent" : "follow_up_7_sent", row); }
        }, 5);
      }
      if (dueRec.length > 0) {
        const next = await runSql(
          base44,
          `SELECT title, slug, start_datetime FROM public.events
           WHERE status = 'Opublikowane' AND start_datetime > now()
           ORDER BY start_datetime ASC LIMIT 1`,
          true
        ).catch(() => []);
        const inviteHtml = (next && next[0])
          ? `<p style="margin-top:24px;color:#8A8A8C;">Najbliższe spotkanie: «${next[0].title}» — ${plWhen(next[0].start_datetime)}. <a href="${APP_URL}/spotkania/${next[0].slug}" style="color:#C9A24A;">Zobacz i zapisz się</a>.</p>`
          : `<p style="margin-top:24px;color:#8A8A8C;">Jeśli chcesz porozmawiać o własnym powrocie — <a href="${APP_URL}/powrot" style="color:#C9A24A;">umów rozmowę kwalifikacyjną POWRÓT</a>.</p>`;
        await pool(dueRec, async (row) => {
          try { await sendRecordingMail(base44, row, regOf(row), inviteHtml); } catch { await release("recording_sent", row); }
        });
      }
      return Response.json({
        ok: true,
        removed: (removed || []).length,
        queue,
        retention,
        due: { r24: due24.length, r1: due1.length, rec: dueRec.length, po: dueFollow.length },
        sent,
        failed,
      });
    }

    return Response.json({ error: "Nieznana akcja" }, { status: 400 });
  } catch (error) {
    // Błąd walidacji to błąd użytkownika — wraca jako 400 z polskim komunikatem, nie jako awaria serwera.
    // Awaria serwera trafia do logów funkcji (28.11.2026) — wcześniej 500 z przebiegu „tick” nie zostawiało śladu.
    if (!error?.isValidation) console.error("eventsPublic:", String(error?.message || error).slice(0, 500), String(error?.stack || "").slice(0, 800));
    return Response.json({ error: error.message }, { status: error?.isValidation ? 400 : 500 });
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