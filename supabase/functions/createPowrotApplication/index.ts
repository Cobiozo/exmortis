import { createClientFromRequest } from "../_shared/compat.ts";
import { waitUntil } from "../_shared/shim.ts";
import { runSql, rpc, esc, textField, emailField, clientIp } from "../_shared/supabase.ts";
import { ipAllowed, TOO_MANY } from "../_shared/rateLimit.ts";
import { loadAppUrl, APP_URL as APP } from "../_shared/settings.ts";
import { sendMail, adminTo } from "../_shared/smtp.ts";
import { wrap, escHtml } from "../_shared/powrotSurvey.ts";

// A submitted checkbox is a request, not verified ownership of the email address.
 // Atomic database helper saves the unverified consent request; no recruitment mail
 // may be sent without independent confirmation and the existing owner GO.
const optOut = () => `<p>Jeśli zechcesz zrezygnować z dalszego kontaktu lub otrzymania informacji o rozpoczęciu naboru, wystarczy, że odpowiesz na tę wiadomość. Możesz również skorzystać ze swoich praw dotyczących danych osobowych, opisanych w <a style="color:#C9A24A" href="${APP}/polityka-prywatnosci">polityce prywatności</a>.</p>`;

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const fullName = textField(body, "full_name", { max: 200 });
    // Telefon opcjonalny od 17.11.2026 (plan naprawczy 2.6) — osoba w kryzysie może najpierw tylko napisać.
    // 10.12.2026: bez telefonu na etapie zainteresowania (minimalizacja) — pole ignorowane, zapisane wcześniej numery zostają.
    const email = emailField(body);

    // Public interest form: never accept legacy qualification/health fields.
    const situation = textField(body, "situation", { max: 2000, required: false });
    const consentAdult = body.consent_adult === true;
    // Zgody wymagane także po stronie serwera (formularz w przeglądarce można obejść).
    // Etap 1: pełnoletność. Dane przetwarzane w ramach działań przed umową (art. 6 ust. 1 lit. b) — bez osobnej zgody (4.11.2026).
    if (!consentAdult) return Response.json({ error: "Zaznacz wymagane zgody (w tym potwierdzenie ukończenia 18 lat)." }, { status: 400 });
    // Od 18.11.2026: potwierdzenie znajomości ceny i zasad kwalifikacji przed wysłaniem zgłoszenia.
    // 10.12.2026: bez wymaganego potwierdzenia ceny — informacja o statusie i cenie jest w treści strony.
    const consentNabor = body.consent_nabor === true;
    if (!(await ipAllowed(base44, clientIp(req), "powrot", 5, 3600000))) return Response.json({ error: TOO_MANY }, { status: 429 });
    const appId = await rpc(base44, "exm_powrot_interest_submit", {
      p_name: fullName, p_email: email, p_message: situation, p_adult: consentAdult, p_notice: consentNabor,
    });
    if (!appId) return Response.json({ ok: true });

    // Potwierdzenie dla kandydata i powiadomienie do mnie — jak w zgłoszeniu do podcastu (kolejka, bez blokowania odpowiedzi).
    if (appId) await runSql(base44, `INSERT INTO public.powrot_log (application_id, kind, to_status, summary, actor)
      VALUES (${esc(appId)}, 'status', 'nowe', 'Zgłoszenie wysłane ze strony /powrot', 'kandydat')`).catch(() => {});
    await loadAppUrl(base44).catch(() => {});
    waitUntil((async () => {
      const admin = await adminTo(base44).catch(() => null);
      const link = `${APP}/admin/powrot`;
        // 10.12.2026: program w przygotowaniu — potwierdzenie niewiążącego zainteresowania, bez obietnicy ankiety i rozmowy wstępnej.
        await sendMail(base44, { kind: "powrot", ref: appId, to: email, subject: "Dziękuję za zainteresowanie programem POWRÓT",
          html: wrap(`<p>Dziękuję za zainteresowanie programem POWRÓT.${situation ? " Przeczytam Twoją wiadomość osobiście." : ""}</p><p>Program jest w przygotowaniu i nie prowadzę jeszcze naboru.${consentNabor ? " Jeśli chcesz otrzymać jednorazową informację o naborze, odpowiedz na tę wiadomość, potwierdzając tę prośbę. Bez potwierdzenia nie wyślę powiadomienia." : ""}</p><p>Ta wiadomość nie jest zgłoszeniem do naboru ani zakupem i do niczego Cię nie zobowiązuje.</p>${optOut()}<p>Dawid<br>EXMORTIS</p>`) }).catch(() => {});
        if (admin) await sendMail(base44, { kind: "powrot", ref: appId, to: admin, subject: "Nowe zainteresowanie programem POWRÓT",
          html: wrap(`<p>Nowe zainteresowanie programem POWRÓT: ${escHtml(fullName)}. Program w przygotowaniu — bez naboru. Prośba o informację o naborze: ${consentNabor ? "oczekuje na potwierdzenie adresu" : "nie"}.</p><p>Treść jest tylko w panelu.</p><p><a style="color:#C9A24A" href="${link}">Otwórz panel</a></p>`) }).catch(() => {});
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