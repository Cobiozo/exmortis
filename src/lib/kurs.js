import { base44 } from "@/api/base44Client";

// Kursy online (10.12.2026) — wywołania funkcji courseKit i pomocnicze funkcje panelu.
export const kit = (action, payload = {}) => base44.functions.invoke("courseKit", { action, ...payload }).then((r) => r.data);
export const errText = (e, fallback = "Nie udało się. Spróbuj ponownie.") => e?.response?.data?.error || e?.data?.error || fallback;

const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
export { plural };

export const fmtDuration = (s) => {
  const t = Math.round(Number(s) || 0);
  if (!t) return "";
  const h = Math.floor(t / 3600), m = Math.round((t % 3600) / 60);
  return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
};
export const fmtSize = (b) => (b ? (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} kB`) : "");

// Dopasowanie nagrania po nazwie pliku:
// 1) dokładnie nazwa pliku z pakietu (videos[].file),
// 2) nazwa bez rozszerzenia = klucz nagrania (np. M01-L03-V02),
// 3) <KLUCZ LEKCJI>.mp4 → pierwsze nagranie lekcji; <KLUCZ LEKCJI>-V02.mp4 → drugie nagranie lekcji.
// Niejednoznaczne lub bez pary → null (administrator przypisuje ręcznie).
export function matchVideo(fileName, lessons) {
  const name = String(fileName || "").split("/").pop().split("?")[0];
  const base = name.replace(/\.[A-Za-z0-9]{2,4}$/, "");
  const norm = (s) => String(s || "").toLowerCase();
  const hits = [];
  for (const l of lessons) for (const v of l.videos || []) {
    if (v.file && norm(v.file) === norm(name)) hits.push({ lesson_key: l.key, video_key: v.key, how: "nazwa pliku z pakietu" });
  }
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return null;
  for (const l of lessons) for (const v of l.videos || []) if (norm(v.key) === norm(base)) hits.push({ lesson_key: l.key, video_key: v.key, how: "klucz nagrania" });
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return null;
  const m = base.match(/^(.*?)(?:[-_ ]v(\d{1,2}))?$/i);
  const lk = m?.[1] || base;
  const idx = m?.[2] ? Number(m[2]) - 1 : 0;
  const cand = lessons.filter((l) => l.key && norm(l.key) === norm(lk));
  if (cand.length !== 1) return null;
  const l = cand[0];
  const v = (l.videos || [])[idx];
  const key = v?.key || `${l.key}-V${String(idx + 1).padStart(2, "0")}`;
  return { lesson_key: l.key, video_key: key, how: v ? "klucz lekcji" : "klucz lekcji — nowe nagranie" };
}

// Rzeczywisty czas nagrania z pliku (metadane w przeglądarce, bez wysyłania pliku).
export function readDuration(file) {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const v = document.createElement("video");
      v.preload = "metadata";
      const done = (d) => { URL.revokeObjectURL(url); resolve(Number.isFinite(d) && d > 0 ? Math.round(d) : 0); };
      v.onloadedmetadata = () => done(v.duration);
      v.onerror = () => done(0);
      setTimeout(() => done(0), 15000);
      v.src = url;
    } catch { resolve(0); }
  });
}

export const VIDEO_EXT = /\.(mp4|m4v|webm|mov)$/i;
export const MAX_VIDEO_MB = 500;

// Pobranie pliku JSON w przeglądarce (eksport pakietu, przykłady).
export function downloadJson(obj, name) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
