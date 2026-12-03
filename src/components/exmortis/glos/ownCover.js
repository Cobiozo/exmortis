import { readConsent } from "@/components/legal/cookieStore";

// Okładki z serwerów YouTube/Google (audyt 3.12.2026, S4).
// Słuchacz bez zgody na treści zewnętrzne nie łączy się z Google — taka okładka jest pomijana (zostaje znak zastępczy).
// Docelowo panel zapisuje kopię miniatury na exmortis.pl (copyYoutubeCover), więc ten warunek to tylko zabezpieczenie.
const YT_IMG = /^https?:\/\/([a-z0-9-]+\.)*(ytimg\.com|youtube\.com|youtube-nocookie\.com|ggpht\.com|googleusercontent\.com)\//i;

export const isYoutubeImage = (url) => YT_IMG.test(String(url || ""));
export const safeCover = (url) => (isYoutubeImage(url) && readConsent()?.external !== true ? "" : url || "");
export const safeSong = (s) => (s && isYoutubeImage(s.okladka) ? { ...s, okladka: safeCover(s.okladka) } : s);
