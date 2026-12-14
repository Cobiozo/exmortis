import { createClientFromRequest } from "../_shared/compat.ts";
import { clientIp, runSql, escStr } from "../_shared/supabase.ts";
import { isActive } from "../_shared/access.ts";
import { checkVideoAbuse } from "../_shared/videoGuard.ts";
import { normalizeServerVideo, normalizeVideo } from "../_shared/libraryMedia.ts";
import { libSettings } from "../_shared/libraryAccess.ts";
import { signServerVideo } from "../_shared/videoSign.ts";
import { buttonFile } from "../_shared/lessonButtons.ts";
import { canDownloadCourseFile, courseFileResponse, courseLessonButtons, hasCoursePurchase, isM01Workbook } from "../_shared/courseFile.ts";
import {
  normalizePackage, planImport, applyAtomic, summarize, readSpec, updateLessonData,
  exportPackage, lessonVideos, legacyFields, STATUSES, linkCards, readProgram, projectProgram, newCourseSpec, resolveCourseMaterial, writeLessonOrder,
} from "../_shared/courseKit.ts";

// Kursy online (10.12.2026): import pakietu JSON, nagrania zbiorczo, materiały, zeszyt uczestnika.
// Funkcja `course` zostaje bez zmian (stare klienty); nowy odtwarzacz korzysta z tej funkcji.
// Odpowiedzi z zeszytu uczestnika nie przychodzą tu nigdy — serwer wydaje wyłącznie szablon.
const COURSE_TYPES = ["wideo", "kurs", "zestaw"];
const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });

async function productOf(base44, pid: string) {
  const [p] = await runSql(base44, `SELECT id::text AS id, name, product_type, status FROM public.products WHERE id::text = ${escStr(pid)} LIMIT 1`, true).catch(() => []);
  return p || null;
}

function readiness(spec: any, lessons: any[], product: any) {
  const live = lessons.filter((l) => l.key && !l.archived);
  const vids = live.flatMap((l) => lessonVideos(l));
  const missingVid = vids.filter((v: any) => !v.uri && !v.url).length;
  const cards = spec?.workbook?.cards || [];
  const linked = new Set([...live.flatMap((l) => l.cards || []), ...cards.flatMap((c: any) => (c.lessons?.length ? [c.key] : []))]);
  const unlinked = cards.filter((c: any) => (c.kind === "card" || c.kind === "practice") && !linked.has(c.key)).length;
  const mats = spec?.materials || [];
  return [
    { key: "program", label: "Program kursu (moduły i lekcje)", ok: live.length > 0 && (spec?.modules || []).length > 0, tab: "program" },
    { key: "nagrania", label: missingVid ? `Nagrania — brakuje ${missingVid}` : "Nagrania", ok: vids.length > 0 && missingVid === 0, tab: "nagrania" },
    { key: "materialy", label: "Materiały PDF", ok: mats.length > 0 && mats.every((m: any) => m.file_uri), tab: "materialy" },
    { key: "zeszyt", label: unlinked ? `Karty pracy — ${unlinked} bez lekcji` : "Powiązania kart pracy z lekcjami", ok: !spec?.workbook || unlinked === 0, tab: "import" },
    { key: "opis", label: "Opis produktu, cena i zasady dostępu (edytor produktu)", ok: !!product, manual: true },
    { key: "prawne", label: "Informacje prawne", manual: true },
    { key: "merytoryka", label: "Odbiór merytoryczny i recenzja bezpieczeństwa", manual: true },
    { key: "pilotaz", label: "Pilotaż", manual: true },
    { key: "test_zakupu", label: "Test zakupu i dostępu (konto +test)", manual: true },
    { key: "zgoda", label: "Zatwierdzenie publikacji przez właściciela", manual: true, ok: spec?.status === "opublikowany" },
  ];
}

const lessonOut = (l: any, prog: any, access: any, preview: boolean) => {
  const videos = lessonVideos(l);
  return {
    id: l.id, key: l.key || "", title: l.title, description: l.description || "", module: l.module || "", module_key: l.module_key || "",
    slides: l.slides || "", cards: l.cards || [],
    videos: videos.map((v: any) => ({ key: v.key, title: v.title || "", duration_s: Number(v.duration_s) || 0, has: !!(v.uri || v.url) })),
    has_video: videos.some((v: any) => v.uri || v.url), duration_min: l.duration_min || null,
    kind: l.media_kind === "audio" ? "audio" : "wideo", cover: l.media_kind === "audio" ? (l.cover || "") : "",
    buttons: courseLessonButtons(access, l.buttons, preview),
    position_s: prog?.position_s || 0, completed: !!prog?.completed, video_key: videos.find((v: any) => prog?.video_key && (v.key === prog.video_key || v.legacy_key === prog.video_key))?.key || "",
  };
};

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const sr = base44.asServiceRole.entities;

    // Program kursu na stronie produktu — bez logowania, tylko kurs opublikowany, bez adresów nagrań.
    if (body.action === "public_meta") {
      const pid = String(body.product_id || "");
      // Tylko produkt widoczny w Skarbcu (aktywny, nieukryty) — ukryty produkt nie ujawnia nawet podsumowania programu.
      const [vis] = await runSql(base44, `SELECT 1 AS ok FROM public.products WHERE id::text = ${escStr(pid)} AND active = TRUE AND COALESCE(status, 'dostępny') <> 'ukryty' LIMIT 1`, true).catch(() => []);
      if (!vis) return Response.json({ meta: null });
      const program = await readProgram(base44, pid);
      if (program.spec?.status !== "opublikowany") return Response.json({ meta: null });
      const { spec, lessons: allLessons } = projectProgram(pid, program);
      const lessons = allLessons.filter((l) => !l.archived && l.published === true);
      const total = lessons.reduce((s, l) => s + (Number(l.duration_s) || (Number(l.duration_min) || 0) * 60), 0);
      return Response.json({ meta: {
        modules: (spec.modules || []).length, lessons: lessons.length, total_min: Math.round(total / 60),
        workbook: spec.workbook ? { title: spec.workbook.title || "Zeszyt uczestnika", version: spec.workbook.version, cards: spec.workbook.cards.filter((c: any) => c.kind === "card").length } : null,
        materials: (spec.materials || []).filter((m: any) => m.file_uri).map((m: any) => ({ title: m.title, version: m.version || "" })),
      } });
    }

    const me = await base44.auth.me().catch(() => null);
    if (!me) return bad("Zaloguj się", 401);
    if (me.role === "zablokowane") return bad("To konto jest zablokowane.", 403);
    const email = String(me.email).toLowerCase();
    const admin = me.role === "admin";

    // ===================== PANEL (tylko administrator) =====================
    if (String(body.action || "").startsWith("admin_")) {
      if (!admin) return bad("Brak dostępu", 403);
      const pid = String(body.product_id || "");
      const product = await productOf(base44, pid);
      if (!product || !COURSE_TYPES.includes(product.product_type)) return bad("To nie jest produkt kursowy.", 404);

      if (body.action === "admin_state") {
        const program = await readProgram(base44, pid);
        const { spec, modules, lessons, rows } = projectProgram(pid, program);
        const visibleLessons = lessons.filter((l) => !l.archived && l.published === true);
        const attachedMaterials = (spec?.materials || []).map((m: any) => {
          const file = resolveCourseMaterial(m, visibleLessons);
          return { key: m.key, ...(file.linked ? { lesson: file.linked.lesson.title, file_name: file.file_name } : {}) };
        });
        const readinessSpec = spec && { ...spec, materials: spec.materials?.map((m: any) => resolveCourseMaterial(m, visibleLessons)) };
        return Response.json({
          product, spec, modules, attached_materials: attachedMaterials, supports_lesson_order: true, program_revision: program.revision, needs_reconcile: rows.length > 0 || program.lessons.some((l) => {
            const linked = lessons.find((p) => p.id === l.id);
            return linked?.module_id && linked.module_id !== l.module_id;
          }),
          lessons: lessons.map((l) => ({
            id: l.id, key: l.key || "", title: l.title, module: l.module || "", module_key: l.module_key || "", order: l.order || 0,
            published: l.published !== false, archived: !!l.archived, cards: l.cards || [],
            videos: lessonVideos(l).map((v: any) => ({ key: v.key, title: v.title || "", file: v.file || "", name: v.name || "", duration_s: Number(v.duration_s) || 0, has: !!(v.uri || v.url), source: v.uri ? "plik" : v.url ? "adres" : "" })),
          })),
          summary: spec ? summarize(readinessSpec, lessons.filter((l) => l.key && !l.archived)) : null,
          readiness: readiness(readinessSpec, lessons, product),
        });
      }

      if (body.action === "admin_lesson_order") {
        const program = await readProgram(base44, pid);
        if (body.program_revision !== program.revision) return bad("Program zmienił się. Sprawdź aktualną kolejność i spróbuj ponownie.", 409);
        const items = body.items;
        const live = program.lessons.filter((l) => !l.archived);
        if (!Array.isArray(items) || items.length !== live.length || items.length > 300) return bad("Lista lekcji jest niekompletna.");
        const existing = new Map(live.map((l) => [l.id, l]));
        const knownModules = new Map(program.modules.map((m) => [m.id, m]));
        const seen = new Set<string>();
        const patch = [];
        for (const [index, item] of items.entries()) {
          const id = String(item?.id || "");
          const moduleId = String(item?.module_id || "");
          const orig = existing.get(id);
          const mod = knownModules.get(moduleId);
          if (!orig || seen.has(id) || (moduleId && !mod)) return bad("Lekcja lub moduł nie należy do tego kursu.");
          seen.add(id);
          const order = index + 1;
          const linkChanged = id === body.moved_lesson_id && moduleId !== (orig.module_id || "");
          if (linkChanged || order !== Number(orig.order)) patch.push({ id, patch: { order, ...(linkChanged ? {
            module_id: moduleId, module: mod?.title || "", module_key: mod ? mod.key || `manual-module-${mod.id}` : "",
          } : {}) } });
        }
        const ok = await writeLessonOrder(base44, pid, program.revision, patch);
        return ok ? Response.json({ ok: true }) : bad("Program zmienił się. Sprawdź aktualną kolejność i spróbuj ponownie.", 409);
      }

      if (body.action === "admin_program_save") {
        const program = await readProgram(base44, pid);
        if (program.revision !== body.program_revision) return bad("Program zmienił się. Odśwież go i spróbuj ponownie.", 409);
        const projected = projectProgram(pid, program);
        const changed = projected.lessons.filter((l) => {
          const old = program.lessons.find((p) => p.id === l.id);
          return !l.archived && (l.module_id || "") !== (old.module_id || "");
        }).map(({ id, ...data }) => ({ id, is_new: false, data }));
        const spec = program.spec || {
          ...newCourseSpec(pid, product.name),
          status: program.lessons.some((l) => l.published === true && !l.archived) ? "opublikowany" : "szkic",
        };
        const { modules: _legacyModules, ...metadata } = spec;
        const result = await applyAtomic(base44, pid, changed, projected.rows,
          { ...metadata, hash: crypto.randomUUID() }, program.revision, program.spec?.hash || "", []);
        return result ? Response.json({ ok: true }) : bad("Program zmienił się. Odśwież go i spróbuj ponownie.", 409);
      }

      if (body.action === "admin_import_preview" || body.action === "admin_import_apply") {
        const n = normalizePackage(body.package);
        if (n.errors.length) return Response.json({ ok: false, errors: n.errors, warnings: n.warnings });
        const program = await readProgram(base44, pid);
        const { spec, lessons: existing } = program;
        if (spec?.imported_at && spec?.course?.key && n.pkg.course.key !== spec.course.key && !body.replace_key) {
          return Response.json({ ok: false, errors: [{ path: "course.key", msg: `Ten produkt ma kurs „${spec.course.key}”, a pakiet „${n.pkg.course.key}”. Sprawdź, czy to właściwy plik.` }], warnings: n.warnings });
        }
        const baseline = spec || (existing.some((l) => l.published === true && !l.archived) ? { status: "opublikowany" } : null);
        const plan = planImport(n.pkg, baseline, existing, pid, program.modules);
        if (plan.ambiguousLessons.length) return Response.json({ ok: false, errors: [{ path: "lessons", msg: `Nie można jednoznacznie powiązać lekcji: ${plan.ambiguousLessons.join(", ")}. Nadaj powtarzającym się lekcjom różne tytuły.` }], warnings: n.warnings });
        if (plan.invalidModules.length) return Response.json({ ok: false, errors: [{ path: "lessons", msg: `Nie można przypisać modułów: ${plan.invalidModules.join(", ")}. Sprawdź klucze w pliku i powtarzające się nazwy w edytorze.` }], warnings: n.warnings });
        const after = [...existing.filter((l) => !l.archived && !plan.rows.some((r) => r.id === l.id)), ...plan.rows.map((r) => r.data)]
          .filter((l) => !l.archived && !(body.archive_missing && plan.diff.archive.includes(l.key)));
        const summary = summarize({ ...plan.nextSpec, modules: plan.modules }, after);
        if (body.action === "admin_import_preview") {
          return Response.json({ ok: true, warnings: n.warnings, base_hash: program.revision, diff: plan.diff, missing_videos: plan.missingVideos,
            summary, legacy_lessons: existing.filter((l) => !l.archived && (!l.key || l.key.startsWith("manual-lesson-"))).length - plan.diff.linkedLegacy.length, workbook: !!n.pkg.workbook, lessons_in_package: !!n.pkg.lessons });
        }
        if (body.base_hash !== program.revision) return bad("Program zmienił się od podglądu. Sprawdź pakiet ponownie.", 409);
        plan.nextSpec.hash = crypto.randomUUID();
        const res = await applyAtomic(base44, pid, plan.rows, plan.moduleRows, plan.nextSpec, program.revision, spec?.hash || "", body.archive_missing ? plan.diff.archive : []);
        if (!res) return bad("Program zmienił się od podglądu. Sprawdź pakiet ponownie.", 409);
        return Response.json({ ok: true, result: { ...res, updated: plan.diff.changed.length }, summary, missing_videos: plan.missingVideos });
      }

      if (body.action === "admin_export") {
        const { spec, modules, lessons } = projectProgram(pid, await readProgram(base44, pid));
        return Response.json({ package: exportPackage(spec || { ...newCourseSpec(pid, product.name), modules }, lessons) });
      }

      if (body.action === "admin_videos_assign") {
        const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
        const { lessons } = projectProgram(pid, await readProgram(base44, pid));
        const byKey = new Map(lessons.filter((l) => !l.archived).map((l) => [l.key, l]));
        const touched = new Map<string, any>();
        const problems: string[] = [];
        for (const it of items) {
          const l = touched.get(String(it.lesson_key)) || byKey.get(String(it.lesson_key));
          if (!l) { problems.push(`Brak lekcji ${it.lesson_key}`); continue; }
          const vkey = String(it.video_key || "").trim();
          if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(vkey)) { problems.push(`Zły klucz nagrania: ${vkey}`); continue; }
          const uri = String(it.uri || "").trim();
          let url = String(it.url || "").trim();
          if (url) { try { const u = new URL(url); if (u.protocol !== "https:") throw 0; } catch { problems.push(`Adres nie https: ${url}`); continue; } }
          if (uri && (/:\/\//.test(uri) || uri.length > 400)) { problems.push(`Zły plik: ${uri}`); continue; }
          if (!uri && !url && !it.clear) { problems.push(`Brak pliku dla ${l.key}/${vkey}`); continue; }
          if (uri) url = "";
          const videos = lessonVideos(l).map((v: any) => ({ ...v }));
          const i = videos.findIndex((v: any) => v.key === vkey);
          const entry = { key: vkey, title: String(it.title ?? videos[i]?.title ?? "").slice(0, 300), file: videos[i]?.file || String(it.name || "").slice(0, 160),
            uri: it.clear ? "" : uri, url: it.clear ? "" : url, name: it.clear ? "" : String(it.name || "").slice(0, 160),
            duration_s: it.clear ? 0 : Math.max(0, Math.round(Number(it.duration_s) || 0)) };
          if (i >= 0) videos[i] = entry; else videos.push(entry);
          touched.set(l.key, { ...l, videos });
        }
        for (const l of touched.values()) await updateLessonData(base44, l.id, pid, { videos: l.videos, ...legacyFields(l.videos) });
        return Response.json({ ok: true, saved: touched.size, problems });
      }

      if (body.action === "admin_lesson_videos_order") {
        const { lessons } = projectProgram(pid, await readProgram(base44, pid));
        const l = lessons.find((x) => !x.archived && x.key === String(body.lesson_key || ""));
        if (!l) return bad("Brak lekcji", 404);
        const order = Array.isArray(body.order) ? body.order.map(String) : [];
        const cur = lessonVideos(l);
        const videos = [...order.map((k: string) => cur.find((v: any) => v.key === k)).filter(Boolean), ...cur.filter((v: any) => !order.includes(v.key))];
        await updateLessonData(base44, l.id, pid, { videos, ...legacyFields(videos) });
        return Response.json({ ok: true });
      }

      if (body.action === "admin_material_set") {
        const program = await readProgram(base44, pid);
        const spec = program.spec;
        if (!spec) return bad("Najpierw zapisz program kursu.", 404);
        const key = String(body.key || "");
        const mats = [...(spec.materials || [])];
        let i = mats.findIndex((m: any) => m.key === key);
        if (i < 0) {
          if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(key) || !String(body.title || "").trim()) return bad("Podaj klucz i tytuł materiału.");
          mats.push({ key, title: String(body.title).trim().slice(0, 300), version: String(body.version || "").slice(0, 40), kind: "pdf", file: "", description: "" });
          i = mats.length - 1;
        }
        const uri = String(body.file_uri || "");
        if (uri && /:\/\//.test(uri)) return bad("Nieprawidłowy plik.");
        mats[i] = { ...mats[i], file_uri: body.remove ? "" : uri || mats[i].file_uri, file_name: body.remove ? "" : String(body.file_name || mats[i].file_name || "").slice(0, 160),
          size: body.remove ? 0 : Math.max(0, Number(body.size) || mats[i].size || 0), ...(body.version != null ? { version: String(body.version).slice(0, 40) } : {}) };
        const result = await applyAtomic(base44, pid, [], [], { ...spec, materials: mats, hash: crypto.randomUUID() }, program.revision, spec.hash || "", []);
        if (!result) return bad("Program zmienił się. Odśwież go i spróbuj ponownie.", 409);
        return Response.json({ ok: true, materials: mats });
      }

      if (body.action === "admin_status_set") {
        const status = String(body.status || "");
        if (!STATUSES.includes(status)) return bad("Nieznany status.");
        const program = await readProgram(base44, pid);
        const spec = program.spec;
        if (!spec) return bad("Najpierw zapisz program kursu.", 404);
        const firstLegacyPublication = status === "opublikowany" && !spec.visibility_v2 && spec.status !== "opublikowany" && !!spec.imported_at;
        const toPublish = firstLegacyPublication
          ? program.lessons.filter((l) => l.key && !l.key.startsWith("manual-lesson-") && !l.archived && l.published !== true)
          : [];
        if (status === "opublikowany" && !toPublish.length && !program.lessons.some((l) => l.published === true && !l.archived)) {
          return bad("Oznacz co najmniej jedną lekcję jako widoczną dla uczestników.");
        }
        const { rows, modules } = projectProgram(pid, program);
        const { modules: _legacyModules, ...metadata } = spec;
        const publishIds = new Set(toPublish.map((l) => l.id));
        const lessonRows = program.lessons.filter((l) => publishIds.has(l.id)).map(({ id, ...data }) => ({
          id, is_new: false, data: { ...data, published: true },
        }));
        const result = await applyAtomic(base44, pid, lessonRows, rows,
          { ...metadata, modules: modules.map(({ key, title, description, order }) => ({ key, title, description, order })), status, hash: crypto.randomUUID(), visibility_v2: true }, program.revision, spec.hash || "", []);
        if (!result) return bad("Program zmienił się. Odśwież go i spróbuj ponownie.", 409);
        return Response.json({ ok: true, status });
      }
      return bad("Nieznana akcja");
    }

    // ===================== UCZESTNIK (dostęp sprawdzany na serwerze) =====================
    // Podgląd administratora: preview_product_id zamiast access_id, bez zapisu postępu.
    let pid = "";
    let access: any = null;
    const preview = !!body.preview_product_id;
    if (preview) {
      if (!admin) return bad("Brak dostępu", 403);
      const p = await productOf(base44, String(body.preview_product_id));
      if (!p || !COURSE_TYPES.includes(p.product_type)) return bad("To nie jest produkt kursowy.", 404);
      pid = p.id;
      access = { id: `podglad-${p.id}`, user_email: email, product_id: p.id, product_name: p.name, product_type: p.product_type, valid_until: null };
    } else {
      const a = await sr.Access.get(String(body.access_id || "")).catch(() => null);
      if (!a || a.user_email !== email || !isActive(a) || !COURSE_TYPES.includes(a.product_type)) return bad("Brak dostępu", 403);
      pid = a.product_id;
      access = a;
    }
    if (body.action === "material_pdf" && (preview || !hasCoursePurchase(access))) {
      return bad("Zeszyt wymaga zakupu M01 i aktywnego dostępu.", 403);
    }
    // Szkic, kurs gotowy do odbioru i archiwum są niewidoczne dla uczestników (także z dostępem) — tylko podgląd administratora.
    const program = ["outline", "workbook", "material", "material_pdf"].includes(body.action)
      ? projectProgram(pid, await readProgram(base44, pid))
      : null;
    const rawSpec = program ? program.spec : await readSpec(base44, pid);
    const spec = preview || rawSpec?.status === "opublikowany" ? rawSpec : null;
    if ((!spec || (!preview && spec.status !== "opublikowany")) && body.action !== "outline") return bad("Kurs nie jest dostępny.", 403);
    const visible = (l: any) => !l.archived && (preview || l.published === true);

    if (body.action === "outline") {
      if (!spec) return Response.json({ spec: null });
      const linked = linkCards(spec, program!.lessons.filter(visible));
      const lessons = linked.lessons;
      const prog = (preview ? [] : await sr.LessonProgress.filter({ user_email: email, product_id: pid }, "-updated_date", 300)) as any[];
      const byL = new Map(prog.map((p: any) => [p.lesson_id, p]));
      const last = prog[0]?.lesson_id || null;
      const downloads = (spec.materials || [])
        .map((m: any) => resolveCourseMaterial(m, lessons))
        .filter((m: any) => m.file_uri && canDownloadCourseFile(access, m.file_name || m.file || m.title, preview));
      const pdfs = downloads.filter((m: any) => m.kind === "pdf");
      const marked = pdfs.filter((m: any) => /(?:^|[-_])zeszyt(?:[-_]pdf)?$/i.test(m.key));
      const workbookPdf = marked.length === 1 ? marked[0] : linked.workbook && pdfs.length === 1 ? pdfs[0] : null;
      return Response.json({
        preview, product_id: pid, name: access.product_name, type: access.product_type, valid_until: access.valid_until || null, last_lesson_id: last,
        spec: {
          status: spec.status, course: spec.course, modules: spec.modules || [],
          materials: downloads.map((m: any) => ({ key: m.key, title: m.title, description: m.description || "", version: m.version || "", size: m.size || 0, file_name: m.file_name || "", ...(!preview && isM01Workbook(pid, m.file_name || m.file || m.title) ? { reader: true } : {}) })),
          workbook_pdf: workbookPdf ? { key: workbookPdf.key, lesson_id: workbookPdf.linked?.lesson.id || null } : null,
          workbook: linked.workbook ? { key: linked.workbook.key, version: linked.workbook.version, title: linked.workbook.title || "", cards: linked.workbook.cards.map((c: any) => ({ key: c.key, label: c.label, title: c.title, kind: c.kind, lessons: c.lessons || [] })) } : null,
        },
        lessons: lessons.map((l) => lessonOut(l, byL.get(l.id), access, preview)),
      });
    }

    if (body.action === "workbook") {
      if (!spec?.workbook) return bad("Ten kurs nie ma zeszytu.", 404);
      const linked = linkCards(spec, program!.lessons.filter(visible));
      const lessons = linked.lessons;
      // Uwagi redakcyjne (review) są wewnętrzne — uczestnik ich nie dostaje; widzi je tylko podgląd administratora.
      const wb = preview ? linked.workbook : { ...linked.workbook, cards: linked.workbook.cards.map(({ review: _r, ...c }: any) => c) };
      return Response.json({ workbook: wb, course: { title: spec.course?.title || access.product_name, version: spec.course?.contentVersion || "" },
        lessons: lessons.map((l) => ({ id: l.id, key: l.key, title: l.title, cards: l.cards || [] })) });
    }

    if (body.action === "material" || body.action === "material_pdf") {
      const workbookBytes = body.action === "material_pdf";
      const entries = spec?.materials || [];
      const visibleLessons = program!.lessons.filter(visible);
      const entry = entries.find((m: any) => workbookBytes
        ? m.kind === "pdf" && isM01Workbook(pid, m.file_name || m.file || m.title)
        : m.key === String(body.key || ""));
      const m = entry && resolveCourseMaterial(entry, visibleLessons);
      if (!m?.file_uri) return bad("Nie ma takiego materiału", 404);
      // PDF: osobista kopia ze znakiem wodnym (jak e-booki); inne formaty: pobranie sprawdzane na serwerze, bez znaku.
      return await courseFileResponse(base44, {
        access, lesson: m.linked?.lesson || { id: `mat:${m.key}`, title: m.title || "Materiał", product_id: pid },
        index: m.linked?.index ?? 0, uri: m.file_uri, name: m.file_name || m.file || m.title, expectedPdf: m.kind === "pdf", preview, workbookBytes,
        ip: clientIp(req), email,
      });
    }

    const lesson = await sr.CourseLesson.get(String(body.lesson_id || "")).catch(() => null);
    if (!lesson || lesson.product_id !== pid || !visible(lesson)) return bad("Nie ma takiej lekcji", 404);

    if (body.action === "file") {
      const index = Number(body.index);
      if (!Number.isInteger(index) || index < 0 || index >= 10) return bad("Nie ma takiego pliku", 404);
      const uri = buttonFile(lesson.buttons, index);
      if (!uri) return bad("Nie ma takiego pliku", 404);
      const button = lesson.buttons[index];
      return courseFileResponse(base44, { access, lesson, index, uri, name: button.file_name || button.label, preview, ip: clientIp(req), email });
    }

    if (body.action === "play") {
      const videos = lessonVideos(lesson);
      const v: any = videos.find((x: any) => x.key === String(body.video_key || "")) || videos[0];
      if (!v || (!v.uri && !v.url)) return bad("Nagranie jest przygotowywane", 404);
      let external = null;
      if (!v.uri) {
        const s = await libSettings(base44).catch(() => null);
        const server = normalizeServerVideo(v.url, s?.video_domains || []);
        const embed = server ? null : normalizeVideo(v.url);
        if (!server && !embed) return bad("Wideo tej lekcji jest chwilowo niedostępne.", 502);
        if (server) {
          const signed = await signServerVideo(base44, server).catch(() => null);
          if (!signed && new URL(server).pathname.startsWith("/v/")) return bad("Wideo tej lekcji jest chwilowo niedostępne.", 502);
          external = signed ? { url: signed.url, server: true, expires_in: signed.expires_in } : { url: server, server: true };
        } else external = { embed: embed.embed, provider: embed.provider };
      }
      const ip = clientIp(req);
      const blocked = await checkVideoAbuse(base44, email, ip);
      if (blocked) return bad(blocked, 429);
      const sid = String(body.session_id || "").slice(0, 64);
      const st = (await sr.ActiveStream.filter({ user_email: email }))[0];
      if (st) await sr.ActiveStream.update(st.id, { session_id: sid, lesson_id: lesson.id });
      else await sr.ActiveStream.create({ user_email: email, session_id: sid, lesson_id: lesson.id });
      await sr.PlaybackLog.create({ user_email: email, product_id: pid, lesson_id: lesson.id, lesson_title: `${lesson.title}${videos.length > 1 ? ` · ${v.key}` : ""}`,
        ip, user_agent: (req.headers.get("user-agent") || "").slice(0, 300) });
      const license = String(access.id).slice(-8).toUpperCase();
      if (external) return Response.json({ ...external, license, video_key: v.key });
      const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri: v.uri, expires_in: 3600 });
      return Response.json({ url: signed_url, expires_in: 3600, license, video_key: v.key });
    }

    if (body.action === "violation") {
      await sr.SecurityLog.create({ type: "znak_wodny", user_email: email, ip: clientIp(req), details: `Lekcja: ${lesson.title}` });
      return Response.json({ ok: true });
    }

    if (body.action === "progress") {
      const st = (await sr.ActiveStream.filter({ user_email: email }))[0];
      if (st && body.session_id && st.session_id !== body.session_id) return Response.json({ stopped: true });
      if (preview) return Response.json({ ok: true, preview: true });
      const vk = String(body.video_key || "").slice(0, 64);
      const data = {
        position_s: Math.max(0, Math.round(Number(body.position_s) || 0)),
        ...(vk ? { video_key: vk } : {}),
        ...(body.completed === true ? { completed: true } : body.completed === false ? { completed: false } : {}),
      };
      const ex = (await sr.LessonProgress.filter({ user_email: email, lesson_id: lesson.id }))[0];
      if (ex) await sr.LessonProgress.update(ex.id, data);
      else await sr.LessonProgress.create({ user_email: email, product_id: pid, lesson_id: lesson.id, ...data });
      return Response.json({ ok: true });
    }

    return bad("Nieznana akcja");
  } catch (error) {
    return Response.json({ error: "Nie udało się wykonać operacji kursu." }, { status: 500 });
  }
};

// === Supabase Edge (jak pozostałe funkcje) ===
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