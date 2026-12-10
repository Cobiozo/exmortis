import { runSql, escStr } from "./supabase.ts";

// EXMORTIS Course Package (10.12.2026) — wspólny format kursów i zeszytów uczestnika.
// Specyfikacja kursu (moduły, materiały, szablon zeszytu, status) — app_settings „kurs_spec:<product_id>”.
// Lekcje — istniejąca encja CourseLesson (exm_courselesson) rozszerzona o pola: key, module_key,
// module_order, videos[], cards[], slides, duration_s. Pola dawnych lekcji (module, video_uri, video_url,
// duration_min) są uzupełniane tak, żeby stary odtwarzacz, program na stronie produktu i funkcja `course`
// działały bez zmian. Odpowiedzi uczestników NIGDY nie trafiają na serwer — tu jest tylko szablon.

export const SCHEMA_VERSION = "1.0";
export const SPEC_KEY = (pid: string) => `kurs_spec:${pid}`;
export const STATUSES = ["szkic", "gotowy", "opublikowany", "archiwum"];
export const ITEM_TYPES = [
  "heading", "info", "goal", "scene", "warning", "helpBox", "summary", "sources", "lessonLink",
  "shortText", "longText", "singleChoice", "multiChoice", "checklist",
];
export const INPUT_TYPES = ["shortText", "longText", "singleChoice", "multiChoice", "checklist"];
const CARD_KINDS = ["start", "card", "practice", "check", "closing", "info"];
const MAX = { pkg: 1_500_000, text: 6000, short: 300, modules: 50, lessons: 200, videos: 10, cards: 80, items: 80, options: 12, materials: 30 };
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const FILE_RE = /^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,159}$/;

type Problem = { path: string; msg: string };

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const clean = (v: unknown, max = MAX.text) => str(v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const arr = (v: unknown) => (Array.isArray(v) ? v : []);

// Bezpieczny odnośnik w źródłach: tylko https, bez danych logowania.
function safeUrl(u: unknown) {
  try {
    const x = new URL(str(u));
    return x.protocol === "https:" && !x.username && !x.password ? x.toString() : "";
  } catch { return ""; }
}

export async function sha(text: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
}

// ---------- walidacja i normalizacja pakietu ----------
export function normalizePackage(raw: unknown) {
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  const err = (path: string, msg: string) => { if (errors.length < 200) errors.push({ path, msg }); };
  const warn = (path: string, msg: string) => { if (warnings.length < 200) warnings.push({ path, msg }); };
  let pkg: any = raw;
  if (typeof raw === "string") {
    if (raw.length > MAX.pkg) return { errors: [{ path: "", msg: "Plik jest za duży (limit 1,5 MB)." }], warnings, pkg: null };
    try { pkg = JSON.parse(raw); } catch (e) { return { errors: [{ path: "", msg: `To nie jest poprawny JSON: ${String((e as Error).message).slice(0, 120)}` }], warnings, pkg: null }; }
  }
  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) return { errors: [{ path: "", msg: "Pakiet musi być obiektem JSON." }], warnings, pkg: null };
  if (JSON.stringify(pkg).length > MAX.pkg) return { errors: [{ path: "", msg: "Pakiet jest za duży (limit 1,5 MB)." }], warnings, pkg: null };
  if (str(pkg.schemaVersion) !== SCHEMA_VERSION) err("schemaVersion", `Wymagana wartość "${SCHEMA_VERSION}".`);

  const seen = new Map<string, string>();
  const key = (v: unknown, path: string, required = true) => {
    const k = str(v).trim();
    if (!k) { if (required) err(path, "Brak identyfikatora (key)."); return ""; }
    if (!KEY_RE.test(k)) { err(path, "Identyfikator: litery, cyfry, kropka, myślnik lub podkreślenie (do 64 znaków), bez spacji i polskich znaków."); return k; }
    if (seen.has(k)) err(path, `Identyfikator „${k}” jest już użyty w ${seen.get(k)}.`);
    else seen.set(k, path);
    return k;
  };

  const c = pkg.course || {};
  if (!pkg.course || typeof pkg.course !== "object") err("course", "Brak sekcji course.");
  const course = {
    key: key(c.key, "course.key"),
    title: clean(c.title, MAX.short),
    subtitle: clean(c.subtitle, MAX.short),
    author: clean(c.author, MAX.short),
    contentVersion: clean(c.contentVersion, 40),
    description: clean(c.description),
    goals: arr(c.goals).map((g) => clean(g, 600)).filter(Boolean).slice(0, 20),
    forWhom: arr(c.forWhom).map((g) => clean(g, 600)).filter(Boolean).slice(0, 20),
    access: clean(c.access, 1500),
  };
  if (!course.title) err("course.title", "Brak tytułu kursu.");
  if (c.status && str(c.status) !== "draft") warn("course.status", "Status kursu ustawia panel: pierwszy import tworzy szkic, kolejne zachowują obecny status. Pole course.status jest pomijane.");

  // Sekcja pominięta albo równa null = „bez zmian”. Sekcja podana = zastępuje obecną.
  const has = (k: string) => Object.prototype.hasOwnProperty.call(pkg, k) && pkg[k] != null;
  const modules = has("modules") ? arr(pkg.modules).slice(0, MAX.modules).map((m: any, i: number) => ({
    key: key(m?.key, `modules[${i}].key`),
    title: clean(m?.title, MAX.short) || (err(`modules[${i}].title`, "Brak tytułu modułu."), ""),
    description: clean(m?.description, 2000),
    order: Number.isFinite(Number(m?.order)) ? Number(m.order) : i + 1,
  })).sort((a, b) => a.order - b.order) : null;
  if (has("modules") && arr(pkg.modules).length > MAX.modules) err("modules", `Najwyżej ${MAX.modules} modułów.`);

  // Karty najpierw — lekcje się do nich odwołują.
  let workbook: any = null;
  if (has("workbook") && pkg.workbook != null) {
    const w = pkg.workbook;
    const wkey = key(w.key, "workbook.key");
    const cards = arr(w.cards).slice(0, MAX.cards).map((cd: any, ci: number) => normalizeCard(cd, `workbook.cards[${ci}]`, key, err, warn));
    if (arr(w.cards).length > MAX.cards) err("workbook.cards", `Najwyżej ${MAX.cards} kart.`);
    if (!cards.length) err("workbook.cards", "Zeszyt nie ma żadnej karty.");
    workbook = { key: wkey, version: clean(w.version, 40) || "1", title: clean(w.title, MAX.short), intro: clean(w.intro, 2000), cards };
    if (!clean(w.version, 40)) warn("workbook.version", "Brak wersji zeszytu — przyjęto „1”. Wersja rozdziela zapisane odpowiedzi uczestników.");
  }

  const lessons = has("lessons") ? arr(pkg.lessons).slice(0, MAX.lessons).map((l: any, i: number) => {
    const p = `lessons[${i}]`;
    const videos = arr(l?.videos).slice(0, MAX.videos).map((v: any, vi: number) => {
      const file = str(v?.file).trim();
      const url = safeUrl(v?.url);
      if (file && !FILE_RE.test(file)) err(`${p}.videos[${vi}].file`, "Nazwa pliku: bez ukośników i znaków specjalnych.");
      if (v?.url && !url) err(`${p}.videos[${vi}].url`, "Adres musi zaczynać się od https://.");
      return { key: key(v?.key, `${p}.videos[${vi}].key`), title: clean(v?.title, MAX.short), file, url };
    });
    if (arr(l?.videos).length > MAX.videos) err(`${p}.videos`, `Najwyżej ${MAX.videos} nagrań w lekcji.`);
    return {
      key: key(l?.key, `${p}.key`),
      module: str(l?.module).trim(),
      order: Number.isFinite(Number(l?.order)) ? Number(l.order) : i + 1,
      title: clean(l?.title, MAX.short) || (err(`${p}.title`, "Brak tytułu lekcji."), ""),
      description: clean(l?.description, 4000),
      slides: clean(l?.slides, 40),
      videos,
      cards: [...new Set(arr(l?.cards).map((x) => str(x).trim()).filter(Boolean))].slice(0, 20),
    };
  }) : null;
  if (has("lessons") && arr(pkg.lessons).length > MAX.lessons) err("lessons", `Najwyżej ${MAX.lessons} lekcji.`);
  // Pusta lista modułów lub lekcji nie oznacza „usuń wszystko” — to najczęściej pomyłka. Aby nie zmieniać sekcji, pomiń ją.
  if (has("modules") && !arr(pkg.modules).length) err("modules", "Pusta lista modułów. Jeśli nie chcesz zmieniać modułów, pomiń sekcję „modules”.");
  if (has("lessons") && !arr(pkg.lessons).length) err("lessons", "Pusta lista lekcji. Jeśli nie chcesz zmieniać lekcji, pomiń sekcję „lessons”.");
  if (modules && !lessons) warn("modules", "Moduły bez lekcji: zmieni się tylko opis modułów w kursie. Nowe tytuły modułów trafią do lekcji przy imporcie z sekcją „lessons”.");

  const materials = has("materials") ? arr(pkg.materials).slice(0, MAX.materials).map((m: any, i: number) => {
    const file = str(m?.file).trim();
    if (file && !FILE_RE.test(file)) err(`materials[${i}].file`, "Nazwa pliku: bez ukośników i znaków specjalnych.");
    return { key: key(m?.key, `materials[${i}].key`), title: clean(m?.title, MAX.short) || (err(`materials[${i}].title`, "Brak tytułu materiału."), ""),
      description: clean(m?.description, 600), version: clean(m?.version, 40), file, kind: str(m?.kind) === "inne" ? "inne" : "pdf" };
  }) : null;

  // Powiązania: moduły lekcji, karty lekcji, lekcje kart.
  if (lessons) {
    const modKeys = new Set((modules || []).map((m) => m.key));
    lessons.forEach((l, i) => {
      if (!l.module) err(`lessons[${i}].module`, "Lekcja musi wskazywać moduł (key modułu).");
      else if (modules && !modKeys.has(l.module)) err(`lessons[${i}].module`, `Nie ma modułu „${l.module}”.`);
    });
  }
  if (workbook) {
    const cardKeys = new Set(workbook.cards.map((cd: any) => cd.key));
    const lessonKeys = new Set((lessons || []).map((l) => l.key));
    (lessons || []).forEach((l, i) => l.cards.forEach((ck) => { if (!cardKeys.has(ck)) err(`lessons[${i}].cards`, `Nie ma karty „${ck}” w zeszycie.`); }));
    workbook.cards.forEach((cd: any, ci: number) => cd.lessons.forEach((lk: string) => {
      if (lessons && !lessonKeys.has(lk)) err(`workbook.cards[${ci}].lessons`, `Nie ma lekcji „${lk}”.`);
    }));
  }
  return { errors, warnings, pkg: { schemaVersion: SCHEMA_VERSION, course, modules, lessons, materials, workbook } };
}

function normalizeCard(cd: any, p: string, key: Function, err: Function, warn: Function) {
  const kind = CARD_KINDS.includes(str(cd?.kind)) ? str(cd.kind) : "card";
  if (cd?.kind && !CARD_KINDS.includes(str(cd.kind))) warn(`${p}.kind`, `Nieznany rodzaj karty — przyjęto „card”. Dozwolone: ${CARD_KINDS.join(", ")}.`);
  const items = arr(cd?.items).slice(0, MAX.items).map((it: any, ii: number) => normalizeItem(it, `${p}.items[${ii}]`, key, err));
  if (arr(cd?.items).length > MAX.items) err(`${p}.items`, `Najwyżej ${MAX.items} elementów na karcie.`);
  const card = {
    key: key(cd?.key, `${p}.key`),
    kind,
    label: clean(cd?.label, 20),
    title: clean(cd?.title, MAX.short),
    eyebrow: clean(cd?.eyebrow, 120),
    goal: clean(cd?.goal, 1500),
    lead: clean(cd?.lead, 2000),
    scene: cd?.scene ? { label: clean(cd.scene.label, 80) || "Scena fikcyjna", text: clean(cd.scene.text, 2000) } : null,
    items,
    note: clean(cd?.note, 1500),
    discussion: arr(cd?.discussion).slice(0, 20).map((d: any) => ({ label: clean(d?.label, 120), text: clean(d?.text, 3000) })).filter((d) => d.text),
    discussionTitle: clean(cd?.discussionTitle, 160),
    lessons: [...new Set(arr(cd?.lessons).map((x) => str(x).trim()).filter(Boolean))].slice(0, 20),
    review: arr(cd?.review).map((r) => clean(r, 600)).filter(Boolean).slice(0, 20),
  };
  if (!card.title) err(`${p}.title`, "Brak tytułu karty.");
  return card;
}

function normalizeItem(it: any, p: string, key: Function, err: Function) {
  const type = str(it?.type);
  if (!ITEM_TYPES.includes(type)) { err(`${p}.type`, `Nieznany typ „${type}”. Dozwolone: ${ITEM_TYPES.join(", ")}.`); return { type: "info", text: "" }; }
  const base: any = { type };
  if (INPUT_TYPES.includes(type)) {
    base.key = key(it?.key, `${p}.key`);
    base.prompt = clean(it?.prompt, 1200);
    base.hint = clean(it?.hint, 1200);
    if (!base.prompt && type !== "checklist") err(`${p}.prompt`, "Brak treści pytania.");
    if (type === "longText") base.rows = Math.min(12, Math.max(2, Number(it?.rows) || 4));
    if (["singleChoice", "multiChoice", "checklist"].includes(type)) {
      base.options = arr(it?.options).slice(0, MAX.options).map((o: any, oi: number) => ({
        key: str(o?.key).trim() || String.fromCharCode(65 + oi), label: clean(o?.label, 10), text: clean(o?.text, 600),
      }));
      if (base.options.length < 1) err(`${p}.options`, "Pytanie wyboru wymaga opcji.");
      const ok = new Set<string>();
      base.options.forEach((o: any, oi: number) => { if (ok.has(o.key)) err(`${p}.options[${oi}].key`, "Powtórzony klucz opcji."); ok.add(o.key); });
      base.allowOwn = !!it?.allowOwn;
      base.askWhy = !!it?.askWhy;
      if (it?.discussion) base.discussion = { answer: clean(it.discussion.answer, 20), text: clean(it.discussion.text, 2000) };
    }
    return base;
  }
  if (type === "lessonLink") { base.lesson = str(it?.lesson).trim(); base.text = clean(it?.text, 300); return base; }
  base.title = clean(it?.title, 200);
  base.text = clean(it?.text);
  if (type === "scene") base.label = clean(it?.label, 80) || "Scena fikcyjna";
  if (type === "sources") base.links = arr(it?.links).slice(0, 20).map((l: any) => ({ label: clean(l?.label, 200), url: safeUrl(l?.url) })).filter((l) => l.url);
  if (!base.text && type !== "sources" && type !== "heading") err(`${p}.text`, "Brak treści.");
  if (type === "heading" && !base.text && !base.title) err(`${p}.text`, "Brak treści nagłówka.");
  return base;
}

// Powiązania kart z lekcjami w obie strony: lessons[].cards ∪ workbook.cards[].lessons (także po imporcie samego zeszytu).
export function linkCards(spec: any, lessons: any[]) {
  const wcards = spec?.workbook?.cards || [];
  const known = new Set(wcards.map((c: any) => c.key));
  const lessonKeys = new Set(lessons.map((l) => l.key).filter(Boolean));
  const byLesson = new Map<string, Set<string>>();
  const byCard = new Map<string, Set<string>>();
  const add = (lk: string, ck: string) => {
    if (!lk || !lessonKeys.has(lk) || !known.has(ck)) return;
    byLesson.set(lk, new Set([...(byLesson.get(lk) || []), ck]));
    byCard.set(ck, new Set([...(byCard.get(ck) || []), lk]));
  };
  for (const l of lessons) for (const ck of l.cards || []) add(l.key, ck);
  for (const c of wcards) for (const lk of c.lessons || []) add(lk, c.key);
  // Kolejność kart przy lekcji = kolejność w zeszycie.
  const order = new Map<string, number>(wcards.map((c: any, i: number) => [c.key, i]));
  const sortCards = (s?: Set<string>) => [...(s || [])].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const lessonOrder = new Map<string, number>(lessons.map((l, i) => [l.key, Number(l.order ?? i)]));
  return {
    lessons: lessons.map((l) => ({ ...l, cards: l.key ? sortCards(byLesson.get(l.key)) : (l.cards || []) })),
    workbook: spec?.workbook ? { ...spec.workbook, cards: wcards.map((c: any) => ({ ...c, lessons: [...(byCard.get(c.key) || [])].sort((a, b) => (lessonOrder.get(a) ?? 0) - (lessonOrder.get(b) ?? 0)) })) } : null,
  };
}

// ---------- odczyt stanu ----------
export async function readSpec(base44, pid: string) {
  const [row] = await runSql(base44, `SELECT value FROM public.app_settings WHERE key = ${escStr(SPEC_KEY(pid))}`, true).catch(() => []);
  return row?.value || null;
}

export async function readLessons(base44, pid: string) {
  const rows = await runSql(base44, `SELECT id, data FROM public.exm_courselesson WHERE data->>'product_id' = ${escStr(pid)}`, true).catch(() => []);
  return rows.map((r: any) => ({ id: r.id, ...(r.data || {}) }));
}

// Kolejność globalna: moduł, potem lekcja w module — stary odtwarzacz sortuje po `order`.
const globalOrder = (modOrder: number, lessonOrder: number) => modOrder * 1000 + lessonOrder;

// Nagrania lekcji w jednym kształcie — także dla lekcji sprzed rozbudowy (jedno nagranie w polach video_*).
export function lessonVideos(l: any) {
  const v = arr(l.videos).filter((x: any) => x && x.key);
  if (v.length) return v;
  if (l.video_uri || l.video_url) return [{ key: "V01", title: "", uri: l.video_uri || "", url: l.video_url || "", name: l.video_name || "", duration_s: l.duration_s || (l.duration_min ? l.duration_min * 60 : 0) }];
  return [];
}

// Pola zgodności ze starym odtwarzaczem: pierwsze nagranie w video_*, łączny czas w duration_min.
export function legacyFields(videos: any[]) {
  const first = videos.find((v) => v.uri || v.url) || null;
  const total = videos.reduce((s, v) => s + (Number(v.duration_s) || 0), 0);
  return {
    video_uri: first?.uri || "", video_url: first?.uri ? "" : (first?.url || ""), video_name: first?.name || "",
    duration_s: total || null, duration_min: total ? Math.max(1, Math.round(total / 60)) : null,
  };
}

// ---------- plan importu (podgląd i zapis liczą to samo) ----------
export function planImport(pkg: any, spec: any, existing: any[], pid: string) {
  const byKey = new Map(existing.filter((l) => l.key).map((l) => [l.key, l]));
  const status = spec?.status && STATUSES.includes(spec.status) ? spec.status : "szkic";
  const published = status === "opublikowany";
  const modules = pkg.modules || spec?.modules || [];
  const modByKey = new Map(modules.map((m: any) => [m.key, m]));
  const rows: any[] = [];
  const diff = { added: [] as string[], changed: [] as string[], unchanged: 0, archive: [] as string[],
    // Co import usunie lub odepnie — podgląd pokazuje to wprost (szczególnie ważne w opublikowanym kursie).
    published, firstImport: !spec, cardsRemoved: [] as string[], materialsRemoved: [] as string[],
    materialsDetached: [] as string[], videosDetached: [] as string[] };
  const missingVideos: string[] = [];
  if (pkg.lessons) {
    // Kolejność w module wg „order”, potem kolejność w pliku.
    const perModule = new Map<string, any[]>();
    pkg.lessons.forEach((l: any) => perModule.set(l.module, [...(perModule.get(l.module) || []), l]));
    for (const list of perModule.values()) list.sort((a, b) => a.order - b.order).forEach((l, i) => { l._pos = i + 1; });
    for (const l of pkg.lessons) {
      const mod: any = modByKey.get(l.module) || { title: "", order: 999 };
      const old = byKey.get(l.key);
      const oldVideos = old ? lessonVideos(old) : [];
      const videos = l.videos.map((v: any) => {
        const prev: any = oldVideos.find((o: any) => o.key === v.key) || {};
        // Adres z pakietu (url) ma pierwszeństwo. Bez adresu zostaje nagranie przypisane wcześniej
        // (wgrany plik albo adres), o ile pakiet nie wskazuje innego pliku.
        let out: any;
        if (v.url) {
          out = { key: v.key, title: v.title, file: v.file || "", uri: "", url: v.url, name: decodeURIComponent(v.url.split("?")[0].split("/").pop() || ""),
            duration_s: prev.url === v.url ? Number(prev.duration_s) || 0 : 0 };
        } else {
          const keep = (prev.uri || prev.url) && (!v.file || prev.file === v.file || prev.name === v.file);
          out = keep
            ? { key: v.key, title: v.title, file: v.file || prev.file || "", uri: prev.uri || "", url: prev.url || "", name: prev.name || "", duration_s: Number(prev.duration_s) || 0 }
            : { key: v.key, title: v.title, file: v.file || "", uri: "", url: "", name: "", duration_s: 0 };
        }
        if (!out.uri && !out.url) missingVideos.push(`${l.key} / ${v.key}${v.file ? ` (${v.file})` : ""}`);
        if ((prev.uri || prev.url) && !(out.uri === (prev.uri || "") && out.url === (prev.url || ""))) {
          diff.videosDetached.push(`${l.key} / ${v.key}: ${prev.name || prev.url || prev.uri}${out.uri || out.url ? " → zastąpione" : " → odpięte (pakiet wskazuje inny plik)"}`);
        }
        return out;
      });
      for (const o of oldVideos as any[]) {
        if ((o.uri || o.url) && !l.videos.some((v: any) => v.key === o.key)) diff.videosDetached.push(`${l.key} / ${o.key}: ${o.name || o.url || o.uri} → odpięte (nagrania nie ma w pakiecie)`);
      }
      const data = {
        ...(old || {}),
        product_id: pid, key: l.key, title: l.title, description: l.description, slides: l.slides,
        module: mod.title || "", module_key: l.module, module_order: mod.order,
        order: globalOrder(mod.order, l._pos), cards: l.cards, videos,
        media_kind: "wideo", published, archived: false,
        ...legacyFields(videos),
      };
      delete (data as any).id;
      const sig = (x: any) => JSON.stringify([x.title, x.description, x.slides, x.module, x.module_key, x.order, x.cards, (x.videos || []).map((v: any) => [v.key, v.title, v.file, v.uri, v.url])]);
      if (!old) diff.added.push(l.key);
      else if (sig(old) !== sig(data)) diff.changed.push(l.key);
      else diff.unchanged++;
      rows.push({ id: old?.id || null, is_new: !old, data });
    }
    const incoming = new Set(pkg.lessons.map((l: any) => l.key));
    for (const l of existing) if (l.key && !incoming.has(l.key) && !l.archived) diff.archive.push(l.key);
  }
  // Specyfikacja: sekcje nieobecne w pakiecie zostają bez zmian; pliki materiałów zachowane po key.
  const oldMat = new Map((spec?.materials || []).map((m: any) => [m.key, m]));
  const materials = pkg.materials
    ? pkg.materials.map((m: any) => { const o: any = oldMat.get(m.key) || {}; const same = !m.file || !o.file_name || o.file_name === m.file;
      if (!same && o.file_uri) diff.materialsDetached.push(`${m.key}: ${o.file_name} → odpięty (pakiet oczekuje pliku ${m.file})`);
      return { ...m, file_uri: same ? o.file_uri || "" : "", file_name: same ? o.file_name || "" : "", size: same ? o.size || 0 : 0 }; })
    : spec?.materials || [];
  if (pkg.materials) {
    const inc = new Set(pkg.materials.map((m: any) => m.key));
    for (const o of (spec?.materials || []) as any[]) if (!inc.has(o.key)) diff.materialsRemoved.push(`${o.key}${o.file_name ? ` (wgrany plik ${o.file_name} zostanie odpięty)` : ""}`);
  }
  if (pkg.workbook && spec?.workbook) {
    const inc = new Set(pkg.workbook.cards.map((c: any) => c.key));
    for (const c of spec.workbook.cards || []) if (!inc.has(c.key)) diff.cardsRemoved.push(`${c.label || c.key} — ${c.title || c.key}`);
  }
  const nextSpec = {
    schemaVersion: SCHEMA_VERSION,
    status,
    course: pkg.course,
    modules,
    materials,
    workbook: pkg.workbook || spec?.workbook || null,
    imported_at: new Date().toISOString(),
    hash: "",
  };
  return { rows, diff, missingVideos, nextSpec };
}

// Podsumowanie do podglądu (liczby z danych, bez zgadywania).
export function summarize(spec: any, lessonsAfter: any[]) {
  const wb = spec?.workbook;
  const cards = wb?.cards || [];
  const questions = cards.reduce((s: number, c: any) => s + c.items.filter((i: any) => INPUT_TYPES.includes(i.type)).length, 0);
  const lessonCards = new Map<string, Set<string>>();
  for (const l of lessonsAfter) for (const ck of l.cards || []) lessonCards.set(ck, new Set([...(lessonCards.get(ck) || []), l.key]));
  for (const c of cards) for (const lk of c.lessons || []) lessonCards.set(c.key, new Set([...(lessonCards.get(c.key) || []), lk]));
  const links = [...lessonCards.values()].reduce((s, v) => s + v.size, 0);
  const unassigned = cards.filter((c: any) => c.kind === "card" || c.kind === "practice").filter((c: any) => !lessonCards.has(c.key)).map((c: any) => c.key);
  const videos = lessonsAfter.reduce((s, l) => s + (l.videos || []).length, 0);
  const missingMaterials = (spec?.materials || []).filter((m: any) => !m.file_uri).map((m: any) => `${m.key}${m.file ? ` (${m.file})` : ""}`);
  const review = cards.flatMap((c: any) => (c.review || []).map((r: string) => `${c.label || c.key}: ${r}`));
  return {
    modules: (spec?.modules || []).length, lessons: lessonsAfter.length, videos, cards: cards.length, questions, links,
    unassigned, missingMaterials, review,
  };
}

// ---------- zapis atomowy: lekcje + specyfikacja w jednym zapytaniu ----------
// Strażnik: zapis tylko wtedy, gdy specyfikacja nie zmieniła się od podglądu (base_hash). Inaczej błąd
// dzielenia przez zero przerywa całe zapytanie — nic nie zostaje zapisane w połowie.
export async function applyAtomic(base44, pid: string, rows: any[], spec: any, baseHash: string, archiveKeys: string[]) {
  const sql = buildApplySql(pid, rows, spec, baseHash, archiveKeys);
  try {
    const [r] = await runSql(base44, sql);
    return r;
  } catch (e) {
    if (/division by zero/i.test(String((e as Error).message))) throw Object.assign(new Error("Kurs zmienił się od podglądu. Odśwież podgląd i zatwierdź ponownie."), { conflict: true });
    throw e;
  }
}

export function buildApplySql(pid: string, rows: any[], spec: any, baseHash: string, archiveKeys: string[]) {
  const k = escStr(SPEC_KEY(pid));
  return `
WITH guard AS MATERIALIZED (
  SELECT 1 / (CASE WHEN COALESCE((SELECT value->>'hash' FROM public.app_settings WHERE key = ${k}), '') = ${escStr(baseHash || "")} THEN 1 ELSE 0 END) AS ok
),
input AS (
  SELECT x.id, x.is_new, x.data FROM jsonb_to_recordset(${escStr(JSON.stringify(rows))}::jsonb) AS x(id text, is_new boolean, data jsonb), guard WHERE guard.ok = 1
),
upd AS (
  UPDATE public.exm_courselesson t SET data = i.data, updated_date = now()
  FROM input i WHERE NOT i.is_new AND t.id = i.id AND t.data->>'product_id' = ${escStr(pid)} RETURNING t.id
),
ins AS (
  INSERT INTO public.exm_courselesson (id, data, created_date, updated_date)
  SELECT gen_random_uuid()::text, i.data, now(), now() FROM input i WHERE i.is_new RETURNING id
),
arch AS (
  UPDATE public.exm_courselesson t SET data = t.data || '{"archived": true, "published": false}'::jsonb, updated_date = now()
  FROM guard WHERE guard.ok = 1 AND t.data->>'product_id' = ${escStr(pid)} AND t.data->>'key' = ANY(${escStr(`{${archiveKeys.map((x) => `"${x}"`).join(",")}}`)}::text[]) RETURNING t.id
),
sp AS (
  INSERT INTO public.app_settings (key, value, updated_date)
  SELECT ${k}, ${escStr(JSON.stringify(spec))}::jsonb, now() FROM guard WHERE guard.ok = 1
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now() RETURNING key
)
SELECT (SELECT count(*) FROM upd)::int AS updated, (SELECT count(*) FROM ins)::int AS inserted,
       (SELECT count(*) FROM arch)::int AS archived, (SELECT count(*) FROM sp)::int AS spec`;
}

export async function writeSpec(base44, pid: string, spec: any) {
  await runSql(base44, `INSERT INTO public.app_settings (key, value, updated_date) VALUES (${escStr(SPEC_KEY(pid))}, ${escStr(JSON.stringify(spec))}::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now()`);
}

export async function updateLessonData(base44, id: string, pid: string, patch: Record<string, unknown>) {
  await runSql(base44, `UPDATE public.exm_courselesson SET data = data || ${escStr(JSON.stringify(patch))}::jsonb, updated_date = now()
    WHERE id = ${escStr(id)} AND data->>'product_id' = ${escStr(pid)}`);
}

// ---------- eksport do formatu pakietu (bez danych uczestników i bez adresów plików prywatnych) ----------
export function exportPackage(spec: any, lessons: any[]) {
  const mods = spec?.modules || [];
  const withKey = lessons.filter((l) => l.key && !l.archived).sort((a, b) => (a.order || 0) - (b.order || 0));
  return {
    schemaVersion: SCHEMA_VERSION,
    course: { ...(spec?.course || {}), status: "draft" },
    modules: mods.map((m: any) => ({ key: m.key, title: m.title, description: m.description || undefined, order: m.order })),
    lessons: withKey.map((l) => ({
      key: l.key, module: l.module_key, order: (l.order || 0) % 1000, title: l.title,
      ...(l.description ? { description: l.description } : {}), ...(l.slides ? { slides: l.slides } : {}),
      videos: (l.videos || []).map((v: any) => ({ key: v.key, ...(v.title ? { title: v.title } : {}), ...(v.url ? { url: v.url } : { file: v.file || v.name || "" }) })),
      cards: l.cards || [],
    })),
    materials: (spec?.materials || []).map((m: any) => ({ key: m.key, title: m.title, ...(m.description ? { description: m.description } : {}), version: m.version || undefined, file: m.file || m.file_name || "", kind: m.kind })),
    ...(spec?.workbook ? { workbook: spec.workbook } : {}),
  };
}
