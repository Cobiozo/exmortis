// Przyciski pod lekcją kursu (6.12.2026): link, utwór z Głosu albo plik do pobrania.
// Klient dostaje etykietę i adres; plik tylko jako znacznik — link do pobrania podpisuje akcja „file”.
type Btn = { label?: string; kind?: string; url?: string; file_uri?: string };

const okUrl = (u: string) => /^https:\/\/[^\s]+$/i.test(u) || /^\/[^\s/][^\s]*$/.test(u) || u === "/";

export function publicButtons(list: unknown) {
  return (Array.isArray(list) ? list as Btn[] : []).slice(0, 10).map((b) => {
    const label = String(b?.label || "").slice(0, 80);
    if (b?.kind === "plik") return b.file_uri ? { label: label || "Pobierz plik", kind: "plik", url: "" } : null;
    const url = String(b?.url || "").trim();
    return okUrl(url) ? { label: label || "Otwórz", kind: b?.kind === "utwor" ? "utwor" : "link", url } : null;
  }).map((b, i) => (b ? { ...b, index: i } : null)).filter(Boolean);
}

export function buttonFile(list: unknown, index: unknown) {
  const b = (Array.isArray(list) ? list as Btn[] : [])[Number(index)];
  return b?.kind === "plik" && b.file_uri ? String(b.file_uri) : null;
}