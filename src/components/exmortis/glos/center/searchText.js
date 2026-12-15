export function normalizeSearch(text) {
  return String(text ?? "").normalize("NFD").toLocaleLowerCase("pl")
    .replace(/\p{M}/gu, "").replace(/ł/g, "l").replace(/\s+/g, " ").trim();
}
