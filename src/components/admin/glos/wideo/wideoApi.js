import { base44 } from "@/api/base44Client";

// Głos → Wideo w panelu (6.12.2026): wszystkie operacje przez funkcję glosWideo (rola admin sprawdzana na serwerze).
export const wideo = async (action, payload = {}) => {
  try {
    return (await base44.functions.invoke("glosWideo", { action, ...payload })).data;
  } catch (e) {
    throw new Error(e?.response?.data?.error || "Nie udało się połączyć z serwerem. Spróbuj ponownie.");
  }
};

export const STATUS = { szkic: "Szkic", opublikowane: "Opublikowane", ukryte: "Ukryte" };
export const inp = "w-full bg-transparent border hairline px-3 py-2 text-sm";
export const lbl = "block text-xs text-foreground/60 space-y-1.5";
export const MAX_MB = 500;

export const durText = (s) => {
  s = Math.round(Number(s) || 0);
  if (!s) return "";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} godz. ${m} min` : `${Math.max(1, m)} min`;
};

// Czas w polu datetime-local (przeglądarka w Polsce) ↔ ISO.
export const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const isScheduled = (w) => w.status === "opublikowane" && w.publikacja_od && new Date(w.publikacja_od) > new Date();
