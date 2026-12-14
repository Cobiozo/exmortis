// Kolejność kursu: jedna lista lekcji dla panelu i dla spisu klienta.
// Moduły w swojej kolejności, w każdym module lekcje wg „order”, na końcu lekcje bez modułu.
// „order” jest globalne (1…n), więc spis uczestnika (sortowanie po order) pokazuje dokładnie tę kolejność.

export const NONE = "__none__";

export const norm = (s) => String(s || "").trim().toLowerCase();

export function moduleKey(lesson, modules) {
  const ids = new Set(modules.map((m) => m.id));
  if (lesson.module_id && ids.has(lesson.module_id)) return lesson.module_id;
  const byName = modules.find((m) => norm(m.title) === norm(lesson.module));
  return byName ? byName.id : "";
}

const byOrder = (a, b) =>
  (Number(a.order) || 0) - (Number(b.order) || 0) ||
  String(a.created_date || "").localeCompare(String(b.created_date || ""));

export function sortedModules(modules) {
  return [...modules].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || byOrder(a, b));
}

// Pełna lista lekcji w kolejności kursu.
export function flatLessons(modules, lessons) {
  const mods = sortedModules(modules);
  const out = [];
  for (const m of mods) {
    out.push(...lessons.filter((l) => moduleKey(l, modules) === m.id).sort(byOrder));
  }
  out.push(...lessons.filter((l) => !moduleKey(l, modules)).sort(byOrder));
  return out;
}