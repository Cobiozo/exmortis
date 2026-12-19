// Tekst piosenki z pliku z napisami (19.12.2026): SRT (główny), także VTT, LRC i zwykły TXT.
//
// Wynik:
//  - tekst  — zwykły tekst (linia po linii, zwrotki rozdzielone pustą linią), jak wpisany ręcznie w oknie;
//  - czasy  — dla plików z czasami: [{ t: sekunda startu, l: linia, s?: 1 }] (s = linia zaczyna nową zwrotkę).
//    Z tego korzysta tekst zsynchronizowany w odtwarzaczu (src/components/exmortis/glos/SyncedLyrics.jsx).
// Zwrotki: przerwa między napisami dłuższa niż GAP sekund albo pusty napis w pliku.

const GAP = 3.5;

// „00:01:02,345”, „01:02.345”, „1:02:03.4” → sekundy
function secs(t) {
  const m = String(t).trim().replace(",", ".").match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (!m) return null;
  return (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
}

// Bez znaczników formatowania napisów: <i>, <font …>, {\an8}. [Refren] zostaje (to treść).
const clean = (s) => String(s).replace(/<[^>]*>/g, "").replace(/\{\\[^}]*\}/g, "").replace(/\s+/g, " ").trim();
const r2 = (n) => Math.round(n * 100) / 100;

// Napisy → linie z czasami. Wieloliniowy napis: kolejne linie dostają czasy rozłożone w jego trwaniu.
function fromCues(cues) {
  const out = [];
  let prevEnd = null, stanza = false;
  for (const c of cues) {
    const lines = c.lines.map(clean).filter(Boolean);
    if (!lines.length) { stanza = out.length > 0; prevEnd = c.end ?? prevEnd; continue; }
    if (prevEnd != null && c.start != null && c.start - prevEnd > GAP && out.length) stanza = true;
    const span = c.start != null && c.end != null && c.end > c.start ? (c.end - c.start) / lines.length : 0;
    lines.forEach((l, i) => {
      const e = { t: c.start != null ? r2(c.start + span * i) : null, l };
      if (i === 0 && stanza) e.s = 1;
      out.push(e);
    });
    stanza = false;
    prevEnd = c.end ?? c.start ?? prevEnd;
  }
  return out;
}

function parseSrtVtt(text) {
  const cues = [];
  for (const block of text.split(/\n\s*\n/)) {
    const rows = block.split("\n").map((r) => r.replace(/\s+$/, ""));
    const i = rows.findIndex((r) => r.includes("-->"));
    if (i < 0) continue; // nagłówek WEBVTT, NOTE, STYLE, sam numer
    const [a, b] = rows[i].split("-->");
    cues.push({ start: secs(a), end: secs(String(b || "").trim().split(/\s+/)[0]), lines: rows.slice(i + 1) });
  }
  return cues.sort((x, y) => (x.start ?? 0) - (y.start ?? 0));
}

function parseLrc(text) {
  const cues = [];
  for (const row of text.split("\n")) {
    const stamps = [...row.matchAll(/\[(\d{1,2}:\d{1,2}(?:[.,]\d+)?)\]/g)];
    if (!stamps.length) continue; // [ar:…], [ti:…], [offset:…] i inne metadane
    const words = row.replace(/\[[^\]]*\]/g, "");
    for (const s of stamps) cues.push({ start: secs(s[1]), lines: [words] });
  }
  cues.sort((x, y) => (x.start ?? 0) - (y.start ?? 0));
  // W LRC koniec linii = początek następnej (bez przerw czasowych); zwrotki rozpoznaje pusta linia z czasem.
  return cues.map((c, i) => ({ ...c, end: cues[i + 1]?.start ?? c.start }));
}

// Linie (z czasami albo bez) → zwykły tekst ze zwrotkami.
export const textOf = (entries) => entries.map((e, i) => `${i && e.s ? "\n" : ""}${e.l}`).join("\n");

// Zwykły tekst → linie z oznaczeniem zwrotek (bez czasów).
export function entriesOf(text) {
  const out = [];
  let stanza = false;
  for (const raw of String(text || "").replace(/\r\n?/g, "\n").split("\n")) {
    const l = raw.trim();
    if (!l) { stanza = out.length > 0; continue; }
    out.push(stanza ? { l, s: 1 } : { l });
    stanza = false;
  }
  return out;
}

// Po ręcznej poprawce tekstu: czasy zostają, jeśli liczba linii się zgadza (np. poprawiona literówka,
// inaczej rozdzielone zwrotki). Inaczej null — synchronizacja nie pasuje już do tekstu.
// Linie, które wyglądają na pocięte przez program do napisów (np. „zro z um ie , cz emu”):
// spacja przed przecinkiem/kropką, jednoliterowy kawałek, który nie jest polskim słowem (a, i, o, u, w, z),
// albo dwuliterowy kawałek bez samogłoski („cz”, „gn”).
const VOWEL = /[aeiouyąęó]/i;
const isFragment = (w) => (w.length === 1 && !/^[aiouwz]$/i.test(w)) || (w.length === 2 && !VOWEL.test(w));
export function brokenLines(entries) {
  return (entries || []).map((e, i) => {
    const l = String(e.l || "");
    const words = l.split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, "")).filter(Boolean);
    return /\p{L}\s+[,.!?;:]/u.test(l) || words.some(isFragment) ? i + 1 : 0;
  }).filter(Boolean);
}

export function remapTimes(czasy, text) {
  if (!Array.isArray(czasy) || !czasy.length) return null;
  const lines = entriesOf(text);
  if (lines.length !== czasy.length) return null;
  return lines.map((e, i) => ({ ...e, t: czasy[i].t }));
}

// Zwraca { tekst, linie, format, czasy } albo rzuca błąd z polskim komunikatem.
export function lyricsFromFile(name, raw) {
  const text = String(raw || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const ext = (String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  let entries, format;
  if (ext === "lrc" || (!ext && /^\[\d{1,2}:\d{2}/m.test(text))) { entries = fromCues(parseLrc(text)); format = "LRC"; }
  else if (ext === "srt" || ext === "vtt" || text.includes("-->")) { entries = fromCues(parseSrtVtt(text)); format = ext === "vtt" ? "VTT" : "SRT"; }
  else { entries = entriesOf(text); format = "TXT"; }
  if (!entries.length) throw new Error("W pliku nie ma tekstu do zaimportowania.");
  const timed = entries.every((e) => typeof e.t === "number");
  return { tekst: textOf(entries), linie: entries.length, format, czasy: timed ? entries : null };
}
