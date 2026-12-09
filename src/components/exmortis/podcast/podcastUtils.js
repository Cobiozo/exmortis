import { base44 } from "@/api/base44Client";
import { canonSpotify } from "@/lib/spotify";

export const TEMATY = [["mentalna", "Śmierć mentalna"], ["duchowa", "Śmierć duchowa"], ["zyciowa", "Śmierć życiowa"], ["inne", "Inne"]];
export const TRUDNE = ["samobójstwo", "samookaleczenie", "przemoc", "żałoba po dziecku", "uzależnienie", "inne"];

// Opis odcinka (9.12.2026): bywa zapisany jako zwykły tekst z pustymi liniami (wklejony), a strona traktowała go jak HTML
// — wszystko zlewało się w jedną ścianę. Zwykły tekst → akapity <p> (pusta linia) i <br> (pojedyncza linia).
// Linie zaczynające się od „- ”, „• ” albo „– ” → lista punktowana. HTML z edytora zostaje bez zmian.
const escHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const notesHtml = (v) => {
  const s = String(v || "").trim();
  if (!s) return "";
  if (/<(p|br|ul|ol|li|h[1-6]|strong|em|a|div|blockquote)[\s>/]/i.test(s)) return s;
  return s.split(/\n\s*\n+/).map((block) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length && lines.every((l) => /^[-•–]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${escHtml(l.replace(/^[-•–]\s+/, ""))}</li>`).join("")}</ul>`;
    return `<p>${lines.map(escHtml).join("<br>")}</p>`;
  }).join("");
};

export const fmtT = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
export const parseT = (t) => (t ? String(t).split(":").reduce((a, v) => a * 60 + (Number(v) || 0), 0) : 0);

// „mm:ss — tytuł” w każdej linii.
export const parseChapters = (txt) =>
  (txt || "").split("\n").map((l) => l.match(/^\s*(\d{1,2}(?::\d{2}){1,2})\s*[—–-]\s*(.+)$/)).filter(Boolean).map((m) => ({ t: parseT(m[1]), title: m[2].trim() }));

// Nowe odcinki z kanału RSS (Spotify) pobierają się same: strona w tle prosi funkcję o import,
// a serwer robi go najwyżej raz na 20 minut. Raz na załadowanie strony. Zwraca liczbę dodanych odcinków.
const SYNC_URL = "https://exmortis-return-path.base44.app/api/apps/6aa08bc6318b0f886cc3b9a3/functions/podcastSync";
let syncing = null;
export function syncPodcast() {
  if (!syncing) {
    syncing = fetch(SYNC_URL, { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json", "X-App-Id": "6aa08bc6318b0f886cc3b9a3" }, body: "{}" })
      .then((r) => r.json()).then((d) => Number(d?.dodane) || 0).catch(() => 0);
  }
  return syncing;
}

export async function loadPublished() {
  const now = new Date().toISOString();
  const p = await base44.entities.PodcastEpisode.filter(
    { status: { $in: ["opublikowany", "zaplanowany"] }, publikacja: { $lte: now } },
    { sort: "-publikacja", limit: 200, fields: ["numer", "tytul", "slug", "opis_krotki", "publikacja", "dlugosc_s", "okladka", "gosc_nazwa", "tematy", "audio", "spotify", "youtube"] }
  );
  return p.items;
}

// Najnowszy opublikowany odcinek z własnym plikiem audio (odtwarzacz w nagłówku strony głównej).
export async function loadLatestEpisode() {
  const now = new Date().toISOString();
  const p = await base44.entities.PodcastEpisode.filter(
    { status: "opublikowany", publikacja: { $lte: now } },
    { sort: "-publikacja", limit: 5, fields: ["numer", "tytul", "slug", "publikacja", "dlugosc_s", "okladka", "audio"] }
  );
  return (p.items || []).find((e) => e.audio) || null;
}

export async function loadSettings() {
  const p = await base44.entities.PodcastSettings.filter({}, { limit: 1 });
  const s = p.items[0];
  // Adres Spotify zawsze prowadzi do audycji (nie do wyszukiwania ani strony głównej).
  return s ? { ...s, spotify: canonSpotify(s.spotify, "show") } : { nazwa: "Podcast exmortis", spotify: canonSpotify("", "show") };
}

export const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);