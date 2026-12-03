import { createClientFromRequest } from "../_shared/compat.ts";
import { requireAdmin } from "../_shared/supabase.ts";

// Kopia miniatury z YouTube jako okładki (audyt 3.12.2026, S4). Tylko administrator.
// Okładka nie może wskazywać na i.ytimg.com — przeglądarka słuchacza łączyłaby się z Google przed zgodą.
// Funkcja pobiera miniaturę po stronie serwera (stały host i.ytimg.com, bez podążania za przekierowaniami),
// a panel przycina ją do kwadratu i wgrywa do własnego magazynu exmortis.pl.
const MAX = 3 * 1024 * 1024;
const SIZES = ["maxresdefault", "sddefault", "hqdefault"];

const handler = async function (req: Request) {
  const base44 = createClientFromRequest(req);
  await requireAdmin(base44);
  const body: any = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return Response.json({ error: "Nieprawidłowy identyfikator filmu" }, { status: 400 });
  for (const size of SIZES) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`, { redirect: "manual" }).catch(() => null);
    if (!r || r.status !== 200) continue;
    const type = String(r.headers.get("content-type") || "");
    if (!/^image\/(jpeg|webp|png)$/i.test(type)) continue;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (!buf.length || buf.length > MAX) continue;
    // Brak miniatury maxres: YouTube zwraca szary obrazek 120×90 (~1 kB) — pomijamy bardzo małe pliki.
    if (buf.length < 4000 && size !== "hqdefault") continue;
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return Response.json({ b64: btoa(bin), type, size });
  }
  return Response.json({ error: "Nie znaleziono miniatury tego filmu" }, { status: 404 });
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
    const msg = String((e as any)?.message || e);
    const status = msg === "FORBIDDEN" ? 403 : 500;
    console.error("ytOkladka:", msg.slice(0, 300));
    return Response.json({ error: status === 403 ? "Brak dostępu" : "Nie udało się pobrać miniatury" }, { status, headers: CORS });
  }
});
