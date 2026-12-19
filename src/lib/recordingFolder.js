// Folder nagrań EXLIVE (19.12.2026): prowadzący wybiera raz folder na dysku (Chrome/Edge na komputerze),
// a nagrania zapisują się do niego na bieżąco — w przeglądarce nic się nie gromadzi.
// Wybór (uchwyt folderu) zostaje na tym komputerze w IndexedDB. Przeglądarka może przy kolejnym nagraniu
// poprosić o potwierdzenie dostępu jednym kliknięciem — tego nie da się wyłączyć (zasady bezpieczeństwa).
// Bez wybranego folderu nagranie pobiera się w częściach do zwykłych Pobranych (useCleanRecording).
const DB = "exmortis-exlive";
const STORE = "settings";
const KEY = "rec-folder";

export const SUGGESTED_FOLDER = "exmortis-nagrania";
export const canPickFolder = () => typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";

const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

export const getFolder = () => run("readonly", (s) => s.get(KEY)).catch(() => null);
export const clearFolder = () => run("readwrite", (s) => s.delete(KEY)).catch(() => null);

// Okno wyboru folderu (zaczyna w Pobranych). Zwraca uchwyt albo null, gdy prowadzący zamknął okno.
export async function pickFolder() {
  if (!canPickFolder()) throw new Error("Wybór folderu działa w Chrome i Edge na komputerze.");
  try {
    const handle = await window.showDirectoryPicker({ id: "exmortis-nagrania", mode: "readwrite", startIn: "downloads" });
    await run("readwrite", (s) => s.put(handle, KEY));
    return handle;
  } catch (e) {
    if (e?.name === "AbortError") return null;
    throw e;
  }
}

// Dostęp do zapisu: sprawdzenie, a w razie potrzeby prośba (wymaga kliknięcia — wołać z obsługi przycisku).
export async function ensureWrite(handle) {
  if (!handle?.queryPermission) return false;
  const opts = { mode: "readwrite" };
  if ((await handle.queryPermission(opts)) === "granted") return true;
  try { return (await handle.requestPermission(opts)) === "granted"; } catch { return false; }
}
