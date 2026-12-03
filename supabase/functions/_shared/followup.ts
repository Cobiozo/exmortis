// Mail po spotkaniu online — następnego dnia rano (od 9:00 czasu polskiego), bez nagrania:
// spotkania exmortis są tylko na żywo. Dwie wersje:
//  • „obecny” — osoba weszła do pokoju przez swój osobisty link (registrations.joined_at) albo ma status Obecny;
//  • „nieobecny” — zapisała się, ale nie dołączyła.
// Każda prowadzi do jednego następnego kroku: najbliższe spotkanie albo test.
// Przełącznik: app_settings „po_spotkaniu” {wlaczone} (domyślnie włączone).
import { runSql, escStr } from "./supabase.ts";
import { getSetting, saveSetting } from "./settings.ts";
import { plDate } from "./meetingCode.ts";
import { emailButton } from "./emailLayout.ts";

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const P = (t) => `<p style="margin:0 0 18px;">${t}</p>`;
const LABEL = (t) => `<p style="margin:0 0 10px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:3px;color:#C9A24A;">${t}</p>`;
const SIGN = `<p style="margin:30px 0 0;">Dawid</p><p style="margin:4px 0 0;font-size:13px;color:#A3A3A6;">Możesz po prostu odpowiedzieć na ten list.</p>`;
const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "";

export async function followupOn(base44) {
  const s = await getSetting(base44, "po_spotkaniu").catch(() => null);
  return s?.wlaczone !== false;
}
export async function setFollowup(base44, on) {
  await saveSetting(base44, "po_spotkaniu", { wlaczone: !!on });
}

const plDay = (iso) => new Date(iso).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Warsaw" });
const plHour = (iso) => new Date(iso).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" });

function nextBox(next, site) {
  if (!next) return "";
  return [
    `<div style="margin:28px 0;padding:22px 22px 4px;border:1px solid #2A2A2C;">`,
    LABEL("NASTĘPNE SPOTKANIE"),
    `<p style="margin:0 0 6px;font-size:21px;line-height:1.35;color:#F5EFE1;">${esc(next.title)}</p>`,
    `<p style="margin:0 0 4px;color:#C8C6C1;">${esc(plDay(next.start_datetime))}, ${esc(plHour(next.start_datetime))} (czasu polskiego)</p>`,
    emailButton("ZOBACZ I ZAPISZ SIĘ", `${site}/spotkania/${encodeURIComponent(next.slug)}`),
    `</div>`,
  ].join("");
}

// Nowe bloki dotyczą wyłącznie webinaru „Ze śmierci” — pozostałe spotkania bez zmian.
const WEBINAR_SLUG = "ze-smierci-o-powrotach-o-ktorych-swiat-nie-mowi";

// Prośba o opinię (tylko wersja „obecny” i tylko webinar).
function surveyBox() {
  return [
    LABEL("TWOJA OPINIA"),
    P(`Twoja opinia pomoże mi rozwijać exmortis tak, żeby lepiej służyło ludziom, którzy wracają. Ankieta zajmie 2–3 minuty.`),
    emailButton("PODZIEL SIĘ OPINIĄ", "https://tally.so/r/rD5EKl"),
  ].join("");
}

// Ankieta EXMORTIS przypięta do spotkania (3.12.2026) — zastępuje link do Tally. Wspólny adres (bez danych osoby w linku),
// więc odpowiedź nie jest powiązana z mailem. Tylko wersja „obecny”.
export async function surveyForEvent(base44, eventId) {
  const rows = await runSql(base44, `SELECT slug, kod, tryb FROM public.ankiety
     WHERE event_id = ${escStr(String(eventId))} AND status = 'aktywna' AND (zamknij_po IS NULL OR zamknij_po > now())
     ORDER BY updated_at DESC LIMIT 1`, true).catch(() => []);
  return rows?.[0] || null;
}
function surveyBoxOwn(site, a) {
  return [
    `<div style="margin:28px 0;padding:22px 22px 4px;border:1px solid #2A2A2C;">`,
    LABEL("TWOJA OPINIA"),
    P(`Chcę wiedzieć, co było dla Ciebie wartościowe i co mogę zrobić lepiej. Ankieta zajmuje około 2 minut${a.tryb === "kontakt" ? "" : ", nie wymaga podawania danych"} i jest dobrowolna.`),
    a.kod ? P(`W podziękowaniu od razu po wysłaniu dostaniesz kod 15 zł do Skarbca — niezależnie od tego, jak ocenisz spotkanie.`) : "",
    emailButton("WYPEŁNIJ ANKIETĘ", `${site}/ankieta/${encodeURIComponent(a.slug)}`),
    `</div>`,
  ].join("");
}

// Wieczór powrotu 3.12.2026 — dodatki wyłącznie dla tego spotkania (prośba Dawida z 3.12, 21:50):
// w liście „obecny” na początku prośba o ankietę, informacja o nagraniu w Głosie i kod INNY50 ze Skarbcem;
// Nagrania (3.12.2026, 21:58): Wieczory powrotu są nagrywane — nagranie pojawia się w Głosie po zalogowaniu.
// Dotyczy obu listów (obecny i nieobecny) po każdym Wieczorze powrotu; inne spotkania bez zmian.
export const EXTRA_EVENT = "a8bf4a80-ac95-4b61-b2b6-a318dd0633f8";
export const EXTRA_CODE = "INNY50";
// Data ważności kodu czytana przy wysyłce — nieaktywny albo wygasły kod nie trafia do listu.
export async function extraGift(base44) {
  const rows = await runSql(base44, `SELECT data->>'valid_until' AS until FROM public.exm_discountcode
     WHERE upper(data->>'code') = ${escStr(EXTRA_CODE)} AND COALESCE((data->>'active')::boolean, false) = TRUE
       AND (COALESCE(data->>'valid_until', '') = '' OR data->>'valid_until' >= to_char(now() AT TIME ZONE 'Europe/Warsaw', 'YYYY-MM-DD'))
     LIMIT 1`, true).catch(() => []);
  return rows?.[0] ? { code: EXTRA_CODE, until: rows[0].until || "" } : null;
}
const plDayMonth = (ymd) => (ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "long", timeZone: "Europe/Warsaw" }) : "");
function surveyAskBox(site, a) {
  return [
    `<div style="margin:28px 0;padding:22px 22px 4px;border:1px solid #2A2A2C;">`,
    LABEL("MOJA PROŚBA"),
    P(`Zacznę od prośby: wypełnij, proszę, krótką ankietę. Zależy mi, żeby kolejne Wieczory były jeszcze lepsze — a Twoja odpowiedź naprawdę w tym pomaga. To około 2 minut${a.tryb === "kontakt" ? "" : ", bez podawania danych"}.`),
    emailButton("WYPEŁNIJ ANKIETĘ", `${site}/ankieta/${encodeURIComponent(a.slug)}`),
    `</div>`,
  ].join("");
}
const isWieczor = (ctx) => ctx.eventType === "Wieczór powrotu" || /wiecz[oó]r powrotu/i.test(String(ctx.title || ""));
function recordingBox(site, absent = false) {
  return [
    LABEL("NAGRANIE"),
    P(absent
      ? `Z Wieczorów powrotu powstają nagrania. Nagranie z wczorajszego wieczoru pojawi się na exmortis.pl — po zalogowaniu znajdziesz je w zakładce Głos.`
      : `Nagranie z wczorajszego Wieczoru pojawi się na exmortis.pl — po zalogowaniu znajdziesz je w zakładce Głos.`),
    emailButton("PRZEJDŹ DO GŁOSU", `${site}/glos`),
  ].join("");
}
function innyBox(site, gift) {
  return [
    `<div style="margin:28px 0;padding:22px 22px 4px;border:1px solid #2A2A2C;">`,
    LABEL("PODZIĘKOWANIE"),
    P(`W podziękowaniu za Twój czas i chęć rozwoju mam dla Ciebie kod <strong>${esc(gift.code)}</strong> — 50% zniżki w Skarbcu exmortis.`),
    P(`Możesz zacząć od darmowych materiałów, a na pozostałe produkty kod daje −50%.${gift.until ? ` Kod jest ważny do <strong>${esc(plDayMonth(gift.until))}</strong> włącznie.` : ""}`),
    emailButton("PRZEJDŹ DO SKARBCA", `${site}/skarbiec`),
    `</div>`,
  ].join("");
}

// Kod rabatowy dla uczestników webinaru (obie wersje).
function giftBox(site) {
  return [
    `<div style="margin:28px 0;padding:22px 22px 4px;border:1px solid #2A2A2C;">`,
    LABEL("PREZENT"),
    P(`Kod <strong>POWROT20</strong> — 20 zł zniżki na płatne produkty w Skarbcu exmortis. Ebook „Wracam inny” i pozostałe płatne materiały będą dostępne od <strong>8 listopada</strong> — kod działa od premiery do <strong>15 listopada</strong>.`),
    emailButton("ZOBACZ SKARBIEC", `${site}/skarbiec`),
    `</div>`,
  ].join("");
}

// ctx: { name, title, slug, site, next: {title, slug, start_datetime} | null }
export function followupMail(variant, ctx) {
  const hi = ctx.name ? `${esc(ctx.name)}, ` : "";
  const title = `«${esc(ctx.title)}»`;
  const webinar = ctx.slug === WEBINAR_SLUG;
  const extra = ctx.eventId === EXTRA_EVENT;
  const rec = isWieczor(ctx);
  if (variant === "obecny") {
    return {
      subject: "Dziękuję za wczorajszy wieczór",
      html: [
        `<h1>Dziękuję za wczoraj</h1>`,
        P(`${hi}dziękuję za wspólny wieczór ${title}. Za czas, uwagę i pytania — także te, które zostały niezadane.`),
        extra && ctx.ankieta ? surveyAskBox(ctx.site, ctx.ankieta) : ctx.ankieta ? surveyBoxOwn(ctx.site, ctx.ankieta) : webinar ? surveyBox() : "",
        rec ? recordingBox(ctx.site) : "",
        extra && ctx.gift ? innyBox(ctx.site, ctx.gift) : "",
        webinar ? giftBox(ctx.site) : "",
        P(`Po takim spotkaniu łatwo wrócić do codzienności i zostawić wszystko tak, jak było. Dlatego ${extra ? "jeszcze jedno" : "jedna prośba"}: zanim minie ten tydzień, zrób jeden mały krok. Nie wielki — jeden.`),
        LABEL("PIERWSZY KROK"),
        P(`Krótki test — kilka minut, żeby zobaczyć, ile jest w Tobie każdej z trzech śmierci i od którego etapu powrotu warto zacząć.`),
        emailButton("ZRÓB TEST", `${ctx.site}/test`),
        nextBox(ctx.next, ctx.site),
        P(`Jeśli chcesz, odpowiedz na ten list jednym zdaniem: co z wczorajszego wieczoru zostało z Tobą najbardziej?`),
        SIGN,
      ].join(""),
    };
  }
  return {
    subject: "Wczoraj Cię zabrakło — i to w porządku",
    html: [
      `<h1>Może następnym razem</h1>`,
      P(`${hi}wczoraj był wieczór ${title}. Nie udało Ci się dołączyć — i to w porządku. Życie rzadko pyta o nasze plany.`),
      rec ? recordingBox(ctx.site, true) : P(`Spotkań nie nagrywam. To, co dzieje się na żywo, zostaje między tymi, którzy byli obecni — i właśnie dlatego może być prawdziwe.`),
      webinar ? giftBox(ctx.site) : "",
      ctx.next
        ? nextBox(ctx.next, ctx.site)
        : [P(`Kolejne terminy pojawiają się na stronie spotkań.`), emailButton("ZOBACZ SPOTKANIA", `${ctx.site}/spotkania`)].join(""),
      P(`A jeśli chcesz zacząć już teraz — <a href="${esc(ctx.site)}/test">krótki test</a> pokaże, od czego zacząć.`),
      SIGN,
    ].join(""),
  };
}

function warsawHour(d = new Date()) {
  return Number(new Intl.DateTimeFormat("pl-PL", { hour: "numeric", hour12: false, timeZone: "Europe/Warsaw" }).format(d));
}

// Przejęcie wierszy do wysyłki (flaga przed wysyłką, SKIP LOCKED — dwa przebiegi nie wyślą dwa razy).
// Okno: od 9:00 dnia następnego po zakończeniu spotkania (czas polski) przez 36 h; wysyłka 8–20.
export async function claimFollowups(base44, limit = 150) {
  if (!(await followupOn(base44))) return [];
  const h = warsawHour();
  if (h < 8 || h >= 20) return [];
  const due = `(((date_trunc('day', (e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute')) AT TIME ZONE 'Europe/Warsaw')
                 + interval '1 day 9 hours') AT TIME ZONE 'Europe/Warsaw'))`;
  // Bramka exm_exec_sql nie zwraca wyników z WITH…UPDATE…RETURNING (modyfikująca CTE nie może być
  // zagnieżdżona w zapytaniu opakowującym), więc najpierw wybieramy kandydatów, a potem oznaczamy ich osobno.
  const rows = await runSql(base44, `
    SELECT r.id AS reg_id, r.first_name, r.email, r.status, r.joined_at, e.id AS event_id, e.title, e.slug, e.start_datetime, e.event_type
      FROM public.registrations r JOIN public.events e ON e.id = r.event_id
     WHERE r.status IN ('Zapisany','Obecny') AND e.status = 'Opublikowane' AND e.format = 'Online'
       AND e.start_datetime IS NOT NULL AND COALESCE(r.follow_up_sent, FALSE) = FALSE
       AND now() >= ${due} AND now() < ${due} + interval '36 hours'
     ORDER BY e.start_datetime LIMIT ${Number(limit) || 150}`, true).catch(() => []);
  if (!rows || !rows.length) return [];
  const ids = rows.map((r) => escStr(String(r.reg_id))).join(",");
  await runSql(base44, `UPDATE public.registrations SET follow_up_sent = TRUE
     WHERE id::text IN (${ids}) AND COALESCE(follow_up_sent, FALSE) = FALSE`).catch(() => {});
  return rows;
}

export async function nextEventAfter(base44, eventId) {
  const rows = await runSql(base44, `SELECT title, slug, start_datetime FROM public.events
     WHERE status = 'Opublikowane' AND start_datetime > now() AND id::text <> ${escStr(String(eventId))}
     ORDER BY start_datetime ASC LIMIT 1`, true).catch(() => []);
  return rows?.[0] || null;
}

// ===== Dalsze listy po spotkaniu (28.11.2026): dzień 3 i dzień 7 =====
// Tylko osoby OBECNE i tylko z aktywną zgodą na Listy powrotu (subskrybent „active”) — list zawiera propozycję kolejnego kroku,
// więc wymaga zgody marketingowej; każdy ma link do wypisania. Przełącznik „po_spotkaniu.dalsze” — domyślnie WYŁĄCZONY.
export async function followupMoreOn(base44) {
  const s = await getSetting(base44, "po_spotkaniu").catch(() => null);
  return s?.dalsze === true;
}
export async function setFollowupMore(base44, on) {
  const s = (await getSetting(base44, "po_spotkaniu").catch(() => null)) || {};
  await saveSetting(base44, "po_spotkaniu", { wlaczone: s.wlaczone !== false, dalsze: !!on });
}

export async function claimFollowupsLater(base44, step: 3 | 7, limit = 100) {
  if (!(await followupMoreOn(base44))) return [];
  const h = warsawHour();
  if (h < 8 || h >= 20) return [];
  const flag = step === 3 ? "follow_up_3_sent" : "follow_up_7_sent";
  const due = `(((date_trunc('day', (e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute')) AT TIME ZONE 'Europe/Warsaw')
                 + interval '${step} day 9 hours') AT TIME ZONE 'Europe/Warsaw'))`;
  const rows = await runSql(base44, `
    SELECT r.id AS reg_id, r.first_name, r.email, r.status, r.joined_at, e.id AS event_id, e.title, e.slug, e.start_datetime, s.unsub_token
      FROM public.registrations r JOIN public.events e ON e.id = r.event_id
      JOIN public.subscribers s ON lower(s.email) = lower(r.email) AND s.status = 'active'
     WHERE (r.joined_at IS NOT NULL OR r.status = 'Obecny') AND e.status = 'Opublikowane' AND e.format = 'Online'
       AND e.start_datetime IS NOT NULL AND COALESCE(r.${flag}, FALSE) = FALSE AND NOT public.exm_test_email(r.email)
       AND now() >= ${due} AND now() < ${due} + interval '36 hours'
     ORDER BY e.start_datetime LIMIT ${Number(limit) || 100}`, true).catch(() => []);
  if (!rows || !rows.length) return [];
  const ids = rows.map((r) => escStr(String(r.reg_id))).join(",");
  await runSql(base44, `UPDATE public.registrations SET ${flag} = TRUE WHERE id::text IN (${ids}) AND COALESCE(${flag}, FALSE) = FALSE`).catch(() => {});
  return rows;
}

const unsubLine = (ctx) => ctx.unsub
  ? `<p style="margin:26px 0 0;font-size:12px;color:#8A8A8C;">Ten list przychodzi, bo masz włączone Listy powrotu. <a href="${esc(ctx.unsub)}" style="color:#8A8A8C;">Wypisz się jednym kliknięciem</a>.</p>`
  : "";
const boxLink = (label, text, btn, href) => [
  `<div style="margin:22px 0;padding:20px 20px 4px;border:1px solid #2A2A2C;">`, LABEL(label), P(text), emailButton(btn, href), `</div>`,
].join("");

// Kod 15 zł w liście z dnia 7 (29.11.2026) — tylko osoby bez zakupu; treść rzeczowa, z pełnymi warunkami.
const codeBox = (c, site) => [
  `<div style="margin:22px 0;padding:20px 20px 4px;border:1px dashed #C9A24A;">`, LABEL("KOD RABATOWY"),
  P(`Na „Wracam inny” i pozostałe materiały ze Skarbca przygotowałem dla Ciebie kod rabatowy o wartości 15 zł:`),
  `<p style="font-family:monospace;font-size:22px;letter-spacing:3px;color:#C9A24A;margin:0 0 18px;">${esc(c.code)}</p>`,
  P(`<span style="font-size:14px;color:#A3A3A6;">Kod jest jednorazowy, ważny do ${esc(plDate(c.until))} włącznie i działa z tym adresem e-mail przy zamówieniu od 49 zł. Nie obejmuje Rozmowy na progu, programu POWRÓT ani kart podarunkowych. Kod należy wpisać w kasie w polu „Kod rabatowy”.</span>`),
  emailButton("Przejdź do Skarbca", `${site}/skarbiec`),
  `</div>`,
].join("");

// ctx: { name, title, site, next, unsub, code? }
export function followupLaterMail(step: 3 | 7, ctx: any) {
  const hi = ctx.name ? `${esc(ctx.name)}, ` : "";
  const title = `«${esc(ctx.title)}»`;
  if (step === 3) {
    return {
      subject: "Trzy dni po wieczorze",
      html: [
        `<h1>Trzy dni później</h1>`,
        P(`${hi}minęły trzy dni od wieczoru ${title}. To zwykle moment, w którym codzienność wraca z całą siłą, a to, co poruszyło, zaczyna się rozmywać.`),
        P(`Dlatego jedna prosta rzecz, bez opłat: krótki materiał „3 pierwsze ruchy powrotu”. Kilka stron, które pomagają zrobić pierwszy krok, zanim wszystko wróci do starego rytmu.`),
        emailButton("POBIERZ MATERIAŁ", `${ctx.site}/skarbiec/3-pierwsze-ruchy`),
        P(`Jeśli wolisz najpierw sprawdzić, gdzie dziś jesteś — <a href="${esc(ctx.site)}/test">krótki test</a> zajmie kilka minut.`),
        SIGN,
        unsubLine(ctx),
      ].join(""),
    };
  }
  return {
    subject: "Tydzień po wieczorze",
    html: [
      `<h1>Tydzień później</h1>`,
      P(`${hi}tydzień temu był wieczór ${title}. Nie piszę, żeby cokolwiek przyspieszać — powrót ma swoje tempo.`),
      P(`Jeśli jednak czujesz, że chcesz pójść dalej, są dwie drogi:`),
      boxLink("SAMODZIELNIE", `„Wracam inny” — książka do przejścia we własnym tempie, krok po kroku przez cztery etapy powrotu.`, "ZOBACZ KSIĄŻKĘ", `${ctx.site}/skarbiec/wracam-inny`),
      boxLink("W ROZMOWIE", `„Rozmowa na progu” — 90 minut rozmowy, gdy potrzebujesz, żeby ktoś był obok przy jednej ważnej decyzji.`, "ZOBACZ ROZMOWĘ", `${ctx.site}/skarbiec/rozmowa-na-progu`),
      ctx.code ? codeBox(ctx.code, ctx.site) : "",
      P(`A jeśli żadna z nich nie jest teraz dla Ciebie — to też w porządku.`),
      ctx.next ? nextBox(ctx.next, ctx.site) : "",
      SIGN,
      unsubLine(ctx),
    ].join(""),
  };
}

export const followupCtx = (row, site, next) => ({ name: firstName(row.first_name), title: row.title, slug: row.slug, eventId: String(row.event_id || ""), eventType: row.event_type || "", site, next });
export const attended = (row) => !!row.joined_at || row.status === "Obecny";