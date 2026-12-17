// EXLIVE (17.12.2026): wybrane w poczekalni urządzenia (kamera, mikrofon, głośniki) — tylko w tej przeglądarce.
// Silnik pokoju używa ich jako „ideal”, więc gdy urządzenia już nie ma, przeglądarka bierze domyślne.
const KEY = "exm_media_prefs";

export function getMediaPrefs() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}

export function setMediaPrefs(patch) {
  const next = { ...getMediaPrefs(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* bez zapamiętania */ }
  return next;
}

export function videoConstraint(base = {}) {
  const { cam } = getMediaPrefs();
  return cam ? { ...base, deviceId: { ideal: cam } } : { facingMode: "user", ...base };
}

export function audioConstraint(base = {}) {
  const { mic } = getMediaPrefs();
  return mic ? { ...base, deviceId: { ideal: mic } } : base;
}

// Głośniki: tylko przeglądarki z setSinkId (Chrome, Edge). Bez wyboru — domyślne wyjście.
export const canPickSpeaker = () => typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

export function applySpeaker(root) {
  const { spk } = getMediaPrefs();
  if (!spk || !canPickSpeaker() || !root) return;
  root.querySelectorAll("video, audio").forEach((el) => {
    if (el.sinkId !== spk) el.setSinkId(spk).catch(() => {});
  });
}
