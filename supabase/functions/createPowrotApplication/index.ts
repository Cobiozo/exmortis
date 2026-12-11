import { createClientFromRequest } from "../_shared/compat.ts";
import { waitUntil } from "../_shared/shim.ts";
import { runSql, esc, escStr, textField, emailField, clientIp } from "../_shared/supabase.ts";
import { ipAllowed, TOO_MANY } from "../_shared/rateLimit.ts";
import { loadAppUrl, APP_URL as APP } from "../_shared/settings.ts";
import { sendMail, adminTo } from "../_shared/smtp.ts";
import { wrap, escHtml, ensureSurveyColumns } from "../_shared/powrotSurvey.ts";

// 10.12.2026: osobna, dobrowolna zgoda na JEDNĄ informację o rozpoczęciu naboru — nie do innych kampanii, ofert ani cyklicznych wiadomości.
// Dowód w rejestrze zgód: e-mail, treść, wersja, data z godziną, formularz (source) i zgłoszenie (ref_id); wycofanie: status + withdrawn_at.
// Bez adresu IP — do wykazania zgody wystarcza powiązanie z adresem e-mail i zgłoszeniem.
// Przed wysyłką: zgłoszenie istnieje (nie minęło 6 miesięcy), consent_nabor_at ustawione, consent_nabor_withdrawn_at puste.
const NABOR_TEXT = "Chcę otrzymać jednorazową informację e-mail o rozpoczęciu naboru do programu POWRÓT.";
const NABOR_VERSION = "powrot_nabor 2026-12-10";
const saveNabor = (base44, email, refId) => base44.asServiceRole.entities.Consent.create({
  email, kind: "powrot_nabor", text: NABOR_TEXT, doc_version: NABOR_VERSION, source: "formularz /powrot",
  ref_id: refId, given_at: new Date().toISOString(), status: "udzielona",
});
const optOut = () => `<p>Jeśli zechcesz zrezygnować z dalszego kontaktu lub otrzymania informacji o rozpoczęciu naboru, wystarczy, że odpowiesz na tę wiadomość. Możesz również skorzystać ze swoich praw dotyczących danych osobowych, opisanych w <a style="color:#C9A24A" href="${APP}/polityka-prywatnosci">polityce prywatności</a>.</p>`;

// Nowe kolumny formularza kwalifikacyjnego (tele jest zgodne z encją PowrotApplication).
const COLUMNS = [
  ["age", "text"],
  ["return_from", "jsonb"],
  ["return_from_other", "text"],
  ["situation", "text"],
  ["duration", "text"],
  ["affected_areas", "jsonb"],
  ["tried_before", "text"],
  ["therapy_support", "text"],
  ["goal", "text"],
  ["obstacle", "text"],
  ["readiness", "integer"],
  ["weekly_time", "text"],
  ["work_form", "text"],
  ["investment", "text"],
  ["anything_else", "text"],
  ["source", "text"],
  ["contact_pref", "text"],
  ["consent_rodo", "boolean"],
  ["consent_paid", "boolean"],
  ["consent_adult", "boolean"],
];
let adultCol = false;

// wrap, escHtml, num1to10, list i jsonb — wspólne z ankietą (_shared/powrotSurvey.ts), żeby oba etapy pisały tak samo.

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const fullName = textField(body, "full_name", { max: 200 });
    // Telefon opcjonalny od 17.11.2026 (plan naprawczy 2.6) — osoba w kryzysie może najpierw tylko napisać.
    // 10.12.2026: bez telefonu na etapie zainteresowania (minimalizacja) — pole ignorowane, zapisane wcześniej numery zostają.
    const phone = null;
    const email = emailField(body);

    // Public interest form: never accept legacy qualification/health fields.
    const situation = textField(body, "situation", { max: 2000, required: false });
    const consentRodo = true;
    const consentAdult = body.consent_adult === true;
    // Zgody wymagane także po stronie serwera (formularz w przeglądarce można obejść).
    // Etap 1: pełnoletność. Dane przetwarzane w ramach działań przed umową (art. 6 ust. 1 lit. b) — bez osobnej zgody (4.11.2026).
    if (!consentAdult) return Response.json({ error: "Zaznacz wymagane zgody (w tym potwierdzenie ukończenia 18 lat)." }, { status: 400 });
    // Od 18.11.2026: potwierdzenie znajomości ceny i zasad kwalifikacji przed wysłaniem zgłoszenia.
    // 10.12.2026: bez wymaganego potwierdzenia ceny — informacja o statusie i cenie jest w treści strony.
    const consentNabor = body.consent_nabor === true;
    if (!adultCol) { await runSql(base44, `ALTER TABLE public.powrot_applications ADD COLUMN IF NOT EXISTS consent_adult boolean`); adultCol = true; }
    // 10.12.2026 (decyzja właściciela): formularz nie ocenia sytuacji kryzysowej — bez analizy treści i bez znacznika „pilne”.
    // Kolumna pilne i historyczne znaczniki zostają (panel je pokazuje); mechanizm kryzysowy innych części serwisu bez zmian.
    await ensureSurveyColumns(base44);

    // Limit zgłoszeń z jednego połączenia (ochrona przed zasypaniem formularza).
    if (!(await ipAllowed(base44, clientIp(req), "powrot", 5, 3600000))) return Response.json({ error: TOO_MANY }, { status: 429 });

    // An unauthenticated email is not proof of identity. Never update an earlier
    // application or reactivate its consent. Concurrent duplicates may be separate rows.
    const rows = await runSql(base44, `
      INSERT INTO public.powrot_applications
        (id, full_name, phone, email, situation, consent_rodo, consent_paid,
         consent_adult, consent_nabor_at, status, status_at, created_date, updated_date)
      SELECT gen_random_uuid()::text, ${esc(fullName)}, NULL, ${esc(email)}, ${esc(situation)},
        ${consentRodo}, false, true, ${consentNabor ? "now()" : "NULL"}, 'nowe', now(), now(), now()
      WHERE NOT EXISTS (SELECT 1 FROM public.powrot_applications
        WHERE lower(email) = lower(${esc(email)})
          AND created_date::timestamptz > now() - interval '24 hours')
      RETURNING id`);
    // Same response for duplicate and new submissions. No existing id or data returned.
    if (!rows?.length) return Response.json({ ok: true });

    // Potwierdzenie dla kandydata i powiadomienie do mnie — jak w zgłoszeniu do podcastu (kolejka, bez blokowania odpowiedzi).
    const appId = rows && rows[0] ? rows[0].id : null;
    if (appId) await runSql(base44, `INSERT INTO public.powrot_log (application_id, kind, to_status, summary, actor)
      VALUES (${esc(appId)}, 'status', 'nowe', 'Zgłoszenie wysłane ze strony /powrot', 'kandydat')`).catch(() => {});
    if (appId && consentNabor) await saveNabor(base44, email, appId);
    await loadAppUrl(base44).catch(() => {});
    waitUntil((async () => {
      const admin = await adminTo(base44).catch(() => null);
      const link = `${APP}/admin/powrot`;
        // 10.12.2026: program w przygotowaniu — potwierdzenie niewiążącego zainteresowania, bez obietnicy ankiety i rozmowy wstępnej.
        await sendMail(base44, { kind: "powrot", ref: appId, to: email, subject: "Dziękuję za zainteresowanie programem POWRÓT",
          html: wrap(`<p>Dziękuję za zainteresowanie programem POWRÓT.${situation ? " Przeczytam Twoją wiadomość osobiście." : ""}</p><p>Program jest w przygotowaniu i nie prowadzę jeszcze naboru.${consentNabor ? " Zgodnie z Twoją prośbą wyślę Ci jednorazową informację e-mail o rozpoczęciu naboru." : ""}</p><p>Ta wiadomość nie jest zgłoszeniem do naboru ani zakupem i do niczego Cię nie zobowiązuje.</p>${optOut()}<p>Dawid<br>EXMORTIS</p>`) }).catch(() => {});
        if (admin) await sendMail(base44, { kind: "powrot", ref: appId, to: admin, subject: "Nowe zainteresowanie programem POWRÓT",
          html: wrap(`<p>Nowe zainteresowanie programem POWRÓT: ${escHtml(fullName)}. Program w przygotowaniu — bez naboru. Zgoda na informację o naborze: ${consentNabor ? "tak" : "nie"}.</p><p>Treść jest tylko w panelu.</p><p><a style="color:#C9A24A" href="${link}">Otwórz panel</a></p>`) }).catch(() => {});
    })());

    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error?.isValidation ? error.message : "Nie udało się wysłać zgłoszenia." }, { status: error?.isValidation ? 400 : 500 });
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