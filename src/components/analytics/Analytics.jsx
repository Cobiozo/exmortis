import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import useSiteSettings from "@/lib/useSiteSettings";
import { setTrackSettings, applyConsent, trackPageView, setTrackingQuiet } from "@/lib/track";
import { countPage, countSource } from "@/lib/siteStats";

// Wczytuje pomiar na stronie publicznej. W panelu, podglądzie i skanerze nie ładuje niczego.
export default function Analytics() {
  const loc = useLocation();
  const key = loc.pathname + loc.search;
  const pomiar = useSiteSettings()?.pomiar;
  // Bez pomiaru: panel, skaner i strony z prywatnym kluczem w adresie (wypis, potwierdzenie, zmiana adresu,
  // rezerwacja, karta, bilet, dołączenie do spotkania, konto) — klucz nie może trafić do narzędzi zewnętrznych.
  // /test — test autorefleksji działa bez żadnego pomiaru, także po zgodzie (od 4.11.2026).
  // /cisza (9.12.2026, CISZA 2.0 / CORAM DEO) — bez Meta Pixel i GA: żadnego profilowania na podstawie modlitwy
  // ani wyborów religijnych. Jeśli skrypty były już wczytane, na czas pobytu w CISZY są wyłączane (jak na /test).
  const cisza = /^\/cisza(\/|$)/.test(loc.pathname);
  const skip = cisza || /^\/(admin|skaner|listy|zmiana-adresu|rezerwacja|karta|bilet|konto|test|login|register|forgot-password|reset-password|ankieta|pokoj|porozmawiajmy)(\/|$)/.test(loc.pathname) || /^\/powrot\/(ankieta|platnosc)(\/|$)/.test(loc.pathname) || /\/dolacz\/?$/.test(loc.pathname);
  useEffect(() => { setTrackingQuiet(skip); }, [skip]);

  useEffect(() => { setTrackSettings(pomiar); applyConsent(); }, [pomiar, skip]);

  useEffect(() => {
    const onConsent = () => { applyConsent(); if (!skip) trackPageView(key); };
    window.addEventListener("exm:consent", onConsent);
    return () => window.removeEventListener("exm:consent", onConsent);
  }, [key, skip]);

  useEffect(() => { if (!skip) trackPageView(key); }, [key, skip, pomiar]);

  // Własny, anonimowy licznik (sumy dzienne, bez cookies i bez zgody) — także na /test, tylko sama ścieżka.
  // Strony z prywatnym kluczem w adresie i panel pomija sam licznik (siteStats.js).
  // W CISZY licznik widzi tylko dział (np. /cisza/coram-deo), nigdy tytułu modlitwy ani pieśni.
  useEffect(() => { countSource(); countPage(cisza ? loc.pathname.split("/").slice(0, 3).join("/") : loc.pathname); }, [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}