import { runSql, escStr } from "./supabase.ts";
import { loadAppUrl } from "./settings.ts";
import { sendMail } from "./smtp.ts";
import { WHATSAPP_CHANNEL, emailButton } from "./emailLayout.ts";

// Listy powrotu — potwierdzenie zapisu (double opt-in).
// Nowy adres trafia jako „pending”; aktywny staje się dopiero po kliknięciu linku z e-maila.
// Niepotwierdzone po 7 dniach usuwa tick (eventsPublic → purgeUnconfirmed).

const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Ważność niepotwierdzonego zapisu (Polityka prywatności: „niepotwierdzone zapisy usuwamy po 7 dniach”).
// Liczona od wysłania maila potwierdzającego, a gdy wysyłka się nie udała — od utworzenia/odnowienia zapisu.
export const PENDING_SQL = `status = 'pending' AND COALESCE(confirm_sent_at, updated_date) > now() - interval '7 days'`;

// Zagregowane liczniki Listów (10.12.2026): dzienne sumy w site_stats (kind „zdarzenie”, nazwy listy_zgoda /
// listy_potwierdzenie / listy_wygasle — tabela przyjmuje tylko trzy rodzaje wpisów), bez adresów i identyfikatorów.
export async function listyCount(base44, name: string, n = 1) {
  if (!n) return;
  await runSql(base44, `INSERT INTO public.site_stats (day, kind, name, n) VALUES ((now() AT TIME ZONE 'Europe/Warsaw')::date, 'zdarzenie', ${escStr(`listy_${name}`)}, ${Math.round(n)})
    ON CONFLICT (day, kind, name) DO UPDATE SET n = public.site_stats.n + EXCLUDED.n`).catch(() => {});
}

const newToken = () => crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");

export async function addSubscriber(base44, { email, name }) {
  const nameVal = name === undefined || name === null || String(name).trim() === "" ? "NULL" : escStr(String(name).trim().slice(0, 200));
  const token = newToken();
  // Adres już potwierdzony zostaje aktywny. Wracający (albo niepotwierdzony) dostaje świeży link —
  // przy „nic nie rób" ponowny zapis po wypisie nie dawał żadnej odpowiedzi ani maila.
  const rows = await runSql(
    base44,
    `INSERT INTO public.subscribers (id, email, name, status, confirm_token, confirm_sent_at)
     VALUES (gen_random_uuid()::text, ${escStr(String(email).toLowerCase())}, ${nameVal}, 'pending', ${escStr(token)}, NULL)
     ON CONFLICT (email) DO UPDATE SET
       status = 'pending', confirm_token = EXCLUDED.confirm_token, confirm_sent_at = NULL,
       name = COALESCE(EXCLUDED.name, public.subscribers.name), updated_date = now()
     WHERE public.subscribers.status <> 'active'
     RETURNING id`
  );
  // Błąd wysyłki nie może przerwać zamówienia ani zapisu na spotkanie.
  if (rows.length) {
    await listyCount(base44, "zgoda");
    await sendConfirmMail(base44, { email, name, token }).catch((e) => console.error("Listy: potwierdzenie", e.message));
  }
}

export async function sendConfirmMail(base44, { email, name, token }) {
  const url = `${await loadAppUrl(base44)}/listy/potwierdz?t=${token}`;
  // Zaproszenie do kanału WhatsApp — ten sam krótki akapit, co po zapisie na stronie.
  // Adres z jednego źródła (emailLayout WHATSAPP_CHANNEL); bez adresu bloku nie ma.
  const waBlock = WHATSAPP_CHANNEL
    ? `<p style="font-family:Arial,sans-serif;line-height:1.7;">Między listami nagrywam krótkie wiadomości głosowe. Jeśli chcesz słyszeć mnie częściej — dołącz do kanału WhatsApp.</p>
        ${emailButton("DOŁĄCZ DO KANAŁU WHATSAPP", WHATSAPP_CHANNEL)}`
    : "";
  // confirm_sent_at ustawia bramka po faktycznej wysyłce (7 dni liczy się od niej).
  await sendMail(base44, {
    kind: "listy_potwierdzenie",
    to: email,
    subject: "Potwierdź zapis na Listy powrotu",
    html: `<div style="background:#0A0A0B;padding:40px 24px;font-family:Cinzel,Georgia,serif;color:#E2E2E2;">
      <div style="max-width:560px;margin:0 auto;">
        <p style="letter-spacing:3px;color:#C9A24A;font-size:12px;">EXMORTIS · LISTY POWROTU</p>
        <h1 style="font-size:24px;">Potwierdź zapis</h1>
        <p style="font-family:Arial,sans-serif;line-height:1.7;">${name ? esc(name) + ", " : ""}ktoś (mam nadzieję, że Ty) zapisał ten adres na Listy powrotu — listy o tym, co pomaga wracać. Żeby zacząć je dostawać, kliknij poniżej. Po potwierdzeniu wyślę Ci jednorazowy kod −10 zł na materiał ze Skarbca.</p>
        <p style="margin:32px 0;"><a href="${url}" style="background:#C9A24A;color:#0A0A0B;padding:14px 28px;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;letter-spacing:2px;">POTWIERDZAM ZAPIS</a></p>
        <p style="font-family:Arial,sans-serif;color:#8A8A8C;font-size:13px;line-height:1.6;">Jeśli to nie Ty, zignoruj tę wiadomość. Bez potwierdzenia adres zostanie usunięty po 7 dniach.</p>
        ${waBlock}
      </div></div>`,
  });
}

// Kliknięcie linku: aktywacja i data zgody = data kliknięcia.
// Klucz zostaje po potwierdzeniu, żeby powtórne kliknięcie (drugie urządzenie, ponowne otwarcie maila)
// pokazało „już potwierdzone” zamiast „link nieaktywny”. Zwraca { row, already }.
export async function confirmSubscriber(base44, token) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const rows = await runSql(
    base44,
    `UPDATE public.subscribers SET status = 'active', consent_date = now(), confirmed_at = now(), updated_date = now()
     WHERE confirm_token = ${escStr(token)} AND ${PENDING_SQL} RETURNING email, name, confirmed_at`
  );
  if (rows[0]) { await listyCount(base44, "potwierdzenie"); return { row: rows[0], already: false }; }
  const act = await runSql(base44, `SELECT email FROM public.subscribers WHERE confirm_token = ${escStr(token)} AND status = 'active' LIMIT 1`, true).catch(() => []);
  return act[0] ? { row: act[0], already: true } : null;
}

// Wypis z linku w mailu kampanii — bez logowania, sam token. Klucz zostaje, żeby link działał
// również przy powtórnym kliknięciu (wypis jest idempotentny).
export async function unsubscribeByToken(base44, token) {
  if (!/^[a-f0-9]{32}$/.test(String(token || ""))) return null;
  // Kolumnę zakłada panel newslettera przy pierwszym otwarciu — zanim to nastąpi, nie ma czego wypisywać.
  const rows = await runSql(
    base44,
    `UPDATE public.subscribers SET status = 'unsubscribed', updated_date = now()
     WHERE unsub_token = ${escStr(token)} RETURNING email`
  ).catch(() => []);
  return rows[0]?.email || null;
}

export async function purgeUnconfirmed(base44) {
  // 10.12.2026: także zapisy bez daty wysyłki (nieudany mail) — wcześniej zostawały w bazie bezterminowo.
  const r = await runSql(base44, `DELETE FROM public.subscribers WHERE status = 'pending' AND COALESCE(confirm_sent_at, updated_date) <= now() - interval '7 days' RETURNING 1`);
  await listyCount(base44, "wygasle", r.length);
  return r.length;
}