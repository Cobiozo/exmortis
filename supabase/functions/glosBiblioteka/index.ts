import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr } from "../_shared/supabase.ts";

// Głos → Moja biblioteka (2.12.2026, etap 5). Każda osoba widzi i zmienia wyłącznie swoje wpisy (po e-mailu z sesji).
// Typy: ulubiony (utwór), album (zapisane wydawnictwo), odcinek (zapisany odcinek), ocena (prywatna 1–5),
// playlista (własna: nazwa + utwory), postep (podcast:/wieczor: — pozycja i „odsłuchane”), historia (ostatnie 100).
// get — wszystko naraz; set — zapis jednego wpisu; del — usunięcie; batch — kilka zapisów (np. postęp).
const TYPY = new Set(["ulubiony", "album", "odcinek", "ocena", "playlista", "postep", "historia"]);
const MAX_ROWS = 2000;
const cleanRef = (v) => String(v ?? "").replace(/[^\w:.\-]/g, "").slice(0, 120);

function cleanDane(typ, d) {
  d = d && typeof d === "object" ? d : {};
  if (typ === "ocena") { const n = Math.round(Number(d.n)); if (!(n >= 1 && n <= 5)) throw Object.assign(new Error("Ocena 1–5"), { isValidation: true }); return { n }; }
  if (typ === "playlista") {
    const nazwa = String(d.nazwa || "").replace(/\s+/g, " ").trim().slice(0, 80) || "Moja playlista";
    const utwory = (Array.isArray(d.utwory) ? d.utwory : []).map(cleanRef).filter(Boolean).slice(0, 500);
    return { nazwa, utwory };
  }
  if (typ === "postep") return { pos: Math.max(0, Math.round(Number(d.pos) || 0)), done: !!d.done };
  if (typ === "historia") return { kind: ["utwor", "podcast", "wieczor", "wideo"].includes(d.kind) ? d.kind : "utwor" };
  return {};
}

const handler = async function (req) {
  const base44 = createClientFromRequest(req);
  const me = await base44.auth.me().catch(() => null);
  if (!me?.email) return Response.json({ error: "Zaloguj się, aby korzystać z biblioteki." }, { status: 401 });
  if (me.role === "zablokowane") return Response.json({ error: "To konto jest zablokowane." }, { status: 403 });
  const email = escStr(String(me.email).trim().toLowerCase());
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "get");

  const upsert = async (typ, ref, dane) => {
    await runSql(base44, `INSERT INTO public.glos_biblioteka (email, typ, ref, dane, updated_at)
      VALUES (${email}, ${escStr(typ)}, ${escStr(ref)}, ${escStr(JSON.stringify(dane))}::jsonb, now())
      ON CONFLICT (email, typ, ref) DO UPDATE SET dane = EXCLUDED.dane, updated_at = now()`);
  };

  if (action === "get") {
    const rows = await runSql(base44, `SELECT typ, ref, dane, updated_at FROM public.glos_biblioteka WHERE email = ${email}
      ORDER BY updated_at DESC LIMIT ${MAX_ROWS}`, true);
    return Response.json({ items: rows || [] });
  }

  if (action === "set" || action === "batch") {
    const list = action === "batch" ? (Array.isArray(body.items) ? body.items.slice(0, 50) : []) : [body];
    const count = Number((await runSql(base44, `SELECT count(*)::int AS n FROM public.glos_biblioteka WHERE email = ${email}`, true))[0]?.n || 0);
    if (count > MAX_ROWS + 200) return Response.json({ error: "Biblioteka jest pełna." }, { status: 400 });
    for (const it of list) {
      const typ = String(it.typ || "");
      const ref = cleanRef(it.ref);
      if (!TYPY.has(typ) || !ref) return Response.json({ error: "Nieprawidłowy wpis" }, { status: 400 });
      await upsert(typ, ref, cleanDane(typ, it.dane));
    }
    if (list.some((x) => x.typ === "historia")) {
      await runSql(base44, `DELETE FROM public.glos_biblioteka WHERE email = ${email} AND typ = 'historia' AND id NOT IN (
        SELECT id FROM public.glos_biblioteka WHERE email = ${email} AND typ = 'historia' ORDER BY updated_at DESC LIMIT 100)`);
    }
    return Response.json({ ok: true });
  }

  if (action === "del") {
    const typ = String(body.typ || "");
    const ref = cleanRef(body.ref);
    if (!TYPY.has(typ) || !ref) return Response.json({ error: "Nieprawidłowy wpis" }, { status: 400 });
    await runSql(base44, `DELETE FROM public.glos_biblioteka WHERE email = ${email} AND typ = ${escStr(typ)} AND ref = ${escStr(ref)}`);
    return Response.json({ ok: true });
  }

  return Response.json({ error: "Nieznana akcja" }, { status: 400 });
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
    const status = e && e.isValidation ? 400 : 500;
    console.error("edge:", msg.slice(0, 300));
    return Response.json({ error: msg.slice(0, 300) }, { status, headers: CORS });
  }
});