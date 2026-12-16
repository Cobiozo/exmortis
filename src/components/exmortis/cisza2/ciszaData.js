import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { loadGlos } from "@/components/exmortis/glos/center/glosData";
import { albumPath, hasAudio, songSlug } from "@/components/exmortis/glos/musicUtils";

// CISZA 2.0 (9.12.2026): dane przestrzeni. Treści z panelu (funkcja `cisza`, tylko opublikowane) i album AETERNUM
// z GŁOSU (te same rekordy i ta sama kolejność co w Głosie — bez kopiowania katalogu). Nic nie jest zapisywane o osobie.
let cache = null;
let cacheDay = null;
// Compatibility during deployment: old backend returns the bank, new backend only one.
// Never keep more than one daily reflection in frontend state.
export function dailyWordRows(rows, day) {
  const all = Array.isArray(rows) ? rows : [];
  const bank = all.filter(t => t.typ === "dobre_slowo" && t.przestrzen !== "coram");
  const [y, m, d] = day.split("-").map(Number);
  const number = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 864e5) + 2026;
  const daily = bank.length ? bank[((number % bank.length) + bank.length) % bank.length] : null;
  return [...all.filter(t => t.typ !== "dobre_slowo"), ...(daily ? [daily] : [])];
}
export function loadCisza(day = todayWarsaw()) {
  if (!cache || cacheDay !== day) {
    cacheDay = day;
    cache = Promise.all([
      base44.functions.invoke("cisza", { action: "list" }).then((r) => r.data || {}),
      loadGlos().catch(() => null),
    ]).then(([c, g]) => {
      const album = g?.albums?.find((a) => /aeternum/i.test(a.nazwa || "")) || null;
      const refl = new Map((c.refleksje || []).map((r) => [r.utwor_id, r]));
      const songs = (album?.songs || []).filter(hasAudio).map((s) => ({ ...s, slug: songSlug(s), refleksja: refl.get(s.id) || null }));
      return {
        tresci: dailyWordRows(c.tresci, c.dobre_slowo_dzien || day),
        oprawy: Array.isArray(c.oprawy) ? c.oprawy : [],
        ustawienia: c.ustawienia || { widget: false, widget_domyslny: "skrot" },
        // Różaniec i Koronka (10.12.2026): opublikowane części z panelu i ustawienia modlitwy prowadzonej.
        modlitwy: Array.isArray(c.modlitwy) ? c.modlitwy : [],
        modlitwy_ust: c.modlitwy_ust || null,
        // Kalendarz liturgiczny (16.12.2026): korekty redakcji z panelu (stary backend ich nie zwraca → pusta mapa).
        liturgia_korekty: c.liturgia_korekty && typeof c.liturgia_korekty === "object" ? c.liturgia_korekty : {},
        aeternum: album && songs.length ? { nazwa: album.nazwa, okladka: album.cover, path: albumPath(album), songs } : null,
      };
    }).catch((e) => { if (cacheDay === day) { cache = null; cacheDay = null; } throw e; });
  }
  return cache;
}
export function useCisza() {
  const day = useWarsawDay();
  const [st, setSt] = useState({ day: null, data: null, error: false });
  useEffect(() => {
    let off = false;
    loadCisza(day).then((d) => !off && setSt({ day, data: d, error: false })).catch(() => !off && setSt({ day, data: null, error: true }));
    return () => { off = true; };
  }, [day]);
  return st.day === day ? st : { data: null, error: false };
}

export const TYP = {
  medytacja: { label: "Medytacja prowadzona", lista: "Medytacje prowadzone", path: "/cisza/medytacje" },
  dobre_slowo: { label: "Dobre słowo", lista: "Dobre słowo", path: "/cisza/dobre-slowo" },
  modlitwa: { label: "Modlitwa", lista: "Modlitwy", path: "/cisza/coram-deo#modlitwy" },
  rozwazanie: { label: "Rozważanie", lista: "Rozważania", path: "/cisza/coram-deo#modlitwy" },
  lectio: { label: "Lectio divina", lista: "Lectio divina", path: "/cisza/coram-deo#lectio" },
};
export const KATEGORIA = { rozaniec: "Różaniec", koronka: "Koronka do Miłosierdzia Bożego", apel: "Apel Jasnogórski", tematyczna: "Modlitwy tematyczne", tradycyjne: "Modlitwy tradycyjne", rozwazanie: "Rozważania", inne: "Inne" };
// Różaniec: sugerowana część na dany dzień tygodnia (0 = niedziela) — wskazanie, nie obowiązek.
const ROZ = ["chwalebne", "radosne", "bolesne", "chwalebne", "swiatla", "bolesne", "radosne"];
export const rozaniecDzis = () => { const wd = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Warsaw", weekday: "short" }).format(new Date()); return ROZ[["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd)] || ""; };
export const PORA = { rano: "Rano", dzien: "W ciągu dnia", wieczor: "Wieczorem" };
export const RODZAJ = { tradycyjny: "Tekst tradycyjny", autorski: "Autorskie rozważanie" };
export const treschPath = (t) => t.typ === "dobre_slowo" ? "/cisza/dobre-slowo" : `/cisza/t/${t.slug}`;
export const minutes = (s) => (s ? `${Math.max(1, Math.round(s / 60))} min` : "");
// Format treści wyliczany z danych (poprawki po audycie 9.12.2026): nie obiecujemy nagrań, których nie ma.
export const mmss = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "");
export const czytanieMin = (t) => { const w = String(t?.tekst || "").trim().split(/\s+/).filter(Boolean).length; return w ? Math.max(1, Math.ceil(w / 180)) : 0; };
export const formatLabels = (t) => [
  t.tekst ? `Do czytania · ok. ${czytanieMin(t)} min` : "",
  t.audio_url ? (t.dlugosc_s ? `Nagranie · ${mmss(t.dlugosc_s)}` : "Nagranie") : "",
].filter(Boolean);
// Nazwa działu medytacji zależna od tego, co jest opublikowane.
export const medNazwa = (list) => {
  const a = list.some((t) => t.audio_url), x = list.some((t) => !t.audio_url && t.tekst);
  return a && x ? "Medytacje i rozważania" : a ? "Medytacje prowadzone" : "Rozważania do czytania";
};
// Dotychczasowy wybór rozważania Koronki. Dobre słowo ma oddzielną rotację serwerową.
export const dzisIndex = (n) => {
  if (!n) return 0;
  const [y, m, d] = todayWarsaw().split("-").map(Number);
  const doy = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5);
  return (doy + y) % n;
};

// Element dla wspólnego odtwarzacza (jedno audio na całą stronę). kind „cisza” nie trafia do historii Głosu.
export const playItem = (t) => ({ id: `cisza-${t.id}`, kind: "cisza", tytul: t.tytul, autor: "CISZA · exmortis", audio: t.audio_url, okladka: "", href: treschPath(t), dlugosc_s: t.dlugosc_s || 0 });

// Dzisiejsza data w Polsce (RRRR-MM-DD) i jej czytelny zapis; odświeżana po północy czasu polskiego.
export const todayWarsaw = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export const todayLabel = () => new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
export function useWarsawDay() {
  const [day, setDay] = useState(todayWarsaw);
  useEffect(() => {
    const t = setInterval(() => { const d = todayWarsaw(); setDay((x) => (x === d ? x : d)); }, 60000);
    const onVis = () => { if (!document.hidden) setDay(todayWarsaw()); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return day;
}
