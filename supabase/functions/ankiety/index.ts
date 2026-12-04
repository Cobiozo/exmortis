import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";
import { REVIEW_CODE, excludedIds } from "../_shared/reviewCode.ts";

// Ankiety po spotkaniach i Rozmowie na progu (3.12.2026).
// Publiczne: get (ankieta po adresie), send (zapis odpowiedzi + kod do Skarbca, idempotentnie po identyfikatorze wysyłki).
// Administrator: list, get_admin, save, status, duplicate, delete (tylko szkic bez odpowiedzi), wyniki, notatki, eksport, wydarzenia.
//
// Prywatność (tryb „bez danych”): brak IP i godziny przy odpowiedzi (tylko dzień), odpowiedź i kod zapisane pod RÓŻNYMI
// skrótami tego samego identyfikatora wysyłki — w bazie nie da się ich połączyć. Limit wysyłek z połączenia tylko w pamięci.
// Kod: jak kod za opinię (15 zł, od 49 zł, 90 dni, jednorazowy, bez POWRÓT i Rozmowy na progu), ale bez przypisania do e-maila.
// Tabele: ankiety, ankiety_odpowiedzi, ankiety_kody (migracja 2026-12-03_ankiety.sql; RLS, brak dostępu anon/authenticated).

const MAX_TXT = 300;
const MAX_LONG = 2000; // pytanie „Długi tekst” (tekst + dlugi: true), 3.12.2026
const MAX_Q = 25;
const TYPY = ["skala", "jeden", "wiele", "tekst", "zgoda"];
// Zgoda na publikację (4.12.2026): „anonimowo” — odpowiedzi tekstowe można anonimowo zacytować (np. w mediach społecznościowych),
// „nie” — tylko do wglądu Dawida. Brak odpowiedzi = brak zgody.
const ZGODA: Record<string, string> = { anonimowo: "Zgoda na anonimową publikację", nie: "Tylko do wglądu Dawida" };
const STATUSY = ["szkic", "aktywna", "zamknieta", "archiwalna"];
const TRYBY = ["anonimowa", "kontakt", "anonimowa_kontakt"];
const RODZAJE = ["wydarzenie", "konsultacja", "temat"];
const PROG = 5; // mała próba

const bad = (m: string, s = 400) => Response.json({ error: m }, { status: s });
const clean = (v: unknown, n = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const cleanML = (v: unknown, n = MAX_TXT) => String(v ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, n);
const warsawDay = (ms = Date.now()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date(ms));

// Limit wysyłek z jednego połączenia — w pamięci instancji (IP nie trafia do bazy).
const HITS = new Map<string, number[]>();
function allowed(ip: string, max = 12, win = 10 * 60000) {
  if (!ip) return true;
  const now = Date.now();
  const arr = (HITS.get(ip) || []).filter((t) => now - t < win);
  if (arr.length >= max) { HITS.set(ip, arr); return false; }
  arr.push(now); HITS.set(ip, arr);
  if (HITS.size > 5000) HITS.clear();
  return true;
}

async function hmac(tag: string, sid: string) {
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "exm-ankiety";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${tag}:${sid}`));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return "ANKIETA-" + [...b].map((x) => abc[x % abc.length]).join("");
}

// Pytania: normalizacja przy zapisie przez administratora.
function normQuestions(list: unknown) {
  const out: any[] = [];
  const keys = new Set<string>();
  for (const raw of (Array.isArray(list) ? list : []).slice(0, MAX_Q)) {
    const q: any = raw || {};
    const typ = TYPY.includes(q.typ) ? q.typ : "tekst";
    let k = clean(q.k, 40).toLowerCase().replace(/[^a-z0-9_]/g, "_") || `p${out.length + 1}`;
    while (keys.has(k)) k += "_";
    keys.add(k);
    const item: any = { k, typ, tresc: clean(q.tresc, 240), wymagane: !!q.wymagane };
    if (q.opis) item.opis = clean(q.opis, 240);
    if (typ === "skala") { item.min_l = clean(q.min_l, 40); item.max_l = clean(q.max_l, 40); if (q.pomin) item.pomin = clean(q.pomin, 60); }
    if (typ === "jeden" || typ === "wiele") {
      item.opcje = (Array.isArray(q.opcje) ? q.opcje : []).map((o) => clean(o, 120)).filter(Boolean).slice(0, 12);
      if (q.inne) item.inne = clean(q.inne === true ? "Coś innego" : q.inne, 60);
      if (q.doprecyzuj) item.doprecyzuj = clean(q.doprecyzuj === true ? "Możesz doprecyzować (opcjonalnie)" : q.doprecyzuj, 120);
    }
    if (typ === "tekst" && q.podpowiedz) item.podpowiedz = clean(q.podpowiedz, 160);
    if (typ === "tekst" && q.dlugi) item.dlugi = true;
    if (typ === "zgoda") { item.opcje = Object.keys(ZGODA); if (!item.tresc) item.tresc = "Czy mogę opublikować Twoje odpowiedzi?"; }
    if (q.warunek?.k && Array.isArray(q.warunek.w) && q.warunek.w.length) item.warunek = { k: clean(q.warunek.k, 40), w: q.warunek.w.map((x) => String(x)).slice(0, 12) };
    if (item.tresc) out.push(item);
  }
  return out;
}
const visible = (q: any, odp: any) => !q.warunek || q.warunek.w.includes(String(odp[q.warunek.k] ?? ""));

// Odpowiedzi: tylko znane klucze, wartości zgodne z typem. Teksty osobno (krótsza retencja).
function normAnswers(pytania: any[], raw: any) {
  const odp: any = {}, teksty: any = {};
  const src = raw && typeof raw === "object" ? raw : {};
  for (const q of pytania) {
    const v = src[q.k];
    if (q.typ === "skala") {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= 5) odp[q.k] = n;
      else if (q.pomin && v === "pomin") odp[q.k] = "pomin";
    } else if (q.typ === "zgoda") {
      if (typeof v === "string" && v in ZGODA) odp[q.k] = v;
    } else if (q.typ === "jeden") {
      if (typeof v === "string" && (q.opcje.includes(v) || (q.inne && v === "inne"))) odp[q.k] = v;
    } else if (q.typ === "wiele") {
      const arr = (Array.isArray(v) ? v : []).map(String).filter((x) => q.opcje.includes(x) || (q.inne && x === "inne"));
      if (arr.length) odp[q.k] = [...new Set(arr)];
    } else {
      const t = cleanML(v, q.dlugi ? MAX_LONG : MAX_TXT);
      if (t) teksty[q.k] = t;
    }
    if (q.typ === "jeden" || q.typ === "wiele") {
      const t = cleanML(src[`${q.k}__txt`]);
      if (t && odp[q.k] != null) teksty[`${q.k}__txt`] = t;
    }
  }
  // Pytania ukryte warunkiem — bez odpowiedzi.
  for (const q of pytania) if (!visible(q, odp)) { delete odp[q.k]; delete teksty[q.k]; delete teksty[`${q.k}__txt`]; }
  const missing = pytania.filter((q) => q.wymagane && visible(q, odp) && odp[q.k] == null && !teksty[q.k]).map((q) => q.tresc);
  return { odp, teksty, missing };
}

async function loadBySlug(slug: string) {
  const [a] = await runSql(null, `SELECT a.*, e.title AS ev_title, e.start_datetime AS ev_start, e.slug AS ev_slug
    FROM public.ankiety a LEFT JOIN public.events e ON e.id = a.event_id WHERE a.slug = ${escStr(slug)} LIMIT 1`, true);
  return a || null;
}
const isOpen = (a: any) => a && a.status === "aktywna" && (!a.zamknij_po || new Date(a.zamknij_po).getTime() > Date.now());

async function codeLimit(a: any) {
  if (Number(a.kod_limit) > 0) return Number(a.kod_limit);
  if (!a.event_id) return 100;
  const [r] = await runSql(null, `SELECT count(*)::int AS n FROM public.registrations WHERE event_id = ${escStr(a.event_id)} AND status IN ('Zapisany','Obecny')`, true);
  return Math.max(10, Math.ceil((Number(r?.n) || 0) * 1.2));
}

async function issueCode(base44: any, a: any, sid: string) {
  const sub = await hmac("kod", sid);
  const [have] = await runSql(null, `SELECT kod FROM public.ankiety_kody WHERE sub = ${escStr(sub)}`, true);
  const until = warsawDay(Date.now() + REVIEW_CODE.days * 86400000);
  if (have?.kod) {
    const rec = await base44.asServiceRole.entities.DiscountCode.filter({ code: have.kod }, "-created_date", 1).catch(() => []);
    return { kod: have.kod, wazny_do: rec?.[0]?.valid_until || until };
  }
  const limit = await codeLimit(a);
  const [c] = await runSql(null, `SELECT count(*)::int AS n FROM public.ankiety_kody WHERE ankieta_id = ${escStr(a.id)}::uuid`, true);
  if ((Number(c?.n) || 0) >= limit) return { limit: true };
  const kod = newCode();
  await runSql(null, `INSERT INTO public.ankiety_kody (ankieta_id, sub, kod, dzien) VALUES (${escStr(a.id)}::uuid, ${escStr(sub)}, ${escStr(kod)}, ${escStr(warsawDay())}::date) ON CONFLICT (sub) DO NOTHING`);
  const [mine] = await runSql(null, `SELECT kod FROM public.ankiety_kody WHERE sub = ${escStr(sub)}`, true);
  if (mine?.kod !== kod) return { kod: mine?.kod, wazny_do: until }; // równoległe ponowienie — kod z pierwszej próby
  try {
    const bez_ids = await excludedIds(base44);
    if (bez_ids.length < 3) throw new Error("brak produktów do wyłączenia");
    await base44.asServiceRole.entities.DiscountCode.create({
      code: kod, kind: "kwota", value: REVIEW_CODE.value, min_zl: REVIEW_CODE.min, valid_until: until, max_uses: 1, uses: 0, active: true,
      ankieta: true, ankieta_id: String(a.id), bez_ids, w_powiadomieniach: false,
      opis: `Za ankietę: ${REVIEW_CODE.value} zł rabatu (zamówienie od ${REVIEW_CODE.min} zł, bez programu POWRÓT i Rozmowy na progu)`,
    });
  } catch (e) {
    await runSql(null, `DELETE FROM public.ankiety_kody WHERE sub = ${escStr(sub)}`).catch(() => {});
    throw e;
  }
  return { kod, wazny_do: until };
}

function publicView(a: any) {
  return {
    slug: a.slug, tytul: a.tytul, wstep: a.wstep, rodzaj: a.rodzaj, tryb: a.tryb, pytania: a.pytania || [], podziekowanie: a.podziekowanie,
    kod: !!a.kod && a.rodzaj !== "konsultacja", kod_info: { wartosc: REVIEW_CODE.value, min: REVIEW_CODE.min, dni: REVIEW_CODE.days },
    wydarzenie: a.ev_title ? { tytul: a.ev_title, start: a.ev_start } : null,
    otwarta: isOpen(a),
  };
}

// Wyniki z progami małej próby.
function summarize(a: any, rows: any[]) {
  const n = rows.length;
  const small = n < PROG;
  const hide = a.rodzaj === "konsultacja" && small; // konsultacje: poniżej progu tylko liczba odpowiedzi
  const pyt = (a.pytania || []).map((q: any) => {
    const vals = rows.map((r) => (q.typ === "tekst" ? r.teksty?.[q.k] : r.odpowiedzi?.[q.k])).filter((v) => v != null && v !== "");
    const out: any = { k: q.k, typ: q.typ, tresc: q.tresc, n: vals.length };
    if (hide) return out;
    if (q.typ === "skala") {
      const dist = [1, 2, 3, 4, 5].map((s) => vals.filter((v) => v === s).length);
      const nums = vals.filter((v) => typeof v === "number");
      out.rozklad = dist; out.pominiete = vals.filter((v) => v === "pomin").length;
      out.srednia = nums.length && !small ? Math.round((nums.reduce((x, y) => x + y, 0) / nums.length) * 10) / 10 : null;
      out.min_l = q.min_l; out.max_l = q.max_l;
    } else if (q.typ === "zgoda") {
      out.rozklad = Object.entries(ZGODA).map(([k, l]) => ({ o: l, n: vals.filter((v) => v === k).length }));
    } else if (q.typ === "jeden" || q.typ === "wiele") {
      const opts = [...(q.opcje || []), ...(q.inne ? ["inne"] : [])];
      out.rozklad = opts.map((o) => ({ o: o === "inne" ? q.inne : o, n: vals.filter((v) => (Array.isArray(v) ? v.includes(o) : v === o)).length })).sort((x, y) => y.n - x.n);
      const extra = rows.map((r) => r.teksty?.[`${q.k}__txt`]).filter(Boolean);
      if (extra.length) out.komentarze = shuffle(extra);
    } else {
      out.komentarze = shuffle(vals);
    }
    return out;
  });
  // Odpowiedzi tekstowe osób, które zgodziły się na anonimową publikację — osobno, w losowej kolejności, bez dat.
  const zq = (a.pytania || []).filter((q: any) => q.typ === "zgoda").map((q: any) => q.k);
  let do_publikacji: any[] | undefined;
  if (zq.length && !hide) {
    do_publikacji = [];
    for (const r of rows) {
      if (!zq.some((k: string) => r.odpowiedzi?.[k] === "anonimowo")) continue;
      for (const q of a.pytania || []) {
        const t = q.typ === "tekst" ? r.teksty?.[q.k] : q.typ === "jeden" || q.typ === "wiele" ? r.teksty?.[`${q.k}__txt`] : null;
        if (t) do_publikacji.push({ pytanie: q.tresc, tekst: t });
      }
    }
    do_publikacji = shuffle(do_publikacji);
  }
  return { n, mala_proba: small, ukryte: hide, prog: PROG, pytania: pyt, do_publikacji };
}
function shuffle(arr: any[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Retencja (decyzja 3.12.2026): odpowiedzi i dane kontaktowe 24 miesiące, komentarze 12 miesięcy.
async function retention() {
  await runSql(null, `DELETE FROM public.ankiety_odpowiedzi WHERE dzien < (now() - interval '24 months')::date`).catch(() => {});
  await runSql(null, `UPDATE public.ankiety_odpowiedzi SET teksty = '{}'::jsonb WHERE dzien < (now() - interval '12 months')::date AND teksty <> '{}'::jsonb`).catch(() => {});
}

const slugify = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const handler = async function (req: Request) {
  const base44 = createClientFromRequest(req);
  const body: any = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  // ---------- publiczne ----------
  if (action === "get") {
    const a = await loadBySlug(clean(body.slug, 80));
    if (!a || a.status === "szkic" || a.status === "archiwalna") return bad("Nie ma takiej ankiety", 404);
    return Response.json({ ankieta: publicView(a) });
  }
  if (action === "send") {
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    if (!allowed(ip)) return bad("Zbyt wiele wysyłek z tego połączenia. Spróbuj ponownie za kilka minut.", 429);
    const sid = String(body.sid || "");
    if (!/^[A-Za-z0-9-]{16,64}$/.test(sid)) return bad("Odśwież stronę i spróbuj ponownie");
    const a = await loadBySlug(clean(body.slug, 80));
    if (!a) return bad("Nie ma takiej ankiety", 404);
    if (!isOpen(a)) return bad("Ankieta jest już zamknięta. Dziękuję za chęć udziału.", 409);
    const { odp, teksty, missing } = normAnswers(a.pytania || [], body.odpowiedzi);
    if (missing.length) return bad(`Uzupełnij: ${missing[0]}`);
    if (!Object.keys(odp).length && !Object.keys(teksty).length) return bad("Zaznacz przynajmniej jedną odpowiedź");
    let kontakt: any = null;
    if (a.tryb === "kontakt") {
      const imie = clean(body.kontakt?.imie, 60), email = clean(body.kontakt?.email, 120).toLowerCase();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad("Sprawdź adres e-mail");
      if (imie || email) kontakt = { imie, email };
    }
    const sub = await hmac("odp", sid);
    await runSql(null, `INSERT INTO public.ankiety_odpowiedzi (ankieta_id, wersja, dzien, odpowiedzi, teksty, kontakt, sub)
      VALUES (${escStr(a.id)}::uuid, ${Number(a.wersja) || 1}, ${escStr(warsawDay())}::date, ${escStr(JSON.stringify(odp))}::jsonb,
              ${escStr(JSON.stringify(teksty))}::jsonb, ${kontakt ? `${escStr(JSON.stringify(kontakt))}::jsonb` : "NULL"}, ${escStr(sub)})
      ON CONFLICT (sub) DO NOTHING`);
    let kod: any = null;
    if (a.kod && a.rodzaj !== "konsultacja") {
      kod = await issueCode(base44, a, sid).catch((e) => { console.error("ankiety kod:", e?.message); return { blad: true }; });
    }
    return Response.json({ ok: true, kod });
  }

  // ---------- administrator ----------
  await requireAdmin(base44);
  const id = String(body.id || "");
  const okId = /^[0-9a-f-]{36}$/i.test(id);

  if (action === "list") {
    await retention();
    const rows = await runSql(null, `SELECT a.id::text AS id, a.slug, a.tytul, a.rodzaj, a.status, a.tryb, a.kod, a.zamknij_po, a.updated_at, a.event_id,
        e.title AS ev_title, e.start_datetime AS ev_start,
        (SELECT count(*)::int FROM public.ankiety_odpowiedzi o WHERE o.ankieta_id = a.id) AS odpowiedzi,
        (SELECT count(*)::int FROM public.ankiety_kody k WHERE k.ankieta_id = a.id) AS kody
      FROM public.ankiety a LEFT JOIN public.events e ON e.id = a.event_id ORDER BY a.updated_at DESC LIMIT 200`, true);
    return Response.json({ items: rows || [] });
  }
  if (action === "wydarzenia") {
    const rows = await runSql(null, `SELECT id, title, slug, start_datetime FROM public.events
      WHERE status IN ('Opublikowane','Zakończone') AND start_datetime > now() - interval '120 days' ORDER BY start_datetime DESC LIMIT 40`, true);
    return Response.json({ items: rows || [] });
  }
  if (action === "get_admin" && okId) {
    const [a] = await runSql(null, `SELECT a.*, a.id::text AS id, (SELECT count(*)::int FROM public.ankiety_odpowiedzi o WHERE o.ankieta_id = a.id) AS odpowiedzi
      FROM public.ankiety a WHERE a.id::text = ${escStr(id)}`, true);
    return a ? Response.json({ ankieta: a }) : bad("Nie ma takiej ankiety", 404);
  }
  if (action === "save") {
    const d = body.dane || {};
    const pytania = normQuestions(d.pytania);
    if (!pytania.length) return bad("Dodaj przynajmniej jedno pytanie");
    const tytul = clean(d.tytul, 160) || "Ankieta";
    const rodzaj = RODZAJE.includes(d.rodzaj) ? d.rodzaj : "wydarzenie";
    const tryb = TRYBY.includes(d.tryb) ? d.tryb : "anonimowa";
    const kod = !!d.kod && rodzaj !== "konsultacja";
    const event_id = d.event_id ? clean(d.event_id, 80) : null;
    const zamknij = d.zamknij_po && !Number.isNaN(Date.parse(d.zamknij_po)) ? new Date(d.zamknij_po).toISOString() : null;
    const kod_limit = Number(d.kod_limit) > 0 ? Math.min(5000, Math.round(Number(d.kod_limit))) : null;
    let slug = slugify(d.slug || tytul) || "ankieta";
    const [taken] = await runSql(null, `SELECT id::text AS id FROM public.ankiety WHERE slug = ${escStr(slug)} ${okId ? `AND id::text <> ${escStr(id)}` : ""} LIMIT 1`, true);
    if (taken) slug = `${slug.slice(0, 52)}-${crypto.randomUUID().slice(0, 6)}`;
    const fields = {
      slug, tytul, wstep: cleanML(d.wstep, 600), rodzaj, szablon: clean(d.szablon, 40), tryb, kod, kod_limit, event_id, zamknij_po: zamknij,
      podziekowanie: cleanML(d.podziekowanie, 400),
    };
    const P = JSON.stringify(pytania);
    if (okId) {
      // Zmiana pytań po rozpoczęciu zbierania → nowa wersja (wyniki porównujemy tylko w obrębie wersji / tych samych kluczy).
      const [cur] = await runSql(null, `SELECT pytania, wersja, (SELECT count(*)::int FROM public.ankiety_odpowiedzi o WHERE o.ankieta_id = a.id) AS n
        FROM public.ankiety a WHERE a.id::text = ${escStr(id)}`, true);
      if (!cur) return bad("Nie ma takiej ankiety", 404);
      const changed = JSON.stringify(cur.pytania) !== P;
      const wersja = (Number(cur.wersja) || 1) + (changed && Number(cur.n) > 0 ? 1 : 0);
      const set = Object.entries(fields).map(([k, v]) => `${k} = ${v == null ? "NULL" : typeof v === "boolean" || typeof v === "number" ? String(v) : escStr(v)}`).join(", ");
      await runSql(null, `UPDATE public.ankiety SET ${set}, pytania = ${escStr(P)}::jsonb, wersja = ${wersja}, updated_at = now() WHERE id::text = ${escStr(id)}`);
      return Response.json({ ok: true, id, slug, wersja });
    }
    const newId = crypto.randomUUID();
    const cols = Object.keys(fields);
    const vals = Object.values(fields).map((v) => (v == null ? "NULL" : typeof v === "boolean" || typeof v === "number" ? String(v) : escStr(v)));
    await runSql(null, `INSERT INTO public.ankiety (id, ${cols.join(", ")}, pytania, status) VALUES (${escStr(newId)}::uuid, ${vals.join(", ")}, ${escStr(P)}::jsonb, 'szkic')`);
    return Response.json({ ok: true, id: newId, slug, wersja: 1 });
  }
  if (action === "status" && okId) {
    const s = String(body.status || "");
    if (!STATUSY.includes(s)) return bad("Nieznany status");
    await runSql(null, `UPDATE public.ankiety SET status = ${escStr(s)}, updated_at = now() WHERE id::text = ${escStr(id)}`);
    return Response.json({ ok: true });
  }
  if (action === "duplicate" && okId) {
    const newId = crypto.randomUUID();
    await runSql(null, `INSERT INTO public.ankiety (id, slug, tytul, wstep, rodzaj, szablon, tryb, kod, kod_limit, pytania, podziekowanie, status)
      SELECT ${escStr(newId)}::uuid, left(slug, 52) || '-' || substr(md5(random()::text), 1, 6), left(tytul || ' (kopia)', 160), wstep, rodzaj, szablon, tryb, kod, NULL, pytania, podziekowanie, 'szkic'
      FROM public.ankiety WHERE id::text = ${escStr(id)}`);
    return Response.json({ ok: true, id: newId });
  }
  if (action === "delete" && okId) {
    const [r] = await runSql(null, `SELECT status, (SELECT count(*)::int FROM public.ankiety_odpowiedzi o WHERE o.ankieta_id = a.id) AS n FROM public.ankiety a WHERE a.id::text = ${escStr(id)}`, true);
    if (!r) return bad("Nie ma takiej ankiety", 404);
    if (r.status !== "szkic" || Number(r.n) > 0) return bad("Usunąć można tylko szkic bez odpowiedzi. Zakończone ankiety przenieś do archiwum.");
    await runSql(null, `DELETE FROM public.ankiety WHERE id::text = ${escStr(id)}`);
    return Response.json({ ok: true });
  }
  if (action === "notatki" && okId) {
    const n = { zachowac: cleanML(body.notatki?.zachowac, 1500), poprawic: cleanML(body.notatki?.poprawic, 1500), temat: cleanML(body.notatki?.temat, 600) };
    await runSql(null, `UPDATE public.ankiety SET notatki = ${escStr(JSON.stringify(n))}::jsonb, updated_at = now() WHERE id::text = ${escStr(id)}`);
    return Response.json({ ok: true });
  }
  if ((action === "wyniki" || action === "eksport") && okId) {
    const [a] = await runSql(null, `SELECT a.*, a.id::text AS id FROM public.ankiety a WHERE a.id::text = ${escStr(id)}`, true);
    if (!a) return bad("Nie ma takiej ankiety", 404);
    const wersja = Number(body.wersja) || Number(a.wersja) || 1;
    const rows = await runSql(null, `SELECT odpowiedzi, teksty${a.tryb === "kontakt" ? ", kontakt" : ""} FROM public.ankiety_odpowiedzi
      WHERE ankieta_id = ${escStr(a.id)}::uuid AND wersja = ${wersja}`, true);
    if (action === "eksport") {
      // CSV bez dat i bez kolejności wysyłek (losowo), żeby nie dało się odtworzyć, kto wysłał.
      const qs = a.pytania || [];
      const head = qs.flatMap((q: any) => (q.typ === "jeden" || q.typ === "wiele" ? [q.tresc, `${q.tresc} — doprecyzowanie`] : [q.tresc]));
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const lines = shuffle(rows || []).map((r: any) => qs.flatMap((q: any) => {
        const v = q.typ === "tekst" ? r.teksty?.[q.k] : r.odpowiedzi?.[q.k];
        const val = q.typ === "zgoda" ? (ZGODA[v] || "Brak odpowiedzi (bez zgody)") : Array.isArray(v) ? v.map((x) => (x === "inne" ? q.inne : x)).join("; ") : v === "inne" ? q.inne : v === "pomin" ? q.pomin : v;
        return q.typ === "jeden" || q.typ === "wiele" ? [val, r.teksty?.[`${q.k}__txt`]] : [val];
      }).map(esc).join(";"));
      if (a.rodzaj === "konsultacja" && (rows || []).length < PROG) return bad(`Eksport będzie dostępny od ${PROG} odpowiedzi`);
      return Response.json({ csv: "﻿" + [head.map(esc).join(";"), ...lines].join("\n") });
    }
    const wyn = summarize(a, rows || []);
    const [k] = await runSql(null, `SELECT count(*)::int AS wydane FROM public.ankiety_kody WHERE ankieta_id = ${escStr(a.id)}::uuid`, true);
    const [u] = await runSql(null, `SELECT count(*)::int AS uzyte FROM public.exm_discountcode WHERE data->>'ankieta_id' = ${escStr(a.id)} AND COALESCE((data->>'uses')::int, 0) > 0`, true).catch(() => [{ uzyte: null }]);
    let uczestnicy = null;
    if (a.event_id) {
      const [r] = await runSql(null, `SELECT count(*) FILTER (WHERE status IN ('Zapisany','Obecny'))::int AS zapisani,
          count(*) FILTER (WHERE joined_at IS NOT NULL OR status = 'Obecny')::int AS obecni
        FROM public.registrations WHERE event_id = ${escStr(a.event_id)}`, true);
      uczestnicy = r || null;
    }
    const kontakty = a.tryb === "kontakt" ? (rows || []).filter((r: any) => r.kontakt?.email || r.kontakt?.imie).length : 0;
    return Response.json({ wyniki: wyn, kody: { wydane: Number(k?.wydane) || 0, uzyte: u?.uzyte ?? null, limit: await codeLimit(a) }, uczestnicy, kontakty, wersja, wersja_akt: Number(a.wersja) || 1, notatki: a.notatki || {} });
  }
  if (action === "kontakty" && okId) {
    // Dane kontaktowe osobno od wyników (tylko tryb „kontakt”).
    const rows = await runSql(null, `SELECT kontakt FROM public.ankiety_odpowiedzi WHERE ankieta_id::text = ${escStr(id)} AND kontakt IS NOT NULL`, true);
    return Response.json({ items: shuffle((rows || []).map((r: any) => r.kontakt)) });
  }
  return bad("Nieznana akcja");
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
    console.error("ankiety:", msg.slice(0, 300));
    return Response.json({ error: status === 403 ? "Brak dostępu" : "Coś poszło nie tak. Spróbuj ponownie." }, { status, headers: CORS });
  }
});
