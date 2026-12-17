// EXLIVE v2 (17.12.2026): wspólne elementy pokoju — układ i funkcje jak w pokoju spotkań noweeqq,
// kolorystyka Exmortis (czerń #0C0C0D, złoto #C9A24A / #E6C57C, kość słoniowa #F5EFE1).

export const ui = {
  // Okrągły przycisk paska sterowania z podpisem pod ikoną (jak VideoControls w noweeqq).
  round: "group flex flex-col items-center gap-1 min-w-[3.25rem] text-[11px] text-[#F5EFE1]/80 disabled:opacity-40",
  disc: "grid place-content-center w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-white/15 bg-[#1d1b19] text-[#F5EFE1] transition group-hover:border-[#C9A24A] group-focus-visible:ring-2 group-focus-visible:ring-[#C9A24A]",
  discOn: "grid place-content-center w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-[#C9A24A] bg-[#C9A24A] text-[#0C0C0D] transition",
  discOff: "grid place-content-center w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-red-800 bg-red-950 text-red-200 transition",
  discDanger: "grid place-content-center w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-red-700 bg-red-700 text-white transition group-hover:bg-red-600",
  // Zwykłe przyciski (panel boczny, formularze).
  control: "inline-flex items-center gap-2 justify-center min-h-10 rounded-md border border-white/15 bg-[#1a1a1b] px-3 py-2 text-sm text-[#F5EFE1] hover:border-[#C9A24A] disabled:opacity-40",
  primary: "inline-flex items-center gap-2 justify-center min-h-10 rounded-md border border-[#C9A24A] bg-[#C9A24A]/10 px-3 py-2 text-sm text-[#E6C57C] hover:bg-[#C9A24A]/20 disabled:opacity-40",
  danger: "inline-flex items-center gap-2 justify-center min-h-10 rounded-md border border-red-800 bg-[#1a1a1b] px-3 py-2 text-sm text-red-300 hover:border-red-600 disabled:opacity-40",
  small: "inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-xs text-[#F5EFE1]/85 hover:border-[#C9A24A] disabled:opacity-40",
  input: "w-full rounded-md border border-white/20 bg-black p-2 text-sm text-[#F5EFE1] placeholder:text-white/40 focus:border-[#C9A24A] focus:outline-none",
  panel: "rounded-xl border border-white/10 bg-[#121212]",
};

export const REACTIONS = ["👏", "❤️", "🔥", "🎉", "👍", "😮", "🙏"];
export const isReaction = (v) => typeof v === "string" && REACTIONS.includes(v);

export const initials = (name) =>
  String(name || "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "?";

export const hhmm = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
};

// Zgłoszone ręce na górze listy, bez zmiany kolejności w obu grupach (raisedHandsFirst z noweeqq).
export const raisedHandsFirst = (people) => [
  ...people.filter((p) => p.hand_raised === true),
  ...people.filter((p) => p.hand_raised !== true),
];

// Identyfikator filmu z linku YouTube (watch, youtu.be, shorts, embed, live).
export function ytId(link) {
  const text = String(link || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  let url;
  try { url = new URL(text); } catch { return null; }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  let id = null;
  if (host === "youtu.be") id = url.pathname.slice(1);
  else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
    id = url.searchParams.get("v") || url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/)?.[1] || null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

// Co odtwarzacz uczestnika musi zrobić, żeby iść za prowadzącym: skok, gdy rozjazd > 2 s, i start/stop jak u prowadzącego.
export function ytFollow(host, local, now) {
  const target = Number(host.t || 0) + (host.playing ? Math.max(0, (now - Number(host.at || now)) / 1000) : 0);
  const step = {};
  if (Math.abs(local.currentTime - target) > 2) step.seekTo = Math.max(0, target);
  if (!!host.playing !== local.playing) step.play = !!host.playing;
  return step;
}

// Treść sceny musi się zmieścić w limicie bazy (60 000 znaków) — zostawiamy margines.
export const CONTENT_LIMIT = 58000;
export const contentFits = (content) => JSON.stringify(content || {}).length <= CONTENT_LIMIT;

// Tylko pliki z magazynu Exmortis (wgrane przez prowadzącego) trafiają na scenę jako slajdy.
// Zapisujemy samą ścieżkę (/media/public/…), więc działa tak samo pod każdym adresem strony.
export function slidePath(fileUrl) {
  try { return new URL(fileUrl, window.location.origin).pathname; } catch { return ""; }
}
export const safeSlideUrl = (u) => (/^\/media\/public\/[A-Za-z0-9._%-]+$/.test(String(u || "")) ? String(u) : "");
