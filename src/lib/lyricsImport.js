// Import tekstu piosenki z pliku z napisami (19.12.2026): SRT (główny), także VTT, LRC i zwykły TXT.
// Wynik to zwykły tekst — linia po linii, zwrotki rozdzielone pustą linią — taki sam jak wpisany ręcznie w oknie.
// Zwrotki: przerwa między napisami dłuższa niż GAP sekund albo pusty napis w pliku.

const GAP = 3.5;

// „00:01:02,345”, „01:02.345”, „1:02:03.4” → sekundy
function secs(t) {
  const m = String(t).trim().replace(",", ".").match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (!m) return null;
  return (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
}

// Bez znaczników formatowania napisów: <i>, <font …>, {\an8}, [Muzyka] zostaje (to treść).
const clean = (s) => s.replace(/<[^>]*>/g, "").replace(/\{\\[^}]*\}/g, "").replace(/\s+/g, " ").trim();

function fromCues(cues) {
  const out = [];
  let prevEnd = null;
  for (const c of cues) {
    const lines = c.lines.map(clean).filter(Boolean);
    if (!lines.length) { if (out.length && out[out.length - 1] !== "") out.push(""); prevEnd = c.end ?? prevEnd; continue; }
    if (prevEnd != null && c.start != null && c.start - prevEnd > GAP && out.length && out[out.length - 1] !== "") out.push("");
    out.push(...lines);
    prevEnd = c.end ?? c.start ?? prevEnd;
  }
  return out;
}

function parseSrtVtt(text) {
  const blocks = text.split(/\n\s*\n/);
  const cues = [];
  for (const block of blocks) {
    const rows = block.split("\n").map((r) => r.replace(/\s+$/, ""));
    const i = rows.findIndex((r) => r.includes("-->"));
    if (i < 0) continue; // nagłówek WEBVTT, NOTE, STYLE, sam numer
    const [a, b] = rows[i].split("-->");
    cues.push({ start: secs(a), end: secs(String(b || "").trim().split(/\s+/)[0]), lines: rows.slice(i + 1) });
  }
  return cues;
}

function parseLrc(text) {
  const cues = [];
  for (const row of text.split("\n")) {
    const stamps = [...row.matchAll(/\[(\d{1,2}:\d{1,2}(?:[.,]\d+)?)\]/g)];
    if (!stamps.length) continue; // [ar:…], [ti:…] i inne metadane
    const words = row.replace(/\[[^\]]*\]/g, "");
    for (const s of stamps) cues.push({ start: secs(s[1]), end: null, lines: [words] });
  }
  cues.sort((x, y) => (x.start ?? 0) - (y.start ?? 0));
  // W LRC koniec linii = początek następnej (bez przerw czasowych); zwrotki rozpoznaje pusta linia z czasem.
  return cues.map((c, i) => ({ ...c, end: cues[i + 1]?.start ?? c.start }));
}

// Zwraca { tekst, linie, format } albo rzuca błąd z polskim komunikatem.
export function lyricsFromFile(name, raw) {
  const text = String(raw || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const ext = (String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  let lines;
  let format = ext.toUpperCase() || "TXT";
  if (ext === "lrc" || (!ext && /^\[\d{1,2}:\d{2}/m.test(text))) { lines = fromCues(parseLrc(text)); format = "LRC"; }
  else if (ext === "srt" || ext === "vtt" || text.includes("-->")) { lines = fromCues(parseSrtVtt(text)); format = ext === "vtt" ? "VTT" : "SRT"; }
  else { lines = text.split("\n").map((l) => l.trim()); format = "TXT"; }
  // Bez pustych linii na początku i końcu, najwyżej jedna pusta linia z rzędu.
  const tidy = [];
  for (const l of lines) { if (l === "" && (!tidy.length || tidy[tidy.length - 1] === "")) continue; tidy.push(l); }
  while (tidy.length && tidy[tidy.length - 1] === "") tidy.pop();
  const count = tidy.filter(Boolean).length;
  if (!count) throw new Error("W pliku nie ma tekstu do zaimportowania.");
  return { tekst: tidy.join("\n"), linie: count, format };
}
