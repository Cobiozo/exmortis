// A person's own background picture stays on the device (IndexedDB), per account; it is never uploaded.
const DB = "eqapp-camera-background";
const STORE = "images";

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const run = async <T,>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
};

const keyOf = (userKey: string) => `own:${userKey || "guest"}`;

export const readOwnImage = (userKey: string) => run<Blob | undefined>("readonly", (s) => s.get(keyOf(userKey))).catch(() => undefined);
export const removeOwnImage = (userKey: string) => run("readwrite", (s) => s.delete(keyOf(userKey))).catch(() => undefined);

/** Shrinks the picture to the size actually used (at most 1280 wide) and keeps it on this device. */
export async function saveOwnImage(userKey: string, file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", 0.85));
  await run("readwrite", (s) => s.put(blob, keyOf(userKey)));
  return blob;
}
