import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, clientIp, requireAdmin } from "../_shared/supabase.ts";
import { normalizeServerVideo, normalizeVideo } from "../_shared/libraryMedia.ts";
import { libSettings } from "../_shared/libraryAccess.ts";
import { signServerVideo } from "../_shared/videoSign.ts";
import { checkVideoAbuse } from "../_shared/videoGuard.ts";

// Głos → Wieczory (2.12.2026, etap 4b): nagrania Wieczorów powrotu w bibliotece.
// list  — bez logowania: tylko opis nagrań opublikowanych w Głosie (tytuł, data, czas, okładka, części) i najbliższy
//         wieczór na żywo. Adres pliku nigdy nie trafia do listy.
// play  — tylko zalogowani (decyzja Dawida 2.12): link do odtwarzacza (YouTube/Vimeo) albo krótko ważny, podpisany
//         link do pliku z własnego serwera; znak wodny po stronie przeglądarki, rejestr odtworzeń jak w nagraniach kont.
// admin_set — tylko admin: przełącznik „Pokaż w Głosie” i części nagrania (bez zmiany reszty spotkania).
const END = `e.start_datetime + (COALESCE(e.duration_minutes,60) * interval '1 minute')`;
const PUB = `e.glos_publikacja AND e.recording_url IS NOT NULL AND e.status = 'Opublikowane' AND ${END} < now()`;

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");

    if (action === "list") {
      const items = await runSql(base44,
        `SELECT e.id, e.title, e.subtitle, e.slug, e.start_datetime, e.duration_minutes, e.cover_image, e.glos_czesci
           FROM public.events e WHERE ${PUB} ORDER BY e.start_datetime DESC LIMIT 100`, true);
      const next = (await runSql(base44,
        `SELECT e.id, e.title, e.subtitle, e.slug, e.short_path, e.start_datetime, e.format
           FROM public.events e WHERE e.status = 'Opublikowane' AND e.start_datetime > now()
          ORDER BY e.start_datetime ASC LIMIT 1`, true))[0] || null;
      return Response.json({ items: items || [], next });
    }

    if (action === "play" || action === "violation") {
      const me = await base44.auth.me().catch(() => null);
      if (!me?.email) return Response.json({ error: "Zaloguj się, aby oglądać nagrania." }, { status: 401 });
      if (me.role === "zablokowane") return Response.json({ error: "To konto jest zablokowane." }, { status: 403 });
      const email = String(me.email).trim().toLowerCase();
      const id = String(body.event_id || "").slice(0, 80);
      const ev = (await runSql(base44,
        `SELECT e.id, e.title, e.recording_url, (${PUB}) AS pub FROM public.events e WHERE e.id = ${escStr(id)}`, true))[0];
      const ip = clientIp(req);
      if (action === "violation") {
        if (ev) await base44.asServiceRole.entities.SecurityLog.create({ type: "znak_wodny", user_email: email, ip, details: `Głos, nagranie: ${ev.title}` }).catch(() => {});
        return Response.json({ ok: true });
      }
      if (!ev?.recording_url || (!ev.pub && me.role !== "admin")) return Response.json({ error: "To nagranie nie jest dostępne." }, { status: 403 });
      const blocked = await checkVideoAbuse(base44, email, ip);
      if (blocked) return Response.json({ error: blocked }, { status: 429 });
      const s = await libSettings(base44).catch(() => null);
      const server = normalizeServerVideo(ev.recording_url, s?.video_domains || []);
      const embed = server ? null : normalizeVideo(ev.recording_url);
      if (!server && !embed) return Response.json({ error: "Nagranie jest chwilowo niedostępne." }, { status: 502 });
      await base44.asServiceRole.entities.PlaybackLog.create({
        user_email: email, product_id: `glos:${ev.id}`, lesson_id: `nagranie:${ev.id}`, lesson_title: `Głos: ${ev.title}`,
        ip, user_agent: (req.headers.get("user-agent") || "").slice(0, 300),
      }).catch(() => {});
      const license = String(me.id || email).replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase();
      if (embed) return Response.json({ embed: embed.embed, provider: embed.provider, license });
      const signed = await signServerVideo(base44, server, null, null).catch(() => null);
      return Response.json({ url: signed?.url || server, server: true, expires_in: signed?.expires_in || null, protected: !!signed, license });
    }

    if (action === "admin_get" || action === "admin_set") {
      await requireAdmin(base44);
      const id = String(body.event_id || "").slice(0, 80);
      if (!id) return Response.json({ error: "Brak spotkania" }, { status: 400 });
      if (action === "admin_set") {
        const pub = body.glos_publikacja === true;
        const czesci = String(body.glos_czesci ?? "").slice(0, 4000);
        await runSql(base44, `UPDATE public.events SET glos_publikacja = ${pub ? "true" : "false"}, glos_czesci = ${czesci.trim() ? escStr(czesci) : "NULL"} WHERE id = ${escStr(id)}`);
      }
      const row = (await runSql(base44, `SELECT glos_publikacja, glos_czesci FROM public.events WHERE id = ${escStr(id)}`, true))[0];
      return Response.json({ glos_publikacja: !!row?.glos_publikacja, glos_czesci: row?.glos_czesci || "" });
    }

    return Response.json({ error: "Nieznana akcja" }, { status: 400 });
  } catch (error) {
    const msg = String(error?.message || error);
    return Response.json({ error: msg.slice(0, 300) }, { status: msg === "FORBIDDEN" ? 403 : 500 });
  }
};

// === Supabase Edge ===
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
    console.error("edge:", msg.slice(0, 300));
    return Response.json({ error: msg.slice(0, 300) }, { status: 500, headers: CORS });
  }
});
