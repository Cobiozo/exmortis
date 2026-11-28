// Raport miesięczny (28.11.2026): 1. dnia miesiąca o 8:00 czasu polskiego mail do administratora z podsumowaniem
// poprzedniego miesiąca. Tylko odczyt i agregaty — bez danych osób. Podgląd i „wyślij teraz” w Panelu → Statystyki.
import { runSql } from "./supabase.ts";
import { sendMail, adminTo } from "./smtp.ts";
import { APP_URL, loadAppUrl } from "./settings.ts";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const zl = (n) => `${Number(n || 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const num = (n) => Number(n) || 0;
const MONTHS = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];

// current = true → bieżący miesiąc do teraz (podgląd); inaczej poprzedni pełny miesiąc.
const RANGE = (current: boolean) => current
  ? `SELECT (date_trunc('month', now() AT TIME ZONE 'Europe/Warsaw') AT TIME ZONE 'Europe/Warsaw') AS a, now() AS z`
  : `SELECT ((date_trunc('month', now() AT TIME ZONE 'Europe/Warsaw') - interval '1 month') AT TIME ZONE 'Europe/Warsaw') AS a,
            (date_trunc('month', now() AT TIME ZONE 'Europe/Warsaw') AT TIME ZONE 'Europe/Warsaw') AS z`;

export async function monthlyReportData(base44, current = false) {
  const R = RANGE(current);
  const q = (sql) => runSql(base44, `WITH b AS (${R}) ${sql}`, true).catch(() => []);
  const PAID = `public.orders o, b WHERE o.status = 'COMPLETED' AND COALESCE(o.total, 0) > 0 AND NOT public.exm_test_order(o) AND o.created_date >= b.a AND o.created_date < b.z`;
  const [range, sales, buyers, top, sources, free, subs, regs, events, abandoned, powrot, reviews] = await Promise.all([
    q(`SELECT b.a, b.z FROM b`),
    q(`SELECT COALESCE(SUM(o.total), 0)::float8 AS revenue, COUNT(*)::int AS orders FROM ${PAID}`),
    q(`SELECT COUNT(DISTINCT lower(o.buyer_email))::int AS buyers,
         COUNT(DISTINCT lower(o.buyer_email)) FILTER (WHERE NOT EXISTS (SELECT 1 FROM public.orders p WHERE lower(p.buyer_email) = lower(o.buyer_email)
           AND p.status = 'COMPLETED' AND COALESCE(p.total, 0) > 0 AND NOT public.exm_test_order(p) AND p.created_date < b.a))::int AS new_buyers
       FROM ${PAID}`),
    q(`SELECT name, SUM(q)::int AS units, SUM(v)::float8 AS value FROM (
         SELECT COALESCE(pr.name, x.pname) AS name, x.q, CASE WHEN x.v_order > 0 THEN x.v_item * x.total / x.v_order ELSE 0 END AS v FROM (
           SELECT it->>'product_id' AS pid, it->>'name' AS pname, COALESCE((it->>'quantity')::int, 1) AS q,
             COALESCE((it->>'unitPrice')::numeric, 0) * COALESCE((it->>'quantity')::int, 1) / 100 AS v_item,
             SUM(COALESCE((it->>'unitPrice')::numeric, 0) * COALESCE((it->>'quantity')::int, 1) / 100) OVER (PARTITION BY o.id) AS v_order,
             COALESCE(o.total, 0)::numeric AS total
           FROM ${PAID.replace("public.orders o, b", "public.orders o, b, jsonb_array_elements(CASE WHEN jsonb_typeof(o.items::jsonb) = 'array' THEN o.items::jsonb ELSE '[]'::jsonb END) it")}
         ) x LEFT JOIN public.products pr ON pr.id::text = x.pid) y GROUP BY name ORDER BY value DESC LIMIT 5`),
    q(`SELECT COALESCE(NULLIF(to_jsonb(o)->>'source', ''), 'nieznane') AS source, COUNT(*)::int AS n, COALESCE(SUM(o.total), 0)::float8 AS value
       FROM ${PAID} GROUP BY 1 ORDER BY n DESC`),
    q(`SELECT COUNT(*)::int AS n FROM public.orders o, b WHERE COALESCE(o.total, 0) = 0 AND o.status IN ('COMPLETED', 'FREE') AND NOT public.exm_test_order(o)
         AND o.created_date >= b.a AND o.created_date < b.z`),
    q(`SELECT COUNT(*) FILTER (WHERE s.created_date >= b.a AND s.created_date < b.z AND s.status = 'active' AND NOT public.exm_test_email(s.email))::int AS new_active,
         COUNT(*) FILTER (WHERE s.status = 'unsubscribed' AND s.updated_date >= b.a AND s.updated_date < b.z)::int AS unsub,
         COUNT(*) FILTER (WHERE s.status = 'active' AND NOT public.exm_test_email(s.email))::int AS active_now
       FROM public.subscribers s, b`),
    q(`SELECT COUNT(*)::int AS n FROM public.registrations r, b WHERE r.created_at >= b.a AND r.created_at < b.z AND NOT public.exm_test_email(r.email)`),
    q(`SELECT e.title, e.start_datetime, COUNT(r.id)::int AS zapisani,
         COUNT(r.id) FILTER (WHERE r.joined_at IS NOT NULL OR r.status = 'Obecny')::int AS obecni
       FROM public.events e CROSS JOIN b LEFT JOIN public.registrations r ON r.event_id = e.id AND NOT public.exm_test_email(r.email)
       WHERE e.start_datetime >= b.a AND e.start_datetime < b.z GROUP BY e.id, e.title, e.start_datetime ORDER BY e.start_datetime`),
    q(`SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE o.recover_sent_at IS NOT NULL)::int AS reminded
       FROM public.orders o, b WHERE o.status IN ('CANCELED', 'PENDING') AND COALESCE(o.total, 0) > 0 AND NOT public.exm_test_order(o)
         AND o.created_date >= b.a AND o.created_date < b.z`),
    q(`SELECT COUNT(*)::int AS n FROM public.powrot_applications p, b WHERE p.created_date >= b.a AND p.created_date < b.z AND NOT public.exm_test_email(p.email)`),
    q(`SELECT COUNT(*)::int AS n FROM public.product_reviews r, b WHERE r.created_at >= b.a AND r.created_at < b.z`),
  ]);
  const a = range?.[0]?.a ? new Date(range[0].a) : new Date();
  const label = `${MONTHS[Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", month: "numeric" }).format(a)) - 1]} ${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", year: "numeric" }).format(a)}`;
  const s = sales?.[0] || {};
  const bu = buyers?.[0] || {};
  return {
    label, current,
    revenue: num(s.revenue), orders: num(s.orders), avg: num(s.orders) ? num(s.revenue) / num(s.orders) : 0,
    buyers: num(bu.buyers), new_buyers: num(bu.new_buyers),
    top: top || [], sources: sources || [], free: num(free?.[0]?.n),
    subs: subs?.[0] || {}, regs: num(regs?.[0]?.n), events: events || [],
    abandoned: abandoned?.[0] || {}, powrot: num(powrot?.[0]?.n), reviews: num(reviews?.[0]?.n),
  };
}

const SRC = { facebook: "Facebook / Messenger", instagram: "Instagram", google: "Google", newsletter: "Newsletter", direct: "Bezpośrednio", utm: "Link oznaczony", inne: "Inne strony", nieznane: "Nieznane" };
const row = (k, v) => `<tr><td style="padding:6px 0;color:#A3A3A6;font-size:14px;">${k}</td><td style="padding:6px 0;text-align:right;color:#F5EFE1;font-size:14px;">${v}</td></tr>`;
const table = (rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;border-collapse:collapse;">${rows.join("")}</table>`;
const H = (t) => `<p style="margin:26px 0 8px;font-size:11px;letter-spacing:3px;color:#C9A24A;">${t}</p>`;

export function monthlyReportHtml(d, site) {
  const parts = [
    `<h1>Raport: ${esc(d.label)}${d.current ? " (do dziś)" : ""}</h1>`,
    H("SPRZEDAŻ"),
    table([row("Przychód", zl(d.revenue)), row("Opłacone zamówienia", String(d.orders)), row("Średnia wartość", zl(d.avg)),
      row("Kupujący", String(d.buyers)), row("W tym nowi", String(d.new_buyers)), row("Przerwane płatności", `${num(d.abandoned.n)} (przypomnienie: ${num(d.abandoned.reminded)})`)]),
  ];
  if (d.top.length) parts.push(H("NAJLEPSZE PRODUKTY"), table(d.top.map((p) => row(`${esc(p.name)} × ${num(p.units)}`, zl(p.value)))));
  if (d.sources.length) parts.push(H("ŹRÓDŁA ZAKUPÓW"), table(d.sources.map((s) => row(esc(SRC[s.source] || s.source), `${num(s.n)} × · ${zl(s.value)}`))));
  parts.push(H("RELACJE"), table([
    row("Darmowe pobrania", String(d.free)), row("Nowi na Listach powrotu", String(num(d.subs.new_active))),
    row("Wypisani z Listów", String(num(d.subs.unsub))), row("Aktywni na Listach (dziś)", String(num(d.subs.active_now))),
    row("Zapisy na spotkania", String(d.regs)), row("Zgłoszenia POWRÓT", String(d.powrot)), row("Nowe opinie", String(d.reviews)),
  ]));
  if (d.events.length) parts.push(H("SPOTKANIA"), table(d.events.map((e) => row(esc(e.title), `${num(e.obecni)} obecnych z ${num(e.zapisani)}`))));
  parts.push(`<p style="margin:26px 0 0;"><a href="${esc(site)}/admin/statystyki" style="color:#C9A24A;">Szczegóły w panelu →</a></p>`,
    `<p style="margin:14px 0 0;font-size:12px;color:#8A8A8C;">Bez zamówień i kont testowych. Kwoty po rabatach.</p>`);
  return parts.join("");
}

export async function sendMonthlyReport(base44, current = false) {
  await loadAppUrl(base44).catch(() => {});
  const to = await adminTo(base44);
  if (!to) throw new Error("Brak adresu administratora do wysyłki");
  const d = await monthlyReportData(base44, current);
  await sendMail(base44, { kind: "raport_miesieczny", ref: d.label, to, subject: `EXMORTIS — raport: ${d.label}${d.current ? " (do dziś)" : ""}`, html: monthlyReportHtml(d, APP_URL) });
  return { to, label: d.label };
}
