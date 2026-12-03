import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";

// Studio spotkań (2.12.2026): biblioteka zapisanych konfiguracji (tylko rola admin, sprawdzane na serwerze).
// list — konfiguracje od najnowszej; save — nowa albo zmiana (id); duplicate — kopia z dopiskiem „(kopia)”; delete.
const MAX_JSON = 200000;

// Pilot z telefonu (3.12.2026): panel co ~1,5 s zapisuje stan nadawania i odbiera polecenia; telefon czyta stan i dodaje polecenia.
const PILOT_CMDS = new Set(["go", "break", "add", "now", "pause_timer", "blank", "mute", "play", "pause", "next", "alert", "hide_alert"]);
const okKod = (k: string) => /^[A-Za-z0-9_-]{16,64}$/.test(k);

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    await requireAdmin(base44);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");
    const id = String(body.id || "");
    const okId = /^[0-9a-f-]{36}$/i.test(id);

    if (action.startsWith("pilot_")) {
      const kod = String(body.kod || "");
      if (!okKod(kod)) return Response.json({ error: "Nieprawidłowy kod pilota" }, { status: 400 });
      if (action === "pilot_sync") {
        const stan = JSON.stringify(body.stan || {});
        if (stan.length > 20000) return Response.json({ error: "Stan jest za duży" }, { status: 400 });
        await runSql(base44, `INSERT INTO public.studio_pilot (kod) VALUES (${escStr(kod)}) ON CONFLICT (kod) DO NOTHING`);
        // Odbiór poleceń i wyczyszczenie kolejki w jednym kroku (blokada wiersza — żadne polecenie nie zginie).
        const rows = await runSql(base44, `UPDATE public.studio_pilot p SET stan = ${escStr(stan)}::jsonb, polecenia = '[]'::jsonb, updated_at = now()
          FROM (SELECT kod, polecenia FROM public.studio_pilot WHERE kod = ${escStr(kod)} FOR UPDATE) o
          WHERE p.kod = o.kod RETURNING o.polecenia AS polecenia`, true);
        if (Math.random() < 0.02) await runSql(base44, `DELETE FROM public.studio_pilot WHERE updated_at < now() - interval '2 days'`).catch(() => {});
        return Response.json({ polecenia: rows?.[0]?.polecenia || [] });
      }
      if (action === "pilot_get") {
        const rows = await runSql(base44, `SELECT stan, updated_at FROM public.studio_pilot WHERE kod = ${escStr(kod)}`, true);
        return Response.json({ stan: rows?.[0]?.stan || null, updated_at: rows?.[0]?.updated_at || null });
      }
      if (action === "pilot_cmd") {
        const name = String(body.cmd?.name || "");
        if (!PILOT_CMDS.has(name)) return Response.json({ error: "Nieznane polecenie" }, { status: 400 });
        const arg = body.cmd?.arg;
        const safeArg = typeof arg === "number" && Number.isFinite(arg) ? arg : typeof arg === "string" ? arg.slice(0, 120) : null;
        const cmd = JSON.stringify([{ name, arg: safeArg, at: Date.now() }]);
        await runSql(base44, `UPDATE public.studio_pilot SET polecenia = CASE WHEN jsonb_array_length(polecenia) < 30 THEN polecenia || ${escStr(cmd)}::jsonb ELSE polecenia END WHERE kod = ${escStr(kod)}`);
        return Response.json({ ok: true });
      }
      if (action === "pilot_end") {
        await runSql(base44, `DELETE FROM public.studio_pilot WHERE kod = ${escStr(kod)}`);
        return Response.json({ ok: true });
      }
      return Response.json({ error: "Nieznana akcja" }, { status: 400 });
    }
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
