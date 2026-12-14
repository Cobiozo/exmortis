import React, { useCallback, useEffect, useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { DragDropContext } from "@hello-pangea/dnd";
import { base44 } from "@/api/base44Client";
import { kit } from "@/lib/kurs";
import ModuleSection from "./ModuleSection";
import { SkeletonList } from "@/components/admin/ui/kit";
import { NONE, flatLessons, moduleKey, moveLessonByDrop, norm, sortedModules } from "./courseOrder";

const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";

// Kurs / wideo produktu: moduły tworzone raz, lekcje przypisane do modułu po ID,
// kolejność w module (przeciąganie i przyciski góra/dół) zapisywana trwale w polu „order”.
export default function LessonsManager({ productId, revision = 0, onChange, sharedProgram = false, reorderRevision = "" }) {
  const pid = String(productId);
  const [modules, setModules] = useState(null);
  const [lessons, setLessons] = useState(null);
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [closed, setClosed] = useState(() => new Set());
  const [domains, setDomains] = useState(null);
  const [domErr, setDomErr] = useState("");

  const fetchAll = useCallback(async () => {
    const [moduleResult, lessonResult] = await Promise.all([
      base44.entities.CourseModule.filter({ product_id: pid }, { sort: "order", limit: 100 }),
      base44.entities.CourseLesson.filter({ product_id: pid }, { sort: "order", limit: 300 }),
    ]);
    const mods = Array.isArray(moduleResult) ? moduleResult : moduleResult.items || [];
    const ls = (Array.isArray(lessonResult) ? lessonResult : lessonResult.items || []).filter((l) => !l.archived);
    return { mods, ls: sharedProgram ? ls.map((l) => ({ ...l, module_id: moduleKey(l, mods) })) : ls };
  }, [pid, sharedProgram]);

  // Migracja zgodna wstecz: dotychczasowe nazwy modułów stają się rekordami CourseModule,
  // lekcje dostają module_id (relacja po ID), a „order” jest numerowane bez duplikatów.
  const prepare = useCallback(async () => {
    let { mods, ls } = await fetchAll();
    if (sharedProgram) return { mods, ls };
    const known = new Set(mods.map((m) => norm(m.title)));
    const missing = [];
    for (const l of ls) {
      const name = String(l.module || "").trim();
      if (l.module_id || !name) continue;
      const k = norm(name);
      if (known.has(k)) continue;
      known.add(k);
      missing.push({ product_id: pid, title: name, order: mods.length + missing.length + 1 });
    }
    if (missing.length) {
      const created = await base44.entities.CourseModule.bulkCreate(missing);
      mods = [...mods, ...(Array.isArray(created) ? created : created?.items || [])];
    }
    const byName = new Map(mods.map((m) => [norm(m.title), m]));
    const fix = [];
    for (const l of ls) {
      const name = String(l.module || "").trim();
      if (l.module_id || !name) continue;
      const m = byName.get(norm(name));
      if (m) fix.push({ id: l.id, module_id: m.id, module: m.title });
    }
    if (fix.length) {
      await base44.entities.CourseLesson.bulkUpdate(fix);
      const byId = new Map(fix.map((x) => [x.id, x]));
      ls = ls.map((l) => (byId.has(l.id) ? { ...l, ...byId.get(l.id) } : l));
    }
    const flat = flatLessons(mods, ls);
    const changed = flat
      .map((l, i) => ({ id: l.id, order: i + 1 }))
      .filter((x, i) => Number(flat[i].order) !== x.order);
    if (changed.length) {
      await base44.entities.CourseLesson.bulkUpdate(changed);
      const byId = new Map(changed.map((x) => [x.id, x.order]));
      ls = ls.map((l) => (byId.has(l.id) ? { ...l, order: byId.get(l.id) } : l));
    }
    return { mods, ls };
  }, [fetchAll, pid, sharedProgram]);

  useEffect(() => {
    let alive = true;
    prepare()
      .then(({ mods, ls }) => { if (alive) { setModules(mods); setLessons(ls); } })
      .catch(() => { if (alive) { setModules([]); setLessons([]); setMsg("Nie udało się wczytać modułów kursu."); } });
    return () => { alive = false; };
  }, [prepare, revision]);

  // Komunikat z serwera zamiast cichego niepowodzenia — panel nigdy nie udaje, że zapis się udał.
  const fail = (e) => setMsg(String(e?.response?.data?.error || e?.message || "Nie udało się zapisać zmian. Spróbuj ponownie."));

  // Odczyt po zapisie + dopełnienie numeracji: „order” zawsze 1…n w kolejności modułów,
  // więc spis uczestnika (sortowanie po order) pokazuje te same moduły i lekcje.
  const refresh = async () => {
    try {
      const { mods, ls } = await fetchAll();
      if (sharedProgram) {
        setModules(mods); setLessons(ls);
        await onChange?.();
        return;
      }
      const flat = flatLessons(mods, ls);
      const changed = flat
        .map((l, i) => ({ id: l.id, order: i + 1 }))
        .filter((x, i) => Number(flat[i].order) !== x.order);
      if (changed.length) {
        await base44.entities.CourseLesson.bulkUpdate(changed);
        const byId = new Map(changed.map((x) => [x.id, x.order]));
        setModules(mods);
        setLessons(ls.map((l) => (byId.has(l.id) ? { ...l, order: byId.get(l.id) } : l)));
      } else {
        setModules(mods); setLessons(ls);
      }
    } catch (e) { fail(e); }
  };

  // Zaufane domeny wideo (te same co w bibliotece) — do sprawdzenia adresów z własnego serwera.
  useEffect(() => {
    base44.functions.invoke("libraryAdmin", { action: "settings" })
      .then((r) => setDomains(r.data?.settings?.video_domains || [])).catch(() => setDomains(null));
  }, []);
  const addDomain = async (host) => {
    setDomErr("");
    try {
      const r = await base44.functions.invoke("libraryAdmin", { action: "add_video_domain", domain: host });
      setDomains(r.data.video_domains || []);
    } catch (e) { setDomErr(e?.response?.data?.error || "Nie udało się dodać domeny."); }
  };

  // Zapis kolejności: pełna lista (modułami) → „order” 1…n, zapisywane tylko zmienione lekcje.
  const applyOrder = async (ordered, movedId = "") => {
    if (busy) return;
    setBusy("order"); setMsg("");
    const payload = ordered.map((l, i) => ({ id: l.id, order: i + 1 }));
    const changed = payload.filter((p, i) => Number(ordered[i].order) !== p.order);
    setLessons(ordered.map((l, i) => ({ ...l, order: i + 1 })));
    try {
      if (reorderRevision) {
        const items = ordered.map((l) => ({ id: l.id, module_id: l.module_id || "" }));
        await kit("admin_lesson_order", { product_id: pid, program_revision: reorderRevision, moved_lesson_id: movedId, items });
      } else if (changed.length) await base44.entities.CourseLesson.bulkUpdate(changed);
      setMsg("Zapisano kolejność lekcji.");
    } catch (e) { fail(e); }
    finally { await refresh(); setBusy(""); }
  };

  const move = async (moduleId, lessonId, delta) => {
    const flat = flatLessons(modules, lessons);
    const idx = flat.map((l, i) => ({ l, i })).filter((x) => moduleKey(x.l, modules) === moduleId).map((x) => x.i);
    const pos = idx.findIndex((i) => flat[i].id === lessonId);
    const target = pos + delta;
    if (pos < 0 || target < 0 || target >= idx.length) return;
    const next = [...flat];
    [next[idx[pos]], next[idx[target]]] = [next[idx[target]], next[idx[pos]]];
    await applyOrder(next);
  };

  const onDragEnd = async ({ source, destination }) => {
    const move = moveLessonByDrop(modules, lessons, source, destination, !!reorderRevision);
    if (move) await applyOrder(move.ordered, move.movedId);
  };

  const addLesson = async (moduleId) => {
    setBusy(moduleId || NONE);
    try {
      const m = modules.find((x) => x.id === moduleId);
      const maxOrder = lessons.reduce((s, l) => Math.max(s, Number(l.order) || 0), 0);
      const created = await base44.entities.CourseLesson.create({
        product_id: pid, title: "Nowa lekcja", module_id: m?.id || "", module: m?.title || "",
        ...(sharedProgram ? { module_key: m ? (m.key || `manual-module-${m.id}`) : "", key: `manual-lesson-${crypto.randomUUID()}` } : {}),
        order: maxOrder + 1, published: false,
      });
      // Nowa lekcja od razu na liście (bez czekania na odczyt kopii), potem odświeżenie z serwera.
      if (created?.id) setLessons((ls) => [...(ls || []), created]);
      // Nowa lekcja ląduje na końcu modułu — otwieramy moduł, żeby od razu wpisać tytuł.
      setClosed((s) => { const n = new Set(s); n.delete(moduleId || NONE); return n; });
      if (created?.id) setEditingId(created.id);
      await refresh();
    } catch (e) { fail(e); } finally { setBusy(""); }
  };

  const addModule = async () => {
    const title = newTitle.trim();
    if (!title || busy) return;
    if (modules.some((m) => norm(m.title) === norm(title))) { setMsg("Moduł o tej nazwie już jest na liście."); return; }
    setBusy("mod"); setMsg("");
    try {
      const created = await base44.entities.CourseModule.create({ product_id: pid, title, order: modules.length + 1 });
      setNewTitle("");
      // Nowy moduł pojawia się natychmiast i zostaje po odświeżeniu — zapis jest już przyjęty przez serwer.
      if (created?.id) setModules((ms) => [...(ms || []), created]);
      await refresh();
    } catch (e) { fail(e); } finally { setBusy(""); }
  };

  const renameModule = async (id, value) => {
    const title = value.trim();
    if (!title || modules.some((m) => m.id !== id && norm(m.title) === norm(title))) {
      setMsg("Wpisz nazwę, która nie jest jeszcze używana w tym kursie.");
      return false;
    }
    setBusy("mod"); setMsg("");
    try {
      await base44.entities.CourseModule.update(id, { title });
      await refresh();
      return true;
    } catch (e) { fail(e); return false; } finally { setBusy(""); }
  };

  const moveModule = async (id, distance) => {
    const ordered = sortedModules(modules);
    const from = ordered.findIndex((m) => m.id === id);
    const to = from + distance;
    if (busy || from < 0 || !ordered[to]) return;
    [ordered[from], ordered[to]] = [ordered[to], ordered[from]];
    setBusy("mod"); setMsg("");
    try {
      const updates = ordered.map((m, i) => ({ id: m.id, order: i + 1 })).filter((u, i) => u.order !== ordered[i].order);
      if (updates.length) await base44.entities.CourseModule.bulkUpdate(updates);
      await refresh();
    } catch (e) { fail(e); } finally { setBusy(""); }
  };

  const toggle = (id) => setClosed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (!modules || !lessons) return <div className="mb-10"><SkeletonList rows={3} /></div>;

  const mods = sortedModules(modules);
  const flat = flatLessons(modules, lessons); // jedna kolejność dla panelu i dla spisu klienta
  const orphan = flat.filter((l) => !moduleKey(l, modules));
  const shown = lessons.filter((l) => l.published).length;

  return (
    <div className="mb-10 space-y-4">
      <p className="technical text-[10px] gold-text">MODUŁY I LEKCJE · WIDOCZNE {shown} / {lessons.length}</p>
      <p className="text-xs text-foreground/50 leading-relaxed">
        Zmień kolejność lekcji przeciąganiem lub strzałkami. {reorderRevision && "Aby przenieść lekcję, przeciągnij ją do otwartego modułu albo wybierz moduł w edycji lekcji."}
      </p>

      <div className="flex flex-wrap gap-2">
        <input className={`${inp} flex-1 min-w-[220px]`} value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addModule(); } }} placeholder="Nazwa nowego modułu, np. Fundament" aria-label="Nazwa nowego modułu" />
        <button type="button" onClick={addModule} disabled={busy === "mod" || !newTitle.trim()} className="btn-ghost !px-4 !py-2 text-[10px]">
          {busy === "mod" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} DODAJ MODUŁ
        </button>
      </div>
      {msg && <p className="text-xs gold-text" role="status">{msg}</p>}
      {domErr && <p className="text-xs text-[#E8C547]">{domErr}</p>}

      {mods.length === 0 && orphan.length === 0 && (
        <p className="text-sm text-foreground/50">Brak modułów. Dodaj pierwszy moduł, a potem lekcję w nim.</p>
      )}

      <DragDropContext onDragEnd={onDragEnd}>
        <div className="space-y-3">
          {mods.map((m, i) => (
            <ModuleSection
              key={m.id}
              module={m}
              moduleId={m.id}
              onRename={sharedProgram ? (title) => renameModule(m.id, title) : undefined}
              onModuleUp={sharedProgram && i > 0 ? () => moveModule(m.id, -1) : undefined}
              onModuleDown={sharedProgram && i < mods.length - 1 ? () => moveModule(m.id, 1) : undefined}
              moduleBusy={busy === "mod"}
              lessons={flat.filter((l) => moduleKey(l, modules) === m.id)}
              closed={closed.has(m.id)}
              onToggle={() => toggle(m.id)}
              onEdit={setEditingId}
              editingId={editingId}
              onMove={(lessonId, d) => move(m.id, lessonId, d)}
              onAdd={() => addLesson(m.id)}
              busy={busy === m.id}
              modules={modules}
              domains={domains}
              onAddDomain={addDomain}
              onChange={refresh}
              preserveProgress={sharedProgram}
              orderBusy={busy === "order"}
            />
          ))}
          {(orphan.length > 0 || mods.length === 0) && (
            <ModuleSection
              module={null}
              moduleId=""
              lessons={orphan}
              closed={closed.has(NONE)}
              onToggle={() => toggle(NONE)}
              onEdit={setEditingId}
              editingId={editingId}
              onMove={(lessonId, d) => move("", lessonId, d)}
              onAdd={() => addLesson("")}
              busy={busy === NONE}
              modules={modules}
              domains={domains}
              onAddDomain={addDomain}
              onChange={refresh}
              preserveProgress={sharedProgram}
              orderBusy={busy === "order"}
            />
          )}
        </div>
      </DragDropContext>
    </div>
  );
}