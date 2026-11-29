import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";
import { ensureReviewsTable, plainText } from "../_shared/reviews.ts";
import { clearSnap } from "../_shared/snapshot.ts";
import { sendMail } from "../_shared/smtp.ts";
import { APP_URL, loadAppUrl } from "../_shared/settings.ts";
import { emailButton } from "../_shared/emailLayout.ts";

// Prośba o opinię (28.11.2026): opłacone zamówienia sprzed 7+ dni bez opinii; mail wysyłany WYŁĄCZNIE ręcznie, raz na zamówienie.
const ASK_SQL = (extra = "") => `WITH paid AS (SELECT o.id::text AS id, lower(o.buyer_email) AS email, o.buyer_name, o.created_date, o.review_asked_at, o.items
    FROM public.orders o WHERE o.status = 'COMPLETED' AND COALESCE(o.total, 0) > 0 AND NOT public.exm_test_order(o)
      AND o.created_date < now() - interval '7 days' ${extra}),
  it AS (SELECT p.*, x->>'product_id' AS pid, x->>'name' AS pname FROM paid p,
    jsonb_array_elements(CASE WHEN jsonb_typeof(p.items::jsonb) = 'array' THEN p.items::jsonb ELSE '[]'::jsonb END) x
    WHERE x->>'product_id' IS NOT NULL AND NOT COALESCE((x->>'gift')::boolean, false))
  SELECT it.id AS order_id, it.email, it.buyer_name, it.created_date, it.review_asked_at,
    string_agg(DISTINCT COALESCE(pr.name, it.pname), ', ') AS products,
    EXISTS (SELECT 1 FROM public.exm_user u WHERE lower(u.data->>'email') = it.email) AS konto
  FROM it LEFT JOIN public.products pr ON pr.id::text = it.pid
  WHERE COALESCE(pr.product_type, '') NOT IN ('karta', 'usluga')
    AND NOT EXISTS (SELECT 1 FROM public.product_reviews r WHERE r.order_id = it.id AND r.product_id = it.pid)
  GROUP BY it.id, it.email, it.buyer_name, it.created_date, it.review_asked_at ORDER BY it.created_date DESC LIMIT 200`;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const P = (t) => `<p style="margin:0 0 18px;">${t}</p>`;

// Panel Skarbca → OPINIE (tylko rola admin).
// list   — lista z filtrem statusu + liczniki.
// status — publikacja / odrzucenie / ukrycie ponownie.
// reply  — odpowiedź exmortis (czysty tekst). Treści opinii nie da się zmienić — to jest jej autentyczność.
const STATUSES = ["oczekuje", "opublikowana", "odrzucona"];

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    await requireAdmin(base44);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");
    await ensureReviewsTable(base44);

    if (action === "ask_list") {
      return Response.json({ items: (await runSql(base44, ASK_SQL(), true).catch(() => [])) || [] });
    }
    if (action === "ask_send") {
      const oid = String(body.order_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(oid)) return Response.json({ error: "Brak zamówienia" }, { status: 400 });
      const [o] = await runSql(base44, ASK_SQL(`AND o.id::text = ${escStr(oid)}`), true);
      if (!o) return Response.json({ error: "To zamówienie ma już opinię albo nie spełnia warunków (opłacone, 7+ dni, nie testowe)." }, { status: 400 });
      if (o.review_asked_at) return Response.json({ error: `Prośba była już wysłana ${new Date(o.review_asked_at).toLocaleDateString("pl-PL")}.` }, { status: 409 });
      await loadAppUrl(base44).catch(() => {});
      const site = APP_URL;
      const html = [
        `<h1>Prośba o opinię</h1>`,
        P(`Dzień dobry,`),
        P(`dziękuję za zakup: <strong>${esc(o.products)}</strong>. Będę wdzięczny za krótką opinię — o tym, co okazało się pomocne, i o tym, czego zabrakło.`),
        P(`Opinie pomagają innym osobom podjąć decyzję. Publikuję zarówno opinie pozytywne, jak i krytyczne.`),
        P(`W podziękowaniu za opinię otrzymasz e-mailem kod rabatowy o wartości 15 zł, ważny 90 dni. Kod przysługuje niezależnie od wystawionej oceny.`),
        emailButton("Napisz opinię", `${site}/konto?tab=zakupy`),
        o.konto ? "" : P(`<span style="font-size:14px;color:#A3A3A6;">Opinię dodaje się w koncie. Jeśli nie masz jeszcze konta, możesz je założyć na ten adres e-mail (${esc(o.email)}) — zakup pojawi się w nim automatycznie.</span>`),
        `<p style="margin:30px 0 0;">Z wyrazami szacunku<br>Dawid</p><p style="margin:4px 0 0;font-size:13px;color:#A3A3A6;">To jedyna wiadomość w tej sprawie. Na ten e-mail można również odpowiedzieć bezpośrednio.</p>`,
      ].join("");
      const mark = await runSql(base44, `UPDATE public.orders SET review_asked_at = now() WHERE id::text = ${escStr(oid)} AND review_asked_at IS NULL RETURNING id`);
      if (!mark?.length) return Response.json({ error: "Prośba była już wysłana." }, { status: 409 });
      try {
        await sendMail(base44, { kind: "opinia_prosba", ref: oid, to: o.email, subject: "EXMORTIS — prośba o opinię", html });
      } catch (e) {
        await runSql(base44, `UPDATE public.orders SET review_asked_at = NULL WHERE id::text = ${escStr(oid)}`).catch(() => {});
        throw e;
      }
      return Response.json({ ok: true, email: o.email });
    }

    if (action === "list") {
      const status = STATUSES.includes(String(body.status)) ? String(body.status) : "oczekuje";
      const [rows, counts] = await Promise.all([
        runSql(
          base44,
          `SELECT r.id, r.product_id, r.order_id, r.display_name, r.rating, r.body, r.status, r.reply,
                  r.created_at, r.published_at, p.name AS product_name, p.slug AS product_slug
           FROM public.product_reviews r LEFT JOIN public.products p ON p.id::text = r.product_id
           WHERE r.status = ${escStr(status)} ORDER BY r.created_at DESC LIMIT 200`,
          true
        ),
        runSql(base44, `SELECT status, count(*)::int AS c FROM public.product_reviews GROUP BY status`, true).catch(() => []),
      ]);
      return Response.json({
        reviews: rows || [],
        counts: Object.fromEntries((counts || []).map((c) => [String(c.status), Number(c.c) || 0])),
        status,
      });
    }

    // Sam licznik oczekujących (dla przycisku w panelu Skarbca).
    if (action === "counts") {
      const counts = await runSql(base44, `SELECT status, count(*)::int AS c FROM public.product_reviews GROUP BY status`, true).catch(() => []);
      return Response.json({ counts: Object.fromEntries((counts || []).map((c) => [String(c.status), Number(c.c) || 0])) });
    }

    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Nieprawidłowa opinia" }, { status: 400 });

    if (action === "status") {
      const status = STATUSES.includes(String(body.status)) ? String(body.status) : "";
      if (!status) return Response.json({ error: "Nieprawidłowy status" }, { status: 400 });
      await runSql(
        base44,
        `UPDATE public.product_reviews
         SET status = ${escStr(status)},
             published_at = CASE WHEN ${escStr(status)} = 'opublikowana' THEN COALESCE(published_at, now()) ELSE published_at END
         WHERE id = ${escStr(id)}`
      );
      // Średnia na karcie produktu liczy się z kopii katalogu — oznaczamy ją jako starą
      // przy każdej zmianie statusu (publikacja, odrzucenie, ukrycie ponownie).
      await clearSnap(base44, "products:").catch(() => {});
      return Response.json({ ok: true });
    }

    if (action === "reply") {
      const raw = String(body.reply ?? "").trim();
      const reply = raw ? plainText(raw, { min: 1, max: 600, label: "Odpowiedź" }) : null;
      await runSql(base44, `UPDATE public.product_reviews SET reply = ${reply ? escStr(reply) : "NULL"} WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true, reply });
    }

    return Response.json({ error: "Nieznana akcja" }, { status: 400 });
  } catch (error) {
    if (String(error?.message || "").includes("FORBIDDEN")) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const bad = /^(Opinia|Podpis|Odpowiedź)/.test(String(error?.message || ""));
    return Response.json({ error: error.message }, { status: bad ? 400 : 500 });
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
