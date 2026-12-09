import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";
import { getSetting, saveSetting } from "../_shared/settings.ts";

// CISZA 2.0 / CORAM DEO (9.12.2026). Jedna funkcja dla strony i panelu.
// list   — bez logowania: tylko OPUBLIKOWANE treści (data publikacji nadeszła), AKTYWNE oprawy, opublikowane refleksje
//          AETERNUM i ustawienia liturgii (czy widget Niedziela.pl jest włączony). Nic nie zapisuje o odwiedzającym.
// admin_* — tylko admin (sprawdzane na serwerze): treści, oprawy, refleksje, ustawienia.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPY = new Set(["medytacja", "dobre_slowo", "modlitwa", "rozwazanie", "lectio"]);
const KATEGORIE = new Set(["", "rozaniec", "koronka", "apel", "tematyczna", "tradycyjne", "rozwazanie", "inne"]);
const SETTING = "cisza_coram";
const DEF = { widget: false, widget_domyslny: "skrot" };
const bad = (error: string, status = 400) => Response.json({ error }, { status });
const str = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const nul = (v: string) => (v ? escStr(v) : "NULL");
const okUrl = (v: string) => !v || /^https:\/\/[^\s"'<>]{1,490}$/.test(v) || /^\/media\/public\/[A-Za-z0-9._-]{1,200}$/.test(v);
const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");

async function uniqueSlug(base44, want: string, id: string | null) {
  const base = slugify(want) || "tresc";
  const taken = async (s: string) => (await runSql(base44, `SELECT 1 FROM public.cisza_tresci WHERE slug = ${escStr(s)}${id ? ` AND id <> ${escStr(id)}` : ""} LIMIT 1`, true)).length > 0;
  if (!(await taken(base))) return base;
  for (let i = 2; i < 50; i++) { const s = `${base.slice(0, 74)}-${i}`; if (!(await taken(s))) return s; }
  return `${base.slice(0, 72)}-${crypto.randomUUID().slice(0, 6)}`;
}

const TRESC_PUB = `t.status = 'opublikowane' AND (t.publikacja_od IS NULL OR t.publikacja_od <= now())`;
const TRESC_COLS = `t.id, t.typ, t.przestrzen, t.kategoria, t.pora, t.rodzaj_tekstu, t.tytul, t.slug, t.opis, t.tekst, t.audio_url, t.dlugosc_s, t.zrodlo, t.zrodlo_url, t.kolejnosc`;

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");

    if (action === "list") {
      const tresci = await runSql(base44, `SELECT ${TRESC_COLS} FROM public.cisza_tresci t WHERE ${TRESC_PUB} ORDER BY t.kolejnosc, t.created_at DESC LIMIT 500`, true);
      const oprawy = await runSql(base44, `SELECT id, nazwa, alt, obraz FROM public.cisza_oprawy WHERE aktywna ORDER BY kolejnosc, nazwa`, true);
      const refleksje = await runSql(base44, `SELECT utwor_id, modlitwa, pytania, oprawa_id, lrc FROM public.cisza_refleksje WHERE status = 'opublikowane'`, true);
      const s = { ...DEF, ...((await getSetting(base44, SETTING).catch(() => null)) || {}) };
      return Response.json({ tresci, oprawy, refleksje, ustawienia: { widget: !!s.widget, widget_domyslny: s.widget_domyslny === "pelny" ? "pelny" : "skrot" } });
    }

    // ===== Panel (tylko admin) =====
    await requireAdmin(base44);
    const id = String(body.id || "");
    const okId = UUID.test(id);

    if (action === "admin_list") {
      const tresci = await runSql(base44, `SELECT t.*, (${TRESC_PUB}) AS widoczna FROM public.cisza_tresci t ORDER BY t.typ, t.kolejnosc, t.created_at DESC`, true);
      const oprawy = await runSql(base44, `SELECT * FROM public.cisza_oprawy ORDER BY kolejnosc, nazwa`, true);
      const refleksje = await runSql(base44, `SELECT * FROM public.cisza_refleksje`, true);
      const ustawienia = { ...DEF, ...((await getSetting(base44, SETTING).catch(() => null)) || {}) };
      return Response.json({ tresci, oprawy, refleksje, ustawienia });
    }

    if (action === "tresc_save") {
      const d = body.dane || {};
      const typ = TYPY.has(d.typ) ? d.typ : "";
      if (!typ) return bad("Wybierz rodzaj treści.");
      const tytul = str(d.tytul, 200);
      if (!tytul) return bad("Wpisz tytuł.");
      const status = d.status === "opublikowane" ? "opublikowane" : "szkic";
      const tekst = str(d.tekst, 20000);
      const audio = str(d.audio_url, 500);
      if (!okUrl(audio)) return bad("Nieprawidłowy adres nagrania.");
      const zrodloUrl = str(d.zrodlo_url, 500);
      if (zrodloUrl && !/^https:\/\//.test(zrodloUrl)) return bad("Link do źródła musi zaczynać się od https://");
      if (status === "opublikowane" && !tekst && !audio) return bad("Do publikacji potrzebny jest tekst albo nagranie.");
      const rodzaj = ["tradycyjny", "autorski"].includes(d.rodzaj_tekstu) ? d.rodzaj_tekstu : "";
      if (status === "opublikowane" && typ === "modlitwa" && !rodzaj) return bad("Zaznacz, czy to tekst tradycyjny czy autorskie rozważanie.");
      const kat = KATEGORIE.has(String(d.kategoria || "")) ? String(d.kategoria || "") : "";
      const pora = ["rano", "dzien", "wieczor"].includes(d.pora) ? d.pora : "";
      const przestrzen = d.przestrzen === "coram" || ["modlitwa", "lectio", "rozwazanie"].includes(typ) ? "coram" : "cisza";
      const pubOd = d.publikacja_od ? new Date(String(d.publikacja_od)) : null;
      if (pubOd && isNaN(pubOd.getTime())) return bad("Sprawdź datę publikacji.");
      const dl = Math.round(Number(d.dlugosc_s) || 0);
      const slug = await uniqueSlug(base44, str(d.slug, 90) || tytul, okId ? id : null);
      const cols = `typ, przestrzen, kategoria, pora, rodzaj_tekstu, tytul, slug, opis, tekst, audio_url, dlugosc_s, zrodlo, zrodlo_url, licencja, kolejnosc, status, publikacja_od, updated_at`;
      const vals = `${escStr(typ)}, ${escStr(przestrzen)}, ${nul(kat)}, ${nul(pora)}, ${nul(rodzaj)}, ${escStr(tytul)}, ${escStr(slug)}, ${nul(str(d.opis, 600))},
        ${nul(tekst)}, ${nul(audio)}, ${dl > 0 && dl <= 14400 ? dl : "NULL"}, ${nul(str(d.zrodlo, 300))}, ${nul(zrodloUrl)}, ${nul(str(d.licencja, 300))},
        ${Math.round(Number(d.kolejnosc) || 0)}, ${escStr(status)}, ${pubOd ? `${escStr(pubOd.toISOString())}::timestamptz` : "NULL"}, now()`;
      const row = okId
        ? (await runSql(base44, `UPDATE public.cisza_tresci SET (${cols}) = (${vals}) WHERE id = ${escStr(id)} RETURNING id, slug`))[0]
        : (await runSql(base44, `INSERT INTO public.cisza_tresci (${cols}) VALUES (${vals}) RETURNING id, slug`))[0];
      if (!row) return bad("Nie znaleziono treści.", 404);
      return Response.json({ ok: true, id: row.id, slug: row.slug });
    }
    if (action === "tresc_status") {
      if (!okId || !["szkic", "opublikowane"].includes(body.status)) return bad("Nieprawidłowe dane.");
      await runSql(base44, `UPDATE public.cisza_tresci SET status = ${escStr(body.status)}, updated_at = now() WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }
    if (action === "tresc_delete") {
      if (!okId) return bad("Nieprawidłowe dane.");
      await runSql(base44, `DELETE FROM public.cisza_tresci WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }

    if (action === "oprawa_save") {
      const d = body.dane || {};
      const nazwa = str(d.nazwa, 80), alt = str(d.alt, 200), obraz = str(d.obraz, 500);
      if (!nazwa || !alt || !obraz) return bad("Uzupełnij nazwę, opis alternatywny i obraz.");
      if (!okUrl(obraz)) return bad("Nieprawidłowy adres obrazu.");
      const prawa = str(d.prawa, 300);
      const aktywna = d.aktywna === true;
      if (aktywna && !prawa) return bad("Przed włączeniem oprawy wpisz, skąd są prawa do obrazu.");
      const cols = `nazwa, alt, obraz, prawa, aktywna, kolejnosc, updated_at`;
      const vals = `${escStr(nazwa)}, ${escStr(alt)}, ${escStr(obraz)}, ${nul(prawa)}, ${aktywna}, ${Math.round(Number(d.kolejnosc) || 0)}, now()`;
      const row = okId
        ? (await runSql(base44, `UPDATE public.cisza_oprawy SET (${cols}) = (${vals}) WHERE id = ${escStr(id)} RETURNING id`))[0]
        : (await runSql(base44, `INSERT INTO public.cisza_oprawy (${cols}) VALUES (${vals}) RETURNING id`))[0];
      if (!row) return bad("Nie znaleziono oprawy.", 404);
      return Response.json({ ok: true, id: row.id });
    }
    if (action === "oprawa_delete") {
      if (!okId) return bad("Nieprawidłowe dane.");
      await runSql(base44, `DELETE FROM public.cisza_oprawy WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }
    if (action === "kolejnosc") {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter((x) => UUID.test(x)).slice(0, 500);
      const table = body.co === "oprawy" ? "cisza_oprawy" : "cisza_tresci";
      if (!ids.length) return bad("Brak listy.");
      await runSql(base44, `UPDATE public.${table} t SET kolejnosc = o.n FROM (SELECT x::uuid AS id, n FROM unnest(ARRAY[${ids.map(escStr).join(",")}]) WITH ORDINALITY AS u(x, n)) o WHERE t.id = o.id`);
      return Response.json({ ok: true });
    }

    if (action === "refleksja_save") {
      const d = body.dane || {};
      const utwor = str(d.utwor_id, 80);
      if (!utwor) return bad("Brak utworu.");
      const pytania = (Array.isArray(d.pytania) ? d.pytania : []).map((q) => str(q, 300)).filter(Boolean).slice(0, 2);
      const modlitwa = str(d.modlitwa, 3000);
      const status = d.status === "opublikowane" ? "opublikowane" : "szkic";
      if (status === "opublikowane" && !modlitwa && !pytania.length) return bad("Do publikacji potrzebna jest modlitwa albo pytanie.");
      const lrc = str(d.lrc, 30000);
      if (lrc && !/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(lrc)) return bad("Znaczniki czasu muszą mieć postać [mm:ss] przed linią (format LRC).");
      const oprawa = UUID.test(String(d.oprawa_id || "")) ? String(d.oprawa_id) : "";
      await runSql(base44, `INSERT INTO public.cisza_refleksje (utwor_id, modlitwa, pytania, oprawa_id, lrc, status, updated_at)
        VALUES (${escStr(utwor)}, ${nul(modlitwa)}, ${escStr(JSON.stringify(pytania))}::jsonb, ${oprawa ? `${escStr(oprawa)}::uuid` : "NULL"}, ${nul(lrc)}, ${escStr(status)}, now())
        ON CONFLICT (utwor_id) DO UPDATE SET modlitwa = EXCLUDED.modlitwa, pytania = EXCLUDED.pytania, oprawa_id = EXCLUDED.oprawa_id,
          lrc = EXCLUDED.lrc, status = EXCLUDED.status, updated_at = now()`);
      return Response.json({ ok: true });
    }

    if (action === "ustawienia_save") {
      const d = body.dane || {};
      await saveSetting(base44, SETTING, { widget: d.widget === true, widget_domyslny: d.widget_domyslny === "pelny" ? "pelny" : "skrot" });
      return Response.json({ ok: true });
    }

    return bad("Nieznana akcja");
  } catch (error) {
    const msg = String(error?.message || error);
    if (msg === "FORBIDDEN") return bad("Brak uprawnień", 403);
    if (/cisza_tresci_tresc/.test(msg)) return bad("Do publikacji potrzebny jest tekst albo nagranie.");
    console.error("cisza:", msg.slice(0, 300));
    return bad("Coś poszło nie tak. Spróbuj ponownie.", 500);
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
