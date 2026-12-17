import { readConsent } from "@/components/legal/cookieStore";
import { countEvent } from "@/lib/siteStats";

// Warstwa pomiaru (Meta Pixel + GA4). Skrypty ładują się i zdarzenia wychodzą WYŁĄCZNIE za zgodą
// z banera cookies: analityczne → GA4 (consent mode, analytics_storage), marketingowe → Meta Pixel.
// Bez zgody nie ma ani jednego zapytania do googletagmanager.com ani facebook.net.
// Do pikseli nigdy nie trafiają e-mail, imię ani treść formularza — tylko nazwa zdarzenia i kwota.
let cfg = { wlaczony: false, pixel_id: "", ga4_id: "" };
let gaOn = false;
let fbOn = false;
let lastPage = "";
// Tryb cichy (strona testu): żadnych zdarzeń, odsłon ani doładowania skryptów — także przy zgodzie.
// Jeśli GA/Pixel były już wczytane wcześniej w tej wizycie, wyłączamy je oficjalnymi przełącznikami
// (ga-disable-<id>, fbq consent revoke) na czas pobytu na teście i przywracamy po wyjściu.
let quiet = false;
// Strony kursu (/konto/kurs/…, 10.12.2026): tam jest prywatny zeszyt uczestnika — żadnych skryptów zewnętrznych ani zdarzeń.
const isQuiet = () => quiet || (typeof window !== "undefined" && (/^\/test\/?$/.test(window.location.pathname) || /^\/cisza(\/|$)/.test(window.location.pathname) || /^\/(konto|login|register|forgot-password|reset-password|admin|skaner|listy|zmiana-adresu|rezerwacja|karta|bilet|ankieta|pokoj|porozmawiajmy)(\/|$)/.test(window.location.pathname) || /\/dolacz\/?$/.test(window.location.pathname) || /^\/powrot\/(ankieta|platnosc)(\/|$)/.test(window.location.pathname)));
// Czy w tej wizycie wczytano już GA4 / Meta Pixel (wtedy strona kursu przeładowuje się raz, żeby ich nie było w pamięci).
export const thirdPartyLoaded = () => gaOn || fbOn || (typeof window !== "undefined" && (!!window.fbq || !!window.gtag));
export function setTrackingQuiet(on) {
  quiet = !!on;
  const blocked = isQuiet();
  if (cfg.ga4_id) window[`ga-disable-${cfg.ga4_id}`] = blocked || !gaAllowed();
  if (fbOn && window.fbq) window.fbq("consent", blocked || !fbAllowed() ? "revoke" : "grant");
}

// Adres bez kluczy z linków (np. ?t= w wypisie, rezerwacji, karcie) — do narzędzi trafia ścieżka i tylko parametry utm_*.
function cleanUrl() {
  const u = new URL(window.location.href);
  const keep = new URLSearchParams();
  for (const [k, v] of u.searchParams) if (/^utm_/.test(k)) keep.set(k, v);
  const q = keep.toString();
  return { path: u.pathname + (q ? "?" + q : ""), href: u.origin + u.pathname + (q ? "?" + q : "") };
}

export function setTrackSettings(p) {
  cfg = {
    wlaczony: !!(p && p.wlaczony),
    pixel_id: String(p?.pixel_id || "").trim(),
    ga4_id: String(p?.ga4_id || "").trim(),
  };
}

// Zgoda czytana przy każdym wywołaniu — cofnięcie w banerze natychmiast zatrzymuje wysyłkę.
const consent = () => readConsent() || {};
export const gaAllowed = () => cfg.wlaczony && !!cfg.ga4_id && consent().analytics === true;
export const fbAllowed = () => cfg.wlaczony && !!cfg.pixel_id && consent().marketing === true;

function loadGa() {
  if (gaOn || !gaAllowed() || isQuiet()) return;
  gaOn = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  // Tryb zgody: domyślnie odmowa, zgoda dopiero gdy baner ją dał (i tylko na analitykę).
  window.gtag("consent", "default", {
    ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied",
  });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cfg.ga4_id)}`;
  document.head.appendChild(s);
  window.gtag("consent", "update", { analytics_storage: "granted" });
  window.gtag("js", new Date());
  window.gtag("config", cfg.ga4_id, { anonymize_ip: true, send_page_view: false, page_location: cleanUrl().href });
}

function loadFb() {
  if (fbOn || !fbAllowed() || isQuiet()) return;
  fbOn = true;
  if (!window.fbq) {
    const n = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    n.queue = []; n.loaded = true; n.version = "2.0";
    window.fbq = n;
    window._fbq = n;
    // Bez automatycznego zbierania kliknięć i treści przycisków (autoConfig) — tylko jawne zdarzenia.
    n("set", "autoConfig", false, cfg.pixel_id);
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
  }
  window.fbq("init", cfg.pixel_id);
}

// Wołane przy starcie i po każdej zmianie zgody — doładowuje to, na co zgoda właśnie jest.
export function applyConsent() {
  const blocked = isQuiet();
  if (cfg.ga4_id) window[`ga-disable-${cfg.ga4_id}`] = blocked || !gaAllowed();
  if (fbOn && window.fbq) window.fbq("consent", blocked || !fbAllowed() ? "revoke" : "grant");
  if (gaOn && window.gtag) window.gtag("consent", "update", { analytics_storage: !blocked && gaAllowed() ? "granted" : "denied" });
  if (blocked) return;
  if (gaAllowed()) loadGa();
  if (fbAllowed()) loadFb();
}

// Zdarzenie trafia tylko do tego narzędzia, na które jest zgoda.
export function track(name, params) {
  if (isQuiet()) return;
  const p = params || {};
  // Własny licznik: tylko nazwa zdarzenia w sumie dziennej (bez zgody — brak danych osobowych i cookies).
  countEvent(name, p);
  if (gaAllowed()) { loadGa(); window.gtag("event", name, p); }
  if (fbAllowed()) { loadFb(); window.fbq("track", name, p); }
}

// PageView przy zmianie adresu — raz na dany adres (także wtedy, gdy zgoda przyszła w trakcie wizyty).
export function trackPageView(key) {
  const c = cleanUrl();
  const k = key || c.path;
  if (isQuiet()) return;
  if (k === lastPage || (!gaAllowed() && !fbAllowed())) return;
  lastPage = k;
  if (gaAllowed()) { loadGa(); window.gtag("set", { page_location: c.href }); window.gtag("event", "page_view", { page_path: c.path, page_location: c.href, page_title: document.title }); }
  if (fbAllowed()) { loadFb(); window.fbq("track", "PageView"); }
}

// Purchase: raz na zamówienie. Wysyłamy wyłącznie kwotę i walutę — bez danych osobowych.
export function trackPurchase(orderId, value) {
  if (!orderId || (!gaAllowed() && !fbAllowed())) return;
  const K = "exm_track_purchase";
  try { if (localStorage.getItem(K) === String(orderId)) return; } catch { /* bez pamięci przeglądarki */ }
  track("Purchase", { value: Math.round((Number(value) || 0) * 100) / 100, currency: "PLN" });
  try { localStorage.setItem(K, String(orderId)); } catch { /* bez pamięci przeglądarki */ }
}