import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";
import { getSetting, saveSetting } from "../_shared/settings.ts";

// CISZA 2.0 / CORAM DEO (9.12.2026). Jedna funkcja dla strony i panelu.
// list   — bez logowania: opublikowane treści; z banku Dobrego słowa wyłącznie jedna pozycja na dzień czasu polskiego; AKTYWNE oprawy, opublikowane refleksje
//          AETERNUM i ustawienia liturgii (czy widget Niedziela.pl jest włączony). Nic nie zapisuje o odwiedzającym.
// admin_* — tylko admin (sprawdzane na serwerze): treści, oprawy, refleksje, ustawienia.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPY = new Set(["medytacja", "dobre_slowo", "modlitwa", "rozwazanie", "lectio"]);
const KATEGORIE = new Set(["", "rozaniec", "koronka", "apel", "tematyczna", "tradycyjne", "rozwazanie", "inne"]);
const SETTING = "cisza_coram";
// Kalendarz liturgiczny (16.12.2026): korekty redakcji opisu dnia. Mapa "RRRR-MM-DD" → wpis, w istniejącej tabeli app_settings.
// Dane wyliczone są w repozytorium (src/data/liturgia); korekta zawsze wygrywa i nie jest nadpisywana przy ich aktualizacji.
const L_SETTING = "cisza_liturgia_korekty";
const L_DAY = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const L_RANGI = new Set(["U", "N", "S", "W", "P"]);
const L_KOLORY = new Set(["b", "z", "c", "f", "r", "k"]);
const lKorekty = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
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

// ===== MISERICORDIA i ROSARIUM (10.12.2026): ustrukturyzowane części modlitwy =====
// dane = opublikowane, szkic = zmiany z panelu. Po publikacji tekst strony /cisza/t/<slug> jest składany z tych danych,
// więc redakcja poprawia rozważanie w jednym miejscu. Formuł modlitw nie przechowujemy — są stałe (pakiet CORAM DEO v1.2).
const M_SLUG: Record<string, string> = {
  radosne: "rozaniec-tajemnice-radosne", swiatla: "rozaniec-tajemnice-swiatla", bolesne: "rozaniec-tajemnice-bolesne",
  chwalebne: "rozaniec-tajemnice-chwalebne", koronka: "koronka-do-milosierdzia-bozego",
};
const M_SETTING = "cisza_modlitwy";
const M_DEF = { tryb: "rozwazania", fatimska: true, dziesiatka: null, calosc_komplet: true };
const ZNAK = "W imię Ojca i Syna, i Ducha Świętego. Amen.";
const KORONKA_SRODEK = [
  "Koronka\n" + ZNAK + "\nOjcze nasz, któryś jest w niebie, święć się imię Twoje, przyjdź królestwo Twoje, bądź wola Twoja jako w niebie, tak i na ziemi. Chleba naszego powszedniego daj nam dzisiaj i odpuść nam nasze winy, jako i my odpuszczamy naszym winowajcom. I nie wódź nas na pokuszenie, ale nas zbaw ode złego. Amen.",
  "Zdrowaś Maryjo, łaski pełna, Pan z Tobą, błogosławionaś Ty między niewiastami i błogosławiony owoc żywota Twojego, Jezus. Święta Maryjo, Matko Boża, módl się za nami grzesznymi, teraz i w godzinę śmierci naszej. Amen.",
  "Wierzę w Boga, Ojca wszechmogącego, Stworzyciela nieba i ziemi. I w Jezusa Chrystusa, Syna Jego jedynego, Pana naszego, który się począł z Ducha Świętego, narodził się z Maryi Panny, umęczon pod Ponckim Piłatem, ukrzyżowan, umarł i pogrzebion. Zstąpił do piekieł, trzeciego dnia zmartwychwstał. Wstąpił na niebiosa, siedzi po prawicy Boga Ojca wszechmogącego. Stamtąd przyjdzie sądzić żywych i umarłych. Wierzę w Ducha Świętego, święty Kościół powszechny, świętych obcowanie, grzechów odpuszczenie, ciała zmartwychwstanie, żywot wieczny. Amen.",
  "Pięć dziesiątek. Na dużym paciorku:\nOjcze Przedwieczny, ofiaruję Ci Ciało i Krew, Duszę i Bóstwo najmilszego Syna Twojego, a Pana naszego Jezusa Chrystusa, na przebłaganie za grzechy nasze i całego świata.",
  "Na każdym z dziesięciu małych paciorków:\nDla Jego bolesnej męki miej miłosierdzie dla nas i całego świata.",
  "Na zakończenie trzy razy:\nŚwięty Boże, Święty Mocny, Święty Nieśmiertelny, zmiłuj się nad nami i nad całym światem.",
].join("\n\n");

class Bad extends Error {}
const RZYM = ["I", "II", "III", "IV", "V"];
const paras = (t: string) => String(t || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const bezNaglowka = (p: string) => p.split("\n").slice(1).filter((l) => l.trim() !== ZNAK).join("\n").trim();

// Pierwsze wypełnienie panelu z dotychczasowego tekstu (nic nie zapisuje).
function mParse(czesc: string, tekst: string) {
  const d = { wprowadzenie: "", przebieg: "", zakonczenie: "", tajemnice: [] as Record<string, string>[] };
  let wDziesiatkach = czesc !== "koronka";
  for (const p of paras(tekst)) {
    const first = p.split("\n")[0].trim();
    if (/^Wprowadzenie$/i.test(first)) d.wprowadzenie = bezNaglowka(p);
    else if (/^Zakończenie$/i.test(first)) d.zakonczenie = bezNaglowka(p);
    else if (/^Przebieg:/i.test(first)) d.przebieg = p;
    else if (/^Rozważania (do dziesiątek|przed Koronką)/i.test(first)) wDziesiatkach = true;
    else if (/^Koronka$/i.test(first)) wDziesiatkach = false;
    else if (czesc === "koronka" && wDziesiatkach && /^(I|II|III|IV|V)\.\s/.test(first)) {
      const l = p.split("\n");
      const zrodla = l.length > 2 ? l[l.length - 1].trim() : "";
      d.tajemnice.push({ temat: first.replace(/^[IV]+\.\s*/, ""), rozwazanie: l.slice(1, zrodla ? -1 : undefined).join("\n").trim(), siglum: zrodla });
    }
    else if (czesc !== "koronka" && /^\d\.\s/.test(first)) {
      const l = p.split("\n");
      d.tajemnice.push({ tytul: first.replace(/^\d\.\s*/, ""), siglum: (l[1] || "").trim(), rozwazanie: l.slice(2).join("\n").trim() });
    }
  }
  return mClean(czesc, d);
}

function mAudio(o) {
  const url = str(o?.url, 500);
  if (!url) return null;
  if (!okUrl(url)) throw new Bad("Nieprawidłowy adres nagrania.");
  const s = Math.round(Number(o?.s) || 0);
  return { url, s: s > 0 && s <= 14400 ? s : 0 };
}
function mObraz(v) {
  const u = str(v, 500);
  if (u && !okUrl(u)) throw new Bad("Nieprawidłowy adres obrazu.");
  return u;
}
const pct = (v, def = 50) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : def; };

function mClean(_czesc: string, d) {
  d = d || {};
  const a = d.audio || {};
  const t = Array.isArray(d.tajemnice) ? d.tajemnice : [];
  return {
    wprowadzenie: str(d.wprowadzenie, 4000), przebieg: str(d.przebieg, 2000), zakonczenie: str(d.zakonczenie, 3000),
    obraz: mObraz(d.obraz), obraz_alt: str(d.obraz_alt, 200),
    audio: { wprowadzenie: mAudio(a.wprowadzenie), zakonczenie: mAudio(a.zakonczenie), dziesiatki: mAudio(a.dziesiatki), calosc: mAudio(a.calosc) },
    tajemnice: [0, 1, 2, 3, 4].map((i) => {
      const x = t[i] || {};
      return {
        tytul: str(x.tytul, 200), siglum: str(x.siglum, 120), temat: str(x.temat, 160), rozwazanie: str(x.rozwazanie, 4000),
        intencja: str(x.intencja, 300), obraz: mObraz(x.obraz), obraz_alt: str(x.obraz_alt, 200),
        fokus: { x: pct(x.fokus?.x), y: pct(x.fokus?.y) },
        audio_rozwazanie: mAudio(x.audio_rozwazanie), audio_dziesiatka: mAudio(x.audio_dziesiatka),
      };
    }),
  };
}

// Tekst strony z treścią (ten sam układ, który czyta modlitwa prowadzona przy braku danych).
function mCompose(czesc: string, d) {
  const out = [`Wprowadzenie\n${czesc === "koronka" ? "" : ZNAK + "\n"}${d.wprowadzenie}`.trim()];
  if (czesc === "koronka") {
    // Rozważania PRZED Koronką — dziesiątek nie przerywamy (wskazanie Zgromadzenia Sióstr MBM).
    if (d.tajemnice.some((x) => x.rozwazanie)) {
      out.push("Rozważania przed Koronką\nMożna rozważyć jedno z nich albo wszystkie, a potem odmówić Koronkę bez przerw.");
      d.tajemnice.forEach((x, i) => { if (x.rozwazanie) out.push(`${RZYM[i]}. ${x.temat || `Rozważanie ${RZYM[i]}`}\n${x.rozwazanie}${x.siglum ? `\n${x.siglum}` : ""}`); });
    }
    out.push(KORONKA_SRODEK);
  } else {
    if (d.przebieg) out.push(d.przebieg);
    d.tajemnice.forEach((x, i) => out.push(`${i + 1}. ${x.tytul}\n${x.siglum}\n${x.rozwazanie}`));
  }
  if (d.zakonczenie) out.push(`Zakończenie\n${d.zakonczenie}\n${ZNAK}`);
  return out.join("\n\n");
}

function mDoPublikacji(czesc: string, d) {
  const co = czesc === "koronka" ? "Rozważanie" : "Tajemnica";
  d.tajemnice.forEach((x, i) => {
    if (czesc !== "koronka" && (!x.tytul || !x.rozwazanie)) throw new Bad(`${co} ${i + 1}: uzupełnij tytuł i rozważanie przed publikacją.`);
    if (x.obraz && !x.obraz_alt) throw new Bad(`${co} ${i + 1}: dodaj opis obrazu (dla czytników ekranu).`);
  });
  if (d.obraz && !d.obraz_alt) throw new Bad("Dodaj opis obrazu głównego (dla czytników ekranu).");
}

const mUst = (s) => {
  const v = { ...M_DEF, ...(s || {}) };
  let dz = null;
  try { dz = mAudio(v.dziesiatka); } catch { dz = null; }
  return { tryb: v.tryb === "paciorki" ? "paciorki" : "rozwazania", fatimska: v.fatimska !== false, dziesiatka: dz, calosc_komplet: v.calosc_komplet !== false };
};

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");

    if (action === "list") {
      // Pick the same reflection for all visitors on a Warsaw calendar day.
      // Keep the entire bank in the admin API only. No visitor history or tracking.
      const dzien = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const tresci = await runSql(base44, `SELECT ${TRESC_COLS} FROM public.cisza_tresci t WHERE ${TRESC_PUB} AND t.typ <> 'dobre_slowo' ORDER BY t.kolejnosc, t.created_at DESC, t.id LIMIT 500`, true);
      // A continuous day number preserves the existing 2026 rotation and does not reset at New Year.
      const slowo = await runSql(base44, `
        WITH bank AS (
          SELECT t.id, row_number() OVER (ORDER BY t.kolejnosc, t.created_at DESC, t.id) - 1 AS pos,
            count(*) OVER () AS n
          FROM public.cisza_tresci t
          WHERE ${TRESC_PUB} AND t.typ = 'dobre_slowo' AND t.przestrzen <> 'coram'
        )
        SELECT ${TRESC_COLS}
        FROM public.cisza_tresci t JOIN bank b ON b.id = t.id
        WHERE b.pos = mod(mod((${escStr(dzien)}::date - DATE '2026-01-01' + 2026)::bigint, b.n) + b.n, b.n)
        LIMIT 1
      `, true);
      tresci.push(...slowo);
      const oprawy = await runSql(base44, `SELECT id, nazwa, alt, obraz FROM public.cisza_oprawy WHERE aktywna ORDER BY kolejnosc, nazwa`, true);
      const refleksje = await runSql(base44, `SELECT utwor_id, modlitwa, pytania, oprawa_id, lrc FROM public.cisza_refleksje WHERE status = 'opublikowane'`, true);
      const s = { ...DEF, ...((await getSetting(base44, SETTING).catch(() => null)) || {}) };
      const modlitwy = await runSql(base44, `SELECT czesc, dane FROM public.cisza_modlitwy WHERE dane IS NOT NULL`, true).catch(() => []);
      const modlitwy_ust = mUst(await getSetting(base44, M_SETTING).catch(() => null));
      // Publicznie tylko treść korekt (bez informacji, kto je wprowadził).
      const liturgia_korekty = Object.fromEntries(Object.entries(lKorekty(await getSetting(base44, L_SETTING).catch(() => null)))
        .map(([d, k]) => [d, { n: k.n, r: k.r, k: k.k, ewangelia: k.ewangelia, notatka: k.notatka, kiedy: k.kiedy }]));
      return Response.json({ tresci, dobre_slowo_dzien: dzien, oprawy, refleksje, ustawienia: { widget: !!s.widget, widget_domyslny: s.widget_domyslny === "pelny" ? "pelny" : "skrot" }, modlitwy, modlitwy_ust, liturgia_korekty }, { headers: { "Cache-Control": "no-store" } });
    }

    // ===== Panel (tylko admin) =====
    const admin = await requireAdmin(base44);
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

    // ----- Różaniec i Koronka -----
    if (action === "modlitwy_admin") {
      const rows = await runSql(base44, `SELECT czesc, dane, szkic, opublikowano_at, updated_at, zmienil FROM public.cisza_modlitwy`, true);
      const teksty = await runSql(base44, `SELECT slug, tekst FROM public.cisza_tresci WHERE slug IN (${Object.values(M_SLUG).map(escStr).join(",")})`, true);
      const czesci = Object.keys(M_SLUG).map((c) => {
        const r = rows.find((x) => x.czesc === c);
        const z = r?.dane || (() => { const t = teksty.find((x) => x.slug === M_SLUG[c]); return t ? mParse(c, t.tekst || "") : mClean(c, {}); })();
        return { czesc: c, slug: M_SLUG[c], dane: z, szkic: r?.szkic || null, nowa: !r?.dane, opublikowano_at: r?.opublikowano_at || null, updated_at: r?.updated_at || null, zmienil: r?.zmienil || null };
      });
      return Response.json({ czesci, ustawienia: mUst(await getSetting(base44, M_SETTING).catch(() => null)) });
    }
    if (action === "modlitwa_szkic" || action === "modlitwa_publikuj" || action === "modlitwa_odrzuc") {
      const czesc = String(body.czesc || "");
      if (!M_SLUG[czesc]) return bad("Nieznana część modlitwy.");
      const kto = escStr(String(admin?.email || admin?.full_name || "admin").slice(0, 120));
      if (action === "modlitwa_odrzuc") {
        await runSql(base44, `UPDATE public.cisza_modlitwy SET szkic = NULL, updated_at = now(), zmienil = ${kto} WHERE czesc = ${escStr(czesc)}`);
        return Response.json({ ok: true });
      }
      const d = mClean(czesc, body.dane);
      const json = `${escStr(JSON.stringify(d))}::jsonb`;
      if (action === "modlitwa_szkic") {
        await runSql(base44, `INSERT INTO public.cisza_modlitwy (czesc, szkic, updated_at, zmienil) VALUES (${escStr(czesc)}, ${json}, now(), ${kto})
          ON CONFLICT (czesc) DO UPDATE SET szkic = EXCLUDED.szkic, updated_at = now(), zmienil = EXCLUDED.zmienil`);
        return Response.json({ ok: true });
      }
      mDoPublikacji(czesc, d);
      await runSql(base44, `INSERT INTO public.cisza_modlitwy (czesc, dane, szkic, opublikowano_at, updated_at, zmienil) VALUES (${escStr(czesc)}, ${json}, NULL, now(), now(), ${kto})
        ON CONFLICT (czesc) DO UPDATE SET dane = EXCLUDED.dane, szkic = NULL, opublikowano_at = now(), updated_at = now(), zmienil = EXCLUDED.zmienil`);
      const cal = d.audio.calosc;
      await runSql(base44, `UPDATE public.cisza_tresci SET tekst = ${escStr(mCompose(czesc, d))}, audio_url = ${cal ? escStr(cal.url) : "NULL"},
        dlugosc_s = ${cal?.s ? cal.s : "NULL"}, updated_at = now() WHERE slug = ${escStr(M_SLUG[czesc])}`);
      return Response.json({ ok: true });
    }
    if (action === "modlitwy_ustawienia") {
      const d = body.dane || {};
      await saveSetting(base44, M_SETTING, { tryb: d.tryb === "paciorki" ? "paciorki" : "rozwazania", fatimska: d.fatimska !== false, dziesiatka: mAudio(d.dziesiatka), calosc_komplet: d.calosc_komplet !== false });
      return Response.json({ ok: true });
    }

    if (action === "liturgia_korekty") {
      return Response.json({ korekty: lKorekty(await getSetting(base44, L_SETTING).catch(() => null)) });
    }
    if (action === "liturgia_korekta_save" || action === "liturgia_korekta_usun") {
      const d = body.dane || {};
      const dzien = String(d.data || "");
      if (!L_DAY.test(dzien) || isNaN(Date.parse(`${dzien}T12:00:00Z`))) return bad("Nieprawidłowa data.");
      const all = { ...lKorekty(await getSetting(base44, L_SETTING).catch(() => null)) };
      if (action === "liturgia_korekta_usun") {
        delete all[dzien];
      } else {
        const wpis = {
          n: str(d.n, 200) || undefined,
          r: L_RANGI.has(d.r) ? d.r : undefined,
          k: Array.isArray(d.k) ? [...new Set(d.k.filter((x) => L_KOLORY.has(x)))].slice(0, 2) : [],
          ewangelia: str(d.ewangelia, 60) || undefined,
          notatka: str(d.notatka, 400) || undefined,
          kto: String(admin?.email || admin?.full_name || "admin").slice(0, 120),
          kiedy: new Date().toISOString().slice(0, 10),
        };
        if (!wpis.k.length) delete wpis.k;
        if (!wpis.n && !wpis.r && !wpis.k && !wpis.ewangelia && !wpis.notatka) return bad("Wpisz co najmniej jedną zmianę.");
        all[dzien] = JSON.parse(JSON.stringify(wpis));
      }
      if (Object.keys(all).length > 400) return bad("Za dużo korekt (limit 400).");
      await saveSetting(base44, L_SETTING, all);
      return Response.json({ ok: true, korekty: all });
    }

    if (action === "ustawienia_save") {
      const d = body.dane || {};
      await saveSetting(base44, SETTING, { widget: d.widget === true, widget_domyslny: d.widget_domyslny === "pelny" ? "pelny" : "skrot" });
      return Response.json({ ok: true });
    }

    return bad("Nieznana akcja");
  } catch (error) {
    const msg = String(error?.message || error);
    if (error instanceof Bad) return bad(msg);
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
