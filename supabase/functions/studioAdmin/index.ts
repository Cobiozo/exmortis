import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";

// Studio spotkań (2.12.2026): biblioteka zapisanych konfiguracji (tylko rola admin, sprawdzane na serwerze).
// list — konfiguracje od najnowszej; save — nowa albo zmiana (id); duplicate — kopia z dopiskiem „(kopia)”; delete.
const MAX_JSON = 200000;

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    await requireAdmin(base44);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");
    const id = String(body.id || "");
    const okId = /^[0-9a-f-]{36}$/i.test(id);

    if (action === "list") {
      const rows = await runSql(base44, `SELECT id::text AS id, nazwa, dane, created_at, updated_at FROM public.studio_konfiguracje ORDER BY updated_at DESC LIMIT 100`, true);
      return Response.json({ items: rows || [] });
    }
    if (action === "save") {
      const nazwa = String(body.nazwa || "").replace(/\s+/g, " ").trim().slice(0, 120) || "Konfiguracja";
      const dane = JSON.stringify(body.dane || {});
      if (dane.length > MAX_JSON) return Response.json({ error: "Konfiguracja jest za duża" }, { status: 400 });
      if (okId) {
        await runSql(base44, `UPDATE public.studio_konfiguracje SET nazwa = ${escStr(nazwa)}, dane = ${escStr(dane)}::jsonb, updated_at = now() WHERE id::text = ${escStr(id)}`);
        return Response.json({ ok: true, id });
      }
      const newId = crypto.randomUUID();
      await runSql(base44, `INSERT INTO public.studio_konfiguracje (id, nazwa, dane) VALUES (${escStr(newId)}::uuid, ${escStr(nazwa)}, ${escStr(dane)}::jsonb)`);
      return Response.json({ ok: true, id: newId });
    }
    if (action === "duplicate" && okId) {
      const newId = crypto.randomUUID();
      await runSql(base44, `INSERT INTO public.studio_konfiguracje (id, nazwa, dane)
        SELECT ${escStr(newId)}::uuid, left(nazwa || ' (kopia)', 120), jsonb_set(dane, '{nazwa}', to_jsonb(left(nazwa || ' (kopia)', 120)))
        FROM public.studio_konfiguracje WHERE id::text = ${escStr(id)}`);
      return Response.json({ ok: true, id: newId });
    }
    if (action === "delete" && okId) {
      await runSql(base44, `DELETE FROM public.studio_konfiguracje WHERE id::text = ${escStr(id)}`);
      return Response.json({ ok: true });
    }
    return Response.json({ error: "Nieznana akcja" }, { status: 400 });
  } catch (error) {
    if (String(error?.message || "").includes("FORBIDDEN")) return Response.json({ error: "Brak dostępu" }, { status: 403 });
    console.error("studioAdmin:", error?.message);
    return Response.json({ error: "Nie udało się zapisać konfiguracji" }, { status: 500 });
  }
};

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
