import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, clientIp, requireAdmin } from "../_shared/supabase.ts";
import { normalizeServerVideo, normalizeVideo } from "../_shared/libraryMedia.ts";
import { libSettings } from "../_shared/libraryAccess.ts";
import { signServerVideo } from "../_shared/videoSign.ts";
import { checkVideoAbuse } from "../_shared/videoGuard.ts";

// Głos → Wideo (6.12.2026, decyzja Dawida): filmy niezależne od spotkań, opcjonalnie w kolekcjach.
// list  — bez logowania: opisy filmów opublikowanych (bez adresu pliku), kolekcje z filmami, najbliższy wieczór na żywo.
// play  — tylko zalogowani: podpisany, krótko ważny link (magazyn prywatny / własny serwer) albo odtwarzacz YouTube/Vimeo;
//         rejestr odtworzeń i limit nadużyć jak w nagraniach kursów. Admin może odtworzyć szkic (podgląd).
// admin_* — tylko admin: filmy, kolekcje, kolejność, wypełnienie formularza z danych spotkania.
// Publikacja wymaga pliku i potwierdzenia, że na nagraniu nie ma uczestników (Regulamin §12 ust. 3, §18) — pilnuje też baza.
const PUB = `w.status = 'opublikowane' AND (w.publikacja_od IS NULL OR w.publikacja_od <= now())`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIV = /^(cf\/)?private\/[A-Za-z0-9._-]{1,200}$/;
const IMG = (v) => /^\/media\/public\/[A-Za-z0-9._-]{1,200}$/.test(v) || /^https:\/\/[^\s"'<>]{1,490}$/.test(v);
const STATUS = new Set(["szkic", "opublikowane", "ukryte"]);
const bad = (msg, status = 400) => Response.json({ error: msg }, { status });
const str = (v, max) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const nul = (v) => (v ? escStr(v) : "NULL");

const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");

async function uniqueSlug(base44, table, want, id) {
  const base = slugify(want) || "wideo";
  const taken = async (s) => (await runSql(base44,
    `SELECT 1 FROM public.${table} WHERE slug = ${escStr(s)}${id ? ` AND id <> ${escStr(id)}` : ""} LIMIT 1`, true)).length > 0;
  if (!(await taken(base))) return base;
  for (let i = 2; i < 50; i++) {
    const s = `${base.slice(0, 74)}-${i}`;
    if (!(await taken(s))) return s;
  }
  return `${base.slice(0, 72)}-${crypto.randomUUID().slice(0, 6)}`;
}

const LIST_COLS = `w.id, w.tytul, w.slug, w.opis, COALESCE(w.okladka, e.cover_image) AS okladka, w.dlugosc_s, w.czesci,
  w.kolekcja_id, w.kolejnosc, w.data_nagrania, w.event_id, COALESCE(w.publikacja_od, w.created_at) AS opublikowano, e.slug AS ev_slug,
  substring(w.zrodlo_url from '(?:youtu\\.be/|[?&]v=|youtube(?:-nocookie)?\\.com/(?:embed|shorts|live)/)([A-Za-z0-9_-]{11})') AS yt`;
// yt (18.12.2026): tylko identyfikator filmu z publicznego YouTube — taki film strona odtwarza bez logowania
// (YouTube i tak jest publiczny). Adresy plików i innych źródeł nadal nie wychodzą poza akcję „play”.

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");

    if (action === "list") {
      const items = await runSql(base44,
        `SELECT ${LIST_COLS} FROM public.glos_wideo w LEFT JOIN public.events e ON e.id = w.event_id
          WHERE ${PUB} ORDER BY COALESCE(w.data_nagrania, w.created_at::date) DESC, w.kolejnosc, w.created_at DESC LIMIT 300`, true);
      const kolekcje = await runSql(base44,
        `SELECT k.id, k.tytul, k.slug, k.opis, k.okladka FROM public.glos_wideo_kolekcje k
          WHERE k.status = 'opublikowana' AND EXISTS (SELECT 1 FROM public.glos_wideo w WHERE w.kolekcja_id = k.id AND ${PUB})
          ORDER BY k.kolejnosc, k.tytul`, true);
      const next = (await runSql(base44,
        `SELECT e.id, e.title, e.slug, e.short_path, e.start_datetime, e.format FROM public.events e
          WHERE e.status = 'Opublikowane' AND e.start_datetime > now()
            AND (e.event_type ILIKE '%wiecz%' OR e.title ILIKE 'wiecz%')
          ORDER BY e.start_datetime ASC LIMIT 1`, true))[0] || null;
      return Response.json({ items: items || [], kolekcje: kolekcje || [], next });
    }

    if (action === "play" || action === "violation") {
      const me = await base44.auth.me().catch(() => null);
      if (!me?.email) return bad("Zaloguj się, aby oglądać filmy.", 401);
      if (me.role === "zablokowane") return bad("To konto jest zablokowane.", 403);
      const email = String(me.email).trim().toLowerCase();
      const id = String(body.id || "");
      if (!UUID.test(id)) return bad("To nagranie nie jest dostępne.", 404);
      const w = (await runSql(base44,
        `SELECT w.id, w.tytul, w.plik_uri, w.zrodlo_url, (${PUB}) AS pub FROM public.glos_wideo w WHERE w.id = ${escStr(id)}`, true))[0];
      const ip = clientIp(req);
      if (action === "violation") {
        if (w) await base44.asServiceRole.entities.SecurityLog.create({ type: "znak_wodny", user_email: email, ip, details: `Głos, wideo: ${w.tytul}` }).catch(() => {});
        return Response.json({ ok: true });
      }
      if (!w || (!w.pub && me.role !== "admin") || (!w.plik_uri && !w.zrodlo_url)) return bad("To nagranie nie jest dostępne.", 403);
      const blocked = await checkVideoAbuse(base44, email, ip);
      if (blocked) return bad(blocked, 429);
      await base44.asServiceRole.entities.PlaybackLog.create({
        user_email: email, product_id: `glos:wideo:${w.id}`, lesson_id: `wideo:${w.id}`, lesson_title: `Głos: ${w.tytul}`,
        ip, user_agent: (req.headers.get("user-agent") || "").slice(0, 300),
      }).catch(() => {});
      const license = String(me.id || email).replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase();
      if (w.plik_uri) {
        const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri: w.plik_uri, expires_in: 3600 });
        return Response.json({ url: signed_url, expires_in: 3600, license });
      }
      const s = await libSettings(base44).catch(() => null);
      const server = normalizeServerVideo(w.zrodlo_url, s?.video_domains || []);
      const embed = server ? null : normalizeVideo(w.zrodlo_url);
      if (!server && !embed) return bad("Nagranie jest chwilowo niedostępne.", 502);
      if (embed) return Response.json({ embed: embed.embed, provider: embed.provider, license });
      const signed = await signServerVideo(base44, server, null, null).catch(() => null);
      return Response.json({ url: signed?.url || server, expires_in: signed?.expires_in || null, license });
    }

    // ===== Panel (tylko admin) =====
    await requireAdmin(base44);
    const id = String(body.id || "");
    const okId = UUID.test(id);

    if (action === "admin_list") {
      const items = await runSql(base44,
        `SELECT w.id, w.tytul, w.slug, w.opis, w.okladka, w.plik_uri, w.plik_nazwa, w.zrodlo_url, w.dlugosc_s, w.czesci, w.kolekcja_id,
                w.kolejnosc, w.status, w.data_nagrania, w.publikacja_od, w.event_id, w.bez_uczestnikow_ok, w.updated_at,
                e.title AS ev_title, e.cover_image AS ev_cover,
                (SELECT count(DISTINCT p.data->>'user_email') FROM public.exm_playbacklog p WHERE p.data->>'product_id' = 'glos:wideo:' || w.id::text) AS widzowie
           FROM public.glos_wideo w LEFT JOIN public.events e ON e.id = w.event_id
          ORDER BY COALESCE(w.data_nagrania, w.created_at::date) DESC, w.kolejnosc, w.created_at DESC`, true);
      const kolekcje = await runSql(base44,
        `SELECT k.*, (SELECT count(*) FROM public.glos_wideo w WHERE w.kolekcja_id = k.id) AS filmy
           FROM public.glos_wideo_kolekcje k ORDER BY k.kolejnosc, k.tytul`, true);
      return Response.json({ items: items || [], kolekcje: kolekcje || [] });
    }

    if (action === "save") {
      const d = body.dane || {};
      const tytul = str(d.tytul, 200);
      if (!tytul) return bad("Wpisz tytuł filmu.");
      const status = STATUS.has(d.status) ? d.status : "szkic";
      const plik_uri = str(d.plik_uri, 220);
      if (plik_uri && !PRIV.test(plik_uri)) return bad("Nieprawidłowy plik — wgraj go ponownie.");
      const zrodlo_url = plik_uri ? "" : str(d.zrodlo_url, 500);
      if (zrodlo_url) {
        const s = await libSettings(base44).catch(() => null);
        if (!normalizeServerVideo(zrodlo_url, s?.video_domains || []) && !normalizeVideo(zrodlo_url)) {
          return bad("Tego adresu nie da się odtworzyć. Podaj plik MP4 z zaufanej domeny (Biblioteka → ustawienia) albo link Vimeo / YouTube.");
        }
      }
      const okladka = str(d.okladka, 500);
      if (okladka && !IMG(okladka)) return bad("Nieprawidłowy adres okładki.");
      const kolekcja_id = UUID.test(String(d.kolekcja_id || "")) ? String(d.kolekcja_id) : "";
      const event_id = str(d.event_id, 80);
      const data_nagrania = /^\d{4}-\d{2}-\d{2}$/.test(String(d.data_nagrania || "")) ? String(d.data_nagrania) : "";
      const pubOd = d.publikacja_od ? new Date(String(d.publikacja_od)) : null;
      if (pubOd && isNaN(pubOd.getTime())) return bad("Sprawdź datę publikacji.");
      const dl = Math.round(Number(d.dlugosc_s) || 0);
      const ok = d.bez_uczestnikow_ok === true;
      if (status === "opublikowane" && !plik_uri && !zrodlo_url) return bad("Do publikacji potrzebny jest plik albo link do nagrania.");
      if (status === "opublikowane" && !ok) return bad("Przed publikacją potwierdź, że na nagraniu nie ma uczestników.");
      const slug = await uniqueSlug(base44, "glos_wideo", str(d.slug, 90) || tytul, okId ? id : null);
      const cols = `tytul, slug, opis, okladka, plik_uri, plik_nazwa, zrodlo_url, dlugosc_s, czesci, kolekcja_id, kolejnosc, status,
        data_nagrania, publikacja_od, event_id, bez_uczestnikow_ok, updated_at`;
      const vals = `${escStr(tytul)}, ${escStr(slug)}, ${nul(str(d.opis, 4000))}, ${nul(okladka)}, ${nul(plik_uri)},
        ${nul(plik_uri ? str(d.plik_nazwa, 200) : "")}, ${nul(zrodlo_url)}, ${dl > 0 && dl <= 86400 ? dl : "NULL"}, ${nul(str(d.czesci, 4000))},
        ${kolekcja_id ? `${escStr(kolekcja_id)}::uuid` : "NULL"}, ${Math.round(Number(d.kolejnosc) || 0)}, ${escStr(status)},
        ${data_nagrania ? `${escStr(data_nagrania)}::date` : "NULL"}, ${pubOd ? `${escStr(pubOd.toISOString())}::timestamptz` : "NULL"},
        ${event_id ? `(SELECT id FROM public.events WHERE id = ${escStr(event_id)})` : "NULL"}, ${ok ? "true" : "false"}, now()`;
      const row = okId
        ? (await runSql(base44, `UPDATE public.glos_wideo SET (${cols}) = (${vals}) WHERE id = ${escStr(id)} RETURNING id, slug`))[0]
        : (await runSql(base44, `INSERT INTO public.glos_wideo (${cols}) VALUES (${vals}) RETURNING id, slug`))[0];
      if (!row) return bad("Nie znaleziono filmu.", 404);
      return Response.json({ ok: true, id: row.id, slug: row.slug });
    }

    if (action === "set_status") {
      if (!okId || !STATUS.has(body.status)) return bad("Nieprawidłowe dane.");
      const w = (await runSql(base44, `SELECT plik_uri, zrodlo_url, bez_uczestnikow_ok FROM public.glos_wideo WHERE id = ${escStr(id)}`, true))[0];
      if (!w) return bad("Nie znaleziono filmu.", 404);
      if (body.status === "opublikowane" && (!(w.plik_uri || w.zrodlo_url) || !w.bez_uczestnikow_ok)) {
        return bad("Otwórz film: do publikacji potrzebny jest plik i potwierdzenie, że na nagraniu nie ma uczestników.");
      }
      await runSql(base44, `UPDATE public.glos_wideo SET status = ${escStr(body.status)}, updated_at = now() WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }

    if (action === "delete") {
      if (!okId) return bad("Nieprawidłowe dane.");
      await runSql(base44, `DELETE FROM public.glos_wideo WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }

    if (action === "kolekcja_save") {
      const d = body.dane || {};
      const tytul = str(d.tytul, 160);
      if (!tytul) return bad("Wpisz nazwę kolekcji.");
      const okladka = str(d.okladka, 500);
      if (okladka && !IMG(okladka)) return bad("Nieprawidłowy adres okładki.");
      const status = d.status === "ukryta" ? "ukryta" : "opublikowana";
      const slug = await uniqueSlug(base44, "glos_wideo_kolekcje", str(d.slug, 90) || tytul, okId ? id : null);
      const cols = `tytul, slug, opis, okladka, kolejnosc, status, updated_at`;
      const vals = `${escStr(tytul)}, ${escStr(slug)}, ${nul(str(d.opis, 2000))}, ${nul(okladka)}, ${Math.round(Number(d.kolejnosc) || 0)}, ${escStr(status)}, now()`;
      const row = okId
        ? (await runSql(base44, `UPDATE public.glos_wideo_kolekcje SET (${cols}) = (${vals}) WHERE id = ${escStr(id)} RETURNING id`))[0]
        : (await runSql(base44, `INSERT INTO public.glos_wideo_kolekcje (${cols}) VALUES (${vals}) RETURNING id`))[0];
      if (!row) return bad("Nie znaleziono kolekcji.", 404);
      return Response.json({ ok: true, id: row.id });
    }

    if (action === "kolekcja_delete") {
      if (!okId) return bad("Nieprawidłowe dane.");
      await runSql(base44, `DELETE FROM public.glos_wideo_kolekcje WHERE id = ${escStr(id)}`); // filmy zostają, bez kolekcji
      return Response.json({ ok: true });
    }

    if (action === "kolejnosc") {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter((x) => UUID.test(x)).slice(0, 500);
      const table = body.co === "kolekcje" ? "glos_wideo_kolekcje" : "glos_wideo";
      if (!ids.length) return bad("Brak listy.");
      await runSql(base44,
        `UPDATE public.${table} t SET kolejnosc = o.n FROM (SELECT x::uuid AS id, n FROM unnest(ARRAY[${ids.map(escStr).join(",")}]) WITH ORDINALITY AS u(x, n)) o WHERE t.id = o.id`);
      return Response.json({ ok: true });
    }

    if (action === "z_spotkania") {
      const evId = str(body.event_id, 80);
      const e = (await runSql(base44,
        `SELECT e.id, e.title, e.subtitle, e.cover_image, e.recording_url, e.glos_czesci, e.duration_minutes,
                to_char(e.start_datetime AT TIME ZONE 'Europe/Warsaw', 'YYYY-MM-DD') AS dzien,
                (SELECT w.id FROM public.glos_wideo w WHERE w.event_id = e.id ORDER BY w.created_at DESC LIMIT 1) AS wideo_id
           FROM public.events e WHERE e.id = ${escStr(evId)}`, true))[0];
      if (!e) return bad("Nie znaleziono spotkania.", 404);
      const url = String(e.recording_url || "").trim();
      return Response.json({
        wideo_id: e.wideo_id || null,
        dane: {
          tytul: e.title,
          opis: e.subtitle || "",
          okladka: e.cover_image || "",
          event_id: e.id,
          data_nagrania: e.dzien,
          czesci: e.glos_czesci || "",
          dlugosc_s: e.duration_minutes ? e.duration_minutes * 60 : null,
          ...(PRIV.test(url) ? { plik_uri: url } : url ? { zrodlo_url: url } : {}),
        },
      });
    }

    return bad("Nieznana akcja");
  } catch (error) {
    const msg = String(error?.message || error);
    if (msg === "FORBIDDEN") return Response.json({ error: "Brak uprawnień" }, { status: 403 });
    if (/glos_wideo_publikacja/.test(msg)) {
      return Response.json({ error: "Do publikacji potrzebny jest plik i potwierdzenie, że na nagraniu nie ma uczestników." }, { status: 400 });
    }
    console.error("glosWideo:", msg.slice(0, 300));
    return Response.json({ error: "Coś poszło nie tak. Spróbuj ponownie." }, { status: 500 });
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