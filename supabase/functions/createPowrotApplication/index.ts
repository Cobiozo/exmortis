import { createClientFromRequest } from "../_shared/compat.ts";
import { waitUntil } from "../_shared/shim.ts";
import { runSql, esc, escStr, textField, emailField, clientIp } from "../_shared/supabase.ts";
import { ipAllowed, TOO_MANY } from "../_shared/rateLimit.ts";
import { isUrgent, notifyUrgent } from "../_shared/crisis.ts";
import { loadAppUrl, APP_URL as APP } from "../_shared/settings.ts";
import { sendMail, adminTo } from "../_shared/smtp.ts";
import { wrap, escHtml, num1to10, list, jsonb, ensureSurveyColumns } from "../_shared/powrotSurvey.ts";

// 10.12.2026: osobna, dobrowolna zgoda na jednorazową informację o naborze — dowód (treść, wersja, data, IP) w rejestrze zgód.
const NABOR_TEXT = "Chcę otrzymać jednorazową informację e-mail o rozpoczęciu naboru do programu POWRÓT.";
const NABOR_VERSION = "powrot_nabor 2026-12-10";
const saveNabor = (base44, email, refId, ip) => base44.asServiceRole.entities.Consent.create({
  email, kind: "powrot_nabor", text: NABOR_TEXT, doc_version: NABOR_VERSION, source: "formularz /powrot",
  ref_id: refId, ip, given_at: new Date().toISOString(), status: "udzielona",
});
const optOut = () => `<p>Jeśli zechcesz zrezygnować z dalszego kontaktu lub otrzymania informacji o rozpoczęciu naboru, wystarczy, że odpowiesz na tę wiadomość. Możesz również skorzystać ze swoich praw dotyczących danych osobowych, opisanych w <a style="color:#C9A24A" href="${APP}/polityka-prywatnosci">polityce prywatności</a>.</p>`;

const HELP = `<p style="font-size:18px;color:#C9A24A;line-height:1.7"><b>116 123</b> · <b>800 70 2222</b> (całą dobę, bezpłatnie) · <b>112</b></p>`;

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
// Znacznik „pilne" na zgłoszeniu; kolumna zakładana raz na instancję.
let pilneCol = false;
async function ensurePilne(base44) {
  if (pilneCol) return;
  const has = await runSql(base44, `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'powrot_applications' AND column_name = 'pilne'`, true);
  if (!(Array.isArray(has) && has.length)) await runSql(base44, `ALTER TABLE public.powrot_applications ADD COLUMN IF NOT EXISTS pilne boolean`);
  pilneCol = true;
}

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

    const age = textField(body, "age", { max: 20, required: false });
    const returnOther = textField(body, "return_from_other", { max: 500, required: false });
    // Etap 1: krótkie zgłoszenie — „co jest dla Ciebie ważne właśnie teraz” trafia do kolumny situation.
    const situation = textField(body, "situation", { max: 5000, required: false });
    const duration = textField(body, "duration", { max: 60, required: false });
    const triedBefore = textField(body, "tried_before", { max: 5000, required: false });
    const therapySupport = textField(body, "therapy_support", { max: 40, required: false });
    const goal = textField(body, "goal", { max: 5000, required: false });
    const obstacle = textField(body, "obstacle", { max: 5000, required: false });
    const weeklyTime = textField(body, "weekly_time", { max: 40, required: false });
    const workForm = textField(body, "work_form", { max: 60, required: false });
    const investment = textField(body, "investment", { max: 60, required: false });
    const anythingElse = textField(body, "anything_else", { max: 5000, required: false });
    const source = textField(body, "source", { max: 60, required: false });
    const contactPref = textField(body, "contact_pref", { max: 20, required: false });

    const readiness = num1to10(body.readiness);
    const returnFrom = list(body.return_from);
    const affectedAreas = list(body.affected_areas);
    const consentRodo = body.consent_rodo !== false; // informacja przekazana (dawniej zgoda na kontakt)
    const consentPaid = body.consent_paid === true;
    const consentAdult = body.consent_adult === true;
    // Zgody wymagane także po stronie serwera (formularz w przeglądarce można obejść).
    // Etap 1: pełnoletność. Dane przetwarzane w ramach działań przed umową (art. 6 ust. 1 lit. b) — bez osobnej zgody (4.11.2026).
    if (!consentAdult) return Response.json({ error: "Zaznacz wymagane zgody (w tym potwierdzenie ukończenia 18 lat)." }, { status: 400 });
    // Od 18.11.2026: potwierdzenie znajomości ceny i zasad kwalifikacji przed wysłaniem zgłoszenia.
    // 10.12.2026: bez wymaganego potwierdzenia ceny — informacja o statusie i cenie jest w treści strony.
    const consentNabor = body.consent_nabor === true;
    if (!adultCol) { await runSql(base44, `ALTER TABLE public.powrot_applications ADD COLUMN IF NOT EXISTS consent_adult boolean`); adultCol = true; }
    const pilne = isUrgent(situation, triedBefore, goal, obstacle, anythingElse, returnOther);
    await ensurePilne(base44);
    await ensureSurveyColumns(base44);

    // Limit zgłoszeń z jednego połączenia (ochrona przed zasypaniem formularza).
    if (!(await ipAllowed(base44, clientIp(req), "powrot", 5, 3600000))) return Response.json({ error: TOO_MANY }, { status: 429 });

    // Ochrona przed duplikatem: ten sam e-mail w ciągu 24 h przy niezmienionym statusie „nowe” = aktualizacja, nie nowy rekord.
    const dupe = await runSql(base44, `SELECT id FROM public.powrot_applications
      WHERE lower(email) = lower(${esc(email)}) AND created_date::timestamptz > now() - interval '24 hours'
        AND COALESCE(status, 'nowe') = 'nowe' ORDER BY created_date DESC LIMIT 1`, true).catch(() => []);
    if (Array.isArray(dupe) && dupe[0]) {
      await runSql(base44, `UPDATE public.powrot_applications SET full_name = ${esc(fullName)},${consentNabor ? " consent_nabor_at = now(), consent_nabor_withdrawn_at = NULL," : ""}
        situation = ${esc(situation)}, consent_paid = ${consentPaid}, consent_adult = ${consentAdult},
        pilne = (COALESCE(pilne, FALSE) OR ${pilne ? "TRUE" : "FALSE"}), updated_date = now() WHERE id = ${esc(dupe[0].id)}`);
      await runSql(base44, `INSERT INTO public.powrot_log (application_id, kind, summary, actor)
        VALUES (${esc(dupe[0].id)}, 'system', 'Ponowne wysłanie zgłoszenia — dane zaktualizowane, bez nowego rekordu', 'kandydat')`).catch(() => {});
      if (consentNabor) await saveNabor(base44, email, dupe[0].id, clientIp(req));
      if (pilne) waitUntil(notifyUrgent(base44).catch(() => {}));
      return Response.json({ ok: true, id: dupe[0].id, pilne, updated: true });
    }

    const rows = await runSql(
      base44,
      `INSERT INTO public.powrot_applications
         (id, full_name, phone, email, age, return_from, return_from_other, situation,
          duration, affected_areas, tried_before, therapy_support, goal, obstacle,
          readiness, weekly_time, work_form, investment, anything_else, source,
          contact_pref, consent_rodo, consent_paid, consent_adult, consent_nabor_at, pilne, status, status_at, created_date, updated_date)
       VALUES
         (gen_random_uuid()::text, ${esc(fullName)}, ${esc(phone)}, ${esc(email)}, ${esc(age)},
          ${jsonb(returnFrom)}, ${esc(returnOther)}, ${esc(situation)}, ${esc(duration)},
          ${jsonb(affectedAreas)}, ${esc(triedBefore)}, ${esc(therapySupport)}, ${esc(goal)},
          ${esc(obstacle)}, ${esc(readiness)}, ${esc(weeklyTime)}, ${esc(workForm)},
          ${esc(investment)}, ${esc(anythingElse)}, ${esc(source)}, ${esc(contactPref)},
          ${consentRodo}, ${consentPaid}, ${consentAdult}, ${consentNabor ? "now()" : "NULL"}, ${esc(pilne)}, 'nowe', now(), now(), now())
       RETURNING id`
    );

    // Potwierdzenie dla kandydata i powiadomienie do mnie — jak w zgłoszeniu do podcastu (kolejka, bez blokowania odpowiedzi).
    const appId = rows && rows[0] ? rows[0].id : null;
    if (appId) await runSql(base44, `INSERT INTO public.powrot_log (application_id, kind, to_status, summary, actor)
      VALUES (${esc(appId)}, 'status', 'nowe', 'Zgłoszenie wysłane ze strony /powrot', 'kandydat')`).catch(() => {});
    if (appId && consentNabor) await saveNabor(base44, email, appId, clientIp(req));
    await loadAppUrl(base44).catch(() => {});
    waitUntil((async () => {
      const admin = await adminTo(base44).catch(() => null);
      const link = `${APP}/admin/powrot`;
      if (pilne) {
        await sendMail(base44, { kind: "powrot", ref: appId, to: email, subject: "Dziękuję za Twoją wiadomość",
          html: wrap(`<p>Dziękuję za tę wiadomość. Przeczytam ją osobiście.</p><p>Jeśli jest Ci teraz bardzo ciężko, nie czekaj na moją odpowiedź. Zadzwoń teraz:</p>${HELP}<p>Twoja historia poczeka. Teraz najważniejsze jest Twoje bezpieczeństwo.</p>${optOut()}<p>Dawid, exmortis</p>`) }).catch(() => {});
        await notifyUrgent(base44);
      } else {
        // 10.12.2026: program w przygotowaniu — potwierdzenie niewiążącego zainteresowania, bez obietnicy ankiety i rozmowy wstępnej.
        await sendMail(base44, { kind: "powrot", ref: appId, to: email, subject: "Dziękuję za zainteresowanie programem POWRÓT",
          html: wrap(`<p>Dziękuję za zainteresowanie programem POWRÓT. Przeczytam Twoją wiadomość osobiście.</p><p>Program jest w przygotowaniu i nie prowadzę jeszcze naboru.${consentNabor ? " Zgodnie z Twoją prośbą wyślę Ci jednorazową informację e-mail o rozpoczęciu naboru." : ""}</p><p>Ta wiadomość nie jest zgłoszeniem do naboru ani zakupem i do niczego Cię nie zobowiązuje.</p>${optOut()}<p>Dawid<br>EXMORTIS</p>`) }).catch(() => {});
        if (admin) await sendMail(base44, { kind: "powrot", ref: appId, to: admin, subject: "Nowe zainteresowanie programem POWRÓT",
          html: wrap(`<p>Nowe zainteresowanie programem POWRÓT: ${escHtml(fullName)}. Program w przygotowaniu — bez naboru. Zgoda na informację o naborze: ${consentNabor ? "tak" : "nie"}.</p><p>Treść jest tylko w panelu.</p><p><a style="color:#C9A24A" href="${link}">Otwórz panel</a></p>`) }).catch(() => {});
      }
    })());

    return Response.json({ ok: true, id: appId, pilne });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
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