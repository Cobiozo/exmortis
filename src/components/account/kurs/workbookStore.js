// Prywatny zeszyt uczestnika (10.12.2026).
// Odpowiedzi NIGDY nie opuszczają przeglądarki: brak wywołań sieciowych, analityki i logów z treścią.
// Tryby: „bez zapisywania” (tylko pamięć karty przeglądarki) albo „zapis na tym urządzeniu” (localStorage),
// włączany świadomie. Klucze rozdzielają konto, kurs, zeszyt i jego wersję — po zmianie konta nie widać cudzych odpowiedzi.

const PREFIX = "exm_zeszyt:v1";
const CFG = "exm_zeszyt_cfg:v1";
const memory = new Map(); // tryb bez zapisywania: znika po zamknięciu karty przeglądarki

const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };
export const dataKey = (uid, pid, wbKey, version) => `${PREFIX}:${uid}:${pid}:${wbKey}:${version}`;
const cfgKey = (uid, pid) => `${CFG}:${uid}:${pid}`;

// Skrót treści pytania: odpowiedź przechodzi do nowej wersji zeszytu tylko przy niezmienionym pytaniu.
export function promptHash(s) {
  let h = 5381;
  const t = String(s || "");
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Odcisk znaczenia ćwiczenia: odpowiedź przechodzi do nowej wersji zeszytu tylko wtedy, gdy nie zmieniły się
// rodzaj pytania, jego treść, instrukcja (hint), opcje wyboru ani scena karty. Każda z tych zmian może zmienić
// sens odpowiedzi — wtedy odpowiedź zostaje przy starej wersji i nie jest przenoszona.
export function meaningHash(card, item) {
  const scenes = [card?.scene?.text || "", ...((card?.items || []).filter((i) => i.type === "scene").map((i) => i.text || ""))];
  return promptHash(JSON.stringify([
    item?.type || "", item?.prompt || "", item?.hint || "",
    (item?.options || []).map((o) => [o.key, o.text || ""]), item?.allowOwn ? 1 : 0, scenes,
  ]));
}

export function readCfg(uid, pid) {
  return safe(() => JSON.parse(localStorage.getItem(cfgKey(uid, pid)) || "null"), null) || { mode: "memory", wipeOnLogout: false };
}
export function writeCfg(uid, pid, cfg) {
  return safe(() => { localStorage.setItem(cfgKey(uid, pid), JSON.stringify({ mode: cfg.mode, wipeOnLogout: !!cfg.wipeOnLogout })); return true; }, false);
}
export const storageAvailable = () => safe(() => { const k = "exm_zeszyt_test"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; }, false);

export function load(uid, pid, wbKey, version, mode) {
  const k = dataKey(uid, pid, wbKey, version);
  if (mode === "local") {
    const v = safe(() => JSON.parse(localStorage.getItem(k) || "null"), null);
    if (v?.answers) return v;
  }
  return memory.get(k) || { answers: {}, saved_at: null };
}

export function save(uid, pid, wbKey, version, mode, state) {
  const k = dataKey(uid, pid, wbKey, version);
  const v = { answers: state.answers || {}, saved_at: new Date().toISOString() };
  memory.set(k, v);
  if (mode === "local") return safe(() => { localStorage.setItem(k, JSON.stringify(v)); return true; }, false);
  return true;
}

// Przejście z pamięci na zapis lokalny i odwrotnie (przy wyłączeniu zapis z urządzenia jest usuwany).
export function switchMode(uid, pid, wbKey, version, from, to, state) {
  const k = dataKey(uid, pid, wbKey, version);
  if (to === "local") return save(uid, pid, wbKey, version, "local", state);
  if (from === "local" && to === "memory") { memory.set(k, state); safe(() => localStorage.removeItem(k), null); }
  return true;
}

// Odpowiedzi z innych wersji tego samego zeszytu (na tym urządzeniu).
export function otherVersions(uid, pid, wbKey, version) {
  const base = `${PREFIX}:${uid}:${pid}:${wbKey}:`;
  return safe(() => Object.keys(localStorage).filter((k) => k.startsWith(base) && k !== base + version)
    .map((k) => ({ version: k.slice(base.length), data: JSON.parse(localStorage.getItem(k) || "null") }))
    .filter((x) => x.data?.answers && Object.keys(x.data.answers).length), []);
}

// Trwałe usunięcie wszystkich odpowiedzi tego kursu z tego urządzenia (wszystkie wersje) i z pamięci.
export function wipeCourse(uid, pid) {
  const base = `${PREFIX}:${uid}:${pid}:`;
  for (const k of [...memory.keys()]) if (k.startsWith(base)) memory.delete(k);
  safe(() => Object.keys(localStorage).filter((k) => k.startsWith(base)).forEach((k) => localStorage.removeItem(k)), null);
}

// Przy wylogowaniu: usuń zeszyty kursów, w których uczestnik zaznaczył „Usuwaj przy wylogowaniu”, i wyczyść pamięć.
export function wipeOnLogout(uid) {
  memory.clear();
  safe(() => {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(`${CFG}:`)) continue;
      const cfg = JSON.parse(localStorage.getItem(k) || "null");
      if (!cfg?.wipeOnLogout) continue;
      const [, , owner, pid] = k.split(":");
      if (uid && owner === String(uid)) wipeCourse(owner, pid);
    }
  }, null);
}

export const isInput = (t) => ["shortText", "longText", "singleChoice", "multiChoice", "checklist"].includes(t);
export const answered = (v) => {
  if (v == null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return !!(v.choice || (v.own && v.own.trim()) || (v.why && v.why.trim()));
};
